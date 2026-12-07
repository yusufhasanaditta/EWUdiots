import { test } from "node:test";
import assert from "node:assert/strict";
import { stepsFor, apiJs, ALL_PARTS } from "../src/portalsync.js";

test("a sync shows and reads only the parts the student ticked", () => {
  assert.deepEqual(stepsFor(["attendance"]), ["Attendance"]);
  assert.deepEqual(stepsFor(["fees"]), ["Fee ledger", "Installments", "Accounts ledger"]);
  assert.equal(stepsFor(ALL_PARTS).length, 11);
  const js = apiJs(["attendance", "nope"]);
  assert.match(js, /const want = \["attendance"\];/);
  assert.doesNotThrow(() => new Function(js));
});
