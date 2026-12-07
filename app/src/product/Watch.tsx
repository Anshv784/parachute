// The live watcher for one series: SOL vs the barrier, the touch rule, the crank heartbeat.
import type { Series, Watcher } from "../chain/client";
import { CONFIRM_PRINTS, CONFIRM_SECS } from "../chain/config";
import { countdown, usd } from "../lib/format";
import { useLiveSol } from "../lib/live";
import { useNow } from "./hooks";

export function statusOf(s: Series, w: Watcher | null | undefined, now: number) {
  const st = w?.status ?? s.status;
  if (st === 1) return { key: "touched", label: s.settled ? "Touched · paid out" : "Touched · paying out", cls: "pill-neg" };
  if (st === 2) return { key: "expired", label: "Expired", cls: "" };
  if (w && w.belowPrints > 0) return { key: "barrier", label: `At barrier · ${w.belowPrints}/${CONFIRM_PRINTS} prints`, cls: "pill-warn" };
  if (now >= s.expiry) return { key: "ending", label: "Settling", cls: "" };
  return { key: "live", label: "Watching", cls: "pill-live" };
}

export function WatchBar({ s, w, compact }: { s: Series; w: Watcher | null | undefined; compact?: boolean }) {
  const live = useLiveSol();
  const now = useNow();
  const spot = w && w.status !== 0 ? w.lastPrice : live.price || w?.lastPrice || s.spotOpen;
  const st = statusOf(s, w, now);
  // bar: 0 = barrier, 1 = open spot (or higher)
  const frac = Math.max(0, Math.min(1, (spot - s.barrier) / (s.spotOpen - s.barrier)));
  const dist = ((spot - s.barrier) / spot) * 100;
  return (
    <div className={`watch ${compact ? "watch-compact" : ""} watch-${st.key}`}>
      <div className="watch-top">
        <span className={`pill ${st.cls}`}>
          {st.key === "live" && <span className="pulse" />}
          {st.label}
        </span>
        <span className="muted small mono">{st.key === "live" || st.key === "barrier" ? `ends in ${countdown(s.expiry - now)}` : ""}</span>
      </div>
      <div className="watch-track" aria-label={`SOL ${dist.toFixed(2)}% above the barrier`}>
        <div className="watch-fill" style={{ width: `${frac * 100}%` }} />
        <span className="watch-bar-label mono">barrier {usd(s.barrier)}</span>
      </div>
      <div className="watch-nums mono">
        <span>SOL {usd(spot, 3)}</span>
        <span className={dist < 1 ? "neg" : "muted"}>{st.key === "touched" ? `touched at ${usd(w?.touchPrice ?? s.touchPrice, 3)}` : `${dist.toFixed(2)}% above`}</span>
      </div>
      {!compact && w && (
        <div className="watch-meta mono">
          <span>{Number(w.crankRuns).toLocaleString()} price checks</span>
          <span>{Number(w.prints).toLocaleString()} prints hashed</span>
          <span>low {usd(w.low, 3)}</span>
          <span>rule: ≤ barrier {CONFIRM_SECS}s · {CONFIRM_PRINTS}+ prints</span>
        </div>
      )}
    </div>
  );
}
