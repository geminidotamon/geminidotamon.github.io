"use client";

import React from "react";
import {
  Award,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sliders,
  ShieldCheck,
} from "lucide-react";
import {
  AdvisorRequest,
  AdvisorResponse,
  DirectionalView,
  RecommendedStrategy,
  StrategyLeg,
  VolView,
} from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  req: AdvisorRequest;
  data: AdvisorResponse | null;
  sourceUrls: Record<string, string>;
  onChangeReq: (next: AdvisorRequest) => void;
  onLoadIntoBuilder: (legs: StrategyLeg[]) => void;
}

export function DecisionAdvisorLab({
  req,
  data,
  sourceUrls,
  onChangeReq,
  onLoadIntoBuilder,
}: Props) {
  const top: RecommendedStrategy | null =
    data && Array.isArray(data.recommendations) && data.recommendations.length > 0
      ? data.recommendations[0]
      : null;

  const scaleLegs = (s: RecommendedStrategy): StrategyLeg[] =>
    s.legs.map((l) => ({ ...l, qty: l.qty * s.recommended_sets }));

  return (
    <div className="flex flex-col gap-5">
      {/* Trader Profile & Market View Controls */}
      <section className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-amber-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Decision Engine: Market View, Capital &amp; Fractional-Kelly Risk Budget
            </h2>
            <p className="text-xs text-slate-400">
              Ranks strategies across 2,000 Bates SVJ paths, IME margin rules, and Bakshi–Cao–Chen (1997) hedging slippage
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <label className="block">
            <span className="text-[11px] text-slate-400">Directional View</span>
            <select
              value={req.directional_view}
              onChange={(e) =>
                onChangeReq({
                  ...req,
                  directional_view: e.target.value as DirectionalView,
                })
              }
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-amber-200"
            >
              <option value="strong_bullish">Strong Bullish</option>
              <option value="mild_bullish">Mild Bullish</option>
              <option value="neutral_range">Neutral / Range</option>
              <option value="mild_bearish">Mild Bearish</option>
              <option value="volatile_breakout">Volatile Breakout</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Vol / FX Regime</span>
            <select
              value={req.vol_view}
              onChange={(e) =>
                onChangeReq({ ...req, vol_view: e.target.value as VolView })
              }
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-cyan-300"
            >
              <option value="fx_jump_risk">FX Jump Risk</option>
              <option value="normal_carry">Normal Carry</option>
              <option value="low_vol_calm">Low Vol Calm</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Cash Capital (Toman)</span>
            <input
              type="number"
              step="5000000"
              min="1000000"
              value={req.cash_capital_toman}
              onChange={(e) =>
                onChangeReq({
                  ...req,
                  cash_capital_toman: Math.max(1_000_000, parseFloat(e.target.value || "50000000")),
                })
              }
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Held GoldBar CDs (×0.1g)</span>
            <input
              type="number"
              step="5"
              min="0"
              value={req.held_goldbar_cds}
              onChange={(e) =>
                onChangeReq({
                  ...req,
                  held_goldbar_cds: Math.max(0, parseInt(e.target.value || "0", 10)),
                })
              }
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-emerald-300"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Max CVaR Budget %</span>
            <input
              type="number"
              step="1"
              min="1"
              max="100"
              value={req.max_loss_pct}
              onChange={(e) =>
                onChangeReq({
                  ...req,
                  max_loss_pct: Math.max(1, parseFloat(e.target.value || "12")),
                })
              }
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-rose-300"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Kelly Multiplier</span>
            <select
              value={req.kelly_fraction}
              onChange={(e) =>
                onChangeReq({
                  ...req,
                  kelly_fraction: parseFloat(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-slate-100"
            >
              <option value={0.25}>0.25× (Conservative)</option>
              <option value={0.5}>0.50× (Half-Kelly)</option>
              <option value={1.0}>1.00× (Full Kelly)</option>
            </select>
          </label>
        </div>
      </section>

      {data && top && (
        <>
          {/* #1 Recommended Strategy Spotlight */}
          <section className="rounded-2xl bg-gradient-to-br from-amber-500/10 via-slate-900/80 to-slate-950 border border-amber-500/40 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      #1 Top Ranked Strategy
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300">
                      {top.category}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-100">{top.name}</h3>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[10px] text-slate-400">Quant Score</div>
                  <div className="num-tabular text-xl font-bold text-amber-300">
                    {top.score.toFixed(1)} / 100
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onLoadIntoBuilder(scaleLegs(top))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
                >
                  Open in Strategy Builder <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{top.rationale}</p>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Recommended Size</div>
                <div className="mt-1 num-tabular text-sm font-bold text-slate-100">
                  {top.recommended_sets}× Set(s)
                </div>
                <div className="text-[10px] num-tabular text-slate-500">
                  Kelly alloc: {top.kelly_allocation_pct.toFixed(1)}%
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Capital Required</div>
                <div className="mt-1 num-tabular text-sm font-bold text-slate-100">
                  {formatToman(top.capital_required_toman, true)}
                </div>
                <div className="text-[10px] num-tabular text-slate-500">
                  Margin: {formatToman(top.margin_required_toman, true)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">SVJ Expected P&amp;L</div>
                <div className="mt-1 num-tabular text-sm font-bold text-emerald-300">
                  {top.expected_pnl_toman >= 0 ? "+" : ""}
                  {formatToman(top.expected_pnl_toman, true)}
                </div>
                <div className="text-[10px] num-tabular text-emerald-400">
                  ROI: {formatSignedPct(top.expected_roi_pct)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Prob. of Profit</div>
                <div className="mt-1 num-tabular text-sm font-bold text-cyan-300">
                  {top.pop_pct.toFixed(1)}%
                </div>
                <div className="text-[10px] text-slate-500">2,000 SVJ paths</div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">95% Tail CVaR Loss</div>
                <div className="mt-1 num-tabular text-sm font-bold text-rose-300">
                  -{formatToman(top.cvar95_loss_toman, true)}
                </div>
                <div className="text-[10px] text-slate-500">Expected shortfall</div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Exact Legs to Execute</div>
                <div className="mt-1 space-y-0.5 text-[10px] num-tabular text-slate-200">
                  {scaleLegs(top).map((l, idx) => (
                    <div key={idx}>
                      {l.side.toUpperCase()} {l.qty} {l.leg_type.toUpperCase()}
                      {l.strike_toman ? ` @ ${formatToman(l.strike_toman, true)}` : ""}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Ranked Strategy Matrix */}
          <section className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
            <div className="flex items-center justify-between mb-3 pr-6">
              <h3 className="text-sm font-semibold text-slate-100">
                All Ranked Candidate Strategies (SVJ Risk-Adjusted)
              </h3>
              <span className="text-[11px] text-slate-400">
                Click Load to inspect payoff &amp; XAU×FX heatmap
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs num-tabular border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 px-2 text-left">Rank / Strategy</th>
                    <th className="py-2 px-2 text-right">Score</th>
                    <th className="py-2 px-2 text-right">Size</th>
                    <th className="py-2 px-2 text-right">Capital Req.</th>
                    <th className="py-2 px-2 text-right">IME Margin</th>
                    <th className="py-2 px-2 text-right">SVJ Exp P&amp;L</th>
                    <th className="py-2 px-2 text-right">PoP %</th>
                    <th className="py-2 px-2 text-right">95% CVaR</th>
                    <th className="py-2 px-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recommendations.map((s, idx) => (
                    <tr key={s.name} className="border-b border-slate-800/60 hover:bg-slate-800/35">
                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-slate-100">
                          #{idx + 1} {s.name}
                        </div>
                        <div className="text-[10px] text-slate-400">{s.category}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-amber-300">
                        {s.score.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-200">
                        {s.recommended_sets}×
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-200">
                        {formatToman(s.capital_required_toman, true)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-cyan-300">
                        {formatToman(s.margin_required_toman, true)}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-semibold ${
                          s.expected_pnl_toman >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {s.expected_pnl_toman >= 0 ? "+" : ""}
                        {formatToman(s.expected_pnl_toman, true)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-200">
                        {s.pop_pct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-2 text-right text-rose-300">
                        -{formatToman(s.cvar95_loss_toman, true)}
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => onLoadIntoBuilder(scaleLegs(s))}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 text-slate-200 hover:text-slate-950 text-[11px] font-semibold transition cursor-pointer"
                        >
                          Load
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SourceCircleLink
              href={sourceUrls.fair_parity || "https://www.ime.co.ir/GoldBullionOptions.html"}
              label="IME Gold Bullion Options"
            />
          </section>

          {/* Bakshi-Cao-Chen Hedging Benchmark + Pre-Trade Checklist */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="xl:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Bakshi, Cao &amp; Chen (1997, JF) Delta-Hedging Benchmark
                  </h3>
                  <p className="text-xs text-slate-400">
                    Discrete rebalancing error (every {req.rebalance_days} days, {req.tx_cost_one_way_pct}% cost) over 400 SVJ paths
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs num-tabular border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-2 text-left">Hedging Model</th>
                      <th className="py-2 px-2 text-right">RMS Error</th>
                      <th className="py-2 px-2 text-right">% of Prem</th>
                      <th className="py-2 px-2 text-right">95% Tail Err</th>
                      <th className="py-2 px-2 text-right">Avg TC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.hedging_benchmark.map((row) => (
                      <tr key={row.model_name} className="border-b border-slate-800/60">
                        <td className="py-2.5 px-2 font-semibold text-slate-100">
                          {row.model_name}
                        </td>
                        <td className="py-2.5 px-2 text-right text-amber-300 font-semibold">
                          {formatToman(row.rms_hedging_error_toman, true)}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-300">
                          {row.rms_error_pct_of_premium.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-2 text-right text-rose-300">
                          {formatToman(row.p95_tracking_error_toman, true)}
                        </td>
                        <td className="py-2.5 px-2 text-right text-cyan-300">
                          {formatToman(row.avg_tx_cost_toman, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Because Iran gold exhibits positive spot–volatility correlation (ρ_sv &gt; 0), the BCC Smile-Adjusted Delta accounts for co-movement between spot jumps and rising implied volatility.
              </p>
            </section>

            <section className="xl:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                IME Iran Execution &amp; Risk Checklist
              </h3>
              <div className="space-y-2.5">
                {data.checklist.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 flex items-start gap-2.5"
                  >
                    {item.status === "PASS" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
