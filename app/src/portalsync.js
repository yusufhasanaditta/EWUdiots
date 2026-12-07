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
  { id: "attendance", label: "Attendance", hint: "Class by class", pages: [] },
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
   room, faculty initial and name, credits, grade, seats. Newest semester first; stops 3 empty semesters after the
   student's first one. Answers through window.__ewud (the bridge waits for it). */
export const apiJs = (want = ALL_PARTS) => `(() => { window.__ewud = null; (async () => {
  const want = ${JSON.stringify(want.filter((x) => ALL_PARTS.includes(x)))};
  const get = async (u) => { const r = await fetch(u, { credentials: "include", headers: { Accept: "application/json" } }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); };
  const keep = (c) => c && c.CourseCode && !/^yes$/i.test(String(c.DropStatus || "")) && !/^yes$/i.test(String(c.WithDrawStatus || "")) && c.isSemesterDrop !== true;
  const pick = (c) => ({ code: String(c.CourseCode || ""), name: String(c.CourseName || c.CourseTitle || ""), sec: c.SectionName == null ? "" : String(c.SectionName),
    slot: String(c.TimeSlotName || ""), room: String(c.RoomName || c.RoomCode || ""), ini: String(c.ShortName || c.FacultyShortName || ""), fac: String(c.FacultyName || ""),
    cr: c.CreditHour || c.Credit || "", grade: String(c.Grade || c.GradeLetter || c.LetterGrade || ""), taken: c.SeatTaken, cap: c.SeatCapacity });
  // Attendance and ledger rows: plain values only, never a field about the person (name, phone, NID, address…).
  const DENY = /student|name_?bn|father|mother|guardian|phone|mobile|email|address|nid|national|birth|blood|religion|password|token|photo|image/i;
  const clean = (v, d) => { d = d || 0; if (v == null || typeof v !== "object") return v; if (d > 4) return null;
    if (Array.isArray(v)) return v.slice(0, 400).map((x) => clean(x, d + 1));
    const o = {}; for (const k of Object.keys(v)) if (!DENY.test(k)) o[k] = clean(v[k], d + 1); return o; };
  const out = { semesters: [], offered: [], offeredSem: "" };
  let sems = [];
  try { sems = await get("/api/utility/GetSemesterForDropDown"); } catch (e) { out.error = String(e.message || e); }
  sems = (Array.isArray(sems) ? sems : []).filter((s) => s && s.SemesterId).sort((a, b) => String(b.StartingDate || "").localeCompare(String(a.StartingDate || "")));
  let found = 0, misses = 0;
  for (const s of want.includes("schedule") ? sems.slice(0, 30) : []) {
    let list = [];
    try { list = await get("/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/" + s.SemesterId); } catch (e) { list = []; }
    list = Array.isArray(list) ? list.filter(keep) : [];
    if (list.length) { found++; misses = 0; out.semesters.push({ name: String(s.SemesterName || ""), start: String(s.StartingDate || ""), end: String(s.EndingDate || ""), rows: list.map(pick) }); }
    else if (found && ++misses >= 3) break;
  }
  if (want.includes("offered")) try {
    const all = await get("/api/Advising/GetAllRoutine");
    if (Array.isArray(all)) { out.offered = all.filter(keep).map(pick); out.offeredSem = String((all.find((c) => c && c.SemesterName) || {}).SemesterName || ""); }
  } catch (e) { out.offeredError = String(e.message || e); }
  // Offered Courses page: every department's sections of the newest semester, with live seats.
  if (want.includes("offered")) try {
    const target = sems[0], depts = await get("/api/utility/GetAllAcademicDepartments");
    const ids = (Array.isArray(depts) ? depts : []).map((d) => d && (d.DepartmentId != null ? d.DepartmentId : d.AcademicDepartmentId != null ? d.AcademicDepartmentId : d.Id)).filter((v) => v != null);
    const rows = [];
    for (let i = 0; target && i < ids.length; i += 4) {
      const part = await Promise.all(ids.slice(i, i + 4).map((id) => get("/api/utility/GetAllOfferedCoursesBySemAndDept?deptid=" + encodeURIComponent(id) + "&semesterid=" + encodeURIComponent(target.SemesterId)).catch(() => [])));
      part.forEach((l) => { if (Array.isArray(l)) rows.push(...l.filter(keep).map(pick)); });
    }
    if (rows.length) { out.offeredAll = rows; out.offeredAllSem = String(target.SemesterName || ""); }
  } catch (e) { out.offeredAllError = String(e.message || e); }
  // Attendance History: every course of the newest semesters, class by class for the two newest.
  const ok = (r) => (r && r.IsSuccess && r.Result ? r.Result : null);
  const term = (s) => { const m = String((s && (s.SemesterName || s.Name)) || "").match(/(spring|summer|fall)\\D*(\\d{4})/i); return m ? +m[2] * 3 + ["spring", "summer", "fall"].indexOf(m[1].toLowerCase()) : 0; };
  if (want.includes("attendance")) try {
    const list = ok(await get("/api/StudentClassAttendance/GetSemestersForStudent")) || [];
    out.attendance = [];
    for (const s of (Array.isArray(list) ? list.slice() : []).sort((a, b) => term(b) - term(a) || (Number(b && b.SemesterId) || 0) - (Number(a && a.SemesterId) || 0)).slice(0, 4)) {
      const id = s && (s.SemesterId || s.Id); if (!id) continue;
      const cs = ok(await get("/api/StudentClassAttendance/GetCoursesForStudentSemester?semesterId=" + encodeURIComponent(id)).catch(() => null)) || [];
      if (!Array.isArray(cs) || !cs.length) continue;
      const courses = [];
      for (const c of cs) {
        let matrix = null;
        if (out.attendance.length < 2 && c && c.SectionId) matrix = ok(await get("/api/StudentClassAttendance/GetStudentCourseAttendanceMatrix?sectionId=" + encodeURIComponent(c.SectionId) + "&semesterId=" + encodeURIComponent(c.SemesterId || id)).catch(() => null));
        courses.push(Object.assign(clean(c), { matrix: clean(matrix) }));
      }
      out.attendance.push({ name: String(s.SemesterName || s.Name || ""), courses });
    }
  } catch (e) { out.attendanceError = String(e.message || e); }
  // My Accounts Ledger: every voucher, and the portal's own closing balance and current due.
  if (want.includes("fees")) try {
    const L = await get("/api/StudentLedger/GetStudentLedgerByStudentId"), B = await get("/api/StudentLedger/GetStudentClosingBalance").catch(() => null);
    out.ledger = { rows: clean(Array.isArray(L) ? L : ok(L) || []), balance: clean(B) };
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
   want: the PARTS ids to read (all by default).
   → { api: { semesters, offered, offeredSem, offeredAll, offeredAllSem, attendance, ledger } | null, pages: [{ kind, page, text }] } */
export async function readAll(bridge, onStep = () => {}, want = ALL_PARTS) {
  const out = { api: null, pages: [] };
  let menu = [];
  try { menu = JSON.parse((await bridge.exec({ script: MENU_JS })).result || "[]"); } catch { menu = []; }

  const steps = Object.keys(API_STEP).filter((k) => want.includes(k));
  steps.forEach((k) => onStep(API_STEP[k], "reading"));
  try {
    const r = await bridge.exec({ script: apiJs(want), waitJs: "window.__ewud ? 'yes' : 'no'", result: "window.__ewud || ''", timeout: 180000 });
    out.api = JSON.parse(r.result || "null");
  } catch { out.api = null; }
  if (want.includes("schedule")) {
    if (!out.api?.semesters?.length) {
      // Fallback: the Class Schedule page with whatever semester it opens on.
      const d = await readOne(bridge, SCHEDULE_PAGE, menu).catch(() => null);
      if (d) out.pages.push({ kind: "schedule", page: d.page || "Class Schedule", text: d.text });
      onStep(API_STEP.schedule, d ? "done" : "skipped");
    } else onStep(API_STEP.schedule, "done");
  }
  if (want.includes("offered")) onStep(API_STEP.offered, out.api?.offered?.length || out.api?.offeredAll?.length ? "done" : "skipped");
  if (want.includes("attendance")) onStep(API_STEP.attendance, out.api?.attendance?.length ? "done" : "skipped");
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
