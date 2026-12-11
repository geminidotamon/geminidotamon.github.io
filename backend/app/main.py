from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.models.schemas import (
    AdvisorRequest,
    AdvisorResponse,
    AkhzaYtmRequest,
    AkhzaYtmResult,
    MacroInputs,
    MarginRequest,
    MarginResult,
    MarketFeedResponse,
    OptionChainBsmRequest,
    OptionChainBsmResponse,
    ParityResult,
    PutCallParityRequest,
    PutCallParityResult,
    StrategyAnalyzeRequest,
    StrategyAnalyzeResponse,
    SvjModelRequest,
    SvjModelResponse,
    VolSurfaceRequest,
    VolSurfaceResponse,
)
from app.quant.stage1_parity import (
    compute_akhza_ytm,
    compute_ime_margin,
    compute_iran_gold_parity,
    compute_put_call_parity,
)
from app.quant.stage2_bsm import analyze_option_chain_bsm
from app.quant.stage3_strategy import analyze_strategy
from app.quant.stage4_vol_surface import fit_svi_and_rnd
from app.quant.stage5_svj import run_svj_analysis
from app.quant.stage6_advisor import recommend_strategies
from app.services.market_data import build_option_chain, fetch_live_market_data

app = FastAPI(
    title="ZAR-OPTIX Iran Gold Options Quant Platform",
    description="Live Quantitative Pricing, Parity & Strategy Platform for IME Gold Bullion Options",
    version="0.2.0-stage1-live",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_origin_regex=r"https://.*\.(github\.io|vercel\.app)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "stage": "1"}


@app.get("/api/market/live", response_model=MarketFeedResponse)
async def get_live_market() -> MarketFeedResponse:
    return await fetch_live_market_data()


@app.post("/api/stage1/parity", response_model=ParityResult)
def stage1_parity(macro: MacroInputs) -> ParityResult:
    return compute_iran_gold_parity(macro)


@app.post("/api/stage1/akhza-ytm", response_model=AkhzaYtmResult)
def stage1_akhza_ytm(req: AkhzaYtmRequest) -> AkhzaYtmResult:
    return compute_akhza_ytm(req)


@app.post("/api/stage1/put-call-parity", response_model=PutCallParityResult)
def stage1_put_call_parity(req: PutCallParityRequest) -> PutCallParityResult:
    return compute_put_call_parity(req)


@app.post("/api/stage1/margin", response_model=MarginResult)
def stage1_margin(req: MarginRequest) -> MarginResult:
    return compute_ime_margin(req)


@app.post("/api/stage2/bsm-chain", response_model=OptionChainBsmResponse)
def stage2_bsm_chain(req: OptionChainBsmRequest) -> OptionChainBsmResponse:
    chain = req.option_chain or build_option_chain(
        req.spot_toman,
        req.rate_eff_pct,
        req.days_to_expiry,
    )
    return analyze_option_chain_bsm(req, chain)


@app.post("/api/stage3/analyze", response_model=StrategyAnalyzeResponse)
def stage3_analyze(req: StrategyAnalyzeRequest) -> StrategyAnalyzeResponse:
    return analyze_strategy(req)


@app.post("/api/stage4/vol-surface", response_model=VolSurfaceResponse)
def stage4_vol_surface(req: VolSurfaceRequest) -> VolSurfaceResponse:
    chain = req.option_chain or build_option_chain(
        req.spot_toman,
        req.rate_eff_pct,
        req.days_to_expiry,
    )
    return fit_svi_and_rnd(req, chain)


@app.post("/api/stage5/svj-analyze", response_model=SvjModelResponse)
def stage5_svj_analyze(req: SvjModelRequest) -> SvjModelResponse:
    chain = req.option_chain or build_option_chain(
        req.spot_toman,
        req.rate_eff_pct,
        req.days_to_expiry,
    )
    return run_svj_analysis(req, chain)


@app.post("/api/stage6/recommend", response_model=AdvisorResponse)
def stage6_recommend(req: AdvisorRequest) -> AdvisorResponse:
    chain = req.option_chain or build_option_chain(
        req.spot_toman,
        req.rate_eff_pct,
        req.days_to_expiry,
    )
    return recommend_strategies(req, chain)
