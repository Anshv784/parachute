import { useEffect, useRef, useState } from "react";
import { BuiltOn } from "../ui/BuiltOn";
import { Keypair, PublicKey } from "@solana/web3.js";
import Lenis from "lenis";
import { ParachuteClient, keypairWallet, perpVaultPda, seriesPda, type Series, type Trade } from "../chain/client";
import { Wordmark } from "../ui/Logo";
import { useLiveSol } from "../lib/live";
import { link } from "../lib/router";
import { touchFairBps } from "../lib/math";
import { usd } from "../lib/format";
import betas from "../data/betas.json";
import { Scene, type Stage } from "./Scene";
import { COINS } from "./coinList";
import { Clouds } from "./Clouds";
import { crashRate, useCrashRate } from "../lib/history";
import "./landing.css";

const BARRIERS = [1000, 2000, 3000];
const WEEK = 7 * 86_400;
const VOL = { 1000: 7000, 2000: 8500, 3000: 10000 } as Record<number, number>; // fatter tails deeper out

type Tok = (typeof betas.tokens)[number];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Where the parachute sits in each act: opposite the copy. */
const SIDES = [3, 3, -2.6, 3];
const reader = new ParachuteClient(keypairWallet(Keypair.generate()));

export default function Landing() {
  const stage = useRef<Stage>({ deploy: 0, line: 0, pay: 0, mx: 0, my: 0, side: 3 });
  const acts = useRef<(HTMLElement | null)[]>([]);
  const printed = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [drawing, setDrawing] = useState(true);

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // lerp-based smoothing: follows the wheel closely instead of gliding on after it
    const lenis = new Lenis({ lerp: reduced ? 1 : 0.14, smoothWheel: !reduced, wheelMultiplier: 1 });
    let raf = 0;
    let drawingNow = true;
    const target = { mx: 0, my: 0 };
    const onMove = (e: PointerEvent) => {
      target.mx = (e.clientX / innerWidth) * 2 - 1;
      target.my = -((e.clientY / innerHeight) * 2 - 1);
    };
    addEventListener("pointermove", onMove);
    const tick = (time: number) => {
      lenis.raf(time);
      const vh = innerHeight;
      const rects = acts.current.map((el) => el?.getBoundingClientRect());
      const prog = rects.map((r) => (r ? clamp01(-r.top / Math.max(1, r.height - vh)) : 0));
      const s = stage.current;
      s.deploy = clamp01(prog[0] * 0.16 + prog[1] * 1.05);
      s.line = prog[2];
      s.pay = prog[3] * 1.15;
      const mid = rects.findIndex((r) => r && r.top <= vh * 0.5 && r.bottom > vh * 0.5);
      const which = mid < 0 ? 3 : mid;
      s.side = innerWidth < 960 ? 0 : SIDES[which];
      s.mx += (target.mx - s.mx) * 0.05;
      s.my += (target.my - s.my) * 0.05;
      document.querySelector(".chrome")?.classList.toggle("scrolled", scrollY > 30);
      if (printed.current && layer.current) {
        const o = clamp01(printed.current.getBoundingClientRect().top / vh);
        layer.current.style.opacity = String(o);
        const want = o > 0.01;
        if (want !== drawingNow) {
          drawingNow = want;
          setDrawing(want);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const jump = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest("a[href^='#']") as HTMLAnchorElement | null;
      const el = a && document.querySelector(a.getAttribute("href")!);
      if (el) {
        e.preventDefault();
        lenis.scrollTo(el as HTMLElement, { offset: -70 });
      }
    };
    document.addEventListener("click", jump);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("click", jump);
      lenis.destroy();
    };
  }, []);

  return (
    <div className="landing">
      <div className="sky" aria-hidden>
        <Clouds />
      </div>
      <div className="scene-layer" ref={layer} aria-hidden>
        <Scene stage={stage} active={drawing} />
      </div>
      <Chrome />

      <section className="act act-1" ref={(el) => (acts.current[0] = el)}>
        <div className="act-screen">
          <div className="copy left hero-copy">
            <HeroLive />
            <h1 className="mega">
              Memecoins
              <br />
              fall fast.
            </h1>
            <p className="lede">When SOL dumps, your memecoins dump harder. Parachute lets you trade the crash instead of riding it.</p>
            <ul className="hero-points">
              <li>
                <b>Crash markets</b>
                <span>YES pays the second SOL, BTC or ETH touches its line</span>
              </li>
              <li>
                <b>SOL-PERP</b>
                <span>Long or short SOL up to 20×</span>
              </li>
              <li>
                <b>Long + parachute</b>
                <span>A long that pays your margin back in a crash</span>
              </li>
            </ul>
            <div className="cta-row">
              <a className="btn btn-lg" href="/app/markets" onClick={(e) => link(e, "/app/markets")}>
                Trade crash markets
              </a>
              <a className="btn btn-lg btn-ghost" href="/app/trade" onClick={(e) => link(e, "/app/trade")}>
                Trade SOL-PERP
              </a>
            </div>
          </div>
          <MemeTape />
        </div>
      </section>

      <section className="act act-2" ref={(el) => (acts.current[1] = el)}>
        <div className="act-screen">
          <div className="copy left">
            <p className="kicker">01 · Prediction markets</p>
            <h2 className="big">Will SOL dump this week? Trade it.</h2>
            <p className="lede">Each market asks one question: does SOL touch −10%, −20% or −30% before expiry? YES pays $1. Buy any time, sell back any time. Memecoins fall harder than SOL, so size YES to your bag.</p>
            <ul className="betas">
              {COINS.slice(0, 6).map((c) => (
                <li key={c.symbol}>
                  <img src={c.image} alt="" width={20} height={20} />
                  {c.symbol}
                  <span>{c.beta.toFixed(2)}×</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="act act-3" ref={(el) => (acts.current[2] = el)}>
        <div className="act-screen">
          <div className="copy right">
            <p className="kicker">02 · The line</p>
            <h2 className="big">It pays at the line, not at the bottom.</h2>
            <p className="lede">A market resolves YES the moment SOL touches its line and holds it for two seconds. One bad wick can't trigger it, and nobody can buy YES once the touch has happened.</p>
            <LiveLines />
          </div>
        </div>
      </section>

      <section className="act act-4" ref={(el) => (acts.current[3] = el)}>
        <div className="act-screen">
          <div className="copy left">
            <p className="kicker">03 · Perps</p>
            <h2 className="big">Paid before you hit the ground.</h2>
            <p className="lede">Long SOL-PERP up to 20× and buy crash YES above your liquidation price in one click. If SOL dumps, the market pays your margin back before the perp liquidates you.</p>
            <div className="facts">
              <span><b className="mono">20×</b> max leverage</span>
              <span><b className="mono">1 click</b> long + parachute</span>
              <span><b className="mono">~1 s</b> payout</span>
            </div>
          </div>
        </div>
      </section>

      <div className="printed" ref={printed}>
        <Different />
        <End />
      </div>
    </div>
  );
}

function Chrome() {
  const live = useLiveSol();
  return (
    <header className="chrome">
      <a href="/" onClick={(e) => link(e, "/")}>
        <Wordmark />
      </a>
      <nav className="chrome-nav">
        <a href="#different">What's different</a>
        <a href="/app/markets" onClick={(e) => link(e, "/app/markets")}>Markets</a>
        <a href="/app/trade" onClick={(e) => link(e, "/app/trade")}>Perps</a>
        <a href="/docs" onClick={(e) => link(e, "/docs")}>Docs</a>
      </nav>
      <BuiltOn />
      <span className="chrome-live mono">
        <span className="live-dot" /> SOL <b>{live.price ? live.price.toFixed(3) : "—"}</b>
      </span>
      <a className="btn btn-sm" href="/app" onClick={(e) => link(e, "/app")}>
        Launch app
      </a>
    </header>
  );
}

/** One live line above the headline: SOL, the nearest crash line and its odds. */
function HeroLive() {
  const live = useLiveSol();
  const spot = live.price;
  const line = spot * 0.9;
  const odds = spot ? touchFairBps(spot, line, VOL[1000], WEEK) / 100 : 0;
  return (
    <p className="hero-live mono">
      <span className="live-dot" /> SOL <b>{spot ? usd(spot, 3) : "—"}</b>
      <i />
      −10% line <b>{spot ? usd(line, 2) : "—"}</b>
      <i className="hl-odds" />
      <span className="hl-odds">
        <b className="neg">{odds.toFixed(1)}%</b> odds this week
      </span>
    </p>
  );
}

type Tick = { usd: number; usd_24h_change: number };
const TAPE = (betas.tokens as Tok[]).filter((t) => t.image && !["JUP", "GOAT"].includes(t.symbol));
/** Live memecoin prices along the bottom of the hero (CoinGecko, refreshed every minute). */
function MemeTape() {
  const [px, setPx] = useState<Record<string, Tick>>({});
  useEffect(() => {
    let on = true;
    const ids = TAPE.map((t) => t.id).join(",");
    const load = () =>
      fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`)
        .then((r) => (r.ok ? r.json() : {}))
        .then((j) => on && Object.keys(j).length && setPx(j))
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, []);
  const fmt = (v: number) => (v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(4) : v.toPrecision(3));
  const row = TAPE.map((t) => {
    const p = px[t.id];
    const ch = p?.usd_24h_change ?? 0;
    return (
      <span className="tape-item" key={t.symbol}>
        <img src={t.image} alt="" width={20} height={20} />
        <b>{t.symbol}</b>
        <span className="mono">{p ? "$" + fmt(p.usd) : "—"}</span>
        {p && <span className={"mono " + (ch < 0 ? "neg" : "pos")}>{ch >= 0 ? "+" : ""}{ch.toFixed(1)}%</span>}
        <span className="mono faint">β {t.beta.toFixed(2)}</span>
      </span>
    );
  });
  return (
    <div className="tape" aria-label="Live memecoin prices">
      <div className="tape-track">
        {row}
        {row.map((r, i) => ({ ...r, key: "b" + i }))}
      </div>
    </div>
  );
}

/** The three crash markets, live: line price and this week's odds of a touch. */
function LiveLines() {
  const live = useLiveSol();
  useCrashRate(1000);
  const spot = live.price;
  return (
    <div className="lines">
      <div className="lines-head">
        <span>Odds this week · <em>how often it really happened</em></span>
        <b className="mono">{spot ? usd(spot, 3) : "—"}</b>
      </div>
      {BARRIERS.map((b) => {
        const level = spot * (1 - b / 10_000);
        const fair = spot ? touchFairBps(spot, level, VOL[b], WEEK) / 100 : 0;
        return (
          <div className="lines-row" key={b}>
            <span className="mono neg">−{b / 100}%</span>
            <span className="mono">{spot ? usd(level, 2) : "—"}</span>
            <i>
              <em style={{ width: `${Math.max(2, fair)}%` }} />
            </i>
            <span className="mono muted">{fair.toFixed(1)}%</span>
            <span className="mono lines-hist" title="Share of 7-day windows in the last ~300 days where SOL fell this far">{(() => { const h = crashRate(b, 7); return h ? `${h.pct.toFixed(0)}%` : "—"; })()}</span>
          </div>
        );
      })}
      <div className="lines-foot mono">
        <span>{live.prints.toLocaleString()} prints seen</span>
        <span>read in {live.latencyMs} ms</span>
      </div>
    </div>
  );
}

/** Every trade on Parachute, live. */
function LiveFeed() {
  const [rows, setRows] = useState<Trade[]>([]);
  const [series, setSeries] = useState<Series[]>([]);
  useEffect(() => {
    reader.allSeries().then(setSeries).catch(() => {});
  }, []);
  useEffect(() => {
    let on = true;
    const now = Date.now() / 1000;
    const addrs: PublicKey[] = [perpVaultPda(), ...series.filter((s) => !s.settled && s.expiry > now).map((s) => seriesPda(s.id))];
    const load = async () => {
      const all = (await Promise.all(addrs.map((a) => reader.recentTrades(a, 8).catch(() => [] as Trade[])))).flat();
      const keep = all.filter((t) => ["CoverBought", "CoverSold", "PerpOpened", "PerpClosed", "Claimed"].includes(t.name));
      const seen = new Set<string>();
      const uniq = keep.filter((t) => (seen.has(t.sig + t.name) ? false : (seen.add(t.sig + t.name), true)));
      if (on) setRows(uniq.sort((a, b) => b.time - a.time).slice(0, 10));
    };
    load();
    const t = setInterval(load, 6000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [series]);
  const bar = (id: bigint) => series.find((s) => s.id === id);
  const items = rows.map((t) => {
    const d = t.data;
    const n = (x: any) => Number(x?.toString() ?? 0) / 1e6;
    let what = "";
    let tone = "";
    if (t.name === "CoverBought") {
      const sr = bar(BigInt(d.series_id.toString()));
      what = `bought YES · ${["SOL", "BTC", "ETH"][sr?.asset ?? 0]} −${(sr?.dropBps ?? 0) / 100}% · ${usd(n(d.premium), 2)}`;
      tone = "neg";
    } else if (t.name === "CoverSold") {
      what = `sold YES · ${usd(n(d.refund), 2)}`;
      tone = "pos";
    } else if (t.name === "Claimed") {
      what = `paid out ${usd(n(d.paid), 2)}`;
      tone = "pos";
    } else if (t.name === "PerpOpened") {
      what = `${d.side === 1 ? "long" : "short"} SOL-PERP ${usd(n(d.size), 0)}`;
      tone = d.side === 1 ? "pos" : "neg";
    } else {
      what = d.liquidated ? `liquidated ${usd(n(d.size), 0)}` : `closed SOL-PERP ${usd(n(d.size), 0)}`;
    }
    return (
      <span className="strip-item" key={t.sig + t.name}>
        <span className="mono faint">{d.owner?.toBase58?.().slice(0, 4)}…</span>
        <span className={tone}>{what}</span>
        <span className="mono faint">{ago(t.time)}</span>
      </span>
    );
  });
  return (
    <div className="strip" id="live" aria-label="Latest trades">
      <span className="strip-label mono">
        <span className="live-dot" /> Live
      </span>
      <div className="strip-view">
        <div className="strip-track">
          {items.length ? items : <span className="strip-item faint">Waiting for the next trade…</span>}
          {items.length > 0 && items.map((r, i) => ({ ...r, key: "b" + i }))}
        </div>
      </div>
    </div>
  );
}
const ago = (t: number) => {
  const d = Math.max(0, Date.now() / 1000 - t);
  return d < 60 ? `${Math.floor(d)}s ago` : d < 3600 ? `${Math.floor(d / 60)}m ago` : `${Math.floor(d / 3600)}h ago`;
};

/** What Parachute does that other prediction markets and perp DEXs don't, side by side. */
const DIFF = [
  {
    tag: "Prediction markets",
    title: "Pays at the touch, not at expiry",
    them: "Markets settle when they close, days later, often by a vote.",
    us: "A crash market resolves the moment SOL touches its line. YES is paid in about a second.",
  },
  {
    tag: "Prediction markets",
    title: "A wick can't resolve it",
    them: "One bad tick or a thin oracle print can decide a market.",
    us: "Two Pyth feeds must agree, and the price has to hold at or below the line for 2 seconds across 5+ prices. Every price is on a public receipt.",
  },
  {
    tag: "Perps",
    title: "Longs with a parachute",
    them: "A crash liquidates your long at the worst moment and you get nothing back.",
    us: "Open a long and buy YES above its liquidation price in one click. If SOL crashes, YES pays your margin back.",
  },
  {
    tag: "Perps × markets",
    title: "Markets that see the book",
    them: "Prediction markets can't see where leverage is stacked.",
    us: "Every crash market shows how many perp longs liquidate before SOL reaches its line: one pool, one price.",
  },
];
function Different() {
  return (
    <section className="diff" id="different">
      <p className="kicker">What's different</p>
      <h2>Prediction markets and perps that work together.</h2>
      <div className="diff-grid">
        {DIFF.map((d) => (
          <article className="diff-card" key={d.title}>
            <span className="diff-tag mono">{d.tag}</span>
            <h3>{d.title}</h3>
            <p className="diff-them">
              <b className="mono">Elsewhere</b>
              {d.them}
            </p>
            <p className="diff-us">
              <b className="mono">Parachute</b>
              {d.us}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

function End() {
  return (
    <footer className="end">
      <LiveFeed />
      <div className="end-cta">
        <h2>
          Next time SOL dumps,
          <br />
          <em>get paid for it.</em>
        </h2>
        <div className="cta-row">
          <a className="btn btn-lg" href="/app" onClick={(e) => link(e, "/app")}>
            Launch app
          </a>
          <a className="btn btn-lg btn-ghost" href="/docs" onClick={(e) => link(e, "/docs")}>
            Read the docs
          </a>
        </div>
      </div>
      <div className="end-grid">
        <div className="end-brand">
          <Wordmark />
          <p>Prediction markets on SOL crashes, and SOL perps on the same book. Built for memecoin traders.</p>
        </div>
        <div>
          <b>Product</b>
          <a href="/app/markets" onClick={(e) => link(e, "/app/markets")}>Crash markets</a>
          <a href="/app/trade" onClick={(e) => link(e, "/app/trade")}>SOL-PERP</a>
          <a href="/app/cover" onClick={(e) => link(e, "/app/cover")}>Bag cover</a>
          <a href="/app/pool" onClick={(e) => link(e, "/app/pool")}>Pool</a>
        </div>
        <div>
          <b>Learn</b>
          <a href="/docs" onClick={(e) => link(e, "/docs")}>Docs</a>
          <a href="#different">What's different</a>
          <a href="/docs/pricing" onClick={(e) => link(e, "/docs/pricing")}>Pricing</a>
          <a href="/app/proof" onClick={(e) => link(e, "/app/proof")}>Receipts</a>
        </div>
      </div>
      <div className="end-word" aria-hidden>Parachute</div>
      <div className="end-legal">
        <span>Live on Solana devnet · test USDC only</span>
        <span>Prediction markets + perps on Solana</span>
      </div>
    </footer>
  );
}
