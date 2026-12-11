"use client";

import React, { useMemo } from "react";
import { Compass, Plus, Trash2, TrendingUp, Flame } from "lucide-react";
import {
  OptionQuoteRow,
  StrategyAnalyzeRequest,
  StrategyAnalyzeResponse,
  StrategyLeg,
} from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  optionChain: OptionQuoteRow[];
  req: StrategyAnalyzeRequest;
  data: StrategyAnalyzeResponse | null;
  sourceUrls: Record<string, string>;
  onChangeReq: (next: StrategyAnalyzeRequest) => void;
}

type PresetId =
  | "covered_call"
  | "bull_call_spread"
  | "collar"
  | "ratio_backspread"
  | "straddle"
  | "protective_put";

export function StrategyBuilderLab({
  optionChain,
  req,
  data,
  sourceUrls,
  onChangeReq,
}: Props) {
  const strikes = useMemo(
    () => optionChain.map((r) => r.strike_toman),
    [optionChain]
  );

  const findRowNear = (offsetIdx: number): OptionQuoteRow => {
    const atmIdx = Math.max(
      0,
      optionChain.findIndex((r) => r.strike_toman >= req.spot_toman)
    );
    const target = Math.min(optionChain.length - 1, Math.max(0, atmIdx + offsetIdx));
    return optionChain[target];
  };

  const applyPreset = (preset: PresetId) => {
    const atm = findRowNear(0);
    const otmCall = findRowNear(2);
    const otmPut = findRowNear(-2);
    const s = req.spot_toman;
    const midC = (r: OptionQuoteRow) => Math.round((r.call_bid_toman + r.call_ask_toman) / 2);
    const midP = (r: OptionQuoteRow) => Math.round((r.put_bid_toman + r.put_ask_toman) / 2);

    let legs: StrategyLeg[] = [];
    if (preset === "covered_call") {
      legs = [
        { leg_type: "spot", side: "long", qty: 10, strike_toman: null, entry_price_toman: s, iv_pct: 38 },
        { leg_type: "call", side: "short", qty: 10, strike_toman: otmCall.strike_toman, entry_price_toman: midC(otmCall), iv_pct: 39 },
      ];
    } else if (preset === "bull_call_spread") {
      legs = [
        { leg_type: "call", side: "long", qty: 10, strike_toman: atm.strike_toman, entry_price_toman: midC(atm), iv_pct: 37 },
        { leg_type: "call", side: "short", qty: 10, strike_toman: otmCall.strike_toman, entry_price_toman: midC(otmCall), iv_pct: 39 },
      ];
    } else if (preset === "collar") {
      legs = [
        { leg_type: "spot", side: "long", qty: 10, strike_toman: null, entry_price_toman: s, iv_pct: 38 },
        { leg_type: "put", side: "long", qty: 10, strike_toman: otmPut.strike_toman, entry_price_toman: midP(otmPut), iv_pct: 37 },
        { leg_type: "call", side: "short", qty: 10, strike_toman: otmCall.strike_toman, entry_price_toman: midC(otmCall), iv_pct: 39 },
      ];
    } else if (preset === "ratio_backspread") {
      legs = [
        { leg_type: "call", side: "short", qty: 5, strike_toman: atm.strike_toman, entry_price_toman: midC(atm), iv_pct: 37 },
        { leg_type: "call", side: "long", qty: 10, strike_toman: otmCall.strike_toman, entry_price_toman: midC(otmCall), iv_pct: 39 },
      ];
    } else if (preset === "straddle") {
      legs = [
        { leg_type: "call", side: "long", qty: 10, strike_toman: atm.strike_toman, entry_price_toman: midC(atm), iv_pct: 37 },
        { leg_type: "put", side: "long", qty: 10, strike_toman: atm.strike_toman, entry_price_toman: midP(atm), iv_pct: 37 },
      ];
    } else if (preset === "protective_put") {
      legs = [
        { leg_type: "spot", side: "long", qty: 10, strike_toman: null, entry_price_toman: s, iv_pct: 38 },
        { leg_type: "put", side: "long", qty: 10, strike_toman: otmPut.strike_toman, entry_price_toman: midP(otmPut), iv_pct: 37 },
      ];
    }
    onChangeReq({ ...req, legs });
  };

  const updateLeg = (idx: number, patch: Partial<StrategyLeg>) => {
    const nextLegs = req.legs.map((leg, i) => {
      if (i !== idx) return leg;
      const merged = { ...leg, ...patch };
      // Auto-refresh entry price if user changes strike or type to match live chain
      if ((patch.strike_toman !== undefined || patch.leg_type !== undefined) && merged.leg_type !== "spot") {
        const k = merged.strike_toman ?? strikes[0];
        const row = optionChain.find((r) => Math.abs(r.strike_toman - k) < 1) ?? optionChain[0];
        if (row) {
          merged.strike_toman = row.strike_toman;
          merged.entry_price_toman =
            merged.leg_type === "call"
              ? Math.round((row.call_bid_toman + row.call_ask_toman) / 2)
              : Math.round((row.put_bid_toman + row.put_ask_toman) / 2);
        }
      }
      if (patch.leg_type === "spot") {
        merged.strike_toman = null;
        merged.entry_price_toman = req.spot_toman;
      }
      return merged;
    });
    onChangeReq({ ...req, legs: nextLegs });
  };

  const addLeg = () => {
    const atm = findRowNear(0);
    onChangeReq({
      ...req,
      legs: [
        ...req.legs,
        {
          leg_type: "call",
          side: "long",
          qty: 5,
          strike_toman: atm.strike_toman,
          entry_price_toman: Math.round((atm.call_bid_toman + atm.call_ask_toman) / 2),
          iv_pct: 38,
        },
      ],
    });
  };

  const removeLeg = (idx: number) => {
    if (req.legs.length <= 1) return;
    onChangeReq({ ...req, legs: req.legs.filter((_, i) => i !== idx) });
  };

  // SVG Chart Geometry
  const chartGeom = useMemo(() => {
    if (!data || !Array.isArray(data.curve) || data.curve.length === 0) return null;
    const pts = data.curve;
    const allY = pts.flatMap((p) => [p.pnl_expiry_toman, p.pnl_eval_toman, 0]);
    const minY = Math.min(...allY);
    const maxY = Math.max(...allY);
    const pad = Math.max(50_000, (maxY - minY) * 0.1);
    const yLo = minY - pad;
    const yHi = maxY + pad;
    const spanY = Math.max(1, yHi - yLo);

    const w = 560;
    const h = 230;
    const left = 56;
    const right = 545;
    const top = 16;
    const bottom = 198;

    const toX = (idx: number) => left + (idx / (pts.length - 1)) * (right - left);
    const toY = (val: number) => bottom - ((val - yLo) / spanY) * (bottom - top);
    const zeroY = toY(0);

    const minS = pts[0].spot_toman;
    const maxS = pts[pts.length - 1].spot_toman;
    const spotToX = (sv: number) =>
      left + ((sv - minS) / Math.max(1, maxS - minS)) * (right - left);

    const expiryPoints = pts.map((p, i) => `${toX(i).toFixed(1)},${toY(p.pnl_expiry_toman).toFixed(1)}`).join(" ");
    const evalPoints = pts.map((p, i) => `${toX(i).toFixed(1)},${toY(p.pnl_eval_toman).toFixed(1)}`).join(" ");

    return {
      w,
      h,
      left,
      right,
      top,
      bottom,
      zeroY,
      yLo,
      yHi,
      expiryPoints,
      evalPoints,
      spotX: spotToX(req.spot_toman),
      beMarkers: data.breakevens_toman.map((b) => ({ s: b, x: spotToX(b) })),
    };
  }, [data, req.spot_toman]);

  const presets: { id: PresetId; label: string; tag: string }[] = [
    { id: "covered_call", label: "Covered Call", tag: "Income" },
    { id: "bull_call_spread", label: "Bull Call Spread", tag: "Bullish" },
    { id: "collar", label: "Zero/Low Collar", tag: "Hedged" },
    { id: "ratio_backspread", label: "Ratio Call Backspread", tag: "FX Jump" },
    { id: "straddle", label: "Long Straddle", tag: "Vol Breakout" },
    { id: "protective_put", label: "Protective Put", tag: "Floor" },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Preset Bar & Legs Builder */}
      <section className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Natenberg Multi-Leg Strategy Builder
              </h2>
              <p className="text-xs text-slate-400">
                Select an Iran-calibrated template or compose custom Call, Put, and GoldBar CD legs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addLeg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Leg
          </button>
        </div>

        {/* Templates */}
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 text-xs text-slate-200 transition cursor-pointer"
            >
              <span className="font-medium">{p.label}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                {p.tag}
              </span>
            </button>
          ))}
        </div>

        {/* Editable Legs Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs num-tabular border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 px-2 text-left">Side</th>
                <th className="py-2 px-2 text-left">Instrument</th>
                <th className="py-2 px-2 text-left">Qty (×0.1g)</th>
                <th className="py-2 px-2 text-left">Strike K</th>
                <th className="py-2 px-2 text-left">Entry Price (Toman)</th>
                <th className="py-2 px-2 text-left">IV %</th>
                <th className="py-2 px-2 text-right">Remove</th>
              </tr>
            </thead>
            <tbody>
              {req.legs.map((leg, idx) => (
                <tr key={idx} className="border-b border-slate-800/60">
                  <td className="py-2 px-2">
                    <select
                      value={leg.side}
                      onChange={(e) =>
                        updateLeg(idx, { side: e.target.value as "long" | "short" })
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold border bg-slate-950 focus:outline-none ${
                        leg.side === "long"
                          ? "text-emerald-300 border-emerald-500/40"
                          : "text-rose-300 border-rose-500/40"
                      }`}
                    >
                      <option value="long">LONG</option>
                      <option value="short">SHORT</option>
                    </select>
                  </td>

                  <td className="py-2 px-2">
                    <select
                      value={leg.leg_type}
                      onChange={(e) =>
                        updateLeg(idx, {
                          leg_type: e.target.value as "call" | "put" | "spot",
                        })
                      }
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none"
                    >
                      <option value="call">CALL OPTION</option>
                      <option value="put">PUT OPTION</option>
                      <option value="spot">GOLDBAR CD</option>
                    </select>
                  </td>

                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={leg.qty}
                      onChange={(e) =>
                        updateLeg(idx, { qty: Math.max(1, parseInt(e.target.value || "1", 10)) })
                      }
                      className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:outline-none"
                    />
                  </td>

                  <td className="py-2 px-2">
                    {leg.leg_type === "spot" ? (
                      <span className="text-slate-500 text-xs">Spot Underlying</span>
                    ) : (
                      <select
                        value={leg.strike_toman ?? strikes[0]}
                        onChange={(e) =>
                          updateLeg(idx, { strike_toman: parseFloat(e.target.value) })
                        }
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-amber-200 focus:outline-none"
                      >
                        {strikes.map((k) => (
                          <option key={k} value={k}>
                            {formatToman(k)}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>

                  <td className="py-2 px-2">
                    <input
                      type="number"
                      step="1000"
                      value={leg.entry_price_toman}
                      onChange={(e) =>
                        updateLeg(idx, {
                          entry_price_toman: Math.max(0, parseFloat(e.target.value || "0")),
                        })
                      }
                      className="w-28 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:outline-none"
                    />
                  </td>

                  <td className="py-2 px-2">
                    <input
                      type="number"
                      step="1"
                      min="5"
                      max="200"
                      disabled={leg.leg_type === "spot"}
                      value={leg.iv_pct}
                      onChange={(e) =>
                        updateLeg(idx, {
                          iv_pct: Math.max(5, parseFloat(e.target.value || "38")),
                        })
                      }
                      className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 disabled:opacity-40 focus:outline-none"
                    />
                  </td>

                  <td className="py-2 px-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeLeg(idx)}
                      disabled={req.legs.length <= 1}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* OptionStrat Simulation Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-800/80">
          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>Time Elapsed (Eval Curve)</span>
              <span className="num-tabular text-cyan-300 font-semibold">
                {req.eval_days_elapsed} / {req.days_to_expiry} days
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={req.days_to_expiry}
              step={1}
              value={req.eval_days_elapsed}
              onChange={(e) =>
                onChangeReq({ ...req, eval_days_elapsed: parseFloat(e.target.value) })
              }
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>IV Shift (Vega Stress)</span>
              <span className="num-tabular text-amber-300 font-semibold">
                {formatSignedPct(req.iv_shift_pct, 0)}
              </span>
            </div>
            <input
              type="range"
              min={-15}
              max={25}
              step={1}
              value={req.iv_shift_pct}
              onChange={(e) =>
                onChangeReq({ ...req, iv_shift_pct: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-400"
            />
          </div>

          <label className="block">
            <span className="text-[11px] text-slate-400">Commission % / Leg</span>
            <input
              type="number"
              step="0.05"
              min="0"
              value={req.commission_pct}
              onChange={(e) =>
                onChangeReq({
                  ...req,
                  commission_pct: Math.max(0, parseFloat(e.target.value || "0")),
                })
              }
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-slate-100 focus:outline-none"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-slate-200">Heatmap at Expiry</div>
              <div className="text-[10px] text-slate-400">Uncheck for T+t valuation</div>
            </div>
            <input
              type="checkbox"
              checked={req.heatmap_at_expiry}
              onChange={(e) =>
                onChangeReq({ ...req, heatmap_at_expiry: e.target.checked })
              }
              className="h-4 w-4 accent-amber-400"
            />
          </label>
        </div>
      </section>

      {/* Summary KPIs + Portfolio Greeks */}
      {data && Array.isArray(data.curve) && Array.isArray(data.heatmap) && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">
                {data.net_debit_toman >= 0 ? "Net Debit Paid" : "Net Credit Received"}
              </div>
              <div className="mt-1 num-tabular text-base font-bold text-slate-100">
                {formatToman(Math.abs(data.net_debit_toman), true)}
              </div>
              <div className="text-[10px] num-tabular text-slate-500">
                Fees: {formatToman(data.total_fees_toman, true)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Max Profit (Expiry)</div>
              <div className="mt-1 num-tabular text-base font-bold text-emerald-300">
                {data.max_profit_toman === null
                  ? "UNLIMITED"
                  : formatToman(data.max_profit_toman, true)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Max Loss (Expiry)</div>
              <div className="mt-1 num-tabular text-base font-bold text-rose-300">
                {data.max_loss_toman === null
                  ? "UNLIMITED"
                  : formatToman(data.max_loss_toman, true)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Breakeven Spot(s)</div>
              <div className="mt-1 num-tabular text-sm font-bold text-amber-300">
                {data.breakevens_toman.length > 0
                  ? data.breakevens_toman.map((b) => formatToman(b, true)).join(" / ")
                  : "None"}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Prob. of Profit (PoP)</div>
              <div className="mt-1 num-tabular text-base font-bold text-cyan-300">
                {data.pop_pct.toFixed(1)}%
              </div>
              <div className="text-[10px] text-slate-500">Lognormal expiry</div>
            </div>

            <div className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5 pr-7">
              <div className="text-[11px] text-slate-400">Est. IME Margin</div>
              <div className="mt-1 num-tabular text-base font-bold text-slate-100">
                {formatToman(data.estimated_margin_toman, true)}
              </div>
              <div className="text-[10px] text-slate-500">Net of Covered CDs</div>
              <SourceCircleLink
                href={sourceUrls.fair_parity || "https://www.ime.co.ir/GoldBullionOptions.html"}
                label="IME Margin Rules"
              />
            </div>
          </div>

          {/* Net Portfolio Greeks Strip */}
          <div className="rounded-2xl bg-slate-900/65 border border-slate-800 px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs num-tabular">
            <span className="text-slate-400 font-medium">Portfolio Net Greeks:</span>
            <div>
              <span className="text-slate-400">Delta: </span>
              <span className="font-bold text-cyan-300">{data.net_delta.toFixed(2)}</span>
            </div>
            <div>
              <span className="text-slate-400">Gamma (+1% S): </span>
              <span className="font-bold text-emerald-300">
                {formatToman(data.net_gamma_1pct_toman, true)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Theta / Day: </span>
              <span
                className={`font-bold ${
                  data.net_theta_daily_toman >= 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {formatToman(data.net_theta_daily_toman, true)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Vega (+1% IV): </span>
              <span className="font-bold text-amber-300">
                {formatToman(data.net_vega_1pct_toman, true)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Rho (+1% r): </span>
              <span className="font-bold text-slate-200">
                {formatToman(data.net_rho_1pct_toman, true)}
              </span>
            </div>
          </div>

          {/* Payoff Chart + Dual-Factor XAU x FX Heatmap */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Payoff Diagram */}
            <section className="xl:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    Payoff Diagram: T+{req.eval_days_elapsed} vs. Expiry
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-cyan-300">
                    <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> T+{req.eval_days_elapsed}
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> Expiry
                  </span>
                </div>
              </div>

              {chartGeom && (
                <svg viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`} className="w-full h-60 overflow-visible">
                  {/* Zero P&L horizontal line */}
                  <line
                    x1={chartGeom.left}
                    y1={chartGeom.zeroY}
                    x2={chartGeom.right}
                    y2={chartGeom.zeroY}
                    stroke="#475569"
                    strokeWidth={1.2}
                  />
                  <line
                    x1={chartGeom.left}
                    y1={chartGeom.top}
                    x2={chartGeom.left}
                    y2={chartGeom.bottom}
                    stroke="#334155"
                  />

                  {/* Current Spot Vertical Marker */}
                  <line
                    x1={chartGeom.spotX}
                    y1={chartGeom.top}
                    x2={chartGeom.spotX}
                    y2={chartGeom.bottom}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                  />

                  {/* Expiry Payoff */}
                  <polyline
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    points={chartGeom.expiryPoints}
                  />

                  {/* Eval Time Curve */}
                  <polyline
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth={2.5}
                    points={chartGeom.evalPoints}
                  />

                  {/* Breakeven Dots */}
                  {chartGeom.beMarkers.map((b, i) => (
                    <circle
                      key={i}
                      cx={b.x}
                      cy={chartGeom.zeroY}
                      r={4}
                      fill="#fbbf24"
                      stroke="#0f172a"
                      strokeWidth={1.5}
                    />
                  ))}

                  <text x={chartGeom.left - 6} y={chartGeom.zeroY + 3} textAnchor="end" fill="#94a3b8" fontSize="9">
                    0 T
                  </text>
                  <text x={chartGeom.left - 6} y={chartGeom.top + 8} textAnchor="end" fill="#4ade80" fontSize="9">
                    {formatToman(chartGeom.yHi, true)}
                  </text>
                  <text x={chartGeom.left - 6} y={chartGeom.bottom} textAnchor="end" fill="#fb7185" fontSize="9">
                    {formatToman(chartGeom.yLo, true)}
                  </text>
                  <text x={chartGeom.spotX} y={chartGeom.h - 8} textAnchor="middle" fill="#cbd5e1" fontSize="10">
                    Spot {formatToman(req.spot_toman, true)}
                  </text>
                  <text x={chartGeom.left + 6} y={chartGeom.h - 8} fill="#64748b" fontSize="10">
                    -25%
                  </text>
                  <text x={chartGeom.right - 22} y={chartGeom.h - 8} fill="#64748b" fontSize="10">
                    +30%
                  </text>
                </svg>
              )}
            </section>

            {/* Dual-Factor XAU x USD Heatmap */}
            <section className="xl:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Dual-Factor P&amp;L Heatmap (XAU/USD × Free USD)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Projected strategy P&amp;L ({req.heatmap_at_expiry ? "At Expiry" : `At T+${req.eval_days_elapsed}`}) across macro shocks
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs num-tabular border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-2 text-left">USD \ XAU</th>
                      {data.heatmap[0]?.cells.map((c) => (
                        <th key={c.xau_shock_pct} className="py-2 px-2 text-right">
                          {formatSignedPct(c.xau_shock_pct, 0)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.heatmap.map((row) => (
                      <tr key={row.fx_shock_pct} className="border-b border-slate-800/60">
                        <td className="py-2.5 px-2 font-semibold text-slate-200">
                          {formatSignedPct(row.fx_shock_pct, 0)}
                        </td>
                        {row.cells.map((cell) => {
                          const isZero = row.fx_shock_pct === 0 && cell.xau_shock_pct === 0;
                          const bg =
                            cell.pnl_toman >= 1_000_000
                              ? "bg-emerald-500/25 text-emerald-200"
                              : cell.pnl_toman > 0
                              ? "bg-emerald-500/12 text-emerald-300"
                              : cell.pnl_toman <= -1_000_000
                              ? "bg-rose-500/25 text-rose-200"
                              : cell.pnl_toman < 0
                              ? "bg-rose-500/12 text-rose-300"
                              : "bg-slate-800/50 text-slate-200";
                          return (
                            <td
                              key={cell.xau_shock_pct}
                              className={`py-2 px-2 text-right rounded ${bg} ${
                                isZero ? "ring-1 ring-amber-400" : ""
                              }`}
                            >
                              <div className="font-semibold">
                                {cell.pnl_toman >= 0 ? "+" : ""}
                                {formatToman(cell.pnl_toman, true)}
                              </div>
                              <div className="text-[9px] opacity-75">
                                {formatToman(cell.spot_toman, true)}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
