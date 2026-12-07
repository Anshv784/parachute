// A payout card to share: what SOL did, what you paid, what you got, how fast. Renders as DOM
// and as a PNG (canvas) for download; "Share on X" opens a prefilled post with the receipt link.
import { useState } from "react";

export interface ShareData { seriesId: bigint; dropBps: number; touchPrice: number; touchTs: number; confirmSecs: number; payout?: number; premium?: number }

const money = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const drop = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 2 : 0)}%`;

function headline(d: ShareData) {
  return d.payout ? `+${money(d.payout)}` : "YES paid";
}
function sub(d: ShareData) {
  return d.payout && d.premium ? `${(d.payout / d.premium).toFixed(1)}× on a ${money(d.premium)} crash bet` : "$1 for every $1 of YES";
}

function draw(d: ShareData) {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 630;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, 0, 630);
  bg.addColorStop(0, "#0b1d3d");
  bg.addColorStop(1, "#060b14");
  g.fillStyle = bg;
  g.fillRect(0, 0, 1200, 630);
  g.strokeStyle = "rgba(255,255,255,0.08)";
  g.strokeRect(24, 24, 1152, 582);
  g.fillStyle = "#ff5b24";
  g.fillRect(64, 64, 10, 44);
  g.fillStyle = "#e6ebf2";
  g.font = "700 34px Figtree, system-ui, sans-serif";
  g.fillText("Parachute", 92, 98);
  g.fillStyle = "#8b95a5";
  g.font = "500 26px 'JetBrains Mono', monospace";
  g.fillText(`SOL touched −${drop(d.dropBps)} · ${money(d.touchPrice)}`, 64, 200);
  g.fillStyle = "#3ed69a";
  g.font = "800 150px Figtree, system-ui, sans-serif";
  g.fillText(headline(d), 58, 360);
  g.fillStyle = "#e6ebf2";
  g.font = "500 34px Figtree, system-ui, sans-serif";
  g.fillText(sub(d), 64, 430);
  g.fillStyle = "#8b95a5";
  g.font = "500 24px 'JetBrains Mono', monospace";
  g.fillText(`confirmed in ${d.confirmSecs}s · 2s at the line · every price on a public receipt`, 64, 540);
  g.fillText(`market #${d.seriesId} · ${new Date(d.touchTs * 1000).toUTCString().slice(5, 22)} UTC`, 64, 576);
  return c;
}

export function ShareCard({ d }: { d: ShareData }) {
  const [busy, setBusy] = useState(false);
  const receipt = `${location.origin}/app/proof/${d.seriesId}`;
  const text = d.payout
    ? `SOL dumped ${drop(d.dropBps)} and Parachute paid me ${money(d.payout)}${d.premium ? ` on a ${money(d.premium)} bet` : ""}, confirmed in ${d.confirmSecs}s. Receipt:`
    : `SOL touched −${drop(d.dropBps)} and the Parachute crash market paid YES in ${d.confirmSecs}s. Receipt:`;
  return (
    <div className="share">
      <div className="share-card">
        <div className="share-top"><span className="share-mark" />Parachute <small className="mono">market #{d.seriesId.toString()}</small></div>
        <p className="share-what mono">SOL touched −{drop(d.dropBps)} · {money(d.touchPrice)}</p>
        <b className="share-big">{headline(d)}</b>
        <p className="share-sub">{sub(d)}</p>
        <p className="share-foot mono">confirmed in {d.confirmSecs}s · 2s at the line · every price on a public receipt</p>
      </div>
      <div className="share-btns">
        <a className="btn btn-sm" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(receipt)}`} target="_blank" rel="noreferrer">
          Share on X
        </a>
        <button
          className="btn btn-sm btn-outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await document.fonts?.ready;
            const a = document.createElement("a");
            a.href = draw(d).toDataURL("image/png");
            a.download = `parachute-${d.seriesId}.png`;
            a.click();
            setBusy(false);
          }}
        >
          Download image
        </button>
        <button className="btn btn-sm btn-outline" onClick={() => navigator.clipboard.writeText(receipt)}>
          Copy receipt link
        </button>
      </div>
    </div>
  );
}
