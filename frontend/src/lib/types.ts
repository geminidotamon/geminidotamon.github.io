export interface MacroInputs {
  xau_usd: number;
  usd_toman_free: number;
  usd_toman_ice: number;
  spot_goldbar_toman: number;
  purity: number;
  customs_friction_pct: number;
  contract_grams: number;
  akhza_ytm_pct: number;
  bank_deposit_pct: number;
}

export interface SensitivityCell {
  xau_shock_pct: number;
  xau_usd: number;
  parity_contract_toman: number;
  pct_vs_spot: number;
}

export interface SensitivityRow {
  fx_shock_pct: number;
  usd_toman: number;
  cells: SensitivityCell[];
}

export interface ParityResult {
  parity_1g_toman: number;
  parity_contract_toman: number;
  spot_1g_toman: number;
  spot_contract_toman: number;
  bubble_toman: number;
  bubble_pct: number;
  implied_fx_toman: number;
  fx_spread_pct: number;
  sensitivity_grid: SensitivityRow[];
}

export interface AkhzaYtmRequest {
  face_value_toman: number;
  market_price_toman: number;
  days_to_maturity: number;
}

export interface AkhzaYtmResult {
  ytm_effective_pct: number;
  ytm_simple_pct: number;
  continuous_rate_pct: number;
  discount_pct: number;
}

export interface PutCallParityRequest {
  spot_toman: number;
  strike_toman: number;
  call_price_toman: number;
  put_price_toman: number;
  days_to_expiry: number;
  benchmark_rate_pct: number;
  convenience_yield_pct: number;
  tx_cost_pct: number;
}

export interface PutCallParityResult {
  time_years: number;
  market_cp_diff_toman: number;
  theo_cp_diff_toman: number;
  parity_residual_toman: number;
  pv_strike_implied_toman: number;
  implied_rate_cont_pct: number;
  implied_rate_eff_pct: number;
  rate_spread_vs_benchmark_pct: number;
  arbitrage_signal: "CONVERSION_ARB" | "REVERSAL_ARB" | "NO_ARB_BAND";
  arbitrage_explanation: string;
  estimated_tx_cost_toman: number;
  net_arb_edge_toman: number;
}

export interface MarginRequest {
  option_type: "call" | "put";
  is_covered_call: boolean;
  spot_toman: number;
  strike_toman: number;
  option_close_toman: number;
  num_contracts: number;
  contract_multiplier: number;
  risk_factor_a: number;
  risk_factor_b: number;
  maintenance_ratio: number;
  account_cash_toman: number | null;
}

export interface MarginScenarioPoint {
  shock_pct: number;
  spot_toman: number;
  required_margin_toman: number;
  maintenance_margin_toman: number;
  estimated_equity_toman: number;
  status: "SAFE" | "AT_RISK" | "MARGIN_CALL" | "COVERED";
}

export interface MarginResult {
  moneyness: "ITM" | "ATM" | "OTM";
  intrinsic_per_contract_toman: number;
  otm_per_contract_toman: number;
  term_1_toman: number;
  term_2_toman: number;
  binding_term: "TERM_1_UNDERLYING_RISK" | "TERM_2_STRIKE_FLOOR" | "COVERED_COLLATERAL";
  required_margin_per_contract_toman: number;
  maintenance_margin_per_contract_toman: number;
  total_required_margin_toman: number;
  total_maintenance_margin_toman: number;
  premium_received_toman: number;
  net_capital_at_risk_toman: number;
  margin_call_spot_trigger_toman: number | null;
  covered_collateral_value_toman: number;
  static_return_pct: number;
  scenarios: MarginScenarioPoint[];
}

export interface OptionQuoteRow {
  strike_toman: number;
  call_symbol: string;
  call_bid_toman: number;
  call_ask_toman: number;
  call_last_toman: number;
  put_symbol: string;
  put_bid_toman: number;
  put_ask_toman: number;
  put_last_toman: number;
  open_interest_call: number;
  open_interest_put: number;
}

export interface MarketFeedResponse {
  timestamp_tehran: string;
  macro: MacroInputs;
  gold_18k_1g_toman: number;
  goldbar_prev_toman: number;
  goldbar_vwap_toman: number;
  akhza_sample: AkhzaYtmRequest;
  expiry_label: string;
  days_to_expiry: number;
  source_urls: Record<string, string>;
  option_chain: OptionQuoteRow[];
}

export interface OptionChainBsmRequest {
  spot_toman: number;
  days_to_expiry: number;
  rate_eff_pct: number;
  convenience_yield_pct: number;
  base_vol_pct: number;
  tx_cost_one_way_pct: number;
  rebalance_days: number;
  option_chain?: OptionQuoteRow[];
}

export interface BsmContractMetrics {
  symbol: string;
  bid_toman: number;
  ask_toman: number;
  mid_toman: number;
  last_toman: number;
  bsm_fair_toman: number;
  leland_bid_toman: number;
  leland_ask_toman: number;
  implied_vol_pct: number | null;
  delta: number;
  gamma: number;
  gamma_1pct_toman: number;
  theta_daily_toman: number;
  vega_1pct_toman: number;
  rho_1pct_toman: number;
  signal: "UNDERPRICED_BUY" | "OVERPRICED_SELL" | "FAIR_IN_BAND";
  edge_toman: number;
}

export interface OptionChainBsmRow {
  strike_toman: number;
  moneyness_pct: number;
  call: BsmContractMetrics;
  put: BsmContractMetrics;
}

export interface OptionChainBsmResponse {
  spot_toman: number;
  days_to_expiry: number;
  r_cont_pct: number;
  leland_number: number;
  leland_vol_bid_pct: number;
  leland_vol_ask_pct: number;
  rows: OptionChainBsmRow[];
}

export interface StrategyLeg {
  leg_type: "call" | "put" | "spot";
  side: "long" | "short";
  qty: number;
  strike_toman: number | null;
  entry_price_toman: number;
  iv_pct: number;
}

export interface StrategyAnalyzeRequest {
  spot_toman: number;
  days_to_expiry: number;
  eval_days_elapsed: number;
  rate_eff_pct: number;
  convenience_yield_pct: number;
  iv_shift_pct: number;
  pop_vol_pct: number;
  commission_pct: number;
  heatmap_at_expiry: boolean;
  legs: StrategyLeg[];
}

export interface StrategyCurvePoint {
  spot_toman: number;
  pct_move: number;
  pnl_expiry_toman: number;
  pnl_eval_toman: number;
  pnl_mid_toman: number;
}

export interface StrategyHeatmapCell {
  xau_shock_pct: number;
  spot_toman: number;
  pnl_toman: number;
}

export interface StrategyHeatmapRow {
  fx_shock_pct: number;
  cells: StrategyHeatmapCell[];
}

export interface StrategyAnalyzeResponse {
  net_debit_toman: number;
  total_fees_toman: number;
  estimated_margin_toman: number;
  max_profit_toman: number | null;
  max_loss_toman: number | null;
  breakevens_toman: number[];
  pop_pct: number;
  net_delta: number;
  net_gamma_1pct_toman: number;
  net_theta_daily_toman: number;
  net_vega_1pct_toman: number;
  net_rho_1pct_toman: number;
  curve: StrategyCurvePoint[];
  heatmap: StrategyHeatmapRow[];
}

export interface VolSurfaceRequest {
  spot_toman: number;
  days_to_expiry: number;
  rate_eff_pct: number;
  convenience_yield_pct: number;
  option_chain?: OptionQuoteRow[];
}

export interface VolSmilePoint {
  strike_toman: number;
  log_moneyness: number;
  market_iv_pct: number;
  call_iv_pct: number | null;
  put_iv_pct: number | null;
  svi_iv_pct: number;
  residual_vol_pts: number;
  signal: "RICH_VOL" | "CHEAP_VOL" | "FAIR";
}

export interface RndPoint {
  strike_toman: number;
  pct_from_spot: number;
  svi_density_per_100k: number;
  bsm_density_per_100k: number;
}

export interface TermStructurePoint {
  days: number;
  atm_iv_pct: number;
  otm_call_iv_pct: number;
  otm_put_iv_pct: number;
}

export interface VolSurfaceResponse {
  forward_toman: number;
  atm_svi_iv_pct: number;
  svi_a: number;
  svi_b: number;
  svi_rho: number;
  svi_m: number;
  svi_sigma: number;
  fit_rmse_vol_pts: number;
  rnd_integral: number;
  implied_mean_toman: number;
  implied_std_toman: number;
  implied_skewness: number;
  implied_excess_kurtosis: number;
  prob_down_10_pct: number;
  prob_up_10_pct: number;
  prob_up_20_pct: number;
  smile_points: VolSmilePoint[];
  rnd_points: RndPoint[];
  term_structure: TermStructurePoint[];
}

export interface SvjModelRequest {
  spot_toman: number;
  days_to_expiry: number;
  rate_eff_pct: number;
  convenience_yield_pct: number;
  v0_vol_pct: number;
  theta_vol_pct: number;
  kappa: number;
  xi: number;
  rho_sv: number;
  jump_lambda: number;
  jump_mean_pct: number;
  jump_vol_pct: number;
  weekend_gap_mode: boolean;
  mc_paths: number;
  option_chain?: OptionQuoteRow[];
}

export interface SvjStrikeComparison {
  strike_toman: number;
  market_call_mid_toman: number;
  bsm_call_toman: number;
  merton_call_toman: number;
  heston_call_toman: number;
  bates_svj_call_toman: number;
  svj_edge_toman: number;
  market_iv_pct: number | null;
  merton_iv_pct: number | null;
  heston_iv_pct: number | null;
  bates_iv_pct: number | null;
}

export interface SvjHistBin {
  spot_mid_toman: number;
  pct_from_spot: number;
  svj_prob_pct: number;
  bsm_prob_pct: number;
}

export interface SvjModelResponse {
  atm_strike_toman: number;
  bsm_atm_toman: number;
  merton_atm_toman: number;
  heston_atm_toman: number;
  bates_atm_toman: number;
  jump_variance_share_pct: number;
  mc_mean_toman: number;
  mc_median_toman: number;
  mc_p05_toman: number;
  mc_p95_toman: number;
  mc_var95_10short_toman: number;
  mc_cvar95_10short_toman: number;
  mc_prob_up_10_pct: number;
  mc_prob_up_20_pct: number;
  mc_prob_down_10_pct: number;
  comparisons: SvjStrikeComparison[];
  histogram: SvjHistBin[];
}

export type DirectionalView =
  | "strong_bullish"
  | "mild_bullish"
  | "neutral_range"
  | "mild_bearish"
  | "volatile_breakout";

export type VolView = "low_vol_calm" | "normal_carry" | "fx_jump_risk";

export interface AdvisorRequest {
  spot_toman: number;
  days_to_expiry: number;
  rate_eff_pct: number;
  bubble_pct: number;
  directional_view: DirectionalView;
  vol_view: VolView;
  cash_capital_toman: number;
  held_goldbar_cds: number;
  max_loss_pct: number;
  kelly_fraction: number;
  rebalance_days: number;
  tx_cost_one_way_pct: number;
  option_chain?: OptionQuoteRow[];
}

export interface RecommendedStrategy {
  name: string;
  category: string;
  rationale: string;
  score: number;
  recommended_sets: number;
  capital_required_toman: number;
  margin_required_toman: number;
  expected_pnl_toman: number;
  expected_roi_pct: number;
  pop_pct: number;
  cvar95_loss_toman: number;
  kelly_allocation_pct: number;
  legs: StrategyLeg[];
}

export interface HedgingComparisonRow {
  model_name: string;
  rms_hedging_error_toman: number;
  rms_error_pct_of_premium: number;
  p95_tracking_error_toman: number;
  avg_tx_cost_toman: number;
}

export interface ChecklistItem {
  title: string;
  status: "PASS" | "WARN";
  detail: string;
}

export interface AdvisorResponse {
  recommendations: RecommendedStrategy[];
  hedging_benchmark: HedgingComparisonRow[];
  checklist: ChecklistItem[];
}
