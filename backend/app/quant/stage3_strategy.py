from __future__ import annotations

import math
from typing import Literal

from scipy.stats import norm

from app.models.schemas import (
    StrategyAnalyzeRequest,
    StrategyAnalyzeResponse,
    StrategyCurvePoint,
    StrategyHeatmapRow,
    StrategyLeg,
)
from app.quant.stage1_parity import _single_margin_calc
from app.quant.stage2_bsm import bsm_price_and_greeks


def _leg_value_at_spot(
    leg: StrategyLeg,
    spot_val: float,
    t_remaining: float,
    r_cont: float,
    q_cont: float,
    iv_shift_pct: float,
) -> float:
    if leg.leg_type == "spot":
        return spot_val

    k = leg.strike_toman or spot_val
    if t_remaining <= 1e-6:
        return max(0.0, spot_val - k) if leg.leg_type == "call" else max(0.0, k - spot_val)

    sigma = max(0.05, (leg.iv_pct + iv_shift_pct) / 100.0)
    return bsm_price_and_greeks(
        spot_val, k, t_remaining, r_cont, q_cont, sigma, leg.leg_type
    )["price"]


def _strategy_pnl_at_spot(
    legs: list[StrategyLeg],
    spot_val: float,
    t_remaining: float,
    r_cont: float,
    q_cont: float,
    iv_shift_pct: float,
    total_fees_toman: float,
) -> float:
    total = -total_fees_toman
    for leg in legs:
        sign = 1.0 if leg.side == "long" else -1.0
        val = _leg_value_at_spot(leg, spot_val, t_remaining, r_cont, q_cont, iv_shift_pct)
        total += sign * leg.qty * (val - leg.entry_price_toman)
    return total


def analyze_strategy(req: StrategyAnalyzeRequest) -> StrategyAnalyzeResponse:
    s0 = req.spot_toman
    t_total = req.days_to_expiry / 365.0
    t_eval_rem = max(0.0, (req.days_to_expiry - req.eval_days_elapsed) / 365.0)
    t_mid_rem = max(0.0, (req.days_to_expiry * 0.5) / 365.0)

    r_cont = math.log(1.0 + req.rate_eff_pct / 100.0)
    q_cont = req.convenience_yield_pct / 100.0

    # Net upfront cash flow (+ = debit paid, - = credit received) and commissions
    net_debit = 0.0
    total_fees = 0.0
    net_delta = 0.0
    net_gamma_1pct = 0.0
    net_theta_daily = 0.0
    net_vega_1pct = 0.0
    net_rho_1pct = 0.0

    ds_1pct = 0.01 * s0

    # Track GoldBar spot holdings for Covered Call margin offset
    spot_long_qty = sum(
        leg.qty for leg in req.legs if leg.leg_type == "spot" and leg.side == "long"
    )
    spot_short_qty = sum(
        leg.qty for leg in req.legs if leg.leg_type == "spot" and leg.side == "short"
    )
    net_spot_held = max(0, spot_long_qty - spot_short_qty)

    est_margin = 0.0
    covered_used = 0

    for leg in req.legs:
        sign = 1.0 if leg.side == "long" else -1.0
        notional = leg.qty * leg.entry_price_toman
        net_debit += sign * notional
        # Options commission (~0.25%) vs Spot CD commission (~0.12%)
        fee_rate = (req.commission_pct / 100.0) if leg.leg_type != "spot" else (req.commission_pct * 0.5 / 100.0)
        total_fees += notional * fee_rate

        if leg.leg_type == "spot":
            net_delta += sign * leg.qty
        else:
            k = leg.strike_toman or s0
            sig = max(0.05, (leg.iv_pct + req.iv_shift_pct) / 100.0)
            g = bsm_price_and_greeks(s0, k, t_total, r_cont, q_cont, sig, leg.leg_type)
            net_delta += sign * leg.qty * g["delta"]
            net_gamma_1pct += sign * leg.qty * (0.5 * g["gamma"] * ds_1pct * ds_1pct)
            net_theta_daily += sign * leg.qty * g["theta_daily"]
            net_vega_1pct += sign * leg.qty * g["vega_1pct"]
            net_rho_1pct += sign * leg.qty * g["rho_1pct"]

            if leg.side == "short":
                uncovered_qty = leg.qty
                if leg.leg_type == "call":
                    avail_cover = max(0, net_spot_held - covered_used)
                    cover_qty = min(uncovered_qty, avail_cover)
                    covered_used += cover_qty
                    uncovered_qty -= cover_qty
                if uncovered_qty > 0:
                    _, _, _, _, req_u, _ = _single_margin_calc(
                        leg.leg_type, s0, k, leg.entry_price_toman, 0.20, 0.10, 1.0
                    )
                    est_margin += req_u * uncovered_qty

    # Payoff curve over -25% .. +30% spot range (89 grid points)
    n_pts = 89
    min_s = s0 * 0.75
    max_s = s0 * 1.30
    curve: list[StrategyCurvePoint] = []
    for i in range(n_pts):
        sv = min_s + (i / (n_pts - 1)) * (max_s - min_s)
        p_exp = _strategy_pnl_at_spot(req.legs, sv, 0.0, r_cont, q_cont, 0.0, total_fees)
        p_eval = _strategy_pnl_at_spot(
            req.legs, sv, t_eval_rem, r_cont, q_cont, req.iv_shift_pct, total_fees
        )
        p_mid = _strategy_pnl_at_spot(
            req.legs, sv, t_mid_rem, r_cont, q_cont, req.iv_shift_pct, total_fees
        )
        curve.append(
            StrategyCurvePoint(
                spot_toman=round(sv),
                pct_move=round(((sv / s0) - 1.0) * 100.0, 2),
                pnl_expiry_toman=round(p_exp),
                pnl_eval_toman=round(p_eval),
                pnl_mid_toman=round(p_mid),
            )
        )

    # Breakeven spot detection at expiry via linear interpolation between adjacent grid points
    breakevens: list[float] = []
    for i in range(len(curve) - 1):
        y1 = curve[i].pnl_expiry_toman
        y2 = curve[i + 1].pnl_expiry_toman
        if (y1 <= 0 < y2) or (y1 >= 0 > y2):
            x1 = curve[i].spot_toman
            x2 = curve[i + 1].spot_toman
            frac = abs(y1) / (abs(y1) + abs(y2)) if (abs(y1) + abs(y2)) > 0 else 0.5
            be = round(x1 + frac * (x2 - x1))
            if not breakevens or abs(be - breakevens[-1]) > 5_000:
                breakevens.append(be)

    # Check net asymptotic slope on upside (S -> infinity) and downside (S -> 0)
    upside_slope = 0.0
    downside_slope = 0.0
    for leg in req.legs:
        sign = 1.0 if leg.side == "long" else -1.0
        if leg.leg_type == "spot":
            upside_slope += sign * leg.qty
            downside_slope -= sign * leg.qty
        elif leg.leg_type == "call":
            upside_slope += sign * leg.qty
        else:
            downside_slope += sign * leg.qty

    # Exact piecewise-linear expiry extrema across S = 0, all strikes, and upper cap
    corner_spots = [0.0, s0 * 0.5, s0, s0 * 2.0] + [
        leg.strike_toman for leg in req.legs if leg.strike_toman is not None
    ]
    corner_pnls = [
        _strategy_pnl_at_spot(req.legs, cs, 0.0, r_cont, q_cont, 0.0, total_fees)
        for cs in corner_spots
    ]
    max_profit_num = max(corner_pnls)
    min_loss_num = min(corner_pnls)

    max_profit_unlimited = upside_slope > 0.01
    max_loss_unlimited = upside_slope < -0.01

    # Probability of Profit (PoP %) at expiry under lognormal distribution
    # Sample 400 quantile points of N(0, 1) for arbitrary multi-leg payoff shapes
    sigma_pop = max(0.05, req.pop_vol_pct / 100.0)
    drift = (r_cont - q_cont - 0.5 * sigma_pop * sigma_pop) * t_total
    vol_sqrt_t = sigma_pop * math.sqrt(max(1e-6, t_total))
    pop_hits = 0
    n_q = 250
    for idx in range(n_q):
        u = (idx + 0.5) / n_q
        z = float(norm.ppf(u))
        s_term = s0 * math.exp(drift + vol_sqrt_t * z)
        if _strategy_pnl_at_spot(req.legs, s_term, 0.0, r_cont, q_cont, 0.0, total_fees) > 0:
            pop_hits += 1
    pop_pct = round((pop_hits / n_q) * 100.0, 1)

    # 2D Dual-Factor Shock Heatmap (XAU/USD x Free USD/Toman)
    xau_shocks = [-0.08, -0.04, 0.0, 0.04, 0.08]
    fx_shocks = [-0.06, -0.03, 0.0, 0.03, 0.06, 0.10]
    t_heat = 0.0 if req.heatmap_at_expiry else t_eval_rem
    iv_heat = 0.0 if req.heatmap_at_expiry else req.iv_shift_pct

    heatmap: list[StrategyHeatmapRow] = []
    for fx_s in fx_shocks:
        cells = []
        for xau_s in xau_shocks:
            s_new = s0 * (1.0 + xau_s) * (1.0 + fx_s)
            pnl_h = _strategy_pnl_at_spot(
                req.legs, s_new, t_heat, r_cont, q_cont, iv_heat, total_fees
            )
            cells.append(
                {
                    "xau_shock_pct": round(xau_s * 100, 1),
                    "spot_toman": round(s_new),
                    "pnl_toman": round(pnl_h),
                }
            )
        heatmap.append(
            StrategyHeatmapRow(
                fx_shock_pct=round(fx_s * 100, 1),
                cells=cells,
            )
        )

    return StrategyAnalyzeResponse(
        net_debit_toman=round(net_debit),
        total_fees_toman=round(total_fees),
        estimated_margin_toman=round(est_margin),
        max_profit_toman=None if max_profit_unlimited else round(max_profit_num),
        max_loss_toman=None if max_loss_unlimited else round(min_loss_num),
        breakevens_toman=breakevens,
        pop_pct=pop_pct,
        net_delta=round(net_delta, 3),
        net_gamma_1pct_toman=round(net_gamma_1pct),
        net_theta_daily_toman=round(net_theta_daily),
        net_vega_1pct_toman=round(net_vega_1pct),
        net_rho_1pct_toman=round(net_rho_1pct),
        curve=curve,
        heatmap=heatmap,
    )
