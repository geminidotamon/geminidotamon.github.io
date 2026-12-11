import math

from app.models.schemas import (
    AkhzaYtmRequest,
    MacroInputs,
    MarginRequest,
    PutCallParityRequest,
)
from app.quant.stage1_parity import (
    compute_akhza_ytm,
    compute_ime_margin,
    compute_iran_gold_parity,
    compute_put_call_parity,
)
from app.services.market_data import build_base_market_state


def test_iran_gold_parity_in_toman():
    macro = MacroInputs(
        xau_usd=3638.0,
        usd_toman_free=297_750.0,
        spot_goldbar_toman=3_448_000.0,
        purity=0.995,
        customs_friction_pct=0.0,
        contract_grams=0.1,
    )
    res = compute_iran_gold_parity(macro)
    assert 3_460_000 < res.parity_contract_toman < 3_470_000
    assert -1.0 < res.bubble_pct < 0.0
    assert 295_000 < res.implied_fx_toman < 298_000
    assert len(res.sensitivity_grid) == 6


def test_akhza_ytm_calculation():
    res = compute_akhza_ytm(
        AkhzaYtmRequest(
            face_value_toman=100_000.0,
            market_price_toman=83_517.0,
            days_to_maturity=180,
        )
    )
    assert 44.0 < res.ytm_effective_pct < 44.5
    assert 39.5 < res.ytm_simple_pct < 40.5
    assert 36.0 < res.continuous_rate_pct < 37.0


def test_put_call_parity_implied_rate_and_arb_bands():
    s = 3_448_000.0
    k = 3_500_000.0
    days = 45
    t = days / 365.0
    r_eff = 0.4422
    r_cont = math.log(1.0 + r_eff)
    p = 150_000.0
    c = p + s - k * math.exp(-r_cont * t)

    res = compute_put_call_parity(
        PutCallParityRequest(
            spot_toman=s,
            strike_toman=k,
            call_price_toman=c,
            put_price_toman=p,
            days_to_expiry=days,
            benchmark_rate_pct=44.22,
            tx_cost_pct=0.35,
        )
    )
    assert abs(res.implied_rate_eff_pct - 44.22) < 0.1

    res_conv = compute_put_call_parity(
        PutCallParityRequest(
            spot_toman=s,
            strike_toman=k,
            call_price_toman=c + 40_000.0,
            put_price_toman=p,
            days_to_expiry=days,
            benchmark_rate_pct=44.22,
            tx_cost_pct=0.35,
        )
    )
    assert res_conv.arbitrage_signal == "CONVERSION_ARB"
    assert res_conv.net_arb_edge_toman > 0


def test_ime_margin_worst_of_two_and_covered_call():
    far_otm = compute_ime_margin(
        MarginRequest(
            option_type="call",
            is_covered_call=False,
            spot_toman=3_448_000.0,
            strike_toman=4_500_000.0,
            option_close_toman=25_000.0,
            num_contracts=10,
        )
    )
    assert far_otm.moneyness == "OTM"
    assert far_otm.otm_per_contract_toman == 1_052_000.0
    assert far_otm.binding_term == "TERM_2_STRIKE_FLOOR"
    assert far_otm.required_margin_per_contract_toman == 475_000.0
    assert far_otm.maintenance_margin_per_contract_toman == 475_000.0 * 0.70

    cov = compute_ime_margin(
        MarginRequest(
            option_type="call",
            is_covered_call=True,
            spot_toman=3_448_000.0,
            strike_toman=3_600_000.0,
            option_close_toman=120_000.0,
            num_contracts=10,
        )
    )
    assert cov.binding_term == "COVERED_COLLATERAL"
    assert cov.total_required_margin_toman == 0.0
    assert cov.covered_collateral_value_toman == 34_480_000.0
    assert cov.margin_call_spot_trigger_toman is None


def test_base_market_state_english_only_toman():
    state = build_base_market_state()
    assert state.macro.spot_goldbar_toman == 3_448_000.0
    assert len(state.option_chain) == 10
    for row in state.option_chain:
        assert all(ord(ch) < 128 for ch in row.call_symbol)
        assert all(ord(ch) < 128 for ch in row.put_symbol)
