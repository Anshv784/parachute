// Rebuild app/src/data/betas.json: each memecoin's beta to SOL from a year of CoinGecko daily
// closes, fit on the first half and tested on the second (how much of the variance a SOL
// hedge sized at that beta removes, and the worst-SOL-days result with and without it).
import { writeFileSync } from "fs";
const IDS = ["bonk", "dogwifcoin", "popcat", "fartcoin", "cat-in-a-dogs-world", "book-of-meme", "pudgy-penguins", "official-trump", "gigachad-2", "moo-deng", "peanut-the-squirrel", "goatseus-maximus", "jupiter-exchange-solana", "useless-3"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers: { accept: "application/json" } });
    if (r.ok) return r.json();
    await sleep(15000 * (i + 1));
  }
  throw new Error(`failed ${url}`);
}
const closes = async (id) => (await get(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=365&interval=daily`)).prices.map((p) => [Math.floor(p[0] / 86400000), p[1]]);
const rets = (s) => { const m = new Map(s); const out = new Map(); for (const [d, p] of s) if (m.has(d - 1)) out.set(d, Math.log(p / m.get(d - 1))); return out; };
const sol = rets(await closes("solana"));
await sleep(7000);
const out = { generated: new Date().toISOString().slice(0, 10), source: "CoinGecko daily closes, 365d; beta fit on first half, tested on second half", tokens: [] };
for (const id of IDS) {
  try {
    const info = await get(`https://api.coingecko.com/api/v3/coins/${id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`);
    await sleep(7000);
    const r = rets(await closes(id));
    await sleep(7000);
    const days = [...r.keys()].filter((d) => sol.has(d)).sort((a, b) => a - b);
    if (days.length < 120) { console.log("skip", id, days.length); continue; }
    const half = Math.floor(days.length / 2);
    const fit = days.slice(0, half), test = days.slice(half);
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const xs = fit.map((d) => sol.get(d)), ys = fit.map((d) => r.get(d));
    const mx = mean(xs), my = mean(ys);
    let cov = 0, vx = 0; xs.forEach((x, i) => { cov += (x - mx) * (ys[i] - my); vx += (x - mx) ** 2; });
    const beta = cov / vx;
    const tr = test.map((d) => r.get(d)), ts = test.map((d) => sol.get(d));
    const v = (a) => { const m = mean(a); return mean(a.map((x) => (x - m) ** 2)); };
    const hedged = tr.map((x, i) => x - beta * ts[i]);
    const reduction = 1 - v(hedged) / v(tr);
    const worst = test.map((d, i) => i).sort((a, b) => ts[a] - ts[b]).slice(0, 10);
    const sum = (idx, f) => idx.reduce((s, i) => s + f(i), 0);
    const solMint = info.platforms?.solana || "";
    out.tokens.push({ id, symbol: info.symbol.toUpperCase(), name: info.name, mint: solMint, image: info.image?.small || "", beta: +beta.toFixed(2), varianceCut: +reduction.toFixed(2), worst10: { bag: +(sum(worst, (i) => tr[i]) * 100).toFixed(0), hedged: +(sum(worst, (i) => hedged[i]) * 100).toFixed(0), sol: +(sum(worst, (i) => ts[i]) * 100).toFixed(0) }, days: days.length });
    console.log(id, beta.toFixed(2), reduction.toFixed(2));
  } catch (e) { console.log("err", id, e.message); }
}
writeFileSync(new URL("../app/src/data/betas.json", import.meta.url), JSON.stringify(out, null, 1));
console.log("wrote", out.tokens.length);
