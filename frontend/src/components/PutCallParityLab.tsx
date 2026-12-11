"use client";

import React from "react";
import { Scale, MousePointerClick, AlertTriangle, CheckCircle2, Calculator } from "lucide-react";
import {
  AkhzaYtmRequest,
  AkhzaYtmResult,
  OptionQuoteRow,
  PutCallParityRequest,
  PutCallParityResult,
} from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  optionChain: OptionQuoteRow[];
  expiryLabel: string;
  req: PutCallParityRequest;
  result: PutCallParityResult | null;
  akhzaReq: AkhzaYtmRequest;
  akhzaRes: AkhzaYtmResult | null;
  sourceUrls: Record<string, string>;
  onChangeReq: (next: PutCallParityRequest) => void;
  onChangeAkhza: (next: AkhzaYtmRequest) => void;
}

export function PutCallParityLab({
  optionChain,
  expiryLabel,
  req,
  result,
  akhzaReq,
  akhzaRes,
  sourceUrls,
  onChangeReq,
  onChangeAkhza,
}: Props) {
  const selectRow = (row: OptionQuoteRow) => {
    const cMid = Math.round((row.call_bid_toman + row.call_ask_toman) / 2);
    const pMid = Math.round((row.put_bid_toman + row.put_ask_toman) / 2);
    onChangeReq({
      ...req,
      strike_toman: row.strike_toman,
      call_price_toman: cMid,
      put_price_toman: pMid,
    });
  };

  const updateNum = (field: keyof PutCallParityRequest, val: string) => {
    const n = parseFloat(val);
    if (!Number.isNaN(n)) {
      onChangeReq({ ...req, [field]: n });
    }
  };

  const updateAkhza = (field: keyof AkhzaYtmRequest, val: string) => {
    const n = parseFloat(val);
    if (!Number.isNaN(n)) {
      onChangeAkhza({ ...akhzaReq, [field]: n });
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left: IME Option Chain Selector + Akhza Live YTM Calculator */}
      <div className="xl:col-span-7 flex flex-col gap-5">
        <section className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pr-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                IME GoldBar Option Chain — {expiryLabel}
              </h2>
              <p className="text-xs text-slate-400">
                Click any Strike row to load Call &amp; Put mids into Put–Call Parity (all prices in Toman)
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full">
              <MousePointerClick className="w-3 h-3" /> Click row to analyze
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs num-tabular border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 px-2 text-left">Call Bid / Ask</th>
                  <th className="py-2 px-2 text-right">Call Last</th>
                  <th className="py-2 px-3 text-center bg-slate-950/80 text-amber-300">
                    Strike K
                  </th>
                  <th className="py-2 px-2 text-left">Put Last</th>
                  <th className="py-2 px-2 text-right">Put Bid / Ask</th>
                </tr>
              </thead>
              <tbody>
                {optionChain.map((row) => {
                  const selected = Math.abs(row.strike_toman - req.strike_toman) < 1;
                  const isAtm = Math.abs(row.strike_toman - req.spot_toman) < 40_000;
                  return (
                    <tr
                      key={row.strike_toman}
                      onClick={() => selectRow(row)}
                      className={`border-b border-slate-800/60 cursor-pointer transition ${
                        selected ? "bg-amber-500/15" : "hover:bg-slate-800/50"
                      }`}
                    >
                      <td className="py-2 px-2 text-emerald-300 whitespace-nowrap">
                        {formatToman(row.call_bid_toman, true)} /{" "}
                        {formatToman(row.call_ask_toman, true)}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-200 font-medium">
                        {formatToman(row.call_last_toman, true)}
                      </td>
                      <td className="py-2 px-3 text-center font-bold bg-slate-950/60 text-slate-100 whitespace-nowrap">
                        {formatToman(row.strike_toman, true)}
                        {isAtm && (
                          <span className="ml-1.5 text-[10px] text-amber-400 font-semibold">
                            ATM
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-left text-slate-200 font-medium">
                        {formatToman(row.put_last_toman, true)}
                      </td>
                      <td className="py-2 px-2 text-right text-rose-300 whitespace-nowrap">
                        {formatToman(row.put_bid_toman, true)} /{" "}
                        {formatToman(row.put_ask_toman, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <SourceCircleLink
            href={sourceUrls.option_chain || "https://cdn.ime.co.ir/"}
            label="IME Options Board"
          />
        </section>

        {/* Live Akhza YTM Calculator */}
        <section className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-5 pr-8">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Akhza (Islamic Treasury Bill) Live YTM Calculator
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">
              Zero-Coupon Par = 100,000 Toman
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs text-slate-400">Face Value F (Toman)</span>
              <input
                type="number"
                step="1000"
                value={akhzaReq.face_value_toman}
                onChange={(e) => updateAkhza("face_value_toman", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-400">Market Price P (Toman)</span>
              <input
                type="number"
                step="500"
                value={akhzaReq.market_price_toman}
                onChange={(e) => updateAkhza("market_price_toman", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-emerald-300 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-400">Days to Maturity (d)</span>
              <input
                type="number"
                step="1"
                value={akhzaReq.days_to_maturity}
                onChange={(e) => updateAkhza("days_to_maturity", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-emerald-400"
              />
            </label>
          </div>

          {akhzaRes && (
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                <div className="text-[10px] text-slate-400">Effective YTM</div>
                <div className="num-tabular text-base font-bold text-emerald-300">
                  {akhzaRes.ytm_effective_pct.toFixed(2)}%
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                <div className="text-[10px] text-slate-400">Simple Annualized</div>
                <div className="num-tabular text-base font-bold text-slate-200">
                  {akhzaRes.ytm_simple_pct.toFixed(2)}%
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                <div className="text-[10px] text-slate-400">Continuous r (BSM)</div>
                <div className="num-tabular text-base font-bold text-cyan-300">
                  {akhzaRes.continuous_rate_pct.toFixed(2)}%
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                <div className="text-[10px] text-slate-400">Discount from Par</div>
                <div className="num-tabular text-base font-bold text-amber-300">
                  {akhzaRes.discount_pct.toFixed(2)}%
                </div>
              </div>
            </div>
          )}

          <SourceCircleLink
            href={sourceUrls.akhza_ytm || "https://www.tsetmc.com/"}
            label="TSETMC Akhza Debt Board"
          />
        </section>
      </div>

      {/* Right: Put-Call Parity Extractor & Arbitrage Diagnostics */}
      <section className="xl:col-span-5 flex flex-col gap-4">
        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Put–Call Parity &amp; Implied Local Rate
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-slate-400">Strike K (Toman)</span>
              <input
                type="number"
                step="50000"
                value={req.strike_toman}
                onChange={(e) => updateNum("strike_toman", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block">
              <span className="text-xs text-slate-400">Days to Expiry (T)</span>
              <input
                type="number"
                step="1"
                value={req.days_to_expiry}
                onChange={(e) => updateNum("days_to_expiry", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block">
              <span className="text-xs text-slate-400">Call Price C (Toman)</span>
              <input
                type="number"
                step="2500"
                value={req.call_price_toman}
                onChange={(e) => updateNum("call_price_toman", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-emerald-300 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block">
              <span className="text-xs text-slate-400">Put Price P (Toman)</span>
              <input
                type="number"
                step="2500"
                value={req.put_price_toman}
                onChange={(e) => updateNum("put_price_toman", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-rose-300 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block">
              <span className="text-xs text-slate-400">Benchmark Akhza %</span>
              <input
                type="number"
                step="0.1"
                value={req.benchmark_rate_pct}
                onChange={(e) => updateNum("benchmark_rate_pct", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block">
              <span className="text-xs text-slate-400">Round-Trip Cost %</span>
              <input
                type="number"
                step="0.05"
                value={req.tx_cost_pct}
                onChange={(e) => updateNum("tx_cost_pct", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>
          </div>
        </div>

        {result && (
          <div className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Extracted Option-Implied Carry Rate
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                  result.arbitrage_signal === "NO_ARB_BAND"
                    ? "bg-slate-800 text-slate-300 border-slate-700"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                }`}
              >
                {result.arbitrage_signal === "NO_ARB_BAND" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                )}
                {result.arbitrage_signal}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Implied Effective Rate</div>
                <div className="mt-1 num-tabular text-xl font-bold text-cyan-300">
                  {result.implied_rate_eff_pct.toFixed(2)}%
                </div>
                <div className="text-[11px] num-tabular text-slate-500">
                  Continuous: {result.implied_rate_cont_pct.toFixed(2)}%
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400">Spread vs. Akhza</div>
                <div
                  className={`mt-1 num-tabular text-xl font-bold ${
                    result.rate_spread_vs_benchmark_pct >= 0
                      ? "text-emerald-300"
                      : "text-rose-300"
                  }`}
                >
                  {formatSignedPct(result.rate_spread_vs_benchmark_pct)}
                </div>
                <div className="text-[11px] num-tabular text-slate-500">
                  Residual: {formatToman(result.parity_residual_toman, true)}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 text-xs space-y-1.5 num-tabular">
              <div className="flex justify-between">
                <span className="text-slate-400">Market (C − P):</span>
                <span className="text-slate-100 font-semibold">
                  {formatToman(result.market_cp_diff_toman)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Theoretical (S − K·e⁻ʳᵀ):</span>
                <span className="text-slate-100 font-semibold">
                  {formatToman(result.theo_cp_diff_toman)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Estimated Friction Cost:</span>
                <span className="text-slate-300 font-medium">
                  {formatToman(result.estimated_tx_cost_toman)}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">
              {result.arbitrage_explanation}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
