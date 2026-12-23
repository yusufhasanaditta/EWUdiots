/* The portal's attendance, ledger and offered courses (read on the phone by src/portalsync.js) turned into what the app
   shows. The portal's field names aren't documented, so each value is found by the shape of its name (CourseCode,
   TotalClasses, Debit…) and missing totals are worked out from the class-by-class list. Pure: no DOM, no state.
   Portal pages: Home/AttendanceHistory (StudentClassAttendance API), Home/StudentLedger, Home/OfferedCoursesStudent. */

type Raw = Record<string, unknown>;
export type AttDay = { date: string; p: boolean | null };
export type AttCourse = { code: string; title: string; sec: string; total: number; present: number; absent: number; pct: number | null; days: AttDay[] };
export type AttSem = { sem: string; courses: AttCourse[] };
export type LedgerEntry = { date: string; sem: string; type: string; note: string; debit: number; credit: number };
export type LedgerSem = { sem: string; billed: number; paid: number; waiver: number };
export type Ledger = { semesters: LedgerSem[]; billed: number; paid: number; waiver: number; due: number; balance: number | null; currentDue: number | null; firstInstallment: string; entries: LedgerEntry[]; source: "api" };
export type OfferedRow = { code: string; title?: string; sec: string; days: string; start: string; end: string; room?: string; faculty?: string; lab?: boolean; cr?: number; capacity?: number; enrolled?: number };
export type OfferedCourse = { code: string; dept: string; cr: number; title: string; sections: { sec: string; faculty: string; taken: number; capacity: number; slots: { days: string; start: string; end: string; room: string; lab?: boolean }[] }[] };

const isObj = (v: unknown): v is Raw => Boolean(v) && typeof v === "object" && !Array.isArray(v);
/** The first non-empty value whose key matches. */
const field = (o: Raw, re: RegExp): unknown => { for (const k of Object.keys(o)) if (re.test(k) && o[k] !== null && o[k] !== undefined && o[k] !== "") return o[k]; return undefined; };
const num = (v: unknown): number => { const n = Number(String(v ?? "").replace(/[,%\s৳]|tk/gi, "")); return Number.isFinite(n) ? n : 0; };
const str = (v: unknown): string => String(v ?? "").replace(/\s+/g, " ").trim();
const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number): string => String(n).padStart(2, "0");

/** "2026-09-08T00:00:00", "/Date(1757289600000)/", "08/09/2026", "08-Sep-2026" → "2026-09-08" ("" if not a date). */
export function isoDay(v: unknown): string {
  const s = str(isObj(v) ? field(v, /date/i) : v);
  let m = s.match(/\/Date\((-?\d+)/);
  if (m) { const d = new Date(Number(m[1]) + 6 * 36e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; } // Dhaka day
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  if ((m = s.match(/^(\d{1,2})[/.\- ]([A-Za-z]{3,9}|\d{1,2})[/.\- ,]+(\d{4})/))) {
    const mo = /\d/.test(m[2]) ? +m[2] : MON[m[2].slice(0, 3).toLowerCase()];
    return mo >= 1 && mo <= 12 ? `${m[3]}-${pad(mo)}-${pad(+m[1])}` : "";
  }
  if ((m = s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/)) && MON[m[1].slice(0, 3).toLowerCase()]) return `${m[3]}-${pad(MON[m[1].slice(0, 3).toLowerCase()])}-${pad(+m[2])}`;
  return "";
}
/** "Fall 2026" / "FALL-2026" → "Fall-2026", the app's semester name. */
export function semName(v: unknown): string {
  const m = str(v).match(/(spring|summer|fall)\D*(\d{4})|(\d{4})\D*(spring|summer|fall)/i);
  if (!m) return str(v);
  const t = (m[1] || m[4]).toLowerCase();
  return `${t[0].toUpperCase()}${t.slice(1)}-${m[2] || m[3]}`;
}
const codeOf = (v: unknown): string => str(v).toUpperCase().replace(/\s+/g, "");

/* A class's status: true present, false absent, null not marked (the portal shows it as A). */
function status(c: unknown): boolean | null {
  if (c === true || c === false) return c;
  if (c === null || c === undefined || c === "") return null;
  if (isObj(c)) return status(field(c, /^(?!.*date).*(status|present|attend|mark|value)/i));
  const s = str(c).toLowerCase();
  return /^(p|present|true|1|yes)$/.test(s) ? true : /^(a|absent|false|0|no)$/.test(s) ? false : null;
}

/** One course's class-by-class list from the portal's matrix { Dates, Cells } (cells line up with dates). */
export function matrixDays(m: unknown): AttDay[] {
  if (!isObj(m)) return [];
  const dates = Array.isArray(m.Dates) ? m.Dates : [];
  let cells: unknown[] = Array.isArray(m.Cells) ? m.Cells : [];
  if (cells.length === 1 && Array.isArray(cells[0])) cells = cells[0] as unknown[]; // one student's row
  const n = Math.max(dates.length, cells.length), out: AttDay[] = [];
  for (let i = 0; i < n; i++) {
    const date = isoDay(dates[i]) || (isObj(cells[i]) ? isoDay(cells[i]) : "");
    if (date) out.push({ date, p: status(cells[i]) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** A course row (+ its matrix) → totals. The portal's own totals win; else they come from the days. */
export function attCourse(row: Raw, matrix?: unknown): AttCourse | null {
  // Whatever the portal calls the field, a course code looks like CSE207.
  const code = codeOf(field(row, /^course_?code$|^code$/i) ?? Object.values(row).find((v) => typeof v === "string" && /^[A-Z]{2,4}\s?\d{3}[A-Z]?$/.test(v.trim())));
  if (!code) return null;
  const days = matrixDays(matrix), m = isObj(matrix) ? matrix : {};
  const fromDays = { total: days.length, present: days.filter((d) => d.p === true).length };
  const total = num(field(row, /^total|total_?class|class(es)?_?held/i) ?? field(m, /^total/i)) || fromDays.total;
  const present = num(field(row, /^(?!.*percent).*present/i) ?? field(m, /^(?!.*percent).*present/i)) || fromDays.present;
  const absent = num(field(row, /^(?!.*percent).*absent/i) ?? field(m, /^(?!.*percent).*absent/i)) || Math.max(0, total - present);
  const given = field(row, /percent/i) ?? field(m, /percent/i);
  const pct = given !== undefined && num(given) > 0 ? Math.round(num(given) * 100) / 100 : total ? Math.round((10000 * present) / total) / 100 : null;
  return { code, title: str(field(row, /course_?(name|title)|^title$/i)), sec: str(field(row, /^section(_?name|_?no)?$/i)), total, present, absent, pct, days };
}

/** The script's output: [{ name, courses: [{ ...row, matrix }] }] → semesters newest first, courses by code. */
export function attendanceFrom(raw: unknown): AttSem[] {
  const out: AttSem[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    if (!isObj(s) || !Array.isArray(s.courses)) continue;
    const courses = s.courses.filter(isObj).map((c) => attCourse(c, c.matrix)).filter((c): c is AttCourse => Boolean(c)).sort((a, b) => a.code.localeCompare(b.code));
    if (courses.length) out.push({ sem: semName(s.name), courses });
  }
  return out;
}

/** Semesters whose rows arrived but held no course we could recognise: [semester, the field names that came], so a
    changed portal shows up as a message instead of an empty page. Field names only, never their values. */
export function attendanceUnread(raw: unknown, read: AttSem[]): [string, string][] {
  return (Array.isArray(raw) ? raw : []).filter(isObj).filter((s) => Array.isArray(s.courses) && s.courses.length && !read.some((r) => r.sem === semName(s.name)))
    .map((s) => [semName(s.name), Object.keys((s.courses as unknown[]).find(isObj) || {}).filter((k) => k !== "matrix").slice(0, 12).join(", ")]);
}

/** Classes you can still miss and stay at min% now; or, when below, classes in a row to attend to get back to it. */
export function attendanceRoom(present: number, total: number, min = 70): { canMiss: number; needAttend: number } {
  const r = min / 100;
  if (!total) return { canMiss: 0, needAttend: 0 };
  if (present / total >= r) return { canMiss: Math.max(0, Math.floor(present / r - total + 1e-9)), needAttend: 0 };
  return { canMiss: 0, needAttend: r >= 1 ? Infinity : Math.ceil((r * total - present) / (1 - r) - 1e-9) };
}

/** Portal days onto the app's class list (sessions keyed "date|start"): present/absent per class, kept "cancelled"
    marks untouched. Two classes on one date take that date's records in order. */
export function marksFromPortal(sessions: { key: string; date: string; off?: unknown }[], days: AttDay[], marks: Record<string, string> = {}): Record<string, string> {
  const out = { ...marks }, byDate = new Map<string, AttDay[]>();
  for (const d of days) if (d.p !== null) byDate.set(d.date, [...(byDate.get(d.date) || []), d]);
  for (const s of sessions) {
    const q = byDate.get(s.date);
    if (s.off || !q?.length || out[s.key] === "c") continue;
    out[s.key] = q.shift()!.p ? "p" : "a";
  }
  return out;
}

/* Receipts and payments are money paid; any other credit (waiver, scholarship, discount, adjustment) lowers the bill. */
const PAID = /receipt|payment|collect|paid|bkash|nagad|rocket|bank|cash|deposit|online/i;
/** The ledger rows + closing balance → per semester billed / paid / waived, the portal's balance and due, newest rows. */
export function ledgerFrom(rows: unknown, bal: unknown): Ledger | null {
  const entries: LedgerEntry[] = (Array.isArray(rows) ? rows : []).filter(isObj).map((r) => ({
    date: isoDay(field(r, /date/i)), sem: semName(field(r, /semester/i)), type: str(field(r, /voucher_?type|^type|trans.*type/i)),
    note: str(field(r, /particular|descri|narration|remark|purpose|head/i)), debit: num(field(r, /debit|^dr$/i)), credit: num(field(r, /credit|^cr$/i))
  })).filter((e) => e.debit || e.credit);
  const b = isObj(bal) ? bal : {};
  const balance = field(b, /^balance$|closing/i), currentDue = field(b, /current_?due|^due$/i);
  if (!entries.length && balance === undefined) return null;
  const by = new Map<string, LedgerSem>();
  for (const e of entries) {
    const k = e.sem || "Other", s = by.get(k) || { sem: k, billed: 0, paid: 0, waiver: 0 };
    by.set(k, s); s.billed += e.debit;
    if (PAID.test(`${e.type} ${e.note}`)) s.paid += e.credit; else s.waiver += e.credit;
  }
  const key = (s: string) => { const m = s.match(/(Spring|Summer|Fall)-(\d{4})/); return m ? +m[2] * 3 + ["Spring", "Summer", "Fall"].indexOf(m[1]) : 0; };
  const semesters = [...by.values()].sort((a, b2) => key(a.sem) - key(b2.sem)), sum = (k: "billed" | "paid" | "waiver") => semesters.reduce((a, s) => a + s[k], 0);
  const due = currentDue !== undefined ? Math.max(0, num(currentDue)) : Math.max(0, sum("billed") - sum("paid") - sum("waiver"));
  return { semesters, billed: sum("billed"), paid: sum("paid"), waiver: sum("waiver"), due, balance: balance === undefined ? null : num(balance), currentDue: currentDue === undefined ? null : num(currentDue),
    firstInstallment: isoDay(field(b, /first_?install/i)), entries: entries.sort((a, b2) => key(b2.sem) - key(a.sem) || b2.date.localeCompare(a.date)).slice(0, 60), source: "api" };
}

/** Offered rows (one per class time, as parsed from the portal) → the app's offered-list format (public/data/offered). */
export function offeredCourses(rows: OfferedRow[]): OfferedCourse[] {
  const by = new Map<string, OfferedCourse>();
  for (const r of rows) {
    const code = codeOf(r.code);
    if (!code || !r.days || !r.start) continue;
    const c = by.get(code) || { code, dept: (code.match(/^[A-Z]+/) || [""])[0], cr: 0, title: "", sections: [] };
    by.set(code, c);
    if (!c.title && r.title) c.title = r.title;
    if (!r.lab && Number(r.cr) > c.cr) c.cr = Number(r.cr);
    let s = c.sections.find((x) => x.sec === r.sec);
    if (!s) c.sections.push((s = { sec: r.sec, faculty: r.faculty || "", taken: 0, capacity: 0, slots: [] }));
    if (!s.faculty && r.faculty) s.faculty = r.faculty;
    if (r.capacity) { s.capacity = Math.max(s.capacity, Number(r.capacity)); s.taken = Math.max(s.taken, Number(r.enrolled) || 0); }
    if (!s.slots.some((x) => x.days === r.days && x.start === r.start && x.end === r.end)) s.slots.push({ days: r.days, start: r.start, end: r.end, room: r.room || "", ...(r.lab ? { lab: true } : {}) });
  }
  return [...by.values()].map((c) => ({ ...c, cr: c.cr || 3, sections: c.sections.sort((a, b) => num(a.sec) - num(b.sec)) })).sort((a, b) => a.code.localeCompare(b.code));
}
