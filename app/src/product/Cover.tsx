import { useEffect, useMemo, useState } from "react";
import { Logo } from "../ui/Logo";
import type { Series } from "../chain/client";
import { SALES_CLOSE_SECS } from "../chain/config";
import { coverFor, premiumFor, quoteBps, touchFairBps } from "../lib/math";
import { countdown, short, toUnits, usd, usdc } from "../lib/format";
import { useLiveSol } from "../lib/live";
import { link } from "../lib/router";
import { bagStats, DEFAULT_BETA, knownTokens, scanWallet, type Holding } from "./bag";
import { buyCover, type Step } from "./actions";
import { openConnect, setPrefill, spendable, useApp } from "./store";
import { navigate } from "../lib/router";
import { SIDE_SHORT, liqPrice } from "../chain/client";
import { useNow } from "./hooks";
import { WatchBar } from "./Watch";
import { Steps } from "./Steps";
import { TermBar } from "./TermBar";

export default function Cover() {
  const wallet = useApp((s) => s.wallet);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanErr, setScanErr] = useState("");
  const [scanned, setScanned] = useState("");
  const [addr, setAddr] = useState("");

  async function scan(a: string) {
    setScanning(true);
    setScanErr("");
    try {
      const h = await scanWallet(a.trim());
      setHoldings(h);
      setScanned(a.trim());
      if (!h.length) setScanErr("This wallet holds no priced tokens on mainnet. Try a sample bag, or add your bag by hand.");
    } catch (e: any) {
      setScanErr(/Invalid public key|Non-base58/i.test(e?.message ?? "") ? "That isn't a Solana address." : "Couldn't read that wallet right now. Add your bag by hand below.");
    } finally {
      setScanning(false);
    }
  }
  useEffect(() => {
    if (wallet && !scanned) scan(wallet.publicKey.toBase58());
  }, [wallet]);

  return (
    <div className="term cover-term">
      <CoverBar holdings={holdings} />
      <div className="cover-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>1 · Your bag</h2>
            {scanned && <span className="muted small mono">mainnet · {short(scanned)}</span>}
          </div>
          <form
            className="scan"
            onSubmit={(e) => {
              e.preventDefault();
              if (addr) scan(addr);
            }}
          >
            <input placeholder="Scan any wallet address (read-only)" value={addr} onChange={(e) => setAddr(e.target.value)} spellCheck={false} />
            <button className="btn btn-quiet btn-sm" disabled={!addr || scanning}>
              {scanning ? "Scanning…" : "Scan"}
            </button>
          </form>
          {!wallet && !scanned && (
            <p className="hint">
              <button className="linkish" onClick={() => openConnect()}>
                Connect a wallet
              </button>{" "}
              and we'll read your holdings, or paste any address above.
            </p>
          )}
          {scanErr && <p className="hint warn">{scanErr}</p>}
          {!holdings.length && !scanning && (
            <button className="btn btn-quiet btn-sm sample" onClick={() => setHoldings(sampleBag())}>
              Try a sample bag: $3k WIF · $1.5k BONK · $800 FARTCOIN
            </button>
          )}
          <Holdings holdings={holdings} setHoldings={setHoldings} loading={scanning} />
          <AddManual onAdd={(h) => setHoldings((x) => [...x, h])} />
          <div className="ml-how cv-how">
            <b>How bag cover works</b>
            <ol>
              <li>We measure how hard each token falls when SOL falls (its beta, from a year of prices).</li>
              <li>That tells us how much SOL your bag really moves like.</li>
              <li>Pick a floor: −10%, −20% or −30% on SOL. We size YES to replace what your bag would lose there.</li>
              <li>If SOL touches the line, the payout lands in your balance within seconds. Sell it back any time before.</li>
            </ol>
          </div>
        </section>
        <Desk holdings={holdings} />
      </div>
    </div>
  );
}

function CoverBar({ holdings }: { holdings: Holding[] }) {
  const series = useApp((s) => s.series);
  const live = useLiveSol();
  const now = useNow();
  const st = bagStats(holdings);
  const open = series.filter((x) => x.asset === 0 && !x.settled && x.expiry > now);
  return (
    <TermBar
      icon={<Logo size={34} />}
      title="Bag cover"
      sub="Crash-market YES sized to your memecoins. If SOL touches your line, you're paid"
      bigLabel="SOL"
      big={live.price ? live.price.toFixed(3) : "—"}
      stats={[
        { k: "Bag value", v: holdings.length ? usd(st.value, 0) : "—" },
        { k: "Bag beta", v: holdings.length ? `${st.beta.toFixed(2)}×` : "—" },
        { k: "Moves like", v: holdings.length ? `${usd(st.exposure, 0)} SOL` : "—" },
        { k: "SOL lines open", v: open.length },
        { k: "Pays out", v: "2s at the line · 5+ prices" },
      ]}
    />
  );
}

function sampleBag(): Holding[] {
  const pick = (sym: string, value: number) => {
    const t = knownTokens().find((x) => x.symbol === sym)!;
    return { mint: t.mint, symbol: t.symbol, name: t.name, image: t.image, amount: 0, price: 0, value, beta: t.beta, measured: true, include: true };
  };
  return [pick("WIF", 3000), pick("BONK", 1500), pick("FARTCOIN", 800)];
}

function Holdings({ holdings, setHoldings, loading }: { holdings: Holding[]; setHoldings: (f: (h: Holding[]) => Holding[]) => void; loading: boolean }) {
  const st = bagStats(holdings);
  if (loading && !holdings.length)
    return (
      <div className="hold-list">
        {[0, 1, 2].map((i) => (
          <div className="hold skeleton" key={i} />
        ))}
      </div>
    );
  if (!holdings.length) return null;
  return (
    <>
      <div className="hold-list">
        {holdings.map((h, i) => (
          <label className={`hold ${h.include ? "" : "off"}`} key={h.mint + i}>
            <input type="checkbox" checked={h.include} onChange={() => setHoldings((x) => x.map((y, j) => (j === i ? { ...y, include: !y.include } : y)))} />
            {h.image ? <img src={h.image} alt="" width={28} height={28} /> : <span className="tok-ph">{h.symbol[0]}</span>}
            <span className="hold-name">
              <b>{h.symbol}</b>
              <small className="muted">{h.amount > 0 ? h.amount.toLocaleString("en-US", { maximumFractionDigits: h.amount < 10 ? 3 : 0 }) : h.name}</small>
            </span>
            <span className={`beta ${h.measured ? "" : "est"}`} title={h.measured ? "Measured against SOL over the last year" : `No history yet: estimated at ${DEFAULT_BETA}`}>
              β {h.beta.toFixed(2)}
              {!h.measured && " est."}
            </span>
            <span className="mono hold-val">{usd(h.value, 0)}</span>
          </label>
        ))}
      </div>
      <div className="bag-sum">
        <div>
          <span className="muted small">Bag value</span>
          <b className="mono">{usd(st.value, 0)}</b>
        </div>
        <div>
          <span className="muted small">Bag beta</span>
          <b className="mono">{st.beta.toFixed(2)}×</b>
        </div>
        <div>
          <span className="muted small">Moves like</span>
          <b className="mono">{usd(st.exposure, 0)} of SOL</b>
        </div>
      </div>
    </>
  );
}

function AddManual({ onAdd }: { onAdd: (h: Holding) => void }) {
  const toks = knownTokens();
  const [open, setOpen] = useState(false);
  const [sym, setSym] = useState(toks[1]?.symbol ?? "SOL");
  const [val, setVal] = useState("1000");
  if (!open)
    return (
      <button className="linkish add" onClick={() => setOpen(true)}>
        + Add a holding by hand
      </button>
    );
  return (
    <form
      className="manual"
      onSubmit={(e) => {
        e.preventDefault();
        const t = toks.find((x) => x.symbol === sym)!;
        const v = +val;
        if (!(v > 0)) return;
        onAdd({ mint: t.mint, symbol: t.symbol, name: t.name, image: t.image, amount: 0, price: 0, value: v, beta: t.beta, measured: true, include: true });
        setOpen(false);
      }}
    >
      <select value={sym} onChange={(e) => setSym(e.target.value)}>
        {toks.map((t) => (
          <option key={t.symbol}>{t.symbol}</option>
        ))}
      </select>
      <div className="usd-in">
        <span>$</span>
        <input inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value.replace(/[^\d.]/g, ""))} />
      </div>
      <button className="btn btn-quiet btn-sm">Add</button>
    </form>
  );
}

function Desk({ holdings }: { holdings: Holding[] }) {
  const series = useApp((s) => s.series);
  const watchers = useApp((s) => s.watchers);
  const loaded = useApp((s) => s.loaded);
  const live = useLiveSol();
  const now = useNow();
  const open = useMemo(() => series.filter((s) => s.asset === 0 && !s.settled && s.expiry - SALES_CLOSE_SECS > now && (watchers[s.id.toString()]?.status ?? 0) === 0).sort((a, b) => Number(b.dropBps >= 500) - Number(a.dropBps >= 500) || a.dropBps - b.dropBps || a.expiry - b.expiry), [series, watchers, Math.floor(now / 10)]);
  const [pick, setPick] = useState<bigint | null>(null);
  // default to the −20% "crash" floor when it's on sale
  const sel = open.find((s) => s.id === pick) ?? open.find((s) => s.dropBps === 2000) ?? open[0];
  const st = bagStats(holdings);
  const suggested = sel ? coverFor(st.value, st.beta, sel.dropBps) : 0;
  const [scale, setScale] = useState(100);
  const cover = Math.max(0, Math.round((suggested * scale) / 100));

  return (
    <section className="panel desk">
      <div className="panel-head">
        <h2>2 · Your floor</h2>
        <a href="/app/proof" onClick={(e) => link(e, "/app/proof")} className="muted small">
          how payouts are decided →
        </a>
      </div>
      {!loaded ? (
        <div className="series-list">
          <div className="series skeleton" />
          <div className="series skeleton" />
        </div>
      ) : !open.length ? (
        <div className="empty">
          <b>No cover on sale right this second.</b>
          <p className="muted small">New weekly series open regularly. Check the receipts page for live and past series.</p>
        </div>
      ) : (
        <div className="series-list" role="radiogroup">
          {open.map((s) => (
            <SeriesOption key={s.id.toString()} s={s} on={sel?.id === s.id} onPick={() => setPick(s.id)} spot={live.price} now={now} />
          ))}
        </div>
      )}
      {sel && <WatchBar s={sel} w={watchers[sel.id.toString()]} compact />}
      {sel && <Checkout s={sel} cover={cover} suggested={suggested} scale={scale} setScale={setScale} bagValue={st.value} beta={st.beta} spot={live.price} now={now} />}
      {sel && st.exposure > 0 && <PerpAlt exposure={st.exposure} s={sel} spot={live.price} premiumPerUsd={quoteFor(sel, live.price, now)} cover={cover} />}
    </section>
  );
}

/** The other way to hedge: short SOL-PERP sized to the bag's SOL exposure. */
function PerpAlt({ exposure, s, spot, premiumPerUsd, cover }: { exposure: number; s: Series; spot: number; premiumPerUsd: number | null; cover: number }) {
  const lev = 3;
  const size = Math.round(exposure);
  const coll = Math.ceil(size / lev);
  const liq = spot ? liqPrice(SIDE_SHORT, spot, size, coll) : 0;
  const drop = s.dropBps / 10_000;
  return (
    <div className="perp-alt">
      <div className="pa-head">
        <b>Or hedge with a perp</b>
        <span className="muted small">same pool</span>
      </div>
      <div className="pa-cols">
        <div>
          <small className="muted">Parachute (above)</small>
          <span>Pays <b className="pos">{usd(cover, 0)}</b> if SOL touches −{s.dropBps / 100}%</span>
          <span className="muted small">Costs {premiumPerUsd == null ? "—" : usd((cover * premiumPerUsd) / 10_000, 2)}, once. Nothing else to lose.</span>
        </div>
        <div>
          <small className="muted">Short {usd(size, 0)} SOL-PERP · {lev}x</small>
          <span>Gains <b className="pos">{usd(size * drop, 0)}</b> if SOL falls {s.dropBps / 100}%</span>
          <span className="muted small">{usd(coll, 0)} margin. Gives back your bag's rally; liquidated if SOL reaches {liq ? usd(liq, 2) : "—"}.</span>
        </div>
      </div>
      <button
        className="btn btn-ghost btn-sm"
        onClick={() => {
          setPrefill({ side: SIDE_SHORT, size, collateral: coll });
          navigate("/app/trade");
        }}
      >
        Set up the short →
      </button>
    </div>
  );
}

