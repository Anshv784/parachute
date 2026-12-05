export const usd = (v: number, d = 2) => (v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const usdc = (v: bigint, d = 2) => usd(Number(v) / 1e6, d);
export const usdShort = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : usd(v, 0));
export const pct = (bps: number, d = 1) => `${(bps / 100).toFixed(d)}%`;
export const toUnits = (v: number) => BigInt(Math.round(v * 1e6));
export const short = (s: string, n = 4) => (s.length > 2 * n + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);
export function countdown(secs: number) {
  if (secs <= 0) return "ended";
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), s = Math.floor(secs % 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}
export const explorer = (sig: string, cluster: string, er = false) =>
  er ? `https://explorer.solana.com/tx/${sig}?cluster=custom&customUrl=${encodeURIComponent("https://devnet-as.magicblock.app")}` : `https://explorer.solana.com/tx/${sig}?cluster=${cluster}`;
export const addrLink = (a: string, cluster: string) => `https://explorer.solana.com/address/${a}?cluster=${cluster}`;
