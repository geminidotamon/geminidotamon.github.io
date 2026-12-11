"use client";

import React from "react";
import { ShieldAlert, Shield, AlertOctagon } from "lucide-react";
import { MarginRequest, MarginResult } from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  req: MarginRequest;
  result: MarginResult | null;
  sourceUrls: Record<string, string>;
  onChangeReq: (next: MarginRequest) => void;
}

export function MarginSimulatorLab({ req, result, sourceUrls, onChangeReq }: Props) {
  const updateNum = (field: keyof MarginRequest, raw: string) => {
    const val = parseFloat(raw);
    if (!Number.isNaN(val)) {
      onChangeReq({ ...req, [field]: val });
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left Controls */}
      <section className="xl:col-span-4 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            IME Margin &amp; Covered Call Simulator
          </h2>
        </div>

        {/* Option Type & Covered Toggle */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeReq({ ...req, option_type: "call" })}
            className={`py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              req.option_type === "call"
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-slate-950 text-slate-400 border-slate-800"
            }`}
          >
            Short Call
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeReq({ ...req, option_type: "put", is_covered_call: false })
            }
            className={`py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              req.option_type === "put"
                ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                : "bg-slate-950 text-slate-400 border-slate-800"
            }`}
          >
            Short Put
          </button>
        </div>

        {req.option_type === "call" && (
          <label className="flex items-center justify-between rounded-xl bg-slate-950/75 border border-slate-800 px-3 py-2.5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-cyan-300">
                Covered Call (Block GoldBar CDs)
              </div>
              <div className="text-[11px] text-slate-400">
                Pledge {req.num_contracts} GoldBar CDs in CSDI → Zero cash margin
              </div>
            </div>
            <input
              type="checkbox"
              checked={req.is_covered_call}
              onChange={(e) =>
                onChangeReq({ ...req, is_covered_call: e.target.checked })
              }
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-slate-400">Spot S (Toman)</span>
            <input
              type="number"
              step="5000"
              value={req.spot_toman}
              onChange={(e) => updateNum("spot_toman", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-xs text-slate-400">Strike K (Toman)</span>
            <input
              type="number"
              step="50000"
              value={req.strike_toman}
              onChange={(e) => updateNum("strike_toman", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-xs text-slate-400">Option Close (Toman)</span>
            <input
              type="number"
              step="2500"
              value={req.option_close_toman}
              onChange={(e) => updateNum("option_close_toman", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-amber-200 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-xs text-slate-400">Contracts (×0.1g)</span>
            <input
              type="number"
              min="1"
              step="1"
              value={req.num_contracts}
              onChange={(e) => updateNum("num_contracts", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-xs text-slate-400">Risk Factor A</span>
            <input
              type="number"
              step="0.01"
              value={req.risk_factor_a}
              onChange={(e) => updateNum("risk_factor_a", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block">
            <span className="text-xs text-slate-400">Floor Factor B</span>
            <input
              type="number"
              step="0.01"
              value={req.risk_factor_b}
              onChange={(e) => updateNum("risk_factor_b", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs text-slate-400 flex justify-between">
            <span>Operational Cash Deposited (Toman)</span>
            <span className="text-[11px] text-slate-500">Empty = 100% Req</span>
          </span>
          <input
            type="number"
            step="100000"
            placeholder="Auto = Total Required Margin"
            value={req.account_cash_toman ?? ""}
            onChange={(e) =>
              onChangeReq({
                ...req,
                account_cash_toman: e.target.value ? parseFloat(e.target.value) : null,
              })
            }
            className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
          />
        </label>
      </section>

      {/* Right Results & Stress Table */}
      <section className="xl:col-span-8 flex flex-col gap-5">
        {result && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-4 pr-7">
                <div className="text-[11px] text-slate-400">
                  {req.is_covered_call ? "Cash Margin Required" : "Total Required Margin"}
                </div>
                <div className="mt-1 num-tabular text-lg font-bold text-amber-300">
                  {formatToman(result.total_required_margin_toman, true)}
                </div>
                <div className="text-[11px] num-tabular text-slate-500">
                  {formatToman(result.required_margin_per_contract_toman)} / contract
                </div>
                <SourceCircleLink
                  href={sourceUrls.fair_parity || "https://www.ime.co.ir/GoldBullionOptions.html"}
                  label="IME Options Margin Specification"
                />
              </div>

              <div className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-4 pr-7">
                <div className="text-[11px] text-slate-400">Maintenance Floor (70%)</div>
                <div className="mt-1 num-tabular text-lg font-bold text-rose-300">
                  {formatToman(result.total_maintenance_margin_toman, true)}
                </div>
                <div className="text-[11px] num-tabular text-slate-500">
                  {result.margin_call_spot_trigger_toman
                    ? `Call @ ${formatToman(result.margin_call_spot_trigger_toman, true)}`
                    : "No Cash Margin Call"}
                </div>
                <SourceCircleLink
                  href={sourceUrls.fair_parity || "https://www.ime.co.ir/GoldBullionOptions.html"}
                  label="IME Clearinghouse Rules"
                />
              </div>

              <div className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-4 pr-7">
                <div className="text-[11px] text-slate-400">Premium Received</div>
                <div className="mt-1 num-tabular text-lg font-bold text-emerald-300">
                  {formatToman(result.premium_received_toman, true)}
                </div>
                <div className="text-[11px] num-tabular text-slate-500">
                  Static Yield: {result.static_return_pct.toFixed(2)}%
                </div>
                <SourceCircleLink
                  href={sourceUrls.option_chain || "https://cdn.ime.co.ir/"}
                  label="IME Option Premiums"
                />
              </div>

              <div className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-4 pr-7">
                <div className="text-[11px] text-slate-400">Moneyness &amp; Binding Rule</div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="num-tabular text-sm font-bold text-slate-100">
                    {result.moneyness}
                  </span>
                  <span className="text-[10px] num-tabular px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                    OTM {formatToman(result.otm_per_contract_toman, true)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 truncate">
                  {result.binding_term}
                </div>
              </div>
            </div>

            {/* Term 1 vs Term 2 Inspector */}
            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs num-tabular">
              <div
                className={`rounded-xl p-3 border ${
                  result.binding_term === "TERM_1_UNDERLYING_RISK"
                    ? "bg-amber-500/10 border-amber-500/40"
                    : "bg-slate-950/60 border-slate-800"
                }`}
              >
                <div className="text-slate-400">
                  Term 1 = Close_opt + ({(req.risk_factor_a * 100).toFixed(0)}% × S) − OTM
                </div>
                <div className="mt-1 text-base font-bold text-slate-100">
                  {formatToman(result.term_1_toman)} / contract
                </div>
              </div>

              <div
                className={`rounded-xl p-3 border ${
                  result.binding_term === "TERM_2_STRIKE_FLOOR"
                    ? "bg-amber-500/10 border-amber-500/40"
                    : "bg-slate-950/60 border-slate-800"
                }`}
              >
                <div className="text-slate-400">
                  Term 2 = Close_opt + ({(req.risk_factor_b * 100).toFixed(0)}% × K)
                </div>
                <div className="mt-1 text-base font-bold text-slate-100">
                  {formatToman(result.term_2_toman)} / contract
                </div>
              </div>
            </div>

            {/* Spot Shock Stress Table */}
            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-100">
                  Spot Shock Stress Test &amp; Margin Call Monitor
                </h3>
                <span className="text-[11px] text-slate-400">
                  {req.is_covered_call
                    ? "Protected by GoldBar Collateral"
                    : "70% Maintenance Trigger"}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs num-tabular border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-2 text-left">Spot Shock</th>
                      <th className="py-2 px-2 text-right">GoldBar Spot</th>
                      <th className="py-2 px-2 text-right">Required Margin</th>
                      <th className="py-2 px-2 text-right">70% Floor</th>
                      <th className="py-2 px-2 text-right">Est. Equity</th>
                      <th className="py-2 px-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.scenarios.map((row) => {
                      const badge =
                        row.status === "SAFE"
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : row.status === "AT_RISK"
                          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                          : row.status === "COVERED"
                          ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
                          : "bg-rose-500/20 text-rose-300 border-rose-500/40";
                      return (
                        <tr
                          key={row.shock_pct}
                          className={`border-b border-slate-800/60 ${
                            row.shock_pct === 0 ? "bg-slate-800/40" : ""
                          }`}
                        >
                          <td className="py-2 px-2 text-left font-semibold text-slate-200">
                            {formatSignedPct(row.shock_pct, 0)}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-300">
                            {formatToman(row.spot_toman, true)}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-300">
                            {formatToman(row.required_margin_toman, true)}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-400">
                            {formatToman(row.maintenance_margin_toman, true)}
                          </td>
                          <td
                            className={`py-2 px-2 text-right font-semibold ${
                              row.estimated_equity_toman >= row.required_margin_toman
                                ? "text-emerald-300"
                                : "text-rose-300"
                            }`}
                          >
                            {formatToman(row.estimated_equity_toman, true)}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge}`}
                            >
                              {row.status === "MARGIN_CALL" && (
                                <AlertOctagon className="w-3 h-3" />
                              )}
                              {row.status === "COVERED" && (
                                <Shield className="w-3 h-3" />
                              )}
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
