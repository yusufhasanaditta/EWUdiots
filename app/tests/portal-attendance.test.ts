/* The attendance reader against the ways a portal answer can differ: the script runs here with a fake fetch. */
import test from "node:test";
import assert from "node:assert/strict";
import { apiJs } from "../src/portalsync.js";
import { attendanceFrom, attendanceUnread } from "../src/portaldata.ts";
import { semKey } from "../src/semester.ts";

type Reply = unknown | ((n: number) => unknown);
const A = "/api/StudentClassAttendance/", SEMS = "/api/utility/GetSemesterForDropDown", SCHED = "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/";
const DROPDOWN = [{ SemesterId: 9, SemesterName: "Spring 2027" }, { SemesterId: 8, SemesterName: "Fall 2026" }, { SemesterId: 7, SemesterName: "Summer 2026" }, { SemesterId: 6, SemesterName: "Spring 2026" }, { SemesterId: 5, SemesterName: "Fall 2025" }];
const ok = (Result: unknown) => ({ IsSuccess: true, Message: null, Result });
const row = (code: string, id: number) => ({ CourseCode: code, SectionId: id, SectionName: 1, TimeSlotName: "MW 10:10AM-11:40AM" });
const matrix = ok({ Dates: ["2026-09-14T00:00:00", "2026-09-16T00:00:00"], Cells: [true, false] });
async function run(routes: Record<string, Reply>, want = ["schedule", "attendance"], opts = {}) {
  const w = {} as { __ewud: string | null }, hits: Record<string, number> = {};
  const fetch = async (u: string) => {
    hits[u] = (hits[u] || 0) + 1;
    const r = routes[u], v = typeof r === "function" ? r(hits[u]) : r;
    if (v === undefined) return { ok: false, status: 404 };
    return typeof v === "number" ? { ok: false, status: v } : { ok: true, status: 200, json: async () => v };
  };
  const quick = (fn: () => void) => setTimeout(fn, 0);
  new Function("window", "fetch", "setTimeout", `return ${apiJs(want, opts)}`)(w, fetch, quick);
  for (let i = 0; i < 400 && !w.__ewud; i++) await new Promise((r) => setTimeout(r, 5));
  return { out: JSON.parse(w.__ewud || "null"), hits };
}

test("every semester since admission is asked for, whichever one the dropdown opens on", async () => {
  const routes: Record<string, Reply> = { [SEMS]: DROPDOWN, [A + "GetSemestersForStudent"]: ok([DROPDOWN[0], DROPDOWN[1], DROPDOWN[2], DROPDOWN[3]]) };
  for (const s of DROPDOWN) { routes[SCHED + s.SemesterId] = [row("CSE20" + s.SemesterId, s.SemesterId * 10)]; routes[`${A}GetCoursesForStudentSemester?semesterId=${s.SemesterId}`] = ok(s.SemesterId === 9 ? [] : [row("CSE20" + s.SemesterId, s.SemesterId * 10)]); routes[`${A}GetStudentCourseAttendanceMatrix?sectionId=${s.SemesterId * 10}&semesterId=${s.SemesterId}`] = s.SemesterId === 9 ? { IsSuccess: false, Message: "None" } : matrix; }
  const { out, hits } = await run(routes, ["schedule", "attendance"], { from: semKey("Spring-2026") });
  assert.deepEqual(out.semesters.map((s: { name: string }) => s.name), ["Spring-2027", "Fall-2026", "Summer-2026", "Spring-2026"]);
  assert.equal(hits[SCHED + 5], undefined); // before admission
  assert.deepEqual(attendanceFrom(out.attendance).map((s) => [s.sem, s.courses[0].present, s.courses[0].total]), [["Fall-2026", 1, 2], ["Summer-2026", 1, 2], ["Spring-2026", 1, 2]]);
  assert.deepEqual(out.log.filter((l: { part: string }) => l.part === "attendance").map((l: { sem: string; n: number }) => `${l.sem}:${l.n}`).sort(), ["Fall-2026:1", "Spring-2026:1", "Spring-2027:0", "Summer-2026:1"]);
});
test("other field names, an unnamed semester and a semester the page leaves out are still read", async () => {
  const { out } = await run({ [SEMS]: DROPDOWN, [A + "GetSemestersForStudent"]: { isSuccess: true, result: [{ id: 8 }] }, [SCHED + 8]: [row("CSE207", 80)], [SCHED + 7]: [row("CSE103", 70)], [SCHED + 9]: [], [SCHED + 6]: [], [SCHED + 5]: [],
    [`${A}GetCoursesForStudentSemester?semesterId=8`]: { Data: [{ sectionId: 80, Course: "CSE207", TotalClassHeld: 20, StudentPresentTotal: 17, StudentName: "Private Person" }] },
    [`${A}GetStudentCourseAttendanceMatrix?sectionId=80&semesterId=8`]: matrix,
    [`${A}GetCoursesForStudentSemester?semesterId=7`]: ok([]), [`${A}GetStudentCourseAttendanceMatrix?sectionId=70&semesterId=7`]: matrix });
  const att = attendanceFrom(out.attendance);
  assert.deepEqual(att.map((s) => [s.sem, s.courses[0].code, s.courses[0].present, s.courses[0].total]), [["Fall-2026", "CSE207", 17, 20], ["Summer-2026", "CSE103", 1, 2]]);
  assert.ok(!JSON.stringify(out).includes("Private Person"));
});
test("a slow portal is asked again; a broken semester is reported and doesn't hide the others", async () => {
  const { out, hits } = await run({ [SEMS]: DROPDOWN, [A + "GetSemestersForStudent"]: (n: number) => (n < 3 ? 503 : ok([DROPDOWN[1], DROPDOWN[2]])),
    [`${A}GetCoursesForStudentSemester?semesterId=8`]: 500, [`${A}GetCoursesForStudentSemester?semesterId=7`]: ok([row("CSE103", 70)]), [`${A}GetStudentCourseAttendanceMatrix?sectionId=70&semesterId=7`]: matrix }, ["attendance"], { from: semKey("Summer-2026") });
  assert.equal(hits[A + "GetSemestersForStudent"], 3); assert.equal(hits[`${A}GetCoursesForStudentSemester?semesterId=8`], 3);
  assert.deepEqual(attendanceFrom(out.attendance).map((s) => s.sem), ["Summer-2026"]);
  assert.match(out.log.find((l: { sem: string }) => l.sem === "Fall-2026").error, /Portal error 500/);
});
test("finished semesters already on the phone aren't read again", async () => {
  const { out, hits } = await run({ [SEMS]: DROPDOWN, [A + "GetSemestersForStudent"]: ok([DROPDOWN[1], DROPDOWN[2]]), [`${A}GetCoursesForStudentSemester?semesterId=8`]: ok([row("CSE207", 80)]), [`${A}GetStudentCourseAttendanceMatrix?sectionId=80&semesterId=8`]: matrix }, ["attendance"], { from: semKey("Summer-2026"), have: ["Summer-2026"] });
  assert.equal(hits[`${A}GetCoursesForStudentSemester?semesterId=7`], undefined); assert.equal(out.attendance.length, 1);
});
test("rows we can't recognise are named, not swallowed", () => {
  const raw = [{ name: "Fall-2026", courses: [{ Foo: 1, Bar: "x", matrix: null }] }];
  assert.deepEqual(attendanceUnread(raw, attendanceFrom(raw)), [["Fall-2026", "Foo, Bar"]]);
});
