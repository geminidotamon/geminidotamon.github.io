from __future__ import annotations

import cmath
import math
from typing import Literal

import numpy as np

from app.models.schemas import (
    OptionQuoteRow,
    SvjHistBin,
    SvjModelRequest,
    SvjModelResponse,
    SvjStrikeComparison,
)
from app.quant.stage2_bsm import bsm_price_and_greeks, implied_volatility


def merton_jump_price(
    s: float,
    k: float,
    t: float,
    r_cont: float,
    q_cont: float,
    sigma: float,
    lam: float,
    mu_j: float,
    sigma_j: float,
    opt_type: Literal["call", "put"],
    n_max: int = 25,
) -> float:
    """
    Merton (1976, JFE) Jump-Diffusion European option price via Poisson-weighted BSM series.
    """
    if lam <= 1e-8:
        return bsm_price_and_greeks(s, k, t, r_cont, q_cont, sigma, opt_type)["price"]

    k_bar = math.exp(mu_j + 0.5 * sigma_j * sigma_j) - 1.0
    lam_p = lam * (1.0 + k_bar)
    total = 0.0
    lt = lam_p * t
    poisson_weight = math.exp(-lt)
    for n in range(n_max):
        if n > 0:
            poisson_weight *= lt / n
        r_n = r_cont - lam * k_bar + (n * math.log(1.0 + k_bar)) / max(1e-8, t)
        sig_n = math.sqrt(sigma * sigma + (n * sigma_j * sigma_j) / max(1e-8, t))
        total += poisson_weight * bsm_price_and_greeks(s, k, t, r_n, q_cont, sig_n, opt_type)["price"]
        if n > 5 and poisson_weight < 1e-9:
            break
    return total


def bates_char_func(
    u: complex,
    t: float,
    r_cont: float,
    q_cont: float,
    v0: float,
    kappa: float,
    theta: float,
    xi: float,
    rho: float,
    lam: float,
    mu_j: float,
    sigma_j: float,
) -> complex:
    """
    Bates (1996, RFS) / Heston (1993, RFS) log-return characteristic function E[exp(i*u*ln(S_T/S_0))]
    using the numerically stable 'Little Heston Trap' branch (Albrecher et al. 2007).
    """
    i = 1j
    k_bar = math.exp(mu_j + 0.5 * sigma_j * sigma_j) - 1.0

    # Heston parameters
    alpha = -0.5 * u * u - 0.5j * u
    beta = kappa - rho * xi * i * u
    gamma = 0.5 * xi * xi
    d = cmath.sqrt(beta * beta - 4.0 * alpha * gamma)
    r_minus = (beta - d) / (2.0 * gamma) if abs(gamma) > 1e-12 else 0j
    r_plus = (beta + d) / (2.0 * gamma) if abs(gamma) > 1e-12 else 0j

    if abs(xi) < 1e-6:
        # Constant-vol limit
        c_t = 0j
        d_t = alpha * t * (theta / max(1e-8, v0))
    else:
        g = r_minus / r_plus
        exp_dt = cmath.exp(-d * t)
        d_t = r_minus * ((1.0 - exp_dt) / (1.0 - g * exp_dt))
        c_t = kappa * (
            r_minus * t - (2.0 / (xi * xi)) * cmath.log((1.0 - g * exp_dt) / (1.0 - g))
        )

    # Merton jump characteristic exponent
    jump_cf = lam * t * (cmath.exp(i * u * mu_j - 0.5 * u * u * sigma_j * sigma_j) - 1.0 - i * u * k_bar)
    drift_cf = i * u * (r_cont - q_cont) * t

    return cmath.exp(drift_cf + theta * c_t + v0 * d_t + jump_cf)


def bates_call_price(
    s: float,
    k: float,
    t: float,
    r_cont: float,
    q_cont: float,
    v0: float,
    kappa: float,
    theta: float,
    xi: float,
    rho: float,
    lam: float,
    mu_j: float,
    sigma_j: float,
) -> float:
    """
    Fourier inversion pricing (Gil-Pelaez / Lewis form) for Heston (1993) and Bates (1996) SVJ.
    """
    if t <= 1e-8:
        return max(0.0, s - k)

    log_sk = math.log(s / k)
    # Gauss-Legendre / Simpson quadrature over u in [1e-4, 65]
    n_quad = 160
    u_max = 65.0
    du = u_max / n_quad
    integral_1 = 0.0
    integral_2 = 0.0

    phi_minus_i = bates_char_func(
        -1j, t, r_cont, q_cont, v0, kappa, theta, xi, rho, lam, mu_j, sigma_j
    )

    for m in range(n_quad):
        u = (m + 0.5) * du
        e_iuk = cmath.exp(1j * u * log_sk)
        phi_u = bates_char_func(
            u, t, r_cont, q_cont, v0, kappa, theta, xi, rho, lam, mu_j, sigma_j
        )
        phi_u_mi = bates_char_func(
            u - 1j, t, r_cont, q_cont, v0, kappa, theta, xi, rho, lam, mu_j, sigma_j
        )
        integrand_1 = (e_iuk * phi_u_mi / (1j * u * phi_minus_i)).real
        integrand_2 = (e_iuk * phi_u / (1j * u)).real
        integral_1 += integrand_1 * du
        integral_2 += integrand_2 * du

    p1 = 0.5 + integral_1 / math.pi
    p2 = 0.5 + integral_2 / math.pi
    call_px = s * math.exp(-q_cont * t) * p1 - k * math.exp(-r_cont * t) * p2
    lower_bound = max(0.0, s * math.exp(-q_cont * t) - k * math.exp(-r_cont * t))
    return max(lower_bound, call_px)


def run_svj_analysis(
    req: SvjModelRequest,
    chain: list[OptionQuoteRow],
) -> SvjModelResponse:
    s0 = req.spot_toman
    t = req.days_to_expiry / 365.0
    r_cont = math.log(1.0 + req.rate_eff_pct / 100.0)
    q_cont = req.convenience_yield_pct / 100.0

    v0 = (req.v0_vol_pct / 100.0) ** 2
    theta = (req.theta_vol_pct / 100.0) ** 2
    kappa = req.kappa
    xi = req.xi
    rho = req.rho_sv
    lam = req.jump_lambda
    mu_j = req.jump_mean_pct / 100.0
    sigma_j = req.jump_vol_pct / 100.0
    sigma_bsm = req.v0_vol_pct / 100.0

    comparisons: list[SvjStrikeComparison] = []
    atm_idx = 0
    best_dist = float("inf")

    for idx, row in enumerate(chain):
        k = row.strike_toman
        if abs(k - s0) < best_dist:
            best_dist = abs(k - s0)
            atm_idx = idx

        c_mid = 0.5 * (row.call_bid_toman + row.call_ask_toman)
        bsm_c = bsm_price_and_greeks(s0, k, t, r_cont, q_cont, sigma_bsm, "call")["price"]
        merton_c = merton_jump_price(
            s0, k, t, r_cont, q_cont, sigma_bsm, lam, mu_j, sigma_j, "call"
        )
        heston_c = bates_call_price(
            s0, k, t, r_cont, q_cont, v0, kappa, theta, xi, rho, 0.0, 0.0, 0.0
        )
        bates_c = bates_call_price(
            s0, k, t, r_cont, q_cont, v0, kappa, theta, xi, rho, lam, mu_j, sigma_j
        )

        mkt_iv = implied_volatility(c_mid, s0, k, t, r_cont, q_cont, "call")
        merton_iv = implied_volatility(merton_c, s0, k, t, r_cont, q_cont, "call")
        heston_iv = implied_volatility(heston_c, s0, k, t, r_cont, q_cont, "call")
        bates_iv = implied_volatility(bates_c, s0, k, t, r_cont, q_cont, "call")

        comparisons.append(
            SvjStrikeComparison(
                strike_toman=round(k),
                market_call_mid_toman=round(c_mid),
                bsm_call_toman=round(bsm_c),
                merton_call_toman=round(merton_c),
                heston_call_toman=round(heston_c),
                bates_svj_call_toman=round(bates_c),
                svj_edge_toman=round(bates_c - c_mid),
                market_iv_pct=round(mkt_iv * 100.0, 2) if mkt_iv else None,
                merton_iv_pct=round(merton_iv * 100.0, 2) if merton_iv else None,
                heston_iv_pct=round(heston_iv * 100.0, 2) if heston_iv else None,
                bates_iv_pct=round(bates_iv * 100.0, 2) if bates_iv else None,
            )
        )

    atm_row = comparisons[atm_idx]
    bsm_atm = atm_row.bsm_call_toman
    merton_atm = atm_row.merton_call_toman
    heston_atm = atm_row.heston_call_toman
    bates_atm = atm_row.bates_svj_call_toman

    # Vectorized Monte Carlo SVJ Simulation (with Sat-Wed Iran weekend gap concentration)
    rng = np.random.default_rng(seed=42)
    n_paths = req.mc_paths
    n_steps = max(10, req.days_to_expiry)
    dt = t / n_steps
    sqrt_dt = math.sqrt(dt)
    k_bar = math.exp(mu_j + 0.5 * sigma_j * sigma_j) - 1.0

    log_s = np.full(n_paths, math.log(s0), dtype=float)
    v = np.full(n_paths, v0, dtype=float)

    # Track jump variance vs total variance
    total_jump_var = 0.0
    total_diff_var = 0.0

    for step in range(n_steps):
        # In Iran's Sat-Wed week, Thursday/Friday (every 6th/7th day) global + OTC FX gaps hit Saturday open
        is_weekend_gap = req.weekend_gap_mode and ((step % 5) == 0)
        lam_step = lam * dt * (1.8 if is_weekend_gap else 0.8)

        z1 = rng.standard_normal(n_paths)
        z2 = rng.standard_normal(n_paths)
        z_v = rho * z1 + math.sqrt(max(0.0, 1.0 - rho * rho)) * z2

        v_pos = np.maximum(v, 1e-8)
        sqrt_v = np.sqrt(v_pos)

        # Poisson jumps on step
        n_jumps = rng.poisson(lam_step, size=n_paths)
        jump_sum = np.where(
            n_jumps > 0,
            n_jumps * mu_j + np.sqrt(np.maximum(n_jumps, 0)) * sigma_j * rng.standard_normal(n_paths),
            0.0,
        )

        diff_term = (r_cont - q_cont - lam * k_bar - 0.5 * v_pos) * dt + sqrt_v * sqrt_dt * z1
        log_s += diff_term + jump_sum

        total_diff_var += float(np.var(diff_term))
        total_jump_var += float(np.var(jump_sum))

        # Full truncation Heston variance update
        v = v + kappa * (theta - v_pos) * dt + xi * sqrt_v * sqrt_dt * z_v
        v = np.maximum(v, 1e-6)

    s_term = np.exp(log_s)
    jump_share_pct = (
        (total_jump_var / max(1e-12, total_diff_var + total_jump_var)) * 100.0
    )

    # Tail stats & Risk on 10 Short ATM Calls (to quantify FX-jump tail risk clearly)
    k_atm = chain[atm_idx].strike_toman
    c_atm = atm_row.bates_svj_call_toman
    short_10_pnl = 10.0 * (c_atm - np.maximum(0.0, s_term - k_atm))
    var_95 = float(-np.percentile(short_10_pnl, 5.0))
    tail_losses = short_10_pnl[short_10_pnl <= np.percentile(short_10_pnl, 5.0)]
    cvar_95 = float(-np.mean(tail_losses)) if len(tail_losses) > 0 else var_95

    mc_mean = float(np.mean(s_term))
    mc_median = float(np.median(s_term))
    mc_p05 = float(np.percentile(s_term, 5.0))
    mc_p95 = float(np.percentile(s_term, 95.0))
    mc_prob_up_10 = float(np.mean(s_term > s0 * 1.10) * 100.0)
    mc_prob_up_20 = float(np.mean(s_term > s0 * 1.20) * 100.0)
    mc_prob_down_10 = float(np.mean(s_term < s0 * 0.90) * 100.0)

    # Histogram bins over [-30%, +45%] relative to spot
    bin_edges = np.linspace(s0 * 0.70, s0 * 1.45, 22)
    counts, _ = np.histogram(s_term, bins=bin_edges)
    # Also compare against BSM constant-vol analytical histogram probabilities
    bsm_drift = (r_cont - q_cont - 0.5 * sigma_bsm * sigma_bsm) * t
    bsm_vol_t = sigma_bsm * math.sqrt(max(1e-8, t))
    bsm_paths = s0 * np.exp(bsm_drift + bsm_vol_t * rng.standard_normal(n_paths))
    bsm_counts, _ = np.histogram(bsm_paths, bins=bin_edges)

    hist_bins: list[SvjHistBin] = []
    for j in range(len(counts)):
        mid_k = 0.5 * (bin_edges[j] + bin_edges[j + 1])
        hist_bins.append(
            SvjHistBin(
                spot_mid_toman=round(float(mid_k)),
                pct_from_spot=round(((float(mid_k) / s0) - 1.0) * 100.0, 1),
                svj_prob_pct=round(float(counts[j] / n_paths) * 100.0, 2),
                bsm_prob_pct=round(float(bsm_counts[j] / n_paths) * 100.0, 2),
            )
        )

    return SvjModelResponse(
        atm_strike_toman=round(k_atm),
        bsm_atm_toman=round(bsm_atm),
        merton_atm_toman=round(merton_atm),
        heston_atm_toman=round(heston_atm),
        bates_atm_toman=round(bates_atm),
        jump_variance_share_pct=round(jump_share_pct, 1),
        mc_mean_toman=round(mc_mean),
        mc_median_toman=round(mc_median),
        mc_p05_toman=round(mc_p05),
        mc_p95_toman=round(mc_p95),
        mc_var95_10short_toman=round(max(0.0, var_95)),
        mc_cvar95_10short_toman=round(max(0.0, cvar_95)),
        mc_prob_up_10_pct=round(mc_prob_up_10, 1),
        mc_prob_up_20_pct=round(mc_prob_up_20, 1),
        mc_prob_down_10_pct=round(mc_prob_down_10, 1),
        comparisons=comparisons,
        histogram=hist_bins,
    )
