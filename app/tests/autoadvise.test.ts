import { test } from "node:test";
import assert from "node:assert/strict";
import { planPicks, cfgProblem, sectionId, buildRequests, confirmed, addButtonArgs, runAssist, rowsScript, sendScript } from "../src/autoadvise.ts";

const rows = [
  { RoutineId: 1, TimeSlotId: 3, CourseCode: "CSE 345", SectionName: 2, SectionId: 9001, SeatCapacity: 40, SeatTaken: 12 },
  { RoutineId: 2, TimeSlotId: 7, CourseCode: "CSE 345", SectionName: 2, SectionId: 9001, SeatCapacity: 40, SeatTaken: 12 },
  { CourseCode: "MAT205", SectionName: "01", Id: 9002 },
];

test("planPicks keeps planner order and lists courses with no pinned section", () => {
  assert.deepEqual(planPicks(["CSE345", "ENG101", "MAT205"], { CSE345: 2, MAT205: "1" }), { picks: [{ code: "CSE345", sec: "2" }, { code: "MAT205", sec: "1" }], unpinned: ["ENG101"] });
});

test("cfgProblem follows the admins' master switch", () => {
  assert.match(cfgProblem(null), /switched off/);
  assert.match(cfgProblem({ on: false }), /switched off/);
  assert.equal(cfgProblem({ on: true }), "");
});

test("addButtonArgs reads the field and undo flag from the portal's Add button", () => {
  assert.deepEqual(addButtonArgs(`<button ng-click="AddFlowChartSubject(item.SectionId, 0)">Add</button>`), { field: "SectionId", undo: 0 });
  assert.deepEqual(addButtonArgs(`AddFlowChartSubject(x.OfferedSectionId,false)`), { field: "OfferedSectionId", undo: false });
  assert.deepEqual(addButtonArgs(""), { field: "", undo: 0 });
});

test("sectionId prefers the page's field, then the usual names", () => {
  assert.equal(sectionId({ OfferedSectionId: 5, SectionId: 7 }, "OfferedSectionId"), 5);
  assert.equal(sectionId({ SectionId: 7 }, "Missing"), 7);
  assert.equal(sectionId({ Id: 8 }), 8);
  assert.equal(sectionId({}), undefined);
});

test("buildRequests sends the same body as the portal's Add button", () => {
  const { reqs, notFound } = buildRequests([{ code: "CSE345", sec: "2" }, { code: "MAT205", sec: "1" }, { code: "PHY109", sec: "3" }], rows);
  assert.deepEqual(reqs.map((r) => r.body), [{ SectionId: 9001, RulesByPass: 0, isUndo: 0, isWarningCourse: 0 }, { SectionId: 9002, RulesByPass: 0, isUndo: 0, isWarningCourse: 0 }]);
  assert.deepEqual(notFound, [{ code: "PHY109", sec: "3" }]);
});

test("confirmed matches by code and section, or by code when the list has no section", () => {
  const r = confirmed([{ code: "CSE345", sec: "2" }, { code: "MAT205", sec: "1" }, { code: "ENG101", sec: "4" }], [{ code: "CSE 345", sec: "02" }, { code: "MAT205", sec: "3" }, { code: "ENG101", sec: "" }]);
  assert.deepEqual(r.done.map((p) => p.code), ["CSE345", "ENG101"]);
  assert.deepEqual(r.missing.map((p) => p.code), ["MAT205"]);
});

test("page scripts are valid JavaScript", () => {
  new Function(rowsScript(["CSE345"]));
  new Function(sendScript([{ code: "CSE345", sec: "2", body: { SectionId: 1, RulesByPass: 0, isUndo: 0, isWarningCourse: 0 } }]));
});

/* A fake portal: answers the advising endpoints and records what was sent. */
async function inPortal(script: string, api: Record<string, unknown>, html = "") {
  const sent: { url: string; body?: unknown }[] = [], g = globalThis as Record<string, unknown>, keep = { fetch: g.fetch, window: g.window };
  g.window = g;
  g.fetch = async (url: string, o: { body?: string } = {}) => {
    sent.push({ url, body: o.body ? JSON.parse(o.body) : undefined });
    const v = url === "/Home/Advising" ? html : api[url.replace("/api/Advising/", "")];
    if (v === 401) return { ok: false, status: 401, json: async () => ({}), text: async () => "" };
    return { ok: v !== undefined, status: v === undefined ? 404 : 200, json: async () => v, text: async () => String(v ?? "") };
  };
  try {
    new Function(script)();
    for (let i = 0; i < 100 && !g.__ewud; i++) await new Promise((r) => setTimeout(r, 1));
    return { out: JSON.parse(String(g.__ewud)), sent };
  } finally { Object.assign(g, keep); delete g.__ewud; }
}

test("rowsScript stops when advising is closed, else returns matching rows from every tab", async () => {
  const closed = await inPortal(rowsScript(["CSE345"]), { CheckFlowChartOpenStatusNew: { IsSuccess: true, Result: "2" } });
  assert.match(closed.out.closed, /last date/i);
  const open = await inPortal(rowsScript(["CSE345", "MAT205"]), {
    CheckFlowChartOpenStatusNew: { IsSuccess: true, Result: "1" }, GetAllRoutine: [rows[0], { CourseCode: "ENG101" }], GetFGradeList: [rows[2]], GetDDplusGradeList: [], GetRetakableGradeList: [],
  }, `<a ng-click="AddFlowChartSubject(item.SectionId, 0)">Add</a>`);
  assert.deepEqual(open.out.rows.map((r: { CourseCode: string }) => r.CourseCode), ["CSE 345", "MAT205"]);
  assert.equal(open.out.button, "AddFlowChartSubject(item.SectionId, 0)");
});

test("sendScript posts the portal's own Add body and reads the selected list back", async () => {
  const body = { SectionId: 9001, RulesByPass: 0 as const, isUndo: 0, isWarningCourse: 0 as const };
  const r = await inPortal(sendScript([{ code: "CSE345", sec: "2", body }]), { CheckMultipleLoggedIn: "1", AddStudentAdvising: { IsSuccess: true, Message: "<b>Added</b>" }, GetAdvisingData: [{ CourseCode: "CSE345" }] });
  assert.deepEqual(r.sent.find((s) => s.url.endsWith("AddStudentAdvising"))?.body, body);
  assert.deepEqual(r.out.added, [{ code: "CSE345", sec: "2", ok: true, warning: false, msg: "Added" }]);
  assert.deepEqual(r.out.advised, [{ code: "CSE345", sec: "" }]);
  const two = await inPortal(sendScript([{ code: "CSE345", sec: "2", body }]), { CheckMultipleLoggedIn: "2", GetAdvisingData: [] });
  assert.match(two.out.error, /open somewhere else/);
  assert.equal(two.sent.some((s) => s.url.endsWith("AddStudentAdvising")), false);
});

test("runAssist reports a closed advising window as an error", async () => {
  const bridge = { exec: async () => ({ result: JSON.stringify({ closed: "Advising isn't open for you right now." }) }) };
  await assert.rejects(runAssist(bridge, [{ code: "CSE345", sec: "2" }]), /isn't open/);
});

test("runAssist drives both page scripts through the bridge", async () => {
  let n = 0;
  const bridge = { exec: async () => ({ result: ++n === 1 ? JSON.stringify({ rows, button: "AddFlowChartSubject(item.SectionId, 0)" })
    : JSON.stringify({ added: [{ code: "CSE345", sec: "2", ok: true, msg: "Added" }], advised: [{ code: "CSE345", sec: "" }] }) }) };
  const r = await runAssist(bridge, [{ code: "CSE345", sec: "2" }, { code: "PHY109", sec: "1" }]);
  assert.equal(n, 2);
  assert.deepEqual(r.done, [{ code: "CSE345", sec: "2" }]);
  assert.deepEqual(r.notFound, [{ code: "PHY109", sec: "1" }]);
});

test("an expired portal session stops with a sign-in-again message", async () => {
  const rows401 = await inPortal(rowsScript(["CSE345"]), { CheckFlowChartOpenStatusNew: 401 });
  assert.match(rows401.out.error, /signed you out/);
  const body = { SectionId: 9001, RulesByPass: 0 as const, isUndo: 0, isWarningCourse: 0 as const };
  const out = await inPortal(sendScript([{ code: "CSE345", sec: "2", body }]), { CheckMultipleLoggedIn: "1", AddStudentAdvising: { IsSuccess: false, islogout: true }, GetAdvisingData: [] });
  assert.match(out.out.error, /signed you out/);
  assert.deepEqual(out.out.added, []);
  const gone = await inPortal(sendScript([{ code: "CSE345", sec: "2", body }]), { CheckMultipleLoggedIn: 401, GetAdvisingData: [] });
  assert.match(gone.out.error, /signed you out/);
});
