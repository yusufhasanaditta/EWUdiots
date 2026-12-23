// UX audit of every app screen (demo data) at six widths, 360px to 1920px, side by side: small tap targets, content past the screen edge,
// text drawn over text, text past its card, unnamed buttons/links, images without alt, unlabelled fields, text cut off without "…", JS errors.
// Usage: [WIDTHS=small,desk] [THEME=dark] [NOW=2026-10-05T09:40] (pretend it is that time) node scripts/ux-audit.mjs [routes…]   (run `vite build --mode test` first). Report: .shots/ux/report.json
import puppeteer from "puppeteer-core";
import { preview } from "vite";
import { resolve } from "node:path";
import { seed, fakeNow } from "./demo-seed.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
const OUT = resolve(".shots/ux"); mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
const ROUTES = ["home", "routine", "courses", "course?c=CSE207", "marks", "grades", "degree", "whatif", "planner", "offered", "attendance", "plan", "combos", "tasks", "fees", "fee",
  "vault", "rooms", "faculty", "prof?i=NHR", "focus", "cards", "exams", "me", "more", "profile", "notifications", "sync", "help", "about", "cover",
  "notices", "news", "calendar", "map", "idcard", "alarms", "ask", "events", "classroom", "insights", "security", "alumni",
  "blog", "jobs", "mentors", "alumhub", "office", "teach", "write", "role", "scholarship", "courses?t=sem", "seatradar", "targeter", "exchange", "coursegroups"];
await preview({ root: resolve("."), logLevel: "silent", preview: { port: 4178, strictPort: true } });
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", "--disable-gpu", "--disable-extensions", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const report = {}; let checked = 0;
const touch = { deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const SIZES = [["small", { width: 360, height: 700, ...touch }], ["phone", { width: 393, height: 852, ...touch }], ["large", { width: 430, height: 932, ...touch }],
  ["tablet", { width: 768, height: 1024, ...touch }], ["desk", { width: 1366, height: 900 }], ["wide", { width: 1920, height: 1080 }]]
  .filter(([d]) => !process.env.WIDTHS || process.env.WIDTHS.split(",").includes(d));
// Each worker gets its own browser context (its own localStorage); reduced motion, so layouts are settled when measured.
const LIST = ROUTES.filter((x) => !only.length || only.includes(x)), HALVES = LIST.length > 8 ? 2 : 1;
const JOBS = SIZES.flatMap(([dev, vp]) => Array.from({ length: HALVES }, (_, i) => [dev, vp, LIST.filter((_, j) => j % HALVES === i)]));
const work = async ([dev, vp, routes]) => {
  const p = await (await b.createBrowserContext()).newPage(); await p.setViewport(vp);
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  let errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|favicon|Failed to load|net::/.test(m.text())) errs.push(m.text()); });
  if (process.env.NOW) await p.evaluateOnNewDocument(fakeNow, new Date(process.env.NOW) - Date.now());
  await p.goto("http://localhost:4178/app.html#/sync", { waitUntil: "domcontentloaded" });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: "domcontentloaded" }); await wait(300);
  await p.$eval("#sy-demo", (x) => x.click()).catch(() => {}); await wait(500);
  await p.evaluate(seed, { theme: process.env.THEME });
  await p.reload({ waitUntil: "domcontentloaded" }); await wait(300);
  if (process.env.THEME) await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, process.env.THEME);
  for (const r of routes) {
    errs = [];
    await p.evaluate((x) => { location.hash = "#/" + x; }, r); await wait(/map|cover|idcard/.test(r) ? 900 : 350);
    const found = await p.evaluate((phone) => {
      const out = { small: [], wide: [], unnamed: [], noalt: [], nolabel: [], clipped: [], overlap: [], spill: [], page: document.querySelector("[data-page]")?.dataset.page };
      const vis = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.opacity !== "0" && s.visibility !== "hidden" && s.display !== "none" && !el.closest("[hidden], .sr-only"); };
      const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.innerText || el.querySelector("img[alt]")?.alt || el.value || "").trim();
      const desc = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""} "${name(el).slice(0, 30)}"`;
      const main = document.querySelector("#main") || document.body;
      for (const el of main.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab]")) {
        if (!vis(el)) continue;
        const r = el.getBoundingClientRect();
        const inline = el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p, li, span.xs, small");
        if (phone && !inline && (r.width < 44 || r.height < 44) && !(r.width >= 24 && r.height >= 24 && el.closest(".seg, .chips"))) {
          // A smaller button is fine if an invisible hit area (::before/::after) makes it 44px.
          const pad = ["::before", "::after"].some((ps) => { const s = getComputedStyle(el, ps); return s.content !== "none" && s.position === "absolute"; });
          if (!pad) out.small.push(`${desc(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        if (!name(el) && !el.labels?.length && !el.getAttribute("aria-labelledby")) out.unnamed.push(desc(el));
        if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !el.labels?.length && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby") && el.type !== "checkbox") out.nolabel.push(desc(el));
      }
      for (const el of main.querySelectorAll("*")) {
        if (!vis(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.right > innerWidth + 1 && !el.closest("[style*='overflow'], .seg, .cl-seg, .sem-track, .news-strip, .table-wrap, .hscroll, .chips, .mtiles, .strip, [class*='scroll'], [class*='rail'], [class*='track']")) {
          let p = el.parentElement, scroller = false;
          while (p && p !== main) { const ox = getComputedStyle(p).overflowX; if (ox === "auto" || ox === "scroll" || ox === "hidden") { scroller = true; break; } p = p.parentElement; }
          if (!scroller) out.wide.push(`${desc(el)} right=${Math.round(r.right)}`);
        }
        const s = getComputedStyle(el);
        if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && (s.overflow === "hidden" || s.overflowX === "hidden") && s.textOverflow !== "ellipsis") out.clipped.push(desc(el));
      }
      // Text drawn over other text, and text that runs past the edge of its card (both missed by the overflow check).
      const texts = [...main.querySelectorAll("b, strong, span, p, h1, h2, h3, h4, small, label, a")].filter((el) => vis(el) && el.children.length === 0 && el.innerText.trim() && !el.closest("details:not([open]) > :not(summary), .sr-only, svg, .fluid, .tide, .sky, .marquee, [aria-hidden=true]"));
      const box = texts.map((el) => { const rg = document.createRange(); rg.selectNodeContents(el); return rg.getBoundingClientRect(); });
      const clamped = texts.map((el) => getComputedStyle(el).webkitLineClamp !== "none");
      for (let i = 0; i < texts.length; i++) {
        const a = box[i], card = texts[i].closest(".card");
        if (card) { const c = card.getBoundingClientRect(); if (a.right > c.right + 2 && getComputedStyle(card).overflow === "visible" && getComputedStyle(texts[i]).overflow === "visible") out.spill.push(desc(texts[i])); }
        for (let j = i + 1; j < texts.length; j++) {
          const b = box[j];
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (w > 4 && h > 4 && !clamped[i] && !clamped[j]) out.overlap.push(desc(texts[i]) + " × " + desc(texts[j]));
        }
      }
      for (const img of main.querySelectorAll("img")) if (!img.hasAttribute("alt") && vis(img)) out.noalt.push(img.src.split("/").pop());
      for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = [...new Set(out[k])].slice(0, 12);
      return out;
    }, Boolean(vp.hasTouch));
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) found.hscroll = true;
    if (errs.length) found.errors = errs.slice(0, 5);
    const issues = Object.entries(found).filter(([k, v]) => k !== "page" && (Array.isArray(v) ? v.length : v));
    if (issues.length) (report[r] = report[r] || {})[dev] = Object.fromEntries(issues);
    checked++;
    // NOSHOT=1 only measures. A screenshot that fails costs that picture, not the report.
    if (!process.env.NOSHOT && (["small", "tablet", "desk"].includes(dev) || only.length)) await p.screenshot({ path: `${OUT}/${dev}-${r.replace(/[?=&]/g, "_")}.png` }).catch((e) => console.log("no picture:", dev, r, e.message.slice(0, 60)));
  }
  await p.close();
};
// One page at a time: more than that swaps on an 8 GB laptop and everything crawls. PAR=4 on a bigger machine.
// The browser always closes, also after 100 s or an error, so a stuck run never leaves one behind.
const seconds = Number(process.env.MAX_S) || 100;
const stop = setTimeout(() => { console.log(`Stopped after ${seconds} s: the report is partial. Run fewer routes or widths, or set MAX_S.`); finish(1); }, seconds * 1000);
async function finish(code) { clearTimeout(stop); await b.close().catch(() => {}); summary(); process.exit(code); }
await Promise.all(Array.from({ length: Number(process.env.PAR) || 1 }, async () => { for (let j; (j = JOBS.shift());) await work(j); })).catch((e) => { console.error(e); return finish(1); });
await finish(0);
function summary() {
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
const count = (k) => Object.values(report).reduce((a, d) => a + Object.values(d).reduce((x, v) => x + (Array.isArray(v[k]) ? v[k].length : v[k] ? 1 : 0), 0), 0);
console.log(`${checked} screens checked`); console.log(["small", "wide", "overlap", "spill", "unnamed", "noalt", "nolabel", "clipped", "hscroll", "errors"].map((k) => `${k}: ${count(k)}`).join(" · "));
}
