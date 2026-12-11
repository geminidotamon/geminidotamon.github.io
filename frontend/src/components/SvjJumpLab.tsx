"use client";

import React, { useMemo } from "react";
import { Flame, Cpu, BarChart2, AlertTriangle } from "lucide-react";
import { SvjModelRequest, SvjModelResponse } from "@/lib/types";
import { formatToman } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  req: SvjModelRequest;
  data: SvjModelResponse | null;
  sourceUrls: Record<string, string>;
  onChangeReq: (next: SvjModelRequest) => void;
}

export function SvjJumpLab({ req, data, sourceUrls, onChangeReq }: Props) {
  const updateNum = (field: keyof SvjModelRequest, raw: string) => {
    const val = parseFloat(raw);
    if (!Number.isNaN(val)) {
      onChangeReq({ ...req, [field]: val });
    }
  };

  const applyRegime = (regime: "calm" | "iran_fx" | "crisis") => {
    if (regime === "calm") {
      onChangeReq({
        ...req,
        v0_vol_pct: 28,
        theta_vol_pct: 32,
        kappa: 3.5,
        xi: 0.35,
        rho_sv: 0.25,
        jump_lambda: 2.0,
        jump_mean_pct: 1.5,
        jump_vol_pct: 3.0,
        weekend_gap_mode: false,
      });
    } else if (regime === "iran_fx") {
      onChangeReq({
        ...req,
        v0_vol_pct: 34,
        theta_vol_pct: 38,
        kappa: 3.0,
        xi: 0.55,
        rho_sv: 0.55,
        jump_lambda: 5.0,
        jump_mean_pct: 4.5,
        jump_vol_pct: 5.5,
        weekend_gap_mode: true,
      });
    } else {
      onChangeReq({
        ...req,
        v0_vol_pct: 44,
        theta_vol_pct: 48,
        kappa: 2.0,
        xi: 0.85,
        rho_sv: 0.75,
        jump_lambda: 10.0,
        jump_mean_pct: 7.0,
        jump_vol_pct: 8.5,
        weekend_gap_mode: true,
      });
    }
  };

  const smileGeom = useMemo(() => {
    if (!data || !Array.isArray(data.comparisons) || data.comparisons.length === 0) {
      return null;
    }
    const rows = data.comparisons;
    const ivs = rows.flatMap((r) => [
      r.market_iv_pct ?? 35,
      r.merton_iv_pct ?? 35,
      r.heston_iv_pct ?? 35,
      r.bates_iv_pct ?? 35,
    ]);
    const yMin = Math.max(5, Math.min(...ivs) - 3);
    const yMax = Math.max(...ivs) + 3;
    const spanY = Math.max(1, yMax - yMin);

    const kMin = rows[0].strike_toman;
    const kMax = rows[rows.length - 1].strike_toman;
    const spanK = Math.max(1, kMax - kMin);
    const left = 44;
    const right = 525;
    const top = 16;
    const bottom = 190;

    const toX = (k: number) => left + ((k - kMin) / spanK) * (right - left);
    const toY = (iv: number) => bottom - ((iv - yMin) / spanY) * (bottom - top);

    const makeLine = (getter: (r: (typeof rows)[number]) => number | null) =>
      rows
        .filter((r) => getter(r) !== null)
        .map((r) => `${toX(r.strike_toman).toFixed(1)},${toY(getter(r)!).toFixed(1)}`)
        .join(" ");

    return {
      rows,
      left,
      right,
      top,
      bottom,
      yMin,
      yMax,
      kMin,
      kMax,
      toX,
      toY,
      batesLine: makeLine((r) => r.bates_iv_pct),
      hestonLine: makeLine((r) => r.heston_iv_pct),
      mertonLine: makeLine((r) => r.merton_iv_pct),
    };
  }, [data]);

  const histGeom = useMemo(() => {
    if (!data || !Array.isArray(data.histogram) || data.histogram.length === 0) {
      return null;
    }
    const bins = data.histogram;
    const maxP = Math.max(
      ...bins.flatMap((b) => [b.svj_prob_pct, b.bsm_prob_pct]),
      1.0
    );
    const left = 40;
    const right = 525;
    const top = 16;
    const bottom = 190;
    const barW = (right - left) / bins.length;
    const toY = (p: number) => bottom - (p / (maxP * 1.1)) * (bottom - top);
    const bsmPoly = bins
      .map((b, i) => `${(left + (i + 0.5) * barW).toFixed(1)},${toY(b.bsm_prob_pct).toFixed(1)}`)
      .join(" ");
    return { bins, left, right, top, bottom, barW, toY, bsmPoly, maxP };
  }, [data]);

  return (
    <div className="flex flex-col gap-5">
      {/* SVJ Parameter Controls */}
      <section className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Merton (1976) Jumps, Heston (1993) SV &amp; Bates (1996) SVJ Engine
              </h2>
              <p className="text-xs text-slate-400">
                Fourier characteristic-function pricing + {req.mc_paths.toLocaleString("en-US")}-path Sat–Wed weekend-gap Monte Carlo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyRegime("calm")}
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 cursor-pointer"
            >
              Calm Carry
            </button>
            <button
              type="button"
              onClick={() => applyRegime("iran_fx")}
              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-200 cursor-pointer"
            >
              Iran FX Jump (Base)
            </button>
            <button
              type="button"
              onClick={() => applyRegime("crisis")}
              className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-semibold text-rose-200 cursor-pointer"
            >
              Geopolitical Shock
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3">
          <label className="block">
            <span className="text-[11px] text-slate-400">Init Vol √v₀ %</span>
            <input
              type="number"
              step="1"
              value={req.v0_vol_pct}
              onChange={(e) => updateNum("v0_vol_pct", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Long Vol √θ %</span>
            <input
              type="number"
              step="1"
              value={req.theta_vol_pct}
              onChange={(e) => updateNum("theta_vol_pct", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Mean Rev κ</span>
            <input
              type="number"
              step="0.25"
              value={req.kappa}
              onChange={(e) => updateNum("kappa", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Vol-of-Vol ξ</span>
            <input
              type="number"
              step="0.05"
              value={req.xi}
              onChange={(e) => updateNum("xi", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-cyan-300"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Spot-Vol ρ_sv</span>
            <input
              type="number"
              step="0.05"
              min="-0.95"
              max="0.95"
              value={req.rho_sv}
              onChange={(e) => updateNum("rho_sv", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-amber-300"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Jump λ (/yr)</span>
            <input
              type="number"
              step="0.5"
              min="0"
              value={req.jump_lambda}
              onChange={(e) => updateNum("jump_lambda", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-emerald-300"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Mean Jump μ_J %</span>
            <input
              type="number"
              step="0.5"
              value={req.jump_mean_pct}
              onChange={(e) => updateNum("jump_mean_pct", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-emerald-300"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Jump Vol σ_J %</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={req.jump_vol_pct}
              onChange={(e) => updateNum("jump_vol_pct", e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 num-tabular text-xs font-semibold text-slate-100"
            />
          </label>

          <label className="flex flex-col justify-between rounded-xl bg-slate-950/75 border border-slate-800 px-2.5 py-1.5 cursor-pointer">
            <span className="text-[11px] text-slate-300 font-medium">Weekend Gap</span>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-500">Sat Open</span>
              <input
                type="checkbox"
                checked={req.weekend_gap_mode}
                onChange={(e) =>
                  onChangeReq({ ...req, weekend_gap_mode: e.target.checked })
                }
                className="h-4 w-4 accent-amber-400"
              />
            </div>
          </label>
        </div>
      </section>

      {data && Array.isArray(data.comparisons) && Array.isArray(data.histogram) && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Bates SVJ ATM Call</div>
              <div className="mt-1 num-tabular text-base font-bold text-amber-300">
                {formatToman(data.bates_atm_toman)}
              </div>
              <div className="text-[10px] num-tabular text-slate-500">
                BSM: {formatToman(data.bsm_atm_toman)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Heston / Merton ATM</div>
              <div className="mt-1 num-tabular text-sm font-bold text-cyan-300">
                {formatToman(data.heston_atm_toman, true)} /{" "}
                {formatToman(data.merton_atm_toman, true)}
              </div>
              <div className="text-[10px] text-slate-500">
                Strike {formatToman(data.atm_strike_toman, true)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Jump Variance Share</div>
              <div className="mt-1 num-tabular text-base font-bold text-emerald-300">
                {data.jump_variance_share_pct.toFixed(1)}%
              </div>
              <div className="text-[10px] text-slate-500">Poisson + Weekend gap</div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">MC 95% VaR (10 Short)</div>
              <div className="mt-1 num-tabular text-base font-bold text-rose-300">
                -{formatToman(data.mc_var95_10short_toman, true)}
              </div>
              <div className="text-[10px] num-tabular text-slate-500">
                CVaR: -{formatToman(data.mc_cvar95_10short_toman, true)}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">MC Tail Up (&gt;10% / &gt;20%)</div>
              <div className="mt-1 num-tabular text-sm font-bold text-emerald-300">
                {data.mc_prob_up_10_pct.toFixed(1)}% / {data.mc_prob_up_20_pct.toFixed(1)}%
              </div>
              <div className="text-[10px] num-tabular text-slate-500">
                Down &gt;10%: {data.mc_prob_down_10_pct.toFixed(1)}%
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">MC 5% – 95% Range</div>
              <div className="mt-1 num-tabular text-xs font-bold text-slate-100">
                {formatToman(data.mc_p05_toman, true)} – {formatToman(data.mc_p95_toman, true)}
              </div>
              <div className="text-[10px] num-tabular text-slate-500">
                Median: {formatToman(data.mc_median_toman, true)}
              </div>
            </div>
          </div>

          {/* Two Charts: 4-Model IV Horse Race + SVJ Monte Carlo Histogram */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="xl:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    Model Smile Horse-Race: Bates SVJ vs. Heston vs. Merton
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <span className="text-amber-300">— Bates SVJ</span>
                  <span className="text-cyan-300">— Heston SV</span>
                  <span className="text-emerald-300">-- Merton</span>
                </div>
              </div>

              {smileGeom && (
                <svg viewBox="0 0 545 220" className="w-full h-56 overflow-visible">
                  <line x1={smileGeom.left} y1={smileGeom.bottom} x2={smileGeom.right} y2={smileGeom.bottom} stroke="#334155" />
                  <line x1={smileGeom.left} y1={smileGeom.top} x2={smileGeom.left} y2={smileGeom.bottom} stroke="#334155" />

                  <polyline fill="none" stroke="#34d399" strokeWidth={1.8} strokeDasharray="4 4" points={smileGeom.mertonLine} />
                  <polyline fill="none" stroke="#22d3ee" strokeWidth={2.0} points={smileGeom.hestonLine} />
                  <polyline fill="none" stroke="#fbbf24" strokeWidth={2.5} points={smileGeom.batesLine} />

                  {smileGeom.rows.map((r) =>
                    r.market_iv_pct !== null ? (
                      <circle
                        key={r.strike_toman}
                        cx={smileGeom.toX(r.strike_toman)}
                        cy={smileGeom.toY(r.market_iv_pct)}
                        r={3}
                        fill="#e2e8f0"
                        stroke="#0f172a"
                        strokeWidth={1}
                      />
                    ) : null
                  )}

                  <text x={smileGeom.left - 6} y={smileGeom.top + 8} textAnchor="end" fill="#94a3b8" fontSize="9">
                    {smileGeom.yMax.toFixed(0)}%
                  </text>
                  <text x={smileGeom.left - 6} y={smileGeom.bottom} textAnchor="end" fill="#94a3b8" fontSize="9">
                    {smileGeom.yMin.toFixed(0)}%
                  </text>
                  <text x={smileGeom.left} y={208} fill="#64748b" fontSize="10">
                    {formatToman(smileGeom.kMin, true)}
                  </text>
                  <text x={smileGeom.right - 30} y={208} fill="#64748b" fontSize="10">
                    {formatToman(smileGeom.kMax, true)}
                  </text>
                </svg>
              )}
            </section>

            <section className="xl:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    Monte Carlo Terminal Distribution: SVJ vs. BSM
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="text-cyan-300">■ Bates SVJ</span>
                  <span className="text-amber-300">-- BSM Normal</span>
                </div>
              </div>

              {histGeom && (
                <svg viewBox="0 0 545 220" className="w-full h-56 overflow-visible">
                  <line x1={histGeom.left} y1={histGeom.bottom} x2={histGeom.right} y2={histGeom.bottom} stroke="#334155" />
                  <line x1={histGeom.left} y1={histGeom.top} x2={histGeom.left} y2={histGeom.bottom} stroke="#334155" />

                  {histGeom.bins.map((b, i) => {
                    const x = histGeom.left + i * histGeom.barW + 1;
                    const y = histGeom.toY(b.svj_prob_pct);
                    const h = Math.max(0, histGeom.bottom - y);
                    return (
                      <rect
                        key={i}
                        x={x}
                        y={y}
                        width={Math.max(2, histGeom.barW - 2)}
                        height={h}
                        fill="#22d3ee"
                        fillOpacity={0.55}
                        rx={2}
                      />
                    );
                  })}

                  <polyline
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    points={histGeom.bsmPoly}
                  />

                  <text x={histGeom.left - 6} y={histGeom.top + 8} textAnchor="end" fill="#94a3b8" fontSize="9">
                    {histGeom.maxP.toFixed(1)}%
                  </text>
                  <text x={histGeom.left} y={208} fill="#64748b" fontSize="10">
                    -30%
                  </text>
                  <text x={(histGeom.left + histGeom.right) / 2} y={208} textAnchor="middle" fill="#cbd5e1" fontSize="10">
                    Spot {formatToman(req.spot_toman, true)}
                  </text>
                  <text x={histGeom.right - 25} y={208} fill="#64748b" fontSize="10">
                    +45%
                  </text>
                </svg>
              )}
            </section>
          </div>

          {/* 4-Model Pricing Table */}
          <section className="relative rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pr-6">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  4-Model Option Pricing Comparison (BSM vs. Merton vs. Heston vs. Bates SVJ)
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">
                SVJ Edge = Bates Fair Value − Market Call Mid
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs num-tabular border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 px-2 text-left">Strike K</th>
                    <th className="py-2 px-2 text-right">Mkt Mid</th>
                    <th className="py-2 px-2 text-right">BSM (1973)</th>
                    <th className="py-2 px-2 text-right">Merton (1976)</th>
                    <th className="py-2 px-2 text-right">Heston (1993)</th>
                    <th className="py-2 px-2 text-right text-amber-300">Bates SVJ (1996)</th>
                    <th className="py-2 px-2 text-right">SVJ − Mkt</th>
                    <th className="py-2 px-2 text-right">Bates IV%</th>
                  </tr>
                </thead>
                <tbody>
                  {data.comparisons.map((row) => (
                    <tr key={row.strike_toman} className="border-b border-slate-800/60">
                      <td className="py-2 px-2 font-semibold text-slate-100">
                        {formatToman(row.strike_toman)}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-200">
                        {formatToman(row.market_call_mid_toman)}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-400">
                        {formatToman(row.bsm_call_toman)}
                      </td>
                      <td className="py-2 px-2 text-right text-emerald-300">
                        {formatToman(row.merton_call_toman)}
                      </td>
                      <td className="py-2 px-2 text-right text-cyan-300">
                        {formatToman(row.heston_call_toman)}
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-amber-300">
                        {formatToman(row.bates_svj_call_toman)}
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-semibold ${
                          row.svj_edge_toman >= 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {row.svj_edge_toman >= 0 ? "+" : ""}
                        {formatToman(row.svj_edge_toman, true)}
                      </td>
                      <td className="py-2 px-2 text-right text-amber-200">
                        {row.bates_iv_pct !== null ? `${row.bates_iv_pct.toFixed(1)}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SourceCircleLink
              href={sourceUrls.option_chain || "https://cdn.ime.co.ir/"}
              label="IME Options Board"
            />
          </section>
        </>
      )}
    </div>
  );
}
