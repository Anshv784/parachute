// App state: the wallet, the chain client and polled chain data, in one tiny external store.
import { useSyncExternalStore } from "react";
import type { Wallet } from "@wallet-standard/base";
import { ParachuteClient, keypairWallet, type Bank, type Ledger, type Lp, type Pool, type Series, type Watcher, type WalletLike, type PerpMarket, type PerpVault, type Trader } from "../chain/client";
import { connectStandard, disconnectStandard, guestWallet } from "./wallet";
import { Keypair } from "@solana/web3.js";

export interface Toast { id: number; kind: "ok" | "err" | "info"; text: string; link?: string }
export interface State {
  wallet: WalletLike | null;
  walletName: string;
  std: Wallet | null;
  client: ParachuteClient;
  pool: Pool | null;
  series: Series[];
  watchers: Record<string, Watcher | null>;
  ledger: Ledger | null;
  bank: Bank | null;
  lp: Lp | null;
  usdc: bigint;
  sol: number;
  delegated: boolean;
  loaded: boolean;
  toasts: Toast[];
  connectOpen: boolean;
  perp: PerpMarket | null;
  perpVault: PerpVault | null;
  trader: Trader | null;
  traders: Trader[];
  /** Hand-off between pages, e.g. "hedge this bag with a short" from Cover to Trade. */
  prefill: { side?: number; size?: number; collateral?: number; seriesId?: bigint } | null;
  /** One-click trading: a session key signs rollup trades until this time (0 = off). */
  sessionUntil: number;
}

const readonlyClient = new ParachuteClient(keypairWallet(Keypair.generate()));
let state: State = {
  wallet: null, walletName: "", std: null, client: readonlyClient, pool: null, series: [], watchers: {}, ledger: null, bank: null, lp: null,
  usdc: 0n, sol: 0, delegated: false, loaded: false, toasts: [], connectOpen: false,
  perp: null, perpVault: null, trader: null, traders: [], prefill: null, sessionUntil: 0,
};
const subs = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  subs.forEach((s) => s());
};
export const get = () => state;
export function useApp<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => sel(state));
}

let toastId = 0;
export function toast(kind: Toast["kind"], text: string, link?: string) {
  const t = { id: ++toastId, kind, text, link };
  set({ toasts: [...state.toasts, t] });
  setTimeout(() => set({ toasts: state.toasts.filter((x) => x.id !== t.id) }), kind === "err" ? 9000 : 6000);
}

const LAST = "pc-last-wallet";
export async function connect(std: Wallet | "guest") {
  try {
    const w = std === "guest" ? guestWallet() : await connectStandard(std);
    if (!w) return;
    localStorage.setItem(LAST, std === "guest" ? "guest" : std.name);
    const client = new ParachuteClient(w);
    const sess = std === "guest" ? null : loadSession(w.publicKey.toBase58());
    client.session = sess?.kp ?? null;
    set({ wallet: w, walletName: std === "guest" ? "Guest (this browser)" : std.name, std: std === "guest" ? null : std, client, connectOpen: false, ledger: null, bank: null, lp: null, trader: null, sessionUntil: sess?.until ?? 0 });
    refreshUser();
    refreshPerps();
  } catch (e: any) {
    toast("err", e?.message ?? "Couldn't connect");
  }
}
export async function disconnect() {
  if (state.std) await disconnectStandard(state.std);
  localStorage.removeItem(LAST);
  set({ wallet: null, walletName: "", std: null, client: readonlyClient, ledger: null, bank: null, lp: null, usdc: 0n, sol: 0, delegated: false, trader: null, sessionUntil: 0 });
}
// ---- one-click trading: the session key lives in this browser, per wallet
const SESS = (owner: string) => `pc-session-${owner}`;
function loadSession(owner: string): { kp: Keypair; until: number } | null {
  try {
    const j = JSON.parse(localStorage.getItem(SESS(owner)) ?? "null");
    if (!j || j.until < Date.now() / 1000 + 60) return null;
    return { kp: Keypair.fromSecretKey(Uint8Array.from(j.sk)), until: j.until };
  } catch {
    return null;
  }
}
/** Is a one-click session needed before the next trade? (guest wallets never pop up) */
export const needsSession = () => !!state.std && state.sessionUntil < Date.now() / 1000 + 60;
export async function enableSession(hours = 24) {
  const c = state.client;
  const kp = Keypair.generate();
  await c.sendBase(c.openSessionIxs(kp.publicKey, hours * 3600));
  const until = Math.floor(Date.now() / 1000) + hours * 3600;
  localStorage.setItem(SESS(c.me.toBase58()), JSON.stringify({ sk: Array.from(kp.secretKey), until }));
  c.session = kp;
  set({ sessionUntil: until });
}
export async function revokeSession() {
  const c = state.client;
  await c.sendBase([c.revokeSessionIx()]).catch(() => {});
  localStorage.removeItem(SESS(c.me.toBase58()));
  c.session = null;
  set({ sessionUntil: 0 });
}
export const setPrefill = (prefill: State["prefill"]) => set({ prefill });
export const lastWallet = () => localStorage.getItem(LAST);
export const openConnect = (v = true) => set({ connectOpen: v });

