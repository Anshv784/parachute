// Parachute chain client: Solana (base) + the MagicBlock Ephemeral Rollup. Shared by the web app
// and the node scripts. Instructions are built from the IDL, so account order always matches.
import * as anchorNs from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, VersionedTransaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import nacl from "tweetnacl";
import { MAGIC_CONTEXT_ID, MAGIC_PROGRAM_ID, createTopUpEscrowInstruction, escrowPdaFromEscrowAuthority, magicFeeVaultPdaFromValidator } from "@magicblock-labs/ephemeral-rollups-sdk";
import idl from "../idl/parachute.json";
import { ADMIN, ASSETS, BASE_RPC, BASE_SOL_FEED, DELEGATION_PROGRAM, ER_RPC, ER_SOL_FEED, ER_VALIDATOR, ER_WS, ESCROW_LAMPORTS, PROGRAM_ID, USDC_MINT } from "./config";

const ns: any = anchorNs;
const BorshCoder = ns.BorshCoder ?? ns["default"]?.BorshCoder;
const BN = ns.BN ?? ns["default"]?.BN;
export const coder = new BorshCoder(idl as any);

export const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

// ------------------------------------------------------------------ addresses

export const u64le = (n: bigint | number) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
const pda = (seeds: (Buffer | Uint8Array)[], program = PROGRAM_ID) => PublicKey.findProgramAddressSync(seeds, program)[0];
export const ata = (owner: PublicKey, mint = USDC_MINT) => pda([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()], ATA_PROGRAM);
export const poolPda = () => pda([Buffer.from("pool")]);
export const vaultAta = () => ata(poolPda());
export const seriesPda = (id: bigint | number) => pda([Buffer.from("series"), u64le(id)]);
export const watcherPda = (id: bigint | number) => pda([Buffer.from("watch"), u64le(id)]);
export const bankPda = (owner: PublicKey) => pda([Buffer.from("bank"), owner.toBuffer()]);
export const ledgerPda = (owner: PublicKey) => pda([Buffer.from("ledger"), owner.toBuffer()]);
export const lpPda = (owner: PublicKey) => pda([Buffer.from("lp"), owner.toBuffer()]);
export const faucetPda = (owner: PublicKey) => pda([Buffer.from("faucet"), owner.toBuffer()]);
export const perpPda = () => pda([Buffer.from("perp_v2")]);
export const perpVaultPda = () => pda([Buffer.from("perp_vault_v2")]);
export const perpVaultV1Pda = () => pda([Buffer.from("perp_vault")]);
export const traderPda = (owner: PublicKey) => pda([Buffer.from("trader_v3"), owner.toBuffer()]);
export const sessionPda = (owner: PublicKey) => pda([Buffer.from("session"), owner.toBuffer()]);
const delegationRecord = (acc: PublicKey) => pda([Buffer.from("delegation"), acc.toBuffer()], DELEGATION_PROGRAM);
const delegationMetadata = (acc: PublicKey) => pda([Buffer.from("delegation-metadata"), acc.toBuffer()], DELEGATION_PROGRAM);
const delegateBuffer = (acc: PublicKey) => pda([Buffer.from("buffer"), acc.toBuffer()], PROGRAM_ID);
export const escrowOf = (authority: PublicKey) => escrowPdaFromEscrowAuthority(authority, 255);

// ------------------------------------------------------------------ instructions from the IDL

type Accs = Record<string, PublicKey | undefined>;
const IDL_IX: Record<string, any> = Object.fromEntries((idl as any).instructions.map((i: any) => [i.name, i]));
const FIXED: Accs = {
  system_program: SystemProgram.programId,
  token_program: TOKEN_PROGRAM,
  associated_token_program: ATA_PROGRAM,
  delegation_program: DELEGATION_PROGRAM,
  owner_program: PROGRAM_ID,
  magic_program: MAGIC_PROGRAM_ID,
  magic_context: MAGIC_CONTEXT_ID,
  pool: poolPda(),
  vault: vaultAta(),
  mint: USDC_MINT,
  validator: ER_VALIDATOR,
  magic_fee_vault: magicFeeVaultPdaFromValidator(ER_VALIDATOR),
};

/** Each market's asset (top byte of vol_bps), remembered as accounts are decoded. */
const ASSET_OF = new Map<string, number>();
function noteAsset(id: any, volBps: number) {
  const a = volBps >>> 24;
  ASSET_OF.set(id.toString(), a);
  return a;
}
export const assetOf = (id: bigint | number) => ASSET_OF.get(id.toString()) ?? 0;

export function ix(name: string, args: Record<string, unknown>, accounts: Accs): TransactionInstruction {
  const def = IDL_IX[name];
  if (!def) throw new Error(`no instruction ${name}`);
  const keys = def.accounts.map((a: any) => {
    // optional accounts left out are passed as the program id (Anchor's "None")
    const pubkey = accounts[a.name] ?? FIXED[a.name] ?? (a.address ? new PublicKey(a.address) : a.optional ? PROGRAM_ID : undefined);
    if (!pubkey) throw new Error(`${name}: missing account ${a.name}`);
    return { pubkey, isSigner: !!a.signer, isWritable: !!a.writable };
  });
  return new TransactionInstruction({ programId: PROGRAM_ID, keys, data: coder.instruction.encode(name, args) });
}
const bn = (v: bigint | number) => new BN(v.toString());
const delegAccs = (field: string, acc: PublicKey): Accs => ({
  [field]: acc,
  [`buffer_${field}`]: delegateBuffer(acc),
  [`delegation_record_${field}`]: delegationRecord(acc),
  [`delegation_metadata_${field}`]: delegationMetadata(acc),
});

// ------------------------------------------------------------------ decoded state

const num = (v: any) => BigInt(v.toString());
export interface Pool { free: bigint; reserved: bigint; totalShares: bigint; premiumsEarned: bigint; payouts: bigint; seriesCount: bigint; maxExpiry: number }
export interface Series {
  id: bigint; dropBps: number; spotOpen: number; barrier: number; openTs: number; expiry: number; capacity: bigint; volBps: number; marginBps: number; asset: number;
  status: number; settled: boolean; soldCover: bigint; premiums: bigint; nPolicies: number; touchTs: number; touchPrice: number; low: number; high: number; prints: bigint; tickHash: string; settledAt: number;
}
export interface Watcher {
  seriesId: bigint; barrier: number; expiry: number; capacity: bigint; volBps: number; marginBps: number; asset: number; status: number; settleSent: boolean;
  soldCover: bigint; premiums: bigint; nPolicies: number; belowPrints: number; belowSince: number; touchTs: number; touchPrice: number;
  lastPrice: number; lastPt: number; low: number; high: number; prints: bigint; crankRuns: bigint; tickHash: string; endedAt: number;
}
export interface Position { seriesId: bigint; cover: bigint; premium: bigint; boughtAt: number; spotAtBuy: number; active: boolean }
export interface Ledger { owner: PublicKey; depositsSeen: bigint; balance: bigint; withdrawnTotal: bigint; totalPremiums: bigint; totalPayouts: bigint; positions: Position[] }
export interface Bank { deposited: bigint; paidOut: bigint }
export interface PerpMarket { capacity: bigint; reservedProfit: bigint; oiLong: bigint; oiShort: bigint; collateral: bigint; netPnl: bigint; fees: bigint; volume: bigint; trades: bigint; liquidations: bigint; lastPrice: number; longIdx: bigint; shortIdx: bigint; fundTs: number; funding: bigint }
export interface PerpVault { capacity: bigint; syncedNet: bigint; syncs: bigint; syncedAt: number }
export interface Trader { owner: PublicKey; side: number; size: bigint; collateral: bigint; entry: number; maxProfit: bigint; openedAt: number; realized: bigint; trades: number; liquidations: number; entryIdx: bigint; fundingPaid: bigint; tp: number; sl: number; armedUntil: number }
export const SIDE_LONG = 1;
export const SIDE_SHORT = 2;
export const PERP = { maxLeverage: 20, feeBps: 8, maintBps: 100, maxProfitMult: 5, borrowCbpsHr: 10, skewCbpsHr: 100 };
/** Funding this hour per side, in 0.01bp of notional (positive: that side pays). */
export function fundingRates(m: Pick<PerpMarket, "oiLong" | "oiShort">): { long: number; short: number } {
  const l = Number(m.oiLong), s = Number(m.oiShort);
  const skew = l + s === 0 ? 0 : Math.trunc(((l - s) * PERP.skewCbpsHr) / (l + s));
  return { long: PERP.borrowCbpsHr + skew, short: PERP.borrowCbpsHr - skew };
}
/** Funding a position owes right now (USDC 6dp; positive: it pays), accrued like the program. */
export function traderFunding(t: Trader, m: PerpMarket | null, nowSec = Date.now() / 1000): number {
  if (!t.side || !m) return 0;
  const r = fundingRates(m);
  const dt = Math.max(0, nowSec - m.fundTs);
  const idx = Number(t.side === SIDE_LONG ? m.longIdx : m.shortIdx) + ((t.side === SIDE_LONG ? r.long : r.short) * 1e6 * dt) / 3600;
  return (Number(t.size) * (idx - Number(t.entryIdx))) / 1e12;
}
export interface Lp { shares: bigint; pendingShares: bigint; unlockAt: number; deposited: bigint; withdrawn: bigint }

const px = (v: any) => Number(v.toString()) / 1e8;
const hex = (a: number[]) => Buffer.from(a).toString("hex");
const dec = (name: string, data: Buffer) => coder.accounts.decode(name, data);

export const decodePool = (d: Buffer): Pool => {
  const p = dec("Pool", d);
  return { free: num(p.free), reserved: num(p.reserved), totalShares: num(p.total_shares), premiumsEarned: num(p.premiums_earned), payouts: num(p.payouts), seriesCount: num(p.series_count), maxExpiry: Number(p.max_expiry) };
};
export const decodeSeries = (d: Buffer): Series => {
  const s = dec("Series", d);
  return {
    id: num(s.id), dropBps: s.drop_bps, spotOpen: px(s.spot_open), barrier: px(s.barrier), openTs: Number(s.open_ts), expiry: Number(s.expiry), capacity: num(s.capacity), volBps: s.vol_bps & 0xffffff, asset: noteAsset(s.id, s.vol_bps), marginBps: s.margin_bps,
    status: s.status, settled: s.settled === 1, soldCover: num(s.sold_cover), premiums: num(s.premiums), nPolicies: s.n_policies, touchTs: Number(s.touch_ts), touchPrice: px(s.touch_price), low: px(s.low), high: px(s.high), prints: num(s.prints), tickHash: hex(s.tick_hash), settledAt: Number(s.settled_at),
  };
};
export const decodeWatcher = (d: Buffer): Watcher => {
  const w = dec("Watcher", d);
  return {
    seriesId: num(w.series_id), barrier: px(w.barrier), expiry: Number(w.expiry), capacity: num(w.capacity), volBps: w.vol_bps & 0xffffff, asset: noteAsset(w.series_id, w.vol_bps), marginBps: w.margin_bps, status: w.status, settleSent: w.settle_sent === 1,
    soldCover: num(w.sold_cover), premiums: num(w.premiums), nPolicies: w.n_policies, belowPrints: w.below_prints, belowSince: Number(w.below_since), touchTs: Number(w.touch_ts), touchPrice: px(w.touch_price),
    lastPrice: px(w.last_price), lastPt: Number(w.last_pt), low: px(w.low), high: px(w.high), prints: num(w.prints), crankRuns: num(w.crank_runs), tickHash: hex(w.tick_hash), endedAt: Number(w.ended_at),
  };
};
export const decodeLedger = (d: Buffer): Ledger => {
  const l = dec("Ledger", d);
  return {
    owner: l.owner, depositsSeen: num(l.deposits_seen), balance: num(l.balance), withdrawnTotal: num(l.withdrawn_total), totalPremiums: num(l.total_premiums), totalPayouts: num(l.total_payouts),
    positions: l.positions.map((p: any) => ({ seriesId: num(p.series_id), cover: num(p.cover), premium: num(p.premium), boughtAt: Number(p.bought_at), spotAtBuy: px(p.spot_at_buy), active: p.active === 1 })),
  };
};
export const decodeBank = (d: Buffer): Bank => {
  const b = dec("Bank", d);
  return { deposited: num(b.deposited), paidOut: num(b.paid_out) };
};
export const decodeLp = (d: Buffer): Lp => {
  const l = dec("LpPosition", d);
  return { shares: num(l.shares), pendingShares: num(l.pending_shares), unlockAt: Number(l.unlock_at), deposited: num(l.deposited), withdrawn: num(l.withdrawn) };
};
export const decodePerpMarket = (d: Buffer): PerpMarket => {
  const m = dec("PerpMarket", d);
  return { capacity: num(m.capacity), reservedProfit: num(m.reserved_profit), oiLong: num(m.oi_long), oiShort: num(m.oi_short), collateral: num(m.collateral), netPnl: num(m.net_pnl), fees: num(m.fees), volume: num(m.volume), trades: num(m.trades), liquidations: num(m.liquidations), lastPrice: px(m.last_price), longIdx: num(m.long_idx), shortIdx: num(m.short_idx), fundTs: Number(m.fund_ts), funding: num(m.funding) };
};
export const decodePerpVault = (d: Buffer): PerpVault => {
  const v = dec("PerpVault", d);
  return { capacity: num(v.capacity), syncedNet: num(v.synced_net), syncs: num(v.syncs), syncedAt: Number(v.synced_at) };
};
export const decodeTrader = (d: Buffer): Trader => {
  const t = dec("Trader", d);
  return { owner: t.owner, side: t.side, size: num(t.size), collateral: num(t.collateral), entry: px(t.entry), maxProfit: num(t.max_profit), openedAt: Number(t.opened_at), realized: num(t.realized), trades: t.trades, liquidations: t.liquidations, entryIdx: num(t.entry_idx), fundingPaid: num(t.funding_paid), tp: px(t.tp), sl: px(t.sl), armedUntil: Number(t.armed_until) };
};
/** Unrealised PnL in USDC (6dp) at `price`, capped like the program caps it. */
export function traderPnl(t: Trader, price: number): number {
  if (!t.side || !t.entry) return 0;
  const d = (Number(t.size) * (price - t.entry)) / t.entry;
  return Math.min(t.side === SIDE_LONG ? d : -d, Number(t.maxProfit));
}
/** The price at which equity hits the 1% maintenance line. */
export function liqPrice(side: number, entry: number, size: number, collateral: number): number {
  const room = (collateral - (size * PERP.maintBps) / 1e4) / size; // fraction of entry
  return side === SIDE_LONG ? entry * (1 - room) : entry * (1 + room);
}
/** SOL/USD from a PriceUpdateV2-layout account: price @73 (1e-8), publish time @93. */
export const decodeFeed = (d: Buffer) => ({ price: Number(d.readBigInt64LE(73)) / 1e8, publishTime: Number(d.readBigInt64LE(93)) });

