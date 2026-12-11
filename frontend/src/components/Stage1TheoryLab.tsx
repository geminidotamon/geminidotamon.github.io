"use client";

import React from "react";
import { BookOpen, GraduationCap, Sparkles } from "lucide-react";

export function Stage1TheoryLab() {
  const marginVars = [
    {
      sym: "Close_opt",
      role: "Option Settlement Premium",
      desc: "Today's closing price of the option you sold. Represents the clearinghouse's immediate replacement cost to close out your short position if you default.",
    },
    {
      sym: "S",
      role: "Underlying Settlement Price",
      desc: "Today's closing price of 1 GoldBar CD (0.1g / 100 Soot, in Toman).",
    },
    {
      sym: "K",
      role: "Contract Strike Price",
      desc: "The agreed exercise price specified in the option contract.",
    },
    {
      sym: "A (20%) & B (10%)",
      role: "Underlying Risk & Strike Floor",
      desc: "Worst-of-two clearinghouse buffers: max(Close + A*S - OTM, Close + B*K) protects against sudden FX/gold jumps while preventing near-zero margin on deep OTM writes.",
    },
    {
      sym: "70% Floor",
      role: "Maintenance Margin Trigger",
      desc: "Maintenance Margin = 0.70 x Required Margin. Dropping below 100% flags At Risk; dropping below 70% triggers a mandatory Margin Call.",
    },
  ];

  const greeksTable = [
    {
      sym: "Delta (Δ)",
      math: "∂V / ∂S = e^(-qT) N(d1) [Call]",
      use: "Share-equivalent directional exposure and approximate probability of expiring In-The-Money.",
    },
    {
      sym: "Gamma (Γ)",
      math: "∂²V / ∂S² = e^(-qT) φ(d1) / (S σ √T)",
      use: "Convexity: how fast Delta accelerates during a Tehran FX or global gold spike.",
    },
    {
      sym: "Theta (Θ)",
      math: "∂V / ∂t ÷ 365",
      use: "Daily time-value decay in Toman/day. Sellers earn Theta; buyers pay Theta.",
    },
    {
      sym: "Vega (ν)",
      math: "∂V / ∂σ × 0.01",
      use: "Toman price change per +1% increase in Implied Volatility.",
    },
    {
      sym: "Rho (ρ)",
      math: "∂V / ∂r × 0.01",
      use: "Toman sensitivity per +1% shift in local Akhza carry rate — unusually large in Iran because r ≈ 34%–44%.",
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Stage 1 + Stage 2 Core Formulas */}
      <section className="lg:col-span-7 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-5">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Stage 2: Black–Scholes–Merton (1973, JPE) &amp; Leland (1985, JF)
            </h2>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 num-tabular text-xs text-cyan-200 space-y-1.5">
            <div>C_BSM = S · e^(−qT) · N(d1) − K · e^(−rT) · N(d2)</div>
            <div>Leland (1985): Le = √(2/π) · k_tc / (σ √Δt) → σ_ask = σ√(1+Le), σ_bid = σ√(1−Le)</div>
          </div>

          <div className="divide-y divide-slate-800/80 mt-2">
            {greeksTable.map((g) => (
              <div key={g.sym} className="py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                <div className="sm:col-span-5">
                  <div className="font-bold text-amber-300 num-tabular">{g.sym}</div>
                  <div className="text-[11px] text-slate-400 num-tabular">{g.math}</div>
                </div>
                <div className="sm:col-span-7 text-slate-300 leading-relaxed">{g.use}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Stage 1 Reference: IME Required Margin Formula Decoded
            </h2>
          </div>

          <div className="divide-y divide-slate-800/80">
            {marginVars.map((v) => (
              <div key={v.sym} className="py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                <div className="sm:col-span-4">
                  <div className="font-bold text-cyan-300 num-tabular">{v.sym}</div>
                  <div className="text-[11px] text-slate-400">{v.role}</div>
                </div>
                <div className="sm:col-span-8 text-slate-300 leading-relaxed">{v.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Parity, Akhza YTM & Curriculum */}
      <section className="lg:col-span-5 flex flex-col gap-5">
        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Iran Parity, Akhza YTM &amp; Leland Intuition
            </h2>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 num-tabular text-xs text-slate-200 space-y-1">
            <div className="text-slate-400">1) Domestic Bullion Parity (0.1g, 995):</div>
            <div>S_parity = (XAU × FX_free / 31.1035) × 0.995 × (1 + tau) × 0.1</div>
          </div>

          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 num-tabular text-xs text-slate-200 space-y-1">
            <div className="text-slate-400">2) Akhza Zero-Coupon Yield (Par F = 100,000 T):</div>
            <div>YTM_eff = (F / P)^(365 / d) − 1 | r_cont = ln(1 + YTM_eff)</div>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            In Iran, IME bid-ask spreads and commissions mean continuous delta-hedging is impossible. <span className="text-amber-300 font-medium">Leland (1985)</span> converts discrete rebalance friction <span className="num-tabular text-slate-200">k_tc / √Δt</span> into a replication band <span className="num-tabular text-slate-200">[V(σ_bid), V(σ_ask)]</span> so you only flag true mispricings outside transaction costs.
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Curriculum Progress
          </h3>
          <ul className="text-xs text-slate-300 space-y-1.5">
            <li className="text-emerald-300 font-medium">✓ Stage 1: Iran Parity, Akhza YTM &amp; IME Margin</li>
            <li className="text-emerald-300 font-medium">✓ Stage 2: Black–Scholes–Merton (1973), Greeks &amp; Leland (1985)</li>
            <li className="text-emerald-300 font-medium">✓ Stage 3: Natenberg Strategy Builder &amp; XAU×FX Payoff Heatmap</li>
            <li className="text-emerald-300 font-medium">✓ Stage 4: Gatheral SVI Vol Surface &amp; Breeden–Litzenberger RND</li>
            <li className="text-emerald-300 font-medium">✓ Stage 5: Merton (1976) Jumps, Heston (1993) &amp; Bates (1996) SVJ</li>
            <li className="text-emerald-300 font-medium">✓ Stage 6: Bakshi–Cao–Chen (1997) Hedging &amp; Strategy Recommender</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
