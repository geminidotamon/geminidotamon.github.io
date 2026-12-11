"use client";

import React from "react";
import { RefreshCw, Radio, Coins, TrendingUp, Activity, ShieldCheck } from "lucide-react";
import { MarketFeedResponse, ParityResult } from "@/lib/types";
import { formatToman, formatSignedPct } from "@/lib/format";
import { SourceCircleLink } from "@/components/SourceCircleLink";

interface Props {
  feed: MarketFeedResponse;
  parity: ParityResult | null;
  onRefreshLive: () => void;
  refreshing: boolean;
}

export function MacroRibbon({
  feed,
  parity,
  onRefreshLive,
  refreshing,
}: Props) {
  const bubblePct = parity?.bubble_pct ?? 0;
  const bubbleColor =
    Math.abs(bubblePct) < 1.0
      ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
      : bubblePct > 0
      ? "text-amber-300 border-amber-500/30 bg-amber-500/10"
      : "text-cyan-300 border-cyan-500/30 bg-cyan-500/10";

  const spotVsPrevPct =
    ((feed.macro.spot_goldbar_toman - feed.goldbar_prev_toman) /
      feed.goldbar_prev_toman) *
    100;

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-[1440px] mx-auto px-4 py-3 flex flex-col gap-3">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-amber-500/20">
              Au
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-100">
                  ZAR-OPTIX
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  COMPLETE • STAGES 1–6
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
                  LIVE • TOMAN
                </span>
              </div>
              <p className="text-xs text-slate-400">
                IME Gold Bullion Options (0.1g GoldBar CD • European) — Quant Decision &amp; Strategy Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline text-[11px] text-slate-500 num-tabular">
              Updated: {feed.timestamp_tehran}
            </span>
            <button
              type="button"
              onClick={onRefreshLive}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-400" : ""}`} />
              {refreshing ? "Syncing Live..." : "Sync Live Feeds"}
            </button>
          </div>
        </div>

        {/* Macro KPI Strip — every variable card has a small circle source button at bottom-right */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="relative rounded-xl bg-slate-900/70 border border-slate-800/90 px-3 py-2.5 pr-7">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>IME GoldBar (0.1g)</span>
              <Coins className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="num-tabular text-sm font-bold text-slate-100">
                {formatToman(feed.macro.spot_goldbar_toman)}
              </span>
              <span className="num-tabular text-[11px] font-medium text-emerald-400">
                {formatSignedPct(spotVsPrevPct)}
              </span>
            </div>
            <SourceCircleLink
              href={feed.source_urls.ime_goldbar || "https://cdn.ime.co.ir/"}
              label="IME GoldBar Board"
            />
          </div>

          <div className="relative rounded-xl bg-slate-900/70 border border-slate-800/90 px-3 py-2.5 pr-7">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Fair Parity (0.1g)</span>
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="mt-1 num-tabular text-sm font-bold text-cyan-200">
              {parity ? formatToman(parity.parity_contract_toman) : "—"}
            </div>
            <SourceCircleLink
              href={feed.source_urls.fair_parity || "https://www.ime.co.ir/GoldBullionOptions.html"}
              label="IME Gold Bullion Options Spec"
            />
          </div>

          <div className="relative rounded-xl bg-slate-900/70 border border-slate-800/90 px-3 py-2.5 pr-7">
            <div className="text-[11px] text-slate-400">Domestic Bubble b(t)</div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className={`num-tabular text-xs font-semibold px-2 py-0.5 rounded-md border ${bubbleColor}`}>
                {parity ? formatSignedPct(parity.bubble_pct) : "—"}
              </span>
              <span className="num-tabular text-[11px] text-slate-400 truncate">
                {parity ? formatToman(parity.bubble_toman, true) : ""}
              </span>
            </div>
            <SourceCircleLink
              href={feed.source_urls.bubble || "https://www.tgju.org/gold-chart"}
              label="TGJU Gold Parity Chart"
            />
          </div>

          <div className="relative rounded-xl bg-slate-900/70 border border-slate-800/90 px-3 py-2.5 pr-7">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Global XAU / USD</span>
              <TrendingUp className="w-3.5 h-3.5 text-amber-300" />
            </div>
            <div className="mt-1 num-tabular text-sm font-bold text-slate-100">
              ${feed.macro.xau_usd.toLocaleString("en-US")}/oz
            </div>
            <SourceCircleLink
              href={feed.source_urls.xau_usd || "https://www.kitco.com/charts/gold"}
              label="Kitco Global Gold Spot"
            />
          </div>

          <div className="relative rounded-xl bg-slate-900/70 border border-slate-800/90 px-3 py-2.5 pr-7">
            <div className="text-[11px] text-slate-400">Free USD vs Implied FX</div>
            <div className="mt-1 flex items-baseline gap-1.5 num-tabular text-xs">
              <span className="font-bold text-slate-100">
                {formatToman(feed.macro.usd_toman_free)}
              </span>
              {parity && (
                <span className="text-slate-400 text-[11px]">
                  / Imp {formatToman(parity.implied_fx_toman, true)}
                </span>
              )}
            </div>
            <SourceCircleLink
              href={feed.source_urls.usd_toman_free || "https://www.tgju.org/profile/price_dollar_rl"}
              label="TGJU Free USD Rate"
            />
          </div>

          <div className="relative rounded-xl bg-slate-900/70 border border-slate-800/90 px-3 py-2.5 pr-7">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Akhza YTM / Deposit</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="mt-1 num-tabular text-sm font-bold text-emerald-300">
              {feed.macro.akhza_ytm_pct.toFixed(2)}%{" "}
              <span className="text-xs font-normal text-slate-400">
                / {feed.macro.bank_deposit_pct.toFixed(1)}%
              </span>
            </div>
            <SourceCircleLink
              href={feed.source_urls.akhza_ytm || "https://www.tsetmc.com/"}
              label="TSETMC Islamic Treasury Bills (Akhza)"
            />
          </div>
        </div>
      </div>
    </header>
  );
}
