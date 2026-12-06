import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { airdropSol } from "./actions";
import { LiveNum } from "../ui/Live";
import { useLiveSol } from "../lib/live";
import { Wordmark } from "../ui/Logo";
import { link } from "../lib/router";
import { short } from "../lib/format";
import { IS_MAINNET } from "../chain/config";
import { connect, disconnect, enableSession, lastWallet, openConnect, revokeSession, startPolling, toast, useApp } from "./store";
import { countdown } from "../lib/format";
import { detectWallets, onWalletsChanged, type Detected } from "./wallet";
import Cover from "./Cover";
import Positions from "./Positions";
import PoolPage from "./PoolPage";
import Proof from "./Proof";
import Markets from "./Markets";
import Trade from "./Trade";
import { AlertsBell } from "./Alerts";
import "./product.css";

const TABS = [
  { to: "/app", label: "Markets" },
  { to: "/app/trade", label: "Perps" },
  { to: "/app/cover", label: "Bag cover" },
  { to: "/app/positions", label: "Portfolio" },
  { to: "/app/pool", label: "Pool" },
  { to: "/app/proof", label: "Receipts" },
];

export default function Product({ path }: { path: string }) {
  useEffect(() => {
    startPolling();
    const last = lastWallet();
    if (last === "guest") connect("guest");
    else if (last) {
      const tryIt = () => {
        const w = detectWallets().find((d) => d.name === last);
        if (w) connect(w.wallet);
        return !!w;
      };
      if (!tryIt()) {
        const off = onWalletsChanged(() => tryIt() && off());
        setTimeout(off, 3000);
      }
    }
  }, []);
  const page = path.startsWith("/app/markets") ? <Markets /> : path.startsWith("/app/trade") ? <Trade /> : path.startsWith("/app/positions") ? <Positions /> : path.startsWith("/app/pool") ? <PoolPage /> : path.startsWith("/app/proof") ? <Proof path={path} /> : path.startsWith("/app/cover") ? <Cover /> : <Markets />;
  return (
    <div className="product">
      <div className="psky" aria-hidden />
      <TopBar path={path} />
      <main className={`pmain ${path.startsWith("/app/trade") || path.startsWith("/app/markets") || path === "/app" || path === "/app/" || path === "/app/pool" || path === "/app/positions" || path === "/app/cover" || path === "/app/proof" || path === "/app/proof/" ? "pmain-term" : ""}`} key={path.split("/").slice(0, 3).join("/")}>
        {page}
      </main>
      <StatusBar />
      <ConnectModal />
      <Toasts />
    </div>
  );
}

function TopBar({ path }: { path: string }) {
  const wallet = useApp((s) => s.wallet);
  const name = useApp((s) => s.walletName);
  const std = useApp((s) => s.std);
  const until = useApp((s) => s.sessionUntil);
  const [menu, setMenu] = useState(false);
  const oneClick = until > Date.now() / 1000;
  const live = useLiveSol();
  const nav = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const active = TABS.findIndex((t) => (t.to === "/app" ? path === "/app" || path === "/app/" || path.startsWith("/app/markets") : path.startsWith(t.to)));
  useLayoutEffect(() => {
    const place = () => {
      const el = nav.current?.querySelectorAll("a")[active] as HTMLElement | undefined;
      setPill(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    place();
    document.fonts?.ready.then(place);
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [active]);
  return (
    <header className="ptop">
      <a className="ptop-brand" href="/" onClick={(e) => link(e, "/")}>
        <Wordmark />
        {!IS_MAINNET && <span className="net-badge">Devnet</span>}
      </a>
      <nav className="ptabs" ref={nav}>
        {pill && <span className="ptabs-pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w }} />}
        {TABS.map((t, i) => (
          <a key={t.to} href={t.to} onClick={(e) => link(e, t.to)} className={i === active ? "on" : ""}>
            {t.label}
          </a>
        ))}
      </nav>
      <GasChip />
      <span className="ptop-live mono">
        <span className="live-dot" /> SOL <LiveNum value={live.price} digits={3} />
      </span>
      <AlertsBell />
      <a className="ptop-docs" href="/docs" onClick={(e) => link(e, "/docs")}>
        Docs
      </a>
      {wallet ? (
        <div className="wmenu">
          <button className="btn btn-quiet btn-sm mono" onClick={() => setMenu(!menu)}>
            {oneClick && <span className="oc-dot" title="One-click trading on" />}
            {short(wallet.publicKey.toBase58())}
          </button>
          {menu && (
            <div className="wmenu-pop" onMouseLeave={() => setMenu(false)}>
              <span className="muted">{name}</span>
              {std &&
                (oneClick ? (
                  <button onClick={() => revokeSession().then(() => toast("ok", "One-click trading off"))}>Turn off one-click ({countdown(until - Date.now() / 1000)} left)</button>
                ) : (
                  <button onClick={() => enableSession(24).then(() => toast("ok", "One-click trading on for 24h"), (e) => toast("err", e?.message ?? "Failed"))}>Turn on one-click trading</button>
                ))}
              <button onClick={() => navigator.clipboard.writeText(wallet.publicKey.toBase58())}>Copy address</button>
              <button onClick={() => (setMenu(false), disconnect())}>Disconnect</button>
            </div>
          )}
        </div>
      ) : (
        <button className="btn btn-sm btn-outline" onClick={() => openConnect()}>
          Connect wallet
        </button>
      )}
    </header>
  );
}

function StatusBar() {
  const live = useLiveSol();
  const wallet = useApp((s) => s.wallet);
  const until = useApp((s) => s.sessionUntil);
  return (
    <footer className="pstatus">
      <span className={`ps-pyth ${live.price ? "pos" : "muted"}`}><img src="/pyth.png" alt="Pyth" /> Pyth price {live.price ? "live" : "connecting"}</span>
      <span>{live.latencyMs ? `${live.latencyMs} ms` : "—"}</span>
      <span>Solana {IS_MAINNET ? "mainnet" : "devnet"}{IS_MAINNET ? "" : " · test USDC"}</span>
      <span>Wallet: {wallet ? short(wallet.publicKey.toBase58()) : "not connected"}</span>
      <span>One-click: {until > Date.now() / 1000 ? "on" : "off"}</span>
      <span className="pstatus-r">
        <a href="/app/proof" onClick={(e) => link(e, "/app/proof")}>Receipts</a>
        <a href="/docs" onClick={(e) => link(e, "/docs")}>Docs</a>
      </span>
    </footer>
  );
}

function ConnectModal() {
  const open = useApp((s) => s.connectOpen);
  const [list, setList] = useState<Detected[]>([]);
  useEffect(() => {
    if (!open) return;
    setList(detectWallets());
    return onWalletsChanged(() => setList(detectWallets()));
  }, [open]);
  if (!open) return null;
  return (
    <div className="modal-bg" onClick={() => openConnect(false)}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Connect a wallet">
        <h3>Connect a wallet</h3>
        <p className="muted small">Set your wallet to Devnet. Parachute never moves your memecoins — it only reads them to size your cover.</p>
        <div className="wlist">
          {list.map((w) => (
            <button key={w.name} className="witem" onClick={() => connect(w.wallet)}>
              <img src={w.icon} alt="" width={28} height={28} />
              {w.name}
            </button>
          ))}
          {!list.length && <p className="muted small">No Solana wallet found in this browser.</p>}
          {!IS_MAINNET && (
            <button className="witem witem-guest" onClick={() => connect("guest")}>
              <span className="gicon">G</span>
              <span>
                Guest wallet
                <small className="muted">a devnet key kept in this browser · free devnet SOL in one tap</small>
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Toasts() {
  const toasts = useApp((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          {t.text}
          {t.link && (
            <a href={t.link} target="_blank" rel="noreferrer">
              view
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

function GasChip() {
  const name = useApp((s) => s.walletName);
  const sol = useApp((s) => s.sol);
  const [busy, setBusy] = useState(false);
  if (!name?.startsWith("Guest") || sol >= 0.02) return null;
  return (
    <button className="gas-chip" disabled={busy} onClick={async () => { setBusy(true); await airdropSol(); setBusy(false); }}>
      {busy ? "Getting SOL…" : "Get devnet SOL"}
    </button>
  );
}
