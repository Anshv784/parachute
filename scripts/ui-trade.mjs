import { chromium } from "playwright";
import { execFileSync } from "child_process";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
const URL = process.env.URL || "http://localhost:5181";
const kp = Keypair.generate();
execFileSync("solana", ["transfer", "-u", "devnet", "--keypair", `${process.env.HOME}/.config/solana/parachute-devnet.json`, "--allow-unfunded-recipient", kp.publicKey.toBase58(), "0.06"], { stdio: "ignore" });
console.log("guest", kp.publicKey.toBase58());
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(([k]) => { localStorage.setItem("pc-guest", k); localStorage.setItem("pc-last-wallet", "guest"); }, [bs58.encode(kp.secretKey)]);
const shot = (n, full = true) => p.screenshot({ path: `scripts/.tmp/shots/${n}.png`, fullPage: full });
await p.goto(`${URL}/app/trade`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(5000);
await shot("t1-ticket");
const btn = p.locator(".ticket button.btn-lg");
console.log("button:", await btn.textContent());
console.log("chute:", (await p.locator(".chute-copy").first().textContent())?.slice(0, 160));
let t = Date.now();
await btn.click();
await p.waitForSelector(".toast-ok, .toast-err", { timeout: 150000 });
console.log("result:", await p.locator(".toast").first().textContent(), `${((Date.now() - t) / 1000).toFixed(1)}s`);
console.log("steps:", (await p.locator(".sr").allTextContents()).join(" | "));
await p.waitForTimeout(4000);
await shot("t2-position");
await p.goto(`${URL}/app/markets`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(5000);
await shot("t3-markets");
await p.goto(`${URL}/app/positions`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(5000);
await shot("t4-portfolio");
// sell the YES back, then close the perp
const sell = p.locator(".mk-hold button").first();
if (await sell.count()) {
  console.log("sell:", await sell.textContent());
  await sell.click();
  await p.waitForSelector(".toast-ok, .toast-err", { timeout: 60000 });
  console.log("sell result:", await p.locator(".toast").last().textContent());
}
await p.waitForTimeout(2000);
const close = p.locator(".poscard .pc-close button").last();
if (await close.count()) {
  await close.click();
  await p.waitForTimeout(4000);
  console.log("after close toasts:", (await p.locator(".toast").allTextContents()).join(" | "));
}
await shot("t5-after");
if (errs.length) console.log("page errors:", errs.slice(0, 5));
await b.close();
