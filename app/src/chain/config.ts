// Network endpoints and fixed addresses. VITE_CLUSTER=mainnet switches everything.
import { PublicKey } from "@solana/web3.js";
import idl from "../idl/parachute.json";

const env: Record<string, string | undefined> = (import.meta as any).env ?? ((globalThis as any).process?.env ?? {});
export const IS_MAINNET = env.VITE_CLUSTER === "mainnet";
export const CLUSTER = IS_MAINNET ? "mainnet" : "devnet";
export const BASE_RPC = env.VITE_BASE_RPC || (IS_MAINNET ? "https://rpc.magicblock.app/mainnet" : "https://rpc.magicblock.app/devnet");
/** The ER the protocol's accounts are delegated to (Asia region). */
export const ER_RPC = env.VITE_ER_RPC || (IS_MAINNET ? "https://as.magicblock.app" : "https://devnet-as.magicblock.app");
export const ER_WS = ER_RPC.replace("https://", "wss://");
export const ER_VALIDATOR = new PublicKey(env.VITE_ER_VALIDATOR || "MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57");
/** Read-only mainnet RPC for scanning a wallet's bag (works on devnet builds too). */
export const MAINNET_SCAN_RPC = env.VITE_SCAN_RPC || "https://api.mainnet-beta.solana.com";

export const PROGRAM_ID = new PublicKey(env.VITE_PROGRAM_ID || (idl as any).address);
export const ADMIN = new PublicKey("Etj3AizNH6PDHMyWiA7nUL56U2iMK1tmwMPnyHanyxaD");
export const DELEGATION_PROGRAM = new PublicKey("DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh");
export const PRICE_PROGRAM = new PublicKey("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");
export const ER_SOL_FEED = new PublicKey("ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu");
export const BASE_SOL_FEED = new PublicKey("7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE");
/** Crash-market assets: MagicBlock Lazer feed in the ER, Pyth Core push feed on Solana. Index = on-chain asset id. */
export const ASSETS = [
  { sym: "SOL", erFeed: ER_SOL_FEED, baseFeed: BASE_SOL_FEED, cb: "SOL-USD", icon: "/solana.svg" },
  { sym: "BTC", erFeed: new PublicKey("71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr"), baseFeed: new PublicKey("4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo"), cb: "BTC-USD", icon: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png" },
  { sym: "ETH", erFeed: new PublicKey("5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG"), baseFeed: new PublicKey("42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC"), cb: "ETH-USD", icon: "https://assets.coingecko.com/coins/images/279/small/ethereum.png" },
] as const;
export const MAINNET_USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
export const USDC_MINT = IS_MAINNET ? MAINNET_USDC : PublicKey.findProgramAddressSync([Buffer.from("usdc")], PROGRAM_ID)[0];
export const USDC_DECIMALS = 6;

// mirrors programs/parachute/src/constants.rs
export const CONFIRM_SECS = 2;
export const CONFIRM_PRINTS = 5;
export const SALES_CLOSE_SECS = 60;
export const TICK_MS = 100;
export const MAX_POSITIONS = 8;
export const BPS = 10_000;
/** Lamports parked in a PDA's Magic Action escrow (pays the action's Solana fees). */
export const ESCROW_LAMPORTS = 3_000_000;
