import { test } from "node:test";
import assert from "node:assert/strict";
import { planPicks, cfgProblem, fill, fillPath, buildRequests, confirmed, runAssist, rowsScript, sendScript } from "../src/autoadvise.ts";

const rows = [
  { CourseCode: "CSE 345", SectionName: "2", CourseSectionId: 9001, SemesterId: 77 },
  { CourseCode: "MAT205", SectionName: "01", CourseSectionId: 9002, SemesterId: 77 },
];
const cfg = { on: true, path: "/api/Advising/SaveCourse/{CourseSectionId}", body: { SectionId: "{CourseSectionId}", Semester: "{SemesterId}", Note: "web" } };

test("planPicks keeps planner order and lists courses with no pinned section", () => {
  assert.deepEqual(planPicks(["CSE345", "ENG101", "MAT205"], { CSE345: 2, MAT205: "1" }), { picks: [{ code: "CSE345", sec: "2" }, { code: "MAT205", sec: "1" }], unpinned: ["ENG101"] });
});

test("cfgProblem: off, unset, unsafe and good settings", () => {
  assert.match(cfgProblem(null), /switched off/);
  assert.match(cfgProblem({ on: true }), /isn't set up/);
  assert.match(cfgProblem({ on: true, path: "https://evil.example/x" }), /isn't set up/);
  assert.match(cfgProblem({ on: true, path: "/api/Advising/DropCourse" }), /isn't set up/);
  assert.match(cfgProblem({ on: true, path: "/api/Advising/Save", body: [] as never }), /isn't set up/);
  assert.equal(cfgProblem(cfg), "");
});

test("fill and fillPath take fields from the row and keep types", () => {
  assert.deepEqual(fill(cfg.body, rows[0]), { SectionId: 9001, Semester: 77, Note: "web" });
  assert.equal(fillPath(cfg.path, rows[0]), "/api/Advising/SaveCourse/9001");
  assert.equal(fillPath("/api/A/B/{X}", { X: "a/b" }), "/api/A/B/a%2Fb");
});

test("buildRequests matches code ignoring spaces and section ignoring leading zeros", () => {
  const { reqs, notFound } = buildRequests([{ code: "CSE345", sec: "2" }, { code: "MAT205", sec: "1" }, { code: "PHY109", sec: "3" }], rows, cfg);
  assert.deepEqual(reqs.map((r) => r.url), ["/api/Advising/SaveCourse/9001", "/api/Advising/SaveCourse/9002"]);
  assert.deepEqual(notFound, [{ code: "PHY109", sec: "3" }]);
});

test("confirmed splits picks by the advised list read back", () => {
  const r = confirmed([{ code: "CSE345", sec: "2" }, { code: "MAT205", sec: "1" }], [{ code: "CSE 345", sec: "02" }]);
  assert.deepEqual(r.done, [{ code: "CSE345", sec: "2" }]);
  assert.deepEqual(r.missing, [{ code: "MAT205", sec: "1" }]);
});

test("page scripts are valid JavaScript", () => {
  new Function(rowsScript(["CSE345"]));
  new Function(sendScript([{ code: "CSE345", sec: "2", url: "/api/A/B", body: { a: 1 } }], 77));
});

test("runAssist drives both page scripts through the bridge", async () => {
  const calls: string[] = [];
  const bridge = { exec: async ({ script }: Record<string, unknown>) => {
    calls.push(String(script));
    return { result: calls.length === 1 ? JSON.stringify({ rows, sem: 77 }) : JSON.stringify({ added: [{ code: "CSE345", sec: "2", ok: true, status: 200, msg: "" }], advised: [{ code: "CSE345", sec: "2" }] }) };
  } };
  const r = await runAssist(bridge, [{ code: "CSE345", sec: "2" }, { code: "PHY109", sec: "1" }], cfg);
  assert.equal(calls.length, 2);
  assert.deepEqual(r.done, [{ code: "CSE345", sec: "2" }]);
  assert.deepEqual(r.notFound, [{ code: "PHY109", sec: "1" }]);
});
