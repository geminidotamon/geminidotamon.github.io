"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";

interface Props {
  href: string;
  label: string;
}

export function SourceCircleLink({ href, label }: Props) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open source website: ${label} (${href})`}
      aria-label={`Open source website for ${label}`}
      onClick={(e) => e.stopPropagation()}
      className="absolute bottom-2 right-2 w-4 h-4 rounded-full bg-slate-800/90 hover:bg-amber-500 text-slate-400 hover:text-slate-950 border border-slate-700/80 hover:border-amber-400 flex items-center justify-center transition shadow-sm"
    >
      <ArrowUpRight className="w-2.5 h-2.5" strokeWidth={2.5} />
    </a>
  );
}
