/* Landing page: install prompt, platform hints, the day walk-through, live news, version and admin-managed text. */
const $ = (s) => document.querySelector(s);

// Install as an app (Chrome / Edge / Android). The browser decides when this is offered.
let deferred = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); deferred = e;
  const b = $("#install-btn"); if (b) b.hidden = false;
  const h = $("#install-hint"); if (h) h.hidden = true;
});
$("#install-btn")?.addEventListener("click", async () => {
  if (!deferred) return;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  if (outcome === "accepted") { $("#install-btn").hidden = true; $("#install-text").textContent = "Installed. Find EWUdiots in your apps."; }
});
window.addEventListener("appinstalled", () => { const b = $("#install-btn"); if (b) b.hidden = true; });
if (matchMedia("(display-mode: standalone)").matches) { const h = $("#install-hint"); if (h) h.textContent = "You're already using the installed app."; }
if (/iPhone|iPad|iPod/.test(navigator.userAgent)) { const h = $("#install-hint"); if (h) h.textContent = "On iPhone and iPad: Safari → Share → Add to Home Screen."; }

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
// Campus news cards and alumni numbers (same data the app uses).
const lnews = $("#lnews");
if (lnews) fetch("/api/news").then((r) => r.json()).then((j) => {
  const list = (j.news || []).slice(0, 3); if (!list.length) throw new Error("empty");
  lnews.innerHTML = list.map((n) => `<a class="ncard" href="${esc(n.url)}" target="_blank" rel="noopener">${n.image ? `<span class="nimg"><img src="${esc(n.image)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>` : ""}<span class="nbody"><span class="ntag">${esc(n.tag)} · ${fmt(n.date)}</span><b>${esc(n.title)}</b></span></a>`).join("");
}).catch(() => { lnews.innerHTML = `<p class="empty">News loads on the live site. <a href="https://www.ewubd.edu/news" target="_blank" rel="noopener">Read EWU news on ewubd.edu</a>.</p>`; });
fetch("/data/alumni.json").then((r) => r.json()).then((j) => {
  const a = j.alumni || [], F = j.fields || [], col = (k) => a.map((r) => r[F.indexOf(k)]);
  const set = (id, n) => { const el = $(id); if (el) { el.dataset.to = n; el.textContent = n; } };
  set("#al-n", a.length); set("#al-c", new Set(col("country")).size); set("#al-o", new Set(col("org")).size);
}).catch(() => {});
// Sticky header: shadow after scrolling; on phones it hides while scrolling down and returns on the way up.
const top = $(".top");
let lastY = scrollY;
addEventListener("scroll", () => {
  if (!top) return;
  const y = scrollY;
  top.classList.toggle("scrolled", y > 8);
  if (innerWidth < 768 && y > 120 && y > lastY + 6) top.classList.add("hide");
  else if (y < lastY - 6 || y < 120) top.classList.remove("hide");
  lastY = y;
}, { passive: true });

/* Your day: the phone beside the list shows the screen of the stop in the middle of the window (wide screens only;
   on phones each stop carries its own picture). */
const stops = [...document.querySelectorAll("[data-shot]")], shots = [...document.querySelectorAll("[data-phone] img")];
if (stops.length && "IntersectionObserver" in window) {
  const show = (li) => { stops.forEach((x) => x.classList.toggle("on", x === li)); shots.forEach((im, i) => im.classList.toggle("on", i === Number(li.dataset.shot))); };
  show(stops[0]);
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) show(e.target); }), { rootMargin: "-45% 0px -45% 0px" });
  stops.forEach((x) => io.observe(x));
}
// The sync example fills in, semester by semester, the first time it is seen.
const sems = $("[data-sems]");
if (sems && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  sems.classList.add("wait");
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { sems.classList.remove("wait"); io.disconnect(); } }, { threshold: .3 });
  io.observe(sems);
}

if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("/sw.js").catch(() => {});

/* Website content and theme managed in the admin panel (Website section): text, FAQ, announcement bar, contact and
   social links. Read straight from the public site_settings table; the page keeps its built-in text if that fails. */
import { applyBrand } from "./theme.js";
const SB = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const safeUrl = (u) => (/^(https:\/\/|mailto:|\/|#)/.test(u || "") ? u : "");
function applySite(c = {}) {
  document.querySelectorAll("[data-cms]").forEach((el) => { const v = c[el.dataset.cms]; if (typeof v === "string" && v.trim()) el.textContent = v.trim(); });
  if (Array.isArray(c.faq) && c.faq.length) {
    const box = document.querySelector("[data-cms-list='faq']");
    if (box) box.replaceChildren(...c.faq.filter((f) => f.q && f.a).map((f) => { const d = document.createElement("details"), s = document.createElement("summary"), p = document.createElement("p"); s.textContent = f.q; p.textContent = f.a; d.append(s, p); return d; }));
  }
  if (/^[^@\s]+@[^@\s]+$/.test(c.contact_email || "")) document.querySelectorAll("[data-cms-mail]").forEach((a) => { a.href = "mailto:" + c.contact_email; });
  const soc = document.querySelector("[data-cms-social]"), links = [["facebook", "Facebook"], ["instagram", "Instagram"], ["linkedin", "LinkedIn"], ["youtube", "YouTube"]].filter(([k]) => /^https:\/\//.test(c[k] || ""));
  if (soc && links.length) { soc.replaceChildren(...links.map(([k, l]) => Object.assign(document.createElement("a"), { href: c[k], textContent: l, rel: "noopener", target: "_blank" }))); soc.hidden = false; }
  if (c.announce_on && c.announce_text) {
    const bar = document.createElement("div"); bar.className = "announce";
    const t = document.createElement("span"); t.textContent = c.announce_text; bar.append(t);
    const link = safeUrl(c.announce_link); if (link) bar.append(Object.assign(document.createElement("a"), { href: link, textContent: c.announce_cta || "Learn more" }));
    document.body.prepend(bar);
  }
}
if (SB && KEY) fetch(`${SB}/rest/v1/site_settings?select=key,value&key=in.(site,theme)`, { headers: { apikey: KEY, authorization: `Bearer ${KEY}` } })
  .then((r) => (r.ok ? r.json() : [])).then((rows) => { const m = Object.fromEntries(rows.map((r) => [r.key, r.value])); if (m.theme) applyBrand(m.theme); if (m.site) applySite(m.site); }).catch(() => {});
// Anonymous page view for the admin Analytics page (see api/track.js; no cookies, skipped with "Do Not Track").
if (import.meta.env.PROD && navigator.doNotTrack !== "1") fetch("/api/track", { method: "POST", keepalive: true, headers: { "content-type": "text/plain" }, body: JSON.stringify({ path: location.pathname, ref: document.referrer }) }).catch(() => {});

// Download panel: QR code to the APK (scan it from a computer) and the live version number.
import qrcode from "qrcode-generator";
const qrBox = document.getElementById("dl-qr");
if (qrBox) { const q = qrcode(0, "M"); q.addData(location.origin + "/download/android"); q.make(); qrBox.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
fetch("/version.json", { cache: "no-store" }).then((r) => r.json()).then((j) => { const v = document.getElementById("dl-ver"); if (v && j.version) v.textContent = `Version ${j.version}`;
  const h = document.getElementById("new-ver"), ul = document.getElementById("new-list"); if (h && j.version) h.textContent = `In version ${j.version}`;
  if (ul && j.notes?.length) ul.replaceChildren(...j.notes.map((n) => Object.assign(document.createElement("li"), { textContent: n }))); }).catch(() => {});
// Feature grid: the same animated Kubai icons as the app's tiles (hovering a tile animates its icon).
import { kubaiPlaceholder, hydrate as hydrateIcons } from "./kicons.ts";
document.querySelectorAll(".bento .tile").forEach((tile) => {
  const ic = tile.querySelector(".ic"), name = ic?.querySelector("use")?.getAttribute("href")?.replace("#i-", "") || "";
  const tone = { "t-purple": "purple", "t-blue": "blue", "t-orange": "orange", "t-green": "green", "t-pink": "pink", "t-teal": "teal", "t-yellow": "yellow", "t-red": "red" }[[...(ic?.classList || [])].find((c) => c.startsWith("t-")) || ""] || "purple";
  const k = ic && kubaiPlaceholder(name, tone, 28);
  if (k) { ic.innerHTML = k; ic.classList.add("ki"); tile.setAttribute("data-kubai-trigger", ""); }
});
hydrateIcons(document);
