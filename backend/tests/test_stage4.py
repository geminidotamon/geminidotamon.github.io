from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import VolSurfaceRequest
from app.quant.stage4_vol_surface import fit_svi_and_rnd
from app.services.market_data import build_option_chain


def test_svi_calibration_and_breeden_litzenberger_density():
    s = 3_420_790.0
    chain = build_option_chain(s, 40.39, 45)
    res = fit_svi_and_rnd(
        VolSurfaceRequest(spot_toman=s, days_to_expiry=45, rate_eff_pct=40.39),
        chain,
    )
    # SVI fit should accurately capture the smooth right-skewed Iran smile
    assert res.fit_rmse_vol_pts < 1.0
    assert res.svi_rho > 0.0  # Positive skew reflects upside FX/gold jump risk
    assert 0.90 <= res.rnd_integral <= 1.05
    assert res.implied_skewness > 0.0
    assert res.prob_up_10_pct > 0.0 and res.prob_down_10_pct > 0.0
    assert len(res.smile_points) == len(chain)
    assert len(res.rnd_points) >= 40
    assert len(res.term_structure) == 6


def test_svi_outlier_detection_and_api():
    s = 3_420_790.0
    chain = build_option_chain(s, 40.39, 45)
    # Inflate 3.7M Call significantly above the smooth smile -> RICH_VOL
    chain[7].call_bid_toman += 80_000.0
    chain[7].call_ask_toman += 80_000.0

    res = fit_svi_and_rnd(
        VolSurfaceRequest(spot_toman=s, days_to_expiry=45, rate_eff_pct=40.39),
        chain,
    )
    assert any(p.signal == "RICH_VOL" for p in res.smile_points)

    client = TestClient(app)
    r = client.post(
        "/api/stage4/vol-surface",
        json={"spot_toman": s, "days_to_expiry": 45, "rate_eff_pct": 40.39},
    )
    assert r.status_code == 200
    assert r.json()["atm_svi_iv_pct"] > 20.0
