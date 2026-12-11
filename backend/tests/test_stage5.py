import math

from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import SvjModelRequest
from app.quant.stage2_bsm import bsm_price_and_greeks
from app.quant.stage5_svj import bates_call_price, merton_jump_price, run_svj_analysis
from app.services.market_data import build_option_chain


def test_merton_and_bates_reduce_to_bsm_in_constant_vol_limit():
    s = 3_420_790.0
    k = 3_500_000.0
    t = 45 / 365.0
    r_cont = math.log(1.4039)
    sigma = 0.38

    bsm = bsm_price_and_greeks(s, k, t, r_cont, 0.0, sigma, "call")["price"]
    merton0 = merton_jump_price(s, k, t, r_cont, 0.0, sigma, 0.0, 0.0, 0.05, "call")
    heston_flat = bates_call_price(
        s, k, t, r_cont, 0.0, sigma * sigma, 2.0, sigma * sigma, 1e-4, 0.0, 0.0, 0.0, 0.0
    )

    assert abs(merton0 - bsm) < 1e-3
    assert abs(heston_flat - bsm) < 250.0  # < 0.01% of spot


def test_iran_right_skew_from_positive_rho_and_jumps():
    s = 3_420_790.0
    chain = build_option_chain(s, 40.39, 45)
    res = run_svj_analysis(
        SvjModelRequest(
            spot_toman=s,
            days_to_expiry=45,
            rate_eff_pct=40.39,
            v0_vol_pct=34.0,
            theta_vol_pct=38.0,
            kappa=3.0,
            xi=0.55,
            rho_sv=0.60,
            jump_lambda=5.0,
            jump_mean_pct=4.5,
            jump_vol_pct=5.5,
            mc_paths=2000,
        ),
        chain,
    )
    assert res.jump_variance_share_pct > 0.0
    assert res.mc_var95_10short_toman > 0.0
    assert res.mc_cvar95_10short_toman >= res.mc_var95_10short_toman
    assert len(res.comparisons) == len(chain)
    # Right-skew check: far OTM Call Bates IV > ITM Call Bates IV
    iv_left = res.comparisons[0].bates_iv_pct
    iv_right = res.comparisons[-1].bates_iv_pct
    assert iv_left is not None and iv_right is not None and iv_right > iv_left


def test_stage5_svj_endpoint():
    client = TestClient(app)
    r = client.post(
        "/api/stage5/svj-analyze",
        json={"spot_toman": 3_420_790.0, "days_to_expiry": 45, "rate_eff_pct": 40.39, "mc_paths": 1500},
    )
    assert r.status_code == 200
    d = r.json()
    assert len(d["histogram"]) == 21
    assert d["bates_atm_toman"] > 0
