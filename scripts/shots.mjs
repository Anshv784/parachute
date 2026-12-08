// Screenshot pages with the system Chrome (headless). Usage: node scripts/shots.mjs [path...]
import { chromium } from "playwright";
const URL = process.env.URL || "http://localhost:5181";
const paths = process.argv.slice(2).length ? process.argv.slice(2) : ["/"];
const b = await chromium.launch({ channel: "chrome", headless: true });
for (const w of [1440, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: w > 500 ? 900 : 844 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  for (const path of paths) {
    await p.goto(URL + path, { waitUntil: "domcontentloaded" }).catch(() => {});
    await p.waitForTimeout(3500);
    const name = `${path.replace(/\W+/g, "_") || "root"}-${w}`;
    await p.screenshot({ path: `scripts/.tmp/shots/${name}.png`, fullPage: true });
    console.log("shot", name);
  }
  if (errs.length) console.log("errors:", [...new Set(errs)].slice(0, 8).join("\n"));
  await p.close();
}
await b.close();
