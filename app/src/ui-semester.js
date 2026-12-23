/* The semester on screen (rules in semester.ts): one bar on every screen that depends on it, a sheet to choose, the
   switch itself, and the per-semester sync report on the Sync page. */
import { activeSem, defaultSem, failedParts, knownSems, phaseOf, planSem, rowsOf, semKey, semRange, switchTo } from "./semester.ts";
import { iso } from "./semplan.js";

const PHASE = { now: ["Running", "green"], next: ["Upcoming", "blue"], past: ["Finished", ""] };
/* Screens that show one semester's data. */
const PAGES = new Set(["home", "routine", "attendance", "courses", "grades", "fees", "insights"]);

export function install(ctx) {
  const { icon, esc, $$, openModal, closeModal, modalHead, toast } = ctx;
  const S = () => ctx.S, today = () => iso(Date.now()), name = (s) => esc(String(s).replace("-", " "));
  const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const rangeOf = ctx.semRangeOf = (sem) => semRange(sem, ctx.acal?.eventsOf(sem) || [], S().semDates || {});
  ctx.liveSem = () => activeSem(today(), rangeOf);
  // Demo data always reads as a running semester, whatever the date.
  ctx.semPhase = (sem = S().routineSem) => (!sem || (S().demo && sem === S().routineSem) ? "now" : phaseOf(rangeOf(sem), today()));
  /* The running (or next) semester's classes, even while an older one is on screen: reminders use these. */
  const classes = (sem) => { const gone = ctx.droppedCodes(sem); return { sem, rows: rowsOf(S(), sem).filter((r) => !gone.has(r.code)) }; };
  ctx.liveRoutine = () => classes(S().demo ? S().routineSem : ctx.liveSem());
  /* Where a plan starts from: this semester and its courses, whatever is on screen. */
  ctx.planRoutine = () => classes(S().demo ? S().routineSem : planSem(S(), ctx.liveSem()));

  function apply(sem) {
    if (!switchTo(S(), sem, ctx.uid)) return false;
    ctx.sync?.importPortalMarks(S());
    return true;
  }
  ctx.putSemester = apply;
  /* Your choice: stays until you go back to the current semester. */
  ctx.selectSemester = (sem, { quiet = false } = {}) => {
    const St = S(), auto = defaultSem(St, ctx.liveSem());
    if (!semKey(sem)) return;
    apply(sem); St.semPick = sem === auto ? "" : sem;
    ctx.save(); ctx.rerender();
    if (!quiet) toast(`Showing ${sem.replace("-", " ")}`, "success");
  };
  /* Nothing chosen: follow the calendar, so a finished semester steps aside for the next one by itself. */
  ctx.autoSemester = () => {
    const St = S();
    if (St.demo || !St.routineSem || (St.semPick && St.semPick === St.routineSem)) return false;
    const to = defaultSem(St, ctx.liveSem()), from = St.routineSem;
    if (!apply(to)) return false;
    ctx.logEvent("Academic", "calendar", "green", `Now showing ${to.replace("-", " ")}`, `${from.replace("-", " ")} is under the semester menu, with its classes, attendance and results.`, "#/routine");
    ctx.save({ silent: true });
    return true;
  };

  /* What this device holds for a semester. */
  const facts = (sem) => {
    const St = S(), rows = rowsOf(St, sem), att = St.portalAtt?.sems?.find((x) => x.sem === sem)?.courses || [], G = St.grades.filter((g) => g.sem === sem), led = St.ledger?.semesters?.find((x) => x.sem === sem);
    return { courses: new Set(rows.map((r) => r.code)).size, att: att.length, attPct: (() => { const t = att.reduce((a, c) => a + c.total, 0); return t ? Math.round((100 * att.reduce((a, c) => a + c.present, 0)) / t) : null; })(), grades: G.length, gpa: ctx.cgpaOf(G).cgpa, billed: led?.billed || 0, paid: led ? led.paid + led.waiver : 0 };
  };
  ctx.semFacts = facts;
  const pill = (sem) => { const [l, tone] = PHASE[ctx.semPhase(sem)]; return `<span class="pill ${tone}">${l}</span>`; };

  ctx.semSheet = () => {
    const St = S(), live = ctx.liveSem(), list = [...new Set([...knownSems(St), live])].sort((a, b) => semKey(b) - semKey(a));
    openModal(`${modalHead("Choose a semester")}<p class="small muted">Home, routine, attendance, courses, results and fees all follow this.</p>
      <div class="semx-list" role="radiogroup" aria-label="Semester">${list.map((sem) => { const f = facts(sem), bits = [f.courses && pl(f.courses, "course"), f.attPct !== null && `${f.attPct}% attended`, f.gpa ? `GPA ${f.gpa.toFixed(2)}` : ""].filter(Boolean);
        return `<button type="button" class="semx-row" role="radio" aria-checked="${sem === St.routineSem}" data-semx="${esc(sem)}"><i class="semx-dot" aria-hidden="true"></i><span class="min0"><b>${name(sem)}</b><small>${bits.join(" · ") || "Nothing synced yet"}</small></span>${pill(sem)}</button>`; }).join("")}</div>
      <a class="btn outline block mt" href="#/sync?parts=schedule,attendance" data-close>${icon("sync", "sm")} Sync every semester</a>`, (m) => $$("[data-semx]", m).forEach((b) => b.addEventListener("click", () => { closeModal(); ctx.selectSemester(b.dataset.semx); })));
  };
  const shows = (route) => PAGES.has(route) && S().role === "student" && !!S().routineSem;
  /* Top bar: the semester on screen, always one tap away (like the address in a delivery app). */
  ctx.semTop = (route) => {
    const b = document.getElementById("top-sem"), on = shows(route); if (!b) return;
    b.hidden = !on; document.body.classList.toggle("has-sem", on);
    if (on) b.innerHTML = `<span class="min0"><small>${PHASE[ctx.semPhase()][0]} semester</small><b>${name(S().routineSem)}</b></span>${icon("chevD", "sm")}`;
  };
  /* The line under the top bar when it isn't the current semester: say so, and one tap back. */
  ctx.semBar = (route) => {
    if (!shows(route)) return "";
    const St = S(), live = St.demo ? St.routineSem : ctx.liveSem(), off = St.routineSem !== live, phase = ctx.semPhase();
    if (!off) return "";
    return `<div class="semx-bar">${icon(phase === "past" ? "clock" : "calendar", "sm")}<span class="grow">${phase === "past" ? "This semester is finished" : "This semester hasn't started"}</span>
      ${off && rowsOf(St, live).length ? `<button type="button" class="semx-back" data-semx="${esc(live)}">Back to ${name(live)}</button>` : phase === "past" && off ? `<a class="semx-back" href="#/sync?parts=schedule">Sync ${name(live)}</a>` : ""}</div>`;
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-semx-open]")) return ctx.semSheet();
    const b = e.target.closest(".semx-back[data-semx]"); if (b) ctx.selectSemester(b.dataset.semx);
  });

  /* Sync page: what each semester gave, when, and what to read again. */
  ctx.semReport = () => {
    const St = S(), log = St.semLog || {}, list = [...new Set([...knownSems(St), ...Object.keys(log).filter((k) => semKey(k) && Object.values(log[k]).some((p) => p.n || p.error))])].sort((a, b) => semKey(b) - semKey(a));
    if (!list.length || St.demo) return "";
    const bad = failedParts(log), COLS = [["schedule", "Classes", "courses"], ["attendance", "Attendance", "att"], ["results", "Results", "grades"], ["fees", "Fees", "billed"]];
    const cell = (sem, [part, label, key], f) => { const l = log[sem]?.[part], n = f[key];
      return `<span class="semx-c ${l?.error ? "bad" : n ? "ok" : ""}"><small>${label}</small><b class="num">${l?.error ? `${icon("alert", "sm")} Failed` : part === "fees" ? (n ? ctx.fmtMoney(n) : "None") : n || "None"}</b></span>`; };
    return `<section class="card mt semx-report"><div class="card-h"><h2>What's synced</h2><span class="xs">${pl(list.length, "semester")}</span></div>
      ${bad.length ? `<div class="alert red"><span class="a-ic">${icon("alert")}</span><div class="grow"><b>Some semesters couldn't be read</b><p>${esc([...new Set(Object.entries(log).flatMap(([sem, l]) => Object.values(l).filter((p) => p.error).map((p) => `${sem.replace("-", " ")}: ${p.error}`)))].slice(0, 3).join(". "))}</p></div><a class="btn sm primary" href="#/sync?parts=${[...new Set(bad.map((p) => (p === "results" ? "academic" : p)))].join(",")}">${icon("reset", "sm")} Retry</a></div>` : ""}
      <ul>${list.map((sem) => { const f = facts(sem), at = Object.values(log[sem] || {}).map((p) => p.at).filter(Boolean).sort().pop();
        return `<li><div class="semx-h"><b>${name(sem)}</b>${pill(sem)}<span class="xs">${at ? `Read ${esc(ctx.fmtDate(at, { day: "numeric", month: "short" }))}` : ""}</span></div><div class="semx-cs">${COLS.map((c) => cell(sem, c, f)).join("")}</div></li>`; }).join("")}</ul></section>`;
  };
}
