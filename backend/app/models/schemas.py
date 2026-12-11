from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class MacroInputs(BaseModel):
    xau_usd: float = Field(..., gt=0, description="Global spot gold price in USD per troy ounce")
    usd_toman_free: float = Field(..., gt=0, description="Tehran free-market USD rate (Toman per 1 USD)")
    usd_toman_ice: float = Field(197_935.0, gt=0, description="Iran Center of Exchange (ICE) USD rate (Toman)")
    spot_goldbar_toman: float = Field(..., gt=0, description="IME GoldBar CD price (Toman per 0.1g / 100 Soot)")
    purity: float = Field(0.995, gt=0, le=1.0, description="IME bullion fineness (0.995 = 995/1000)")
    customs_friction_pct: float = Field(0.0, ge=0.0, le=0.5, description="Customs/import friction (e.g. 0.04 for 4%)")
    contract_grams: float = Field(0.1, gt=0, description="Grams per GoldBar CD / option contract (0.1g)")
    akhza_ytm_pct: float = Field(44.22, ge=0.0, le=150.0, description="Islamic Treasury Bill (Akhza) effective YTM %")
    bank_deposit_pct: float = Field(22.5, ge=0.0, le=100.0, description="Official bank deposit annual rate %")


class ParityResult(BaseModel):
    parity_1g_toman: float
    parity_contract_toman: float
    spot_1g_toman: float
    spot_contract_toman: float
    bubble_toman: float
    bubble_pct: float
    implied_fx_toman: float
    fx_spread_pct: float
    sensitivity_grid: list[dict]


class AkhzaYtmRequest(BaseModel):
    face_value_toman: float = Field(100_000.0, gt=0, description="Akhza par value at maturity (100,000 Toman)")
    market_price_toman: float = Field(83_517.0, gt=0, description="Current clean trading price in Toman")
    days_to_maturity: int = Field(180, gt=0, le=1500, description="Calendar days remaining to maturity")


class AkhzaYtmResult(BaseModel):
    ytm_effective_pct: float
    ytm_simple_pct: float
    continuous_rate_pct: float
    discount_pct: float


class PutCallParityRequest(BaseModel):
    spot_toman: float = Field(..., gt=0, description="Underlying GoldBar CD price (Toman per 0.1g)")
    strike_toman: float = Field(..., gt=0, description="Option strike price K (Toman per 0.1g)")
    call_price_toman: float = Field(..., ge=0, description="Market Call price C (Toman per 0.1g)")
    put_price_toman: float = Field(..., ge=0, description="Market Put price P (Toman per 0.1g)")
    days_to_expiry: int = Field(..., gt=0, le=730, description="Calendar days to expiration")
    benchmark_rate_pct: float = Field(44.22, ge=0.0, le=150.0, description="Local benchmark rate (Akhza YTM %)")
    convenience_yield_pct: float = Field(0.0, ge=-20.0, le=50.0, description="Optional storage/convenience yield %")
    tx_cost_pct: float = Field(0.35, ge=0.0, le=10.0, description="Round-trip commission + slippage %")


class PutCallParityResult(BaseModel):
    time_years: float
    market_cp_diff_toman: float
    theo_cp_diff_toman: float
    parity_residual_toman: float
    pv_strike_implied_toman: float
    implied_rate_cont_pct: float
    implied_rate_eff_pct: float
    rate_spread_vs_benchmark_pct: float
    arbitrage_signal: Literal["CONVERSION_ARB", "REVERSAL_ARB", "NO_ARB_BAND"]
    arbitrage_explanation: str
    estimated_tx_cost_toman: float
    net_arb_edge_toman: float


class MarginRequest(BaseModel):
    option_type: Literal["call", "put"] = "call"
    is_covered_call: bool = False
    spot_toman: float = Field(..., gt=0, description="Underlying GoldBar settlement price S (Toman per 0.1g)")
    strike_toman: float = Field(..., gt=0, description="Option strike price K (Toman per 0.1g)")
    option_close_toman: float = Field(..., ge=0, description="Option closing/settlement price (Toman per 0.1g)")
    num_contracts: int = Field(10, ge=1, le=10000)
    contract_multiplier: float = Field(1.0, gt=0, description="1.0 when prices are per 0.1g GoldBar CD")
    risk_factor_a: float = Field(0.20, gt=0, le=1.0, description="IME underlying stress factor A (e.g. 0.20)")
    risk_factor_b: float = Field(0.10, gt=0, le=1.0, description="IME minimum strike factor B (e.g. 0.10)")
    maintenance_ratio: float = Field(0.70, gt=0, le=1.0, description="Maintenance margin threshold (0.70 = 70%)")
    account_cash_toman: float | None = Field(None, ge=0, description="Optional operational cash deposited (Toman)")


class MarginScenarioPoint(BaseModel):
    shock_pct: float
    spot_toman: float
    required_margin_toman: float
    maintenance_margin_toman: float
    estimated_equity_toman: float
    status: Literal["SAFE", "AT_RISK", "MARGIN_CALL", "COVERED"]


class MarginResult(BaseModel):
    moneyness: Literal["ITM", "ATM", "OTM"]
    intrinsic_per_contract_toman: float
    otm_per_contract_toman: float
    term_1_toman: float
    term_2_toman: float
    binding_term: Literal["TERM_1_UNDERLYING_RISK", "TERM_2_STRIKE_FLOOR", "COVERED_COLLATERAL"]
    required_margin_per_contract_toman: float
    maintenance_margin_per_contract_toman: float
    total_required_margin_toman: float
    total_maintenance_margin_toman: float
    premium_received_toman: float
    net_capital_at_risk_toman: float
    margin_call_spot_trigger_toman: float | None
    covered_collateral_value_toman: float
    static_return_pct: float
    scenarios: list[MarginScenarioPoint]


class OptionQuoteRow(BaseModel):
    strike_toman: float
    call_symbol: str
    call_bid_toman: float
    call_ask_toman: float
    call_last_toman: float
    put_symbol: str
    put_bid_toman: float
    put_ask_toman: float
    put_last_toman: float
    open_interest_call: int
    open_interest_put: int


class MarketFeedResponse(BaseModel):
    timestamp_tehran: str
    macro: MacroInputs
    gold_18k_1g_toman: float
    goldbar_prev_toman: float
    goldbar_vwap_toman: float
    akhza_sample: AkhzaYtmRequest
    expiry_label: str
    days_to_expiry: int
    source_urls: dict[str, str]
    option_chain: list[OptionQuoteRow]


class OptionChainBsmRequest(BaseModel):
    spot_toman: float = Field(..., gt=0)
    days_to_expiry: int = Field(45, gt=0, le=730)
    rate_eff_pct: float = Field(40.39, ge=0.0, le=150.0)
    convenience_yield_pct: float = Field(0.0, ge=-20.0, le=50.0)
    base_vol_pct: float = Field(38.0, gt=1.0, le=250.0, description="Model base volatility sigma %")
    tx_cost_one_way_pct: float = Field(0.35, ge=0.0, le=5.0, description="One-way Leland hedge cost %")
    rebalance_days: float = Field(2.0, gt=0.1, le=30.0, description="Delta-hedging rebalance interval in trading days")
    option_chain: list[OptionQuoteRow] | None = None


class BsmContractMetrics(BaseModel):
    symbol: str
    bid_toman: float
    ask_toman: float
    mid_toman: float
    last_toman: float
    bsm_fair_toman: float
    leland_bid_toman: float
    leland_ask_toman: float
    implied_vol_pct: float | None
    delta: float
    gamma: float
    gamma_1pct_toman: float
    theta_daily_toman: float
    vega_1pct_toman: float
    rho_1pct_toman: float
    signal: Literal["UNDERPRICED_BUY", "OVERPRICED_SELL", "FAIR_IN_BAND"]
    edge_toman: float


class OptionChainBsmRow(BaseModel):
    strike_toman: float
    moneyness_pct: float
    call: BsmContractMetrics
    put: BsmContractMetrics


class OptionChainBsmResponse(BaseModel):
    spot_toman: float
    days_to_expiry: int
    r_cont_pct: float
    leland_number: float
    leland_vol_bid_pct: float
    leland_vol_ask_pct: float
    rows: list[OptionChainBsmRow]


class StrategyLeg(BaseModel):
    leg_type: Literal["call", "put", "spot"]
    side: Literal["long", "short"]
    qty: int = Field(1, ge=1, le=5000)
    strike_toman: float | None = Field(None, gt=0)
    entry_price_toman: float = Field(..., ge=0)
    iv_pct: float = Field(38.0, gt=1.0, le=250.0)


class StrategyAnalyzeRequest(BaseModel):
    spot_toman: float = Field(..., gt=0)
    days_to_expiry: int = Field(45, gt=0, le=730)
    eval_days_elapsed: float = Field(0.0, ge=0.0, le=730.0)
    rate_eff_pct: float = Field(40.39, ge=0.0, le=150.0)
    convenience_yield_pct: float = Field(0.0, ge=-20.0, le=50.0)
    iv_shift_pct: float = Field(0.0, ge=-50.0, le=100.0)
    pop_vol_pct: float = Field(38.0, gt=1.0, le=200.0)
    commission_pct: float = Field(0.25, ge=0.0, le=5.0)
    heatmap_at_expiry: bool = True
    legs: list[StrategyLeg] = Field(..., min_length=1, max_length=8)


class StrategyCurvePoint(BaseModel):
    spot_toman: float
    pct_move: float
    pnl_expiry_toman: float
    pnl_eval_toman: float
    pnl_mid_toman: float


class StrategyHeatmapRow(BaseModel):
    fx_shock_pct: float
    cells: list[dict]


class StrategyAnalyzeResponse(BaseModel):
    net_debit_toman: float
    total_fees_toman: float
    estimated_margin_toman: float
    max_profit_toman: float | None
    max_loss_toman: float | None
    breakevens_toman: list[float]
    pop_pct: float
    net_delta: float
    net_gamma_1pct_toman: float
    net_theta_daily_toman: float
    net_vega_1pct_toman: float
    net_rho_1pct_toman: float
    curve: list[StrategyCurvePoint]
    heatmap: list[StrategyHeatmapRow]


class VolSurfaceRequest(BaseModel):
    spot_toman: float = Field(..., gt=0)
    days_to_expiry: int = Field(45, gt=0, le=730)
    rate_eff_pct: float = Field(40.39, ge=0.0, le=150.0)
    convenience_yield_pct: float = Field(0.0, ge=-20.0, le=50.0)
    option_chain: list[OptionQuoteRow] | None = None


class VolSmilePoint(BaseModel):
    strike_toman: float
    log_moneyness: float
    market_iv_pct: float
    call_iv_pct: float | None
    put_iv_pct: float | None
    svi_iv_pct: float
    residual_vol_pts: float
    signal: Literal["RICH_VOL", "CHEAP_VOL", "FAIR"]


class RndPoint(BaseModel):
    strike_toman: float
    pct_from_spot: float
    svi_density_per_100k: float
    bsm_density_per_100k: float


class TermStructurePoint(BaseModel):
    days: int
    atm_iv_pct: float
    otm_call_iv_pct: float
    otm_put_iv_pct: float


class VolSurfaceResponse(BaseModel):
    forward_toman: float
    atm_svi_iv_pct: float
    svi_a: float
    svi_b: float
    svi_rho: float
    svi_m: float
    svi_sigma: float
    fit_rmse_vol_pts: float
    rnd_integral: float
    implied_mean_toman: float
    implied_std_toman: float
    implied_skewness: float
    implied_excess_kurtosis: float
    prob_down_10_pct: float
    prob_up_10_pct: float
    prob_up_20_pct: float
    smile_points: list[VolSmilePoint]
    rnd_points: list[RndPoint]
    term_structure: list[TermStructurePoint]


class SvjModelRequest(BaseModel):
    spot_toman: float = Field(..., gt=0)
    days_to_expiry: int = Field(45, gt=0, le=730)
    rate_eff_pct: float = Field(40.39, ge=0.0, le=150.0)
    convenience_yield_pct: float = Field(0.0, ge=-20.0, le=50.0)
    v0_vol_pct: float = Field(34.0, gt=1.0, le=200.0, description="Initial spot volatility sqrt(v0) %")
    theta_vol_pct: float = Field(38.0, gt=1.0, le=200.0, description="Long-run volatility sqrt(theta) %")
    kappa: float = Field(3.0, gt=0.05, le=25.0, description="Mean-reversion speed kappa")
    xi: float = Field(0.55, ge=0.0, le=3.0, description="Volatility of volatility xi")
    rho_sv: float = Field(0.55, ge=-0.95, le=0.95, description="Spot-vol correlation rho (+ in Iran FX/gold)")
    jump_lambda: float = Field(5.0, ge=0.0, le=50.0, description="Poisson jump intensity (jumps/year)")
    jump_mean_pct: float = Field(4.5, ge=-40.0, le=40.0, description="Mean jump size mu_J %")
    jump_vol_pct: float = Field(5.5, ge=0.1, le=50.0, description="Jump size std dev sigma_J %")
    weekend_gap_mode: bool = True
    mc_paths: int = Field(4000, ge=500, le=15000)
    option_chain: list[OptionQuoteRow] | None = None


class SvjStrikeComparison(BaseModel):
    strike_toman: float
    market_call_mid_toman: float
    bsm_call_toman: float
    merton_call_toman: float
    heston_call_toman: float
    bates_svj_call_toman: float
    svj_edge_toman: float
    market_iv_pct: float | None
    merton_iv_pct: float | None
    heston_iv_pct: float | None
    bates_iv_pct: float | None


class SvjHistBin(BaseModel):
    spot_mid_toman: float
    pct_from_spot: float
    svj_prob_pct: float
    bsm_prob_pct: float


class SvjModelResponse(BaseModel):
    atm_strike_toman: float
    bsm_atm_toman: float
    merton_atm_toman: float
    heston_atm_toman: float
    bates_atm_toman: float
    jump_variance_share_pct: float
    mc_mean_toman: float
    mc_median_toman: float
    mc_p05_toman: float
    mc_p95_toman: float
    mc_var95_10short_toman: float
    mc_cvar95_10short_toman: float
    mc_prob_up_10_pct: float
    mc_prob_up_20_pct: float
    mc_prob_down_10_pct: float
    comparisons: list[SvjStrikeComparison]
    histogram: list[SvjHistBin]


class AdvisorRequest(BaseModel):
    spot_toman: float = Field(..., gt=0)
    days_to_expiry: int = Field(45, gt=0, le=730)
    rate_eff_pct: float = Field(40.56, ge=0.0, le=150.0)
    bubble_pct: float = Field(0.0, ge=-30.0, le=50.0)
    directional_view: Literal[
        "strong_bullish",
        "mild_bullish",
        "neutral_range",
        "mild_bearish",
        "volatile_breakout",
    ] = "mild_bullish"
    vol_view: Literal["low_vol_calm", "normal_carry", "fx_jump_risk"] = "fx_jump_risk"
    cash_capital_toman: float = Field(50_000_000.0, gt=0)
    held_goldbar_cds: int = Field(0, ge=0, le=5000)
    max_loss_pct: float = Field(12.0, gt=0.5, le=100.0)
    kelly_fraction: float = Field(0.5, gt=0.05, le=1.0)
    rebalance_days: float = Field(2.0, gt=0.5, le=15.0)
    tx_cost_one_way_pct: float = Field(0.35, ge=0.0, le=5.0)
    option_chain: list[OptionQuoteRow] | None = None


class RecommendedStrategy(BaseModel):
    name: str
    category: str
    rationale: str
    score: float
    recommended_sets: int
    capital_required_toman: float
    margin_required_toman: float
    expected_pnl_toman: float
    expected_roi_pct: float
    pop_pct: float
    cvar95_loss_toman: float
    kelly_allocation_pct: float
    legs: list[StrategyLeg]


class HedgingComparisonRow(BaseModel):
    model_name: str
    rms_hedging_error_toman: float
    rms_error_pct_of_premium: float
    p95_tracking_error_toman: float
    avg_tx_cost_toman: float


class ChecklistItem(BaseModel):
    title: str
    status: Literal["PASS", "WARN"]
    detail: str


class AdvisorResponse(BaseModel):
    recommendations: list[RecommendedStrategy]
    hedging_benchmark: list[HedgingComparisonRow]
    checklist: list[ChecklistItem]
