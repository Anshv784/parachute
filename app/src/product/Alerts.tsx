// Notifications: a bell with an unread count that opens a panel. It lists market resolutions,
// your payouts, prices near a crash line and your perp near liquidation. Optional desktop
// notifications use the Notification API. Everything stays in this browser.
import { useEffect, useMemo, useRef, useState } from "react";
import { liqPrice } from "../chain/client";
import { assetPrice, useLiveSol } from "../lib/live";
import { ASSETS } from "../chain/config";
import { useApp } from "./store";
import { navigate } from "../lib/router";

const KEY = "parachute.alerts"; // desktop push on/off
const LIST = "parachute.notes";
const SEEN = "parachute.notes.seen";
const NEAR = 0.02;
const LIQ_NEAR = 0.03;

type Kind = "paid" | "near" | "liq" | "touch" | "expired";
type Note = { id: string; kind: Kind; title: string; body: string; t: number; href?: string };

const load = (): Note[] => {
  try {
    return JSON.parse(localStorage.getItem(LIST) ?? "[]");
  } catch {
    return [];
  }
};

function ago(t: number) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const ICON: Record<Kind, string> = { paid: "$", near: "!", liq: "⚠", touch: "↓", expired: "✓" };

export function AlertsBell() {
  const [push, setPush] = useState(() => localStorage.getItem(KEY) === "1");
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>(load);
  const [seen, setSeen] = useState(() => Number(localStorage.getItem(SEEN) ?? 0));
  const live = useLiveSol();
  const series = useApp((s) => s.series);
  const watchers = useApp((s) => s.watchers);
  const ledger = useApp((s) => s.ledger);
  const trader = useApp((s) => s.trader);
  const box = useRef<HTMLDivElement>(null);
  const pushRef = useRef(push);
  pushRef.current = push;

  const add = (n: Note) =>
    setNotes((cur) => {
      if (cur.some((x) => x.id === n.id)) return cur;
      if (pushRef.current && "Notification" in window && Notification.permission === "granted") new Notification(n.title, { body: n.body, icon: "/favicon.svg", tag: n.id });
      const next = [n, ...cur].slice(0, 40);
      localStorage.setItem(LIST, JSON.stringify(next));
      return next;
    });

  // Market resolutions in the last day, from the chain itself.
  const resolved = useMemo<Note[]>(() => {
    const day = Date.now() / 1000 - 86400;
    return series
      .filter((s) => (watchers[s.id.toString()]?.status ?? s.status) !== 0)
      .map((s) => {
        const w = watchers[s.id.toString()];
        const touched = (w?.status ?? s.status) === 1;
        const t = (touched ? w?.touchTs || s.touchTs : 0) || s.settledAt || s.expiry;
        return { s, touched, t };
      })
      .filter((x) => x.t > day)
      .map(({ s, touched, t }) => ({
        id: `res-${s.id}`,
        kind: touched ? "touch" : "expired",
        title: touched ? `${ASSETS[s.asset].sym} touched its −${s.dropBps / 100}% line` : `${ASSETS[s.asset].sym} −${s.dropBps / 100}% expired`,
        body: touched ? `Market #${s.id} resolved YES at ${s.barrier.toFixed(s.barrier > 1000 ? 0 : 2)}. YES holders were paid.` : `Market #${s.id} resolved NO. The pool kept the premiums.`,
        t: t * 1000,
        href: `/app/proof/${s.id}`,
      }));
  }, [series, watchers]);

  useEffect(() => {
    if (!live.price) return;
    const now = Date.now() / 1000;
    const hour = Math.floor(Date.now() / 3600_000);
    for (const s of series) {
      if (s.expiry < now - 3600) continue;
      const w = watchers[s.id.toString()];
      const status = w?.status ?? s.status;
      const mine = ledger?.positions.find((p) => p.active && p.seriesId === s.id);
      if (status === 1 && mine)
        add({ id: `paid-${s.id}`, kind: "paid", title: "Parachute paid out", body: `${ASSETS[s.asset].sym} touched −${s.dropBps / 100}%. Your $${(Number(mine.cover) / 1e6).toFixed(0)} is in your balance.`, t: Date.now(), href: "/app/positions" });
      const px = assetPrice(s.asset);
      if (status === 0 && !s.settled && px > s.barrier && (px - s.barrier) / px < NEAR && s.dropBps >= 500)
        add({ id: `near-${s.id}-${hour}`, kind: "near", title: `${ASSETS[s.asset].sym} is near a crash line`, body: `${ASSETS[s.asset].sym} ${px.toFixed(2)} is ${(((px - s.barrier) / px) * 100).toFixed(1)}% above the −${s.dropBps / 100}% line at ${s.barrier.toFixed(2)}.`, t: Date.now(), href: "/app" });
    }
    if (trader && trader.side !== 0) {
      const lp = liqPrice(trader.side, trader.entry, Number(trader.size), Number(trader.collateral));
      if (Math.abs(live.price - lp) / live.price < LIQ_NEAR)
        add({ id: `liq-${Math.floor(Date.now() / 600_000)}`, kind: "liq", title: "SOL-PERP near liquidation", body: `SOL ${live.price.toFixed(2)}, your liquidation is ${lp.toFixed(2)}.`, t: Date.now(), href: "/app/trade" });
    }
  }, [Math.floor(live.price * 100), series, watchers, ledger, trader]);

