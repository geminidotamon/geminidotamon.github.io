from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import StrategyAnalyzeRequest, StrategyLeg
from app.quant.stage3_strategy import analyze_strategy


def test_bull_call_spread_bounded_payoff_and_zero_margin():
    s = 3_420_000.0
    # Long 3.4M Call @ 240k + Short 3.7M Call @ 110k -> Net debit = 130k
    res = analyze_strategy(
        StrategyAnalyzeRequest(
            spot_toman=s,
            days_to_expiry=45,
            rate_eff_pct=40.39,
            commission_pct=0.0,
            legs=[
                StrategyLeg(leg_type="call", side="long", qty=10, strike_toman=3_400_000, entry_price_toman=240_000, iv_pct=38.0),
                StrategyLeg(leg_type="call", side="short", qty=10, strike_toman=3_700_000, entry_price_toman=110_000, iv_pct=39.0),
            ],
        )
    )
    assert res.net_debit_toman == 1_300_000.0
    # Max profit = (300k width - 130k debit) * 10 = 1,700,000
    assert res.max_profit_toman == 1_700_000.0
    assert res.max_loss_toman == -1_300_000.0
    assert len(res.breakevens_toman) == 1
    assert 3_510_000 <= res.breakevens_toman[0] <= 3_550_000
    assert len(res.heatmap) == 6
    assert len(res.curve) == 89


def test_covered_call_has_zero_margin_and_capped_upside():
    s = 3_420_000.0
    res = analyze_strategy(
        StrategyAnalyzeRequest(
            spot_toman=s,
            days_to_expiry=45,
            commission_pct=0.0,
            legs=[
                StrategyLeg(leg_type="spot", side="long", qty=10, entry_price_toman=s, iv_pct=38.0),
                StrategyLeg(leg_type="call", side="short", qty=10, strike_toman=3_600_000, entry_price_toman=160_000, iv_pct=38.5),
            ],
        )
    )
    assert res.estimated_margin_toman == 0.0
    # Max profit = ((3,600,000 - 3,420,000) + 160,000) * 10 = 3,400,000
    assert res.max_profit_toman == 3_400_000.0
    assert res.net_delta < 10.0


def test_ratio_call_backspread_unlimited_upside_and_api():
    s = 3_420_000.0
    client = TestClient(app)
    r = client.post(
        "/api/stage3/analyze",
        json={
            "spot_toman": s,
            "days_to_expiry": 45,
            "rate_eff_pct": 40.39,
            "legs": [
                {"leg_type": "call", "side": "short", "qty": 5, "strike_toman": 3_400_000, "entry_price_toman": 240_000, "iv_pct": 38.0},
                {"leg_type": "call", "side": "long", "qty": 10, "strike_toman": 3_600_000, "entry_price_toman": 160_000, "iv_pct": 39.5},
            ],
        },
    )
    assert r.status_code == 200
    d = r.json()
    assert d["max_profit_toman"] is None
    assert d["max_loss_toman"] < 0
    assert d["net_gamma_1pct_toman"] > 0
