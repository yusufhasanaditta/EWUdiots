import test from "node:test";
import assert from "node:assert/strict";
import { semKey, semNext, admitSem, semRange, phaseOf, activeSem, knownSems, defaultSem, switchTo, mergeAttendance, planSem, logSync, failedParts, type SemState } from "../src/semester.ts";

const CAL: Record<string, { start: string; end?: string; title: string }[]> = {
  "Fall-2026": [{ start: "2026-09-13", title: "First Day of Classes" }, { start: "2026-12-13", end: "2026-12-20", title: "Final Examinations" }],
  "Spring-2027": [{ start: "2027-01-10", title: "First Day of Classes" }, { start: "2027-04-26", end: "2027-05-03", title: "Final Examinations" }]
};
const DATES = { "Fall-2026": { start: "2026-09-08", end: "2027-01-05" }, "Spring-2027": { start: "2027-01-10", end: "2027-05-05" } };
const range = (s: string) => semRange(s, CAL[s], DATES);
const state = (): SemState => ({ routine: [{ id: "a", code: "CSE207" }], routineSem: "Fall-2026", attendance: { CSE207: { held: 20 } }, marks: { CSE207: { parts: [] } },
  history: { "Spring-2027": [{ code: "CSE302" }, { code: "MAT205" }], "Summer-2026": [{ code: "CSE207" }] }, dropped: [{ code: "MAT205", sem: "Spring-2027" }] });

test("semester names sort, step and come from the student ID", () => {
  assert.ok(semKey("Spring-2027") > semKey("Fall-2026")); assert.equal(semKey("Other"), 0);
  assert.equal(semNext("Fall-2026"), "Spring-2027");
  assert.equal(admitSem("2024-1-60-123"), "Spring-2024"); assert.equal(admitSem("nope"), "");
});
test("a semester ends with its finals, not with the portal's later end date", () => {
  assert.deepEqual(range("Fall-2026"), { start: "2026-09-13", end: "2026-12-20" });
  assert.equal(phaseOf(range("Fall-2026"), "2026-12-20"), "now"); assert.equal(phaseOf(range("Fall-2026"), "2026-12-21"), "past");
  assert.equal(semRange("Fall-2026", [], DATES).end, "2027-01-05"); // no calendar: the portal's own date
});
test("a finished Fall 2026 is never the active semester", () => {
  assert.equal(activeSem("2026-12-10", range), "Fall-2026");
  assert.equal(activeSem("2026-12-23", range), "Spring-2027"); // the break: what comes next
  assert.equal(activeSem("2027-02-01", range), "Spring-2027");
  assert.equal(activeSem("2026-07-01", range), "Summer-2026");
  const late = (s: string) => (s === "Fall-2025" ? { start: "2025-09-28", end: "2026-01-03" } : range(s));
  assert.equal(activeSem("2026-01-02", late), "Fall-2025"); // finals that run into January
});
test("the default never empties the screens when next semester isn't synced", () => {
  const s = state(); assert.equal(defaultSem(s, "Spring-2027"), "Spring-2027");
  delete s.history!["Spring-2027"]; assert.equal(defaultSem(s, "Spring-2027"), "Fall-2026");
  assert.equal(defaultSem({ routine: [], routineSem: "" }, "Spring-2027"), "Spring-2027");
});
test("switching swaps the routine, attendance and marks, and switching back loses nothing", () => {
  const s = state(); let n = 0; const uid = () => `n${++n}`;
  assert.equal(switchTo(s, "Spring-2027", uid), true);
  assert.deepEqual(s.routine.map((r) => r.code), ["CSE302"]); // the dropped course stays dropped
  assert.deepEqual(s.attendance, {}); assert.deepEqual(s.history!["Fall-2026"], [{ code: "CSE207" }]);
  s.attendance = { CSE302: { held: 1 } };
  switchTo(s, "Fall-2026", uid);
  assert.deepEqual(s.attendance, { CSE207: { held: 20 } }); assert.ok(s.marks!.CSE207); assert.equal(s.routine[0].code, "CSE207");
  switchTo(s, "Spring-2027", uid); assert.deepEqual(s.attendance, { CSE302: { held: 1 } });
  assert.equal(switchTo(s, "Spring-2027", uid), false); assert.equal(switchTo(s, "Other", uid), false);
});
test("a semester with only grades or fees can be chosen too", () => {
  assert.deepEqual(knownSems({ ...state(), grades: [{ sem: "Fall-2025" }], ledger: { semesters: [{ sem: "Other" }, { sem: "Spring-2026" }] } }), ["Spring-2027", "Fall-2026", "Summer-2026", "Spring-2026", "Fall-2025"]);
});
test("attendance merges per semester; an empty read never wipes a good one", () => {
  const sem = (name: string, ...courses: { code: string; days?: number[] }[]) => ({ sem: name, courses }), old = [sem("Fall-2026", { code: "CSE207", days: [1, 2] }), sem("Summer-2026", { code: "CSE103" })];
  assert.deepEqual(mergeAttendance(old, [sem("Fall-2026"), sem("Spring-2027", { code: "CSE302" })]).map((x) => [x.sem, x.courses[0].code]), [["Spring-2027", "CSE302"], ["Fall-2026", "CSE207"], ["Summer-2026", "CSE103"]]);
  // One course's class list failed to load: it keeps the list it had.
  assert.deepEqual(mergeAttendance(old, [sem("Fall-2026", { code: "CSE207", days: [] }, { code: "MAT205", days: [3] })])[0].courses.map((c) => c.days), [[1, 2], [3]]);
});
test("plans start from the running semester's courses, never from the old one on screen", () => {
  const s = state(); s.history!["Fall-2026"] = [{ code: "CSE207" }]; switchTo(s, "Summer-2026", () => "x");
  assert.equal(planSem(s, "Spring-2027"), "Spring-2027"); delete s.history!["Spring-2027"];
  assert.equal(planSem(s, "Spring-2027"), "Fall-2026");
});
test("classes you removed don't come back after switching semester", () => {
  const s = state(); s.history!["Fall-2026"] = [{ code: "CSE207" }]; s.routine = [];
  switchTo(s, "Summer-2026", () => "x"); switchTo(s, "Fall-2026", () => "x"); assert.deepEqual(s.routine, []);
});
test("the sync record counts per semester and remembers failures", () => {
  let log = logSync({}, [{ part: "attendance", sem: "Fall-2026", n: 4 }, { part: "schedule", sem: "", n: 9 }], "t1");
  log = logSync(log, [{ part: "attendance", sem: "Fall-2026", n: 0, error: "500" }, { part: "schedule", sem: "Fall-2026", n: 5 }], "t2");
  assert.deepEqual(log["Fall-2026"], { attendance: { n: 4, at: "t1", error: "500" }, schedule: { n: 5, at: "t2" } });
  assert.deepEqual(failedParts(log), ["attendance"]);
});
