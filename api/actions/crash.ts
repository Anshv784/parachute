// Solana Action (Blink) for Parachute's crash markets. GET shows the live SOL −10% market with its
// odds and how often SOL actually fell that far; POST builds one Solana transaction that gets the
// wallet test USDC, opens its Parachute account if needed, and deposits. Buying YES itself runs in
// the MagicBlock rollup (wallets submit to Solana), so the next step links into the market.
import { PublicKey, Transaction } from "@solana/web3.js";
import { ParachuteClient, type WalletLike } from "../../app/src/chain/client";
import { touchFairBps } from "../../app/src/lib/math";

const DEVNET = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
const HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": DEVNET,
  "Content-Type": "application/json",
};
const AMOUNTS = [100, 500];

const watchOnly = (pk: PublicKey): WalletLike => ({
  publicKey: pk,
  signTransaction: async () => {
    throw new Error("read-only");
  },
  signMessage: async () => {
    throw new Error("read-only");
  },
});

async function market(c: ParachuteClient) {
  const now = Date.now() / 1000;
  const all = await c.allSeries();
  const s = all.filter((x) => x.asset === 0 && x.dropBps === 1000 && !x.settled && x.expiry > now + 120).sort((a, b) => a.expiry - b.expiry)[0];
  const f = await c.erFeed(0);
  const odds = s && f && f.price > s.barrier ? touchFairBps(f.price, s.barrier, s.volBps, s.expiry - now) / 100 : null;
  return { s, spot: f?.price ?? 0, odds };
}

async function history(): Promise<number | null> {
  try {
    const j: number[][] = await (await fetch("https://api.exchange.coinbase.com/products/SOL-USD/candles?granularity=86400")).json();
    const d = j.map((c) => ({ o: c[3], l: c[1] })).reverse();
    let hits = 0, total = 0;
    for (let i = 0; i + 7 <= d.length; i++) {
      let lo = Infinity;
      for (let k = i; k < i + 7; k++) lo = Math.min(lo, d[k].l);
      total++;
      if (lo <= d[i].o * 0.9) hits++;
    }
    return total ? (hits / total) * 100 : null;
  } catch {
    return null;
  }
}

function origin(req: any) {
  const host = req.headers["x-forwarded-host"] ?? req.headers.host;
  const proto = req.headers["x-forwarded-proto"] ?? (String(host).startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function handler(req: any, res: any) {
  for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
  if (req.method === "OPTIONS") return res.status(200).end();
  const base = origin(req);
  const reader = new ParachuteClient(watchOnly(PublicKey.default));
  try {
    if (req.method === "GET") {
      const [{ s, spot, odds }, hist] = await Promise.all([market(reader), history()]);
      const when = s ? new Date(s.expiry * 1000).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : "";
      return res.status(200).json({
        type: "action",
        icon: `${base}/blink.png`,
        title: s ? `Will SOL touch $${s.barrier.toFixed(2)} before ${when}?` : "Parachute crash markets",
        description: [
          s && odds != null ? `YES is ${odds.toFixed(1)}% right now (SOL $${spot.toFixed(2)}, line −10%).` : "Crash markets on SOL, BTC and ETH.",
          hist != null ? `SOL fell 10% within a week in ${hist.toFixed(0)}% of the last ~12 months' weeks.` : "",
          "YES pays $1 the second the line is touched. Fund your Parachute account here (devnet test USDC), then buy YES in one click.",
        ].filter(Boolean).join(" "),
        label: "Fund",
        links: {
          actions: [
            ...AMOUNTS.map((a) => ({ type: "transaction", label: `Fund $${a}`, href: `/api/actions/crash?amount=${a}` })),
            { type: "external-link", label: "Open the market", href: `${base}/app` },
          ],
        },
      });
    }
    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
      const account = new PublicKey(body.account);
      const amount = Math.min(1000, Math.max(1, Number(new URL(req.url, base).searchParams.get("amount") ?? 100)));
      const c = new ParachuteClient(watchOnly(account));
      const [bank, usdc] = await Promise.all([c.bank().catch(() => null), c.usdc()]);
      const units = BigInt(Math.round(amount * 1e6));
      const ixs = [
        ...(usdc < units ? [c.faucetIx()] : []),
        ...(bank ? [] : c.openAccountIxs()),
        c.depositIx(units),
      ];
      const tx = new Transaction().add(...ixs);
      tx.feePayer = account;
      tx.recentBlockhash = (await c.base.getLatestBlockhash("confirmed")).blockhash;
      return res.status(200).json({
        type: "transaction",
        transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
        message: `Deposits $${amount} test USDC into your Parachute account${usdc < units ? " (from the devnet faucet)" : ""}.`,
        links: {
          next: {
            type: "inline",
            action: {
              type: "action",
              icon: `${base}/blink.png`,
              title: "Funded. Now pick your line.",
              description: `$${amount} is in your Parachute balance. Buying YES runs in the MagicBlock rollup: one click, no gas, no popup with one-click trading.`,
              label: "Buy YES",
              links: { actions: [{ type: "external-link", label: "Buy YES in Parachute", href: `${base}/app` }] },
            },
          },
        },
      });
    }
    return res.status(405).json({ message: "Method not allowed" });
  } catch (e: any) {
    return res.status(400).json({ message: e?.message ?? "Something went wrong" });
  }
}
