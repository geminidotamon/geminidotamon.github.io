"use client";

import React, { useMemo } from "react";
import { Waves, BarChart3, Sparkles } from "lucide-react";
import { VolSurfaceRequest, VolSurfaceResponse } from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  req: VolSurfaceRequest;
  data: VolSurfaceResponse | null;
  expiryLabel: string;
  sourceUrls: Record<string, string>;
  onChangeReq: (next: VolSurfaceRequest) => void;
}

export function VolSurfaceLab({
  req,
  data,
  expiryLabel,
  sourceUrls,
  onChangeReq,
}: Props) {
  const smileGeom = useMemo(() => {
    if (!data || !Array.isArray(data.smile_points) || data.smile_points.length === 0) {
      return null;
    }
    const pts = data.smile_points;
    const allY = pts.flatMap((p) => [
      p.svi_iv_pct,
      p.market_iv_pct,
      p.call_iv_pct ?? p.svi_iv_pct,
      p.put_iv_pct ?? p.svi_iv_pct,
    ]);
    const yMin = Math.max(5, Math.min(...allY) - 3);
    const yMax = Math.max(...allY) + 3;
    const spanY = Math.max(1, yMax - yMin);

    const kMin = pts[0].strike_toman;
    const kMax = pts[pts.length - 1].strike_toman;
    const spanK = Math.max(1, kMax - kMin);

    const left = 46;
    const right = 525;
    const top = 16;
    const bottom = 190;

    const toX = (k: number) => left + ((k - kMin) / spanK) * (right - left);
    const toY = (iv: number) => bottom - ((iv - yMin) / spanY) * (bottom - top);

    const sviLine = pts
      .map((p) => `${toX(p.strike_toman).toFixed(1)},${toY(p.svi_iv_pct).toFixed(1)}`)
      .join(" ");

    return { pts, yMin, yMax, left, right, top, bottom, toX, toY, sviLine, kMin, kMax };
  }, [data]);

  const rndGeom = useMemo(() => {
    if (!data || !Array.isArray(data.rnd_points) || data.rnd_points.length === 0) {
      return null;
    }
    const pts = data.rnd_points;
    const maxY = Math.max(
      ...pts.flatMap((p) => [p.svi_density_per_100k, p.bsm_density_per_100k]),
      0.01
    );

    const left = 42;
    const right = 525;
    const top = 16;
    const bottom = 190;

    const toX = (i: number) => left + (i / (pts.length - 1)) * (right - left);
    const toY = (d: number) => bottom - (d / (maxY * 1.1)) * (bottom - top);

    const sviLine = pts
      .map((p, i) => `${toX(i).toFixed(1)},${toY(p.svi_density_per_100k).toFixed(1)}`)
      .join(" ");
    const bsmLine = pts
      .map((p, i) => `${toX(i).toFixed(1)},${toY(p.bsm_density_per_100k).toFixed(1)}`)
      .join(" ");

    const areaPoly = `${left},${bottom} ${sviLine} ${right},${bottom}`;
    const minS = pts[0].strike_toman;
    const maxS = pts[pts.length - 1].strike_toman;
    const spotX =
      left + ((req.spot_toman - minS) / Math.max(1, maxS - minS)) * (right - left);

    return { pts, left, right, top, bottom, sviLine, bsmLine, areaPoly, spotX, maxY };
  }, [data, req.spot_toman]);

  return (
    <div className="flex flex-col gap-5">
      {/* Top SVI Parameters & Calibration Strip */}
      <section className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Waves className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Gatheral SVI Volatility Surface &amp; Breeden–Litzenberger Density — {expiryLabel}
              </h2>
              <p className="text-xs text-slate-400">
                Calibrates arbitrage-free SVI smile w(k) to IME option prices and extracts the market-implied probability density
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <span>DTE</span>
              <input
                type="number"
                min="5"
                max="365"
                value={req.days_to_expiry}
                onChange={(e) =>
                  onChangeReq({
                    ...req,
                    days_to_expiry: Math.max(5, parseInt(e.target.value || "45", 10)),
                  })
                }
                className="w-16 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 num-tabular text-xs font-semibold text-slate-100"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <span>Carry %</span>
              <input
                type="number"
                step="0.25"
                value={req.rate_eff_pct}
                onChange={(e) =>
                  onChangeReq({
                    ...req,
                    rate_eff_pct: Math.max(0, parseFloat(e.target.value || "40")),
                  })
                }
                className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 num-tabular text-xs font-semibold text-emerald-300"
              />
            </label>
          </div>
        </div>

        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Forward Price F</div>
              <div className="mt-1 num-tabular text-base font-bold text-slate-100">
                {formatToman(data.forward_toman)}
              </div>
              <div className="text-[10px] text-slate-500">Spot carry-adjusted</div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">ATM SVI Vol</div>
              <div className="mt-1 num-tabular text-base font-bold text-amber-300">
                {data.atm_svi_iv_pct.toFixed(2)}%
              </div>
              <div className="text-[10px] text-slate-500">
                Fit RMSE: {data.fit_rmse_vol_pts.toFixed(2)} pts
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">SVI Skew (ρ)</div>
              <div className="mt-1 num-tabular text-base font-bold text-cyan-300">
                {data.svi_rho >= 0 ? "+" : ""}
                {data.svi_rho.toFixed(3)}
              </div>
              <div className="text-[10px] text-emerald-400">
                {data.svi_rho > 0.05 ? "Right-Skewed (FX Jump)" : "Symmetric / Left"}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">RND Skew / Kurtosis</div>
              <div className="mt-1 num-tabular text-sm font-bold text-slate-100">
                {data.implied_skewness.toFixed(2)} / {data.implied_excess_kurtosis.toFixed(2)}
              </div>
              <div className="text-[10px] text-slate-500">
                Integral: {data.rnd_integral.toFixed(3)}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Tail P(Up &gt; 10% / 20%)</div>
              <div className="mt-1 num-tabular text-sm font-bold text-emerald-300">
                {data.prob_up_10_pct.toFixed(1)}% / {data.prob_up_20_pct.toFixed(1)}%
              </div>
              <div className="text-[10px] text-slate-500">Market-implied upside</div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Tail P(Down &gt; 10%)</div>
              <div className="mt-1 num-tabular text-base font-bold text-rose-300">
                {data.prob_down_10_pct.toFixed(1)}%
              </div>
              <div className="text-[10px] text-slate-500">
                Std: {formatToman(data.implied_std_toman, true)}
              </div>
            </div>
          </div>
        )}
      </section>

      {data && (
        <>
          {/* Two SVG Charts: SVI Smile & Breeden-Litzenberger Density */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="xl:col-span-6 rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    SVI Volatility Smile vs. Market IV
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> SVI Fit
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Call IV
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" /> Put IV
                  </span>
                </div>
              </div>

              {smileGeom && (
                <svg viewBox="0 0 545 220" className="w-full h-56 overflow-visible">
                  <line x1={smileGeom.left} y1={smileGeom.bottom} x2={smileGeom.right} y2={smileGeom.bottom} stroke="#334155" />
                  <line x1={smileGeom.left} y1={smileGeom.top} x2={smileGeom.left} y2={smileGeom.bottom} stroke="#334155" />

                  <polyline
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth={2.5}
                    points={smileGeom.sviLine}
                  />

                  {smileGeom.pts.map((p) => (
                    <g key={p.strike_toman}>
                      {p.call_iv_pct !== null && (
                        <circle
                          cx={smileGeom.toX(p.strike_toman)}
                          cy={smileGeom.toY(p.call_iv_pct)}
                          r={3.5}
                          fill="#34d399"
                          stroke="#0f172a"
                          strokeWidth={1}
                        />
                      )}
                      {p.put_iv_pct !== null && (
                        <circle
                          cx={smileGeom.toX(p.strike_toman)}
                          cy={smileGeom.toY(p.put_iv_pct)}
                          r={3.5}
                          fill="#fb7185"
                          stroke="#0f172a"
                          strokeWidth={1}
                        />
                      )}
                    </g>
                  ))}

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
                  <BarChart3 className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    Breeden–Litzenberger Implied Density f(K)
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-cyan-300">
                    <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Market SVI RND
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <span className="w-2.5 h-0.5 bg-slate-400 inline-block" /> BSM Lognormal
                  </span>
                </div>
              </div>

              {rndGeom && (
                <svg viewBox="0 0 545 220" className="w-full h-56 overflow-visible">
                  <line x1={rndGeom.left} y1={rndGeom.bottom} x2={rndGeom.right} y2={rndGeom.bottom} stroke="#334155" />
                  <line x1={rndGeom.left} y1={rndGeom.top} x2={rndGeom.left} y2={rndGeom.bottom} stroke="#334155" />

                  <polygon points={rndGeom.areaPoly} fill="#22d3ee" fillOpacity={0.14} />

                  <polyline
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth={1.6}
                    strokeDasharray="4 4"
                    points={rndGeom.bsmLine}
                  />
                  <polyline
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth={2.5}
                    points={rndGeom.sviLine}
                  />

                  <line
                    x1={rndGeom.spotX}
                    y1={rndGeom.top}
                    x2={rndGeom.spotX}
                    y2={rndGeom.bottom}
                    stroke="#fbbf24"
                    strokeDasharray="3 3"
                  />
                  <text x={rndGeom.spotX} y={208} textAnchor="middle" fill="#fbbf24" fontSize="10">
                    Spot {formatToman(req.spot_toman, true)}
                  </text>
                  <text x={rndGeom.left} y={208} fill="#64748b" fontSize="10">
                    -35%
                  </text>
                  <text x={rndGeom.right - 26} y={208} fill="#64748b" fontSize="10">
                    +45%
                  </text>
                </svg>
              )}
            </section>
          </div>

          {/* Smile Residual Scanner & Term Structure */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="relative xl:col-span-8 rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
              <div className="flex items-center justify-between mb-3 pr-6">
                <h3 className="text-sm font-semibold text-slate-100">
                  Smile Residual &amp; Volatility Mispricing Scanner
                </h3>
                <span className="text-[11px] num-tabular text-slate-400">
                  SVI Params: a={data.svi_a.toFixed(4)}, b={data.svi_b.toFixed(4)}, m={data.svi_m.toFixed(3)}, σ={data.svi_sigma.toFixed(3)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs num-tabular border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-2 text-left">Strike K</th>
                      <th className="py-2 px-2 text-right">Log-M ln(K/F)</th>
                      <th className="py-2 px-2 text-right">Market IV</th>
                      <th className="py-2 px-2 text-right">SVI Fit IV</th>
                      <th className="py-2 px-2 text-right">Residual</th>
                      <th className="py-2 px-2 text-right">Signal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.smile_points.map((p) => {
                      const badge =
                        p.signal === "RICH_VOL"
                          ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                          : p.signal === "CHEAP_VOL"
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                          : "bg-slate-800 text-slate-300 border-slate-700";
                      return (
                        <tr key={p.strike_toman} className="border-b border-slate-800/60">
                          <td className="py-2 px-2 font-semibold text-slate-100">
                            {formatToman(p.strike_toman)}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-400">
                            {p.log_moneyness >= 0 ? "+" : ""}
                            {p.log_moneyness.toFixed(3)}
                          </td>
                          <td className="py-2 px-2 text-right text-cyan-300 font-medium">
                            {p.market_iv_pct.toFixed(2)}%
                          </td>
                          <td className="py-2 px-2 text-right text-amber-300 font-medium">
                            {p.svi_iv_pct.toFixed(2)}%
                          </td>
                          <td className="py-2 px-2 text-right text-slate-200">
                            {formatSignedPct(p.residual_vol_pts)}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge}`}>
                              {p.signal}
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
                label="IME Options Board"
              />
            </section>

            <section className="xl:col-span-4 rounded-2xl bg-slate-900/65 border border-slate-800 p-5">
              <h3 className="text-sm font-semibold text-slate-100 mb-3">
                Volatility Term Structure (Weekend-Gap Adjusted)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs num-tabular border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-2 text-left">Tenor</th>
                      <th className="py-2 px-2 text-right">ATM IV</th>
                      <th className="py-2 px-2 text-right">OTM Call</th>
                      <th className="py-2 px-2 text-right">OTM Put</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.term_structure.map((t) => (
                      <tr key={t.days} className="border-b border-slate-800/60">
                        <td className="py-2 px-2 font-semibold text-slate-200">{t.days} DTE</td>
                        <td className="py-2 px-2 text-right text-amber-300 font-medium">
                          {t.atm_iv_pct.toFixed(1)}%
                        </td>
                        <td className="py-2 px-2 text-right text-emerald-300">
                          {t.otm_call_iv_pct.toFixed(1)}%
                        </td>
                        <td className="py-2 px-2 text-right text-rose-300">
                          {t.otm_put_iv_pct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[11px] text-slate-400 leading-relaxed">
                Short tenors (15D–30D) carry elevated annualized IV because Sat–Wed IME sessions absorb Thu–Fri global gold and Tehran FX weekend gaps.
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
