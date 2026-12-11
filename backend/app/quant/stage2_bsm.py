from __future__ import annotations

import math
from typing import Literal

from scipy.optimize import brentq
from scipy.stats import norm

from app.models.schemas import (
    BsmContractMetrics,
    OptionChainBsmRequest,
    OptionChainBsmResponse,
    OptionChainBsmRow,
    OptionQuoteRow,
)


def bsm_price_and_greeks(
    s: float,
    k: float,
    t: float,
    r_cont: float,
    q_cont: float,
    sigma: float,
    opt_type: Literal["call", "put"],
) -> dict[str, float]:
    """
    Black-Scholes-Merton (1973, JPE) European option price and Greeks.
    Returns:
      - price: Fair value (Toman)
      - delta: dV/dS
      - gamma: d2V/dS2
      - theta_daily: dV/dt per calendar day (Toman/day, negative for long options)
      - vega_1pct: dV/d(sigma) per +1% (0.01) volatility increase (Toman)
      - rho_1pct: dV/d(r) per +1% (0.01) continuous interest rate increase (Toman)
    """
    if t <= 1e-8 or sigma <= 1e-8:
        intrinsic = max(0.0, s - k) if opt_type == "call" else max(0.0, k - s)
        delta = (1.0 if s > k else 0.0) if opt_type == "call" else (-1.0 if s < k else 0.0)
        return {
            "price": intrinsic,
            "delta": delta,
            "gamma": 0.0,
            "theta_daily": 0.0,
            "vega_1pct": 0.0,
            "rho_1pct": 0.0,
        }

    sqrt_t = math.sqrt(t)
    d1 = (math.log(s / k) + (r_cont - q_cont + 0.5 * sigma * sigma) * t) / (sigma * sqrt_t)
    d2 = d1 - sigma * sqrt_t

    df_r = math.exp(-r_cont * t)
    df_q = math.exp(-q_cont * t)
    nd1 = float(norm.cdf(d1))
    nd2 = float(norm.cdf(d2))
    pdf_d1 = float(norm.pdf(d1))

    if opt_type == "call":
        price = s * df_q * nd1 - k * df_r * nd2
        delta = df_q * nd1
        theta_annual = (
            -(s * df_q * pdf_d1 * sigma) / (2.0 * sqrt_t)
            - r_cont * k * df_r * nd2
            + q_cont * s * df_q * nd1
        )
        rho_1pct = (k * t * df_r * nd2) * 0.01
    else:
        n_minus_d1 = float(norm.cdf(-d1))
        n_minus_d2 = float(norm.cdf(-d2))
        price = k * df_r * n_minus_d2 - s * df_q * n_minus_d1
        delta = df_q * (nd1 - 1.0)
        theta_annual = (
            -(s * df_q * pdf_d1 * sigma) / (2.0 * sqrt_t)
            + r_cont * k * df_r * n_minus_d2
            - q_cont * s * df_q * n_minus_d1
        )
        rho_1pct = -(k * t * df_r * n_minus_d2) * 0.01

    gamma = (df_q * pdf_d1) / (s * sigma * sqrt_t)
    theta_daily = theta_annual / 365.0
    vega_1pct = (s * df_q * pdf_d1 * sqrt_t) * 0.01

    return {
        "price": price,
        "delta": delta,
        "gamma": gamma,
        "theta_daily": theta_daily,
        "vega_1pct": vega_1pct,
        "rho_1pct": rho_1pct,
    }


def implied_volatility(
    market_price: float,
    s: float,
    k: float,
    t: float,
    r_cont: float,
    q_cont: float,
    opt_type: Literal["call", "put"],
) -> float | None:
    """
    Invert BSM formula using Brent's method to recover implied volatility sigma.
    Returns None if market price violates no-arbitrage lower bound.
    """
    if t <= 1e-8 or market_price <= 0:
        return None
    df_r = math.exp(-r_cont * t)
    df_q = math.exp(-q_cont * t)
    lower_bound = (
        max(0.0, s * df_q - k * df_r)
        if opt_type == "call"
        else max(0.0, k * df_r - s * df_q)
    )
    if market_price <= lower_bound + 1e-6:
        return None

    def obj(vol: float) -> float:
        return bsm_price_and_greeks(s, k, t, r_cont, q_cont, vol, opt_type)["price"] - market_price

    try:
        return float(brentq(obj, 0.01, 4.0, xtol=1e-5, maxiter=80))
    except Exception:
        return None


def leland_adjusted_vols(
    sigma: float,
    tx_cost_one_way: float,
    rebalance_days: float,
) -> tuple[float, float, float]:
    """
    Leland (1985, Journal of Finance): Option pricing under proportional transaction costs.
      Le = sqrt(2 / pi) * k_tc / (sigma * sqrt(dt))
      sigma_ask = sigma * sqrt(1 + Le)
      sigma_bid = sigma * sqrt(max(0.05, 1 - Le))
    """
    dt = max(1e-5, rebalance_days / 250.0)
    if sigma <= 1e-6 or tx_cost_one_way <= 0:
        return 0.0, sigma, sigma
    le = math.sqrt(2.0 / math.pi) * tx_cost_one_way / (sigma * math.sqrt(dt))
    sigma_ask = sigma * math.sqrt(1.0 + le)
    sigma_bid = sigma * math.sqrt(max(0.05, 1.0 - le))
    return le, sigma_bid, sigma_ask


def _evaluate_side(
    s: float,
    k: float,
    t: float,
    r_cont: float,
    q_cont: float,
    base_sigma: float,
    tx_cost_one_way: float,
    rebalance_days: float,
    bid: float,
    ask: float,
    last_px: float,
    symbol: str,
    opt_type: Literal["call", "put"],
) -> BsmContractMetrics:
    mid = 0.5 * (bid + ask)
    iv = implied_volatility(mid, s, k, t, r_cont, q_cont, opt_type)
    # Evaluate Greeks at implied vol when valid, else fallback to model base_sigma
    greek_vol = iv if iv is not None else base_sigma
    g = bsm_price_and_greeks(s, k, t, r_cont, q_cont, greek_vol, opt_type)
    fair = bsm_price_and_greeks(s, k, t, r_cont, q_cont, base_sigma, opt_type)["price"]

    le, sig_bid, sig_ask = leland_adjusted_vols(base_sigma, tx_cost_one_way, rebalance_days)
    leland_bid = bsm_price_and_greeks(s, k, t, r_cont, q_cont, sig_bid, opt_type)["price"]
    leland_ask = bsm_price_and_greeks(s, k, t, r_cont, q_cont, sig_ask, opt_type)["price"]

    if ask < leland_bid:
        signal: Literal["UNDERPRICED_BUY", "OVERPRICED_SELL", "FAIR_IN_BAND"] = "UNDERPRICED_BUY"
        edge = leland_bid - ask
    elif bid > leland_ask:
        signal = "OVERPRICED_SELL"
        edge = bid - leland_ask
    else:
        signal = "FAIR_IN_BAND"
        edge = mid - fair

    # Expected P&L impact for a +1% spot move via 2nd-order Taylor expansion: Delta*dS + 0.5*Gamma*dS^2
    ds_1pct = 0.01 * s
    gamma_1pct_pnl = 0.5 * g["gamma"] * (ds_1pct ** 2)

    return BsmContractMetrics(
        symbol=symbol,
        bid_toman=round(bid),
        ask_toman=round(ask),
        mid_toman=round(mid),
        last_toman=round(last_px),
        bsm_fair_toman=round(fair),
        leland_bid_toman=round(leland_bid),
        leland_ask_toman=round(leland_ask),
        implied_vol_pct=round(iv * 100.0, 2) if iv is not None else None,
        delta=round(g["delta"], 4),
        gamma=round(g["gamma"], 9),
        gamma_1pct_toman=round(gamma_1pct_pnl),
        theta_daily_toman=round(g["theta_daily"]),
        vega_1pct_toman=round(g["vega_1pct"]),
        rho_1pct_toman=round(g["rho_1pct"]),
        signal=signal,
        edge_toman=round(edge),
    )


def analyze_option_chain_bsm(
    req: OptionChainBsmRequest,
    chain: list[OptionQuoteRow],
) -> OptionChainBsmResponse:
    t = req.days_to_expiry / 365.0
    r_cont = math.log(1.0 + req.rate_eff_pct / 100.0)
    q_cont = req.convenience_yield_pct / 100.0
    base_sigma = req.base_vol_pct / 100.0
    tx_one_way = req.tx_cost_one_way_pct / 100.0

    le, sig_bid, sig_ask = leland_adjusted_vols(base_sigma, tx_one_way, req.rebalance_days)

    rows: list[OptionChainBsmRow] = []
    for row in chain:
        moneyness_pct = ((row.strike_toman / req.spot_toman) - 1.0) * 100.0
        call_m = _evaluate_side(
            req.spot_toman,
            row.strike_toman,
            t,
            r_cont,
            q_cont,
            base_sigma,
            tx_one_way,
            req.rebalance_days,
            row.call_bid_toman,
            row.call_ask_toman,
            row.call_last_toman,
            row.call_symbol,
            "call",
        )
        put_m = _evaluate_side(
            req.spot_toman,
            row.strike_toman,
            t,
            r_cont,
            q_cont,
            base_sigma,
            tx_one_way,
            req.rebalance_days,
            row.put_bid_toman,
            row.put_ask_toman,
            row.put_last_toman,
            row.put_symbol,
            "put",
        )
        rows.append(
            OptionChainBsmRow(
                strike_toman=row.strike_toman,
                moneyness_pct=round(moneyness_pct, 2),
                call=call_m,
                put=put_m,
            )
        )

    return OptionChainBsmResponse(
        spot_toman=req.spot_toman,
        days_to_expiry=req.days_to_expiry,
        r_cont_pct=round(r_cont * 100.0, 2),
        leland_number=round(le, 4),
        leland_vol_bid_pct=round(sig_bid * 100.0, 2),
        leland_vol_ask_pct=round(sig_ask * 100.0, 2),
        rows=rows,
    )
