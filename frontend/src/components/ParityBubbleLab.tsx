"use client";

import React from "react";
import { SlidersHorizontal, ArrowRight, RefreshCw } from "lucide-react";
import { MacroInputs, ParityResult } from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  macro: MacroInputs;
  parity: ParityResult | null;
  sourceUrls: Record<string, string>;
  onChangeMacro: (next: MacroInputs) => void;
  onSyncLive: () => void;
}

export function ParityBubbleLab({
  macro,
  parity,
  sourceUrls,
  onChangeMacro,
  onSyncLive,
}: Props) {
  const updateField = (key: keyof MacroInputs, raw: string) => {
    const num = parseFloat(raw);
    if (!Number.isNaN(num)) {
      onChangeMacro({ ...macro, [key]: num });
    }
  };

  const spotStepValue = (
    label: string,
    value: string,
    sub: string,
    sourceHref: string,
    sourceLabel: string,
    highlight = false
  ) => (
    <div
      className={`relative rounded-xl p-3 pr-7 border ${
        highlight
          ? "bg-amber-500/10 border-amber-500/30"
          : "bg-slate-950/70 border-slate-800"
      }`}
    >
      <div className="text-[11px] text-slate-400">{label}</div>
      <div
        className={`mt-1 num-tabular text-sm font-bold ${
          highlight ? "text-amber-300" : "text-slate-100"
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] num-tabular text-slate-500">{sub}</div>
      <SourceCircleLink href={sourceHref} label={sourceLabel} />
    </div>
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left: Editable Macro Inputs */}
      <section className="xl:col-span-4 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Iran Dual-Factor Inputs
            </h2>
          </div>
          <button
            type="button"
            onClick={onSyncLive}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-300 transition cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" /> Sync Live
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
          <label className="relative block rounded-xl bg-slate-950/50 border border-slate-800/80 p-2.5 pr-7">
            <span className="text-xs text-slate-400 flex justify-between">
              <span>Global Gold Ounce (XAU/USD)</span>
              <span className="num-tabular text-slate-500">USD / oz</span>
            </span>
            <input
              type="number"
              step="5"
              value={macro.xau_usd}
              onChange={(e) => updateField("xau_usd", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
            <SourceCircleLink
              href={sourceUrls.xau_usd || "https://www.kitco.com/charts/gold"}
              label="Kitco XAU/USD"
            />
          </label>

          <label className="relative block rounded-xl bg-slate-950/50 border border-slate-800/80 p-2.5 pr-7">
            <span className="text-xs text-slate-400 flex justify-between">
              <span>Free-Market Dollar (USD/Toman)</span>
              <span className="num-tabular text-slate-500">Toman / USD</span>
            </span>
            <input
              type="number"
              step="1000"
              value={macro.usd_toman_free}
              onChange={(e) => updateField("usd_toman_free", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
            />
            <SourceCircleLink
              href={sourceUrls.usd_toman_free || "https://www.tgju.org/profile/price_dollar_rl"}
              label="TGJU Free USD"
            />
          </label>

          <label className="relative block rounded-xl bg-slate-950/50 border border-slate-800/80 p-2.5 pr-7">
            <span className="text-xs text-slate-400 flex justify-between">
              <span>IME GoldBar Spot (CD1G0B0001)</span>
              <span className="num-tabular text-slate-500">Toman / {macro.contract_grams}g</span>
            </span>
            <input
              type="number"
              step="5000"
              value={macro.spot_goldbar_toman}
              onChange={(e) => updateField("spot_goldbar_toman", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 num-tabular text-sm font-semibold text-amber-200 focus:outline-none focus:border-amber-400"
            />
            <SourceCircleLink
              href={sourceUrls.ime_goldbar || "https://cdn.ime.co.ir/"}
              label="IME GoldBar Board"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-slate-400">Bullion Purity</span>
              <input
                type="number"
                step="0.001"
                min="0.75"
                max="1.0"
                value={macro.purity}
                onChange={(e) => updateField("purity", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 num-tabular text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="block">
              <span className="text-xs text-slate-400">Customs / Friction</span>
              <select
                value={macro.customs_friction_pct}
                onChange={(e) => updateField("customs_friction_pct", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 num-tabular text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value={0}>0% (Vault Parity)</option>
                <option value={0.02}>2% (Wholesale)</option>
                <option value={0.04}>4% (IME Prospectus)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-slate-400">Contract Size</span>
              <select
                value={macro.contract_grams}
                onChange={(e) => updateField("contract_grams", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 num-tabular text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value={0.1}>0.1g (Option CD)</option>
                <option value={1.0}>1.0g (Futures GB)</option>
              </select>
            </label>

            <label className="relative block">
              <span className="text-xs text-slate-400">Akhza YTM %</span>
              <input
                type="number"
                step="0.1"
                value={macro.akhza_ytm_pct}
                onChange={(e) => updateField("akhza_ytm_pct", e.target.value)}
                className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 num-tabular text-sm font-semibold text-emerald-300 focus:outline-none focus:border-amber-400"
              />
            </label>
          </div>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-400 leading-relaxed">
          <span className="text-amber-300 font-semibold">Regional Insight:</span>{" "}
          When <span className="text-slate-200 font-medium">Bubble b(t)</span> turns negative (discount), domestic bullion is cheap vs. free-market USD + global ounce. When <span className="text-slate-200 font-medium">b(t) &gt; +4%</span>, FX scarcity or local safe-haven demand is driving a convenience premium.
        </div>
      </section>

      {/* Right: Parity Decomposition + 2D Sensitivity Matrix */}
      <section className="xl:col-span-8 flex flex-col gap-5">
        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
          <h2 className="text-sm font-semibold text-slate-100 mb-3">
            Parity Bridge: Global Ounce → Free FX → IME GoldBar (Toman)
          </h2>
          {parity ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
              {spotStepValue(
                "1. Fair 1g (995) Parity",
                formatToman(parity.parity_1g_toman),
                "1 oz = 31.1035g",
                sourceUrls.xau_usd || "https://www.kitco.com/charts/gold",
                "Kitco Global Gold"
              )}
              {spotStepValue(
                `2. Fair ${macro.contract_grams}g Parity`,
                formatToman(parity.parity_contract_toman),
                `Fineness ${(macro.purity * 1000).toFixed(0)} + ${(macro.customs_friction_pct * 100).toFixed(0)}% friction`,
                sourceUrls.fair_parity || "https://www.ime.co.ir/GoldBullionOptions.html",
                "IME Gold Bullion Options"
              )}
              {spotStepValue(
                "3. Market IME Spot",
                formatToman(parity.spot_contract_toman),
                `Implied 1g = ${formatToman(parity.spot_1g_toman, true)}`,
                sourceUrls.ime_goldbar || "https://cdn.ime.co.ir/",
                "IME GoldBar CD Board"
              )}
              {spotStepValue(
                "4. Bubble / Premium b(t)",
                formatSignedPct(parity.bubble_pct),
                `${formatToman(parity.bubble_toman)} | Imp FX ${formatToman(parity.implied_fx_toman, true)}`,
                sourceUrls.bubble || "https://www.tgju.org/gold-chart",
                "TGJU Gold Parity",
                true
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500">Calculating parity...</div>
          )}
        </div>

        {/* 2D Sensitivity Matrix */}
        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Dual-Factor Parity Matrix (XAU/USD × Free USD/Toman)
              </h2>
              <p className="text-xs text-slate-400">
                Theoretical {macro.contract_grams}g GoldBar price and % change vs. current IME spot ({formatToman(macro.spot_goldbar_toman)})
              </p>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <span>Rows: USD Shock</span>
              <ArrowRight className="w-3 h-3" />
              <span>Cols: XAU Shock</span>
            </div>
          </div>

          {parity && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs num-tabular border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 px-2.5 text-left">USD \ XAU</th>
                    {parity.sensitivity_grid[0]?.cells.map((c) => (
                      <th key={c.xau_shock_pct} className="py-2 px-2.5 text-right">
                        <div>{formatSignedPct(c.xau_shock_pct, 0)}</div>
                        <div className="text-[10px] text-slate-500 font-normal">
                          ${c.xau_usd.toLocaleString()}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parity.sensitivity_grid.map((row) => (
                    <tr key={row.fx_shock_pct} className="border-b border-slate-800/60">
                      <td className="py-2.5 px-2.5 text-left font-semibold text-slate-200 whitespace-nowrap">
                        <div>{formatSignedPct(row.fx_shock_pct, 0)}</div>
                        <div className="text-[10px] text-slate-500 font-normal">
                          {formatToman(row.usd_toman, true)}
                        </div>
                      </td>
                      {row.cells.map((cell) => {
                        const isBase = row.fx_shock_pct === 0 && cell.xau_shock_pct === 0;
                        const bg =
                          cell.pct_vs_spot >= 5
                            ? "bg-emerald-500/20 text-emerald-300"
                            : cell.pct_vs_spot > 0.5
                            ? "bg-emerald-500/10 text-emerald-200"
                            : cell.pct_vs_spot <= -5
                            ? "bg-rose-500/20 text-rose-300"
                            : cell.pct_vs_spot < -0.5
                            ? "bg-rose-500/10 text-rose-200"
                            : "bg-slate-800/50 text-slate-200";
                        return (
                          <td
                            key={cell.xau_shock_pct}
                            className={`py-2 px-2.5 text-right rounded-md ${bg} ${
                              isBase ? "ring-1 ring-amber-400" : ""
                            }`}
                          >
                            <div className="font-semibold">
                              {formatToman(cell.parity_contract_toman, true)}
                            </div>
                            <div className="text-[10px] opacity-80">
                              {formatSignedPct(cell.pct_vs_spot)}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
