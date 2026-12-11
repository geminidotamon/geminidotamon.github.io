from __future__ import annotations

import math

import numpy as np
from scipy.optimize import least_squares
from scipy.stats import norm

from app.models.schemas import (
    OptionQuoteRow,
    RndPoint,
    TermStructurePoint,
    VolSmilePoint,
    VolSurfaceRequest,
    VolSurfaceResponse,
)
from app.quant.stage2_bsm import bsm_price_and_greeks, implied_volatility


def svi_total_variance(k: float, a: float, b: float, rho: float, m: float, sigma_svi: float) -> float:
    """Gatheral (2004 / 2014) raw SVI total implied variance w(k) = sigma_imp^2 * T."""
    diff = k - m
    return max(1e-6, a + b * (rho * diff + math.sqrt(diff * diff + sigma_svi * sigma_svi)))


def fit_svi_and_rnd(
    req: VolSurfaceRequest,
    chain: list[OptionQuoteRow],
) -> VolSurfaceResponse:
    s0 = req.spot_toman
    t = req.days_to_expiry / 365.0
    r_cont = math.log(1.0 + req.rate_eff_pct / 100.0)
    q_cont = req.convenience_yield_pct / 100.0
    forward = s0 * math.exp((r_cont - q_cont) * t)

    # 1. Extract market IVs per strike (use OTM/ATM option at each strike for cleaner liquidity)
    observed: list[tuple[float, float, float, float | None, float | None]] = []
    for row in chain:
        k_strike = row.strike_toman
        c_mid = 0.5 * (row.call_bid_toman + row.call_ask_toman)
        p_mid = 0.5 * (row.put_bid_toman + row.put_ask_toman)
        iv_c = implied_volatility(c_mid, s0, k_strike, t, r_cont, q_cont, "call")
        iv_p = implied_volatility(p_mid, s0, k_strike, t, r_cont, q_cont, "put")

        # Standard practitioner convention: OTM put below forward, OTM call above forward
        if k_strike < forward and iv_p is not None:
            iv_mkt = iv_p
        elif k_strike >= forward and iv_c is not None:
            iv_mkt = iv_c
        elif iv_c is not None:
            iv_mkt = iv_c
        elif iv_p is not None:
            iv_mkt = iv_p
        else:
            continue

        log_m = math.log(k_strike / forward)
        observed.append((k_strike, log_m, iv_mkt, iv_c, iv_p))

    k_arr = np.array([x[1] for x in observed], dtype=float)
    w_arr = np.array([(x[2] ** 2) * t for x in observed], dtype=float)

    # 2. Fit raw SVI parameters [a, b, rho, m, sigma_svi]
    w_atm_guess = float(np.median(w_arr)) if len(w_arr) > 0 else (0.38 ** 2) * t
    x0 = np.array([w_atm_guess * 0.85, 0.08, 0.35, 0.0, 0.08], dtype=float)
    lower = np.array([-0.2, 0.001, -0.95, -0.5, 0.01], dtype=float)
    upper = np.array([1.5, 2.0, 0.95, 0.5, 1.0], dtype=float)

    def residuals(params: np.ndarray) -> np.ndarray:
        a, b, rho, m, sig_s = params
        pred = np.array([svi_total_variance(float(kv), a, b, rho, m, sig_s) for kv in k_arr])
        # Soft butterfly no-arbitrage penalty if min total variance < 0
        min_w = a + b * sig_s * math.sqrt(max(1e-6, 1.0 - rho * rho))
        pen = 10.0 * max(0.0, 1e-4 - min_w)
        return (pred - w_arr) + pen

    if len(k_arr) >= 4:
        opt = least_squares(residuals, x0, bounds=(lower, upper), max_nfev=300)
        a_fit, b_fit, rho_fit, m_fit, sig_fit = [float(v) for v in opt.x]
    else:
        a_fit, b_fit, rho_fit, m_fit, sig_fit = [float(v) for v in x0]

    # Build strike-by-strike smile table
    smile_points: list[VolSmilePoint] = []
    sq_errs: list[float] = []
    for k_strike, log_m, iv_mkt, iv_c, iv_p in observed:
        w_svi = svi_total_variance(log_m, a_fit, b_fit, rho_fit, m_fit, sig_fit)
        iv_svi = math.sqrt(max(1e-6, w_svi / t))
        res_pct = (iv_mkt - iv_svi) * 100.0
        sq_errs.append(res_pct * res_pct)
        if res_pct > 1.2:
            sig_flag = "RICH_VOL"
        elif res_pct < -1.2:
            sig_flag = "CHEAP_VOL"
        else:
            sig_flag = "FAIR"
        smile_points.append(
            VolSmilePoint(
                strike_toman=round(k_strike),
                log_moneyness=round(log_m, 4),
                market_iv_pct=round(iv_mkt * 100.0, 2),
                call_iv_pct=round(iv_c * 100.0, 2) if iv_c is not None else None,
                put_iv_pct=round(iv_p * 100.0, 2) if iv_p is not None else None,
                svi_iv_pct=round(iv_svi * 100.0, 2),
                residual_vol_pts=round(res_pct, 2),
                signal=sig_flag,
            )
        )

    rmse_vol_pts = math.sqrt(sum(sq_errs) / len(sq_errs)) if sq_errs else 0.0

    # 3. Breeden-Litzenberger (1978) Risk-Neutral Density f(K) = e^{rT} * d2C/dK2
    # Dense strike grid from 0.65 * F to 1.45 * F
    n_grid = 101
    k_min = forward * 0.65
    k_max = forward * 1.45
    dk = (k_max - k_min) / (n_grid - 1)
    grid_k = [k_min + i * dk for i in range(n_grid)]
    call_grid: list[float] = []
    for kv in grid_k:
        lm = math.log(kv / forward)
        wv = svi_total_variance(lm, a_fit, b_fit, rho_fit, m_fit, sig_fit)
        iv_v = math.sqrt(max(1e-6, wv / t))
        call_grid.append(bsm_price_and_greeks(s0, kv, t, r_cont, q_cont, iv_v, "call")["price"])

    # ATM vol for BSM lognormal comparison
    w_atm = svi_total_variance(0.0, a_fit, b_fit, rho_fit, m_fit, sig_fit)
    sigma_atm = math.sqrt(max(1e-6, w_atm / t))

    df_inv = math.exp(r_cont * t)
    rnd_raw: list[float] = []
    bsm_dens: list[float] = []
    inner_k: list[float] = []

    for i in range(1, n_grid - 1):
        kv = grid_k[i]
        d2c = (call_grid[i + 1] - 2.0 * call_grid[i] + call_grid[i - 1]) / (dk * dk)
        f_svi = max(0.0, df_inv * d2c)
        # BSM analytical lognormal density at K
        z_bsm = (math.log(kv / forward) + 0.5 * sigma_atm * sigma_atm * t) / (sigma_atm * math.sqrt(t))
        f_bsm = float(norm.pdf(z_bsm)) / (kv * sigma_atm * math.sqrt(t))
        inner_k.append(kv)
        rnd_raw.append(f_svi)
        bsm_dens.append(f_bsm)

    # Normalize integral of RND over grid for numerical moment stability
    area = sum(rnd_raw) * dk
    rnd_norm = [v / area if area > 0 else v for v in rnd_raw]

    # Moments & Tail Probabilities
    mean_k = sum(kv * fv * dk for kv, fv in zip(inner_k, rnd_norm))
    var_k = sum(((kv - mean_k) ** 2) * fv * dk for kv, fv in zip(inner_k, rnd_norm))
    std_k = math.sqrt(max(1e-6, var_k))
    skew_k = sum((((kv - mean_k) / std_k) ** 3) * fv * dk for kv, fv in zip(inner_k, rnd_norm))
    kurt_excess_k = (
        sum((((kv - mean_k) / std_k) ** 4) * fv * dk for kv, fv in zip(inner_k, rnd_norm)) - 3.0
    )

    prob_down_10 = sum(fv * dk for kv, fv in zip(inner_k, rnd_norm) if kv < s0 * 0.90) * 100.0
    prob_up_10 = sum(fv * dk for kv, fv in zip(inner_k, rnd_norm) if kv > s0 * 1.10) * 100.0
    prob_up_20 = sum(fv * dk for kv, fv in zip(inner_k, rnd_norm) if kv > s0 * 1.20) * 100.0

    # Downsample RND points for clean UI charts (every 2nd point -> ~50 points; scale density per 100k Toman for readability)
    rnd_points: list[RndPoint] = []
    for idx in range(0, len(inner_k), 2):
        kv = inner_k[idx]
        rnd_points.append(
            RndPoint(
                strike_toman=round(kv),
                pct_from_spot=round(((kv / s0) - 1.0) * 100.0, 2),
                svi_density_per_100k=round(rnd_norm[idx] * 100_000.0, 4),
                bsm_density_per_100k=round(bsm_dens[idx] * 100_000.0, 4),
            )
        )

    # 4. Term structure preview (incorporating Iran weekend-gap premium on short tenors)
    tenors = [15, 30, 45, 60, 90, 120]
    term_structure: list[TermStructurePoint] = []
    for d in tenors:
        # Short tenors carry a modest weekend-gap jump variance premium
        jump_boost = 0.045 * math.exp(-d / 25.0)
        atm_d = sigma_atm + jump_boost - 0.015 * (1.0 - math.exp(-max(0, d - 45) / 60.0))
        skew_25d = rho_fit * b_fit * 2.8
        term_structure.append(
            TermStructurePoint(
                days=d,
                atm_iv_pct=round(atm_d * 100.0, 2),
                otm_call_iv_pct=round((atm_d + max(0.01, skew_25d * 0.35)) * 100.0, 2),
                otm_put_iv_pct=round((atm_d + 0.015) * 100.0, 2),
            )
        )

    return VolSurfaceResponse(
        forward_toman=round(forward),
        atm_svi_iv_pct=round(sigma_atm * 100.0, 2),
        svi_a=round(a_fit, 5),
        svi_b=round(b_fit, 5),
        svi_rho=round(rho_fit, 4),
        svi_m=round(m_fit, 4),
        svi_sigma=round(sig_fit, 4),
        fit_rmse_vol_pts=round(rmse_vol_pts, 3),
        rnd_integral=round(area, 4),
        implied_mean_toman=round(mean_k),
        implied_std_toman=round(std_k),
        implied_skewness=round(skew_k, 3),
        implied_excess_kurtosis=round(kurt_excess_k, 3),
        prob_down_10_pct=round(prob_down_10, 1),
        prob_up_10_pct=round(prob_up_10, 1),
        prob_up_20_pct=round(prob_up_20, 1),
        smile_points=smile_points,
        rnd_points=rnd_points,
        term_structure=term_structure,
    )
