import { ASSETS } from "../chain/config";
import type { Series, Watcher } from "../chain/client";
import { seriesPda, watcherPda } from "../chain/client";
import { CLUSTER, CONFIRM_PRINTS, CONFIRM_SECS } from "../chain/config";
import { addrLink, countdown, usd, usdc } from "../lib/format";
import { link, navigate } from "../lib/router";
import { useState } from "react";
import { TermBar } from "./TermBar";
import { useApp } from "./store";
import { useNow } from "./hooks";
import { WatchBar, statusOf } from "./Watch";
import { ShareCard } from "../ui/ShareCard";

export default function Proof({ path }: { path: string }) {
  const series = useApp((s) => s.series);
  const watchers = useApp((s) => s.watchers);
  const id = path.split("/")[3];
  const now = useNow();
  if (id !== undefined && id !== "") {
    const s = series.find((x) => x.id.toString() === id);
    return s ? <Receipt s={s} w={watchers[id]} /> : <div className="center-empty muted">Loading series #{id}…</div>;
  }
  return <ReceiptList />;
}

function ReceiptList() {
  const series = useApp((s) => s.series);
  const watchers = useApp((s) => s.watchers);
  const now = useNow();
  const [tab, setTab] = useState(0);
  const all = [...series].sort((a, b) => Number(b.id - a.id));
  const stat = (s: Series) => watchers[s.id.toString()]?.status ?? s.status;
  const yes = all.filter((s) => stat(s) === 1), no = all.filter((s) => stat(s) === 2), liveL = all.filter((s) => stat(s) === 0);
  const list = [all, yes, no, liveL][tab];
  const prints = all.reduce((a, s) => a + Number(watchers[s.id.toString()]?.prints ?? s.prints), 0);
  return (
    <div className="term">
      <TermBar
        icon={<span className="rc-ic">✓</span>}
        title="Receipts"
        sub={`YES needs ${CONFIRM_SECS}s at or below the line across ${CONFIRM_PRINTS}+ prices, confirmed by two Pyth feeds`}
        bigLabel="Markets"
        big={all.length}
        stats={[
          { k: "Touched · YES won", v: <span className="neg">{yes.length}</span> },
          { k: "Expired · NO won", v: no.length },
          { k: "Live now", v: <span className="pos">{liveL.length}</span> },
          { k: "Prices hashed", v: prints.toLocaleString() },
        ]}
      />
      <section className="tp tp-full">
        <div className="tp-tabs">
          {["All", "Touched", "Expired", "Live"].map((t, i) => (
            <button key={t} className={tab === i ? "on" : ""} onClick={() => setTab(i)}>
              {t} <span className="tp-count">{[all, yes, no, liveL][i].length}</span>
            </button>
          ))}
          <span className="tp-tabs-r mono">every price sha256-chained · committed to Solana</span>
        </div>
        <div className="tp-body">
          <table className="mf-table rc-table">
            <thead>
              <tr><th>Market</th><th>Line</th><th>Opened at</th><th>Status</th><th>Low seen</th><th>Prices hashed</th><th>YES sold</th><th>Resolved</th><th /></tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const w = watchers[s.id.toString()];
                const st = statusOf(s, w, now);
                return (
                  <tr key={s.id.toString()} onClick={() => navigate(`/app/proof/${s.id}`)}>
                    <td>
                      <span className="rc-mk"><img src={ASSETS[s.asset].icon} alt="" /><b>#{s.id.toString()}</b> <span className="muted">{ASSETS[s.asset].sym} −{s.dropBps / 100}%</span></span>
                    </td>
                    <td className="mono warn">{usd(s.barrier, s.barrier > 1000 ? 0 : 2)}</td>
                    <td className="mono muted">{usd(s.spotOpen, s.spotOpen > 1000 ? 0 : 2)}</td>
                    <td><span className={`pill ${st.cls}`}>{st.label}</span></td>
                    <td className="mono">{usd((w?.low ?? s.low) || s.spotOpen, s.barrier > 1000 ? 0 : 3)}</td>
                    <td className="mono muted">{Number(w?.prints ?? s.prints).toLocaleString()}</td>
                    <td className="mono">{usdc(w?.soldCover ?? s.soldCover, 0)}</td>
                    <td className="mono muted">{s.settled ? new Date(s.settledAt * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : `ends in ${countdown(s.expiry - now)}`}</td>
                    <td className="rc-go">receipt →</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!list.length && <p className="tp-empty">Nothing here yet.</p>}
        </div>
      </section>
    </div>
  );
}

