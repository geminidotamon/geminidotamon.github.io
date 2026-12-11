from __future__ import annotations

import math
from typing import Literal

import numpy as np

from app.models.schemas import (
    AdvisorRequest,
    AdvisorResponse,
    ChecklistItem,
    HedgingComparisonRow,
    OptionQuoteRow,
    RecommendedStrategy,
    StrategyLeg,
)
from app.quant.stage1_parity import _single_margin_calc
from app.quant.stage2_bsm import bsm_price_and_greeks, leland_adjusted_vols


def _simulate_svj_terminal(
    s0: float,
    days: int,
    r_cont: float,
    v0: float,
    theta: float,
    kappa: float,
    xi: float,
    rho_sv: float,
    lam: float,
    mu_j: float,
    sigma_j: float,
    n_paths: int = 2000,
    drift_shift: float = 0.0,
) -> np.ndarray:
    rng = np.random.default_rng(seed=101)
    t = days / 365.0
    n_steps = max(10, days)
    dt = t / n_steps
    sqrt_dt = math.sqrt(dt)
    k_bar = math.exp(mu_j + 0.5 * sigma_j * sigma_j) - 1.0

    log_s = np.full(n_paths, math.log(s0), dtype=float)
    v = np.full(n_paths, v0, dtype=float)

    for step in range(n_steps):
        is_wknd = (step % 5) == 0
        lam_step = lam * dt * (1.8 if is_wknd else 0.8)
        z1 = rng.standard_normal(n_paths)
        z2 = rng.standard_normal(n_paths)
        z_v = rho_sv * z1 + math.sqrt(max(0.0, 1.0 - rho_sv * rho_sv)) * z2
        v_pos = np.maximum(v, 1e-8)
        sqrt_v = np.sqrt(v_pos)

        n_jumps = rng.poisson(lam_step, size=n_paths)
        jump_sum = np.where(
            n_jumps > 0,
            n_jumps * mu_j + np.sqrt(np.maximum(n_jumps, 0)) * sigma_j * rng.standard_normal(n_paths),
            0.0,
        )
        log_s += (r_cont + drift_shift - lam * k_bar - 0.5 * v_pos) * dt + sqrt_v * sqrt_dt * z1 + jump_sum
        v = np.maximum(v + kappa * (theta - v_pos) * dt + xi * sqrt_v * sqrt_dt * z_v, 1e-6)

    return np.exp(log_s)


def _evaluate_candidate(
    name: str,
    category: str,
    rationale: str,
    legs: list[StrategyLeg],
    s0: float,
    s_term: np.ndarray,
    held_cds: int,
    cash_toman: float,
    max_risk_budget_toman: float,
    kelly_fraction: float,
) -> RecommendedStrategy:
    """Evaluate a 1-unit base strategy across SVJ terminal draws, IME margin, and Fractional Kelly sizing."""
    unit_debit = 0.0
    unit_fees = 0.0
    unit_margin = 0.0
    spot_long = sum(l.qty for l in legs if l.leg_type == "spot" and l.side == "long")
    spot_short = sum(l.qty for l in legs if l.leg_type == "spot" and l.side == "short")
    # If user already holds spot CDs, covered call doesn't require fresh cash to buy spot
    fresh_spot_needed = max(0, spot_long - held_cds)
    net_spot_cover = max(spot_long, held_cds) - spot_short
    covered_used = 0

    pnl_unit = np.zeros_like(s_term)

    for leg in legs:
        sign = 1.0 if leg.side == "long" else -1.0
        notional = leg.qty * leg.entry_price_toman
        fee_r = 0.0025 if leg.leg_type != "spot" else 0.0012
        unit_fees += notional * fee_r

        if leg.leg_type == "spot":
            unit_debit += sign * notional
            pnl_unit += sign * leg.qty * (s_term - leg.entry_price_toman)
        else:
            k = leg.strike_toman or s0
            unit_debit += sign * notional
            payoff = np.maximum(0.0, s_term - k) if leg.leg_type == "call" else np.maximum(0.0, k - s_term)
            pnl_unit += sign * leg.qty * (payoff - leg.entry_price_toman)
            if leg.side == "short":
                uncov = leg.qty
                if leg.leg_type == "call":
                    avail = max(0, net_spot_cover - covered_used)
                    cov = min(uncov, avail)
                    covered_used += cov
                    uncov -= cov
                if uncov > 0:
                    _, _, _, _, req_u, _ = _single_margin_calc(
                        leg.leg_type, s0, k, leg.entry_price_toman, 0.20, 0.10, 1.0
                    )
                    unit_margin += req_u * uncov

    pnl_unit -= unit_fees

    # Effective cash needed per 1 base set (recognizing already-held GoldBar CDs)
    cash_for_spot = fresh_spot_needed * s0
    option_cash = sum(
        (1.0 if l.side == "long" else -1.0) * l.qty * l.entry_price_toman
        for l in legs
        if l.leg_type != "spot"
    )
    capital_per_unit = max(50_000.0, cash_for_spot + max(0.0, option_cash) + unit_margin + unit_fees)

    exp_pnl = float(np.mean(pnl_unit))
    pop_pct = float(np.mean(pnl_unit > 0.0) * 100.0)
    p05 = float(np.percentile(pnl_unit, 5.0))
    tail = pnl_unit[pnl_unit <= p05]
    cvar_95_loss = float(max(1.0, -np.mean(tail))) if len(tail) > 0 else max(1.0, -p05)
    std_pnl = float(np.std(pnl_unit))

    # Fractional Kelly sizing relative to capital_per_unit, bounded by cash & CVaR risk budget
    ret_arr = pnl_unit / capital_per_unit
    e_r = float(np.mean(ret_arr))
    e_r2 = float(np.mean(ret_arr ** 2))
    kelly_weight = max(0.0, min(1.0, kelly_fraction * (e_r / max(1e-6, e_r2)))) if e_r > 0 else 0.15

    max_units_cash = cash_toman / capital_per_unit
    max_units_risk = max_risk_budget_toman / cvar_95_loss
    max_units_ime = 2000.0 / max(1, max(l.qty for l in legs))

    # If strategy relies on held GoldBar CDs (Covered Call / Collar / Protective Put), cap at held_cds if held > 0
    if spot_long > 0 and held_cds > 0 and ("Covered" in name or "Collar" in name or "Protective" in name):
        max_units_held = held_cds / max(1, spot_long)
        max_feasible = min(max_units_cash + max_units_held, max_units_risk, max_units_ime)
    else:
        max_feasible = min(max_units_cash, max_units_risk, max_units_ime)

    recommended_sets = max(1, int(math.floor(min(max_feasible, max(1.0, (cash_toman * kelly_weight) / capital_per_unit)))))
    if spot_long > 0 and held_cds >= spot_long and ("Covered" in name or "Collar" in name or "Protective" in name):
        recommended_sets = max(1, min(recommended_sets, held_cds // spot_long))

    # Risk-adjusted composite score (Sharpe + PoP + capped Return/CVaR + ROI efficiency)
    exp_roi_pct = (exp_pnl / capital_per_unit) * 100.0
    sharpe_like = exp_pnl / max(1.0, std_pnl)
    cvar_ratio_pts = max(-15.0, min(15.0, (exp_pnl / cvar_95_loss) * 5.0))
    roi_pts = max(-10.0, min(15.0, exp_roi_pct * 0.4))
    score = round(45.0 + 20.0 * sharpe_like + 0.25 * (pop_pct - 50.0) + cvar_ratio_pts + roi_pts, 1)

    return RecommendedStrategy(
        name=name,
        category=category,
        rationale=rationale,
        score=max(0.0, min(99.9, score)),
        recommended_sets=recommended_sets,
        capital_required_toman=round(capital_per_unit * recommended_sets),
        margin_required_toman=round(unit_margin * recommended_sets),
        expected_pnl_toman=round(exp_pnl * recommended_sets),
        expected_roi_pct=round(exp_roi_pct, 2),
        pop_pct=round(pop_pct, 1),
        cvar95_loss_toman=round(cvar_95_loss * recommended_sets),
        kelly_allocation_pct=round(kelly_weight * 100.0, 1),
        legs=legs,
    )


def _bcc_hedging_benchmark(
    s0: float,
    k_atm: float,
    days: int,
    r_cont: float,
    v0: float,
    theta: float,
    kappa: float,
    xi: float,
    rho_sv: float,
    lam: float,
    mu_j: float,
    sigma_j: float,
    rebalance_days: float,
    tx_cost_pct: float,
) -> list[HedgingComparisonRow]:
    """
    Bakshi, Cao & Chen (1997, JF) discrete delta-hedging benchmark over 400 SVJ paths:
      1) Standard BSM Delta
      2) Leland (1985) Transaction-Cost Adjusted Delta
      3) SVJ Minimum-Variance Smile Delta: Delta_BSM + Vega * (rho_sv * xi) / (S * sqrt(v))
    """
    rng = np.random.default_rng(seed=77)
    n_paths = 400
    t_total = days / 365.0
    n_rebal = max(4, int(round(days / max(0.5, rebalance_days))))
    dt = t_total / n_rebal
    sqrt_dt = math.sqrt(dt)
    sig0 = math.sqrt(v0)
    tx_rate = tx_cost_pct / 100.0
    k_bar = math.exp(mu_j + 0.5 * sigma_j * sigma_j) - 1.0

    _, _, sig_leland_ask = leland_adjusted_vols(sig0, tx_rate, rebalance_days)

    # Simulate underlying + variance trajectories
    s_paths = np.full(n_paths, s0, dtype=float)
    v_paths = np.full(n_paths, v0, dtype=float)

    opt0 = bsm_price_and_greeks(s0, k_atm, t_total, r_cont, 0.0, sig0, "call")["price"]

    results: list[HedgingComparisonRow] = []
    # Pre-generate path trajectories so all 3 hedgers face identical realized paths
    s_traj = np.zeros((n_rebal + 1, n_paths), dtype=float)
    v_traj = np.zeros((n_rebal + 1, n_paths), dtype=float)
    s_traj[0] = s_paths
    v_traj[0] = v_paths

    for step in range(n_rebal):
        z1 = rng.standard_normal(n_paths)
        z2 = rng.standard_normal(n_paths)
        zv = rho_sv * z1 + math.sqrt(max(0.0, 1.0 - rho_sv * rho_sv)) * z2
        vp = np.maximum(v_traj[step], 1e-8)
        nj = rng.poisson(lam * dt, size=n_paths)
        js = np.where(
            nj > 0,
            nj * mu_j + np.sqrt(np.maximum(nj, 0)) * sigma_j * rng.standard_normal(n_paths),
            0.0,
        )
        s_traj[step + 1] = s_traj[step] * np.exp(
            (r_cont - lam * k_bar - 0.5 * vp) * dt + np.sqrt(vp) * sqrt_dt * z1 + js
        )
        v_traj[step + 1] = np.maximum(
            vp + kappa * (theta - vp) * dt + xi * np.sqrt(vp) * sqrt_dt * zv,
            1e-6,
        )

    for mode, label in [
        ("bsm", "BSM Delta (1973)"),
        ("leland", "Leland Delta (1985)"),
        ("bcc_mv", "BCC Smile-Adjusted Delta (1997)"),
    ]:
        cash_acc = np.full(n_paths, opt0, dtype=float)
        prev_delta = np.zeros(n_paths, dtype=float)
        tc_paid = np.zeros(n_paths, dtype=float)

        for step in range(n_rebal):
            tau = max(1e-6, t_total - step * dt)
            new_delta = np.zeros(n_paths, dtype=float)
            for p_idx in range(n_paths):
                sp = float(s_traj[step, p_idx])
                vp = float(v_traj[step, p_idx])
                sig_p = sig_leland_ask if mode == "leland" else math.sqrt(vp)
                g = bsm_price_and_greeks(sp, k_atm, tau, r_cont, 0.0, sig_p, "call")
                d_val = g["delta"]
                if mode == "bcc_mv":
                    # Minimum-variance correction: dV/dsigma * cov(dS, dsigma)/var(dS)
                    vega_unit = g["vega_1pct"] * 100.0
                    d_val = min(1.0, max(0.0, d_val + vega_unit * (rho_sv * xi) / (sp * max(1e-4, math.sqrt(vp)))))
                new_delta[p_idx] = d_val

            d_trade = new_delta - prev_delta
            cost = np.abs(d_trade) * s_traj[step] * tx_rate
            tc_paid += cost
            cash_acc = cash_acc * math.exp(r_cont * dt) - d_trade * s_traj[step] - cost
            prev_delta = new_delta

        # Liquidate hedge at expiry against short Call obligation
        term_err = (cash_acc + prev_delta * s_traj[-1] - np.maximum(0.0, s_traj[-1] - k_atm))
        rms_err = float(math.sqrt(np.mean(term_err ** 2)))
        pct_rms = (rms_err / max(1.0, opt0)) * 100.0
        p95_err = float(np.percentile(np.abs(term_err), 95.0))
        avg_tc = float(np.mean(tc_paid))
        results.append(
            HedgingComparisonRow(
                model_name=label,
                rms_hedging_error_toman=round(rms_err),
                rms_error_pct_of_premium=round(pct_rms, 1),
                p95_tracking_error_toman=round(p95_err),
                avg_tx_cost_toman=round(avg_tc),
            )
        )

    return results


def recommend_strategies(
    req: AdvisorRequest,
    chain: list[OptionQuoteRow],
) -> AdvisorResponse:
    s0 = req.spot_toman
    r_cont = math.log(1.0 + req.rate_eff_pct / 100.0)

    # Map volatility regime
    if req.vol_view == "low_vol_calm":
        v0, theta, kappa, xi, rho_sv, lam, mu_j, sigma_j = (0.28 ** 2, 0.30 ** 2, 3.5, 0.35, 0.25, 2.0, 0.015, 0.03)
    elif req.vol_view == "fx_jump_risk":
        v0, theta, kappa, xi, rho_sv, lam, mu_j, sigma_j = (0.36 ** 2, 0.42 ** 2, 2.5, 0.70, 0.65, 8.0, 0.06, 0.07)
    else:
        v0, theta, kappa, xi, rho_sv, lam, mu_j, sigma_j = (0.34 ** 2, 0.38 ** 2, 3.0, 0.55, 0.55, 5.0, 0.045, 0.055)

    # Map directional view to annualized drift adjustment for decision ranking
    drift_map = {
        "strong_bullish": 0.30,
        "mild_bullish": 0.14,
        "neutral_range": -0.05,
        "mild_bearish": -0.25,
        "volatile_breakout": 0.05,
    }
    drift_shift = drift_map[req.directional_view]
    if req.directional_view == "volatile_breakout":
        lam = max(lam, 9.0)
        sigma_j = max(sigma_j, 0.08)

    s_term = _simulate_svj_terminal(
        s0, req.days_to_expiry, r_cont, v0, theta, kappa, xi, rho_sv, lam, mu_j, sigma_j,
        n_paths=2000, drift_shift=drift_shift,
    )

    atm_idx = max(0, min(len(chain) - 1, next((i for i, r in enumerate(chain) if r.strike_toman >= s0), len(chain) // 2)))
    atm = chain[atm_idx]
    otm_c = chain[min(len(chain) - 1, atm_idx + 2)]
    far_otm_c = chain[min(len(chain) - 1, atm_idx + 4)]
    otm_p = chain[max(0, atm_idx - 2)]
    far_otm_p = chain[max(0, atm_idx - 3)]

    mid_c = lambda row: float(round((row.call_bid_toman + row.call_ask_toman) / 2))
    mid_p = lambda row: float(round((row.put_bid_toman + row.put_ask_toman) / 2))

    max_risk_budget = req.cash_capital_toman * (req.max_loss_pct / 100.0)

    candidates: list[RecommendedStrategy] = []

    # 1. Covered Call (10-lot base unit; if user holds >=1 CD uses that)
    base_u = 10 if req.held_goldbar_cds == 0 else min(10, req.held_goldbar_cds)
    candidates.append(
        _evaluate_candidate(
            "Covered Call (GoldBar + Short OTM Call)",
            "Income / Inflation Hedge",
            "Generates Theta yield with zero cash margin when GoldBar CDs are pledged as collateral.",
            [
                StrategyLeg(leg_type="spot", side="long", qty=base_u, entry_price_toman=s0, iv_pct=38),
                StrategyLeg(leg_type="call", side="short", qty=base_u, strike_toman=otm_c.strike_toman, entry_price_toman=mid_c(otm_c), iv_pct=39),
            ],
            s0, s_term, req.held_goldbar_cds, req.cash_capital_toman, max_risk_budget, req.kelly_fraction,
        )
    )

    # 2. Bull Call Spread
    candidates.append(
        _evaluate_candidate(
            "Bull Call Spread (ATM / OTM)",
            "Capped Bullish",
            "Defined-risk upside exposure that lowers Rial carry cost by selling an expensive OTM Call wing.",
            [
                StrategyLeg(leg_type="call", side="long", qty=10, strike_toman=atm.strike_toman, entry_price_toman=mid_c(atm), iv_pct=37),
                StrategyLeg(leg_type="call", side="short", qty=10, strike_toman=otm_c.strike_toman, entry_price_toman=mid_c(otm_c), iv_pct=39),
            ],
            s0, s_term, req.held_goldbar_cds, req.cash_capital_toman, max_risk_budget, req.kelly_fraction,
        )
    )

    # 3. Ratio Call Backspread
    candidates.append(
        _evaluate_candidate(
            "Ratio Call Backspread (1x2 Upside)",
            "FX-Jump Convexity",
            "Captures uncapped convexity on Tehran FX / gold surges while capping risk if gold falls.",
            [
                StrategyLeg(leg_type="call", side="short", qty=5, strike_toman=atm.strike_toman, entry_price_toman=mid_c(atm), iv_pct=37),
                StrategyLeg(leg_type="call", side="long", qty=10, strike_toman=otm_c.strike_toman, entry_price_toman=mid_c(otm_c), iv_pct=39),
            ],
            s0, s_term, req.held_goldbar_cds, req.cash_capital_toman, max_risk_budget, req.kelly_fraction,
        )
    )

    # 4. Zero / Low-Cost Collar
    candidates.append(
        _evaluate_candidate(
            "Protective Collar (GoldBar + Put - Call)",
            "Downside Protected",
            "Insures physical/CD gold holdings against FX pullbacks by financing an OTM Put with an OTM Call.",
            [
                StrategyLeg(leg_type="spot", side="long", qty=base_u, entry_price_toman=s0, iv_pct=38),
                StrategyLeg(leg_type="put", side="long", qty=base_u, strike_toman=otm_p.strike_toman, entry_price_toman=mid_p(otm_p), iv_pct=36),
                StrategyLeg(leg_type="call", side="short", qty=base_u, strike_toman=otm_c.strike_toman, entry_price_toman=mid_c(otm_c), iv_pct=39),
            ],
            s0, s_term, req.held_goldbar_cds, req.cash_capital_toman, max_risk_budget, req.kelly_fraction,
        )
    )

    # 5. Long Straddle
    candidates.append(
        _evaluate_candidate(
            "Long Straddle (ATM Call + ATM Put)",
            "Volatility Breakout",
            "Benefits from major weekend gaps or macro shocks moving gold sharply in either direction.",
            [
                StrategyLeg(leg_type="call", side="long", qty=5, strike_toman=atm.strike_toman, entry_price_toman=mid_c(atm), iv_pct=37),
                StrategyLeg(leg_type="put", side="long", qty=5, strike_toman=atm.strike_toman, entry_price_toman=mid_p(atm), iv_pct=37),
            ],
            s0, s_term, req.held_goldbar_cds, req.cash_capital_toman, max_risk_budget, req.kelly_fraction,
        )
    )

    # 6. Iron Condor (Range-bound)
    candidates.append(
        _evaluate_candidate(
            "Iron Condor (Range-Bound)",
            "Neutral Theta",
            "Harvests time decay across both wings when gold and USD/Toman stay range-bound.",
            [
                StrategyLeg(leg_type="put", side="long", qty=5, strike_toman=far_otm_p.strike_toman, entry_price_toman=mid_p(far_otm_p), iv_pct=36),
                StrategyLeg(leg_type="put", side="short", qty=5, strike_toman=otm_p.strike_toman, entry_price_toman=mid_p(otm_p), iv_pct=36),
                StrategyLeg(leg_type="call", side="short", qty=5, strike_toman=otm_c.strike_toman, entry_price_toman=mid_c(otm_c), iv_pct=39),
                StrategyLeg(leg_type="call", side="long", qty=5, strike_toman=far_otm_c.strike_toman, entry_price_toman=mid_c(far_otm_c), iv_pct=41),
            ],
            s0, s_term, req.held_goldbar_cds, req.cash_capital_toman, max_risk_budget, req.kelly_fraction,
        )
    )

    # 7. Bear Put Spread (for bearish view)
    candidates.append(
        _evaluate_candidate(
            "Bear Put Spread (ATM / OTM Put)",
            "Capped Bearish",
            "Defined-risk bearish play when domestic bubble or FX pullback is expected.",
            [
                StrategyLeg(leg_type="put", side="long", qty=10, strike_toman=atm.strike_toman, entry_price_toman=mid_p(atm), iv_pct=37),
                StrategyLeg(leg_type="put", side="short", qty=10, strike_toman=otm_p.strike_toman, entry_price_toman=mid_p(otm_p), iv_pct=36),
            ],
            s0, s_term, req.held_goldbar_cds, req.cash_capital_toman, max_risk_budget, req.kelly_fraction,
        )
    )

    # Apply view-aware suitability bonus so rankings reflect trader intent cleanly
    for c in candidates:
        if req.directional_view == "strong_bullish":
            if "Ratio" in c.name and req.vol_view == "fx_jump_risk":
                c.score = min(99.9, round(c.score + 22.0, 1))
            elif "Bull" in c.name:
                c.score = min(99.9, round(c.score + 18.0, 1))
            if req.held_goldbar_cds == 0 and ("Covered" in c.name or "Collar" in c.name):
                c.score = max(0.0, round(c.score - 22.0, 1))
        elif req.directional_view == "mild_bullish":
            if "Bull" in c.name or (req.held_goldbar_cds > 0 and "Covered" in c.name):
                c.score = min(99.9, round(c.score + 14.0, 1))
            elif "Ratio" in c.name and req.vol_view == "fx_jump_risk":
                c.score = min(99.9, round(c.score + 12.0, 1))
        if req.directional_view == "neutral_range" and ("Iron Condor" in c.name or "Covered" in c.name or "Collar" in c.name):
            c.score = min(99.9, round(c.score + 16.0, 1))
        if req.directional_view == "mild_bearish" and ("Bear Put" in c.name or "Collar" in c.name):
            c.score = min(99.9, round(c.score + 22.0, 1))
        if req.directional_view == "volatile_breakout" and ("Straddle" in c.name or "Ratio" in c.name):
            c.score = min(99.9, round(c.score + 20.0, 1))
        if req.held_goldbar_cds > 0 and c.margin_required_toman == 0 and ("Covered" in c.name or "Collar" in c.name):
            c.score = min(99.9, round(c.score + 10.0, 1))

    candidates.sort(key=lambda x: x.score, reverse=True)
    top_strategy = candidates[0]

    hedging_rows = _bcc_hedging_benchmark(
        s0, atm.strike_toman, req.days_to_expiry, r_cont,
        v0, theta, kappa, xi, rho_sv, lam, mu_j, sigma_j,
        req.rebalance_days, req.tx_cost_one_way_pct,
    )

    max_leg_contracts = max(l.qty * top_strategy.recommended_sets for l in top_strategy.legs)
    checklist: list[ChecklistItem] = [
        ChecklistItem(
            title="IME Derivatives Account & Operational Bank Link",
            status="PASS",
            detail="Verify your EBGO derivatives code is active and margin cash is deposited in your broker's IME operational account.",
        ),
        ChecklistItem(
            title="Order Slicing (IME Max Order Size Check)",
            status="WARN" if max_leg_contracts > 25 else "PASS",
            detail=(
                f"Top sizing calls for {max_leg_contracts} contracts/leg — split into <=25-contract limit slices during continuous auction."
                if max_leg_contracts > 25
                else f"Order size ({max_leg_contracts} contracts/leg) fits cleanly inside standard IME single-order limits."
            ),
        ),
        ChecklistItem(
            title="Domestic GoldBar Bubble b(t) Check",
            status="WARN" if req.bubble_pct > 3.5 else "PASS",
            detail=f"Current GoldBar bubble vs. free-FX parity is {req.bubble_pct:+.2f}% ({'elevated premium: prefer spreads/covered calls' if req.bubble_pct > 3.5 else 'near parity: clean entry'}). ",
        ),
        ChecklistItem(
            title="70% Maintenance Margin Buffer",
            status="PASS" if top_strategy.margin_required_toman <= req.cash_capital_toman * 0.65 else "WARN",
            detail=(
                f"Estimated IME margin ({top_strategy.margin_required_toman:,.0f} T) leaves ample cushion below 70% Margin Call threshold."
                if top_strategy.margin_required_toman <= req.cash_capital_toman * 0.65
                else "Short-leg margin exceeds 65% of cash capital — keep extra cash or pledge GoldBar CDs to avoid Margin Call."
            ),
        ),
        ChecklistItem(
            title="European Exercise & Sat–Wed Gap Protocol",
            status="PASS",
            detail="IME GoldBullion options are European (exercise only at expiry). Close positions on the order book before expiry if capturing T+t profit.",
        ),
    ]

    return AdvisorResponse(
        recommendations=candidates[:6],
        hedging_benchmark=hedging_rows,
        checklist=checklist,
    )
