from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import AdvisorRequest
from app.quant.stage6_advisor import recommend_strategies
from app.services.market_data import build_option_chain


def test_advisor_fx_jump_bullish_and_held_cds():
    s = 3_423_825.0
    chain = build_option_chain(s, 40.56, 45)

    # Strong bullish + FX jump risk -> Ratio Call Backspread or Bull Call Spread at top
    res_bull = recommend_strategies(
        AdvisorRequest(
            spot_toman=s,
            days_to_expiry=45,
            rate_eff_pct=40.56,
            directional_view="strong_bullish",
            vol_view="fx_jump_risk",
            cash_capital_toman=50_000_000.0,
            held_goldbar_cds=0,
        ),
        chain,
    )
    assert len(res_bull.recommendations) == 6
    assert any(k in res_bull.recommendations[0].name for k in ("Ratio", "Bull"))
    assert len(res_bull.hedging_benchmark) == 3
    assert len(res_bull.checklist) == 5

    # Neutral range + 20 held GoldBar CDs -> Covered Call / Collar with zero margin among top 2
    res_cov = recommend_strategies(
        AdvisorRequest(
            spot_toman=s,
            days_to_expiry=45,
            rate_eff_pct=40.56,
            directional_view="neutral_range",
            vol_view="normal_carry",
            cash_capital_toman=50_000_000.0,
            held_goldbar_cds=20,
        ),
        chain,
    )
    top_names = [r.name for r in res_cov.recommendations[:3]]
    assert any("Covered" in n or "Collar" in n for n in top_names)
    cov_item = next(r for r in res_cov.recommendations if "Covered" in r.name)
    assert cov_item.margin_required_toman == 0.0


def test_stage6_api_endpoint():
    client = TestClient(app)
    r = client.post(
        "/api/stage6/recommend",
        json={
            "spot_toman": 3_423_825.0,
            "days_to_expiry": 45,
            "rate_eff_pct": 40.56,
            "directional_view": "volatile_breakout",
            "vol_view": "fx_jump_risk",
            "cash_capital_toman": 50_000_000.0,
            "held_goldbar_cds": 10,
        },
    )
    assert r.status_code == 200
    d = r.json()
    assert len(d["recommendations"]) == 6
    assert d["hedging_benchmark"][0]["rms_hedging_error_toman"] > 0
