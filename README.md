# ZAR-OPTIX — IME Gold Bullion Options Quant & Strategy Platform

A full-stack quantitative decision-making, pricing, volatility surface, and strategy platform for **Iran Mercantile Exchange (IME) Gold Bullion Options** (`GoldBar` CD underlying, 0.1g / 100 Soot per contract, European exercise, Toman-denominated).

## Implemented Modules (Stages 1–6)
1. **Stage 1 — Iran Gold Parity, Akhza YTM, Put–Call Parity & IME Margin:** Live TGJU/TSETMC/IME feeds, domestic bubble $b(t)$, zero-coupon Akhza YTM extraction, conversion/reversal parity scanner, and IME worst-of-two margin + Covered Call calculator.
2. **Stage 2 — Black–Scholes–Merton (1973), Greeks & Leland (1985):** Fair value, all 5 Greeks ($\Delta, \Gamma, \Theta, \mathcal{V}, \rho$), Brent IV inversion, and Leland transaction-cost replication bands.
3. **Stage 3 — Natenberg Strategy Builder & `XAU × USD` Heatmap:** 6 Iran-calibrated presets, `T+t` vs. `Expiry` SVG payoff diagram, Breakevens, $\text{PoP}\%$, and dual-factor `XAU/USD × Free USD` P&L heatmap.
4. **Stage 4 — Gatheral SVI Vol Surface & Breeden–Litzenberger RND:** Arbitrage-free SVI calibration, `RICH_VOL`/`CHEAP_VOL` outlier scanner, risk-neutral density $f(K)$, skewness/kurtosis, and weekend-gap term structure.
5. **Stage 5 — Merton (1976), Heston (1993) & Bates (1996) SVJ:** Fourier characteristic-function pricing + 4,000-path Sat–Wed weekend-gap Monte Carlo with 95% VaR/CVaR.
6. **Stage 6 — Decision Advisor & Bakshi–Cao–Chen (1997) Hedging:** View-aware strategy ranking, Fractional-Kelly + CVaR position sizing, BCC smile-adjusted delta benchmark, and IME execution checklist.

---

## Run Locally
```bash
./start.sh
# Frontend: http://localhost:3000
# Backend:  http://127.0.0.1:8000
```

## Deploy as a Public Website (Accessible Anywhere)
> **Note:** GitHub Pages only hosts static HTML/JS files and cannot execute the Python (`FastAPI` / `SciPy` / `NumPy`) backend. To access the full live platform from any phone or computer:

1. **Deploy the Python Backend on [Render](https://render.com) (Free Tier):**
   - Connect this GitHub repository on Render using the included `render.yaml` blueprint (or create a Web Service with Root Directory `backend`, Build `pip install -r requirements.txt`, Start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
   - Copy your live backend URL (e.g. `https://zar-optix-api.onrender.com`).

2. **Deploy the Next.js Frontend on [Vercel](https://vercel.com) (Free Tier):**
   - Import this GitHub repository on Vercel.
   - Set **Root Directory** to `frontend`.
   - Add Environment Variable: `BACKEND_URL` = `https://zar-optix-api.onrender.com`.
   - Click **Deploy** — you will get a live HTTPS URL (e.g. `https://zar-optix.vercel.app`) accessible from any device!
