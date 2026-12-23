/* Offered Courses (#/offered): every course of a semester like the portal's Offered Courses page — pick a department,
   see each section's faculty, time, room and seats left. Live seats come from the student's own portal sync (Sync →
   Offered courses); otherwise the newest course list the app has (src/main.js loadOffered). Each section says whether it
   clashes with the student's own classes for that semester, and can be watched for a seat (#/seatradar lists those). */
import { clashesWith, seatsLeft } from "./smart.ts";
const DAY = { S: "Sun", M: "Mon", T: "Tue", W: "Wed", R: "Thu", F: "Fri", A: "Sat" };
const PAGE = 40;

export function install(ctx) {
  const { pages, icon, esc, $, $$, toast } = ctx;
  const S = () => ctx.S;
  const st = { sem: "", dept: "", q: "", open: false, fits: false, shown: PAGE };
  const days = (d) => [...String(d || "")].map((x) => DAY[x] || x).join(" ");
  // The student's own department first: the most common prefix in their routine and grades.
  function myDept() {
    const n = {};
    [...S().routine, ...S().grades].forEach((r) => { const p = String(r.code || "").match(/^[A-Z]+/)?.[0]; if (p) n[p] = (n[p] || 0) + 1; });
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  }
  const left = (s) => (s.capacity ? Math.max(0, s.capacity - (s.taken || 0)) : null);

  /* The student's own classes in the semester on screen: the current routine, else sections pinned in the planner, else
     that semester's schedule from the portal. Empty when there's nothing to compare with. */
  let mine = [];
  function myBlocks() {
    const St = S(), P = St.planner;
    if (st.sem === St.routineSem) return ctx.expand(ctx.activeRoutine());
    const O = ctx.catalogOf(st.sem)?.planner || {}, pins = P.sem === st.sem ? Object.entries(P.pins || {}) : [];
    const pinned = pins.flatMap(([c, sec]) => { const x = O[c]?.sections.find((s) => String(s.sec) === String(sec)); return x ? ctx.sectionBlocks(c, x) : []; });
    return pinned.length ? pinned : ctx.expand(St.history?.[st.sem] || []);
  }
  const clash = (code, s) => (mine.length ? clashesWith(ctx.expand(s.slots.map((x) => ({ ...x, code }))), mine) : []);
  const own = (code) => mine.some((b) => b.code === code);
  const watched = (code, sec) => (S().seatRadar || []).some((x) => x.code === code && String(x.sec) === String(sec) && (!x.sem || x.sem === st.sem));

  function filtered(cat) {
    const q = st.q.trim().toUpperCase().replace(/\s+/g, " ");
    return cat.courses.filter((c) => (!st.dept || c.dept === st.dept)
      && c.sections.some((s) => (!st.open || left(s) > 0) && (!st.fits || !clash(c.code, s).length))
      && (!q || c.code.includes(q.replace(/\s/g, "")) || titleOf(cat, c).toUpperCase().includes(q) || c.sections.some((s) => String(s.faculty || "").toUpperCase() === q)));
  }
  const titleOf = (cat, c) => [cat.planner?.[c.code]?.title, c.title].find((t) => t && t !== c.code) || "";

  const section = (code, s) => {
    const hit = clash(code, s), on = watched(code, s.sec), l = left(s), full = l === 0, pct = s.capacity ? Math.min(100, Math.round((100 * (s.taken || 0)) / s.capacity)) : 0;
    return `<li class="oc-sec${full ? " full" : ""}">
      <span class="oc-no">Sec ${esc(s.sec)}</span>
      <span class="oc-when">${s.slots.map((t) => `<span>${icon("clock", "sm")}${t.lab ? " Lab:" : ""} ${esc(days(t.days))} ${esc(ctx.fmt12(t.start))}–${esc(ctx.fmt12(t.end))}${t.room ? ` · <b>${esc(t.room)}</b>` : ""}</span>`).join("")}
        <span class="xs">${icon("user", "sm")} ${esc(ctx.facName(s.faculty) || "TBA")}${s.faculty && ctx.facName(s.faculty) !== s.faculty ? ` (${esc(s.faculty)})` : ""}</span>
        ${!mine.length || own(code) ? "" : hit.length ? `<span class="pill red oc-fit">${icon("alert", "sm")} Clashes with ${esc(hit.join(", "))}</span>` : `<span class="pill green oc-fit">${icon("check", "sm")} Fits your classes</span>`}</span>
      <span class="oc-seat">${l === null ? `<span class="xs">Seats not listed</span>` : `<b class="num ${full ? "bad" : l <= 5 ? "warn" : "ok"}">${full ? "Full" : `${l} left`}</b>
        <span class="oc-bar" aria-hidden="true"><i style="transform:scaleX(${pct / 100})"></i></span><span class="xs num">${s.taken || 0}/${s.capacity}</span>`}</span>
      <button class="icon-btn oc-watch" data-watch="${esc(code)}|${esc(s.sec)}" aria-pressed="${on}" aria-label="${on ? "Stop watching" : "Alert me when a seat opens in"} ${esc(code)} section ${esc(s.sec)}">${icon("bell")}</button></li>`;
  };
  const course = (cat, c) => {
    const free = c.sections.reduce((a, s) => a + (left(s) || 0), 0), openSecs = c.sections.filter((s) => left(s) > 0).length;
    return `<details class="card oc-course" style="--cc:${ctx.colorFor(c.code)}"><summary>
        <div class="grow min0"><h3>${esc(c.code)}</h3><p class="small ellipsis">${esc(titleOf(cat, c))}</p></div>
        <div class="oc-sum"><span class="pill ${openSecs ? "green" : "red"}">${openSecs ? `${free} seat${free === 1 ? "" : "s"} free` : "All full"}</span><span class="xs">${c.sections.length} section${c.sections.length === 1 ? "" : "s"} · ${c.cr} cr</span></div>
        <span class="oc-chev">${icon("chevR", "sm")}</span></summary>
      <ul class="oc-secs">${c.sections.filter((s) => (!st.open || left(s) > 0) && (!st.fits || !clash(c.code, s).length)).map((s) => section(c.code, s)).join("")}</ul></details>`;
  };
  function listHtml(cat) {
    mine = myBlocks();
    const list = filtered(cat);
    if (!list.length) return `<div class="card">${ctx.empty("icon:search", "No courses match", st.open || st.fits ? "Turn off a filter to see more sections." : "Try another department, or clear the search.")}</div>`;
    return `<p class="xs" aria-live="polite">${list.length} course${list.length === 1 ? "" : "s"}</p>
      <div class="stack oc-list">${list.slice(0, st.shown).map((c) => course(cat, c)).join("")}</div>
      ${list.length > st.shown ? `<button class="btn outline block mt" id="oc-more">Show ${Math.min(PAGE, list.length - st.shown)} more</button>` : ""}`;
  }
  function source(cat) {
    const when = ctx.fmtDate(cat.updated);
    return cat.src === "portal" ? `${icon("checkc", "sm")} Live seats from your portal sync · read ${esc(when)}`
      : `${icon("info", "sm")} Seats as of ${esc(when)}. <a href="#/sync">Sync “Offered courses”</a> for live seats.`;
  }

  pages.offered = () => {
    const idx = ctx.C.offeredSems || [];
    if (!idx.length) ctx.loadOfferedIndex().then(() => ctx.route() === "offered" && ctx.rerender());
    if (!st.sem) st.sem = (idx.find((x) => x.portal) || idx[0])?.sem || "";
    const cat = st.sem && ctx.catalogOf(st.sem);
    if (st.sem && !cat) ctx.loadOffered(st.sem);
    const head = ctx.head("Offered Courses", "Every section's time, room, faculty and seats left.", `<a class="btn sm outline" href="${ctx.syncHref("offered")}">${icon("sync", "sm")} Live seats</a>`);
    if (!cat && (st.sem || !ctx.C.offeredSems)) return `${head}<div class="stack" aria-busy="true" aria-label="Loading courses…">${[96, 72, 72, 72].map((h) => `<div class="skel" style="height:${h}px"></div>`).join("")}</div>`;
    if (!cat) return `${head}<div class="card">${ctx.empty("icon:books", "No course list yet", "Sign in to the portal from Sync and tick “Offered courses” to read every department with live seats.", `<a class="btn primary" href="#/sync">${icon("sync")} Sync from the portal</a>`)}</div>`;
    if (st.dept === "" && !st.touched) st.dept = cat.courses.some((c) => c.dept === myDept()) ? myDept() : "";
    const depts = [...new Set(cat.courses.map((c) => c.dept))].sort();
    return `${head}
      <section class="card oc-filters">
        <label class="searchbar oc-search">${icon("search")}<input class="input" id="oc-q" type="search" value="${esc(st.q)}" placeholder="Course, title or faculty initial" aria-label="Search offered courses" autocomplete="off"></label>
        <div class="oc-row">
          <label class="field">Semester<select class="select" id="oc-sem">${idx.map((x) => `<option value="${esc(x.sem)}" ${x.sem === st.sem ? "selected" : ""}>${esc(x.sem.replace("-", " "))}</option>`).join("")}</select></label>
          <label class="field">Department<select class="select" id="oc-dept"><option value="">All departments</option>${depts.map((d) => `<option value="${esc(d)}" ${d === st.dept ? "selected" : ""}>${esc(d)}</option>`).join("")}</select></label>
        </div>
        <div class="chips"><button class="chip" data-oc="open" aria-pressed="${st.open}">Open seats only</button>${myBlocks().length ? `<button class="chip" data-oc="fits" aria-pressed="${st.fits}">Fits my classes</button>` : ""}<a class="chip" href="#/seatradar">${icon("bell", "sm")} Watching ${(S().seatRadar || []).length}</a></div>
        <p class="xs oc-src">${source(cat)}</p>
      </section>
      <div id="oc-out" class="mt">${listHtml(cat)}</div>`;
  };
  pages.offered.mount = (el) => {
    const cat = () => ctx.catalogOf(st.sem);
    const redraw = () => { const o = $("#oc-out", el); if (o && cat()) { o.innerHTML = listHtml(cat()); wireMore(); } };
    const wireMore = () => $("#oc-more", el)?.addEventListener("click", () => { st.shown += PAGE; redraw(); });
    // One listener for every bell; only that button changes, so open courses stay open.
    $("#oc-out", el)?.addEventListener("click", (e) => { const b = e.target.closest("[data-watch]"); if (!b) return; const [c, s] = b.dataset.watch.split("|"); b.setAttribute("aria-pressed", ctx.watchSeat(c, s, st.sem)); });
    $("#oc-sem", el)?.addEventListener("change", (e) => { st.sem = e.target.value; st.shown = PAGE; ctx.rerender(); });
    $("#oc-dept", el)?.addEventListener("change", (e) => { st.dept = e.target.value; st.touched = true; st.shown = PAGE; redraw(); });
    $$("[data-oc]", el).forEach((b) => b.addEventListener("click", () => { const k = b.dataset.oc; st[k] = !st[k]; b.setAttribute("aria-pressed", st[k]); st.shown = PAGE; redraw(); }));
    $("#oc-q", el)?.addEventListener("input", (e) => { st.q = e.target.value; st.shown = PAGE; redraw(); });
    wireMore();
  };

  /* ───────── Seat Watch (#/seatradar): the sections you asked to be alerted about ───────── */
  pages.seatradar = () => {
    const list = S().seatRadar || [], notify = S().settings.notify;
    return `${ctx.subHead("Seat Watch", "An alert when a section you want has a seat", "#/offered")}<div class="seatw">
      ${!notify && list.length ? `<div class="alert amber"><span class="a-ic">${icon("bell")}</span><div class="grow"><b>Allow notifications</b><p>So an open seat reaches you outside the app.</p></div><button class="btn sm primary" id="sw-allow">Allow</button></div>` : ""}
      ${list.length ? `<div class="stack">${list.map((x) => { const { course, sec } = ctx.radarSection(x), n = seatsLeft(sec), when = sec ? (sec.slots || [sec]).map((t) => `${days(t.days)} ${ctx.fmt12(t.start)}`).join(", ") : "";
        return `<article class="card seatw-row" style="--cc:${ctx.colorFor(x.code)}"><div class="min0"><h3>${esc(x.code)} <span class="muted">Sec ${esc(x.sec)}</span></h3><p class="small ellipsis">${esc(course?.title || x.title || "")}</p><p class="xs">${esc([ctx.facName(sec?.faculty || x.faculty) || "TBA", when, (x.sem || "").replace("-", " ")].filter(Boolean).join(" · "))}</p></div>
          <span class="pill ${n === null ? "" : n ? "green" : "red"}">${n === null ? "Seats not listed" : n ? `${n} left` : "Full"}</span>
          <button class="icon-btn" data-unwatch="${esc(x.code)}|${esc(x.sec)}|${esc(x.sem || "")}" aria-label="Stop watching ${esc(x.code)} section ${esc(x.sec)}">${icon("x")}</button></article>`; }).join("")}</div>
        <div class="row mt"><button class="btn outline" id="sw-check">${icon("sync", "sm")} Check now</button><a class="btn ghost" href="#/offered">${icon("plus", "sm")} Watch another</a></div>`
        : `<div class="card">${ctx.empty("icon:bell", "No sections watched yet", "Open Offered Courses and tap the bell next to a section. We alert you when it has a seat.", `<a class="btn primary" href="#/offered">${icon("books")} Offered Courses</a>`)}</div>`}
      <p class="xs mt">Seat numbers come from your last portal sync or the shared course list, which refreshes about every 30 minutes. In advising week, <a href="${ctx.syncHref("offered")}">sync “Offered courses”</a> for the newest count, and always confirm on the portal.</p></div>`;
  };
  pages.seatradar.mount = (el) => {
    ctx.checkSeatRadar();
    $("#sw-allow", el)?.addEventListener("click", async () => { await ctx.enableNotifications(); ctx.rerender(); });
    $$("[data-unwatch]", el).forEach((b) => b.addEventListener("click", () => { ctx.watchSeat(...b.dataset.unwatch.split("|")); ctx.rerender(); }));
    $("#sw-check", el)?.addEventListener("click", async (e) => {
      const b = e.currentTarget; ctx.busy(b, true, "Checking…");
      await ctx.refreshOffered().catch(() => {}); await ctx.checkSeatRadar(); ctx.busy(b, false);
      if (ctx.route() === "seatradar") ctx.rerender(); toast("Checked the newest course list", "success");
    });
  };
}
