/* Attendance (#/attendance): the official record from the portal's Attendance History, every course of a semester
   with present / absent / total, how many more classes you can miss (or must attend to get back), and the class-by-
   class list the portal shows behind its eye button. Read on the phone by a portal sync (src/portalsync.js). */
import { attendanceRoom } from "./portaldata.ts";

export function install(ctx) {
  const { pages, icon, esc, $, $$, openModal, modalHead } = ctx;
  const S = () => ctx.S;
  const minOf = (code) => Number(S().attendance?.[code]?.min) || 70;
  const fmt = (d, o = { day: "numeric", month: "short" }) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", o);
  const sems = () => S().portalAtt?.sems || [];
  const pick = () => sems().find((x) => x.sem === S().routineSem); // the semester chosen for the whole app

  /* One line on what this number means for you. */
  function advice(c) {
    const min = minOf(c.code), r = attendanceRoom(c.present, c.total, min);
    if (!c.total) return { tone: "", text: "No classes recorded yet." };
    if (r.needAttend) return { tone: "red", text: `Attend the next ${r.needAttend} class${r.needAttend === 1 ? "" : "es"} in a row to get back to ${min}%.` };
    return { tone: r.canMiss > 2 ? "green" : "amber", text: r.canMiss ? `You can miss ${r.canMiss} more class${r.canMiss === 1 ? "" : "es"} and stay at ${min}%.` : `No absences to spare: the next one takes you below ${min}%.` };
  }
  const card = (c, current) => {
    const a = advice(c), low = c.pct !== null && c.pct < minOf(c.code);
    return `<article class="card pa-card" style="--cc:${ctx.colorFor(c.code)}"><div class="row nowrap top" style="gap:14px">
        <div class="ring sm ${low ? "red" : "green"}" style="--p:${c.pct ?? 0}"><div><b>${c.pct === null ? "—" : `${Math.round(c.pct)}%`}</b></div></div>
        <div class="grow min0"><h3>${esc(c.code)}</h3><p class="small ellipsis">${esc(c.title || ctx.courseTitle?.(c.code) || "")}</p>${c.sec ? `<span class="xs">Section ${esc(c.sec)}</span>` : ""}</div></div>
      <div class="pa-nums"><span class="ok"><b class="num">${c.present}</b> present</span><span class="bad"><b class="num">${c.absent}</b> absent</span><span><b class="num">${c.total}</b> classes</span></div>
      <p class="pa-tip ${a.tone}">${icon(a.tone === "red" ? "alertc" : a.tone === "green" ? "checkc" : "info", "sm")} ${esc(a.text)}</p>
      <div class="row wrap" style="gap:8px">${c.days.length ? `<button class="btn sm outline" data-pa-days="${esc(c.code)}">${icon("grid", "sm")} Class by class</button>` : ""}
        ${current ? `<a class="btn sm ghost" href="#/course?c=${encodeURIComponent(c.code)}&tab=attendance">${icon("percent", "sm")} Plan ahead</a>` : ""}</div></article>`;
  };

  pages.attendance = () => {
    const A = S().portalAtt, s = pick();
    const head = ctx.head("Attendance", A ? `Official, from the EWU portal · read ${esc(ctx.fmtDate(A.at))}` : "Your official attendance from the EWU portal.", A ? `<a class="btn sm outline" href="#/sync">${icon("sync", "sm")} Sync again</a>` : "");
    if (!s && sems().length) { const phase = ctx.semPhase(), err = S().semLog?.[S().routineSem]?.attendance?.error, last = sems()[0].sem;
      return `${head}<div class="card">${ctx.empty("icon:checkc", phase === "next" ? "No classes held yet" : "No attendance for this semester", err ? `The last sync couldn't read it: ${esc(err)}.` : phase === "next" ? "Attendance starts with the first class. Your past semesters are in the semester menu." : "The portal listed no attendance for it. Sync again or pick another semester.", `<div class="row center"><a class="btn primary" href="#/sync?parts=attendance">${icon("sync")} Sync attendance</a><button class="btn outline" id="pa-last">${icon("calendar")} See ${esc(last.replace("-", " "))}</button></div>`)}</div>`; }
    if (!s) return `${head}<div class="card">${ctx.empty("icon:checkc", "No portal attendance yet", "Sign in to the EWU portal from Sync in the Android app. We read your Attendance History, class by class, like the portal's eye button.", `<a class="btn primary" href="#/sync">${icon("sync")} Sync from the portal</a>`)}</div>`;
    const P = s.courses.reduce((a, c) => a + c.present, 0), T = s.courses.reduce((a, c) => a + c.total, 0), risk = s.courses.filter((c) => c.pct !== null && c.pct < minOf(c.code)).length;
    return `${head}
      <section class="card mt pa-hero"><div><span class="xs">${esc(s.sem.replace("-", " "))} · ${s.courses.length} course${s.courses.length === 1 ? "" : "s"}</span><b class="num">${T ? Math.round((100 * P) / T) : 0}%</b><span class="small">${P} of ${T} classes attended</span></div>
        <span class="pill ${risk ? "red" : "green"}">${risk ? `${risk} below the minimum` : "All courses on track"}</span></section>
      <div class="grid g2 mt">${s.courses.map((c) => card(c, ctx.semPhase() !== "past" && S().routine.some((r) => r.code === c.code))).join("")}</div>
      <p class="xs mt">Not-marked classes count as absent on the portal. Most courses need 70%; set your course's own minimum under Plan ahead.</p>`;
  };
  pages.attendance.mount = (el) => {
    $("#pa-last", el)?.addEventListener("click", () => ctx.selectSemester(sems()[0].sem));
    $$("[data-pa-days]", el).forEach((b) => b.addEventListener("click", () => {
      const c = pick()?.courses.find((x) => x.code === b.dataset.paDays);
      if (!c) return;
      const months = [...new Set(c.days.map((d) => d.date.slice(0, 7)))];
      openModal(`${modalHead(`${c.code} · class by class`)}
        <p class="small">${c.present} present · ${c.absent} absent · ${c.total} classes${c.pct !== null ? ` · <b>${c.pct}%</b>` : ""}</p>
        ${months.map((m) => `<h3 class="mt-s">${esc(new Date(m + "-01T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }))}</h3>
          <div class="att-chips mt-s">${c.days.filter((d) => d.date.startsWith(m)).map((d) => `<span class="att-chip ${d.p === true ? "p" : d.p === false ? "a" : "todo"}" title="${esc(fmt(d.date, { weekday: "long", day: "numeric", month: "short" }))}: ${d.p === true ? "present" : d.p === false ? "absent" : "not marked"}" aria-label="${esc(fmt(d.date, { weekday: "long", day: "numeric", month: "short" }))}: ${d.p === true ? "present" : d.p === false ? "absent" : "not marked"}">${Number(d.date.slice(8))}</span>`).join("")}</div>`).join("")}
        <div class="cg-legend mt"><span><i class="att-k p"></i>Present</span><span><i class="att-k a"></i>Absent</span><span><i class="att-k todo"></i>Not marked (counts as absent)</span></div>`);
    }));
  };

  /* The official numbers for one course this semester, for the course page's Attendance tab. */
  return {
    official(code) {
      const c = S().portalAtt?.sems?.find((x) => x.sem === S().routineSem)?.courses.find((x) => x.code === code);
      const marked = Object.values(S().attendance?.[code]?.marks || {}).some((v) => v === "p" || v === "a");
      return c ? `<a class="alert ${c.pct !== null && c.pct < minOf(code) ? "red" : "green"}" href="#/attendance" style="margin-bottom:12px"><span class="a-ic">${icon("shield")}</span><div class="grow"><b>Portal: ${c.present} of ${c.total} classes${c.pct !== null ? ` · ${c.pct}%` : ""}</b><p>Official record, read ${esc(ctx.fmtDate(S().portalAtt.at))}. ${marked ? "The classes below were marked from it." : "Tap to see it class by class."}</p></div>${icon("chevR")}</a>` : "";
    }
  };
}
