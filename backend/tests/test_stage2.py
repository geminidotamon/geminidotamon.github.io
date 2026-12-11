import math

from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import OptionChainBsmRequest
from app.quant.stage2_bsm import (
    analyze_option_chain_bsm,
    bsm_price_and_greeks,
    implied_volatility,
    leland_adjusted_vols,
)
from app.services.market_data import build_option_chain


def test_bsm_put_call_greek_identities():
    s = 3_420_790.0
    k = 3_500_000.0
    t = 45 / 365.0
    r_cont = math.log(1.4039)
    q_cont = 0.0
    sigma = 0.38

    c = bsm_price_and_greeks(s, k, t, r_cont, q_cont, sigma, "call")
    p = bsm_price_and_greeks(s, k, t, r_cont, q_cont, sigma, "put")

    # Exact Put-Call Parity
    assert abs((c["price"] - p["price"]) - (s - k * math.exp(-r_cont * t))) < 1e-4
    # Delta_Call - Delta_Put == 1 (when q == 0)
    assert abs((c["delta"] - p["delta"]) - 1.0) < 1e-6
    # Gamma & Vega identical for Call and Put
    assert abs(c["gamma"] - p["gamma"]) < 1e-12
    assert abs(c["vega_1pct"] - p["vega_1pct"]) < 1e-6
    # Call Rho > 0, Put Rho < 0, Theta < 0 for ATM/near-ATM
    assert c["rho_1pct"] > 0 and p["rho_1pct"] < 0
    assert c["theta_daily"] < 0


def test_implied_volatility_round_trip():
    s = 3_420_790.0
    k = 3_600_000.0
    t = 45 / 365.0
    r_cont = math.log(1.4039)
    sigma_true = 0.415

    c_px = bsm_price_and_greeks(s, k, t, r_cont, 0.0, sigma_true, "call")["price"]
    iv = implied_volatility(c_px, s, k, t, r_cont, 0.0, "call")
    assert iv is not None
    assert abs(iv - sigma_true) < 1e-4


def test_leland_band_widens_with_transaction_costs():
    le, sig_bid, sig_ask = leland_adjusted_vols(0.38, 0.004, 2.0)
    assert le > 0
    assert sig_bid < 0.38 < sig_ask


def test_stage2_bsm_chain_endpoint_and_signals():
    s = 3_420_790.0
    chain = build_option_chain(s, 40.39, 45)
    # Inject one deeply underpriced call and one deeply overpriced put to verify scanner flags
    chain[3].call_bid_toman = 10_000.0
    chain[3].call_ask_toman = 15_000.0
    chain[3].put_bid_toman = 900_000.0
    chain[3].put_ask_toman = 950_000.0

    res = analyze_option_chain_bsm(
        OptionChainBsmRequest(spot_toman=s, days_to_expiry=45, rate_eff_pct=40.39, base_vol_pct=38.0),
        chain,
    )
    assert len(res.rows) == len(chain)
    assert res.rows[3].call.signal == "UNDERPRICED_BUY"
    assert res.rows[3].put.signal == "OVERPRICED_SELL"

    client = TestClient(app)
    r = client.post(
        "/api/stage2/bsm-chain",
        json={"spot_toman": s, "days_to_expiry": 45, "rate_eff_pct": 40.39, "base_vol_pct": 38.0},
    )
    assert r.status_code == 200
    assert len(r.json()["rows"]) == 10
