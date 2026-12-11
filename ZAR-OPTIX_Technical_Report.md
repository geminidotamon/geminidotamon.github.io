# ZAR-OPTIX — Complete Technical & Quantitative Report

**Target Market:** Iran Mercantile Exchange (IME) Gold Bullion Options (`GoldBar` Certificate of Deposit underlying, 0.1g / 100 Soot per contract, 995 fineness, European-style exercise)  
**Currency & Language:** Toman-only (`T`), 100% English UI (`num-tabular` sans-serif numeric typography)  
**Stack:** Python 3.12 (`FastAPI`, `NumPy`, `SciPy`, `httpx`, `Pydantic`, `pytest`) + `Next.js 16.5` (`React 19`, `TypeScript`, `Tailwind CSS`, `lucide-react`)  
**Local Ports:** Frontend `http://localhost:3001` | Backend `http://127.0.0.1:8001` (launcher: `start.sh`)

---

## 1. Market Context & Workspace Findings
- Inspected IME reference documents (`امیدنامه-قرارداد-آتی-شمش-طلا.PDF`, `آموزش-شمش.PDF`, and `cdn.ime.co.ir` screenshots) to distinguish **Gold Bullion Futures (`GB`, 1.0g/contract)** from **Gold Bullion CD Options (`GoldBar`, 0.1g = 100 Soot/contract, European)**.
- Modeled Iran-specific market drivers: dual-factor pricing (`XAU/USD × Free USD/Toman`), domestic bullion bubble $b(t)$, high local risk-free carry (Islamic Treasury Bills / `Akhza` YTM ~40%+), right-skewed FX jump risk, discrete Sat–Wed trading calendar with Saturday-morning weekend gaps, and IME's worst-of-two clearinghouse margin rules.

---

## 2. Live Data Feeds (`backend/app/services/market_data.py`)
`GET /api/market/live` concurrently fetches (`asyncio.gather` + `httpx`) and gracefully falls back if an upstream endpoint is unreachable:
1. **Global Gold (`XAU/USD`):** `api.tgju.org/v1/market/indicator/summary-table-data/ons` with Yahoo Finance (`GC=F`) fallback.
2. **Free-Market Dollar (`USD/Toman`):** `api.tgju.org/v1/market/indicator/summary-table-data/price_dollar_rl`.
3. **IME GoldBar Spot (0.1g, 995):** `ime.co.ir/SubSystems/IME/Services/Home/imedata.asmx/GetGoldCDData` (`2.0s` timeout) with live TGJU `geram24` scaled to `0.1g × 0.995` fallback.
4. **Live Akhza Treasury Yield (`YTM_eff`):** Queries `cdn.tsetmc.com/api/Instrument/GetInstrumentSearch/اخزا`, parses the 6-digit Jalali maturity date (`YYMMDD`) from `lVal30`, converts Jalali → Gregorian (`jalali_to_gregorian`), selects a mid-curve bill (`60–400` days to maturity), fetches its closing price via `GetClosingPriceInfo/{insCode}`, and computes exact Effective Annual YTM.
5. **Source Attribution:** Returns `source_urls` for every variable card (`SourceCircleLink` `↗` button in the bottom-right corner of KPI/input cards).
6. **Option Chain Generation (`build_option_chain`):** Generates a 10-strike arbitrage-consistent Dey 1405 (`45 DTE`) option chain (`CGB-DEY05-*` / `PGB-DEY05-*`) centered on live spot with right-skewed implied volatility when live IME option order-book quotes are not supplied.

---

## 3. Quantitative Modules & Implemented Mathematics (Stages 1–6)

### Stage 1: Iran Gold Parity, Akhza YTM, Put–Call Parity & IME Margin (`backend/app/quant/stage1_parity.py`)
- **Iran Gold Parity (`POST /api/stage1/parity`):**
  $$S_{\text{parity}} = \frac{\text{XAU/USD} \times \text{FX}_{\text{free}}}{31.1034768} \times \text{purity} \times (1 + \tau) \times \text{contract\_grams}$$
  Computes domestic bubble $b(t) = S_{\text{IME}}/S_{\text{parity}} - 1$, implied gold dollar $\text{FX}_{\text{implied}}$, and a `6 × 5` `XAU/USD × USD/Toman` parity sensitivity grid.
- **Akhza Zero-Coupon YTM (`POST /api/stage1/akhza-ytm`):**
  $$\text{YTM}_{\text{eff}} = \left(\frac{F}{P}\right)^{\frac{365}{d}} - 1, \quad \text{YTM}_{\text{simple}} = \left(\frac{F-P}{P}\right)\frac{365}{d}, \quad r_{\text{cont}} = \ln(1 + \text{YTM}_{\text{eff}})$$
- **Put–Call Parity (`POST /api/stage1/put-call-parity`):**
  Extracts implied continuous & effective Rial carry rate from $C - P = S e^{-qT} - K e^{-rT}$ and flags `CONVERSION_ARB`, `REVERSAL_ARB`, or `NO_ARB_BAND` net of transaction costs.
- **IME Required Margin & Covered Call (`POST /api/stage1/margin`):**
  $$\text{Required Margin} = \max\big(\text{Close}_{\text{opt}} + A \cdot S - \text{OTM},\; \text{Close}_{\text{opt}} + B \cdot K\big) \times \text{Multiplier}$$
  with $A = 0.20$, $B = 0.10$, `Maintenance Margin = 0.70 × Required Margin`, zero cash margin for **Covered Calls** (pledged `GoldBar` CDs), spot-shock stress table (`-20%..+25%`), and binary-searched Margin Call spot trigger.

### Stage 2: Black–Scholes–Merton (1973), Greeks & Leland (1985) (`backend/app/quant/stage2_bsm.py`)
- **`POST /api/stage2/bsm-chain`:**
  - Exact European **BSM (1973, *JPE*)** pricing and all 5 Greeks: $\Delta$, $\Gamma$ (plus $+1\%$ spot convexity P&L $\frac{1}{2}\Gamma(0.01S)^2$), daily $\Theta$, $1\%$ Vega, and $1\%$ Rho.
  - **Implied Volatility:** Brent root-finding (`scipy.optimize.brentq`) on market mid prices.
  - **Leland (1985, *JF*) Transaction-Cost Volatility:**
    $$\text{Le} = \sqrt{\frac{2}{\pi}}\frac{k_{\text{tc}}}{\sigma\sqrt{\Delta t}}, \quad \hat{\sigma}_{\text{ask}} = \sigma\sqrt{1 + \text{Le}}, \quad \hat{\sigma}_{\text{bid}} = \sigma\sqrt{\max(0.05, 1 - \text{Le})}$$
    Produces replication bounds $[V(\hat{\sigma}_{\text{bid}}), V(\hat{\sigma}_{\text{ask}})]$ and flags `UNDERPRICED_BUY`, `OVERPRICED_SELL`, or `FAIR_IN_BAND`.

### Stage 3: Multi-Leg Strategy Builder & Dual-Factor Heatmap (`backend/app/quant/stage3_strategy.py`)
- **`POST /api/stage3/analyze`:**
  - Evaluates up to 8 `call`, `put`, or `spot` (`GoldBar` CD) legs with commissions and Covered Call margin offsetting.
  - Computes net debit/credit, exact piecewise-linear expiry `max_profit` / `max_loss`, interpolated breakevens, 250-quantile lognormal Probability of Profit ($\text{PoP}\%$), portfolio net Greeks, 89-point `T+t` vs. `Expiry` payoff curves, and a `6 × 5` `XAU/USD × Free USD` P&L heatmap.

### Stage 4: Gatheral SVI Vol Surface & Breeden–Litzenberger RND (`backend/app/quant/stage4_vol_surface.py`)
- **`POST /api/stage4/vol-surface`:**
  - Fits Gatheral raw SVI total variance $w(k) = a + b(\rho(k-m) + \sqrt{(k-m)^2 + \sigma_{\text{svi}}^2})$ via bounded `least_squares` with a soft butterfly no-arbitrage penalty; flags `RICH_VOL` / `CHEAP_VOL` / `FAIR` residuals.
  - Extracts **Breeden–Litzenberger (1978)** Risk-Neutral Density $f(K) = e^{rT}\frac{\partial^2 C_{\text{SVI}}}{\partial K^2}$ on a 101-point grid, computing integral, implied mean, std dev, skewness, excess kurtosis, tail probabilities (`P(Down>10%)`, `P(Up>10%)`, `P(Up>20%)`), and weekend-gap-adjusted term structure (`15D–120D`).

### Stage 5: Merton (1976), Heston (1993) & Bates (1996) SVJ (`backend/app/quant/stage5_svj.py`)
- **`POST /api/stage5/svj-analyze`:**
  - **Merton (1976, *JFE*):** Poisson-weighted BSM jump-diffusion series.
  - **Heston (1993, *RFS*) & Bates (1996, *RFS*):** Fourier characteristic-function pricing (`bates_char_func` using the Little Heston Trap branch + 160-point quadrature) capturing positive spot–vol correlation ($\rho_{\text{sv}} > 0$) + upward FX jumps.
  - **Vectorized Monte Carlo (`mc_paths = 4,000`):** Daily SVJ paths concentrating Sat–Wed weekend gaps onto Saturday opens; outputs jump variance share, `5%–95%` range, 95% VaR/CVaR on 10 Short ATM Calls, and SVJ vs. BSM histogram bins.

### Stage 6: Strategy Recommender, Kelly Sizing & BCC Hedging (`backend/app/quant/stage6_advisor.py`)
- **`POST /api/stage6/recommend`:**
  - Simulates 2,000 view-adjusted Bates SVJ terminal paths and ranks 7 candidate structures (`Covered Call`, `Bull Call Spread`, `Ratio Call Backspread`, `Protective Collar`, `Long Straddle`, `Iron Condor`, `Bear Put Spread`) by composite score (Sharpe-like ratio, PoP, capped Return/CVaR, ROI, and view/collateral suitability).
  - Computes **Fractional-Kelly** position sizing bounded by cash capital, max 95% CVaR risk budget, and IME 2,000-contract limits.
  - Runs **Bakshi, Cao & Chen (1997, *JF*)** discrete delta-hedging benchmark (`400` SVJ paths) comparing `BSM Delta (1973)`, `Leland Delta (1985)`, and `BCC Smile-Adjusted Delta (1997)`.
  - Generates a 5-item IME execution & risk checklist.

---

## 4. Frontend Components (`frontend/src/`)
- `components/MacroRibbon.tsx`: Top macro KPI strip with `Sync Live Feeds` and `SourceCircleLink` buttons.
- `components/DecisionAdvisorLab.tsx`: Stage 6 Decision Engine, #1 Strategy spotlight with one-click `Open in Strategy Builder`, BCC hedging table, and IME checklist.
- `components/SvjJumpLab.tsx`: Stage 5 regime presets, 4-model IV smile SVG, MC histogram SVG, and 4-model pricing table.
- `components/VolSurfaceLab.tsx`: Stage 4 SVI Smile SVG, Breeden–Litzenberger RND SVG, residual scanner, and term structure.
- `components/StrategyBuilderLab.tsx`: Stage 3 6-preset multi-leg builder, `T+t` / `IV` sliders, Payoff SVG, and `XAU × USD` P&L heatmap.
- `components/OptionChainBsmLab.tsx`: Stage 2 Deribit-style split Call|Strike|Put chain, 5-Greeks inspector, Leland band, and BSM value SVG.
- `components/ParityBubbleLab.tsx`, `components/PutCallParityLab.tsx`, `components/MarginSimulatorLab.tsx`, `components/Stage1TheoryLab.tsx`: Stage 1 parity, Akhza YTM calculator, Put–Call parity, margin stress simulator, and formula reference.

---

## 5. Verification & Known Assumptions
- **Automated Tests:** `pytest -v` — **19/19 passed** across `backend/tests/test_stage1.py`–`test_stage6.py`.
- **Frontend Build:** `tsc --noEmit`, `eslint src` (`0` errors, `0` warnings), and `next build` all passed.
- **Browser E2E:** Verified live on `http://localhost:3001` across all tabs (`0` console errors, `0` HTTP `>= 400` errors, `0` Persian/Arabic characters).
- **Key Assumptions to Keep in Mind:**
  1. **Option Chain Quotes:** Until a live IME options order-book scraper/CSV feed is connected, the 10-strike option chain is synthetically generated around live `GoldBar` spot and live `Akhza` YTM; all macro inputs (`XAU`, `USD`, `GoldBar`, `Akhza`) are live.
  2. **Stage 6 Margin & Capital on Held CDs:** `Capital Required` reflects incremental fresh cash needed (so holding `20` `GoldBar` CDs shows minimal fresh cash on a Collar/Covered Call while `Expected P&L` includes underlying spot moves).
  3. **Spread Margin:** Stage 3/6 margin calculation conservatively charges naked margin on uncovered short option legs rather than assuming broker-side vertical spread margin netting.
