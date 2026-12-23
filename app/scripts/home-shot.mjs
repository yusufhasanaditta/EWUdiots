// One or more screens, quickly: node scripts/home-shot.mjs [routes,comma] [widths,comma] [YYYY-MM-DDTHH:MM] → .shots/ux/one-<route>-<width>.png and any JS error.
// One small browser, for machines short on memory. Needs `vite build --mode test` first. STATE=file.json starts from saved app data; THEME=dark, LANG_BN=1 optional.
import puppeteer from "puppeteer-core"; import { preview } from "vite"; import { resolve } from "node:path"; import { readFileSync } from "node:fs"; import { seed, fakeNow } from "./demo-seed.mjs";
const [route = "home", widths = "393", now = ""] = process.argv.slice(2), T0 = Date.now(), log = (...a) => console.log(`${Math.round((Date.now() - T0) / 1000)}s`, ...a), LIMIT = Number(process.env.MAX_S || 100) * 1000;
await preview({ root: resolve("."), logLevel: "silent", preview: { port: 4181, strictPort: true } });
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, protocolTimeout: LIMIT, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", "--disable-gpu", "--disable-extensions", "--renderer-process-limit=1", "--no-first-run", "--disable-background-networking"] });
const stop = setTimeout(async () => { log("stopped at the time limit"); await b.close().catch(() => {}); process.exit(1); }, LIMIT);
try {
  const p = (await b.pages())[0]; p.setDefaultTimeout(LIMIT); if (now) await p.evaluateOnNewDocument(fakeNow, new Date(now) - Date.now());
  p.on("pageerror", (e) => log("ERR", e.message)); p.on("console", (m) => { if (m.type() === "error" && !/net::|Failed to load/.test(m.text())) log("ERR", m.text(), m.stackTrace()[0]?.url || ""); });
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const opts = { theme: process.env.THEME || "light", lang: process.env.LANG_BN ? "bn" : "en" };
  if (process.env.STATE) { const s = JSON.parse(readFileSync(process.env.STATE, "utf8")); s.theme = opts.theme; s.settings.lang = opts.lang; await p.evaluateOnNewDocument((x) => { try { localStorage.setItem("ewudiots.v2", x); } catch { /* about:blank */ } }, JSON.stringify(s)); }
  else { await p.goto("http://localhost:4181/app.html#/sync", { waitUntil: "domcontentloaded" }); await p.waitForSelector("#sy-demo"); await p.click("#sy-demo"); await new Promise((r) => setTimeout(r, 400)); await p.evaluate(seed, opts); }
  let first = true;
  for (const w of widths.split(",").map(Number)) { await p.setViewport({ width: w, height: w < 961 ? 800 : 900 }); for (const r of route.split(",")) {
    if (first) { await p.goto("about:blank"); await p.goto(`http://localhost:4181/app.html#/${r}`, { waitUntil: "domcontentloaded" }); first = false; } else await p.evaluate((x) => { location.hash = "#/" + x; }, r);
    await p.waitForSelector(`[data-page="${r.split("?")[0]}"]`); await new Promise((x) => setTimeout(x, 700));
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.screenshot({ path: `.shots/ux/one-${r.replace(/\W/g, "_")}-${w}.png`, fullPage: true }); log(r, w, wide > 0 ? `SCROLLS SIDEWAYS by ${wide}px` : "ok");
  } }
} catch (e) { log("ERR", e.message); }
clearTimeout(stop); await Promise.race([b.close().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]); process.exit(0);
