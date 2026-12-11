"use client";

import React, { useEffect, useState } from "react";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");
const apiUrl = (path: string) => `${API_BASE}${path}`;
import {
  Layers,
  Scale,
  ShieldAlert,
  BookOpen,
  Activity,
  Compass,
  Waves,
  Cpu,
  Award,
} from "lucide-react";
import {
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
  StrategyLeg,
  SvjModelRequest,
  SvjModelResponse,
  VolSurfaceRequest,
  VolSurfaceResponse,
} from "@/lib/types";
import { MacroRibbon } from "@/components/MacroRibbon";
import { ParityBubbleLab } from "@/components/ParityBubbleLab";
import { PutCallParityLab } from "@/components/PutCallParityLab";
import { MarginSimulatorLab } from "@/components/MarginSimulatorLab";
import { OptionChainBsmLab } from "@/components/OptionChainBsmLab";
import { StrategyBuilderLab } from "@/components/StrategyBuilderLab";
import { VolSurfaceLab } from "@/components/VolSurfaceLab";
import { SvjJumpLab } from "@/components/SvjJumpLab";
import { DecisionAdvisorLab } from "@/components/DecisionAdvisorLab";
import { Stage1TheoryLab } from "@/components/Stage1TheoryLab";

type ActiveTab =
  | "advisor"
  | "svj"
  | "vol"
  | "strategy"
  | "chain"
  | "parity"
  | "pcp"
  | "margin"
  | "theory";

export default function Home() {
  const [tab, setTab] = useState<ActiveTab>("advisor");
  const [feed, setFeed] = useState<MarketFeedResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [parity, setParity] = useState<ParityResult | null>(null);
  const [pcpReq, setPcpReq] = useState<PutCallParityRequest | null>(null);
  const [pcpRes, setPcpRes] = useState<PutCallParityResult | null>(null);
  const [akhzaReq, setAkhzaReq] = useState<AkhzaYtmRequest | null>(null);
  const [akhzaRes, setAkhzaRes] = useState<AkhzaYtmResult | null>(null);
  const [marginReq, setMarginReq] = useState<MarginRequest | null>(null);
  const [marginRes, setMarginRes] = useState<MarginResult | null>(null);
  const [bsmReq, setBsmReq] = useState<OptionChainBsmRequest | null>(null);
  const [bsmRes, setBsmRes] = useState<OptionChainBsmResponse | null>(null);
  const [stratReq, setStratReq] = useState<StrategyAnalyzeRequest | null>(null);
  const [stratRes, setStratRes] = useState<StrategyAnalyzeResponse | null>(null);
  const [volReq, setVolReq] = useState<VolSurfaceRequest | null>(null);
  const [volRes, setVolRes] = useState<VolSurfaceResponse | null>(null);
  const [svjReq, setSvjReq] = useState<SvjModelRequest | null>(null);
  const [svjRes, setSvjRes] = useState<SvjModelResponse | null>(null);
  const [advReq, setAdvReq] = useState<AdvisorRequest | null>(null);
  const [advRes, setAdvRes] = useState<AdvisorResponse | null>(null);

  const hydrateFromFeed = (data: MarketFeedResponse) => {
    setFeed(data);
    const atmIdx = Math.max(
      0,
      data.option_chain.findIndex((r) => r.strike_toman >= data.macro.spot_goldbar_toman)
    );
    const atmRow = data.option_chain[atmIdx] ?? data.option_chain[0];
    const otmCallRow =
      data.option_chain[Math.min(data.option_chain.length - 1, atmIdx + 2)] ?? atmRow;

    const cMid = Math.round((atmRow.call_bid_toman + atmRow.call_ask_toman) / 2);
    const pMid = Math.round((atmRow.put_bid_toman + atmRow.put_ask_toman) / 2);
    const otmCMid = Math.round((otmCallRow.call_bid_toman + otmCallRow.call_ask_toman) / 2);

    setAkhzaReq(data.akhza_sample);
    setPcpReq({
      spot_toman: data.macro.spot_goldbar_toman,
      strike_toman: atmRow.strike_toman,
      call_price_toman: cMid,
      put_price_toman: pMid,
      days_to_expiry: data.days_to_expiry,
      benchmark_rate_pct: data.macro.akhza_ytm_pct,
      convenience_yield_pct: 0.0,
      tx_cost_pct: 0.35,
    });

    setMarginReq({
      option_type: "call",
      is_covered_call: false,
      spot_toman: data.macro.spot_goldbar_toman,
      strike_toman: otmCallRow.strike_toman,
      option_close_toman: otmCallRow.call_last_toman,
      num_contracts: 10,
      contract_multiplier: 1.0,
      risk_factor_a: 0.2,
      risk_factor_b: 0.1,
      maintenance_ratio: 0.7,
      account_cash_toman: null,
    });

    setBsmReq({
      spot_toman: data.macro.spot_goldbar_toman,
      days_to_expiry: data.days_to_expiry,
      rate_eff_pct: data.macro.akhza_ytm_pct,
      convenience_yield_pct: 0.0,
      base_vol_pct: 38.0,
      tx_cost_one_way_pct: 0.35,
      rebalance_days: 2.0,
      option_chain: data.option_chain,
    });

    setStratReq({
      spot_toman: data.macro.spot_goldbar_toman,
      days_to_expiry: data.days_to_expiry,
      eval_days_elapsed: 0,
      rate_eff_pct: data.macro.akhza_ytm_pct,
      convenience_yield_pct: 0.0,
      iv_shift_pct: 0,
      pop_vol_pct: 38.0,
      commission_pct: 0.25,
      heatmap_at_expiry: true,
      legs: [
        {
          leg_type: "call",
          side: "long",
          qty: 10,
          strike_toman: atmRow.strike_toman,
          entry_price_toman: cMid,
          iv_pct: 37.0,
        },
        {
          leg_type: "call",
          side: "short",
          qty: 10,
          strike_toman: otmCallRow.strike_toman,
          entry_price_toman: otmCMid,
          iv_pct: 39.0,
        },
      ],
    });

    setVolReq({
      spot_toman: data.macro.spot_goldbar_toman,
      days_to_expiry: data.days_to_expiry,
      rate_eff_pct: data.macro.akhza_ytm_pct,
      convenience_yield_pct: 0.0,
      option_chain: data.option_chain,
    });

    setSvjReq({
      spot_toman: data.macro.spot_goldbar_toman,
      days_to_expiry: data.days_to_expiry,
      rate_eff_pct: data.macro.akhza_ytm_pct,
      convenience_yield_pct: 0.0,
      v0_vol_pct: 34.0,
      theta_vol_pct: 38.0,
      kappa: 3.0,
      xi: 0.55,
      rho_sv: 0.55,
      jump_lambda: 5.0,
      jump_mean_pct: 4.5,
      jump_vol_pct: 5.5,
      weekend_gap_mode: true,
      mc_paths: 4000,
      option_chain: data.option_chain,
    });

    setAdvReq({
      spot_toman: data.macro.spot_goldbar_toman,
      days_to_expiry: data.days_to_expiry,
      rate_eff_pct: data.macro.akhza_ytm_pct,
      bubble_pct: 0.0,
      directional_view: "mild_bullish",
      vol_view: "fx_jump_risk",
      cash_capital_toman: 50_000_000.0,
      held_goldbar_cds: 0,
      max_loss_pct: 12.0,
      kelly_fraction: 0.5,
      rebalance_days: 2.0,
      tx_cost_one_way_pct: 0.35,
      option_chain: data.option_chain,
    });
  };

  const fetchLive = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(apiUrl("/api/market/live"), {
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`Backend HTTP ${res.status}`);
      const data: MarketFeedResponse = await res.json();
      setErrorMsg(null);
      hydrateFromFeed(data);
    } catch {
      setErrorMsg(
        "FastAPI backend not reachable. Start uvicorn app.main:app inside backend/."
      );
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(apiUrl("/api/market/live"), {
      signal: AbortSignal.timeout(15000),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Backend HTTP ${res.status}`);
        return res.json() as Promise<MarketFeedResponse>;
      })
      .then((data) => {
        if (active) {
          setErrorMsg(null);
          hydrateFromFeed(data);
        }
      })
      .catch(() => {
        if (active) {
          setErrorMsg(
            "FastAPI backend not reachable. Start uvicorn app.main:app inside backend/."
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!feed) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage1/parity"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(feed.macro),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: ParityResult) => {
        if (!cancelled) setParity(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [feed]);

  useEffect(() => {
    if (!pcpReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage1/put-call-parity"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pcpReq),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: PutCallParityResult) => {
        if (!cancelled) setPcpRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pcpReq]);

  useEffect(() => {
    if (!akhzaReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage1/akhza-ytm"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(akhzaReq),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: AkhzaYtmResult) => {
        if (!cancelled) setAkhzaRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [akhzaReq]);

  useEffect(() => {
    if (!marginReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage1/margin"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(marginReq),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: MarginResult) => {
        if (!cancelled) setMarginRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [marginReq]);

  useEffect(() => {
    if (!bsmReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage2/bsm-chain"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bsmReq),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: OptionChainBsmResponse) => {
        if (!cancelled) setBsmRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bsmReq]);

  useEffect(() => {
    if (!stratReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage3/analyze"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(stratReq),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: StrategyAnalyzeResponse) => {
        if (!cancelled) setStratRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [stratReq]);

  useEffect(() => {
    if (!volReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage4/vol-surface"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(volReq),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: VolSurfaceResponse) => {
        if (!cancelled) setVolRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [volReq]);

  useEffect(() => {
    if (!svjReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage5/svj-analyze"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(svjReq),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: SvjModelResponse) => {
        if (!cancelled) setSvjRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [svjReq]);

  useEffect(() => {
    if (!advReq) return;
    let cancelled = false;
    fetch(apiUrl("/api/stage6/recommend"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...advReq,
        bubble_pct: parity?.bubble_pct ?? advReq.bubble_pct,
      }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: AdvisorResponse) => {
        if (!cancelled) setAdvRes(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [advReq, parity?.bubble_pct]);

  const handleMacroChange = (nextMacro: MacroInputs) => {
    if (!feed) return;
    setFeed({ ...feed, macro: nextMacro });
    if (pcpReq) {
      setPcpReq({
        ...pcpReq,
        spot_toman: nextMacro.spot_goldbar_toman,
        benchmark_rate_pct: nextMacro.akhza_ytm_pct,
      });
    }
    if (marginReq) {
      setMarginReq({
        ...marginReq,
        spot_toman: nextMacro.spot_goldbar_toman,
      });
    }
    if (bsmReq) {
      setBsmReq({
        ...bsmReq,
        spot_toman: nextMacro.spot_goldbar_toman,
        rate_eff_pct: nextMacro.akhza_ytm_pct,
      });
    }
    if (stratReq) {
      setStratReq({
        ...stratReq,
        spot_toman: nextMacro.spot_goldbar_toman,
        rate_eff_pct: nextMacro.akhza_ytm_pct,
      });
    }
    if (volReq) {
      setVolReq({
        ...volReq,
        spot_toman: nextMacro.spot_goldbar_toman,
        rate_eff_pct: nextMacro.akhza_ytm_pct,
      });
    }
    if (svjReq) {
      setSvjReq({
        ...svjReq,
        spot_toman: nextMacro.spot_goldbar_toman,
        rate_eff_pct: nextMacro.akhza_ytm_pct,
      });
    }
    if (advReq) {
      setAdvReq({
        ...advReq,
        spot_toman: nextMacro.spot_goldbar_toman,
        rate_eff_pct: nextMacro.akhza_ytm_pct,
      });
    }
  };

  const handleLoadIntoBuilder = (legs: StrategyLeg[]) => {
    if (stratReq) {
      setStratReq({ ...stratReq, legs });
    }
    setTab("strategy");
  };

  if (!feed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3">
          <div className="text-sm text-amber-300 font-semibold">
            {errorMsg ? "Connecting to Quant Engine" : "Loading Live Market Feeds..."}
          </div>
          {errorMsg && <p className="text-xs text-slate-400">{errorMsg}</p>}
          <button
            type="button"
            onClick={fetchLive}
            className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            Retry Live Connection
          </button>
        </div>
      </div>
    );
  }

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: "advisor", label: "Decision Advisor (Stage 6)", icon: <Award className="w-4 h-4" /> },
    { id: "svj", label: "Bates SVJ & Jump Risk (Stage 5)", icon: <Cpu className="w-4 h-4" /> },
    { id: "vol", label: "SVI Vol Surface & RND (Stage 4)", icon: <Waves className="w-4 h-4" /> },
    { id: "strategy", label: "Strategy Builder (Stage 3)", icon: <Compass className="w-4 h-4" /> },
    { id: "chain", label: "Option Chain & Greeks (Stage 2)", icon: <Activity className="w-4 h-4" /> },
    { id: "parity", label: "Parity & Bubble Lab", icon: <Layers className="w-4 h-4" /> },
    { id: "pcp", label: "Put–Call Parity & Akhza YTM", icon: <Scale className="w-4 h-4" /> },
    { id: "margin", label: "IME Margin & Covered Call", icon: <ShieldAlert className="w-4 h-4" /> },
    { id: "theory", label: "Theory & Literature", icon: <BookOpen className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <MacroRibbon
        feed={feed}
        parity={parity}
        onRefreshLive={fetchLive}
        refreshing={refreshing}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 py-5 space-y-5">
        <nav className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                tab === t.id
                  ? "bg-amber-500/15 text-amber-200 border-amber-500/40 shadow-sm"
                  : "bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>

        {tab === "advisor" && advReq && (
          <DecisionAdvisorLab
            req={advReq}
            data={advRes}
            sourceUrls={feed.source_urls}
            onChangeReq={setAdvReq}
            onLoadIntoBuilder={handleLoadIntoBuilder}
          />
        )}

        {tab === "svj" && svjReq && (
          <SvjJumpLab
            req={svjReq}
            data={svjRes}
            sourceUrls={feed.source_urls}
            onChangeReq={setSvjReq}
          />
        )}

        {tab === "vol" && volReq && (
          <VolSurfaceLab
            req={volReq}
            data={volRes}
            expiryLabel={feed.expiry_label}
            sourceUrls={feed.source_urls}
            onChangeReq={setVolReq}
          />
        )}

        {tab === "strategy" && stratReq && (
          <StrategyBuilderLab
            optionChain={feed.option_chain}
            req={stratReq}
            data={stratRes}
            sourceUrls={feed.source_urls}
            onChangeReq={setStratReq}
          />
        )}

        {tab === "chain" && bsmReq && (
          <OptionChainBsmLab
            req={bsmReq}
            data={bsmRes}
            expiryLabel={feed.expiry_label}
            sourceUrls={feed.source_urls}
            onChangeReq={setBsmReq}
          />
        )}

        {tab === "parity" && (
          <ParityBubbleLab
            macro={feed.macro}
            parity={parity}
            sourceUrls={feed.source_urls}
            onChangeMacro={handleMacroChange}
            onSyncLive={fetchLive}
          />
        )}

        {tab === "pcp" && pcpReq && akhzaReq && (
          <PutCallParityLab
            optionChain={feed.option_chain}
            expiryLabel={feed.expiry_label}
            req={pcpReq}
            result={pcpRes}
            akhzaReq={akhzaReq}
            akhzaRes={akhzaRes}
            sourceUrls={feed.source_urls}
            onChangeReq={setPcpReq}
            onChangeAkhza={setAkhzaReq}
          />
        )}

        {tab === "margin" && marginReq && (
          <MarginSimulatorLab
            req={marginReq}
            result={marginRes}
            sourceUrls={feed.source_urls}
            onChangeReq={setMarginReq}
          />
        )}

        {tab === "theory" && <Stage1TheoryLab />}
      </main>
    </div>
  );
}
