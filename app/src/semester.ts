/* Which semester the app shows (pure, no DOM; tested in tests/semester.test.ts).
   - When each semester runs: first day of classes → last final exam from the EWU calendar, else the portal's dates.
   - The default: the running semester. After its finals the next one is the default, never the finished one.
   - Switching: every screen reads `routine`, `attendance` and `marks`, so a switch swaps those for the chosen semester
     and keeps the ones you leave. Your own choice (`semPick`) stays until you clear it.
   - What each sync read per semester, and what failed (Sync → Semesters). */

export type Phase = "past" | "now" | "next";
export type Range = { start: string; end: string };
type Row = { id?: string; code: string } & Record<string, unknown>;
type Ev = { start: string; end?: string; title: string };
type SemStore = { attendance?: Record<string, unknown>; marks?: Record<string, unknown> };
export type SemState = {
  routine: Row[]; routineSem: string; history?: Record<string, Row[]>; dropped?: { code: string; sem?: string }[];
  attendance?: Record<string, unknown>; marks?: Record<string, unknown>; semStore?: Record<string, SemStore>; semPick?: string;
  semDates?: Record<string, { start?: string; end?: string }>; portalAtt?: { sems?: { sem: string; courses: unknown[] }[] } | null;
  grades?: { sem?: string; g?: string }[]; ledger?: { semesters?: { sem: string }[] } | null; semLog?: Record<string, SemLog>;
};
export type PartLog = { n: number; at: string; error?: string };
export type SemLog = Partial<Record<"schedule" | "attendance" | "results" | "fees", PartLog>>;

const TERMS = ["Spring", "Summer", "Fall"];
/** "Fall-2026" → a number that sorts by time (0 when it isn't a semester). */
export const semKey = (s: string): number => { const m = String(s).match(/^(Spring|Summer|Fall)-(\d{4})$/); return m ? Number(m[2]) * 3 + TERMS.indexOf(m[1]) : 0; };
const semAt = (k: number): string => `${TERMS[k % 3]}-${Math.floor(k / 3)}`;
export const semNext = (s: string): string => semAt(semKey(s) + 1);
/** The semester a student ID was issued for: 2024-1-60-123 → Spring-2024. */
export function admitSem(id: unknown): string {
  const m = String(id ?? "").match(/^(\d{4})-([123])-\d{2}-\d{3}$/);
  return m ? `${TERMS[Number(m[2]) - 1]}-${m[1]}` : "";
}

/* Usual first class and last final, for when neither the calendar nor the portal says. */
const USUAL: Record<string, [string, string]> = { Spring: ["01-10", "05-05"], Summer: ["05-17", "09-01"], Fall: ["09-10", "12-24"] };
/** First class → last final exam. Portal dates run on after the finals, so the calendar's exam dates win. */
export function semRange(sem: string, events: Ev[] = [], dates: SemState["semDates"] = {}): Range {
  const [term, year] = sem.split("-"), u = USUAL[term] || ["01-01", "12-31"], d = dates[sem] || {};
  const first = events.find((e) => /^first day of classes$/i.test(e.title.trim()))?.start;
  const finals = events.filter((e) => /^final exam/i.test(e.title.trim())).map((e) => e.end || e.start).sort().pop();
  return { start: first || d.start || `${year}-${u[0]}`, end: finals || d.end || `${year}-${u[1]}` };
}
export const phaseOf = (r: Range, today: string): Phase => (today > r.end ? "past" : today < r.start ? "next" : "now");

/** The running semester, or between two semesters the one that starts next. */
export function activeSem(today: string, rangeOf: (sem: string) => Range): string {
  let sem = semAt(Number(today.slice(0, 4)) * 3 - 1); // last year's Fall: finals can run into January
  for (let i = 0; i < 6 && phaseOf(rangeOf(sem), today) === "past"; i++) sem = semNext(sem);
  return sem;
}

/** Every semester with any data, newest first. */
export function knownSems(s: SemState): string[] {
  const all = [s.routineSem, ...Object.keys(s.history || {}).filter((k) => s.history?.[k]?.length), ...(s.portalAtt?.sems || []).map((x) => x.sem),
    ...(s.grades || []).map((g) => g.sem || ""), ...(s.ledger?.semesters || []).map((x) => x.sem)];
  return [...new Set(all.filter((x) => semKey(x)))].sort((a, b) => semKey(b) - semKey(a));
}
/** Its class rows, whether or not it's the one on screen. */
export const rowsOf = (s: SemState, sem: string): Row[] => (sem === s.routineSem ? s.routine : s.history?.[sem] || []);

/** The semester plans start from (degree plan, road map): the active one, or before its classes are here the newest
    one that has some. Never the old semester you happen to be looking at. */
export function planSem(s: SemState, active: string): string {
  if (rowsOf(s, active).length) return active;
  return knownSems(s).find((x) => semKey(x) < semKey(active) && rowsOf(s, x).length) || active;
}

/** What to show when you haven't chosen: the active semester. If its classes aren't here yet, stay where you are
    (marked as finished) rather than emptying every screen. */
export function defaultSem(s: SemState, active: string): string {
  return !s.routineSem || rowsOf(s, active).length ? active : s.routineSem;
}

/** Put a semester on screen. The one you leave keeps its classes, attendance marks and course marks. */
export function switchTo(s: SemState, sem: string, uid: () => string): boolean {
  if (!semKey(sem) || sem === s.routineSem) return false;
  const old = s.routineSem;
  s.history = { ...s.history }; s.semStore = { ...s.semStore };
  if (old) {
    if (s.routine.length || s.history[old]) s.history[old] = s.routine.map(({ id: _id, ...r }) => r as Row);
    s.semStore[old] = { attendance: s.attendance || {}, marks: s.marks || {} };
  }
  const gone = new Set((s.dropped || []).filter((d) => d.sem === sem).map((d) => d.code)), kept = s.semStore[sem] || {};
  s.routine = (s.history[sem] || []).filter((r) => !gone.has(r.code)).map((r) => ({ ...r, id: uid() }));
  s.routineSem = sem; s.attendance = kept.attendance || {}; s.marks = kept.marks || {};
  delete s.semStore[sem];
  return true;
}

/** New attendance over old: a semester this sync read replaces its old copy, the others stay. A course whose
    class-by-class list couldn't be read this time keeps the list it had. */
export function mergeAttendance<C extends { code: string; sec?: string; days?: unknown[] }, T extends { sem: string; courses: C[] }>(old: T[], fresh: T[]): T[] {
  const by = new Map(old.map((x) => [x.sem, x]));
  for (const x of fresh) if (x.sem && x.courses.length) {
    const was = by.get(x.sem)?.courses || [];
    by.set(x.sem, { ...x, courses: x.courses.map((c) => (c.days?.length ? c : { ...c, days: was.find((o) => o.code === c.code && (o.sec || "") === (c.sec || ""))?.days || c.days })) });
  }
  return [...by.values()].sort((a, b) => semKey(b.sem) - semKey(a.sem));
}

/** Per-semester sync record. A failed read keeps the last good count and says what went wrong. */
export function logSync(old: Record<string, SemLog>, entries: { part: keyof SemLog; sem: string; n: number; error?: string }[], at: string): Record<string, SemLog> {
  const out: Record<string, SemLog> = { ...old };
  for (const { part, sem, n, error } of entries) {
    if (!semKey(sem)) continue;
    const was = out[sem]?.[part];
    out[sem] = { ...out[sem], [part]: error ? { n: was?.n || 0, at: was?.at || "", error } : { n, at } };
  }
  return out;
}
/** Parts to read again: any part a semester failed on. */
export const failedParts = (log: Record<string, SemLog> = {}): (keyof SemLog)[] =>
  [...new Set(Object.values(log).flatMap((l) => (Object.keys(l) as (keyof SemLog)[]).filter((k) => l[k]?.error)))];
