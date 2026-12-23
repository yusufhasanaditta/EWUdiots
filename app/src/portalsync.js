/* Portal sync (Android app): sign in to portal.ewubd.edu on the phone and read the student's data.
   `bridge` is the native PortalSync plugin (android/…/PortalSyncPlugin.java): open → login → exec/read… → close.
   1. Class schedule (every semester), offered courses (every department, live seats), attendance (class by class) and
      the accounts ledger come from the portal's own JSON, the same data its pages load after a semester is picked.
      The script below keeps only academic and fee fields, never personal ones.
   2. The other pages are found through the portal's own menu (the link's address, so EWU renaming a page doesn't break
      it), then read with the same privacy filter as the Chrome extension (src/portal-scrape.js).
   Tests drive the same steps with a fake bridge over the portal replicas in tests/fixtures/portal-pages.mjs. */
import { SCRAPE_JS } from "./portal-scrape.js";

export const PORTAL_PAGES = [
  { kind: "profile", label: "Profile", menu: /\bprofile\b/i, paths: ["/Home/Profile", "/Home/StudentProfile"], waitFor: "Admitted|Student\\s*ID" },
  { kind: "grades", label: "Grade report", menu: /grade\s*report/i, paths: ["/Home/GradeReport", "/ReportForms/rptGradeSheetStudent.aspx"], waitFor: "CGPA|Term\\s*GPA" },
  { kind: "degree", label: "Degree review", menu: /degree\s*review/i, paths: ["/Home/DegreeReview", "/Home/StudentDegreeReview"], waitFor: "Out\\s*of|CGPA" },
  { kind: "rules", label: "Advising rules", menu: /advising\s*rules/i, paths: ["/Home/AdvisingRules"], waitFor: "Max\\s*Course" },
  { kind: "curriculum", label: "Curriculum", menu: /curricul/i, paths: ["/Home/Curriculum"], waitFor: "[A-Z]{3}\\s?\\d{3}" },
  { kind: "installment", label: "Installments", menu: /instal?l?ment/i, paths: ["/Home/InstallmentPayment"], waitFor: "\\d\\.\\d{2}" },
  { kind: "ledger", label: "Accounts ledger", menu: /ledger/i, paths: ["/Home/StudentLedger"], waitFor: "Debit|Voucher" }
];
/* What the student can choose to read; each sync reads only the parts ticked. Offered courses is the slow one (every
   department). `pages` are the PORTAL_PAGES kinds read for that part. */
export const PARTS = [
  { id: "schedule", label: "Class schedule", hint: "Every semester, current and next", pages: [] },
  { id: "attendance", label: "Attendance", hint: "Every semester, class by class", pages: [] },
  { id: "fees", label: "Fees", hint: "Ledger, due and installments", pages: ["installment", "ledger"] },
  { id: "academic", label: "Grades & degree", hint: "CGPA, degree review, curriculum, profile", pages: ["profile", "grades", "degree", "rules", "curriculum"] },
  { id: "offered", label: "Offered courses", hint: "Every department, live seats (slowest)", pages: [] }
];
export const ALL_PARTS = PARTS.map((p) => p.id);
const API_STEP = { schedule: "Class schedule, every semester", offered: "Offered courses", attendance: "Attendance", fees: "Fee ledger" };
export const API_STEPS = Object.values(API_STEP);
const pagesFor = (want) => PORTAL_PAGES.filter((p) => PARTS.some((x) => want.includes(x.id) && x.pages.includes(p.kind)));
/* The step labels a sync of these parts shows, in order. */
export const stepsFor = (want = ALL_PARTS) => [...Object.keys(API_STEP).filter((k) => want.includes(k)).map((k) => API_STEP[k]), ...pagesFor(want).map((p) => p.label)];
export const STEPS = stepsFor();
// Before these, a page with a semester picker and no table was also read the old way (fallback only).
const SCHEDULE_PAGE = { kind: "schedule", label: API_STEPS[0], paths: ["/Home/ClassSchedule"], click: "show\\s*courses", waitFor: "Faculty\\s*Initial" };

/* Every same-site menu link: [text, path]. */
export const MENU_JS = `(() => JSON.stringify([...document.querySelectorAll("a[href]")].map((a) => {
  try { const u = new URL(a.href, location.href); return u.origin === location.origin ? [String(a.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 60), u.pathname + u.search] : null; } catch (e) { return null; }
}).filter((x) => x && x[0] && x[1] !== "/" && !/logout|signout|log-off/i.test(x[1]))))()`;

/* The portal's JSON, read with the student's own session. Only these fields leave the page: course, section, time,
   room, faculty initial and name, credits, grade, seats, attendance and ledger amounts.
   The portal's pages each have a semester dropdown, and nothing here trusts what it opens on: the script asks for every
   semester from the student's first one (from: a semKey, 0 when unknown) and writes down what each gave in out.log
   ([{ part, sem, n, error? }]). A failed request is tried three times. have: finished semesters whose class-by-class
   attendance is already on the phone, so it isn't read again. Answers through window.__ewud (the bridge waits). */
export const apiJs = (want = ALL_PARTS, { from = 0, have = [] } = {}) => `(() => { window.__ewud = null; (async () => {
  const want = ${JSON.stringify(want.filter((x) => ALL_PARTS.includes(x)))}, from = ${Number(from) || 0}, have = ${JSON.stringify(have.filter((x) => /^(Spring|Summer|Fall)-\d{4}$/.test(x)))};
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const get = async (u, tries) => {
    for (let i = 1; ; i++) {
      let r = null;
      try { r = await fetch(u, { credentials: "include", headers: { Accept: "application/json" } }); if (r.ok) return await r.json(); } catch (e) { r = null; }
      if (r && (r.status === 401 || r.status === 403 || r.status === 404)) throw new Error(r.status === 404 ? "Not on the portal" : "The portal signed you out");
      if (i >= (tries || 3)) throw new Error(r && !r.ok ? "Portal error " + r.status : "No answer from the portal");
      await wait(500 * i);
    }
  };
  // { IsSuccess, Result } or the value itself; a refusal throws the portal's own message.
  const open = (r) => { if (r && typeof r === "object" && !Array.isArray(r)) { if (r.IsSuccess === false || r.isSuccess === false) throw new Error(String(r.Message || r.message || "The portal refused").slice(0, 120)); for (const k of ["Result", "result", "Data", "data"]) if (k in r) return r[k]; } return r; };
  const list = (r) => { const v = open(r); return Array.isArray(v) ? v.filter(Boolean) : []; };
  const pool = async (items, n, fn) => { const q = items.slice(); await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); })); };
  const keep = (c) => c && c.CourseCode && !/^yes$/i.test(String(c.DropStatus || "")) && !/^yes$/i.test(String(c.WithDrawStatus || "")) && c.isSemesterDrop !== true;
  const pick = (c) => ({ code: String(c.CourseCode || ""), name: String(c.CourseName || c.CourseTitle || ""), sec: c.SectionName == null ? "" : String(c.SectionName),
    slot: String(c.TimeSlotName || ""), room: String(c.RoomName || c.RoomCode || ""), ini: String(c.ShortName || c.FacultyShortName || ""), fac: String(c.FacultyName || ""),
    cr: c.CreditHour || c.Credit || "", grade: String(c.Grade || c.GradeLetter || c.LetterGrade || ""), taken: c.SeatTaken, cap: c.SeatCapacity });
  // Attendance and ledger rows: plain values only, never a field about the person (name, phone, NID, address…).
  // A count such as StudentPresentTotal stays, because it is a number.
  const DENY = /student|name_?bn|father|mother|guardian|phone|mobile|email|address|nid|national|birth|blood|religion|password|token|photo|image/i;
  const drop = (k, v) => DENY.test(k) && !(typeof v === "number" && /present|absent|attend|percent/i.test(k));
  const clean = (v, d) => { d = d || 0; if (v == null || typeof v !== "object") return v; if (d > 4) return null;
    if (Array.isArray(v)) return v.slice(0, 400).map((x) => clean(x, d + 1));
    const o = {}; for (const k of Object.keys(v)) if (!drop(k, v[k])) o[k] = clean(v[k], d + 1); return o; };
  // A semester from any of the portal's lists: its id, its name ("Fall 2026") and its place in time.
  const RE = /(spring|summer|fall)\\D*(\\d{4})|(\\d{4})\\D*(spring|summer|fall)/i;
  const T = ["spring", "summer", "fall"];
  const semOf = (s) => { if (!s || typeof s !== "object") return null; const id = s.SemesterId || s.Id || s.id || s.semesterId || s.Value; if (!id) return null;
    const label = [s.SemesterName, s.Name, s.name, s.Text].concat(Object.values(s)).find((v) => typeof v === "string" && RE.test(v)) || "", m = label.match(RE);
    const t = m ? (m[1] || m[4]).toLowerCase() : "", y = m ? m[2] || m[3] : "";
    return { id: String(id), name: m ? t[0].toUpperCase() + t.slice(1) + "-" + y : "", key: m ? +y * 3 + T.indexOf(t) : 0, start: String(s.StartingDate || ""), end: String(s.EndingDate || "") }; };
  const out = window.__ewudp = { semesters: [], offered: [], offeredSem: "", log: [] }; // __ewudp: what's read so far, kept if time runs out
  const note = (part, sem, n, e) => out.log.push(Object.assign({ part, sem, n }, e ? { error: String(e.message || e).slice(0, 140) } : {}));
  let sems = [];
  try { sems = list(await get("/api/utility/GetSemesterForDropDown")).map(semOf).filter(Boolean); } catch (e) { out.error = String(e.message || e); }
  sems.sort((a, b) => b.key - a.key || b.start.localeCompare(a.start));
  const mine = from ? sems.filter((s) => s.key >= from) : sems.slice(0, 30);
  const secs = {}; // semester id → its sections, for attendance
  const schedule = async (s) => {
    try {
      const rows = list(await get("/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/" + encodeURIComponent(s.id))).filter(keep);
      note("schedule", s.name, rows.length);
      if (rows.length) { out.semesters.push({ name: s.name, key: s.key, start: s.start, end: s.end, rows: rows.map(pick) }); secs[s.id] = rows; }
      return rows.length;
    } catch (e) { note("schedule", s.name, 0, e); return -1; }
  };
  if (want.includes("schedule")) {
    if (from) await pool(mine, 3, schedule);
    else { let found = 0, misses = 0; for (const s of mine) { const n = await schedule(s); if (n > 0) { found++; misses = 0; } else if (!n && found && ++misses >= 4) break; } }
    out.semesters.sort((a, b) => b.key - a.key);
    // Semesters before the first one with classes are only the dropdown's history, not a gap worth showing.
    const first = Math.min(...out.semesters.map((s) => s.key)), keyOf = (n) => (sems.find((s) => s.name === n) || {}).key || 0;
    if (!from && out.semesters.length) out.log = out.log.filter((l) => l.error || keyOf(l.sem) >= first);
  }
  if (want.includes("offered")) try {
    const all = list(await get("/api/Advising/GetAllRoutine"));
    out.offered = all.filter(keep).map(pick); out.offeredSem = String((all.find((c) => c && c.SemesterName) || {}).SemesterName || "");
  } catch (e) { out.offeredError = String(e.message || e); }
  // Offered Courses page: every department's sections of the newest semester, with live seats.
  if (want.includes("offered")) try {
    const target = sems[0], depts = list(await get("/api/utility/GetAllAcademicDepartments"));
    const ids = depts.map((d) => (d.DepartmentId != null ? d.DepartmentId : d.AcademicDepartmentId != null ? d.AcademicDepartmentId : d.Id)).filter((v) => v != null), rows = [];
    if (target) await pool(ids, 4, async (id) => { try { rows.push(...list(await get("/api/utility/GetAllOfferedCoursesBySemAndDept?deptid=" + encodeURIComponent(id) + "&semesterid=" + encodeURIComponent(target.id), 2)).filter(keep).map(pick)); } catch (e) { out.offeredAllError = String(e.message || e); } });
    if (rows.length) { out.offeredAll = rows; out.offeredAllSem = target.name; }
  } catch (e) { out.offeredAllError = String(e.message || e); }
  // Attendance History: the page's own semester list, plus every semester with classes it leaves out.
  if (want.includes("attendance")) {
    const A = "/api/StudentClassAttendance/"; let own = [];
    try { own = list(await get(A + "GetSemestersForStudent")).map(semOf).filter(Boolean); } catch (e) { out.attendanceError = String(e.message || e); }
    own.forEach((s) => { const same = sems.find((x) => x.id === s.id); if (!s.name && same) Object.assign(s, { name: same.name, key: same.key }); });
    const extra = (out.semesters.length ? sems.filter((s) => secs[s.id]) : from ? mine : own.length ? [] : mine.slice(0, 6)).filter((s) => !own.some((x) => x.id === s.id || (x.name && x.name === s.name)));
    out.attendance = [];
    await pool(own.concat(extra).sort((a, b) => b.key - a.key), 2, async (s) => {
      if (have.includes(s.name)) return;
      const listed = own.includes(s);
      try {
        let cs = list(await get(A + "GetCoursesForStudentSemester?semesterId=" + encodeURIComponent(s.id)));
        // No course list, but the class schedule knows the sections: ask for each section's own record.
        const byHand = !cs.length && secs[s.id]; if (byHand) cs = [...new Map(secs[s.id].filter((c) => c.SectionId).map((c) => [c.SectionId, { SectionId: c.SectionId, CourseCode: c.CourseCode, CourseName: c.CourseName, SectionName: c.SectionName }])).values()];
        const courses = []; let bad = null;
        await pool(cs, 3, async (c) => {
          const sec = c.SectionId || c.sectionId || c.SectionID; let matrix = null;
          if (sec) try { matrix = open(await get(A + "GetStudentCourseAttendanceMatrix?sectionId=" + encodeURIComponent(sec) + "&semesterId=" + encodeURIComponent(c.SemesterId || s.id), byHand ? 1 : 3)); } catch (e) { if (!byHand) bad = e; }
          const days = matrix && Array.isArray(matrix.Dates) ? matrix.Dates.length : 0;
          if (!byHand || days) courses.push(Object.assign(clean(c), { matrix: clean(matrix) }));
        });
        if (courses.length) out.attendance.push({ name: s.name, key: s.key, courses });
        if (courses.length || listed) note("attendance", s.name, courses.length, bad && "Some classes couldn't be read: " + (bad.message || bad));
      } catch (e) { if (listed || secs[s.id]) note("attendance", s.name, 0, e); }
    });
    out.attendance.sort((a, b) => b.key - a.key);
  }
  // My Accounts Ledger: every voucher of every semester, and the portal's own closing balance and current due.
  if (want.includes("fees")) try {
    const L = list(await get("/api/StudentLedger/GetStudentLedgerByStudentId")), B = await get("/api/StudentLedger/GetStudentClosingBalance").then(open).catch(() => null);
    out.ledger = { rows: clean(L), balance: clean(B) };
  } catch (e) { out.ledgerError = String(e.message || e); }
  window.__ewud = JSON.stringify(out);
})().catch((e) => { window.__ewud = JSON.stringify({ error: String(e) }); }); return "started"; })()`;

/* Open the login page. → { login: true, first, second } (EWU's "first + second = ?" check), or { login: false } if
   the phone is still signed in from a moment ago. */
export async function start(bridge) { return bridge.open(); }

/* Fill EWU's login form. Throws a readable error (with the new check numbers) when the portal refuses.
   useSaved: the password remembered on this phone is filled in by the plugin (it never comes back to this code). */
export async function signIn(bridge, { id, password, answer, useSaved = false }) {
  if (!/^\d{4}-\d-\d{2}-\d{3}$/.test(String(id).trim())) throw Object.assign(new Error("Enter your student ID like 2024-1-60-123."), { field: "id" });
  if (!password && !useSaved) throw Object.assign(new Error("Enter your portal password."), { field: "password" });
  if (!/^\d{1,3}$/.test(String(answer).trim())) throw Object.assign(new Error("Answer EWU's small sum (for example 3 + 18 = 21)."), { field: "answer" });
  const st = await bridge.login({ username: String(id).trim(), password: useSaved ? "" : password, answer: String(answer).trim(), useSaved });
  if (st.login) throw Object.assign(new Error(st.error || "The portal didn't accept that. Check your ID, password and the sum."), { status: st });
  return st;
}

const hasData = (d) => Boolean(d && d.text && /\d/.test(d.text));
async function readPage(bridge, path, p) {
  const r = await bridge.read({ path, click: p.click, waitFor: p.waitFor, script: SCRAPE_JS, timeout: 9000 });
  return JSON.parse(r.result || "{}");
}
// A report in a frame: open the frame's own address (same portal only).
function framePath(src, from) {
  try { const u = new URL(src, "https://portal.ewubd.edu" + from); return u.origin === "https://portal.ewubd.edu" ? u.pathname + u.search : ""; } catch { return ""; }
}
async function readOne(bridge, p, menu) {
  const link = p.menu && menu.find(([t]) => p.menu.test(t));
  for (const path of [...new Set([link?.[1], ...p.paths].filter(Boolean))]) {
    let d = await readPage(bridge, path, p).catch(() => null);
    const fp = !hasData(d) && d?.frames?.length ? framePath(d.frames[0], path) : "";
    if (fp) d = await readPage(bridge, fp, p).catch(() => null);
    if (hasData(d)) return d;
  }
  return null;
}

/* Read everything. onStep(label, state) with state "reading" | "done" | "skipped".
   and a short note ("6 semesters"). want: the PARTS ids to read (all by default); opts: see apiJs.
   → { api: { semesters, offered, offeredSem, offeredAll, offeredAllSem, attendance, ledger, log } | null, pages: [{ kind, page, text }] } */
export async function readAll(bridge, onStep = () => {}, want = ALL_PARTS, opts = {}) {
  const out = { api: null, pages: [] };
  let menu = [];
  try { menu = JSON.parse((await bridge.exec({ script: MENU_JS })).result || "[]"); } catch { menu = []; }

  const steps = Object.keys(API_STEP).filter((k) => want.includes(k));
  steps.forEach((k) => onStep(API_STEP[k], "reading"));
  try {
    const r = await bridge.exec({ script: apiJs(want, opts), waitJs: "window.__ewud ? 'yes' : 'no'", result: "window.__ewud || JSON.stringify(window.__ewudp || null)", timeout: 240000 });
    out.api = JSON.parse(r.result || "null");
  } catch { out.api = null; }
  const said = (part) => { const L = (out.api?.log || []).filter((l) => l.part === part), ok = L.filter((l) => l.n && !l.error).length, bad = L.filter((l) => l.error).length; return [ok && `${ok} semester${ok === 1 ? "" : "s"}`, bad && `${bad} failed`].filter(Boolean).join(", "); };
  if (want.includes("schedule")) {
    if (!out.api?.semesters?.length) {
      // Fallback: the Class Schedule page with whatever semester it opens on.
      const d = await readOne(bridge, SCHEDULE_PAGE, menu).catch(() => null);
      if (d) out.pages.push({ kind: "schedule", page: d.page || "Class Schedule", text: d.text });
      onStep(API_STEP.schedule, d ? "done" : "skipped");
    } else onStep(API_STEP.schedule, "done", said("schedule"));
  }
  if (want.includes("offered")) onStep(API_STEP.offered, out.api?.offered?.length || out.api?.offeredAll?.length ? "done" : "skipped");
  if (want.includes("attendance")) onStep(API_STEP.attendance, out.api?.attendance?.length ? "done" : "skipped", said("attendance"));
  if (want.includes("fees")) onStep(API_STEP.fees, out.api?.ledger?.rows?.length ? "done" : "skipped");

  // The ledger page only when the portal's JSON gave no ledger.
  for (const p of pagesFor(want)) {
    if (p.kind === "ledger" && out.api?.ledger?.rows?.length) { onStep(p.label, "done"); continue; }
    onStep(p.label, "reading");
    const d = await readOne(bridge, p, menu).catch(() => null);
    if (d) out.pages.push({ kind: p.kind, page: d.page || p.label, text: d.text });
    onStep(p.label, d ? "done" : "skipped");
  }
  return out;
}
