// The stats bar every terminal page opens with: title, one big number, then key stats.
import type { ReactNode } from "react";

export function TermBar({ icon, title, sub, big, bigLabel, stats }: { icon?: ReactNode; title: string; sub: ReactNode; big: ReactNode; bigLabel?: string; stats: { k: string; v: ReactNode }[] }) {
  return (
    <div className="mbar">
      <div className="mbar-sym">
        {icon}
        <div>
          <b>{title}</b>
          <small className="muted">{sub}</small>
        </div>
      </div>
      <div className="mbar-big">
        {bigLabel && <small className="muted">{bigLabel}</small>}
        <div className="mbar-px mono">{big}</div>
      </div>
      <div className="mbar-stats">
        {stats.map((s) => (
          <div key={s.k} className="mstat">
            <small className="muted">{s.k}</small>
            <span className="mono">{s.v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
