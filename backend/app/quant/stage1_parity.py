from __future__ import annotations

import math
from typing import Literal

from app.models.schemas import (
    AkhzaYtmRequest,
    AkhzaYtmResult,
    MacroInputs,
    MarginRequest,
    MarginResult,
    MarginScenarioPoint,
    ParityResult,
    PutCallParityRequest,
    PutCallParityResult,
)

TROY_OUNCE_GRAMS = 31.1034768


def compute_akhza_ytm(req: AkhzaYtmRequest) -> AkhzaYtmResult:
    """
    Calculate Islamic Treasury Bill (Akhza) yield-to-maturity from its zero-coupon discount price:
      - Effective Annual YTM: (F / P)^(365 / d) - 1
      - Simple Annualized Yield: ((F - P) / P) * (365 / d)
      - Continuous Rate (for BSM / Put-Call Parity): (365 / d) * ln(F / P)
    """
    ratio = req.face_value_toman / req.market_price_toman
    ann_factor = 365.0 / req.days_to_maturity

    ytm_eff = (ratio ** ann_factor) - 1.0
    ytm_simple = (ratio - 1.0) * ann_factor
    r_cont = ann_factor * math.log(ratio)
    discount_pct = (1.0 - (req.market_price_toman / req.face_value_toman)) * 100.0

    return AkhzaYtmResult(
        ytm_effective_pct=round(ytm_eff * 100.0, 2),
        ytm_simple_pct=round(ytm_simple * 100.0, 2),
        continuous_rate_pct=round(r_cont * 100.0, 2),
        discount_pct=round(discount_pct, 2),
    )


def compute_iran_gold_parity(macro: MacroInputs) -> ParityResult:
    """
    Decompose domestic IME GoldBar price (in Toman) into:
      1) Global gold ounce (XAU/USD) converted via free-market USD/Toman
      2) Purity adjustment (995/1000 standard IME bullion vs fine ounce)
      3) Import/customs friction
      4) Domestic bubble / convenience premium b(t)
    """
    parity_1g_toman = (
        (macro.xau_usd * macro.usd_toman_free) / TROY_OUNCE_GRAMS
    ) * macro.purity * (1.0 + macro.customs_friction_pct)

    parity_contract_toman = parity_1g_toman * macro.contract_grams
    spot_contract_toman = macro.spot_goldbar_toman
    spot_1g_toman = spot_contract_toman / macro.contract_grams

    bubble_toman = spot_contract_toman - parity_contract_toman
    bubble_pct = ((spot_contract_toman / parity_contract_toman) - 1.0) * 100.0

    implied_fx_toman = (
        spot_1g_toman * TROY_OUNCE_GRAMS
    ) / (macro.xau_usd * macro.purity * (1.0 + macro.customs_friction_pct))
    fx_spread_pct = ((implied_fx_toman / macro.usd_toman_free) - 1.0) * 100.0

    xau_shocks = [-0.06, -0.03, 0.0, 0.03, 0.06]
    fx_shocks = [-0.06, -0.03, 0.0, 0.03, 0.06, 0.09]
    sensitivity_grid: list[dict] = []
    for fx_s in fx_shocks:
        fx_val = macro.usd_toman_free * (1.0 + fx_s)
        row_cells = []
        for xau_s in xau_shocks:
            xau_val = macro.xau_usd * (1.0 + xau_s)
            p_contract = (
                (xau_val * fx_val) / TROY_OUNCE_GRAMS
                * macro.purity
                * (1.0 + macro.customs_friction_pct)
                * macro.contract_grams
            )
            row_cells.append(
                {
                    "xau_shock_pct": round(xau_s * 100, 1),
                    "xau_usd": round(xau_val, 2),
                    "parity_contract_toman": round(p_contract),
                    "pct_vs_spot": round(((p_contract / spot_contract_toman) - 1.0) * 100.0, 2),
                }
            )
        sensitivity_grid.append(
            {
                "fx_shock_pct": round(fx_s * 100, 1),
                "usd_toman": round(fx_val),
                "cells": row_cells,
            }
        )

    return ParityResult(
        parity_1g_toman=round(parity_1g_toman, 2),
        parity_contract_toman=round(parity_contract_toman, 2),
        spot_1g_toman=round(spot_1g_toman, 2),
        spot_contract_toman=round(spot_contract_toman, 2),
        bubble_toman=round(bubble_toman, 2),
        bubble_pct=round(bubble_pct, 3),
        implied_fx_toman=round(implied_fx_toman, 2),
        fx_spread_pct=round(fx_spread_pct, 3),
        sensitivity_grid=sensitivity_grid,
    )


def compute_put_call_parity(req: PutCallParityRequest) -> PutCallParityResult:
    """
    European Put-Call Parity (Stoll 1969 / Hull Ch. 11):
        C - P = S * exp(-q * T) - K * exp(-r * T)
    """
    t = req.days_to_expiry / 365.0
    # Convert benchmark effective annual rate (Akhza YTM) to continuous rate for exp(-r*T)
    r_bench_eff = req.benchmark_rate_pct / 100.0
    r_bench_cont = math.log(1.0 + r_bench_eff)
    q = req.convenience_yield_pct / 100.0

    spot_adj = req.spot_toman * math.exp(-q * t)
    market_cp_diff = req.call_price_toman - req.put_price_toman
    theo_cp_diff = spot_adj - req.strike_toman * math.exp(-r_bench_cont * t)
    parity_residual = market_cp_diff - theo_cp_diff

    pv_k_implied = spot_adj - market_cp_diff
    if pv_k_implied > 0:
        r_cont = -math.log(pv_k_implied / req.strike_toman) / t
        r_eff = math.exp(r_cont) - 1.0
    else:
        r_cont = float("nan")
        r_eff = float("nan")

    r_cont_pct = round(r_cont * 100.0, 2) if math.isfinite(r_cont) else 999.0
    r_eff_pct = round(r_eff * 100.0, 2) if math.isfinite(r_eff) else 999.0
    rate_spread_pct = round(r_eff_pct - req.benchmark_rate_pct, 2)

    estimated_tx_cost = req.spot_toman * (req.tx_cost_pct / 100.0)
    net_arb_edge = abs(parity_residual) - estimated_tx_cost

    if parity_residual > estimated_tx_cost:
        signal: Literal["CONVERSION_ARB", "REVERSAL_ARB", "NO_ARB_BAND"] = "CONVERSION_ARB"
        explanation = (
            "Call is overpriced relative to Put + Spot (or implied carry rate exceeds Akhza YTM). "
            "Conversion: Long GoldBar CD + Short Call + Long Put locks in above-benchmark synthetic yield."
        )
    elif parity_residual < -estimated_tx_cost:
        signal = "REVERSAL_ARB"
        explanation = (
            "Put is overpriced relative to Call (or implied carry rate is below Akhza YTM). "
            "Reversal: Long Call + Short Put + Short underlying/futures captures cheap financing."
        )
    else:
        signal = "NO_ARB_BAND"
        explanation = (
            "Parity residual lies within estimated IME commissions and bid-ask slippage; "
            "no riskless conversion/reversal arbitrage after costs."
        )

    return PutCallParityResult(
        time_years=round(t, 5),
        market_cp_diff_toman=round(market_cp_diff, 2),
        theo_cp_diff_toman=round(theo_cp_diff, 2),
        parity_residual_toman=round(parity_residual, 2),
        pv_strike_implied_toman=round(pv_k_implied, 2),
        implied_rate_cont_pct=r_cont_pct,
        implied_rate_eff_pct=r_eff_pct,
        rate_spread_vs_benchmark_pct=rate_spread_pct,
        arbitrage_signal=signal,
        arbitrage_explanation=explanation,
        estimated_tx_cost_toman=round(estimated_tx_cost, 2),
        net_arb_edge_toman=round(net_arb_edge, 2),
    )


def _single_margin_calc(
    option_type: Literal["call", "put"],
    spot: float,
    strike: float,
    opt_close: float,
    risk_a: float,
    risk_b: float,
    mult: float,
) -> tuple[float, float, float, float, float, Literal["TERM_1_UNDERLYING_RISK", "TERM_2_STRIKE_FLOOR"]]:
    if option_type == "call":
        intrinsic = max(0.0, spot - strike)
        otm = max(0.0, strike - spot)
    else:
        intrinsic = max(0.0, strike - spot)
        otm = max(0.0, spot - strike)

    term_1 = opt_close + risk_a * spot - otm
    term_2 = opt_close + risk_b * strike
    if term_1 >= term_2:
        req_unit = term_1 * mult
        binding: Literal["TERM_1_UNDERLYING_RISK", "TERM_2_STRIKE_FLOOR"] = "TERM_1_UNDERLYING_RISK"
    else:
        req_unit = term_2 * mult
        binding = "TERM_2_STRIKE_FLOOR"
    return intrinsic * mult, otm * mult, term_1 * mult, term_2 * mult, max(0.0, req_unit), binding


def compute_ime_margin(req: MarginRequest) -> MarginResult:
    """
    Compute IME Option Seller Required Margin, 70% Maintenance Margin,
    Covered Call relief, and stress-scenario Margin Call triggers (all in Toman).
    """
    s = req.spot_toman
    k = req.strike_toman
    mult = req.contract_multiplier
    n = req.num_contracts

    if abs(s - k) / k < 0.0025:
        moneyness: Literal["ITM", "ATM", "OTM"] = "ATM"
    elif (req.option_type == "call" and s > k) or (req.option_type == "put" and s < k):
        moneyness = "ITM"
    else:
        moneyness = "OTM"

    intrinsic_u, otm_u, term1_u, term2_u, req_u, binding = _single_margin_calc(
        req.option_type, s, k, req.option_close_toman, req.risk_factor_a, req.risk_factor_b, mult
    )

    premium_received = req.option_close_toman * mult * n
    covered_collateral_value = s * mult * n if (req.option_type == "call" and req.is_covered_call) else 0.0

    if req.option_type == "call" and req.is_covered_call:
        req_u = 0.0
        maint_u = 0.0
        total_req = 0.0
        total_maint = 0.0
        binding_out: Literal["TERM_1_UNDERLYING_RISK", "TERM_2_STRIKE_FLOOR", "COVERED_COLLATERAL"] = "COVERED_COLLATERAL"
        net_capital = max(0.0, covered_collateral_value - premium_received)
        static_return_pct = (premium_received / covered_collateral_value) * 100.0 if covered_collateral_value > 0 else 0.0
    else:
        maint_u = req_u * req.maintenance_ratio
        total_req = req_u * n
        total_maint = maint_u * n
        binding_out = binding
        net_capital = max(0.0, total_req - premium_received)
        static_return_pct = (premium_received / total_req) * 100.0 if total_req > 0 else 0.0

    starting_equity = req.account_cash_toman if req.account_cash_toman is not None else total_req

    shocks = [-0.20, -0.15, -0.10, -0.05, 0.0, 0.05, 0.10, 0.15, 0.20, 0.25]
    scenarios: list[MarginScenarioPoint] = []
    for sh in shocks:
        s_shock = s * (1.0 + sh)
        if req.option_type == "call":
            intrinsic_new = max(0.0, s_shock - k)
            intrinsic_old = max(0.0, s - k)
        else:
            intrinsic_new = max(0.0, k - s_shock)
            intrinsic_old = max(0.0, k - s)

        est_opt_close = max(req.option_close_toman * 0.25, req.option_close_toman + (intrinsic_new - intrinsic_old))
        pnl_toman = (req.option_close_toman - est_opt_close) * mult * n

        if req.option_type == "call" and req.is_covered_call:
            equity = (s_shock - s) * mult * n + pnl_toman + premium_received
            scenarios.append(
                MarginScenarioPoint(
                    shock_pct=round(sh * 100, 1),
                    spot_toman=round(s_shock),
                    required_margin_toman=0.0,
                    maintenance_margin_toman=0.0,
                    estimated_equity_toman=round(equity),
                    status="COVERED",
                )
            )
        else:
            _, _, _, _, req_new_u, _ = _single_margin_calc(
                req.option_type, s_shock, k, est_opt_close, req.risk_factor_a, req.risk_factor_b, mult
            )
            req_new = req_new_u * n
            maint_new = req_new * req.maintenance_ratio
            equity = starting_equity + pnl_toman
            if equity < maint_new:
                st: Literal["SAFE", "AT_RISK", "MARGIN_CALL", "COVERED"] = "MARGIN_CALL"
            elif equity < req_new:
                st = "AT_RISK"
            else:
                st = "SAFE"
            scenarios.append(
                MarginScenarioPoint(
                    shock_pct=round(sh * 100, 1),
                    spot_toman=round(s_shock),
                    required_margin_toman=round(req_new),
                    maintenance_margin_toman=round(maint_new),
                    estimated_equity_toman=round(equity),
                    status=st,
                )
            )

    margin_call_trigger: float | None = None
    if not (req.option_type == "call" and req.is_covered_call):
        if req.option_type == "call":
            lo, hi = s, s * 3.0
            for _ in range(40):
                mid = 0.5 * (lo + hi)
                est_close = max(req.option_close_toman * 0.25, req.option_close_toman + max(0.0, mid - k) - max(0.0, s - k))
                _, _, _, _, r_u, _ = _single_margin_calc("call", mid, k, est_close, req.risk_factor_a, req.risk_factor_b, mult)
                eq = starting_equity + (req.option_close_toman - est_close) * mult * n
                if eq >= r_u * n * req.maintenance_ratio:
                    lo = mid
                else:
                    hi = mid
            margin_call_trigger = round(hi) if hi < s * 2.95 else None
        else:
            lo, hi = s * 0.1, s
            for _ in range(40):
                mid = 0.5 * (lo + hi)
                est_close = max(req.option_close_toman * 0.25, req.option_close_toman + max(0.0, k - mid) - max(0.0, k - s))
                _, _, _, _, r_u, _ = _single_margin_calc("put", mid, k, est_close, req.risk_factor_a, req.risk_factor_b, mult)
                eq = starting_equity + (req.option_close_toman - est_close) * mult * n
                if eq >= r_u * n * req.maintenance_ratio:
                    hi = mid
                else:
                    lo = mid
            margin_call_trigger = round(lo) if lo > s * 0.11 else None

    return MarginResult(
        moneyness=moneyness,
        intrinsic_per_contract_toman=round(intrinsic_u, 2),
        otm_per_contract_toman=round(otm_u, 2),
        term_1_toman=round(term1_u, 2),
        term_2_toman=round(term2_u, 2),
        binding_term=binding_out,
        required_margin_per_contract_toman=round(req_u, 2),
        maintenance_margin_per_contract_toman=round(maint_u, 2),
        total_required_margin_toman=round(total_req, 2),
        total_maintenance_margin_toman=round(total_maint, 2),
        premium_received_toman=round(premium_received, 2),
        net_capital_at_risk_toman=round(net_capital, 2),
        margin_call_spot_trigger_toman=margin_call_trigger,
        covered_collateral_value_toman=round(covered_collateral_value, 2),
        static_return_pct=round(static_return_pct, 2),
        scenarios=scenarios,
    )
