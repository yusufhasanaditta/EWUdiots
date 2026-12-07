/* Offered Courses (#/offered): every course of a semester like the portal's Offered Courses page — pick a department,
   see each section's faculty, time, room and seats left. Live seats come from the student's own portal sync (Sync →
   Offered courses); otherwise the newest course list the app has (src/main.js loadOffered). */
const DAY = { S: "Sun", M: "Mon", T: "Tue", W: "Wed", R: "Thu", F: "Fri", A: "Sat" };
const PAGE = 40;

export function install(ctx) {
  const { pages, icon, esc, $ } = ctx;
  const S = () => ctx.S;
  const st = { sem: "", dept: "", q: "", open: false, shown: PAGE };
  const days = (d) => [...String(d || "")].map((x) => DAY[x] || x).join(" ");
  // The student's own department first: the most common prefix in their routine and grades.
  function myDept() {
    const n = {};
    [...S().routine, ...S().grades].forEach((r) => { const p = String(r.code || "").match(/^[A-Z]+/)?.[0]; if (p) n[p] = (n[p] || 0) + 1; });
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  }
  const left = (s) => (s.capacity ? Math.max(0, s.capacity - (s.taken || 0)) : null);

  function filtered(cat) {
    const q = st.q.trim().toUpperCase().replace(/\s+/g, " ");
    return cat.courses.filter((c) => (!st.dept || c.dept === st.dept)
      && (!st.open || c.sections.some((s) => left(s) > 0))
      && (!q || c.code.includes(q.replace(/\s/g, "")) || titleOf(cat, c).toUpperCase().includes(q) || c.sections.some((s) => String(s.faculty || "").toUpperCase() === q)));
  }
  const titleOf = (cat, c) => [cat.planner?.[c.code]?.title, c.title].find((t) => t && t !== c.code) || "";

  const section = (s) => {
    const l = left(s), full = l === 0, pct = s.capacity ? Math.min(100, Math.round((100 * (s.taken || 0)) / s.capacity)) : 0;
    return `<li class="oc-sec${full ? " full" : ""}">
      <span class="oc-no">Sec ${esc(s.sec)}</span>
      <span class="oc-when">${s.slots.map((t) => `<span>${icon("clock", "sm")}${t.lab ? " Lab:" : ""} ${esc(days(t.days))} ${esc(ctx.fmt12(t.start))}–${esc(ctx.fmt12(t.end))}${t.room ? ` · <b>${esc(t.room)}</b>` : ""}</span>`).join("")}
        <span class="xs">${icon("user", "sm")} ${esc(ctx.facName(s.faculty) || "TBA")}${s.faculty && ctx.facName(s.faculty) !== s.faculty ? ` (${esc(s.faculty)})` : ""}</span></span>
      <span class="oc-seat">${l === null ? `<span class="xs">Seats not listed</span>` : `<b class="num ${full ? "bad" : l <= 5 ? "warn" : "ok"}">${full ? "Full" : `${l} left`}</b>
        <span class="oc-bar" aria-hidden="true"><i style="transform:scaleX(${pct / 100})"></i></span><span class="xs num">${s.taken || 0}/${s.capacity}</span>`}</span></li>`;
  };
  const course = (cat, c) => {
    const free = c.sections.reduce((a, s) => a + (left(s) || 0), 0), openSecs = c.sections.filter((s) => left(s) > 0).length;
    return `<details class="card oc-course" style="--cc:${ctx.colorFor(c.code)}"><summary>
        <div class="grow min0"><h3>${esc(c.code)}</h3><p class="small ellipsis">${esc(titleOf(cat, c))}</p></div>
        <div class="oc-sum"><span class="pill ${openSecs ? "green" : "red"}">${openSecs ? `${free} seat${free === 1 ? "" : "s"} free` : "All full"}</span><span class="xs">${c.sections.length} section${c.sections.length === 1 ? "" : "s"} · ${c.cr} cr</span></div>
        <span class="oc-chev">${icon("chevR", "sm")}</span></summary>
      <ul class="oc-secs">${c.sections.map(section).join("")}</ul></details>`;
  };
  function listHtml(cat) {
    const list = filtered(cat);
    if (!list.length) return `<div class="card">${ctx.empty("icon:search", "No courses match", st.open ? "Every section is full. Untick \"Open seats only\" to see them all." : "Try another department, or clear the search.")}</div>`;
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
    const head = ctx.head("Offered Courses", "Every section's time, room, faculty and seats left.", `<a class="btn sm outline" href="#/sync">${icon("sync", "sm")} Live seats</a>`);
    if (!cat) return `${head}<div class="card">${ctx.empty("icon:books", idx.length || st.sem ? "Loading offered courses…" : "No course list yet", "Sign in to the portal from Sync and tick “Offered courses” to read every department with live seats.", `<a class="btn primary" href="#/sync">${icon("sync")} Sync from the portal</a>`)}</div>`;
    if (st.dept === "" && !st.touched) st.dept = cat.courses.some((c) => c.dept === myDept()) ? myDept() : "";
    const depts = [...new Set(cat.courses.map((c) => c.dept))].sort();
    return `${head}
      <section class="card oc-filters">
        <div class="grid g3">
          <label class="field">Semester<select class="select" id="oc-sem">${idx.map((x) => `<option value="${esc(x.sem)}" ${x.sem === st.sem ? "selected" : ""}>${esc(x.sem.replace("-", " "))}</option>`).join("")}</select></label>
          <label class="field">Department<select class="select" id="oc-dept"><option value="">All departments</option>${depts.map((d) => `<option value="${esc(d)}" ${d === st.dept ? "selected" : ""}>${esc(d)}</option>`).join("")}</select></label>
          <label class="field">Search<input class="input" id="oc-q" type="search" value="${esc(st.q)}" placeholder="CSE110, a title, or faculty initial" autocomplete="off"></label>
        </div>
        <label class="check-row mt-s"><input type="checkbox" class="check" id="oc-open" ${st.open ? "checked" : ""}> <span><b>Open seats only</b></span></label>
        <p class="xs oc-src">${source(cat)}</p>
      </section>
      <div id="oc-out" class="mt">${listHtml(cat)}</div>`;
  };
  pages.offered.mount = (el) => {
    const cat = () => ctx.catalogOf(st.sem);
    const redraw = () => { const o = $("#oc-out", el); if (o && cat()) { o.innerHTML = listHtml(cat()); wireMore(); } };
    const wireMore = () => $("#oc-more", el)?.addEventListener("click", () => { st.shown += PAGE; redraw(); });
    $("#oc-sem", el)?.addEventListener("change", (e) => { st.sem = e.target.value; st.shown = PAGE; ctx.rerender(); });
    $("#oc-dept", el)?.addEventListener("change", (e) => { st.dept = e.target.value; st.touched = true; st.shown = PAGE; redraw(); });
    $("#oc-open", el)?.addEventListener("change", (e) => { st.open = e.target.checked; st.shown = PAGE; redraw(); });
    $("#oc-q", el)?.addEventListener("input", (e) => { st.q = e.target.value; st.shown = PAGE; redraw(); });
    wireMore();
  };
}
