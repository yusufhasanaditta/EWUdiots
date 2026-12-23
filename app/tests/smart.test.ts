import test from "node:test";
import assert from "node:assert/strict";
import { syncSnap, syncDiff, riskOf, leaveBy, withGaps, clashesWith, seatsLeft, seatOpened, rolloverTo, shelves, topTags } from "../src/smart.ts";

const row = (code: string, o = {}) => ({ code, sec: "1", days: "MW", start: "08:30", end: "10:00", room: "AB1-101", ...o });
const base = () => ({ routineSem: "Fall-2026", routine: [row("CSE207"), row("MAT205", { days: "TR" })], history: { "Fall-2026": [row("CSE207")] }, grades: [{ code: "ENG101", sem: "Spring-2026", grade: "A" }], profile: { cgpa: 3.5 },
  portalAtt: { sems: [{ sem: "Fall-2026", courses: [{ code: "CSE207", present: 8, total: 9 }] }] }, ledger: { due: 1000 }, payments: { schedule: [{ due: "2026-10-01", amount: 1000 }] } });
const diff = (f: (s: ReturnType<typeof base>) => void) => { const b = base(); f(b); return syncDiff(syncSnap(base()), syncSnap(b)).map((c) => c.text); };

test("a sync that changed nothing reports nothing", () => assert.deepEqual(diff(() => {}), []));
test("sync diff: bills, routine, rooms, attendance and grades", () => {
  assert.deepEqual(diff((s) => { s.payments.schedule.push({ due: "2026-11-01", amount: 25000 }); s.ledger.due = 26000; }), ["New bill: ৳25,000 by 1 Nov", "Balance due went up to ৳26,000"]);
  assert.deepEqual(diff((s) => { s.ledger.due = 0; }), ["Your balance is cleared"]);
  assert.deepEqual(diff((s) => { s.routine[0].room = "AB2-704"; }), ["Room changed: CSE207 (AB2-704)"]);
  assert.deepEqual(diff((s) => { s.routine[0].start = "10:10"; }), ["Section or time changed: CSE207"]);
  assert.deepEqual(diff((s) => { s.routine.pop(); }), ["No longer on your routine: MAT205"]);
  assert.deepEqual(diff((s) => { s.portalAtt.sems[0].courses[0].total = 10; }), ["CSE207: 1 more absence (8/10)"]);
  assert.deepEqual(diff((s) => { s.grades.push({ code: "CSE103", sem: "Spring-2026", grade: "B+" }); s.profile.cgpa = 3.4; }), ["New grades: CSE103 B+", "CGPA 3.50 → 3.40"]);
});
test("next semester's schedule is reported as added, not as a routine change", () => {
  const s = base(); (s.history as Record<string, unknown>)["Spring-2027"] = [row("CSE246")];
  assert.deepEqual(syncDiff(syncSnap(base()), syncSnap(s)).map((c) => c.text), ["Schedule added for Spring 2027"]);
});
test("attendance risk levels", () => {
  const st = (canMiss: number, left = 5, finalPct = 80) => riskOf({ canMiss, left, finalPct, pct: 80 }).level;
  assert.deepEqual([st(4), st(2), st(0), st(0, 5, 60), st(0, 0, 85), st(0, 0, 60)], ["safe", "careful", "last", "below", "done", "below"]);
  assert.equal(riskOf({ canMiss: 4, left: 14, finalPct: 85, pct: 65 }).level, "careful"); // under the line today, still able to finish above it
});
test("leave-by needs a travel time and stays inside the day", () => {
  assert.equal(leaveBy(510, 45), 460); assert.equal(leaveBy(510, 0), null); assert.equal(leaveBy(30, 60), null);
});
test("free time between classes", () => {
  assert.deepEqual(withGaps([{ s: 700, e: 790 }, { s: 510, e: 600 }]).map((x) => x.kind), ["class", "gap", "class"]);
  assert.equal(withGaps([{ s: 510, e: 600 }, { s: 610, e: 700 }]).length, 2);
});
test("clashes ignore the same course, other days and back-to-back classes", () => {
  const mine = [{ code: "CSE207", day: 1, s: 510, e: 600 }];
  assert.deepEqual(clashesWith([{ code: "MAT205", day: 1, s: 590, e: 660 }], mine), ["CSE207"]);
  assert.deepEqual(clashesWith([{ code: "CSE207", day: 1, s: 510, e: 600 }], mine), []);
  assert.deepEqual(clashesWith([{ code: "MAT205", day: 2, s: 510, e: 600 }, { code: "MAT205", day: 1, s: 600, e: 690 }], mine), []);
});
test("seat alerts fire only on a real opening", () => {
  assert.equal(seatsLeft({ seats: 0 }), 0); assert.equal(seatsLeft({}), null);
  assert.equal(seatOpened(0, 2), true); assert.equal(seatOpened(3, 4), false); assert.equal(seatOpened(0, null), false); assert.equal(seatOpened(null, 4), false);
});
test("the routine rolls over only on the portal's own dates", () => {
  const s = { ...base(), history: { "Spring-2027": [row("CSE246")] }, semDates: { "Fall-2026": { start: "2026-09-13", end: "2026-12-28" }, "Spring-2027": { start: "2027-01-12", end: "2027-05-10" } } };
  assert.equal(rolloverTo(s, "2026-12-23"), ""); assert.equal(rolloverTo(s, "2027-01-05"), ""); assert.equal(rolloverTo(s, "2027-01-12"), "Spring-2027");
  assert.equal(rolloverTo({ ...s, semDates: {} }, "2027-01-12"), ""); assert.equal(rolloverTo({ ...s, history: {} }, "2027-01-12"), "");
});
test("library shelves put your courses first; tags are counted", () => {
  const items = [{ course: "MAT205" }, { course: "MAT205", topic: "Linear algebra, midterm" }, { course: "CSE207", topic: "midterm" }];
  assert.deepEqual(shelves(items, new Set(["CSE207"])).map((s) => s.course), ["CSE207", "MAT205"]);
  assert.deepEqual(topTags(items), ["midterm", "linear algebra"]);
});
