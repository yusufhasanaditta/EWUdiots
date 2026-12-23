// Contact sheets of the screens ux-audit.mjs captured, to look over many at once: node scripts/contact-sheet.mjs small 7
import puppeteer from "puppeteer-core";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const [dev = "small", cols = "7", per = "21"] = process.argv.slice(2), dir = resolve(".shots/ux");
const files = readdirSync(dir).filter((f) => f.startsWith(dev + "-") && f.endsWith(".png"));
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const p = await b.newPage(); await p.setViewport({ width: 1900, height: 1000 });
for (let i = 0; i < files.length; i += +per) {
  await p.setContent(`<body style="margin:0;background:#ddd;font:14px sans-serif;display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px">${files.slice(i, i + +per).map((f) => `<figure style="margin:0"><figcaption>${f.slice(dev.length + 1, -4)}</figcaption><img style="width:100%" src="data:image/png;base64,${readFileSync(`${dir}/${f}`).toString("base64")}"></figure>`).join("")}`);
  writeFileSync(`${dir}/_sheet-${dev}-${i / +per}.png`, await p.screenshot({ fullPage: true }));
}
await b.close();
