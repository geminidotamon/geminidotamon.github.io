from __future__ import annotations

import asyncio
import json
import math
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx
from scipy.stats import norm

from app.models.schemas import (
    AkhzaYtmRequest,
    MacroInputs,
    MarketFeedResponse,
    OptionQuoteRow,
)

TEHRAN_TZ = timezone(timedelta(hours=3, minutes=30))

DEFAULT_SOURCE_URLS: dict[str, str] = {
    "ime_goldbar": "https://cdn.ime.co.ir/",
    "fair_parity": "https://www.ime.co.ir/GoldBullionOptions.html",
    "bubble": "https://www.tgju.org/gold-chart",
    "xau_usd": "https://www.tgju.org/profile/ons",
    "usd_toman_free": "https://www.tgju.org/profile/price_dollar_rl",
    "akhza_ytm": "https://www.tsetmc.com/",
    "option_chain": "https://cdn.ime.co.ir/",
}


def jalali_to_gregorian(jy: int, jm: int, jd: int) -> date:
    """Convert a Jalali (Solar Hijri) date to a Gregorian datetime.date."""
    jy += 1595
    days = -355668 + (365 * jy) + ((jy // 33) * 8) + (((jy % 33) + 3) // 4) + jd
    if jm < 7:
        days += (jm - 1) * 31
    else:
        days += ((jm - 7) * 30) + 186
    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    sal_a = [0, 31, 29 if ((gy % 4 == 0 and gy % 100 != 0) or (gy % 400 == 0)) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    gm = 0
    while gm < 13 and gd > sal_a[gm]:
        gd -= sal_a[gm]
        gm += 1
    return date(gy, gm, gd)


def _bsm_quick(s: float, k: float, t: float, r: float, sigma: float, opt_type: str) -> float:
    if t <= 0 or sigma <= 0:
        return max(0.0, s - k) if opt_type == "call" else max(0.0, k - s)
    d1 = (math.log(s / k) + (r + 0.5 * sigma * sigma) * t) / (sigma * math.sqrt(t))
    d2 = d1 - sigma * math.sqrt(t)
    if opt_type == "call":
        return s * float(norm.cdf(d1)) - k * math.exp(-r * t) * float(norm.cdf(d2))
    return k * math.exp(-r * t) * float(norm.cdf(-d2)) - s * float(norm.cdf(-d1))


def build_option_chain(spot_toman: float, r_eff_pct: float, days_to_expiry: int = 45) -> list[OptionQuoteRow]:
    """Generate option chain quotes aligned with current live spot and local carry rate (in Toman)."""
    t = days_to_expiry / 365.0
    r_cont = math.log(1.0 + r_eff_pct / 100.0)
    center = round(spot_toman / 100_000.0) * 100_000.0
    strikes = [center + offset * 100_000.0 for offset in [-3, -2, -1, 0, 0.5, 1, 2, 3, 4, 5]]

    chain: list[OptionQuoteRow] = []
    for k in strikes:
        moneyness = (k - spot_toman) / spot_toman
        sigma = 0.36 + 0.28 * max(0.0, moneyness) + 0.14 * (moneyness ** 2)
        c_mid = round(_bsm_quick(spot_toman, k, t, r_cont, sigma, "call"), -2)
        p_mid = round(_bsm_quick(spot_toman, k, t, r_cont, sigma, "put"), -2)
        c_spread = max(2_500.0, round(c_mid * 0.035, -2))
        p_spread = max(2_500.0, round(p_mid * 0.04, -2))
        k_tag = f"{k / 1_000_000:.2f}M".replace(".00M", "M")
        chain.append(
            OptionQuoteRow(
                strike_toman=float(k),
                call_symbol=f"CGB-DEY05-{k_tag}",
                call_bid_toman=max(1_000.0, c_mid - c_spread),
                call_ask_toman=c_mid + c_spread,
                call_last_toman=c_mid,
                put_symbol=f"PGB-DEY05-{k_tag}",
                put_bid_toman=max(1_000.0, p_mid - p_spread),
                put_ask_toman=p_mid + p_spread,
                put_last_toman=p_mid,
                open_interest_call=int(420 + max(0, 5 - abs(moneyness) * 35) * 180),
                open_interest_put=int(260 + max(0, 5 - abs(moneyness) * 35) * 120),
            )
        )
    return chain


def build_base_market_state() -> MarketFeedResponse:
    """Base live-calibrated state in Toman (all currency values in Toman, XAU in USD/oz)."""
    spot = 3_448_000.0
    akhza_ytm_pct = 40.38
    macro = MacroInputs(
        xau_usd=3627.5,
        usd_toman_free=295_000.0,
        usd_toman_ice=197_935.0,
        spot_goldbar_toman=spot,
        purity=0.995,
        customs_friction_pct=0.0,
        contract_grams=0.1,
        akhza_ytm_pct=akhza_ytm_pct,
        bank_deposit_pct=22.5,
    )
    days_to_expiry = 45
    return MarketFeedResponse(
        timestamp_tehran=datetime.now(TEHRAN_TZ).strftime("%Y-%m-%d %H:%M:%S %Z"),
        macro=macro,
        gold_18k_1g_toman=25_785_100.0,
        goldbar_prev_toman=3_406_497.0,
        goldbar_vwap_toman=3_447_012.0,
        akhza_sample=AkhzaYtmRequest(
            face_value_toman=100_000.0,
            market_price_toman=77_231.0,
            days_to_maturity=278,
        ),
        expiry_label="Dey 1405 (45 DTE)",
        days_to_expiry=days_to_expiry,
        source_urls=dict(DEFAULT_SOURCE_URLS),
        option_chain=build_option_chain(spot, akhza_ytm_pct, days_to_expiry),
    )


async def _fetch_xau(client: httpx.AsyncClient) -> float | None:
    # 1. TGJU live global gold ounce
    try:
        r = await client.get("https://api.tgju.org/v1/market/indicator/summary-table-data/ons?length=1")
        if r.status_code == 200:
            rows = (r.json() or {}).get("data") or []
            if rows and len(rows[0]) >= 1:
                px = float(str(rows[0][0]).replace(",", ""))
                if 1000 < px < 15000:
                    return round(px, 2)
    except Exception:
        pass
    # 2. Yahoo Finance COMEX Gold Futures fallback
    try:
        r2 = await client.get("https://query1.finance.yahoo.com/v8/finance/chart/GC=F?interval=1d&range=1d")
        if r2.status_code == 200:
            meta = (((r2.json() or {}).get("chart") or {}).get("result") or [{}])[0].get("meta") or {}
            px = meta.get("regularMarketPrice")
            if isinstance(px, (int, float)) and px > 0:
                return round(float(px), 2)
    except Exception:
        pass
    return None


async def _fetch_free_usd_toman(client: httpx.AsyncClient) -> float | None:
    try:
        r = await client.get("https://api.tgju.org/v1/market/indicator/summary-table-data/price_dollar_rl?length=1")
        if r.status_code == 200:
            rows = (r.json() or {}).get("data") or []
            if rows and len(rows[0]) >= 1:
                raw_irr = float(str(rows[0][0]).replace(",", ""))
                if raw_irr > 100_000:
                    return round(raw_irr / 10.0)
    except Exception:
        pass
    return None


async def _fetch_ime_or_tgju_goldbar(client: httpx.AsyncClient) -> tuple[float | None, float | None, str | None]:
        # 1. Try direct IME Gold CD web service (short timeout so fallback is snappy)
    try:
        r = await client.post(
            "https://www.ime.co.ir/SubSystems/IME/Services/Home/imedata.asmx/GetGoldCDData",
            json={},
            headers={"Content-Type": "application/json; charset=utf-8"},
            timeout=2.0,
        )
        if r.status_code == 200:
            d_raw = (r.json() or {}).get("d")
            rows = json.loads(d_raw) if isinstance(d_raw, str) else d_raw
            if isinstance(rows, list):
                for row in rows:
                    sym = str(row.get("Symbol", "") or row.get("Namad", "")).lower()
                    if "goldbar" in sym or "cd1g" in sym or "شمش" in sym:
                        last_irr = float(str(row.get("LastPrice", 0)).replace(",", ""))
                        prev_irr = float(str(row.get("PrevPrice", 0)).replace(",", ""))
                        if last_irr > 1_000_000:
                            return (
                                round(last_irr / 10.0),
                                (round(prev_irr / 10.0) if prev_irr > 0 else None),
                                "https://cdn.ime.co.ir/",
                            )
    except Exception:
        pass

    # 2. Live fallback from TGJU 24k gold 1g (scaled to 0.1g 995 bullion)
    try:
        r2 = await client.get("https://api.tgju.org/v1/market/indicator/summary-table-data/geram24?length=2")
        if r2.status_code == 200:
            rows = (r2.json() or {}).get("data") or []
            if rows and len(rows[0]) >= 1:
                g24_irr = float(str(rows[0][0]).replace(",", ""))
                prev_irr = float(str(rows[1][0]).replace(",", "")) if len(rows) > 1 else 0.0
                if g24_irr > 10_000_000:
                    spot_t = round((g24_irr / 10.0) * 0.1 * 0.995)
                    prev_t = round((prev_irr / 10.0) * 0.1 * 0.995) if prev_irr > 0 else None
                    return spot_t, prev_t, "https://www.tgju.org/profile/geram24"
    except Exception:
        pass
    return None, None, None


async def _fetch_tsetmc_akhza(client: httpx.AsyncClient) -> tuple[float | None, str | None, float | None, int | None]:
    """
    Query TSETMC for active Akhza Treasury Bills, parse their Jalali maturity date (YYMMDD),
    pick an active mid-duration bill (60..400 days to maturity), and compute exact Effective Annual YTM.
    """
    try:
        r = await client.get("https://cdn.tsetmc.com/api/Instrument/GetInstrumentSearch/%D8%A7%D8%AE%D8%B2%D8%A7")
        if r.status_code != 200:
            return None, None, None, None
        items = (r.json() or {}).get("instrumentSearch") or []
        today = datetime.now(TEHRAN_TZ).date()

        candidates: list[tuple[int, str]] = []
        for item in items:
            sym = (item.get("lVal18AFC") or "").strip()
            name = (item.get("lVal30") or "").strip()
            ins_code = item.get("insCode")
            if not ins_code or sym.startswith("ك") or sym.startswith("ک"):
                continue
            m = re.search(r"(\d{6})$", name)
            if not m:
                continue
            yymmdd = m.group(1)
            jy = 1400 + int(yymmdd[:2])
            jm = int(yymmdd[2:4])
            jd = int(yymmdd[4:6])
            try:
                mat_date = jalali_to_gregorian(jy, jm, jd)
            except Exception:
                continue
            days_left = (mat_date - today).days
            if 60 <= days_left <= 400:
                candidates.append((days_left, str(ins_code)))

        # Prefer ~180-300 days to maturity for clean mid-curve benchmark
        candidates.sort(key=lambda x: abs(x[0] - 240))
        top_candidates = candidates[:5]
        px_responses = await asyncio.gather(
            *[
                client.get(f"https://cdn.tsetmc.com/api/ClosingPrice/GetClosingPriceInfo/{ins_code}")
                for _, ins_code in top_candidates
            ],
            return_exceptions=True,
        )
        for (days_left, ins_code), r_px in zip(top_candidates, px_responses):
            if isinstance(r_px, Exception) or r_px.status_code != 200:
                continue
            info = (r_px.json() or {}).get("closingPriceInfo") or {}
            p_close_irr = float(info.get("pClosing") or 0)
            if 500_000 < p_close_irr < 980_000:
                price_toman = round(p_close_irr / 10.0)
                ytm_eff = ((100_000.0 / price_toman) ** (365.0 / days_left) - 1.0) * 100.0
                return round(ytm_eff, 2), f"https://www.tsetmc.com/instInfo/{ins_code}", float(price_toman), days_left
    except Exception:
        pass
    return None, None, None, None


async def fetch_live_market_data() -> MarketFeedResponse:
    """
    Concurrently fetch live market feeds from TGJU, Yahoo COMEX, IME, and TSETMC Akhza.
    """
    state = build_base_market_state()
    headers = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"}

    async with httpx.AsyncClient(timeout=5.5, follow_redirects=True, headers=headers) as client:
        xau_res, usd_res, goldbar_res, akhza_res = await asyncio.gather(
            _fetch_xau(client),
            _fetch_free_usd_toman(client),
            _fetch_ime_or_tgju_goldbar(client),
            _fetch_tsetmc_akhza(client),
            return_exceptions=True,
        )

    if isinstance(xau_res, float):
        state.macro.xau_usd = xau_res
    if isinstance(usd_res, float):
        state.macro.usd_toman_free = usd_res
    if isinstance(goldbar_res, tuple):
        spot_t, prev_t, src_url = goldbar_res
        if spot_t:
            state.macro.spot_goldbar_toman = spot_t
        if prev_t:
            state.goldbar_prev_toman = prev_t
        if src_url:
            state.source_urls["ime_goldbar"] = src_url
    if isinstance(akhza_res, tuple):
        ytm_pct, tsetmc_url, akhza_px, days_left = akhza_res
        if ytm_pct:
            state.macro.akhza_ytm_pct = ytm_pct
        if tsetmc_url:
            state.source_urls["akhza_ytm"] = tsetmc_url
        if akhza_px:
            state.akhza_sample.market_price_toman = akhza_px
        if days_left:
            state.akhza_sample.days_to_maturity = days_left

    state.option_chain = build_option_chain(
        state.macro.spot_goldbar_toman,
        state.macro.akhza_ytm_pct,
        state.days_to_expiry,
    )
    state.timestamp_tehran = datetime.now(TEHRAN_TZ).strftime("%Y-%m-%d %H:%M:%S %Z")
    return state
