/* Academic screens: routine, advising planner (browse → selected → best combinations), CGPA, degree progress,
   what-if calculator, marks & attendance estimator, deadlines, fees. */
import { pieHtml } from "./pie.ts";
import { barsHtml } from "./charts.ts";
import { altCode } from "./curplan.ts";
import { SEM as ADV_SEM, PROGRAMS, slotFor, personalAdvising, programOf } from "./advising.ts";
import { planPicks, cfgProblem } from "./autoadvise.ts";

export function install(ctx) {
  const { pages, icon, esc, uid, $, $$, toast, openModal, closeModal, modalHead, confirmModal } = ctx;
  const S = () => ctx.S;
  const W7 = [1, 2, 3, 4, 5, 6, 0]; // Mon → Sun, as on the routine board
  const DS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  /* ═════════════ ROUTINE ═════════════ */
  let rView = "grid", rWeek = 0, rDay = new Date().getDay(), rSem = "";
  /* Every semester the portal has a class schedule for (newest first), and a picker when there's more than one. */
  const routineSems = (St) => [...new Set([St.routineSem, ...Object.keys(St.history || {}).filter((k) => St.history[k]?.length)].filter(Boolean))].sort((a, b) => ctx.semesterKey(b) - ctx.semesterKey(a));
  const semPicker = (St) => { const list = routineSems(St); return list.length > 1 ? `<select class="select sm" id="r-sem" aria-label="Semester">${list.map((x) => `<option value="${esc(x)}" ${x === (rSem || St.routineSem) ? "selected" : ""}>${esc(x.replace("-", " "))}${x === St.routineSem ? " (current)" : ctx.semesterKey(x) > ctx.semesterKey(St.routineSem) ? " (next)" : ""}</option>`).join("")}</select>` : ""; };
  /* Another semester's schedule from the portal: read only, by weekday, with each course's section and faculty. */
  function otherSemester(St, sem) {
    const rows = St.history[sem], blocks = ctx.expand(rows.map((r, i) => ({ ...r, id: r.id || `h${i}` }))), next = ctx.semesterKey(sem) > ctx.semesterKey(St.routineSem);
    const courses = [...new Map(rows.slice().sort((x, y) => Number(Boolean(y.lab)) - Number(Boolean(x.lab))).map((r) => [r.code, r])).values()].sort((a, b) => a.code.localeCompare(b.code));
    return `${ctx.head("My Routine", `${esc(sem.replace("-", " "))} · ${courses.length} Courses`, semPicker(St))}
      <div class="alert r-other ${next ? "green" : "purple"}" style="margin-bottom:12px"><span class="a-ic">${icon(next ? "sparkle" : "calendar")}</span><div class="grow"><b>${next ? "Next semester, from your portal" : "A past semester, from your portal"}</b><p>${next ? "Your advised courses for " + esc(sem.replace("-", " ")) + ". They become your routine when the semester starts." : "Read only. Your current routine is unchanged."}</p></div><button class="btn sm outline" id="r-sem-back">${icon("calendar", "sm")} Current semester</button></div>
      ${listView(blocks, true)}
      <section class="card mt"><h2 style="margin-bottom:6px">Courses</h2>${courses.map((r) => `<div class="lrow"><span style="width:4px;height:36px;border-radius:3px;background:${ctx.colorFor(r.code)}"></span><div class="body"><b>${esc(r.code)}${r.sec ? ` · Sec ${esc(r.sec)}` : ""}</b><span>${esc(r.title || "")}${r.faculty ? ` · ${esc(ctx.facName(r.faculty))}` : ""}</span></div><span class="xs">${esc(ctx.baseRoom(r.room) || "TBA")}</span></div>`).join("")}</section>`;
  }
  const weekStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + rWeek * 7); return d; };
  pages.routine = () => {
    const St = S();
    if (rSem && rSem !== St.routineSem && St.history?.[rSem]?.length) return otherSemester(St, rSem);
    if (!St.routine.length) return `${ctx.head("My Routine", St.routineSem || "")}<div class="card">${ctx.empty("mascot-reading", "No Classes Yet", "Sync your Class Schedule, build one in the advising planner, or add classes by hand.",
      `<div class="row center"><a class="btn primary" href="#/sync">${icon("sync")} Sync Portal</a><button class="btn" id="add-class">${icon("plus")} Add Class</button></div>`)}</div>`;
    const blocks = ctx.expand(St.routine);
    const clashes = new Set();
    blocks.forEach((a, i) => blocks.forEach((b, j) => { if (i < j && ctx.overlaps(a, b)) { clashes.add(a.id + a.day); clashes.add(b.id + b.day); } }));
    const nCourses = new Set(St.routine.map((r) => r.code)).size;
    const ws = weekStart(), we = new Date(ws); we.setDate(ws.getDate() + 6);
    const range = `${ws.getDate()}${ws.getMonth() !== we.getMonth() ? " " + ws.toLocaleDateString("en-GB", { month: "short" }) : ""} – ${we.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
    const rDate = new Date(ws); rDate.setDate(ws.getDate() + W7.indexOf(rDay));
    const rOff = offOf(rDate), dayBlocks = rOff ? [] : blocks.filter((b) => b.day === rDay).sort((a, b) => a.s - b.s);
    return `${ctx.demoBanner()}<div class="d-only">${ctx.head("My Routine", `${esc(St.routineSem || "")} · ${nCourses} Courses`,
      `${semPicker(St)}${ctx.seg([["grid", "Weekly View"], ["list", "List View"]], rView, "data-rv")}<button class="btn outline" id="ics-btn">${icon("plus")} Add to Google Calendar</button>`)}
      <div class="row between" style="margin-bottom:12px"><div class="row"><button class="btn sm icon-only neutral" id="wk-prev" aria-label="Previous week">${icon("chevL")}</button><button class="btn sm icon-only neutral" id="wk-next" aria-label="Next week">${icon("chevR")}</button><b>${range}</b></div>
        <div class="row"><button class="btn sm" id="add-class">${icon("plus")} Add Class</button><button class="btn sm" id="share-btn">${icon("share")} Share</button><button class="btn sm ${rWeek ? "" : "neutral"}" id="wk-now">${icon("calendar")} This Week</button></div></div>
      ${clashes.size ? `<div class="alert red" style="margin-bottom:12px"><span class="a-ic">${icon("alert")}</span><div><b>Time clash detected</b><p>Outlined classes overlap. Tap one to edit it.</p></div></div>` : ""}
      ${rView === "grid" ? weekGrid(blocks, clashes, ws) : listView(blocks)}
      <div class="section-h"><h2>Upcoming Classes</h2><a class="see" href="#/courses">See All</a></div>
      <div class="dtiles">${upcoming(blocks).map((b) => `<a class="dtile" href="#/course?c=${encodeURIComponent(b.code)}"><span class="itile ${ctx.toneFor(b.code)}">${icon("calendar")}</span><div class="min0"><b>${esc(b.code)}</b><span class="ellipsis" style="display:block">${esc(b.title || "")}</span><span>${b.when} · ${esc(b.room || "TBA")}</span></div></a>`).join("")}</div></div>

      <div class="m-only">
        <div class="row between" style="margin:4px 0 14px"><div><h1>My Routine</h1><p class="sub muted">${esc(St.routineSem || "")} · ${nCourses} Courses</p>${semPicker(St) ? `<div class="mt-s">${semPicker(St)}</div>` : ""}</div><div class="row"><button class="icon-btn" id="ics-btn-m" aria-label="Add to Google Calendar">${icon("calendar")}</button><button class="icon-btn" id="r-menu" aria-label="More options">${icon("morev")}</button></div></div>
        <div class="day-chips" role="group" aria-label="Day">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<button data-day="${d}" aria-pressed="${rDay === d}">${DS[d]}<span class="dot ${blocks.some((b) => b.day === d) ? "" : "none"}"></span></button>`).join("")}</div>
        <div class="mt">${ctx.seg([["grid", `${icon("list")} List View`], ["cal", `${icon("calendar")} Calendar View`]], rView === "list" ? "grid" : rView === "grid" ? "grid" : "cal", "data-rvm", "fill")}</div>
        ${clashes.size ? `<div class="alert red mt"><span class="a-ic">${icon("alert")}</span><div><b>Time clash detected</b><p>Some classes overlap.</p></div></div>` : ""}
        ${rView === "cal" ? `<div class="mt">${weekGrid(blocks, clashes, ws)}</div>` : `<div class="mt">${dayBlocks.length ? dayBlocks.map((b) => `<a class="tblock" href="#/course?c=${encodeURIComponent(b.code)}" style="--cc:${ctx.colorFor(b.code)}"><span class="tt">${ctx.fmtShort(b.s)}<br>${ctx.fmtShort(b.e)}</span><div class="min0"><b>${esc(b.code)}${b.lab ? " Lab" : ""}</b><span>${esc(b.title || "")}</span><span class="xs" style="display:flex;gap:4px;align-items:center">${icon("room", "sm")} ${esc(b.room || "TBA")}</span></div>${icon("chevR")}</a>`).join("")
        : rOff ? `<div class="cg-off-banner"><span class="itile red">${icon("sun")}</span><div><b>${esc(ctx.acal.short(rOff))}</b><p class="small">University holiday on ${rDate.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}: no classes.</p></div></div>`
          : ctx.empty("mascot-reading", "No Classes Today", "Take a break or get ahead!", `<a class="btn sm" href="#/focus">${icon("target")} Explore Focus</a>`)}</div>
        ${dayBlocks.length ? `<h3 class="mt">${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][rDay]} · ${dayBlocks.length} Class${dayBlocks.length > 1 ? "es" : ""}</h3><section class="card tight mt-s">${dayBlocks.map((b) => `<div class="lrow"><span style="width:4px;height:36px;border-radius:3px;background:${ctx.colorFor(b.code)}"></span><b style="width:72px">${esc(b.code)}</b><div class="body"><b style="font-size:13.5px">${esc(b.title || (b.lab ? "Lab" : "Class"))}</b><span>${ctx.fmt12(b.s)} – ${ctx.fmt12(b.e)} | ${esc(b.room || "TBA")}</span></div><button class="btn sm icon-only ghost" data-edit="${b.id}" aria-label="Edit ${esc(b.code)}">${icon("more")}</button></div>`).join("")}</section>` : ""}`}
        <button class="btn primary block lg mt" id="ics-btn-m2">${icon("calendar")} Export to Google Calendar</button>
      </div>`;
  };
  function upcoming(blocks) {
    const now = new Date(), nd = now.getDay(), nm = now.getHours() * 60 + now.getMinutes(), out = [];
    for (let k = 0; k < 7 && out.length < 4; k++) {
      const d = (nd + k) % 7, date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k);
      if (offOf(date)) continue;
      blocks.filter((b) => b.day === d && !(k === 0 && b.e <= nm)).sort((a, b) => a.s - b.s).forEach((b) => out.length < 4 && out.push({ ...b, when: `${k === 0 ? "Today" : k === 1 ? "Tomorrow" : DS[d]} · ${ctx.fmt12(b.s)}` }));
    }
    return out;
  }
  // A university holiday on that date (name), from the EWU calendar.
  const offOf = (date) => ctx.acal?.offReason(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`) || "";
  function weekGrid(blocks, clashes, ws) {
    const startH = Math.min(8, ...blocks.map((b) => Math.floor(b.s / 60))), endH = Math.max(18, ...blocks.map((b) => Math.ceil(b.e / 60)));
    const PX = 0.9, H = (endH - startH) * 60 * PX + 16, y = (m) => (m - startH * 60) * PX + 8;
    const now = new Date(), nm = now.getHours() * 60 + now.getMinutes(), hrs = []; for (let h = startH; h <= endH; h++) hrs.push(h);
    const dateOf = (d) => { const x = new Date(ws); x.setDate(ws.getDate() + W7.indexOf(d)); return x; };
    const isToday = (d) => dateOf(d).toDateString() === now.toDateString();
    return `<div class="cal-wrap"><div class="cal" style="--days:7">
      <div class="cal-h"></div>${W7.map((d) => `<div class="cal-h ${isToday(d) ? "today" : ""}">${DS[d]}<small>${dateOf(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small></div>`).join("")}
      <div class="cal-hours" style="height:${H}px">${hrs.map((h) => `<span class="cal-hour" style="top:${y(h * 60)}px">${h % 12 || 12}:00 ${h >= 12 ? "PM" : "AM"}</span>`).join("")}</div>
      ${W7.map((d) => `<div class="cal-col" style="height:${H}px">${hrs.map((h) => `<div class="cal-line" style="top:${y(h * 60)}px"></div>`).join("")}
        ${isToday(d) && nm > startH * 60 && nm < endH * 60 ? `<div class="cal-now" style="top:${y(nm)}px"></div>` : ""}
        ${offOf(dateOf(d)) ? `<div class="cal-off"><span>${icon("sun", "sm")} ${esc(ctx.acal.short(offOf(dateOf(d))))}</span></div>` : ""}
        ${blocks.filter((b) => b.day === d && !offOf(dateOf(d))).map((b) => `<button class="cal-blk ${clashes.has(b.id + b.day) ? "clash" : ""}" data-edit="${b.id}" style="top:${y(b.s)}px;height:${Math.max(30, (b.e - b.s) * PX - 2)}px;--cc:${ctx.colorFor(b.code)}" aria-label="${esc(b.code)} ${DS[b.day]} ${ctx.fmt12(b.s)}"><span class="tm">${ctx.fmtShort(b.s)}–${ctx.fmtShort(b.e)}</span><b>${esc(b.code)}${b.lab ? " Lab" : ""}</b>${esc(b.room || "")}</button>`).join("")}</div>`).join("")}
    </div></div>`;
  }
  function listView(blocks, ro = false) {
    return `<div class="grid g3">${W7.filter((d) => blocks.some((b) => b.day === d)).map((d) => { const bs = blocks.filter((b) => b.day === d).sort((a, b) => a.s - b.s); return `<section class="card"><h3>${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}</h3><div class="sched mt-s">${bs.map((b) => `<button class="sitem" ${ro ? "disabled" : `data-edit="${b.id}"`} style="--cc:${ctx.colorFor(b.code)};text-align:left;cursor:pointer;width:100%"><div class="grow min0"><span class="when">${ctx.fmt12(b.s)} – ${ctx.fmt12(b.e)}</span><b>${esc(b.code)}${b.lab ? " Lab" : ""}</b><span class="xs">${esc(b.room || "TBA")} · ${esc(ctx.facName(b.faculty))}</span></div>${ro ? "" : icon("edit", "sm")}</button>`).join("")}</div></section>`; }).join("")}</div>`;
  }
  pages.routine.mount = (el) => {
    $("#r-sem", el)?.addEventListener("change", (e) => { rSem = e.target.value === S().routineSem ? "" : e.target.value; ctx.rerender(); });
    $("#r-sem-back", el)?.addEventListener("click", () => { rSem = ""; ctx.rerender(); });
    const on = (s, fn) => $$(s, el).forEach((b) => b.addEventListener("click", fn));
    on("[data-rv]", (e) => { rView = e.currentTarget.dataset.rv; ctx.rerender(); });
    on("[data-rvm]", (e) => { rView = e.currentTarget.dataset.rvm; ctx.rerender(); });
    on("[data-day]", (e) => { rDay = Number(e.currentTarget.dataset.day); ctx.rerender(); });
    on("[data-edit]", (e) => editClass(e.currentTarget.dataset.edit));
    on("#add-class", () => editClass(null));
    on("#ics-btn, #ics-btn-m, #ics-btn-m2", icsModal);
    on("#wk-prev", () => { rWeek--; ctx.rerender(); }); on("#wk-next", () => { rWeek++; ctx.rerender(); }); on("#wk-now", () => { rWeek = 0; ctx.rerender(); });
    on("#share-btn", shareRoutine);
    on("#r-menu", () => openModal(modalHead("Routine") + `<div class="stack" style="gap:0">
      <button class="lrow" id="rm-add"><span class="itile purple">${icon("plus")}</span><span class="body"><b>Add a class</b><span>Put a class on your routine</span></span></button>
      <button class="lrow" id="rm-share"><span class="itile blue">${icon("share")}</span><span class="body"><b>Share routine</b><span>Send it to friends</span></span></button>
      <a class="lrow" href="#/sync" data-close><span class="itile teal">${icon("sync")}</span><span class="body"><b>Re-sync from portal</b><span>Replace with your latest schedule</span></span></a></div>`, (m) => {
      $("#rm-add", m).addEventListener("click", () => { closeModal(); editClass(null); });
      $("#rm-share", m).addEventListener("click", () => { closeModal(); shareRoutine(); });
    }));
    if (ctx.qparam("add")) { history.replaceState(null, "", "#/routine"); setTimeout(() => editClass(null)); }
  };
  async function shareRoutine() {
    const lines = W7.map((d) => { const bs = ctx.expand(S().routine).filter((b) => b.day === d).sort((a, b) => a.s - b.s); return bs.length ? `${DS[d]}: ${bs.map((b) => `${b.code}${b.lab ? " Lab" : ""} ${ctx.fmt12(b.s)} (${b.room})`).join(", ")}` : ""; }).filter(Boolean);
    try { const r = await ctx.native.share({ title: "My EWU routine", text: `My routine — ${S().routineSem}\n${lines.join("\n")}\n\nMade with EWUdiots` }); if (r === "copied") toast("Routine copied to clipboard"); } catch { /* share cancelled */ }
  }
  function editClass(id) {
    const c = S().routine.find((r) => r.id === id) || { code: "", title: "", sec: "", days: "", start: "08:30", end: "10:00", room: "", faculty: "", lab: false };
    openModal(modalHead(id ? `Edit ${c.code}` : "Add to My Routine") + `<form id="cls-form" class="grid g2">
      ${[["code", "Course code", "", "e.g. CSE211"], ["title", "Course title", "", "Database Systems"], ["sec", "Section", "", "1"], ["days", "Days", "", "MW, ST, R…"], ["start", "Start", "time"], ["end", "End", "time"], ["room", "Room", "", "AB2-704"], ["faculty", "Faculty initials", "", "ABC"]]
        .map(([k, l, t, ph]) => `<label class="field">${l}<input class="input" name="${k}" type="${t || "text"}" value="${esc(c[k])}" placeholder="${ph || ""}" ${["code", "days", "start", "end"].includes(k) ? "required" : ""}></label>`).join("")}
      <label class="row small full-row"><input type="checkbox" class="check" name="lab" ${c.lab ? "checked" : ""}> Lab session</label>
      <p class="hint full-row">Days use the portal letters: S Sun · M Mon · T Tue · W Wed · R Thu · F Fri · A Sat.</p>
      <div class="row full-row" style="margin-top:4px">${id ? `<button type="button" class="btn danger-soft" id="cls-del">${icon("trash")} Remove</button>` : ""}<button type="button" class="btn neutral grow" data-close>Cancel</button><button class="btn primary grow">${id ? "Save" : "Add"}</button></div></form>`, (m) => {
      $("#cls-form", m).addEventListener("submit", (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        f.code = f.code.toUpperCase().replace(/\s/g, ""); f.days = f.days.toUpperCase().replace(/[^SMTWRFA]/g, ""); f.lab = !!f.lab; f.faculty = f.faculty.toUpperCase();
        if (!ctx.dayIdx(f.days).length) return toast("Days must use S M T W R F A", "error");
        if (ctx.toMin(f.end) <= ctx.toMin(f.start)) return toast("End time must be after start", "error");
        if (id) Object.assign(c, f); else S().routine.push({ ...f, id: uid() });
        if (!S().routineSem) S().routineSem = ctx.currentSemester();
        ctx.save(); closeModal(); ctx.rerender(); toast(id ? "Routine updated" : "Course added to routine!", "success", `${f.code} ${f.title || ""}`.trim());
      });
      const del = $("#cls-del", m); del && del.addEventListener("click", () => { S().routine = S().routine.filter((r) => r.id !== id); ctx.save(); closeModal(); ctx.rerender(); toast("Class removed", "info"); });
    });
  }
  function icsModal() {
    openModal(modalHead("Add to Google Calendar") + `<p class="muted small">Download a calendar file with weekly repeating classes. Open it on your phone, or in Google Calendar go to Settings → Import &amp; export → Import.</p>
      <div class="grid g2 mt"><label class="field">Semester starts<input class="input" type="date" id="ics-start" value="${new Date().toISOString().slice(0, 10)}"></label><label class="field">Weeks<input class="input" type="number" id="ics-weeks" value="14" min="1" max="20"></label></div>
      <label class="row small mt"><input type="checkbox" class="check" id="ics-alarm" checked> Remind me 15 minutes before each class</label>
      <div class="row mt"><button class="btn neutral grow" data-close>Cancel</button><button class="btn primary grow" id="ics-go">${icon("download")} Download .ics</button></div>`, (m) => {
      $("#ics-go", m).addEventListener("click", () => { downloadICS($("#ics-start", m).value, Number($("#ics-weeks", m).value), $("#ics-alarm", m).checked); closeModal(); });
    });
  }
  function downloadICS(startDate, weeks, alarm) {
    const BY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], pad = (n) => String(n).padStart(2, "0");
    const base = new Date(startDate + "T00:00:00");
    const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const ev = S().routine.flatMap((c) => ctx.dayIdx(c.days).map((d) => {
      const first = new Date(base); first.setDate(base.getDate() + ((d - base.getDay() + 7) % 7));
      const dt = (t) => `${first.getFullYear()}${pad(first.getMonth() + 1)}${pad(first.getDate())}T${t.replace(":", "")}00`;
      return ["BEGIN:VEVENT", `UID:${c.id}-${d}@ewudiots`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Asia/Dhaka:${dt(c.start)}`, `DTEND;TZID=Asia/Dhaka:${dt(c.end)}`,
        `RRULE:FREQ=WEEKLY;COUNT=${weeks};BYDAY=${BY[d]}`, `SUMMARY:${c.code}${c.lab ? " Lab" : ""} ${c.title || ""}`.trim(), `LOCATION:${c.room || ""}`, `DESCRIPTION:Section ${c.sec || "-"} · ${c.faculty || ""}`,
        ...(alarm ? ["BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", `DESCRIPTION:${c.code} in 15 minutes`, "END:VALARM"] : []), "END:VEVENT"].join("\r\n");
    }));
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//EWUdiots//Routine//EN", "CALSCALE:GREGORIAN", "BEGIN:VTIMEZONE", "TZID:Asia/Dhaka", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0600", "TZOFFSETTO:+0600", "END:STANDARD", "END:VTIMEZONE", ...ev, "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "ewu-routine.ics"; a.click();
    toast("Calendar file downloaded", "success", "Open it to add your classes.");
  }

  /* ═════════════ ADVISING PLANNER ═════════════ */
  // The filter sheet's rules for one section; used by the course list and the routine generator.
  function secPass(code, s, F) {
    if (F.hideFull && s.seats !== undefined && s.seats <= 0) return false;
    const bl = ctx.sectionBlocks(code, s);
    const lo = Math.max(F.earliestStart ? ctx.toMin(F.earliestStart) : 0, F.noEarly ? 600 : 0), hi = F.latestEnd ? ctx.toMin(F.latestEnd) : 1e9;
    const slots = (F.avoidSlots || []).map((x) => String(x).split("-").map(ctx.toMin));
    return bl.every((b) => b.s >= lo && b.e <= hi && !(F.daysOff || []).includes(b.day) && !slots.some(([ss, se]) => b.s < se && b.e > ss));
  }
  function generateCombos() {
    const P = S().planner, O = ctx.offered(), F = P.filters || {};
    const maxPerDay = Number(F.maxPerDay) || Number(S().rules.maxPerDay) || 0;
    const gapPref = F.gapPref || "any";
    P.facPref = P.facPref || {};
    P.pins = P.pins || {};
    const lists = P.courses.map((code) => {
      let secs = O[code]?.sections || [];
      if (P.pins[code]) secs = secs.filter((s) => String(s.sec) === String(P.pins[code]));
      else {
        if (P.facPref[code]) {
          const match = secs.filter((s) => s.faculty === P.facPref[code]);
          if (match.length) secs = match;
        }
        secs = secs.filter((s) => secPass(code, s, F));
      }
      return secs.map((s) => ({ code, s, blocks: ctx.sectionBlocks(code, s) }));
    });
    if (lists.some((l) => !l.length)) return { combos: [], blocked: P.courses.filter((_, i) => !lists[i].length) };
    const combos = [], LIMIT = 3000;
    (function walk(i, picked, blocks) {
      if (combos.length >= LIMIT) return;
      if (i === lists.length) { combos.push(picked.slice()); return; }
      for (const opt of lists[i]) {
        if (opt.blocks.some((b) => blocks.some((x) => ctx.overlaps(b, x)))) continue;
        const next = blocks.concat(opt.blocks);
        if (maxPerDay && opt.blocks.some((b) => new Set(next.filter((x) => x.day === b.day && !x.lab).map((x) => x.code)).size > maxPerDay)) continue;
        picked.push(opt); walk(i + 1, picked, next); picked.pop();
      }
    })(0, [], []);
    const fac = ctx.facultyIndex();
    return {
      blocked: [], combos: combos.map((c) => {
        const bl = c.flatMap((o) => o.blocks), days = new Set(bl.map((b) => b.day));
        let gaps = 0, gapCount = 0, totalGap = 0, minGap = 9999, maxGap = 0;
        days.forEach((d) => {
          const xs = bl.filter((b) => b.day === d).sort((a, b) => a.s - b.s);
          for (let k = 1; k < xs.length; k++) {
            const rawGap = Math.max(0, xs[k].s - xs[k - 1].e);
            totalGap += rawGap;
            gapCount++;
            if (rawGap > maxGap) maxGap = rawGap;
            if (rawGap < minGap) minGap = rawGap;
            gaps += Math.max(0, rawGap - 10);
          }
        });
        if (gapCount === 0) minGap = 0;
        const avgGap = gapCount ? Math.round(totalGap / gapCount) : 0;
        let gapPenalty = 0;
        if (gapPref === "back-to-back") {
          gapPenalty = gaps * 2.5;
        } else if (gapPref === "15-30") {
          gapPenalty = Math.abs(avgGap - 20) * 2 + (avgGap < 12 ? 40 : 0);
        } else if (gapPref === "30-60") {
          gapPenalty = Math.abs(avgGap - 45) * 2 + (avgGap < 20 ? 80 : 0);
        } else if (gapPref === "60+") {
          gapPenalty = avgGap < 60 ? (60 - avgGap) * 3 : 0;
        }
        const rated = c.map((o) => fac.get(o.s.faculty)?.rating).filter(Boolean);
        const rating = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 0;
        const early = bl.filter((b) => b.s < 600).length, lastEnd = Math.max(...bl.map((b) => b.e));
        const seats = Math.min(...c.map((o) => o.s.seats ?? 99));
        const score = days.size * 60 + (gapPref !== "any" ? gapPenalty * 2 : gaps * 0.5) - rating * 25 + early * 10;
        return { c, bl, days: days.size, gaps, avgGap, minGap, maxGap, gapCount, rating, early, lastEnd, seats, score };
      })
    };
  }
  let pSort = "best", pDay = "all", pTime = "any", pQ = "", pDept = "", pShow = "all", pFac = "all";
  // The plan's courses for the chosen semester that are actually offered and still owed — set by the planner view,
  // read by its mount so the "Build routines from my plan" button can fill the cart in one tap.
  let planCodes = [];
  // The student's department: the profile's short name, else the code most of their courses start with (CSE101 → CSE).
  const myDeptOf = (St) => {
    const d = String(St.profile?.department || "").toUpperCase(); if (/^[A-Z]{2,5}$/.test(d)) return d;
    const n = {}; for (const c of [...St.routine, ...St.grades].map((x) => (x.code.match(/^[A-Z]+/) || [""])[0]).filter(Boolean)) n[c] = (n[c] || 0) + 1;
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  };
  const LOAD = () => ({ min: S().rules.minCredit || 9, max: S().rules.maxCredit || 15 });
  const fmtUpd = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  const SORTS = {
    best: (a, b) => a.score - b.score,
    gaps: (a, b) => {
      const pref = S().planner?.filters?.gapPref || "back-to-back";
      if (pref === "back-to-back") return a.gaps - b.gaps || a.score - b.score;
      if (pref === "15-30") return Math.abs(a.avgGap - 20) - Math.abs(b.avgGap - 20) || a.score - b.score;
      if (pref === "30-60") return Math.abs(a.avgGap - 45) - Math.abs(b.avgGap - 45) || a.score - b.score;
      if (pref === "60+") return b.avgGap - a.avgGap || a.score - b.score;
      return a.gaps - b.gaps || a.score - b.score;
    },
    early: (a, b) => a.lastEnd - b.lastEnd || a.score - b.score,
    rating: (a, b) => b.rating - a.rating || a.score - b.score
  };
  const crOf = (code) => { const o = ctx.offered()[code]; return (o?.crGuess && ctx.curUi.infoOf(code)?.cr) || o?.cr || 3; };
  /* Your online advising slot (from credits completed), with a reminder and the list to enter on the portal. */
  ctx.advisingSlot = () => {
    const St = S(), p = St.profile || {}, cg = ctx.cgpaOf(St.grades || []);
    const credits = Number(p.creditsDone) || cg.earned || 0, cgpa = Number(p.cgpa) || cg.cgpa || 0;
    const program = St.advProgram || programOf(p.department || myDeptOf(St));
    // Admitted up to Summer 2023 has a lower in-person CGPA line; read it from "Admitted semester" or the ID (2023-1-…).
    const m = String(p.admitted || p.id || "").match(/(spring|summer|fall)\W*(\d{4})|^(\d{4})-([123])-/i);
    const yr = Number(m?.[2] || m?.[3] || 0), term = (m?.[1] || ["", "spring", "summer", "fall"][Number(m?.[4]) || 0]).toLowerCase();
    const early = !!yr && (yr < 2023 || (yr === 2023 && term !== "fall"));
    return { credits, cgpa, program, slot: slotFor(credits, program), personal: personalAdvising(cgpa, program, early) };
  };
  /* Advising Assist button: only when admins switched it on and gave this account access. */
  const assistBtn = (s, n) => {
    const cfg = ctx.content.data.settings.autoadvise, P = S().planner;
    if (!n || cfgProblem(cfg) || ctx.C.autoAdvise !== true) return "";
    const { picks, unpinned } = planPicks(P.courses, P.pins || {}), early = s && Date.now() < s.start.getTime();
    const why = !ctx.native.canPortalSync() ? "Works in the EWUdiots Android app." : early ? "Unlocks when your slot opens." : !picks.length ? "Pin a section for each course first." : unpinned.length ? `${unpinned.length} course${unpinned.length > 1 ? "s" : ""} without a pinned section will be skipped.` : "";
    const can = ctx.native.canPortalSync() && !early && picks.length;
    return `<a class="btn sm ${can ? "primary" : "outline"}${can ? "" : " disabled"}" ${can ? 'href="#/sync?advise=1"' : 'aria-disabled="true"'}>${icon("zap", "sm")} Add ${picks.length || ""} pinned section${picks.length === 1 ? "" : "s"} for me</a>${why ? `<span class="xs muted" style="flex-basis:100%">${esc(why)}</span>` : ""}`;
  };
  const advCard = () => {
    const A = ctx.advisingSlot(), s = A.personal || A.slot, now = Date.now();
    if (s && now > s.end.getTime() + 12 * 36e5) return "";
    const P = S().planner, n = P.courses.length;
    const dhaka = { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit", hour12: true };
    const left = s ? s.start.getTime() - now : 0, open = s && left <= 0 && now < s.end.getTime();
    const when = !s ? "Your program isn't in the notice for this credit range. Ask your advisor for your time."
      : open ? "Open now. Advise before it closes." : left > 0 ? `Opens in ${left > 864e5 ? Math.floor(left / 864e5) + " d " : ""}${Math.floor((left % 864e5) / 36e5)} h ${Math.floor((left % 36e5) / 6e4)} min.` : "This slot has ended.";
    return `<section class="card mt adv-card"><div class="row between wrap" style="gap:10px"><div class="min0" style="flex:1 1 240px">
        <b>${icon("clock", "sm")} Your advising slot · ${ADV_SEM}</b>
        ${s ? `<p class="small mt-xs"><b>${esc(s.start.toLocaleString("en-GB", { ...dhaka, weekday: "short", day: "numeric", month: "short" }))} – ${esc(s.end.toLocaleTimeString("en-GB", dhaka))}</b>${A.personal ? " · meet your advisor in person" : ""}</p>` : ""}
        <p class="xs muted">${esc(when)} Based on ${A.credits} credits completed${A.personal ? ` and CGPA ${A.cgpa.toFixed(2)}` : ""}.</p></div>
        <label class="field" style="flex:none"><span class="xs">Program</span><select class="select sm" id="adv-prog" aria-label="Your program">${PROGRAMS.map((x) => `<option ${x === A.program ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>
      <div class="row wrap mt-s" style="gap:8px">${n ? `<button class="btn sm outline" id="adv-copy">${icon("copy", "sm")} Copy my ${n} course${n > 1 ? "s" : ""}</button>` : ""}
        ${((ab) => `<a class="btn sm ${open && !ab ? "primary" : "outline"}" href="https://portal.ewubd.edu" target="_blank" rel="noopener">${icon("external", "sm")} Open portal</a>${ab}`)(assistBtn(s, n))}</div>
      ${S().settings.notify ? "" : `<p class="xs muted mt-xs">Turn on reminders in Settings to get an alert 15 minutes before your slot.</p>`}</section>`;
  };
  const plannerNote = () => Object.keys(ctx.offered()).length && !S().demo ? "" : S().demo ? `<div class="alert purple" style="margin-bottom:12px"><span class="a-ic">${icon("info")}</span><div><b>Demo course list</b><p>Sync the portal's Offered Courses page to plan with real sections and seats.</p></div></div>`
    : `<div class="card">${ctx.empty("icon:calcheck", "Loading offered courses…", "Getting the newest course list with every section, faculty, time and room.", `<button class="btn primary" id="pl-reload-data">${icon("sync")} Try again</button>`)}</div>`;
  pages.planner = () => {
    ctx.plannerSem().then((sem) => ctx.loadOffered(sem));
    const St = S(), P = St.planner, O = ctx.offered(), L = LOAD(), cat = ctx.catalogOf(P.sem), sems = ctx.C.offeredSems || [];
    const note = plannerNote();
    if (!Object.keys(O).length) return `${ctx.head("Advising Planner", "Find the best course combination for your next semester.", "", ctx.art("mascot-laptop", "Plan smart,<br>study happy!"))}${note}`;
    const rec = new Set(St.recommended.map((r) => r.code)), fac = ctx.facultyIndex();
    const cu = ctx.curUi.plannerInfo(P.sem); // EWU's curriculum: which semester it sets each course in, and our suggestion for this one
    const q = pQ.trim().toUpperCase();
    const PF = { ...P.filters, hideFull: false }; // full courses stay listed so you can watch them on Seat Radar
    const tOK = (s) => pTime === "any" || (pTime === "morning" ? ctx.toMin(s.start) < 720 : pTime === "afternoon" ? ctx.toMin(s.start) >= 720 && ctx.toMin(s.start) < 1020 : ctx.toMin(s.start) >= 1020);
    const dOK = (s) => pDay === "all" || ctx.dayIdx(s.days).includes(Number(pDay));
    const deptMatch = (c) => pDept === "all" || (c.match(/^[A-Z]+/)?.[0] === pDept);
    const allFaculty = [...new Set(Object.values(O).flatMap((c) => c.sections.map((s) => s.faculty)).filter(Boolean))].sort((a, b) => (ctx.facName(a) || a).localeCompare(ctx.facName(b) || b));
    const facMatch = (c) => pFac === "all" || O[c].sections.some((s) => s.faculty === pFac);
    // Student courses done or currently doing (excluding dropped courses)
    // Each course under both its codes (ENG101 / ENG7101), so a pass under either one counts.
    const both = (l) => l.flatMap((c) => [c, altCode(c)]);
    const passed = new Set(both((St.grades || []).filter((g) => g.g && g.g !== "F" && !["U", "I", "W", "R"].includes(g.g)).map((g) => g.code)));
    const gone = new Set((St.dropped || []).filter((d) => d.sem === (St.routineSem || ctx.currentSemester())).map((d) => d.code));
    const doing = new Set(both((St.routine || []).map((r) => r.code).filter((c) => !gone.has(c))));
    const myDept = myDeptOf(St), mine = new Set((St.curriculum || []).map((c) => c.code));
    // Without a synced curriculum, "Next for me" keeps to departments you already take courses from (CSE, MAT, ENG…).
    const known = new Set([myDept, ...[...St.grades, ...St.routine].map((x) => (String(x.code).match(/^[A-Z]+/) || [""])[0])].filter(Boolean));
    if (!pDept) pDept = "all"; // your department is first in the list; MAT, ENG and PHY courses stay visible
    const show = pShow === "ewu" && !cu.ok ? "next" : pShow; // the plan may still be loading: keep the choice
    const showOK = (c) => show === "all" || (show === "ewu" ? cu.suggested.has(c) : show === "done" ? passed.has(c) : show === "doing" ? doing.has(c) : !passed.has(c) && !doing.has(c) && (mine.size ? mine.has(c) : known.has(c.match(/^[A-Z]+/)?.[0])));
    const allDepts = ["all", ...new Set(Object.keys(O).map((c) => c.match(/^[A-Z]+/)?.[0]).filter(Boolean))].sort();

    const codes = Object.keys(O).filter((c) => deptMatch(c) && facMatch(c) && showOK(c) && (!q || c.includes(q.replace(/\s/g, "")) || (O[c].title || "").toUpperCase().includes(q) || O[c].sections.some((s) => (ctx.facName(s.faculty) || "").toUpperCase().includes(q))) && O[c].sections.some((s) => tOK(s) && dOK(s) && secPass(c, s, PF)))
      .sort((a, b) => (cu.suggested.has(b) - cu.suggested.has(a)) || (rec.has(b) - rec.has(a)) || a.localeCompare(b));
    const totalCr = P.courses.reduce((a, c) => a + crOf(c), 0);
    const { combos } = P.courses.length ? generateCombos() : { combos: [] };
    const card = (code) => {
      const c = O[code], s = c.sections.find((x) => tOK(x) && dOK(x) && secPass(code, x, PF)) || c.sections[0], f = fac.get(s.faculty), added = P.courses.includes(code), saved = (P.saved || []).includes(code);
      const filled = s.capacity ? (s.capacity - (s.seats ?? 0)) / s.capacity : 0;
      const isDone = passed.has(code), isDoing = doing.has(code), ei = cu.byCode.get(code), pre = ei ? ei.needs : [];
      const pinSec = P.pins?.[code];
      const prefFac = P.facPref?.[code];
      const pinBadge = pinSec ? `<span class="pl-pinned-badge">Sec ${esc(pinSec)}</span>` : prefFac ? `<span class="pl-pinned-badge">${esc(prefFac)}</span>` : "";
      const ewu = ei ? `<div class="pl-ewu">${cu.suggested.has(code) && !isDone && !isDoing ? `<span class="pill green">${icon("sparkle", "sm")} Suggested for ${esc(String(P.sem || "").replace("-", " "))}</span>` : ""}
          <span class="xs">${icon("school", "sm")} EWU semester ${ei.n}${ei.status === "retake" ? " · retake" : ei.status === "behind" ? " · catch up" : ""}</span>
          ${pre.length ? `<span class="xs">Needs ${pre.map((p) => { const ok = passed.has(p) || doing.has(p); return `<b class="${ok ? "ok" : "no"}">${ok ? icon("check", "sm") : ""}${esc(p)}</b>`; }).join(" ")}</span>` : ""}</div>` : "";
      const courseFacs = [...new Set(c.sections.map((x) => x.faculty).filter(Boolean))];
      const facChips = courseFacs.length > 1 ? `<div class="row nowrap mt-xs" style="gap:4px;overflow-x:auto;padding-bottom:2px"><span class="xs muted" style="align-self:center">Faculty:</span>${courseFacs.map((fc) => {
        const active = P.facPref?.[code] === fc;
        return `<button class="chip xs ${active ? "primary" : ""}" data-course-fac="${esc(code)}|${esc(fc)}" title="Pin ${esc(ctx.facName(fc))} for ${esc(code)}">${esc(fc)}${active ? " " + icon("pin", "sm") : ""}</button>`;
      }).join("")}</div>` : "";
      return `<article class="pcard" style="--cc:${ctx.colorFor(code)}"><div class="row nowrap top" style="gap:12px">
        <span class="fac" style="background:${ctx.colorFor(s.faculty || code)}" aria-hidden="true">${esc((s.faculty || code).slice(0, 3))}</span>
        <div class="grow min0"><div class="row between nowrap"><h3>${esc(code)}</h3><div class="row nowrap" style="gap:6px">${pinBadge}${isDone ? '<span class="pill green">Completed</span>' : isDoing ? '<span class="pill purple">In Progress</span>' : rec.has(code) ? '<span class="pill green">Recommended</span>' : filled >= 0.8 ? `<span class="pill red">${icon("flame")} Popular</span>` : ""}<button class="bm" data-save="${esc(code)}" aria-pressed="${saved}" aria-label="${saved ? "Remove bookmark" : "Bookmark"} ${esc(code)}">${icon("bookmark")}</button></div></div>
          <div class="t">${c.title && c.title !== code ? esc(c.title) : ei?.title && ei.title !== code ? `${esc(ei.title)} · ${ei.cr} credits` : `${c.cr} credits${c.crGuess ? " (estimated)" : ""}`}</div>${facChips}${f?.rating ? `<div class="small" style="margin-top:2px"><span style="color:var(--yellow)">★</span> ${f.rating.toFixed(1)} <span class="muted">(${f.reviews || 0})</span></div>` : f?.name ? `<div class="xs">${esc(f.name)}</div>` : ""}${ewu}</div></div>
        <div class="meta"><span>${icon("calendar")} ${esc(ctx.dayIdx(s.days).map((d) => DS[d]).join(", "))} ${ctx.fmt12(s.start)} – ${ctx.fmt12(s.end)}</span><span>${icon("room")} ${esc(s.room || "TBA")}</span>${c.sections.length > 1 ? `<button class="btn sm ghost" data-secs="${esc(code)}" style="padding:0 6px">${c.sections.length} sections ${icon("chevD", "sm")}</button>` : ""}</div>
        <div class="seats">${s.capacity ? `${ctx.bar(100 * filled, filled >= 0.9 ? "red" : "green")}<span><b>${s.capacity - (s.seats ?? 0)}</b> / ${s.capacity} seats</span>` : `<span class="xs grow">${crOf(code)} credits</span>`}
          <button class="btn sm ${added ? "outline" : "primary"}" data-course="${esc(code)}" aria-pressed="${added}">${icon(added ? "check" : "plus")} ${added ? "Added" : "Add"}</button></div>
        <div class="secs" data-secs-of="${esc(code)}" hidden>${c.sections.map((x) => {
        const pin = P.pins[code] === x.sec;
        const onRadar = (S().seatRadar || []).some((r) => r.code === code && String(r.sec) === String(x.sec));
        return `<div class="secrow ${pin ? "pinned" : ""}"><b>Sec ${esc(x.sec)}</b><span class="small">${(x.slots || [x].concat(x.lab ? [x.lab] : [])).map((y) => `${esc(y.days)} ${ctx.fmt12(y.start)}${y.lab ? " (lab)" : ""}`).join(", ")} · ${esc(ctx.facName(x.faculty))}${x.room ? ` · ${esc(ctx.baseRoom(x.room))}` : ""}</span>${x.seats !== undefined ? `<span class="pill ${x.seats === 0 ? "red" : x.seats < 5 ? "amber" : "green"}">${x.seats} left</span>` : "<span></span>"}<div class="row nowrap" style="gap:4px"><button class="btn sm icon-only ${onRadar ? "primary" : "ghost"}" data-radar-add="${esc(code)}|${esc(x.sec)}" title="${onRadar ? "Watching on Seat Radar" : "Watch on Seat Radar"}" aria-label="Watch ${esc(code)} Sec ${esc(x.sec)} on Seat Radar">${icon("radar", "sm")}</button><button class="btn sm ${pin ? "primary" : "neutral"}" data-pin="${esc(code)}|${esc(x.sec)}" aria-pressed="${pin}">${pin ? "Pinned" : "Pin"}</button></div></div>`;
      }).join("")}</div></article>`;
    };
    const crCheck = totalCr < L.min ? `<span class="pill amber">${totalCr} credits: add ${L.min - totalCr} more</span>` : totalCr > L.max ? `<span class="pill red">${totalCr} credits: ${totalCr - L.max} over</span>` : `<span class="pill green">${totalCr} credits</span>`;
    // Your plan's courses for this semester, as offered codes, not yet done or in progress (ENG101 ↔ ENG7101).
    planCodes = [...new Set((cu.planned || []).map((c) => (O[c] ? c : O[altCode(c)] ? altCode(c) : null)).filter(Boolean))].filter((c) => !passed.has(c) && !doing.has(c) && !P.courses.includes(c));
    return `${ctx.head("Advising Planner", "Find the best course combination for your next semester.", "", ctx.art("mascot-laptop", "Plan smart,<br>study happy!"))}${note}${advCard()}
      <div class="pl-filters mt">
        <select class="select sm grow" id="p-sem" aria-label="Semester">${(sems.length ? sems : [{ sem: P.sem || P.offeredSem || "" }]).filter((x) => x.sem).map((x) => `<option value="${esc(x.sem)}" ${x.sem === P.sem ? "selected" : ""}>${esc(x.sem.replace("-", " "))}${x.sem === ctx.nextSemesterGuess() ? " (next)" : ""}</option>`).join("")}</select>
        <select class="select sm grow" id="p-show" aria-label="Show">${[["all", "All courses"], ...(cu.ok ? [["ewu", "EWU suggests"]] : []), ["next", "Next for me"], ["done", "Done"], ["doing", "Doing now"]].map(([v, l]) => `<option value="${v}" ${pShow === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <select class="select sm grow" id="p-dept" aria-label="Department"><option value="all">All Departments</option>${myDept ? `<option value="${myDept}" ${pDept === myDept ? "selected" : ""}>My Dept (${myDept})</option>` : ""}${allDepts.filter((d) => d !== "all" && d !== myDept).map((d) => `<option value="${d}" ${pDept === d ? "selected" : ""}>${d}</option>`).join("")}</select>
        <select class="select sm grow" id="p-fac" aria-label="Faculty"><option value="all">All Faculty (${allFaculty.length})</option>${allFaculty.map((f) => `<option value="${esc(f)}" ${pFac === f ? "selected" : ""}>${esc(f)} · ${esc(ctx.facName(f))}</option>`).join("")}</select>
      </div>
      <div class="row nowrap" style="gap:8px"><div class="seg grow">${[["all", "All"], ...[0, 1, 2, 3, 4, 6].map((d) => [String(d), DS[d]])].map(([v, l]) => `<button data-pday="${v}" aria-selected="${pDay === v}">${l}</button>`).join("")}</div>
        <select class="select sm" id="p-time" aria-label="Time of day">${[["any", "Time"], ["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"]].map(([v, l]) => `<option value="${v}" ${pTime === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <button class="icon-btn" id="p-filter" aria-label="Filters">${icon("filter")}</button></div>
      <div class="searchbar mt">${icon("search")}<input class="input" id="p-q" type="search" placeholder="Search by course code, title or faculty…" value="${esc(pQ)}" aria-label="Search courses"></div>
      <p class="xs mt-s">${esc((P.sem || P.offeredSem || "").replace("-", " "))} · ${Object.keys(O).length} courses offered${cat ? ` · updated ${esc(fmtUpd(cat.updated))}${cat.src === "portal" ? " from your portal sync (live seats)" : cat.live ? " from ewucoursetracker.live" : ""}` : ""} · take ${L.min}–${L.max} credits${myDept ? ` · done ${passed.size}, doing ${doing.size}` : ""}</p>
      ${show === "ewu" ? (() => { const miss = cu.planned.filter((c) => !O[c] && !O[altCode(c)] && !passed.has(c) && !doing.has(c)); return `<p class="xs mt-s">Courses your plan puts in ${esc(String(P.sem || "").replace("-", " "))}${miss.length ? `. Not offered this semester: <b>${miss.map(esc).join(", ")}</b>` : ""}. <a class="lnk" href="#/degree?tab=edited">Change your plan</a></p>`; })() : ""}
      ${cu.ok && (planCodes.length || P.courses.length) ? `<div class="pl-plan-cta mt"><div class="min0"><b>${icon("sparkle", "sm")} Routines from your degree plan</b><p class="xs">${planCodes.length ? `Add ${planCodes.length} course${planCodes.length > 1 ? "s" : ""} your plan puts in ${esc(String(P.sem || "").replace("-", " "))}, then see every clash-free routine.` : P.courses.length ? "All of this semester's planned courses are in your list. See every clash-free routine." : ""}</p></div><button class="btn primary" id="pl-from-plan">${planCodes.length ? `Build routines${P.courses.length ? " (add)" : ""}` : "See routines"} ${icon("arrow")}</button></div>` : ""}
      <div class="grid g2 mt">${codes.slice(0, 60).map(card).join("") || `<div class="card full-row">${ctx.empty("icon:search", "No results found", "Try a different keyword or department filter.", `<button class="btn" id="p-clear">Clear Filters</button>`)}</div>`}</div>
      ${codes.length > 60 ? `<p class="xs mt-s">Showing 60 of ${codes.length}. Search to find more.</p>` : ""}
      ${P.courses.length ? `<div class="sticky-cart"><div class="grow"><b>${P.courses.length} course${P.courses.length > 1 ? "s" : ""} · ${crCheck}</b><span>${combos.length ? `${combos.length >= 3000 ? "3000+" : combos.length} clash-free option${combos.length === 1 ? "" : "s"}` : "No clash-free option yet"}${totalCr < L.min ? ` · minimum is ${L.min}` : totalCr > L.max ? ` · maximum is ${L.max}` : ""}</span></div><a class="btn white" href="#/plan">Review ${icon("arrow")}</a></div>` : ""}`;
  };
  pages.planner.mount = (el) => {
    const P = S().planner, upd = () => { ctx.save(); ctx.rerender(); };
    $$("[data-course]", el).forEach((b) => b.addEventListener("click", () => {
      const c = b.dataset.course;
      const totalCr = P.courses.reduce((a, x) => a + crOf(x), 0);
      const willAdd = !P.courses.includes(c);
      if (willAdd && totalCr + crOf(c) > LOAD().max) {
        toast("Credit limit reached", "warn", `${c} would take you to ${totalCr + crOf(c)} credits. The most you can take is ${LOAD().max}.`);
        return;
      }
      P.courses = willAdd ? [...P.courses, c] : P.courses.filter((x) => x !== c);
      delete P.pins[c];
      upd();
      if (willAdd) toast("Course added", "success", `${c} added (${totalCr + crOf(c)} total credits).`);
    }));
    $$("[data-save]", el).forEach((b) => b.addEventListener("click", () => { const c = b.dataset.save; P.saved = P.saved || []; P.saved = P.saved.includes(c) ? P.saved.filter((x) => x !== c) : [...P.saved, c]; upd(); }));
    $$("[data-secs]", el).forEach((b) => b.addEventListener("click", () => { const box = $(`[data-secs-of="${CSS.escape(b.dataset.secs)}"]`, el); box.hidden = !box.hidden; }));
    $$("[data-pin]", el).forEach((b) => b.addEventListener("click", () => { const [c, s] = b.dataset.pin.split("|"); if (P.pins[c] === s) delete P.pins[c]; else { P.pins[c] = s; if (!P.courses.includes(c)) P.courses.push(c); } upd(); }));
    $$("[data-radar-add]", el).forEach((b) => b.addEventListener("click", () => {
      const [c, s] = b.dataset.radarAdd.split("|");
      const St = S(); St.seatRadar = St.seatRadar || [];
      const O = ctx.offered();
      const course = O[c], sec = course?.sections?.find((x) => String(x.sec) === String(s));
      const have = St.seatRadar.find((x) => x.code === c && String(x.sec) === String(s));
      if (have) {
        St.seatRadar = St.seatRadar.filter((x) => !(x.code === c && String(x.sec) === String(s)));
        toast("Removed from Radar", "info", `Stopped watching ${c} Sec ${s}.`);
      } else {
        const seatsLeft = sec ? Math.max(0, (sec.capacity || 0) - (sec.consumed || sec.enrolled || 0)) : 0;
        St.seatRadar.push({
          code: c, sec: s, title: course?.title || c, faculty: sec?.faculty || "", capacity: sec?.capacity || 35,
          lastSeats: seatsLeft, targetSeats: 1, notify: true, addedAt: Date.now()
        });
        toast("Live Radar Active!", "success", `Watching ${c} Sec ${s}. You will receive an instant notification when a seat opens!`);
      }
      ctx.save(); ctx.rerender();
    }));
    $$("[data-pday]", el).forEach((b) => b.addEventListener("click", () => { pDay = b.dataset.pday; ctx.rerender(); }));
    $("#p-sem", el)?.addEventListener("change", (e) => { if (P.sem !== e.target.value) { P.sem = e.target.value; P.courses = []; P.pins = {}; delete P.facPref; } ctx.save(); ctx.loadOffered(P.sem); ctx.rerender(); });
    $("#p-show", el)?.addEventListener("change", (e) => { pShow = e.target.value; ctx.rerender(); });
    $("#p-dept", el)?.addEventListener("change", (e) => { pDept = e.target.value; ctx.rerender(); });
    $("#p-fac", el)?.addEventListener("change", (e) => { pFac = e.target.value; ctx.rerender(); });
    $$("[data-course-fac]", el).forEach((b) => b.addEventListener("click", () => {
      const [c, f] = b.dataset.courseFac.split("|");
      P.facPref = P.facPref || {};
      if (P.facPref[c] === f) {
        delete P.facPref[c];
        toast("Faculty unpinned", "info", `Removed faculty preference for ${c}.`);
      } else {
        P.facPref[c] = f;
        if (!P.courses.includes(c)) {
          const totalCr = P.courses.reduce((a, x) => a + crOf(x), 0);
          if (totalCr + crOf(c) <= LOAD().max) {
            P.courses.push(c);
          }
        }
        delete P.pins[c];
        toast("Faculty pinned!", "success", `Pinned ${f} (${ctx.facName(f)}) for ${c}.`);
      }
      upd();
    }));
    if (ctx.C.autoAdvise === undefined && ctx.C.user && ctx.content.data.settings.autoadvise?.on) {
      ctx.C.autoAdvise = null; // asking once per session
      ctx.cloud.autoAdviseAllowed(ctx.C.user.id).then((ok) => { ctx.C.autoAdvise = ok; if (ok && ctx.route() === "planner") ctx.rerender(); }).catch(() => { ctx.C.autoAdvise = false; });
    }
    $("#adv-prog", el)?.addEventListener("change", (e) => { S().advProgram = e.target.value; ctx.save(); ctx.rerender(); });
    $("#adv-copy", el)?.addEventListener("click", () => navigator.clipboard.writeText(P.courses.map((c) => c + (P.pins?.[c] ? " sec " + P.pins[c] : "")).join("\n"))
      .then(() => toast("Course list copied", "success", "Keep it next to the portal while you advise."), () => toast("Couldn't copy the list", "error", "Open Review to see your courses and sections.")));
    $("#pl-reload-data", el)?.addEventListener("click", () => { ctx.plannerSem().then((sem) => ctx.loadOffered(sem)); });
    const t = $("#p-time", el); t && t.addEventListener("change", () => { pTime = t.value; ctx.rerender(); });
    const q = $("#p-q", el); let tm;
    q && q.addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(() => { pQ = q.value; ctx.rerender(); const n = $("#p-q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 220); });
    const cl = $("#p-clear", el); cl && cl.addEventListener("click", () => { pQ = ""; pDay = "all"; pTime = "any"; pDept = "all"; pShow = "all"; pFac = "all"; ctx.rerender(); });
    const f = $("#p-filter", el); f && f.addEventListener("click", filterSheet);
    $("#pl-from-plan", el)?.addEventListener("click", () => {
      // Add the plan's offered courses up to the credit limit, then show every clash-free routine.
      const max = LOAD().max; let cr = P.courses.reduce((a, c) => a + crOf(c), 0);
      for (const c of planCodes) { const cc = crOf(c); if (cr + cc <= max + 0.01) { P.courses.push(c); cr += cc; } }
      ctx.save();
      if (P.courses.length) ctx.go("#/combos");
      else toast("Nothing to add yet", "info", "None of your plan's courses for this semester are in the list. Sync the offered courses, or change your plan.");
    });
  };
  const EWU_SLOTS = ["08:30-10:00", "10:10-11:40", "11:50-13:20", "13:30-15:00", "15:10-16:40", "16:50-18:20"];
  const EWU_SLOT_LABELS = {
    "08:30-10:00": "08:30 – 10:00 AM (1st Morning)",
    "10:10-11:40": "10:10 – 11:40 AM (2nd Morning)",
    "11:50-13:20": "11:50 AM – 01:20 PM (Midday)",
    "13:30-15:00": "01:30 – 03:00 PM (Afternoon)",
    "15:10-16:40": "03:10 – 04:40 PM (Late Afternoon)",
    "16:50-18:20": "04:50 – 06:20 PM (Evening)"
  };

  function filterSheet() {
    const P = S().planner, F = (P.filters = P.filters || {});
    F.avoidSlots = F.avoidSlots || []; F.daysOff = F.daysOff || [];
    openModal(modalHead("Filter Courses & Routine") + `<div class="stack" style="gap:14px">
      <div class="stack" style="gap:6px">
        <label class="row small"><input type="checkbox" class="check" id="f-full" ${F.hideFull ? "checked" : ""}> Hide full sections (0 seats left)</label>
        <label class="row small"><input type="checkbox" class="check" id="f-early" ${F.noEarly ? "checked" : ""}> No morning classes before 10:00 AM</label>
      </div>

      <div class="field">
        <b class="small" style="display:block;margin-bottom:6px">Avoid Specific Time Slots</b>
        <div class="row wrap" style="gap:6px">
          ${EWU_SLOTS.map((s) => {
            const avoided = F.avoidSlots.includes(s);
            return `<button type="button" class="pl-slot-chip ${avoided ? "avoided" : ""}" data-avoid-slot="${s}" aria-pressed="${avoided}">${avoided ? icon("x", "xs") : icon("clock", "xs")} ${esc(EWU_SLOT_LABELS[s] || s)}</button>`;
          }).join("")}
        </div>
        <p class="xs muted mt-xs">Routines will avoid any class scheduled during selected slots.</p>
      </div>

      <div class="grid g2" style="gap:10px">
        <label class="field"><b class="small">Max Classes per Day</b>
          <select class="select sm block" id="f-max-day">
            <option value="0" ${!F.maxPerDay ? "selected" : ""}>No limit (EWU default)</option>
            <option value="1" ${F.maxPerDay === 1 ? "selected" : ""}>Max 1 class/day</option>
            <option value="2" ${F.maxPerDay === 2 ? "selected" : ""}>Max 2 classes/day (Relaxed)</option>
            <option value="3" ${F.maxPerDay === 3 ? "selected" : ""}>Max 3 classes/day (Recommended)</option>
            <option value="4" ${F.maxPerDay === 4 ? "selected" : ""}>Max 4 classes/day</option>
          </select>
        </label>
        <label class="field"><b class="small">Class Gap Preference</b>
          <select class="select sm block" id="f-gap">
            <option value="any" ${F.gapPref === "any" || !F.gapPref ? "selected" : ""}>Any gap (flexible)</option>
            <option value="back-to-back" ${F.gapPref === "back-to-back" ? "selected" : ""}>Back-to-back (0–15m)</option>
            <option value="15-30" ${F.gapPref === "15-30" ? "selected" : ""}>Short break (15–30 min)</option>
            <option value="30-60" ${F.gapPref === "30-60" ? "selected" : ""}>Medium break (30–60 min)</option>
            <option value="60+" ${F.gapPref === "60+" ? "selected" : ""}>Long break (60+ min)</option>
          </select>
        </label>
      </div>

      <div class="grid g2" style="gap:10px">
        <label class="field"><b class="small">Earliest Class Start</b>
          <select class="select sm block" id="f-early-start">
            <option value="" ${!F.earliestStart ? "selected" : ""}>Any time (from 08:30)</option>
            <option value="08:30" ${F.earliestStart === "08:30" ? "selected" : ""}>08:30 AM</option>
            <option value="10:10" ${F.earliestStart === "10:10" ? "selected" : ""}>10:10 AM</option>
            <option value="11:50" ${F.earliestStart === "11:50" ? "selected" : ""}>11:50 AM</option>
            <option value="13:30" ${F.earliestStart === "13:30" ? "selected" : ""}>01:30 PM</option>
          </select>
        </label>
        <label class="field"><b class="small">Latest Class Finish</b>
          <select class="select sm block" id="f-late-end">
            <option value="" ${!F.latestEnd ? "selected" : ""}>Any time (up to 18:20)</option>
            <option value="13:20" ${F.latestEnd === "13:20" ? "selected" : ""}>By 01:20 PM</option>
            <option value="15:00" ${F.latestEnd === "15:00" ? "selected" : ""}>By 03:00 PM</option>
            <option value="16:40" ${F.latestEnd === "16:40" ? "selected" : ""}>By 04:40 PM</option>
            <option value="18:20" ${F.latestEnd === "18:20" ? "selected" : ""}>By 06:20 PM</option>
          </select>
        </label>
      </div>

      <div><b class="small">Preferred Days Off</b><div class="row wrap mt-s" style="gap:6px">${[6, 0, 1, 2, 3, 4].map((d) => `<button class="chip" data-off="${d}" aria-pressed="${F.daysOff.includes(d)}">${DS[d]}</button>`).join("")}</div></div>
      <p class="xs muted">Pinned sections or faculty override automatic filters. Your advising rules are always respected.</p>
      <button class="btn primary block" id="f-apply">Apply Filters</button></div>`, (m) => {
      $$("[data-off]", m).forEach((b) => b.addEventListener("click", () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true")));
      $$("[data-avoid-slot]", m).forEach((b) => b.addEventListener("click", () => {
        b.classList.toggle("avoided");
        b.setAttribute("aria-pressed", b.classList.contains("avoided") ? "true" : "false");
      }));
      $("#f-apply", m).addEventListener("click", () => {
        F.hideFull = $("#f-full", m).checked;
        F.noEarly = $("#f-early", m).checked;
        F.gapPref = $("#f-gap", m).value;
        F.maxPerDay = Number($("#f-max-day", m).value) || 0;
        F.earliestStart = $("#f-early-start", m).value || "";
        F.latestEnd = $("#f-late-end", m).value || "";
        F.avoidSlots = $$('[data-avoid-slot].avoided', m).map((b) => b.dataset.avoidSlot);
        F.daysOff = $$('[data-off][aria-pressed="true"]', m).map((b) => Number(b.dataset.off));
        ctx.save();
        closeModal();
        ctx.rerender();
      });
    });
  }
  function miniCal(blocks) {
    const startH = Math.min(8, ...blocks.map((b) => Math.floor(b.s / 60))), endH = Math.max(15, ...blocks.map((b) => Math.ceil(b.e / 60)));
    const PX = 0.55, H = (endH - startH) * 60 * PX + 8, y = (m) => (m - startH * 60) * PX + 4, hrs = []; for (let h = startH; h <= endH; h++) hrs.push(h);
    const days = [0, 1, 2, 3, 4, 5, 6];
    return `<div class="minical"><span></span>${days.map((d) => `<span class="mh">${DS[d]}</span>`).join("")}
      <div class="mhours" style="height:${H}px">${hrs.map((h) => `<span style="top:${y(h * 60)}px">${h % 12 || 12}:00</span>`).join("")}</div>
      ${days.map((d) => `<div class="mcol" style="height:${H}px">${hrs.map((h) => `<div class="mline" style="top:${y(h * 60)}px"></div>`).join("")}${blocks.filter((b) => b.day === d).map((b) => `<div class="mb" style="top:${y(b.s)}px;height:${(b.e - b.s) * PX}px;--cc:${ctx.colorFor(b.code)}"><b>${esc(b.code)}</b>${esc(b.room || "")}</div>`).join("")}</div>`).join("")}</div>`;
  }
  pages.plan = () => {
    const P = S().planner, O = ctx.offered();
    P.pins = P.pins || {};
    P.facPref = P.facPref || {};
    P.filters = P.filters || {};
    P.filters.avoidSlots = P.filters.avoidSlots || [];
    const { combos, blocked } = P.courses.length ? generateCombos() : { combos: [], blocked: [] };
    const best = combos.slice().sort(SORTS.best)[0];
    const totalCr = P.courses.reduce((a, c) => a + crOf(c), 0);
    const pinnedBlocks = P.courses.flatMap((c) => { const s = O[c]?.sections.find((x) => String(x.sec) === String(P.pins[c])); return s ? ctx.sectionBlocks(c, s) : []; });
    return `${ctx.subHead("Selected Courses", `${esc(P.sem || P.offeredSem || "Next semester")} · ${P.courses.length} Courses`, "#/planner", P.courses.length ? `<button class="btn ghost sm" id="pl-clear">Clear All</button>` : "")}
      <div style="max-width:860px;margin:0 auto">
      ${P.courses.length ? P.courses.map((c) => {
        const pinSec = P.pins[c];
        const prefFac = P.facPref?.[c];
        const secs = O[c]?.sections || [];
        const courseFacs = [...new Set(secs.map((x) => x.faculty).filter(Boolean))];
        return `<div class="selrow" style="--cc:${ctx.colorFor(c)};display:flex;flex-direction:column;gap:8px">
          <div class="row between nowrap" style="gap:10px;align-items:center;width:100%">
            <div class="min0 row nowrap" style="gap:10px;align-items:center">
              <span class="bar5"></span>
              <b style="min-width:76px;font-size:15px">${esc(c)}</b>
              <div class="min0">
                <b style="font-weight:600;display:block" class="ellipsis">${esc(O[c]?.title || "")}</b>
                <span class="xs muted">${crOf(c)} credits · ${secs.length} sections offered</span>
              </div>
            </div>
            <button class="btn sm icon-only ghost" data-rm="${esc(c)}" aria-label="Remove ${esc(c)}">${icon("trash")}</button>
          </div>
          <div class="row wrap" style="gap:8px;padding-left:14px;align-items:center">
            <label class="xs muted" style="display:inline-flex;align-items:center;gap:4px">
              <span>Pin Sec:</span>
              <select class="select xs" data-sel-pin="${esc(c)}" aria-label="Pin section for ${esc(c)}" style="padding:2px 8px;font-size:12px">
                <option value="">Any Section</option>
                ${secs.map((x) => `<option value="${esc(x.sec)}" ${String(pinSec) === String(x.sec) ? "selected" : ""}>Sec ${esc(x.sec)} · ${esc(ctx.facName(x.faculty))} (${esc(x.days)} ${ctx.fmt12(x.start)})</option>`).join("")}
              </select>
            </label>
            ${courseFacs.length > 1 ? `
            <label class="xs muted" style="display:inline-flex;align-items:center;gap:4px">
              <span>Pin Faculty:</span>
              <select class="select xs" data-sel-fac="${esc(c)}" aria-label="Preferred faculty for ${esc(c)}" style="padding:2px 8px;font-size:12px">
                <option value="">Any Faculty</option>
                ${courseFacs.map((fc) => `<option value="${esc(fc)}" ${prefFac === fc ? "selected" : ""}>${esc(fc)} · ${esc(ctx.facName(fc))}</option>`).join("")}
              </select>
            </label>` : ""}
            ${pinSec ? `<button class="btn xxs ghost" data-unpin="${esc(c)}" style="color:var(--error-t)">${icon("x", "xs")} Unpin Sec</button>` : prefFac ? `<button class="btn xxs ghost" data-unpin-fac="${esc(c)}" style="color:var(--error-t)">${icon("x", "xs")} Reset Fac</button>` : ""}
          </div>
        </div>`;
      }).join("")
        : `<div class="card">${ctx.empty("icon:calcheck", "No courses selected", "Go back and add the courses you want next semester.", `<a class="btn primary" href="#/planner">Browse courses</a>`)}</div>`}
      ${P.courses.length ? `
      <section class="card mt-s" style="padding:14px">
        <div class="card-h" style="margin-bottom:10px">
          <h2>Routine Preferences &amp; Schedule Limits</h2>
          <span class="pill purple">Personalize</span>
        </div>
        <div class="grid g2" style="gap:10px;margin-bottom:10px">
          <div>
            <label for="pl-gap" class="small bold" style="display:block;margin-bottom:4px">Break between classes:</label>
            <select class="select sm block" id="pl-gap" aria-label="Preferred gap between classes">
              <option value="any" ${P.filters.gapPref === "any" || !P.filters.gapPref ? "selected" : ""}>Any gap (flexible)</option>
              <option value="back-to-back" ${P.filters.gapPref === "back-to-back" ? "selected" : ""}>Back-to-back (0–15 min)</option>
              <option value="15-30" ${P.filters.gapPref === "15-30" ? "selected" : ""}>Short break (15–30 min)</option>
              <option value="30-60" ${P.filters.gapPref === "30-60" ? "selected" : ""}>Medium break (30–60 min)</option>
              <option value="60+" ${P.filters.gapPref === "60+" ? "selected" : ""}>Long break (60+ min)</option>
            </select>
          </div>
          <div>
            <label for="pl-max-day" class="small bold" style="display:block;margin-bottom:4px">Max classes per day:</label>
            <select class="select sm block" id="pl-max-day" aria-label="Max classes per day">
              <option value="0" ${!P.filters.maxPerDay ? "selected" : ""}>No limit (EWU default)</option>
              <option value="1" ${P.filters.maxPerDay === 1 ? "selected" : ""}>Max 1 class/day</option>
              <option value="2" ${P.filters.maxPerDay === 2 ? "selected" : ""}>Max 2 classes/day (Relaxed)</option>
              <option value="3" ${P.filters.maxPerDay === 3 ? "selected" : ""}>Max 3 classes/day (Recommended)</option>
              <option value="4" ${P.filters.maxPerDay === 4 ? "selected" : ""}>Max 4 classes/day</option>
            </select>
          </div>
        </div>

        <div class="grid g2" style="gap:10px;margin-bottom:12px">
          <div>
            <label for="pl-earliest" class="small bold" style="display:block;margin-bottom:4px">Earliest class start:</label>
            <select class="select sm block" id="pl-earliest" aria-label="Earliest start">
              <option value="" ${!P.filters.earliestStart ? "selected" : ""}>Any time (from 08:30)</option>
              <option value="08:30" ${P.filters.earliestStart === "08:30" ? "selected" : ""}>08:30 AM</option>
              <option value="10:10" ${P.filters.earliestStart === "10:10" ? "selected" : ""}>10:10 AM</option>
              <option value="11:50" ${P.filters.earliestStart === "11:50" ? "selected" : ""}>11:50 AM</option>
              <option value="13:30" ${P.filters.earliestStart === "13:30" ? "selected" : ""}>01:30 PM</option>
            </select>
          </div>
          <div>
            <label for="pl-latest" class="small bold" style="display:block;margin-bottom:4px">Latest class finish:</label>
            <select class="select sm block" id="pl-latest" aria-label="Latest finish">
              <option value="" ${!P.filters.latestEnd ? "selected" : ""}>Any time (up to 18:20)</option>
              <option value="13:20" ${P.filters.latestEnd === "13:20" ? "selected" : ""}>By 01:20 PM</option>
              <option value="15:00" ${P.filters.latestEnd === "15:00" ? "selected" : ""}>By 03:00 PM</option>
              <option value="16:40" ${P.filters.latestEnd === "16:40" ? "selected" : ""}>By 04:40 PM</option>
              <option value="18:20" ${P.filters.latestEnd === "18:20" ? "selected" : ""}>By 06:20 PM</option>
            </select>
          </div>
        </div>

        <div>
          <b class="small" style="display:block;margin-bottom:6px">Avoid specific time slots:</b>
          <div class="row wrap" style="gap:6px">
            ${EWU_SLOTS.map((s) => {
              const avoided = (P.filters.avoidSlots || []).includes(s);
              return `<button type="button" class="pl-slot-chip ${avoided ? "avoided" : ""}" data-plan-avoid="${s}">${avoided ? icon("x", "xs") : icon("clock", "xs")} ${esc(s)}</button>`;
            }).join("")}
          </div>
        </div>
      </section>
      <button class="btn primary lg block mt" id="pl-find" ${combos.length ? "" : "disabled"}>${icon("sparkle")} Find Best Combination</button>
      <div class="card mt"><div class="card-h"><h2>Schedule Preview</h2><span class="pill">${best ? "Best option" : "Pinned sections"}</span></div>${miniCal(best ? best.bl : pinnedBlocks)}</div>
      ${combos.length ? `<div class="alert green mt"><span class="a-ic">${icon("check")}</span><div><b>No class clashes found!</b><p>${P.courses.length} courses · ${totalCr} credits · ${combos.length >= 3000 ? "3000+" : combos.length} possible routines</p></div></div>`
          : `<div class="alert red mt"><span class="a-ic">${icon("x")}</span><div><b>${blocked.length ? `No section of ${blocked.map(esc).join(", ")} fits` : "Every combination clashes"}</b><p>${blocked.length ? "Relax a filter or unpin a section." : `Remove a course or a pin, or check the max-classes-per-day rule.`}</p></div></div>`}
      <button class="btn primary lg block mt" id="pl-save" ${best ? "" : "disabled"}>Review &amp; Save ${icon("arrow")}</button>` : ""}</div>`;
  };
  pages.plan.mount = (el) => {
    const P = S().planner;
    P.filters = P.filters || {};
    P.filters.avoidSlots = P.filters.avoidSlots || [];
    $$("[data-rm]", el).forEach((b) => b.addEventListener("click", () => { P.courses = P.courses.filter((c) => c !== b.dataset.rm); delete P.pins[b.dataset.rm]; delete P.facPref?.[b.dataset.rm]; ctx.save(); ctx.rerender(); }));
    $$("[data-sel-pin]", el).forEach((sel) => sel.addEventListener("change", () => {
      const c = sel.dataset.selPin, v = sel.value;
      if (v) { P.pins[c] = v; delete P.facPref?.[c]; } else delete P.pins[c];
      ctx.save(); ctx.rerender();
    }));
    $$("[data-sel-fac]", el).forEach((sel) => sel.addEventListener("change", () => {
      const c = sel.dataset.selFac, v = sel.value;
      P.facPref = P.facPref || {};
      if (v) { P.facPref[c] = v; delete P.pins[c]; } else delete P.facPref[c];
      ctx.save(); ctx.rerender();
    }));
    $$("[data-unpin]", el).forEach((b) => b.addEventListener("click", () => { delete P.pins[b.dataset.unpin]; ctx.save(); ctx.rerender(); }));
    $$("[data-unpin-fac]", el).forEach((b) => b.addEventListener("click", () => { delete P.facPref?.[b.dataset.unpinFac]; ctx.save(); ctx.rerender(); }));
    $("#pl-gap", el)?.addEventListener("change", (e) => { P.filters.gapPref = e.target.value; ctx.save(); ctx.rerender(); });
    $("#pl-max-day", el)?.addEventListener("change", (e) => { P.filters.maxPerDay = Number(e.target.value) || 0; ctx.save(); ctx.rerender(); });
    $("#pl-earliest", el)?.addEventListener("change", (e) => { P.filters.earliestStart = e.target.value; ctx.save(); ctx.rerender(); });
    $("#pl-latest", el)?.addEventListener("change", (e) => { P.filters.latestEnd = e.target.value; ctx.save(); ctx.rerender(); });
    $$("[data-plan-avoid]", el).forEach((b) => b.addEventListener("click", () => {
      const s = b.dataset.planAvoid;
      const idx = P.filters.avoidSlots.indexOf(s);
      if (idx >= 0) P.filters.avoidSlots.splice(idx, 1);
      else P.filters.avoidSlots.push(s);
      ctx.save(); ctx.rerender();
    }));
    const on = (s, fn) => { const b = $(s, el); b && b.addEventListener("click", fn); };
    on("#pl-clear", () => confirmModal("Clear all courses?", "Your selected courses and pinned sections will be removed.", "Clear All", () => { P.courses = []; P.pins = {}; P.facPref = {}; ctx.save(); ctx.rerender(); }, true));
    on("#pl-find", () => ctx.go("#/combos"));
    on("#pl-save", () => applyCombo(generateCombos().combos.sort(SORTS.best)[0]));
  };
  const TAGS = { best: ["Most Balanced", "purple"], gaps: ["Fewer Gaps", "green"], early: ["Earlier Finish", "blue"], rating: ["Highest Rated", "red"] };
  let pickIdx = 0;
  function reasons(x, all) {
    const P = S().planner;
    const pref = P?.filters?.gapPref || "any";
    const out = [];
    if (x.rating >= 4) out.push("Good faculty ratings");
    if (pref === "back-to-back" && x.avgGap <= 15) out.push("Back-to-back classes (no wait)");
    else if (pref === "15-30" && x.avgGap >= 12 && x.avgGap <= 35) out.push("Target 15–30m break between classes");
    else if (pref === "30-60" && x.avgGap >= 30 && x.avgGap <= 65) out.push("Target 30–60m break between classes");
    else if (pref === "60+" && x.avgGap >= 60) out.push("Target 60m+ break between classes");
    else if (x.gaps <= 90) out.push(x.gaps <= 20 ? "Back to back classes" : "Reasonable gaps");
    if (x.lastEnd <= 15 * 60) out.push("Earlier finish time");
    if (x.days <= Math.min(...all.map((y) => y.days))) out.push(`Only ${x.days} days on campus`);
    if (x.seats !== 99 && x.seats >= 10) out.push("More seats available");
    if (x.seats !== 99 && x.seats < 5) out.push("Limited seats (hurry!)");
    if (!x.early) out.push("No early-morning classes");
    return out.slice(0, 3).concat(out.length ? [] : ["No class clashes"]);
  }
  pages.combos = () => {
    const P = S().planner, { combos } = P.courses.length ? generateCombos() : { combos: [] };
    if (!combos.length) return `${ctx.subHead("Best Combinations", "", "#/plan")}<div class="card">${ctx.empty("icon:calcheck", "No combinations yet", "Add courses that don't clash, then try again.", `<a class="btn primary" href="#/planner">Browse courses</a>`)}</div>`;
    const list = combos.slice().sort(SORTS[pSort]).slice(0, 8);
    const totalCr = P.courses.reduce((a, c) => a + crOf(c), 0);
    pickIdx = Math.min(pickIdx, list.length - 1);
    return `${ctx.subHead("Best Combinations", `${esc(P.sem || P.offeredSem || "Next semester")} · Based on your preferences`, "#/plan")}
      <div style="max-width:860px;margin:0 auto">
        <div class="row between nowrap" style="gap:8px;margin-bottom:10px">
          ${ctx.seg([["best", "Recommended"], ["gaps", "Less Gaps"], ["early", "Early Finish"], ["rating", "Faculty Rating"]], pSort, "data-sort")}
          <select class="select sm" id="cb-gap" aria-label="Class Gap Preference" style="max-width:180px">
            <option value="any" ${P.filters.gapPref === "any" || !P.filters.gapPref ? "selected" : ""}>Gap: Any</option>
            <option value="back-to-back" ${P.filters.gapPref === "back-to-back" ? "selected" : ""}>Gap: 0–15m</option>
            <option value="15-30" ${P.filters.gapPref === "15-30" ? "selected" : ""}>Gap: 15–30m</option>
            <option value="30-60" ${P.filters.gapPref === "30-60" ? "selected" : ""}>Gap: 30–60m</option>
            <option value="60+" ${P.filters.gapPref === "60+" ? "selected" : ""}>Gap: 60m+</option>
          </select>
        </div>
      <div class="stack mt">${list.map((x, i) => `<article class="combo ${i === pickIdx ? "best" : ""}" data-pick="${i}" tabindex="0" role="radio" aria-checked="${i === pickIdx}" aria-label="Option ${i + 1}">
        <div class="row between"><div class="row"><span class="opt">Option ${i + 1}</span>${i === 0 ? `<span class="pill ${TAGS[pSort][1]}">${TAGS[pSort][0]}</span>` : ""}<span class="pill ${x.gapCount ? "blue" : "green"}">${x.gapCount ? `${x.avgGap}m avg gap` : "Back-to-back"}</span></div>${x.rating ? `<b style="font-size:18px">${x.rating.toFixed(1)} <span style="color:var(--success)">★</span></b>` : `<span class="pill">${x.days} days</span>`}</div>
        <p class="small muted">${P.courses.length} Courses · ${totalCr} Credits</p><p class="xs" style="color:var(--success-t);display:flex;gap:4px;align-items:center">${icon("checkc", "sm")} No class clashes</p>
        <div class="miniweek">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<span>${DS[d]}</span>`).join("")}${[0, 1, 2, 3, 4, 5, 6].map((d) => `<div class="mwc">${x.bl.filter((b) => b.day === d).map((b) => `<i style="top:${Math.max(2, Math.min(44, ((b.s - 480) / 660) * 50))}px;--cc:${ctx.colorFor(b.code)}" title="${esc(b.code)} ${ctx.fmt12(b.s)}"></i>`).join("")}</div>`).join("")}</div>
        <div class="row between top"><div class="checks">${reasons(x, list).map((r) => `<div><span class="ok">${icon("check")}</span>${r}</div>`).join("")}</div><button class="btn ${i === pickIdx ? "primary" : "outline"} sm" data-view="${i}">View Details ${icon("arrow")}</button></div></article>`).join("")}</div>
      <div class="row mt sticky-bottom"><button class="btn outline lg" id="cb-compare">${icon("grid")} Compare</button><button class="btn primary lg grow" id="cb-choose">Choose This Combination ${icon("arrow")}</button></div></div>`;
  };
  pages.combos.mount = (el) => {
    const list = () => generateCombos().combos.sort(SORTS[pSort]).slice(0, 8);
    const P = S().planner;
    $$("[data-sort]", el).forEach((b) => b.addEventListener("click", () => { pSort = b.dataset.sort; pickIdx = 0; ctx.rerender(); }));
    $("#cb-gap", el)?.addEventListener("change", (e) => { P.filters.gapPref = e.target.value; pickIdx = 0; ctx.save(); ctx.rerender(); });
    $$("[data-pick]", el).forEach((a) => { const pick = () => { pickIdx = Number(a.dataset.pick); ctx.rerender(); }; a.addEventListener("click", (e) => { if (!e.target.closest("[data-view]")) pick(); }); a.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }); });
    $$("[data-view]", el).forEach((b) => b.addEventListener("click", () => {
      const x = list()[Number(b.dataset.view)];
      openModal(modalHead(`Option ${Number(b.dataset.view) + 1}`) + `${miniCal(x.bl)}<div class="mt">${x.c.map((o) => `<div class="lrow"><span style="width:4px;height:36px;border-radius:3px;background:${ctx.colorFor(o.code)}"></span><div class="body"><b>${esc(o.code)} · Sec ${esc(o.s.sec)}</b><span>${esc(o.s.days)} ${ctx.fmt12(o.s.start)}–${ctx.fmt12(o.s.end)}${o.s.lab ? ` · Lab ${esc(o.s.lab.days)} ${ctx.fmt12(o.s.lab.start)}` : ""} · ${esc(o.s.room || "")} · ${esc(ctx.facName(o.s.faculty))}</span></div>${o.s.seats !== undefined ? `<span class="pill ${o.s.seats < 5 ? "amber" : "green"}">${o.s.seats} seats</span>` : ""}</div>`).join("")}</div>
        <button class="btn primary block mt" id="vd-choose">Choose This Combination</button>`, (m) => $("#vd-choose", m).addEventListener("click", () => { closeModal(); applyCombo(x); }));
    }));
    const on = (s, fn) => { const b = $(s, el); b && b.addEventListener("click", fn); };
    on("#cb-choose", () => applyCombo(list()[pickIdx]));
    on("#cb-compare", () => {
      const L = list().slice(0, 3);
      openModal(modalHead("Compare options") + `<div class="table-wrap"><table class="mtable"><tr><td></td>${L.map((_, i) => `<td><b>Option ${i + 1}</b></td>`).join("")}</tr>
        ${[["Days on campus", (x) => x.days], ["Class break", (x) => (x.gapCount ? `${x.avgGap} min avg` : "Back to back")], ["Waiting between classes", (x) => `${Math.round(x.gaps)} min`], ["Latest finish", (x) => ctx.fmt12(x.lastEnd)], ["Early classes", (x) => x.early], ["Faculty rating", (x) => (x.rating ? x.rating.toFixed(1) + " ★" : "—")], ["Fewest seats left", (x) => (x.seats === 99 ? "—" : x.seats)]]
          .map(([l, f]) => `<tr><td class="small muted">${l}</td>${L.map((x) => `<td class="num">${f(x)}</td>`).join("")}</tr>`).join("")}</table></div>`);
    });
  };
  function applyCombo(pick) {
    if (!pick) return;
    const O = ctx.offered(), P = S().planner, sem = P.sem || P.offeredSem || ctx.nextSemesterGuess();
    confirmModal("Save as your routine?", `Your current routine (${S().routine.length} classes) will be replaced with this ${pick.c.length}-course plan for ${esc(sem)}. You can still edit it later.`, "Save Routine", () => {
      const St = S();
      St.routine = pick.c.flatMap((o) => ctx.sectionRows(o.code, o.s).map(({ id, ...r }) => ({ ...r, id: uid(), title: O[o.code].title, room: r.room || "", faculty: o.s.faculty || "" })));
      St.routineSem = sem;
      const firstPlan = !St.study.ev.planner; St.study.ev.planner = true;
      ctx.logEvent("Academic", "calcheck", "green", "Routine planned", `${pick.c.length} courses saved for ${sem}.`, "#/routine");
      ctx.save(); if (firstPlan) ctx.study.award(20, "routine planned");
      toast("Routine saved!", "success", `${pick.c.map((o) => o.code).join(", ")}`); ctx.go("#/routine");
    }, false, "calcheck");
  }

  /* ═════════════ CGPA ═════════════ */
  const semRows = () => {
    const G = S().grades, sems = [...new Set(G.map((g) => g.sem).filter(Boolean))].sort((a, b) => ctx.semesterKey(a) - ctx.semesterKey(b));
    return sems.map((s, i) => ({ s, term: ctx.cgpaOf(G.filter((g) => g.sem === s)), cum: ctx.cgpaOf(G.filter((g) => sems.slice(0, i + 1).includes(g.sem))) })).filter((r) => r.term.credits || r.cum.credits);
  };
  const letterFor = (gpa) => (ctx.GRADES.find((g) => gpa >= g.p - 0.0001) || { g: "F" }).g;
  function lineChart(pts, { h = 190, max = 4, min = 0 } = {}) {
    if (!pts.length) return "";
    const W = 560, pad = 34, n = pts.length, X = (i) => pad + (n === 1 ? (W - pad * 2) / 2 : (i * (W - pad * 2)) / (n - 1)), Y = (v) => h - 26 - ((v - min) / (max - min)) * (h - 50);
    const line = pts.map((p, i) => `${i ? "L" : "M"}${X(i)},${Y(p.v)}`).join(" ");
    return `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="${pts.map((p) => `${p.l} ${p.v.toFixed(2)}`).join(", ")}"><defs><linearGradient id="cg-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c3aed" stop-opacity=".25"/><stop offset="1" stop-color="#7c3aed" stop-opacity="0"/></linearGradient></defs>
      ${[0, 1, 2, 3, 4].map((v) => `<line class="grid-l" x1="${pad}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}"/><text x="4" y="${Y(v) + 4}">${v.toFixed(1)}</text>`).join("")}
      <path d="${line} L${X(n - 1)},${h - 26} L${X(0)},${h - 26} Z" fill="url(#cg-a)"/><path d="${line}" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linejoin="round"/>
      ${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="5" fill="#7c3aed" stroke="#fff" stroke-width="2"/><text class="lbl" x="${X(i)}" y="${Y(p.v) - 11}" text-anchor="middle">${p.v.toFixed(2)}</text><text x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(p.l)}</text>`).join("")}</svg>`;
  }
  pages.grades = () => {
    const St = S(), { cgpa, earned } = ctx.cgpaOf(St.grades);
    const total = St.profile?.creditsTotal || 140, done = Math.max(earned, St.profile?.creditsDone || 0), rem = Math.max(0, total - done);
    const shown = cgpa || Number(St.profile?.cgpa) || 0;
    const rows = semRows(), last = rows[rows.length - 1], prev = rows[rows.length - 2];
    const delta = last && prev ? last.cum.cgpa - prev.cum.cgpa : 0;
    const proj = rows.length >= 2 ? (() => { const t = rows.slice(-2).map((r) => r.term.cgpa), avgT = (t[0] + t[1]) / 2, cr = ctx.cgpaOf(St.grades).credits; return Math.min(4, (shown * cr + avgT * 15) / (cr + 15)); })() : 0;
    if (!St.grades.length && !shown) return `${ctx.head("My CGPA", `Keep going, ${esc(ctx.firstName())}!`)}<div class="card">${ctx.empty("icon:bars", "No grades yet", "Sync your Grade Report to see your CGPA, semester trend and degree progress, or add courses by hand.", `<div class="row center"><a class="btn primary" href="#/sync">${icon("sync")} Sync Grade Report</a><button class="btn" id="g-add">${icon("plus")} Add Course</button></div>`)}</div>`;
    const latest = {}; St.grades.slice().sort((a, b) => ctx.semesterKey(a.sem) - ctx.semesterKey(b.sem)).forEach((g) => { latest[g.code] = g; });
    const perf = Object.values(latest).filter((g) => !ctx.NON_GPA.has(g.g)).slice(-6).reverse();
    return `${ctx.demoBanner()}${ctx.head("CGPA &amp; Degree Progress", "Track your performance and see how close you are to graduation.", `<a class="btn outline" href="#/whatif">${icon("calc")} What-If Calculator</a>`)}
      <div class="grid g4">
        <div class="cgpa-card"><span class="small" style="opacity:.9">Current CGPA</span><div class="row nowrap between"><div class="big num">${shown ? shown.toFixed(2) : "—"}<small>/ 4.00</small></div></div>
          <div class="row" style="margin-top:6px"><span class="small" style="opacity:.9">Overall CGPA</span>${delta ? `<span class="up">${delta > 0 ? "↑" : "↓"} ${Math.abs(delta).toFixed(2)}</span><span class="xs" style="color:rgba(255,255,255,.85)">vs last semester</span>` : ""}</div>${icon("bars", "deco")}</div>
        <a class="card" href="#/degree"><span class="xs">Completed Credits</span><div class="stat"><span class="v num">${done} <small>/ ${total}</small></span></div>${ctx.bar((100 * done) / total, "grad")}<span class="xs">${Math.round((100 * done) / total)}% completed</span></a>
        <a class="card" href="#/degree"><span class="xs">Remaining Credits</span><div class="row nowrap"><span class="itile sm orange">${icon("clock")}</span><span class="stat"><span class="v num">${rem}</span></span></div><span class="xs">To graduate</span></a>
        <a class="card" href="#/whatif"><span class="xs">Projected CGPA</span><div class="row nowrap"><span class="itile sm green">${icon("trend")}</span><span class="stat"><span class="v num">${proj ? proj.toFixed(2) : "—"}</span></span></div><span class="xs">${proj ? "If current trend continues" : "Needs 2+ semesters"}</span></a>
      </div>
      <div class="split mt">
        <section class="card"><div class="card-h"><h2>Semester-wise CGPA</h2><a class="see" href="#/degree">View Details ${icon("arrow", "sm")}</a></div>${rows.length ? lineChart(rows.map((r) => ({ l: r.s.replace(/(\w+)-\d\d(\d\d)/, (m, t, y) => `${t} ${y}`), v: r.cum.cgpa }))) : `<p class="small muted">Grades with a semester will show your trend here.</p>`}</section>
        <section class="card"><div class="card-h"><h2>Degree Progress</h2><a class="see" href="#/degree">View</a></div>${degreeCats(4)}<p class="small mt-s"><b>Total: ${done} / ${total} Credits</b></p></section>
      </div>
      <div class="grid g4 mt">
        <div class="card row nowrap"><span class="itile purple">${icon("cap")}</span><div class="stat"><span class="v num">${done}</span><span class="l">Credits Completed</span>${ctx.bar((100 * done) / total)}</div></div>
        <div class="card row nowrap"><span class="itile green">${icon("notes")}</span><div class="stat"><span class="v num">${rem}</span><span class="l">Credits Remaining</span>${ctx.bar((100 * rem) / total, "green")}</div></div>
        <div class="card row nowrap"><span class="itile pink">${icon("book")}</span><div class="stat"><span class="v num">${last ? last.term.cgpa.toFixed(2) : "—"}</span><span class="l">Semester GPA${last ? `<br>${esc(last.s)}` : ""}</span></div></div>
        <div class="card row nowrap"><span class="itile blue">${icon("trend")}</span><div class="stat"><span class="v">${last ? letterFor(last.term.cgpa) : "—"}</span><span class="l">Current Semester<br>GPA Equivalent</span></div></div>
      </div>
      <div class="grid g2 mt">
        <section class="card"><div class="card-h"><h2>Course-wise Performance</h2><a class="see" href="#/grades?all=1" id="g-all">See All</a></div>${perf.map((g) => `<div class="row nowrap" style="padding:8px 0"><span class="small ellipsis" style="width:42%">${esc(g.code)}${g.title ? " - " + esc(g.title) : ""}</span><div class="grow">${ctx.bar((100 * ctx.gradePoint(g.g)) / 4, ctx.gradePoint(g.g) >= 3.5 ? "" : ctx.gradePoint(g.g) >= 3 ? "green" : ctx.gradePoint(g.g) >= 2.5 ? "blue" : "orange")}</div><b class="small" style="width:28px">${esc(g.g)}</b><span class="small muted num">${ctx.gradePoint(g.g).toFixed(2)}</span></div>`).join("") || '<p class="small muted">No graded courses yet.</p>'}</section>
        <div class="mascot-card" style="align-self:start"><img src="/img/mascot-thumbs.webp" alt="" width="110"><div><b>${done / total >= 0.5 ? "Great progress!" : "Keep going!"}</b><p>You have completed ${Math.round((100 * done) / total)}% of your degree requirements.</p></div></div>
      </div>
      <section class="card mt" id="all-courses"><div class="card-h"><h2>All Courses</h2><button class="btn sm" id="g-add">${icon("plus")} Add Course</button></div>
        <div class="table-wrap"><table class="mtable"><tr><td class="xs">Semester</td><td class="xs">Course</td><td class="xs">Cr</td><td class="xs">Grade</td><td class="xs">Points</td><td></td></tr>
        ${St.grades.slice().sort((a, b) => ctx.semesterKey(b.sem) - ctx.semesterKey(a.sem)).map((g) => `<tr><td class="small">${esc(g.sem || "—")}</td><td><b>${esc(g.code)}</b><div class="xs">${esc(g.title || "")}</div></td><td class="num">${g.cr}</td><td><select class="select sm" data-gr="${g.id}" aria-label="Grade for ${esc(g.code)}">${ctx.GRADES.map((x) => x.g).concat([...ctx.NON_GPA]).map((x) => `<option ${x === g.g ? "selected" : ""}>${x}</option>`).join("")}</select></td><td class="num">${ctx.NON_GPA.has(g.g) ? "—" : (ctx.gradePoint(g.g) * g.cr).toFixed(2)}</td><td><button class="btn sm icon-only ghost" data-gdel="${g.id}" aria-label="Remove ${esc(g.code)}">${icon("trash")}</button></td></tr>`).join("")}</table></div>
        <p class="xs mt-s">EWU scale (Fall 2023 onward): ${ctx.GRADES.map((x) => `${x.g} ${x.p.toFixed(2)}`).join(" · ")}. P, S, U, R, I and W don't count toward CGPA. Retakes count the latest grade.</p></section>`;
  };
  function degreeCats(limit = 99) {
    const D = S().degree;
    if (!D.length) return `<p class="small muted">Sync your <b>Degree Review</b> page to see credits by requirement.</p>`;
    const IC = ["book", "cap", "grid", "star", "notes", "award"], TN = ["blue", "purple", "teal", "orange", "green", "pink"];
    return D.filter((d) => d.total > 0).slice(0, limit).map((d, i) => `<div class="row nowrap" style="padding:7px 0"><span class="itile sm ${TN[i % 6]}">${icon(IC[i % 6])}</span><div class="grow min0"><div class="row between nowrap"><span class="small ellipsis">${esc(String(d.category || "Other").replace(/ Courses?$/i, ""))}</span><b class="small num nw">${d.done} / ${d.total}</b></div>${ctx.bar(d.total ? (100 * d.done) / d.total : 100, d.done >= d.total ? "green" : "")}</div>${d.done >= d.total ? `<span style="color:var(--success)">${icon("checkc", "sm")}</span>` : ""}</div>`).join("");
  }
  pages.grades.mount = (el) => {
    $$("[data-gr]", el).forEach((s) => s.addEventListener("change", () => { S().grades.find((g) => g.id === s.dataset.gr).g = s.value; ctx.save(); ctx.rerender(); }));
    $$("[data-gdel]", el).forEach((b) => b.addEventListener("click", () => { S().grades = S().grades.filter((g) => g.id !== b.dataset.gdel); ctx.save(); ctx.rerender(); toast("Course removed", "info"); }));
    const all = $("#g-all", el); all && all.addEventListener("click", (e) => { e.preventDefault(); $("#all-courses").scrollIntoView({ behavior: "smooth" }); });
    $$("#g-add", el).forEach((b) => b.addEventListener("click", () => openModal(modalHead("Add course grade") + `<form id="g-form" class="grid g2">
      <label class="field">Semester<input class="input" name="sem" required value="${esc(S().routineSem || ctx.currentSemester())}"></label><label class="field">Course code<input class="input" name="code" required placeholder="CSE211"></label>
      <label class="field">Title<input class="input" name="title"></label><label class="field">Credits<input class="input" name="cr" type="number" step="0.5" value="3" required></label>
      <label class="field">Grade<select class="select" name="g">${ctx.GRADES.map((x) => `<option>${x.g}</option>`).join("")}</select></label>
      <div class="row full-row"><button type="button" class="btn neutral grow" data-close>Cancel</button><button class="btn primary grow">Add</button></div></form>`, (m) => {
      $("#g-form", m).addEventListener("submit", (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); S().grades.push({ ...f, sem: ctx.normSemester(f.sem) || f.sem, code: f.code.toUpperCase().replace(/\s/g, ""), cr: Number(f.cr), id: uid() }); ctx.save(); closeModal(); ctx.rerender(); toast("Course added"); });
    })));
  };

  /* ═════════════ DEGREE PROGRESS ═════════════ */
  let dTab = "overview";
  const CU_TABS = ["ewu", "updated", "edited"];
  pages.degree = () => {
    const qt = ctx.qparam("tab"); if (qt) { if (["overview", "requirements", "completed", "remaining", ...CU_TABS].includes(qt)) dTab = qt; history.replaceState(null, "", "#/degree"); }
    const St = S(), { earned } = ctx.cgpaOf(St.grades);
    const total = St.profile?.creditsTotal || 140, done = Math.max(earned, St.profile?.creditsDone || 0);
    const inProg = St.routine.length ? [...new Map(St.routine.filter((r) => !r.lab).map((r) => [r.code, r])).keys()].filter((c) => !St.grades.some((g) => g.code === c && g.sem === St.routineSem)).length * 3 : 0;
    const rem = Math.max(0, total - done - inProg), pct = Math.round((100 * done) / total);
    const floorsDone = Math.min(4, Math.floor((done / total) * 4 + 0.0001));
    const FL = [["Final Year", 14], ["Year 3", 31], ["Year 2", 48], ["Year 1", 65]];
    const perFloor = total / 4;
    const building = `<div class="building-wrap"><div class="lbls">${FL.map(([l, y]) => `<div style="top:${y}%">${l}</div>`).join("")}</div>
      <div class="building"><img src="/img/building.webp" alt="A building whose floors light up as you complete each year of your degree" width="226" height="355">${FL.map(([, y], i) => { const lvl = 3 - i, on = lvl < floorsDone; return `<span class="floor ${on ? "" : "off"}" style="top:${y - 7}%;height:14%;${on && lvl === 3 ? "background:rgba(255,196,80,.28)" : ""}"></span>`; }).join("")}</div>
      <div class="rlbls" style="position:relative">${FL.map(([l, y], i) => { const lvl = 3 - i, on = lvl < floorsDone, left = Math.max(0, Math.round((lvl + 1) * perFloor - done)); return `<div style="top:${y}%"><span class="ok ${on ? "" : "no"}">${icon("check")}</span><span>${on ? `${l}<br><span class="xs">Completed</span>` : `<span class="xs">${left} credits<br>remaining</span>`}</span></div>`; }).join("")}</div></div>`;
    const latest = {}; St.grades.slice().sort((a, b) => ctx.semesterKey(a.sem) - ctx.semesterKey(b.sem)).forEach((g) => { latest[g.code] = g; });
    const completed = Object.values(latest).filter((g) => g.g && !["F", "U", "I", "W"].includes(g.g));
    let body;
    if (dTab === "overview") body = `<section class="card row nowrap" style="gap:18px"><div class="ring lg grad-g" style="--p:${pct}" role="img" aria-label="${pct}% completed"><div><b>${pct}%</b><span>Completed</span></div></div>
        <div class="grow"><b style="font-size:24px">${done} / ${total}</b><p class="xs">Total Credits</p>${[["var(--success)", "Completed", done], ["var(--primary)", "In Progress", inProg], ["var(--surface-3)", "Remaining", rem]].map(([c, l, v]) => `<div class="row between small" style="margin-top:6px"><span class="row" style="gap:8px"><i style="width:10px;height:10px;border-radius:50%;background:${c};display:inline-block"></i>${l}</span><b class="num">${v}</b></div>`).join("")}</div></section>
      <section class="card mt">${building}</section>
      ${St.degree.some((d) => d.done > 0) ? `<section class="card mt"><div class="card-h"><h2>Credits done by area</h2><span class="pill">${St.degree.reduce((a, d) => a + d.done, 0)} credits</span></div>${pieHtml(St.degree.filter((d) => d.done > 0).map((d) => ({ label: d.category, value: d.done })), { center: String(St.degree.reduce((a, d) => a + d.done, 0)), sub: "done", aria: "Credits completed in each requirement area" })}</section>` : ""}
      <section class="card mt"><h2 style="margin-bottom:8px">Requirement Categories</h2>${degreeCats()}</section>`;
    else if (dTab === "ewu") body = ctx.curUi.official();
    else if (dTab === "updated" || dTab === "edited") body = ctx.curUi.plan(dTab);
    else if (dTab === "requirements") body = `<section class="card">${degreeCats()}</section><p class="xs mt-s">From your portal's Degree Review page. Re-sync after each semester.</p>`;
    else if (dTab === "completed") body = `<section class="card">${completed.length ? completed.map((g) => `<div class="lrow"><span class="itile sm green">${icon("check")}</span><div class="body"><b>${esc(g.code)}</b><span>${esc(g.title || "")} · ${esc(g.sem || "")}</span></div><span class="small num">${g.cr} cr</span><span class="pill purple">${esc(g.g)}</span></div>`).join("") : ctx.empty("icon:checkc", "Nothing completed yet", "Sync your Grade Report to list completed courses.")}</section>`;
    else body = `<section class="card">${St.degree.filter((d) => d.total > d.done).map((d) => `<div class="lrow"><span class="itile sm orange">${icon("clock")}</span><div class="body"><b>${esc(d.category)}</b><span>${d.done} of ${d.total} done</span></div><b class="num">${(d.total - d.done).toFixed(1).replace(/\.0$/, "")} left</b></div>`).join("") || ctx.empty("icon:cap", "All categories done", "Or sync your Degree Review to check.")}</section>
      ${St.recommended.length ? `<section class="card mt"><h3>Recommended next by the portal</h3><div class="row mt-s">${St.recommended.map((r) => `<span class="tag">${esc(r.code)} · ${r.cr} cr</span>`).join("")}</div></section>` : ""}`;
    return `${ctx.subHead("Degree Progress", esc(St.profile?.program || ""), "#/grades")}<div style="max-width:${CU_TABS.includes(dTab) ? 1180 : 760}px;margin:0 auto">${ctx.seg([["overview", "Overview"], ["ewu", "EWU curriculum"], ["updated", "Updated plan"], ["edited", "Edited plan"], ["requirements", "Requirements"], ["completed", "Completed"], ["remaining", "Remaining"]], dTab, "data-dt")}<div class="mt">${body}</div></div>`;
  };
  pages.degree.mount = (el) => { $$("[data-dt]", el).forEach((b) => b.addEventListener("click", () => { dTab = b.dataset.dt; ctx.rerender(); })); if (CU_TABS.includes(dTab)) ctx.curUi.mount(el); };

  /* ═════════════ WHAT-IF CALCULATOR ═════════════ */
  let wTab = "semester", wRows = null;
  const defaultRows = () => {
    const St = S(), graded = new Set(St.grades.filter((g) => g.sem === St.routineSem).map((g) => g.code));
    return [...new Map(St.routine.filter((r) => !r.lab && !graded.has(r.code)).map((r) => [r.code, r])).values()].map((r) => ({ code: r.code, title: r.title || "", cr: 3, g: "A-" }));
  };
  pages.whatif = () => {
    const St = S(), base = ctx.cgpaOf(St.grades), total = St.profile?.creditsTotal || 140, done = Math.max(base.earned, St.profile?.creditsDone || 0);
    wRows = wRows || (St.plans.whatif.length ? St.plans.whatif.map((r) => ({ ...r })) : defaultRows());
    const status = `<h3>Current Status</h3><div class="card soft mt-s stats-strip" style="grid-template-columns:repeat(3,1fr)">${[[base.cgpa ? base.cgpa.toFixed(2) : "—", "Current CGPA", "var(--primary)"], [done, "Credits Completed", ""], [Math.max(0, total - done), "Credits Remaining", ""]].map(([v, l, c]) => `<div style="flex-direction:column;align-items:flex-start;gap:2px"><b class="num" style="font-size:24px;${c ? `color:${c}` : ""}">${v}</b><span>${l}</span></div>`).join("")}</div>`;
    let body = "";
    if (wTab === "semester") {
      const add = wRows.filter((r) => r.code && Number(r.cr) > 0);
      const cr = add.reduce((a, r) => a + Number(r.cr), 0), pts = add.reduce((a, r) => a + Number(r.cr) * ctx.gradePoint(r.g), 0);
      const pred = base.credits + cr ? (base.points + pts) / (base.credits + cr) : 0, d = pred - base.cgpa;
      body = `${status}<div class="row between mt"><h3>Add Predicted Grades</h3><span class="pill">${esc(St.routineSem || ctx.currentSemester())}</span></div>
        <section class="card tight mt-s">${wRows.map((r, i) => `<div class="row nowrap wi-row" style="padding:8px 0;border-bottom:1px solid var(--border)"><span style="width:4px;height:30px;border-radius:3px;background:${ctx.colorFor(r.code)}"></span><input class="input" data-wcode="${i}" value="${esc(r.code)}" placeholder="Code" aria-label="Course code" style="width:96px;min-height:40px;font-weight:700"><span class="small muted grow ellipsis wi-t">${esc(r.title)}</span>
          <select class="select sm" data-wg="${i}" aria-label="Predicted grade for ${esc(r.code)}">${ctx.GRADES.map((x) => `<option ${x.g === r.g ? "selected" : ""}>${x.g}</option>`).join("")}</select><input class="input num" data-wcr="${i}" type="number" step="0.5" min="0" value="${r.cr}" aria-label="Credits" style="width:62px;min-height:40px;text-align:center"><button class="btn sm icon-only ghost" data-wdel="${i}" aria-label="Remove">${icon("x")}</button></div>`).join("") || '<p class="small muted" style="padding:8px">Add the courses you are taking this semester.</p>'}
          <div class="row between" style="padding-top:10px"><button class="btn outline sm" id="w-add">${icon("plus")} Add Course</button><span class="small">Total Credits <b class="num" style="margin-left:8px">${cr}</b></span></div></section>
        <div class="card tint-green mt"><h3>Predicted Result</h3><div class="row nowrap mt-s" style="gap:20px"><div><b style="font-size:40px" class="num">${pred ? pred.toFixed(2) : "—"}</b><p class="xs">Predicted CGPA</p>${d ? `<span class="pill ${d >= 0 ? "green" : "red"}">${d >= 0 ? "↑" : "↓"} ${Math.abs(d).toFixed(2)}</span>` : ""}</div>
          <div class="grow stack" style="gap:8px"><div class="row nowrap small"><span style="width:110px" class="muted">Current</span>${ctx.bar((100 * base.cgpa) / 4, "")}<b class="num">${base.cgpa.toFixed(2)}</b></div><div class="row nowrap small"><span style="width:110px" class="muted">After This Semester</span>${ctx.bar((100 * pred) / 4, "grad")}<b class="num">${pred.toFixed(2)}</b></div></div></div></div>
        <button class="btn primary lg block mt" id="w-save">Save This Plan ${icon("arrow")}</button>`;
    } else if (wTab === "target") {
      body = `${status}<section class="card mt stack"><h3>What do I need next semester?</h3><div class="grid g2"><label class="field">Target CGPA<input class="input" id="t-cg" type="number" step="0.01" min="0" max="4" value="${Math.min(4, Math.max(3, Math.ceil((base.cgpa + 0.1) * 10) / 10)).toFixed(2)}"></label><label class="field">Credits next semester<input class="input" id="t-cr" type="number" step="0.5" min="1" value="${St.rules.maxCredit || 13}"></label></div><div id="t-out" aria-live="polite"></div></section>`;
    } else {
      const left = Math.max(0, total - done);
      body = `${status}<section class="card mt stack"><h3>When will I graduate?</h3><label class="field">Credits per semester<input class="input" id="cp-cr" type="number" step="0.5" min="1" value="${St.rules.maxCredit || 13}"></label><div id="cp-out" aria-live="polite"></div><p class="xs">${left} credits left. EWU runs Spring, Summer and Fall semesters.</p></section>`;
    }
    return `${ctx.subHead("What-If Calculator", "", "#/grades")}<div style="max-width:760px;margin:0 auto">${ctx.seg([["semester", "Semester"], ["target", "Target CGPA"], ["credit", "Credit Planner"]], wTab, "data-wt", "fill")}<div class="mt">${body}</div></div>`;
  };
  pages.whatif.mount = (el) => {
    $$("[data-wt]", el).forEach((b) => b.addEventListener("click", () => { wTab = b.dataset.wt; ctx.rerender(); }));
    const keep = (sel, i, k, fn = (v) => v) => $$(sel, el).forEach((x) => x.addEventListener("change", () => { wRows[Number(x.dataset[i])][k] = fn(x.value); ctx.rerender(); }));
    keep("[data-wg]", "wg", "g"); keep("[data-wcr]", "wcr", "cr", Number); keep("[data-wcode]", "wcode", "code", (v) => v.toUpperCase().replace(/\s/g, ""));
    $$("[data-wdel]", el).forEach((b) => b.addEventListener("click", () => { wRows.splice(Number(b.dataset.wdel), 1); ctx.rerender(); }));
    const on = (s, fn) => { const b = $(s, el); b && b.addEventListener("click", fn); };
    on("#w-add", () => { wRows.push({ code: "", title: "", cr: 3, g: "A" }); ctx.rerender(); setTimeout(() => $$("[data-wcode]").pop()?.focus()); });
    on("#w-save", () => { S().plans.whatif = wRows.map((r) => ({ ...r })); ctx.save(); toast("Plan saved", "success", "Your predicted grades are saved."); });
    const tcg = $("#t-cg", el);
    if (tcg) {
      const calc = () => {
        const { points, credits } = ctx.cgpaOf(S().grades), t = Number(tcg.value), n = Number($("#t-cr", el).value), need = (t * (credits + n) - points) / n, g = ctx.GRADES.slice().reverse().find((x) => x.p >= need);
        $("#t-out", el).innerHTML = !n ? "" : need > 4 ? `<div class="alert red"><span class="a-ic">${icon("x")}</span><div><b>Not reachable in ${n} credits</b><p>You'd need ${need.toFixed(2)}. Spread it over more semesters.</p></div></div>` : need <= 0 ? `<div class="alert green"><span class="a-ic">${icon("check")}</span><div><b>Already there</b><p>Keep it up!</p></div></div>` : `<div class="alert purple"><span class="a-ic">${icon("target")}</span><div><b>You need a term GPA of ${need.toFixed(2)}</b><p>About ${g ? g.g : "A+"} on average across ${n} credits.</p></div></div>`;
      };
      tcg.addEventListener("input", calc); $("#t-cr", el).addEventListener("input", calc); calc();
    }
    const cp = $("#cp-cr", el);
    if (cp) {
      const calc = () => {
        const St = S(), total = St.profile?.creditsTotal || 140, done = Math.max(ctx.cgpaOf(St.grades).earned, St.profile?.creditsDone || 0), n = Number(cp.value), sems = n ? Math.ceil(Math.max(0, total - done) / n) : 0;
        let sem = St.routineSem || ctx.currentSemester(); const order = ["Spring", "Summer", "Fall"]; for (let i = 0; i < sems; i++) { const [t, y] = sem.split("-"); const k = order.indexOf(t); sem = k === 2 ? `Spring-${Number(y) + 1}` : `${order[k + 1]}-${y}`; }
        $("#cp-out", el).innerHTML = `<div class="alert purple"><span class="a-ic">${icon("cap")}</span><div><b>${sems} more semester${sems === 1 ? "" : "s"}</b><p>${sems ? `At ${n} credits per semester you could finish around ${esc(sem.replace("-", " "))}.` : "You've completed your required credits!"}</p></div></div>`;
      };
      cp.addEventListener("input", calc); calc();
    }
  };

  /* ═════════════ MARKS & ATTENDANCE ESTIMATOR ═════════════ */
  const DEFAULT_PARTS = [["Quiz 1", 10], ["Quiz 2", 10], ["Assignment 1", 10], ["Mid Term", 30], ["Final Exam", 40]];
  let mCourse = null, mTab = "marks";
  const marksOf = (c) => (S().marks[c] = S().marks[c] || { parts: DEFAULT_PARTS.map(([n, w]) => ({ n, w, got: "" })) });
  const gradeOf = (pct) => ctx.GRADES.find((g) => pct >= g.min) || ctx.GRADES[ctx.GRADES.length - 1];
  ctx.marksSummary = (c) => { const m = S().marks[c]; if (!m) return null; const done = m.parts.filter((p) => p.got !== "" && p.got != null); const got = done.reduce((a, p) => a + Number(p.got), 0), of = done.reduce((a, p) => a + Number(p.w), 0); return { got, of, total: m.parts.reduce((a, p) => a + Number(p.w), 0) }; };
  pages.marks = () => {
    const St = S(), courses = [...new Set(St.routine.map((r) => r.code))];
    if (!courses.length) return `${ctx.subHead("Marks &amp; Attendance Estimator", "", "#/courses")}<div class="card">${ctx.empty("icon:percent", "Add your courses first", "Sync your routine so we know your courses.", `<a class="btn primary" href="#/sync">Sync Portal</a>`)}</div>`;
    const qc = ctx.qparam("c"); if (qc && courses.includes(qc.toUpperCase())) mCourse = qc.toUpperCase();
    if (!courses.includes(mCourse)) mCourse = courses[0];
    const picker = `<div style="display:flex;justify-content:center;margin-bottom:12px"><select class="select" id="m-course" style="width:auto;font-weight:600" aria-label="Course">${courses.map((c) => `<option value="${esc(c)}" ${c === mCourse ? "selected" : ""}>${esc(c)}${St.routine.find((r) => r.code === c)?.title ? " - " + esc(St.routine.find((r) => r.code === c).title) : ""}</option>`).join("")}</select></div>`;
    return `${ctx.subHead("Marks &amp; Attendance Estimator", "", ctx.qparam("from") === "course" ? `#/course?c=${encodeURIComponent(mCourse)}` : "#/courses")}<div style="max-width:760px;margin:0 auto">${picker}
      ${ctx.seg([["marks", "Marks Estimator"], ["att", "Attendance Estimator"]], mTab, "data-mt", "fill")}<div class="mt" id="m-body">${mTab === "marks" ? marksBody(mCourse) : ctx.attendance.panel(mCourse)}</div></div>`;
  };
  function marksBody(c) {
    const m = marksOf(c), total = m.parts.reduce((a, p) => a + Number(p.w), 0);
    const firstOpen = m.parts.findIndex((p) => p.got === "" || p.got == null);
    return `<h3>1. Enter your expected marks</h3><p class="small muted">Fill in your expected score for remaining components.</p>
      <section class="card tight mt-s"><table class="mtable">${m.parts.map((p, i) => `<tr class="${p.got === "" || p.got == null ? (i === firstOpen ? "upcoming" : "") : ""}"><td><b style="font-weight:600">${esc(p.n)}</b> <span class="xs">(${p.got === "" || p.got == null ? "Upcoming" : "Completed"})</span></td><td class="num muted" style="width:56px">${p.w}</td><td style="width:96px"><input class="input num" type="number" min="0" max="${p.w}" step="0.5" data-got="${i}" value="${esc(p.got)}" placeholder="—" aria-label="${esc(p.n)} marks out of ${p.w}"></td></tr>`).join("")}</table>
        <div class="row between mt-s"><span class="xs">${total === 100 ? "Total weight 100" : `Weights add up to ${total}, not 100`}</span><button class="btn sm ghost" id="m-edit">${icon("edit")} Edit components</button></div></section>
      <div id="m-out">${marksOut(c)}</div>`;
  }
  function marksOut(c) {
    const m = marksOf(c), total = m.parts.reduce((a, p) => a + Number(p.w), 0);
    const got = m.parts.reduce((a, p) => a + (p.got === "" || p.got == null ? 0 : Number(p.got)), 0);
    const counted = m.parts.filter((p) => p.got !== "" && p.got != null).reduce((a, p) => a + Number(p.w), 0);
    const pct = counted ? (100 * got) / counted : 0, g = gradeOf(pct); // estimate from what has been assessed so far
    const open = m.parts.map((p) => p.got === "" || p.got == null), last = m.parts[open.includes(true) ? open.lastIndexOf(true) : m.parts.length - 1];
    const otherGot = got - (last.got === "" || last.got == null ? 0 : Number(last.got));
    const opts = [0.5, 0.6, 0.7, 0.8, 0.9, 1].map((f) => Math.round(last.w * f * 2) / 2);
    const scale = ctx.GRADES.slice().reverse();
    return `<h3 class="mt">2. See your estimated result</h3>
      <div class="est mt-s"><div class="grade"><b>${g.g}</b><span class="xs">Estimated Grade</span></div><div><span class="xs">Total Marks (Est.)</span><b style="font-size:24px;display:block" class="num">${got % 1 ? got.toFixed(1) : got} / ${counted || total}</b></div><div><span class="xs">Percentage</span><b style="font-size:24px;display:block" class="num">${pct.toFixed(1)}%</b></div></div>
      <div class="gstrip mt-s">${scale.map((x, i) => `<div class="${x.g === g.g ? "on" : ""}"><b>${x.g}</b>${x.min}${i < scale.length - 1 ? `-${scale[i + 1].min - 1}` : "+"}</div>`).join("")}</div>
      <h3 class="mt">What if I score different in ${esc(last.n)}?</h3>
      <div class="whatif mt-s">${opts.map((v) => { const p2 = total ? (100 * (otherGot + v)) / total : 0; return `<button data-wi="${v}" data-wi-i="${m.parts.indexOf(last)}" aria-pressed="${String(last.got) === String(v)}"><span>${v}/${last.w}</span><b>${gradeOf(p2).g}</b><span>${p2.toFixed(1)}%</span></button>`; }).join("")}</div>
      <p class="xs mt-s">Cut-offs: ${ctx.GRADES.slice(0, -1).map((x) => `${x.g} ${x.min}`).join(" · ")}. They vary by course outline, so check yours.</p>
      <button class="btn primary lg block mt" id="m-save">${icon("bookmark")} Save This Plan</button>`;
  }
  pages.marks.mount = (el) => {
    $("#m-course", el).addEventListener("change", (e) => { mCourse = e.target.value; ctx.rerender(); });
    $$("[data-mt]", el).forEach((b) => b.addEventListener("click", () => { mTab = b.dataset.mt; ctx.rerender(); }));
    const c = mCourse, m = marksOf(c);
    const refresh = () => { const o = $("#m-out", el); if (o) { o.innerHTML = marksOut(c); bindOut(); } };
    const bindOut = () => {
      $$("[data-wi]", el).forEach((b) => b.addEventListener("click", () => { m.parts[Number(b.dataset.wiI)].got = b.dataset.wi; ctx.save({ silent: true }); ctx.rerender(); }));
      const s = $("#m-save", el); s && s.addEventListener("click", () => { ctx.save(); toast("Plan saved", "success", `${c}: estimate saved.`); });
    };
    $$("[data-got]", el).forEach((i) => i.addEventListener("input", () => { m.parts[i.dataset.got].got = i.value; ctx.save({ silent: true }); refresh(); }));
    bindOut();
    const ed = $("#m-edit", el); ed && ed.addEventListener("click", () => openModal(modalHead("Edit components") + `<form id="mc-form" class="stack"><div id="mc-rows" class="stack" style="gap:8px">${m.parts.map((p) => `<div class="row nowrap"><input class="input" name="n" value="${esc(p.n)}" aria-label="Component name"><input class="input num" name="w" type="number" min="0" max="100" value="${p.w}" aria-label="Out of" style="width:90px"><button type="button" class="btn icon-only neutral" data-rmrow aria-label="Remove">${icon("x")}</button></div>`).join("")}</div>
      <button type="button" class="btn outline sm" id="mc-add">${icon("plus")} Add component</button><p class="xs">Copy components and marks from your course outline. Weights should add up to 100.</p><button class="btn primary block">Save</button></form>`, (mm) => {
      const rows = $("#mc-rows", mm);
      rows.addEventListener("click", (e) => { if (e.target.closest("[data-rmrow]")) e.target.closest(".row").remove(); });
      $("#mc-add", mm).addEventListener("click", () => rows.insertAdjacentHTML("beforeend", `<div class="row nowrap"><input class="input" name="n" placeholder="e.g. Lab" aria-label="Component name"><input class="input num" name="w" type="number" min="0" max="100" value="10" aria-label="Out of" style="width:90px"><button type="button" class="btn icon-only neutral" data-rmrow aria-label="Remove">${icon("x")}</button></div>`));
      $("#mc-form", mm).addEventListener("submit", (e) => { e.preventDefault(); const old = Object.fromEntries(m.parts.map((p) => [p.n, p.got])); m.parts = $$(".row", rows).map((r) => ({ n: r.querySelector('[name="n"]').value.trim() || "Component", w: Number(r.querySelector('[name="w"]').value) || 0, got: old[r.querySelector('[name="n"]').value.trim()] ?? "" })); ctx.save(); closeModal(); ctx.rerender(); });
    }));
    if (mTab === "att") ctx.attendance.mount(el, c);
  };

  /* ═════════════ DEADLINES ═════════════ */
  let tTab = "All";
  const TYPES = ["Assignment", "Quiz", "Lab", "Presentation", "Exam", "Advising", "Other"];
  pages.tasks = () => {
    const St = S(), now = new Date(), endToday = new Date(now); endToday.setHours(23, 59, 59, 999);
    const endWeek = new Date(endToday); endWeek.setDate(endWeek.getDate() + 6);
    const feeItems = (St.payments.schedule || []).filter((p) => !p.late && !St.paid[p.due] && ctx.daysUntil(p.due) >= 0).map((p) => ({ title: "Tuition payment", course: "", type: "Fees", due: new Date(p.due + "T23:59:00").toISOString(), where: ctx.fmtMoney(p.amount) }));
    const filt = (t) => tTab === "All" || (tTab === "Assignments" ? ["Assignment", "Lab", "Presentation", "Quiz", "Other"].includes(t.type) : tTab === "Exams" ? t.type === "Exam" : tTab === "Fees" ? t.type === "Fees" : t.type === "Advising");
    const open = St.tasks.filter((t) => !t.done).concat(feeItems).filter(filt).sort((a, b) => new Date(a.due) - new Date(b.due));
    const groups = [["Today", now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }), open.filter((t) => new Date(t.due) <= endToday)],
    ["This Week", `${now.getDate()} – ${endWeek.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`, open.filter((t) => new Date(t.due) > endToday && new Date(t.due) <= endWeek)],
    ["Later", `After ${endWeek.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`, open.filter((t) => new Date(t.due) > endWeek)]];
    const done = St.tasks.filter((t) => t.done);
    return `${ctx.head("Deadlines", "Stay on track, never miss a deadline.", `<button class="btn primary" id="t-add">${icon("plus")} Add</button>`, ctx.art("mascot-laptop", "Plan today,<br>Stress less<br>tomorrow!"))}
      ${ctx.seg(["All", "Assignments", "Exams", "Fees", "Advising"].map((x) => [x, x]), tTab, "data-tt")}
      ${open.length || done.length ? `<section class="card mt"><div class="card-h"><h2>What is due</h2><span class="pill">${open.length} open · ${done.length} done</span></div><div class="grid g2">${pieHtml([...new Set(open.map((t) => t.type))].map((k) => ({ label: k, value: open.filter((t) => t.type === k).length })), { center: String(open.length), sub: "open", aria: "Open deadlines by type" })}${barsHtml(groups.map(([t, , items]) => ({ label: t, value: items.length })), { aria: "Open deadlines today, this week and later" })}</div></section>` : ""}
      ${!St.settings.notify ? `<div class="alert purple mt"><span class="a-ic">${icon("bell")}</span><div class="grow"><b>Never miss one</b><p>Get a reminder 1 day and 1 hour before each deadline.</p></div><button class="btn primary sm" id="notif-btn">Turn on</button></div>` : ""}
      ${open.length ? groups.filter((g) => g[2].length).map(([t, sub, items]) => `<div class="section-h"><h2>${t} <span class="small muted" style="font-weight:500;margin-left:6px">${sub}</span></h2><span class="small muted">${items.length} item${items.length > 1 ? "s" : ""}</span></div><div>${items.map((x) => ctx.taskLine(x)).join("")}</div>`).join("")
        : `<div class="card mt">${ctx.empty("mascot-reading", "Nothing due", "You're all caught up. Add assignments, quizzes and exams to get reminders.", `<button class="btn primary" id="t-add2">${icon("plus")} Add Deadline</button>`)}</div>`}
      <div class="row mt-l"><a class="btn outline" href="#/exams">${icon("exam")} Exam revision planner</a></div>
      ${done.length ? `<details class="card mt"><summary><b>Completed (${done.length})</b></summary>${done.map((t) => `<div class="lrow"><input type="checkbox" class="check" checked data-undone="${t.id}" aria-label="Mark ${esc(t.title)} not done"><div class="body"><b style="text-decoration:line-through;color:var(--text-3)">${esc(t.title)}</b><span>${esc(t.course || "")} · ${esc(t.type)}</span></div><button class="btn sm icon-only ghost" data-tdel="${t.id}" aria-label="Delete">${icon("trash")}</button></div>`).join("")}</details>` : ""}`;
  };
  function taskForm(t) {
    const courses = [...new Set(S().routine.map((r) => r.code))];
    const d = t ? new Date(t.due) : new Date(Date.now() + 864e5); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    openModal(modalHead(t ? "Edit deadline" : "Add deadline") + `<form id="t-form" class="grid g2">
      <label class="field full-row">Title<input class="input" name="title" required placeholder="e.g. Assignment 2" value="${esc(t?.title || "")}"></label>
      <label class="field">Course<input class="input" name="course" list="course-list" value="${esc(t?.course || "")}" placeholder="CSE211"><datalist id="course-list">${courses.map((c) => `<option value="${esc(c)}">`).join("")}</datalist></label>
      <label class="field">Type<select class="select" name="type">${TYPES.map((x) => `<option ${t?.type === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <label class="field full-row">Due<input class="input" type="datetime-local" name="due" required value="${d.toISOString().slice(0, 16)}"></label>
      <label class="field full-row">Where (optional)<input class="input" name="where" placeholder="Room, Google Classroom…" value="${esc(t?.where || "")}"></label>
      <div class="row full-row"><button type="button" class="btn neutral grow" data-close>Cancel</button><button class="btn primary grow">${t ? "Save" : "Add"}</button></div></form>`, (m) => {
      $("#t-form", m).addEventListener("submit", (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const v = { ...f, course: f.course.toUpperCase().replace(/\s/g, ""), due: new Date(f.due).toISOString() };
        if (t) Object.assign(t, v); else S().tasks.push({ id: uid(), ...v, done: false });
        ctx.save(); closeModal(); ctx.rerender(); toast(t ? "Deadline updated" : "Deadline added", "success", v.title);
      });
    });
  }
  pages.tasks.mount = (el) => {
    const on = (s, fn) => $$(s, el).forEach((b) => b.addEventListener("click", fn));
    on("[data-tt]", (e) => { tTab = e.currentTarget.dataset.tt; ctx.rerender(); });
    on("#t-add, #t-add2", () => taskForm(null));
    on("#notif-btn", async () => { await ctx.enableNotifications(); ctx.rerender(); });
    on("[data-tmenu]", (e) => {
      const t = S().tasks.find((x) => x.id === e.currentTarget.dataset.tmenu);
      openModal(modalHead(t.title) + `<div class="stack" style="gap:0">
        <button class="lrow" id="tm-done"><span class="itile green">${icon("check")}</span><span class="body"><b>Mark as done</b><span>+15 XP</span></span></button>
        <button class="lrow" id="tm-edit"><span class="itile purple">${icon("edit")}</span><span class="body"><b>Edit</b><span>Change title, type or due date</span></span></button>
        ${t.course ? `<a class="lrow" href="#/course?c=${encodeURIComponent(t.course)}" data-close><span class="itile blue">${icon("book")}</span><span class="body"><b>Open ${esc(t.course)}</b><span>Course hub</span></span></a>` : ""}
        <button class="lrow" id="tm-del"><span class="itile red">${icon("trash")}</span><span class="body"><b style="color:var(--error-t)">Delete</b><span>Remove this deadline</span></span></button></div>`, (m) => {
        $("#tm-done", m).addEventListener("click", () => { t.done = true; if (!t.xp) { t.xp = 1; ctx.study.award(15, "deadline done"); } ctx.save(); closeModal(); ctx.rerender(); });
        $("#tm-edit", m).addEventListener("click", () => { closeModal(); taskForm(t); });
        $("#tm-del", m).addEventListener("click", () => { S().tasks = S().tasks.filter((x) => x !== t); ctx.save(); closeModal(); ctx.rerender(); toast("Deadline deleted", "info", t.title); });
      });
    });
    on("[data-undone]", (e) => { S().tasks.find((x) => x.id === e.currentTarget.dataset.undone).done = false; ctx.save(); ctx.rerender(); });
    on("[data-tdel]", (e) => { S().tasks = S().tasks.filter((x) => x.id !== e.currentTarget.dataset.tdel); ctx.save(); ctx.rerender(); });
    if (ctx.qparam("add")) { history.replaceState(null, "", "#/tasks"); setTimeout(() => taskForm(null)); }
  };

  /* ═════════════ FEES ═════════════ */
  const feeRows = () => { const f = S().payments.fees || {}; return [["tuition", "Tuition Fee"], ["lab", "Laboratory Fee"], ["activity", "Student Activity Fee"], ["library", "Library Fee"]].filter(([k]) => f[k]).map(([k, l]) => [l, f[k]]); };
  /* My Accounts Ledger (portal): billed, paid and waived per semester as paired bars, and what's still due. */
  function ledgerCard() {
    const L = S().ledger; if (!L?.semesters?.length) return "";
    const items = L.semesters.slice(-6), w = innerWidth < 600 ? 380 : 640, H = 190, Lp = 8, R = 8, T = 16, B = 28, max = Math.max(1, ...items.flatMap((x) => [x.billed, x.paid + x.waiver]));
    const gw = (w - Lp - R) / items.length, bw = Math.min(26, gw * 0.3), h = (v) => ((H - T - B) * v) / max, k = (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));
    const bar = (cx, v, cls) => `<path class="bar ${cls}" d="M${cx - bw / 2},${H - B} v${-Math.max(0, h(v) - 3)} q0,-3 3,-3 h${bw - 6} q3,0 3,3 v${Math.max(0, h(v) - 3)} z"/>`;
    return `<section class="card mt"><div class="card-h"><h2><span class="itile sm blue">${icon("receipt")}</span> Accounts ledger</h2><span class="xs">From the portal · ${ctx.fmtDate(L.at || new Date())}</span></div>
      <div class="led-stats">${[["Billed", L.billed, ""], ["Paid", L.paid, "ok"], ["Waivers & scholarships", L.waiver, "mut"], [L.currentDue !== null && L.currentDue !== undefined ? "Current due (portal)" : "Still due", L.due, L.due > 0 ? "bad" : "ok"]].map(([l, v, c]) => `<div class="${c}"><span>${l}</span><b class="num">${ctx.fmtMoney(v)}</b></div>`).join("")}</div>
      ${L.balance !== null && L.balance !== undefined || L.firstInstallment ? `<p class="small mt-s">${L.balance !== null && L.balance !== undefined ? `Closing balance on the portal: <b class="num">${ctx.fmtMoney(L.balance)}</b>` : ""}${L.firstInstallment ? `${L.balance !== null && L.balance !== undefined ? " · " : ""}First installment by <b>${esc(ctx.fmtDate(L.firstInstallment))}</b>` : ""}</p>` : ""}
      ${L.entries?.length ? `<details class="led-tx mt-s"><summary>${icon("receipt", "sm")} ${L.entries.length} transactions</summary><div class="mt-s">${L.entries.slice(0, 30).map((e) => `<div class="lrow"><span class="itile sm ${e.credit ? "green" : "orange"}">${icon(e.credit ? "check" : "receipt", "sm")}</span><div class="body"><b>${esc(e.type || e.note || (e.credit ? "Payment" : "Charge"))}</b><span>${esc([e.date && ctx.fmtDate(e.date), e.sem.replace("-", " "), e.type && e.note].filter(Boolean).join(" · "))}</span></div><b class="num ${e.credit ? "ok" : ""}">${e.credit ? `−${ctx.fmtMoney(e.credit)}` : ctx.fmtMoney(e.debit)}</b></div>`).join("")}</div></details>` : ""}
      <div class="viz mt" data-viz="bars"><svg viewBox="0 0 ${w} ${H}" role="img" aria-label="Billed and paid per semester"><line class="base" x1="${Lp}" x2="${w - R}" y1="${H - B}" y2="${H - B}"/>
        ${items.map((x, i) => {
      const cx = Lp + gw * (i + 0.5); return `${bar(cx - bw / 2 - 1, x.billed, "")}${bar(cx + bw / 2 + 1, x.paid + x.waiver, "s2")}<text class="ax" x="${cx}" y="${H - 9}" text-anchor="middle">${esc(x.sem.replace(/^(\w{2})\w*-(\d{2})(\d{2})$/, "$1 $3"))}</text>
          <rect class="hit" x="${cx - gw / 2}" y="0" width="${gw}" height="${H}" data-x="${cx}" data-tip="${esc(`${x.sem}: billed ${ctx.fmtMoney(x.billed)}, paid ${ctx.fmtMoney(x.paid)}${x.waiver ? `, waived ${ctx.fmtMoney(x.waiver)}` : ""}`)}"/><text class="dl" x="${cx - bw / 2 - 1}" y="${H - B - h(x.billed) - 5}" text-anchor="middle" style="font-size:11px">${k(x.billed)}</text>`;
    }).join("")}
      </svg><div class="tip" hidden></div></div><div class="legend"><span><i class="sw s1"></i>Billed</span><span><i class="sw s2"></i>Paid + waivers</span></div></section>`;
  }
  pages.fees = () => {
    const St = S(), P = St.payments || { schedule: [] }, sched = (P.schedule || []).slice().sort((a, b) => a.due.localeCompare(b.due));
    if (!sched.length && St.ledger?.semesters?.length) return `${ctx.head("My Fees", "Your payments and dues, from the portal.")}${ledgerCard()}<p class="xs mt">No installment dates in this sync. Sign in to the portal from Sync to read Installment Payment.</p>`;
    if (!sched.length) return `${ctx.head("My Fees", "Track your installments, payments and important dates.")}<div class="card">${ctx.empty("icon:wallet", "No payment info yet", "Sync your <b>Advising / Deposit Slip</b> (My Class Schedule → Print Slip) to see your fees, deadlines and late-fee steps.", `<a class="btn primary" href="#/sync">${icon("sync")} Sync Advising Slip</a>`)}</div>`;
    // Installments (portal) are several regular deadlines; an advising slip has one plus late-fee steps.
    const insts = sched.filter((p) => !p.late), regular = insts.length > 1 ? { amount: insts.reduce((a, p) => a + p.amount, 0), due: insts[insts.length - 1].due } : insts[0] || sched[0];
    const paid = insts.length > 1 ? insts.filter((p) => p.paid || St.paid[p.due]).reduce((a, p) => a + p.amount, 0) : St.paid[regular.due] || regular.paid ? regular.amount : 0;
    const next = ctx.nextPayment();
    return `${ctx.demoBanner()}${ctx.head("My Fees", "Track your installments, payments and important dates.", `<span class="pill" style="padding:8px 12px">${esc(P.semester || St.routineSem || "")}</span>`)}
      <div class="grid g2"><div class="fee-hero" data-tilt><span class="small" style="opacity:.92">Total Payable This Semester</span><div class="amt num">${ctx.fmtMoney(regular.amount)}</div><a class="btn glass sm" href="#/fee">View Details ${icon("arrow")}</a></div>
        <div class="g3m">${[["receipt", "green", ctx.fmtMoney(paid), "Paid"], ["wallet", "purple", ctx.fmtMoney(regular.amount - paid), "Remaining"], ["calendar", "blue", sched.length, "Deadlines"]].map(([ic, tone, v, l]) => `<div class="card tight row nowrap" style="flex-direction:column;align-items:flex-start;gap:8px"><span class="itile sm ${tone}">${icon(ic)}</span><b class="num">${v}</b><span class="xs">${l}</span></div>`).join("")}</div></div>
      ${next && ctx.daysUntil(next.due) <= 7 ? `<a class="alert red mt" href="#/fee"><span class="a-ic">${icon("alertc")}</span><div class="grow"><b>Due in ${ctx.daysUntil(next.due)} day${ctx.daysUntil(next.due) === 1 ? "" : "s"}</b><p>Pay ${ctx.fmtMoney(next.amount)} before ${ctx.fmtDate(next.due)}${next.late ? "" : " to avoid late fees"}.</p></div>${icon("chevR")}</a>` : ""}
      <section class="card mt"><div class="card-h"><h2>Paid so far</h2><span class="pill">${Math.round((100 * paid) / Math.max(1, regular.amount))}%</span></div>${pieHtml([{ label: "Paid", value: paid, color: "#16a34a" }, { label: "Remaining", value: Math.max(0, regular.amount - paid), color: "#e5e7eb" }], { center: ctx.fmtMoney(paid), sub: "paid", fmt: ctx.fmtMoney, aria: "Paid versus remaining this semester" })}${insts.length > 1 ? barsHtml(insts.map((p) => ({ label: ctx.fmtDate(p.due).split(" ").slice(0, 2).join(" "), value: p.amount, color: p.paid || St.paid[p.due] ? "#16a34a" : undefined, title: `${p.label || "Installment"}: ${ctx.fmtMoney(p.amount)}` })), { aria: "Amount per installment", fmt: ctx.fmtMoney }) : ""}</section>
      <div class="section-h"><h2>Payment Deadlines</h2><button class="btn sm outline" id="f-hist">${icon("receipt")} Payment History</button></div>
      ${sched.map((p, i) => {
      const d = ctx.daysUntil(p.due), isPaid = !!St.paid[p.due] || !!p.paid, cur = next && next.due === p.due; return `<div class="inst ${cur ? "due" : ""}"><span class="n ${isPaid ? "ok" : ""}">${isPaid ? icon("check", "sm") : i + 1}</span>
        <div class="min0"><div class="row" style="gap:8px"><b>${esc(p.label || (p.late ? `With late fee ${i}` : "Regular deadline"))}</b>${isPaid ? '<span class="pill green">Paid</span>' : d < 0 ? '<span class="pill">Passed</span>' : cur ? `<span class="pill red">Due in ${d} day${d === 1 ? "" : "s"}</span>` : ""}</div><span class="xs">Amount</span><div><b class="num">${ctx.fmtMoney(p.amount)}</b>${i ? ` <span class="xs">(+${ctx.fmtMoney(p.amount - sched[0].amount)} late fee)</span>` : ""}</div></div>
        <div style="text-align:right"><span class="xs">Due Date</span><div class="small"><b>${ctx.fmtDate(p.due)}</b></div>${!p.late ? `<button class="btn sm ${isPaid ? "neutral" : "primary"} mt-s" data-paid="${p.due}">${isPaid ? "Mark unpaid" : `${icon("check")} Mark as paid`}</button>` : ""}</div></div>`;
    }).join("")}
      ${feeRows().length ? `<section class="card mt"><h2 style="margin-bottom:6px">Fee Breakdown</h2>${feeRows().map(([l, v]) => `<div class="lrow" style="min-height:44px"><span class="itile sm purple">${icon("receipt")}</span><span class="body"><b style="font-weight:500">${l}</b></span><b class="num">${ctx.fmtMoney(v)}</b></div>`).join("")}</section>` : ""}
      ${!St.settings.notify ? `<div class="alert purple mt"><span class="a-ic">${icon("bell")}</span><div class="grow"><b>Get payment reminders</b><p>3 days and 1 day before the regular deadline.</p></div><button class="btn primary sm" id="fee-notif">Remind me</button></div>` : ""}
      ${ledgerCard()}
      <p class="xs mt">Amounts come from your advising slip. Pay through the official channels printed on your slip (banks or mobile banking) and always confirm on the official portal.</p>`;
  };
  pages.fees.mount = (el) => {
    $$("[data-paid]", el).forEach((b) => b.addEventListener("click", () => { const k = b.dataset.paid; if (S().paid[k]) delete S().paid[k]; else { S().paid[k] = new Date().toISOString(); ctx.logEvent("System", "wallet", "green", "Payment marked as paid", `${ctx.fmtMoney((S().payments.schedule.find((p) => p.due === k) || {}).amount)} for ${S().payments.semester || ""}.`, "#/fees"); } ctx.save(); ctx.rerender(); }));
    const n = $("#fee-notif", el); n && n.addEventListener("click", async () => { await ctx.enableNotifications(); ctx.rerender(); });
    ctx.charts?.bindTips(el);
    $("#f-hist", el)?.addEventListener("click", () => {
      const P = S().paid; const rows = (S().payments.schedule || []).filter((p) => P[p.due]);
      openModal(modalHead("Payment History") + (rows.length ? rows.map((p) => `<div class="lrow"><span class="itile green">${icon("check")}</span><div class="body"><b>${ctx.fmtMoney(p.amount)}</b><span>Marked paid ${ctx.fmtDate(P[p.due])}</span></div><span class="xs">Due ${ctx.fmtDate(p.due)}</span></div>`).join("") : ctx.empty("icon:receipt", "No payments marked yet", "After you pay, tap Mark as paid to stop the reminders.")));
    });
  };
  pages.fee = () => {
    const St = S(), sched = (St.payments.schedule || []).slice().sort((a, b) => a.due.localeCompare(b.due));
    if (!sched.length) return `${ctx.subHead("Payment Details", "", "#/fees")}<div class="card">${ctx.empty("icon:wallet", "No payment info", "Sync your advising slip first.", `<a class="btn primary" href="#/sync">Sync</a>`)}</div>`;
    const next = ctx.nextPayment(), cur = next ? sched.indexOf(next) : sched.length, d = next ? ctx.daysUntil(next.due) : 0;
    const total = feeRows().reduce((a, [, v]) => a + v, 0) || sched[0].amount;
    return `${ctx.subHead("Payment Details", esc(St.payments.semester || ""), "#/fees", `<a class="btn sm outline" href="#/help">${icon("help")} Help</a>`)}<div style="max-width:720px;margin:0 auto">
      ${next ? `<div class="alert red"><span class="a-ic">${icon("alertc")}</span><div><b>Due in ${d} day${d === 1 ? "" : "s"}</b><p>Pay before ${ctx.fmtDate(next.due)}${next.late ? "" : " to avoid late fees"}.</p></div></div>` : `<div class="alert green"><span class="a-ic">${icon("check")}</span><div><b>${St.paid[sched[0].due] ? "Paid" : "All deadlines passed"}</b><p>Check the portal ledger for your balance.</p></div></div>`}
      <div class="card mt"><div class="stepper" style="--n:${sched.length}">${sched.map((p, i) => `<div class="st ${St.paid[p.due] || i < cur ? "done" : i === cur ? "cur" : ""}"><span class="dotc">${St.paid[p.due] || i < cur ? icon("check", "sm") : i + 1}</span><b>${p.late ? `Late fee ${i}` : "Regular"}</b><span class="xs">${St.paid[p.due] ? "Paid" : i === cur ? "Due" : i < cur ? "Passed" : "If unpaid"}</span><span class="xs">${ctx.fmtDate(p.due)}</span></div>`).join("")}</div></div>
      <section class="card mt"><h2 style="margin-bottom:6px">Amount Details</h2>${feeRows().map(([l, v]) => `<div class="row between" style="padding:8px 0"><span class="muted">${l}</span><span class="num">${ctx.fmtMoney(v)}</span></div>`).join("")}
        <hr class="divider"><div class="row between"><b>Total Amount</b><b class="num" style="font-size:22px;color:var(--primary)">${ctx.fmtMoney(total)}</b></div>
        ${sched.slice(1).map((p) => `<div class="row between small" style="padding-top:6px"><span class="muted">After ${ctx.fmtDate(sched[sched.indexOf(p) - 1].due)} (late)</span><span class="num">${ctx.fmtMoney(p.amount)}</span></div>`).join("")}</section>
      ${sched[0] && !sched[0].late ? `<button class="btn ${St.paid[sched[0].due] ? "neutral" : "primary"} lg block mt" id="fd-paid">${St.paid[sched[0].due] ? "Mark as unpaid" : `${icon("check")} I've paid — Mark as paid`}</button>` : ""}
      <p class="xs mt">EWUdiots doesn't take payments. Pay through the banks or mobile-banking biller listed on your official advising slip.</p></div>`;
  };
  pages.fee.mount = (el) => { const b = $("#fd-paid", el); b && b.addEventListener("click", () => { const k = (S().payments.schedule || []).slice().sort((a, c) => a.due.localeCompare(c.due))[0].due; if (S().paid[k]) delete S().paid[k]; else S().paid[k] = new Date().toISOString(); ctx.save(); ctx.rerender(); toast(S().paid[k] ? "Marked as paid" : "Marked as unpaid", "success"); }); };

  /* ═════════════ LIVE SEAT VACANCY RADAR ═════════════ */
  pages.seatradar = () => {
    ctx.plannerSem().then((sem) => ctx.loadOffered(sem));
    const St = S(), radar = (St.seatRadar = St.seatRadar || []);
    const O = ctx.offered();
    const offeredCodes = Object.keys(O).sort();

    return `${ctx.subHead("Live Seat Radar", "Instant alerts when seats open up", "#/more")}
      <div style="max-width:860px;margin:0 auto">
        <section class="card" style="border-left:4px solid var(--accent);background:linear-gradient(135deg, var(--card), var(--card-subtle))">
          <div class="row between nowrap" style="gap:14px">
            <div class="row nowrap" style="gap:12px;align-items:center">
              <span class="itile teal pulse" style="width:44px;height:44px">${icon("radar")}</span>
              <div>
                <b style="font-size:17px">24/7 Seat Vacancy Radar</b>
                <p class="small muted" style="margin:2px 0 0">Monitors full and high-demand sections continuously. Get an instant sound &amp; push notification the second a student drops.</p>
              </div>
            </div>
            <span class="pill green" style="align-self:flex-start;white-space:nowrap"><span class="pulse-dot"></span> Active</span>
          </div>
          <div class="row mt-s" style="gap:8px">
            <button class="btn sm ghost" id="radar-check-now">${icon("sync", "sm")} Refresh Seat Counts</button>
            <button class="btn sm ghost" id="radar-test-alert">${icon("bell", "sm")} Test Notification</button>
            <a class="btn sm outline" href="https://portal.ewubd.edu" target="_blank" rel="noopener">${icon("external", "sm")} Open Portal</a>
          </div>
        </section>

        <section class="card mt">
          <div class="card-h">
            <h2>Add Course to Watchlist</h2>
          </div>
          <form id="radar-add-form" class="stack">
            <div class="grid g2" style="gap:10px">
              <label class="field">
                <span class="xs bold">Course</span>
                <select class="select sm block" id="radar-course" required>
                  <option value="">${offeredCodes.length ? "Select course…" : "Loading courses from portal…"}</option>
                  ${offeredCodes.map((c) => `<option value="${esc(c)}">${esc(c)} - ${esc(O[c]?.title || "")}</option>`).join("")}
                </select>
              </label>
              <label class="field">
                <span class="xs bold">Section</span>
                <select class="select sm block" id="radar-sec" required disabled>
                  <option value="">Select a course first</option>
                </select>
              </label>
            </div>
            <button class="btn primary mt-xs" type="submit" id="radar-submit-btn" disabled>${icon("plus")} Start Watching Section</button>
          </form>
        </section>

        <div class="section-h mt-l">
          <h2>Watched Sections (${radar.length})</h2>
          ${radar.length ? `<button class="btn sm ghost danger-soft" id="radar-clear-all">${icon("trash", "sm")} Clear Watchlist</button>` : ""}
        </div>

        ${radar.length ? `
          <div class="stack" style="gap:10px" id="radar-list">
            ${radar.map((item) => {
      const course = O[item.code];
      const sec = course?.sections?.find((s) => String(s.sec) === String(item.sec));
      const currentSeats = sec ? Math.max(0, (sec.capacity || 0) - (sec.consumed || sec.enrolled || 0)) : (item.lastSeats || 0);
      const capacity = sec?.capacity || item.capacity || 35;
      const hasSeats = currentSeats > 0;
      const fac = sec?.faculty || item.faculty || "TBA";
      const timeStr = sec ? `${ctx.dayIdx(sec.days).map((d) => DS[d]).join(", ")} ${ctx.fmt12(sec.start)} – ${ctx.fmt12(sec.end)}` : "";

      return `<article class="card row nowrap between" style="gap:14px;border-left:4px solid ${hasSeats ? "var(--green)" : "var(--red)"};align-items:center">
                <div class="min0 grow">
                  <div class="row nowrap" style="gap:8px;align-items:center;margin-bottom:4px">
                    <b style="font-size:17px">${esc(item.code)}</b>
                    <span class="pill purple">Sec ${esc(item.sec)}</span>
                    <span class="pill ${hasSeats ? "green pulse" : "red"}">${hasSeats ? `${currentSeats} Seat${currentSeats > 1 ? "s" : ""} OPEN!` : `FULL (0/${capacity})`}</span>
                  </div>
                  <div class="small ellipsis" style="color:var(--text)">${esc(item.title || course?.title || "")}</div>
                  <div class="xs muted mt-xs">${icon("user", "sm")} ${esc(ctx.facName(fac))} ${timeStr ? `· ${icon("calendar", "sm")} ${esc(timeStr)}` : ""} ${sec?.room ? `· ${icon("room", "sm")} ${esc(sec.room)}` : ""}</div>
                  ${hasSeats ? `<div class="mt-s"><a class="btn sm primary" href="https://portal.ewubd.edu" target="_blank" rel="noopener">${icon("external", "sm")} Register on Portal Now</a></div>` : `<p class="xxs muted mt-xs" style="margin:4px 0 0">Radar pinging EWU servers. You will be alerted instantly when seats drop.</p>`}
                </div>
                <div class="row nowrap" style="gap:6px">
                  <button class="btn sm icon-only ghost" data-radar-rm="${esc(item.code)}|${esc(item.sec)}" aria-label="Remove ${esc(item.code)} Sec ${esc(item.sec)} from radar">${icon("trash")}</button>
                </div>
              </article>`;
    }).join("")}
          </div>`
        : `<div class="card">${ctx.empty("icon:radar", "No sections being watched", "Add sections of courses you want to register for, or tap the radar icon next to any section in the Advising Planner.", `<a class="btn primary" href="#/planner">${icon("calcheck")} Open Advising Planner</a>`)}</div>`
      }
      </div>`;
  };

  pages.seatradar.mount = (el) => {
    const St = S();
    const cSelect = $("#radar-course", el);
    const sSelect = $("#radar-sec", el);
    const submitBtn = $("#radar-submit-btn", el);

    const populateCourses = () => {
      if (!cSelect) return false;
      const curO = ctx.offered();
      const codes = Object.keys(curO).sort();
      if (!codes.length) return false;
      const curVal = cSelect.value;
      cSelect.innerHTML = `<option value="">Select course…</option>` +
        codes.map((c) => `<option value="${esc(c)}">${esc(c)} - ${esc(curO[c]?.title || "")}</option>`).join("");
      if (curVal && curO[curVal]) {
        cSelect.value = curVal;
      }
      return true;
    };

    if (!Object.keys(ctx.offered()).length) {
      ctx.plannerSem().then((sem) => ctx.loadOffered(sem)).then(() => {
        populateCourses();
      }).catch(() => { });
    }

    cSelect?.addEventListener("change", () => {
        const c = (cSelect.value || "").trim().toUpperCase();
        const curO = ctx.offered();
        if (!c) {
          sSelect.innerHTML = `<option value="">Select a course first</option>`;
          sSelect.disabled = true;
          submitBtn.disabled = true;
          return;
        }
        const sections = curO[c]?.sections || [];
        if (sections.length) {
          sSelect.innerHTML = sections.map((s) => {
            const seatsLeft = Math.max(0, (s.capacity || 0) - (s.consumed || s.enrolled || 0));
            return `<option value="${esc(s.sec)}">Sec ${esc(s.sec)} · ${esc(ctx.facName(s.faculty))} (${seatsLeft} / ${s.capacity || 35} seats)</option>`;
          }).join("");
        } else {
          sSelect.innerHTML = Array.from({ length: 15 }, (_, i) => `<option value="${i + 1}">Section ${i + 1}</option>`).join("");
        }
        sSelect.disabled = false;
        submitBtn.disabled = false;
      });

    $("#radar-add-form", el)?.addEventListener("submit", (e) => {
      e.preventDefault();
      const code = (cSelect.value || "").trim().toUpperCase();
      const sec = (sSelect.value || "").trim();
      if (!code || !sec) return;
      St.seatRadar = St.seatRadar || [];
      if (St.seatRadar.some((x) => x.code === code && String(x.sec) === String(sec))) {
        toast("Already watching", "info", `${code} Section ${sec} is already in your radar watchlist.`);
        return;
      }
      const curO = ctx.offered();
      const course = curO[code];
      const secObj = course?.sections?.find((s) => String(s.sec) === String(sec));
      const seatsLeft = secObj ? Math.max(0, (secObj.capacity || 0) - (secObj.consumed || secObj.enrolled || 0)) : 0;
      St.seatRadar.push({
        code,
        sec,
        title: course?.title || code,
        faculty: secObj?.faculty || "",
        capacity: secObj?.capacity || 35,
        lastSeats: seatsLeft,
        targetSeats: 1,
        notify: true,
        addedAt: Date.now()
      });
      ctx.save();
      toast("Added to Seat Radar!", "success", `Now actively watching ${code} Sec ${sec}.`);
      ctx.rerender();
    });

    $$("[data-radar-rm]", el).forEach((b) => b.addEventListener("click", () => {
      const [c, s] = b.dataset.radarRm.split("|");
      St.seatRadar = (St.seatRadar || []).filter((x) => !(x.code === c && String(x.sec) === String(s)));
      ctx.save();
      toast("Removed from Radar", "info", `Stopped watching ${c} Sec ${s}.`);
      ctx.rerender();
    }));

    $("#radar-clear-all", el)?.addEventListener("click", () => {
      ctx.confirmModal("Clear Watchlist?", "Remove all watched course sections from the Seat Radar?", "Clear All", () => {
        St.seatRadar = [];
        ctx.save();
        ctx.rerender();
        toast("Watchlist cleared", "info");
      });
    });

    $("#radar-check-now", el)?.addEventListener("click", async () => {
      const btn = $("#radar-check-now", el);
      ctx.busy(btn, true, "Checking…");
      const sem = St.planner?.sem || St.planner?.offeredSem || (await ctx.plannerSem().catch(() => ""));
      if (sem) await ctx.loadOffered(sem).catch(() => { });
      if (ctx.checkSeatRadar) await ctx.checkSeatRadar().catch(() => { });
      ctx.busy(btn, false);
      toast("Radar Synced", "success", "Updated live seat numbers from the portal.");
      ctx.rerender();
    });

    $("#radar-test-alert", el)?.addEventListener("click", () => {
      const title = "Seat alert: CSE103 Sec 01!";
      const body = "1 seat just opened up (1/35)! Tap to register before it fills.";
      toast(title, "success", body);
      if ("Notification" in window) {
        if (Notification.permission === "granted") {
          try { new Notification(title, { body, icon: "/icons/icon-192.png" }); } catch { /* ignore */ }
        } else {
          ctx.enableNotifications().then(() => {
            try { new Notification(title, { body, icon: "/icons/icon-192.png" }); } catch { /* ignore */ }
          });
        }
      }
    });
  };

  /* ═════════════ REVERSE CGPA & WAIVER TARGETER ═════════════ */
  pages.targeter = () => {
    const St = S();
    const cg = ctx.cgpaOf(St.grades || []);
    const curCgpa = cg.cgpa || 0;
    const curEarned = cg.earned || 0;
    const curPoints = cg.points || 0;

    const target = St.targeterTarget || (curCgpa >= 3.75 ? 3.90 : curCgpa >= 3.40 ? 3.75 : 3.50);
    const upcomingCredits = St.targeterCredits || 12;

    const retakeCandidates = (St.grades || []).filter((g) => g.g && ["C", "C-", "D+", "D", "F"].includes(g.g));
    const selectedRetakes = St.targeterRetakes || [];

    const retakeCredits = retakeCandidates.filter((r) => selectedRetakes.includes(r.code)).reduce((a, r) => a + (r.cr || 3), 0);
    const oldRetakePoints = retakeCandidates.filter((r) => selectedRetakes.includes(r.code)).reduce((a, r) => a + ((r.cr || 3) * (ctx.gradePoint(r.g) || 0)), 0);

    const freshNewCredits = Math.max(0, upcomingCredits - retakeCredits);
    const newTotalCredits = curEarned + freshNewCredits;
    const targetTotalPoints = target * newTotalCredits;
    const pointsNeeded = targetTotalPoints - (curPoints - oldRetakePoints);
    const reqGpa = upcomingCredits > 0 ? (pointsNeeded / upcomingCredits) : 0;

    let statusTone = "green", statusLabel = "Highly Achievable", statusDesc = "Your target is comfortably within reach with consistent coursework.";
    if (reqGpa > 4.00) {
      statusTone = "red";
      statusLabel = "Mathematically Impossible in 1 Semester";
      const semsNeeded = Math.ceil(pointsNeeded / (upcomingCredits * 3.9));
      statusDesc = `Even a perfect 4.00 semester gives ${((curPoints - oldRetakePoints + upcomingCredits * 4.0) / newTotalCredits).toFixed(2)} CGPA. You will need approximately ${semsNeeded} semesters or retaking low grades to hit ${target.toFixed(2)}.`;
    } else if (reqGpa > 3.85) {
      statusTone = "amber";
      statusLabel = "Requires Near-Perfect Grades (Mostly A)";
      statusDesc = "You need top tier performance (A / A-) across all courses next semester.";
    } else if (reqGpa > 3.50) {
      statusTone = "purple";
      statusLabel = "Challenging but Realistic";
      statusDesc = "Aim for a mix of A and A- grades with active study habits.";
    }

    const nCourses = Math.round(upcomingCredits / 3) || 4;
    const combinations = [];
    if (reqGpa <= 4.00 && reqGpa > 0) {
      if (nCourses === 4) {
        for (let a = 0; a <= 4; a++) {
          for (let am = 0; am <= 4 - a; am++) {
            for (let bp = 0; bp <= 4 - a - am; bp++) {
              const b = 4 - a - am - bp;
              const pts = a * 4.0 + am * 3.7 + bp * 3.3 + b * 3.0;
              const gpa = pts / 4;
              if (gpa >= reqGpa && gpa - reqGpa <= 0.25) {
                combinations.push({
                  label: `${a ? `${a}×A ` : ""}${am ? `${am}×A- ` : ""}${bp ? `${bp}×B+ ` : ""}${b ? `${b}×B` : ""}`.trim(),
                  gpa: gpa.toFixed(2),
                  pts
                });
              }
            }
          }
        }
      } else {
        combinations.push({
          label: reqGpa >= 3.8 ? "All A's (4.00)" : reqGpa >= 3.5 ? "Mostly A & A- grades" : "Mix of A, A- and B+ grades",
          gpa: Math.max(reqGpa, 3.5).toFixed(2)
        });
      }
    }

    return `${ctx.subHead("Reverse CGPA & Waiver Targeter", "Find what grades you need for scholarships", "#/more")}
      <div style="max-width:860px;margin:0 auto">
        <section class="card" style="background:linear-gradient(135deg, var(--card), var(--card-subtle))">
          <div class="row between wrap" style="gap:10px;align-items:center">
            <div>
              <span class="xs muted" style="text-transform:uppercase;letter-spacing:.05em">Current Academic Standing</span>
              <div class="row wrap" style="gap:12px;margin-top:6px;align-items:baseline">
                <b class="num" style="font-size:32px;color:var(--primary)">${curCgpa ? curCgpa.toFixed(2) : "0.00"}</b>
                <span class="small muted">${curEarned} credits completed</span>
              </div>
            </div>
            <a class="btn sm outline" href="#/grades">${icon("book", "sm")} View Grades</a>
          </div>
        </section>

        <section class="card mt">
          <div class="card-h">
            <h2>Select Goal CGPA</h2>
            <span class="pill purple" id="tg-target-pill">Target: ${target.toFixed(2)}</span>
          </div>
          <div class="row wrap mt-s" style="gap:6px">
            <button class="chip ${target === 3.90 ? "primary" : ""}" data-set-target="3.90">${icon("trophy", "sm")} 100% waiver (3.90)</button>
            <button class="chip ${target === 3.75 ? "primary" : ""}" data-set-target="3.75">${icon("award", "sm")} 50% waiver (3.75)</button>
            <button class="chip ${target === 3.50 ? "primary" : ""}" data-set-target="3.50">${icon("award", "sm")} 20% waiver (3.50)</button>
            <button class="chip ${target === 3.80 ? "primary" : ""}" data-set-target="3.80">${icon("target", "sm")} 3.80</button>
            <button class="chip ${target === 3.65 ? "primary" : ""}" data-set-target="3.65">${icon("target", "sm")} 3.65</button>
          </div>
          <div class="row nowrap mt" style="gap:8px;align-items:center">
            <button class="btn sm icon-only ghost" id="tg-step-down" title="Decrease target" aria-label="Decrease target">${icon("minus")}</button>
            <input type="range" class="grow" id="tg-slider" aria-label="Goal CGPA" min="2.50" max="4.00" step="0.05" value="${target}">
            <button class="btn sm icon-only ghost" id="tg-step-up" title="Increase target" aria-label="Increase target">${icon("plus")}</button>
            <b class="num" id="tg-target-val" style="font-size:18px;min-width:44px;text-align:right">${target.toFixed(2)}</b>
          </div>
        </section>

        <section class="card mt">
          <div class="card-h">
            <h2>Upcoming Semester Load</h2>
            <span class="pill">${upcomingCredits} credits (${nCourses} courses)</span>
          </div>
          <div class="row wrap mt-s" style="gap:6px">
            ${[9, 12, 13, 14, 15, 18].map((cr) => `<button class="chip ${upcomingCredits === cr ? "primary" : ""}" data-set-credits="${cr}">${cr} Credits</button>`).join("")}
          </div>

          ${retakeCandidates.length ? `
            <div class="mt-l" style="border-top:1px solid var(--border);padding-top:12px">
              <b class="small" style="display:block;margin-bottom:6px">Simulate Course Retakes (Replaces low grade):</b>
              <div class="stack" style="gap:6px">
                ${retakeCandidates.map((r) => {
      const checked = selectedRetakes.includes(r.code);
      return `<label class="row nowrap small" style="gap:8px;cursor:pointer;padding:6px 8px;border-radius:6px;background:var(--card-subtle)">
                    <input type="checkbox" class="check" data-retake="${esc(r.code)}" ${checked ? "checked" : ""}>
                    <b style="width:72px">${esc(r.code)}</b>
                    <span class="grow">${esc(r.title || "")}</span>
                    <span class="pill red">Current: ${esc(r.g)} (${ctx.gradePoint(r.g)})</span>
                  </label>`;
    }).join("")}
              </div>
            </div>` : ""}
        </section>

        <section class="card mt" id="tg-status-card" style="border-left:4px solid var(--${statusTone});background:linear-gradient(135deg, var(--card), var(--card-subtle))">
          <span class="xs muted" style="text-transform:uppercase;letter-spacing:.05em">Target Requirement</span>
          <div class="row between wrap mt-xs" style="gap:8px;align-items:baseline">
            <h2 style="font-size:clamp(18px, 4.5vw, 24px);margin:0">Required Semester GPA:</h2>
            <b class="num" id="tg-req-gpa" style="font-size:clamp(26px, 6vw, 36px);color:var(--${statusTone})">${reqGpa > 4.00 ? "> 4.00" : reqGpa > 0 ? reqGpa.toFixed(2) : "Achieved!"}</b>
          </div>
          <div class="pill ${statusTone} mt-s" id="tg-status-badge" style="display:inline-flex"><b>${statusLabel}</b></div>
          <p class="small mt-s" id="tg-status-desc" style="margin-bottom:0">${statusDesc}</p>
        </section>

        ${combinations.length ? `
          <div class="section-h mt-l">
            <h2>Feasible Grade Combinations</h2>
          </div>
          <div class="grid g2" style="gap:10px">
            ${combinations.slice(0, 6).map((c, i) => `<div class="card row wrap between" style="padding:12px 14px;align-items:center;gap:8px">
              <div>
                <b>Option ${i + 1}: ${esc(c.label)}</b>
                <p class="xs muted" style="margin:2px 0 0">Yields ${c.gpa} Semester GPA</p>
              </div>
              <span class="pill green">✓ Reaches Goal</span>
            </div>`).join("")}
          </div>` : ""}

        <div class="stack mt-l" style="gap:10px">
          <div class="grid g2" style="gap:10px">
            <a class="btn primary lg" style="text-align:center" href="#/focus">${icon("target")} Start Study Session</a>
            <a class="btn outline lg" style="text-align:center" href="#/scholarship">${icon("trophy")} View Scholarship Rules</a>
          </div>
        </div>
      </div>`;
  };

  pages.targeter.mount = (el) => {
    const St = S();
    const cg = ctx.cgpaOf(St.grades || []);
    const curEarned = cg.earned || 0;
    const curPoints = cg.points || 0;
    const slider = $("#tg-slider", el);

    const calcStatus = (newTarget) => {
      const upcomingCredits = St.targeterCredits || 12;
      const retakeCandidates = (St.grades || []).filter((g) => g.g && ["C", "C-", "D+", "D", "F"].includes(g.g));
      const selectedRetakes = St.targeterRetakes || [];
      const oldRetakePoints = retakeCandidates.filter((r) => selectedRetakes.includes(r.code)).reduce((a, r) => a + ((r.cr || 3) * (ctx.gradePoint(r.g) || 0)), 0);
      const newTotalCredits = curEarned + upcomingCredits;
      const targetTotalPoints = newTotalCredits * newTarget;
      const currentAdjustedPoints = curPoints - oldRetakePoints;
      const pointsNeeded = targetTotalPoints - currentAdjustedPoints;
      const reqGpa = pointsNeeded / upcomingCredits;

      let statusTone = "green", statusLabel = "Highly Achievable", statusDesc = "Your target is comfortably within reach with consistent coursework.";
      if (reqGpa > 4.00) {
        statusTone = "red";
        statusLabel = "Mathematically Impossible in 1 Semester";
        const semsNeeded = Math.ceil(pointsNeeded / (upcomingCredits * 3.9));
        statusDesc = `Even a perfect 4.00 semester gives ${((curPoints - oldRetakePoints + upcomingCredits * 4.0) / newTotalCredits).toFixed(2)} CGPA. You will need approximately ${semsNeeded} semesters or retaking low grades to hit ${newTarget.toFixed(2)}.`;
      } else if (reqGpa > 3.85) {
        statusTone = "amber";
        statusLabel = "Requires Near-Perfect Grades (Mostly A)";
        statusDesc = "You need top tier performance (A / A-) across all courses next semester.";
      } else if (reqGpa > 3.50) {
        statusTone = "purple";
        statusLabel = "Challenging but Realistic";
        statusDesc = "Aim for a mix of A and A- grades with active study habits.";
      }
      return { reqGpa, statusTone, statusLabel, statusDesc };
    };

    const updateTargetUI = (newTarget, persist = false) => {
      newTarget = Math.min(4.00, Math.max(2.50, Math.round(newTarget * 100) / 100));
      St.targeterTarget = newTarget;

      const valEl = $("#tg-target-val", el);
      if (valEl) valEl.textContent = newTarget.toFixed(2);
      const pillEl = $("#tg-target-pill", el);
      if (pillEl) pillEl.textContent = `Target: ${newTarget.toFixed(2)}`;
      if (slider && Math.abs(Number(slider.value) - newTarget) > 0.001) slider.value = String(newTarget);

      $$("[data-set-target]", el).forEach((b) => {
        b.classList.toggle("primary", Math.abs(Number(b.dataset.setTarget) - newTarget) < 0.01);
      });

      const { reqGpa, statusTone, statusLabel, statusDesc } = calcStatus(newTarget);
      const reqGpaEl = $("#tg-req-gpa", el);
      if (reqGpaEl) {
        reqGpaEl.textContent = reqGpa > 4.00 ? "> 4.00" : reqGpa > 0 ? reqGpa.toFixed(2) : "Achieved!";
        reqGpaEl.style.color = `var(--${statusTone})`;
      }
      const badgeEl = $("#tg-status-badge", el);
      if (badgeEl) {
        badgeEl.className = `pill ${statusTone} mt-s`;
        badgeEl.innerHTML = `<b>${statusLabel}</b>`;
      }
      const descEl = $("#tg-status-desc", el);
      if (descEl) descEl.textContent = statusDesc;
      const cardEl = $("#tg-status-card", el);
      if (cardEl) cardEl.style.borderLeft = `4px solid var(--${statusTone})`;

      if (persist) ctx.save();
    };

    $$("[data-set-target]", el).forEach((b) => b.addEventListener("click", () => {
      updateTargetUI(Number(b.dataset.setTarget), true);
    }));

    slider?.addEventListener("input", (e) => {
      updateTargetUI(Number(e.target.value), false);
    });
    slider?.addEventListener("change", () => {
      ctx.save();
    });

    $("#tg-step-down", el)?.addEventListener("click", () => {
      const cur = Number(slider?.value || St.targeterTarget || 3.50);
      updateTargetUI(cur - 0.05, true);
    });

    $("#tg-step-up", el)?.addEventListener("click", () => {
      const cur = Number(slider?.value || St.targeterTarget || 3.50);
      updateTargetUI(cur + 0.05, true);
    });

    $$("[data-set-credits]", el).forEach((b) => b.addEventListener("click", () => {
      St.targeterCredits = Number(b.dataset.setCredits);
      ctx.save();
      ctx.rerender();
    }));

    $$("[data-retake]", el).forEach((cb) => cb.addEventListener("change", () => {
      const code = cb.dataset.retake;
      St.targeterRetakes = St.targeterRetakes || [];
      if (cb.checked) {
        if (!St.targeterRetakes.includes(code)) St.targeterRetakes.push(code);
      } else {
        St.targeterRetakes = St.targeterRetakes.filter((x) => x !== code);
      }
      ctx.save();
      ctx.rerender();
    }));
  };
}
