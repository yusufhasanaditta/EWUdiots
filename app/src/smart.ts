/* The rules behind the smart Home, seat watch, sync health and study shelves (pure, no DOM; tested in tests/smart.test.ts):
   what a sync changed, how close a course is to its attendance limit, when to leave for campus, time clashes, whether
   the next semester has begun, and how the Study Library is grouped. */

type Row = { id?: string; code: string; sec?: string; days?: string; start?: string; end?: string; room?: string; lab?: boolean };
type Block = { code: string; day: number; s: number; e: number };
type State = {
  routine?: Row[]; routineSem?: string; history?: Record<string, Row[]>; semDates?: Record<string, { start?: string; end?: string }>;
  grades?: { code: string; sem?: string; grade?: string }[]; profile?: { cgpa?: number } | null;
  portalAtt?: { sems?: { sem: string; courses: { code: string; present: number; total: number }[] }[] } | null;
  ledger?: { due?: number } | null; payments?: { schedule?: { due: string; amount: number; late?: boolean }[] };
};

/* ───────── What changed since the last sync ───────── */
export type Snap = { sem: string; courses: Record<string, string>; rooms: Record<string, string>; sems: string[]; grades: Record<string, string>; cgpa: number; att: Record<string, [number, number]>; due: number | null; bills: Record<string, number> };
export type Change = { part: "schedule" | "attendance" | "fees" | "academic"; tone: "green" | "red" | "orange" | "blue" | "purple"; text: string; href: string };

/** The few facts a sync can change, taken before and after it. */
export function syncSnap(s: State): Snap {
  const courses: Record<string, string> = {}, rooms: Record<string, string> = {};
  const by = (k: (r: Row) => string): Record<string, string> => {
    const m: Record<string, string[]> = {};
    for (const r of s.routine || []) (m[r.code] ??= []).push(k(r));
    return Object.fromEntries(Object.entries(m).map(([c, v]) => [c, v.sort().join(" + ")]));
  };
  Object.assign(courses, by((r) => `${r.sec || ""}|${r.days || ""} ${r.start || ""}-${r.end || ""}`));
  Object.assign(rooms, by((r) => r.room || ""));
  const now = s.portalAtt?.sems?.find((x) => x.sem === s.routineSem);
  return {
    sem: s.routineSem || "", courses, rooms, sems: Object.keys(s.history || {}).filter((k) => s.history?.[k]?.length),
    grades: Object.fromEntries((s.grades || []).filter((g) => g.grade).map((g) => [`${g.code}|${g.sem || ""}`, String(g.grade)])),
    cgpa: Number(s.profile?.cgpa) || 0,
    att: Object.fromEntries((now?.courses || []).map((c) => [c.code, [c.present, c.total]])),
    due: s.ledger?.due ?? null,
    bills: Object.fromEntries((s.payments?.schedule || []).filter((p) => !p.late).map((p) => [p.due, p.amount]))
  };
}

const money = (n: number): string => `৳${Math.round(n).toLocaleString("en-US")}`;
const list = (a: string[]): string => (a.length > 3 ? `${a.slice(0, 3).join(", ")} and ${a.length - 3} more` : a.join(", "));

/** Plain sentences for everything that differs, most important first. */
export function syncDiff(a: Snap, b: Snap): Change[] {
  const out: Change[] = [];
  const put = (part: Change["part"], tone: Change["tone"], text: string, href: string): void => { out.push({ part, tone, text, href }); };
  const newBills = Object.entries(b.bills).filter(([d, n]) => a.bills[d] !== n);
  if (newBills.length) put("fees", "orange", newBills.length === 1 ? `New bill: ${money(newBills[0][1])} by ${new Date(`${newBills[0][0]}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : `${newBills.length} new payment dates`, "#/fees");
  if (b.due !== null && a.due !== null && b.due !== a.due) put("fees", b.due > a.due ? "red" : "green", b.due > a.due ? `Balance due went up to ${money(b.due)}` : b.due > 0 ? `Balance due is down to ${money(b.due)}` : "Your balance is cleared", "#/fees");
  if (a.sem && b.sem && a.sem !== b.sem) put("schedule", "purple", `Your routine is now ${b.sem.replace("-", " ")}`, "#/routine");
  else {
    const A = Object.keys(a.courses), B = Object.keys(b.courses);
    const added = B.filter((c) => !(c in a.courses)), gone = A.filter((c) => !(c in b.courses));
    const moved = B.filter((c) => c in a.courses && a.courses[c] !== b.courses[c]), room = B.filter((c) => a.courses[c] === b.courses[c] && a.rooms[c] !== b.rooms[c]);
    if (added.length && A.length) put("schedule", "green", `Added to your routine: ${list(added)}`, "#/routine");
    if (gone.length && B.length) put("schedule", "red", `No longer on your routine: ${list(gone)}`, "#/routine");
    if (moved.length) put("schedule", "orange", `Section or time changed: ${list(moved)}`, "#/routine");
    if (room.length) put("schedule", "orange", `Room changed: ${list(room.map((c) => `${c} (${b.rooms[c] || "TBA"})`))}`, "#/routine");
  }
  const sems = b.sems.filter((x) => !a.sems.includes(x) && x !== b.sem);
  if (a.sems.length && sems.length) put("schedule", "purple", `Schedule added for ${list(sems.map((x) => x.replace("-", " ")))}`, "#/routine");
  for (const [c, [p, t]] of Object.entries(b.att)) {
    const was = a.att[c]; if (!was || (was[0] === p && was[1] === t)) continue;
    const missed = (t - p) - (was[1] - was[0]);
    put("attendance", missed > 0 ? "red" : "green", missed > 0 ? `${c}: ${missed} more absence${missed === 1 ? "" : "s"} (${p}/${t})` : `${c}: attendance now ${p}/${t}`, "#/attendance");
  }
  const grades = Object.keys(b.grades).filter((k) => a.grades[k] !== b.grades[k]);
  if (grades.length && Object.keys(a.grades).length) put("academic", "blue", `New grades: ${list(grades.map((k) => `${k.split("|")[0]} ${b.grades[k]}`))}`, "#/grades");
  if (a.cgpa && b.cgpa && a.cgpa !== b.cgpa) put("academic", b.cgpa > a.cgpa ? "green" : "red", `CGPA ${a.cgpa.toFixed(2)} → ${b.cgpa.toFixed(2)}`, "#/grades");
  return out;
}

/* ───────── Attendance risk ───────── */
export type Risk = { level: "safe" | "careful" | "last" | "below" | "done"; label: string; tone: "green" | "orange" | "red" | "blue" };
/** How careful to be: from the classes you can still miss and still finish at the course's minimum. */
export function riskOf(st: { canMiss: number; left: number; finalPct: number | null; pct: number | null }, min = 70): Risk {
  const final = st.finalPct ?? st.pct ?? 100;
  if (!st.left) return final < min ? { level: "below", label: `Finished at ${final}%`, tone: "red" } : { level: "done", label: `Finished at ${final}%`, tone: "blue" };
  if (final < min) return { level: "below", label: `Below ${min}% now`, tone: "red" };
  if (!st.canMiss) return { level: "last", label: "Don't miss any", tone: "red" };
  return st.canMiss <= 2 || (st.pct ?? 100) < min ? { level: "careful", label: `Can miss ${st.canMiss}`, tone: "orange" } : { level: "safe", label: `Can miss ${st.canMiss}`, tone: "green" };
}

/* ───────── Getting to campus ───────── */
export const LEAVE_BUFFER = 5; // minutes to find the room
/** Minute of the day to leave home for a class at `start`; null when travel time isn't set or it would be yesterday. */
export function leaveBy(start: number, travel: number): number | null {
  const m = start - travel - LEAVE_BUFFER;
  return travel > 0 && m >= 0 ? m : null;
}

/** A day's classes with the free time between them: what the route-style timeline draws. */
export function withGaps<T extends { s: number; e: number }>(blocks: T[], min = 20): ({ kind: "class"; b: T } | { kind: "gap"; from: number; to: number })[] {
  const out: ({ kind: "class"; b: T } | { kind: "gap"; from: number; to: number })[] = [];
  let end = -1;
  for (const b of blocks.slice().sort((x, y) => x.s - y.s)) {
    if (end >= 0 && b.s - end >= min) out.push({ kind: "gap", from: end, to: b.s });
    out.push({ kind: "class", b }); end = Math.max(end, b.e);
  }
  return out;
}

/* ───────── Clashes and seats ───────── */
/** Course codes in `mine` that meet at the same time as this section (the same course doesn't count). */
export function clashesWith(blocks: Block[], mine: Block[]): string[] {
  return [...new Set(mine.filter((m) => blocks.some((b) => b.code !== m.code && b.day === m.day && b.s < m.e && m.s < b.e)).map((m) => m.code))];
}
/** Seats left in a planner section; null when the list doesn't say. */
export const seatsLeft = (sec: { seats?: number } | null | undefined): number | null => (typeof sec?.seats === "number" ? Math.max(0, sec.seats) : null);
/** A watched section should alert when it goes from fewer seats than wanted to enough. Unknown counts never alert. */
export const seatOpened = (last: number | null | undefined, now: number | null, target = 1): boolean => typeof last === "number" && now !== null && last < target && now >= target;

/* ───────── The next semester has begun ───────── */
/** The semester to offer as the current routine: only when the portal's own dates say yours is over and it has started. */
export function rolloverTo(s: State, today: string): string {
  const cur = s.semDates?.[s.routineSem || ""];
  if (!s.routineSem || !cur?.end || cur.end >= today) return "";
  return Object.keys(s.history || {}).filter((k) => {
    const d = s.semDates?.[k];
    return k !== s.routineSem && s.history?.[k]?.length && d?.start && d.start > cur.end! && d.start <= today && (!d.end || d.end >= today);
  })[0] || "";
}

/* ───────── Study Library shelves ───────── */
type Item = { course?: string; topic?: string };
/** One shelf per course, your own courses first, then the fullest. */
export function shelves(items: Item[], mine: Set<string>): { course: string; n: number; mine: boolean }[] {
  const n = new Map<string, number>();
  for (const v of items) if (v.course) n.set(v.course, (n.get(v.course) || 0) + 1);
  return [...n].map(([course, k]) => ({ course, n: k, mine: mine.has(course) })).sort((a, b) => Number(b.mine) - Number(a.mine) || b.n - a.n || a.course.localeCompare(b.course));
}
export const tagsOf = (v: Item): string[] => [...new Set(String(v.topic || "").split(/[,;#|]/).map((t) => t.trim().toLowerCase()).filter((t) => t.length > 1 && t.length <= 30))];
/** The most used topic tags. */
export function topTags(items: Item[], limit = 12): string[] {
  const n = new Map<string, number>();
  for (const v of items) for (const t of tagsOf(v)) n.set(t, (n.get(t) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([t]) => t);
}
