"use client";

import React, { useMemo, useState } from "react";
import { Activity, Sliders, TrendingUp, Zap } from "lucide-react";
import {
  BsmContractMetrics,
  OptionChainBsmRequest,
  OptionChainBsmResponse,
} from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  req: OptionChainBsmRequest;
  data: OptionChainBsmResponse | null;
  expiryLabel: string;
  sourceUrls: Record<string, string>;
  onChangeReq: (next: OptionChainBsmRequest) => void;
}

function normCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1.0 / (1.0 + p * ax);
  const y = 1.0 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-ax * ax);
  return 0.5 * (1.0 + sign * y);
}

function bsmPriceClient(
  s: number,
  k: number,
  t: number,
  rCont: number,
  sigma: number,
  side: "call" | "put"
): number {
  if (t <= 1e-6 || sigma <= 1e-6) {
    return side === "call" ? Math.max(0, s - k) : Math.max(0, k - s);
  }
  const sq = Math.sqrt(t);
  const d1 = (Math.log(s / k) + (rCont + 0.5 * sigma * sigma) * t) / (sigma * sq);
  const d2 = d1 - sigma * sq;
  if (side === "call") {
    return s * normCdf(d1) - k * Math.exp(-rCont * t) * normCdf(d2);
  }
  return k * Math.exp(-rCont * t) * normCdf(-d2) - s * normCdf(-d1);
}

export function OptionChainBsmLab({
  req,
  data,
  expiryLabel,
  sourceUrls,
  onChangeReq,
}: Props) {
  const [selectedStrike, setSelectedStrike] = useState<number | null>(null);
  const [selectedSide, setSelectedSide] = useState<"call" | "put">("call");

  const updateNum = (field: keyof OptionChainBsmRequest, raw: string) => {
    const val = parseFloat(raw);
    if (!Number.isNaN(val)) {
      onChangeReq({ ...req, [field]: val });
    }
  };

  const activeRow = useMemo(() => {
    if (!data || data.rows.length === 0) return null;
    if (selectedStrike !== null) {
      const exact = data.rows.find((r) => Math.abs(r.strike_toman - selectedStrike) < 1);
      if (exact) return exact;
    }
    return (
      data.rows.find((r) => r.strike_toman >= data.spot_toman) ??
      data.rows[Math.floor(data.rows.length / 2)]
    );
  }, [data, selectedStrike]);

  const activeContract: BsmContractMetrics | null = activeRow
    ? selectedSide === "call"
      ? activeRow.call
      : activeRow.put
    : null;

  // Build SVG points for T+0 BSM curve vs Expiry Intrinsic
  const chartPoints = useMemo(() => {
    if (!data || !activeRow || !activeContract) return null;
    const s0 = data.spot_toman;
    const k = activeRow.strike_toman;
    const t = data.days_to_expiry / 365.0;
    const rCont = data.r_cont_pct / 100.0;
    const sig = (activeContract.implied_vol_pct ?? req.base_vol_pct) / 100.0;

    const pts: { s: number; bsm: number; intrinsic: number }[] = [];
    for (let i = 0; i <= 24; i++) {
      const sVal = s0 * (0.82 + (i / 24) * 0.36);
      pts.push({
        s: sVal,
        bsm: bsmPriceClient(sVal, k, t, rCont, sig, selectedSide),
        intrinsic: selectedSide === "call" ? Math.max(0, sVal - k) : Math.max(0, k - sVal),
      });
    }
    const maxY = Math.max(...pts.map((p) => Math.max(p.bsm, p.intrinsic)), 100_000);
    return { pts, maxY, s0, k };
  }, [data, activeRow, activeContract, req.base_vol_pct, selectedSide]);

  const signalBadge = (sig: BsmContractMetrics["signal"]) => {
    if (sig === "UNDERPRICED_BUY") {
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
    }
    if (sig === "OVERPRICED_SELL") {
      return "bg-rose-500/15 text-rose-300 border-rose-500/40";
    }
    return "bg-slate-800/80 text-slate-400 border-slate-700";
  };

  const signalLabel = (sig: BsmContractMetrics["signal"]) => {
    if (sig === "UNDERPRICED_BUY") return "BUY";
    if (sig === "OVERPRICED_SELL") return "SELL";
    return "FAIR";
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Model & Leland Parameter Bar */}
      <section className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Black–Scholes–Merton (1973) &amp; Leland (1985) Calibration Bar
              </h2>
              <p className="text-xs text-slate-400">
                Adjust model volatility, carry rate, and IME hedging friction to scan mispriced strikes
              </p>
            </div>
          </div>

          {data && (
            <div className="flex flex-wrap items-center gap-2 text-xs num-tabular">
              <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-cyan-300">
                r_cont: {data.r_cont_pct.toFixed(2)}%
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-amber-300">
                Leland Le: {data.leland_number.toFixed(3)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">
                Vol Band: {data.leland_vol_bid_pct.toFixed(1)}% – {data.leland_vol_ask_pct.toFixed(1)}%
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <label className="block">
            <span className="text-[11px] text-slate-400">Spot S (Toman)</span>
            <input
              type="number"
              step="5000"
              value={req.spot_toman}
              onChange={(e) => updateNum("spot_toman", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Days to Expiry (DTE)</span>
            <input
              type="number"
              step="1"
              min="1"
              value={req.days_to_expiry}
              onChange={(e) => updateNum("days_to_expiry", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Carry Rate r_eff %</span>
            <input
              type="number"
              step="0.25"
              value={req.rate_eff_pct}
              onChange={(e) => updateNum("rate_eff_pct", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-sm font-semibold text-emerald-300 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Model Base Vol σ %</span>
            <input
              type="number"
              step="1"
              min="5"
              max="200"
              value={req.base_vol_pct}
              onChange={(e) => updateNum("base_vol_pct", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-sm font-semibold text-amber-300 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Leland 1-Way Cost %</span>
            <input
              type="number"
              step="0.05"
              min="0"
              value={req.tx_cost_one_way_pct}
              onChange={(e) => updateNum("tx_cost_one_way_pct", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Hedge Interval Δt (days)</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={req.rebalance_days}
              onChange={(e) => updateNum("rebalance_days", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>
        </div>
      </section>

      {/* Deribit-Style Split Option Chain Matrix */}
      <section className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pr-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              IME GoldBar Option Chain &amp; Greeks Matrix — {expiryLabel}
            </h2>
            <p className="text-xs text-slate-400">
              Click any Call (left) or Put (right) side to inspect full Greeks and Leland replication bounds
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              Calls (Left)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
              Puts (Right)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11px] num-tabular border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 px-1.5 text-left">Signal</th>
                <th className="py-2 px-1.5 text-right">Δ</th>
                <th className="py-2 px-1.5 text-right">Θ/d</th>
                <th className="py-2 px-1.5 text-right">Vega</th>
                <th className="py-2 px-1.5 text-right">IV</th>
                <th className="py-2 px-1.5 text-right">BSM</th>
                <th className="py-2 px-1.5 text-right">Mid</th>
                <th className="py-2 px-3 text-center bg-slate-950/90 text-amber-300">
                  Strike K
                </th>
                <th className="py-2 px-1.5 text-left">Mid</th>
                <th className="py-2 px-1.5 text-left">BSM</th>
                <th className="py-2 px-1.5 text-left">IV</th>
                <th className="py-2 px-1.5 text-left">Vega</th>
                <th className="py-2 px-1.5 text-left">Θ/d</th>
                <th className="py-2 px-1.5 text-left">Δ</th>
                <th className="py-2 px-1.5 text-right">Signal</th>
              </tr>
            </thead>
            <tbody>
              {data?.rows.map((row) => {
                const isAtm = Math.abs(row.moneyness_pct) < 1.2;
                const callSelected =
                  activeRow?.strike_toman === row.strike_toman && selectedSide === "call";
                const putSelected =
                  activeRow?.strike_toman === row.strike_toman && selectedSide === "put";

                return (
                  <tr key={row.strike_toman} className="border-b border-slate-800/60">
                    {/* Call Side */}
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("call");
                      }}
                      className={`py-2 px-1.5 cursor-pointer ${
                        callSelected ? "bg-emerald-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${signalBadge(
                          row.call.signal
                        )}`}
                      >
                        {signalLabel(row.call.signal)}
                      </span>
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("call");
                      }}
                      className={`py-2 px-1.5 text-right cursor-pointer text-emerald-300 ${
                        callSelected ? "bg-emerald-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {row.call.delta.toFixed(2)}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("call");
                      }}
                      className={`py-2 px-1.5 text-right cursor-pointer text-slate-400 ${
                        callSelected ? "bg-emerald-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {row.call.theta_daily_toman.toLocaleString("en-US")}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("call");
                      }}
                      className={`py-2 px-1.5 text-right cursor-pointer text-slate-300 ${
                        callSelected ? "bg-emerald-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {formatToman(row.call.vega_1pct_toman, true).replace(" T", "")}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("call");
                      }}
                      className={`py-2 px-1.5 text-right cursor-pointer text-cyan-300 font-medium ${
                        callSelected ? "bg-emerald-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {row.call.implied_vol_pct !== null
                        ? `${row.call.implied_vol_pct.toFixed(1)}%`
                        : "—"}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("call");
                      }}
                      className={`py-2 px-1.5 text-right cursor-pointer text-slate-400 ${
                        callSelected ? "bg-emerald-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {formatToman(row.call.bsm_fair_toman, true)}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("call");
                      }}
                      className={`py-2 px-1.5 text-right cursor-pointer font-semibold text-slate-100 ${
                        callSelected ? "bg-emerald-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {formatToman(row.call.mid_toman, true)}
                    </td>

                    {/* Strike Center */}
                    <td
                      className={`py-2 px-3 text-center bg-slate-950/85 font-bold whitespace-nowrap ${
                        isAtm ? "text-amber-300" : "text-slate-100"
                      }`}
                    >
                      <div>{formatToman(row.strike_toman, true)}</div>
                      <div className="text-[9px] font-normal text-slate-500">
                        {formatSignedPct(row.moneyness_pct, 1)}
                      </div>
                    </td>

                    {/* Put Side */}
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("put");
                      }}
                      className={`py-2 px-1.5 text-left cursor-pointer font-semibold text-slate-100 ${
                        putSelected ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {formatToman(row.put.mid_toman, true)}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("put");
                      }}
                      className={`py-2 px-1.5 text-left cursor-pointer text-slate-400 ${
                        putSelected ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {formatToman(row.put.bsm_fair_toman, true)}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("put");
                      }}
                      className={`py-2 px-1.5 text-left cursor-pointer text-cyan-300 font-medium ${
                        putSelected ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {row.put.implied_vol_pct !== null
                        ? `${row.put.implied_vol_pct.toFixed(1)}%`
                        : "—"}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("put");
                      }}
                      className={`py-2 px-1.5 text-left cursor-pointer text-slate-300 ${
                        putSelected ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {formatToman(row.put.vega_1pct_toman, true).replace(" T", "")}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("put");
                      }}
                      className={`py-2 px-1.5 text-left cursor-pointer text-slate-400 ${
                        putSelected ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {row.put.theta_daily_toman.toLocaleString("en-US")}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("put");
                      }}
                      className={`py-2 px-1.5 text-left cursor-pointer text-rose-300 ${
                        putSelected ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      {row.put.delta.toFixed(2)}
                    </td>
                    <td
                      onClick={() => {
                        setSelectedStrike(row.strike_toman);
                        setSelectedSide("put");
                      }}
                      className={`py-2 px-1.5 text-right cursor-pointer ${
                        putSelected ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                      }`}
                    >
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${signalBadge(
                          row.put.signal
                        )}`}
                      >
                        {signalLabel(row.put.signal)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <SourceCircleLink
          href={sourceUrls.option_chain || "https://cdn.ime.co.ir/"}
          label="IME Option Chain Board"
        />
      </section>

      {/* Contract Greeks & Payoff Curve Inspector */}
      {activeRow && activeContract && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Greeks Cards + Leland Band */}
          <section className="lg:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Contract Inspector: {activeContract.symbol} ({selectedSide.toUpperCase()})
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${signalBadge(
                  activeContract.signal
                )}`}
              >
                {activeContract.signal}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Delta (Δ)</div>
                <div className="mt-1 num-tabular text-base font-bold text-cyan-300">
                  {activeContract.delta.toFixed(3)}
                </div>
                <div className="text-[10px] text-slate-500">Hedge ratio</div>
              </div>
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Gamma (+1% S)</div>
                <div className="mt-1 num-tabular text-base font-bold text-emerald-300">
                  +{formatToman(activeContract.gamma_1pct_toman, true)}
                </div>
                <div className="text-[10px] text-slate-500">Convexity boost</div>
              </div>
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Theta (Daily)</div>
                <div className="mt-1 num-tabular text-base font-bold text-rose-300">
                  {formatToman(activeContract.theta_daily_toman, true)}
                </div>
                <div className="text-[10px] text-slate-500">Decay / day</div>
              </div>
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Vega (+1% IV)</div>
                <div className="mt-1 num-tabular text-base font-bold text-amber-300">
                  {formatToman(activeContract.vega_1pct_toman, true)}
                </div>
                <div className="text-[10px] text-slate-500">Vol sensitivity</div>
              </div>
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400">Rho (+1% r)</div>
                <div className="mt-1 num-tabular text-base font-bold text-slate-200">
                  {formatToman(activeContract.rho_1pct_toman, true)}
                </div>
                <div className="text-[10px] text-slate-500">Rate sensitivity</div>
              </div>
            </div>

            {/* Leland Fair Band Bar */}
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-4 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Leland Replication Band vs. Market Quote</span>
                <span className="num-tabular text-amber-300 font-semibold">
                  IV: {activeContract.implied_vol_pct !== null ? `${activeContract.implied_vol_pct}%` : "N/A"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 num-tabular text-xs pt-1">
                <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Leland Bid Floor</div>
                  <div className="font-bold text-emerald-300">
                    {formatToman(activeContract.leland_bid_toman)}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 p-2 border border-amber-500/30">
                  <div className="text-[10px] text-slate-400">BSM Fair / Mkt Mid</div>
                  <div className="font-bold text-slate-100">
                    {formatToman(activeContract.bsm_fair_toman, true)} /{" "}
                    {formatToman(activeContract.mid_toman, true)}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Leland Ask Cap</div>
                  <div className="font-bold text-rose-300">
                    {formatToman(activeContract.leland_ask_toman)}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                Market Bid/Ask is{" "}
                <span className="num-tabular text-slate-200 font-medium">
                  {formatToman(activeContract.bid_toman)} / {formatToman(activeContract.ask_toman)}
                </span>
                . Any quote inside [{formatToman(activeContract.leland_bid_toman, true)},{" "}
                {formatToman(activeContract.leland_ask_toman, true)}] is absorbed by delta-hedging transaction costs.
              </p>
            </div>
          </section>

          {/* SVG BSM Curve vs Expiry Intrinsic */}
          <section className="lg:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Option Value Profile: T+0 BSM vs. Expiry Payoff
                </h3>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1 text-cyan-300">
                  <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> T+0 BSM
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> Expiry Intrinsic
                </span>
              </div>
            </div>

            {chartPoints && (
              <svg viewBox="0 0 520 220" className="w-full h-52 overflow-visible">
                {/* Grid lines */}
                {[0.25, 0.5, 0.75, 1].map((g) => (
                  <line
                    key={g}
                    x1={40}
                    y1={190 - g * 165}
                    x2={505}
                    y2={190 - g * 165}
                    stroke="#1e293b"
                    strokeDasharray="3 3"
                  />
                ))}
                {/* Axes */}
                <line x1={40} y1={190} x2={505} y2={190} stroke="#334155" />
                <line x1={40} y1={20} x2={40} y2={190} stroke="#334155" />

                {/* Intrinsic Polyline */}
                <polyline
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  points={chartPoints.pts
                    .map((pt, idx) => {
                      const x = 40 + (idx / (chartPoints.pts.length - 1)) * 465;
                      const y = 190 - (pt.intrinsic / chartPoints.maxY) * 165;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(" ")}
                />

                {/* T+0 BSM Polyline */}
                <polyline
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  points={chartPoints.pts
                    .map((pt, idx) => {
                      const x = 40 + (idx / (chartPoints.pts.length - 1)) * 465;
                      const y = 190 - (pt.bsm / chartPoints.maxY) * 165;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(" ")}
                />

                {/* Current Spot Vertical Marker */}
                <line
                  x1={40 + 0.5 * 465}
                  y1={20}
                  x2={40 + 0.5 * 465}
                  y2={190}
                  stroke="#94a3b8"
                  strokeDasharray="2 3"
                />
                <text
                  x={40 + 0.5 * 465}
                  y={208}
                  textAnchor="middle"
                  fill="#cbd5e1"
                  fontSize="10"
                >
                  Spot {formatToman(chartPoints.s0, true)}
                </text>
                <text x={45} y={208} fill="#64748b" fontSize="10">
                  -18%
                </text>
                <text x={480} y={208} fill="#64748b" fontSize="10">
                  +18%
                </text>
                <text x={35} y={30} textAnchor="end" fill="#64748b" fontSize="9">
                  {formatToman(chartPoints.maxY, true)}
                </text>
              </svg>
            )}

            <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
              <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>
                The vertical gap between the cyan T+0 curve and dashed amber Intrinsic line is pure{" "}
                <strong className="text-slate-200">Time Value (Extrinsic)</strong>—highest near ATM Strike K ={" "}
                <span className="num-tabular text-amber-300">{formatToman(activeRow.strike_toman)}</span>.
              </span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
