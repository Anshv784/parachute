import { touchFairBps } from "../lib/math";
import { useLiveSol } from "../lib/live";
import { useApp } from "./store";
import { IS_MAINNET } from "../chain/config";
import { usdShort } from "../lib/format";

/** A slow tape of live state: SOL, every market's odds, perp open interest, the crank. */
export function Ticker() {
  const live = useLiveSol();
  const series = useApp((s) => s.series);
  const perp = useApp((s) => s.perp);
  const now = Date.now() / 1000;
  const open = series.filter((s) => !s.settled && s.expiry > now).sort((a, b) => a.dropBps - b.dropBps);
  const items: { k: string; v: string; tone?: string }[] = [
    ...(IS_MAINNET ? [] : [{ k: "NETWORK", v: "devnet · test USDC", tone: "warn" }]),
    { k: "SOL", v: live.price ? `$${live.price.toFixed(3)}` : "—" },
    ...open.map((s) => {
      const f = live.price ? touchFairBps(live.price, s.barrier, s.volBps, s.expiry - now) / 100 : 0;
      return { k: `SOL −${s.dropBps / 100}% · $${s.barrier.toFixed(2)}`, v: `${f.toFixed(1)}% YES`, tone: "neg" };
    }),
    { k: "SOL-PERP OI", v: perp ? `${usdShort(Number(perp.oiLong) / 1e6)} long / ${usdShort(Number(perp.oiShort) / 1e6)} short` : "—" },
    { k: "ORACLE", v: `Pyth · ${live.latencyMs || "—"} ms` },
  ];
  const row = items.map((it, i) => (
    <span key={i} className="tk-item">
      <span className="tk-k">{it.k}</span>
      <b className={it.tone ?? ""}>{it.v}</b>
    </span>
  ));
  return (
    <div className="ticker" aria-hidden>
      <div className="tk-track">
        {row}
      </div>
    </div>
  );
}
