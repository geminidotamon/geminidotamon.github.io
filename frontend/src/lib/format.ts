export function formatToman(valueToman: number, compact = false): string {
  if (compact) {
    const abs = Math.abs(valueToman);
    if (abs >= 1_000_000_000) {
      return `${(valueToman / 1_000_000_000).toFixed(2)}B T`;
    }
    if (abs >= 1_000_000) {
      return `${(valueToman / 1_000_000).toFixed(2)}M T`;
    }
    if (abs >= 1_000) {
      return `${(valueToman / 1_000).toFixed(1)}K T`;
    }
  }

  return `${Math.round(valueToman).toLocaleString("en-US")} T`;
}

export function formatSignedPct(val: number, decimals = 2): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(decimals)}%`;
}
