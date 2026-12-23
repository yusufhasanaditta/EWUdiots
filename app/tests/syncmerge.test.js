// Two devices editing one account: each part keeps the newest edit, wherever it was made.
import { test } from "node:test";
import assert from "node:assert/strict";
import { snapshot, stamp, merge } from "../src/syncmerge.js";

test("a stale device saving something unrelated doesn't undo the phone's profile edit", () => {
  const base = { profile: { name: "A" }, read: {}, tasks: [] };
  const phone = structuredClone(base), web = structuredClone(base);
  const ps = snapshot(phone), ws = snapshot(web);
  phone.profile = { name: "A", photo: "data:image/jpeg;base64,xx" }; stamp(phone, ps, 1000);
  web.read = { n1: true }; stamp(web, ws, 2000); // later, but a different part
  const onWeb = merge(web, phone);
  assert.equal(onWeb.state.profile.photo, "data:image/jpeg;base64,xx");
  assert.deepEqual(onWeb.state.read, { n1: true });
  assert.ok(onWeb.fromRemote && onWeb.keepLocal);
  const onPhone = merge(phone, onWeb.state);
  assert.deepEqual([onPhone.state.profile.photo, onPhone.state.read.n1], ["data:image/jpeg;base64,xx", true]);
});

test("the newer edit of the same part wins either way round", () => {
  const a = { profile: { name: "Old" }, _t: { profile: 10 } }, b = { profile: { name: "New" }, _t: { profile: 20 } };
  assert.equal(merge(a, b).state.profile.name, "New");
  assert.equal(merge(b, a).state.profile.name, "New");
  assert.equal(merge(b, a).keepLocal, true);
});

test("stamp only marks real changes", () => {
  const s = { profile: { name: "A" }, routine: [] }, snap = snapshot(s);
  assert.deepEqual(stamp(s, snap, 5), []);
  s.routine.push({ code: "CSE106" });
  assert.deepEqual(stamp(s, snap, 6), ["routine"]);
  assert.equal(s._t.routine, 6);
});

test("old copies without edit times: the account's copy wins", () => {
  const r = merge({ profile: { name: "Device" } }, { profile: { name: "Account" } });
  assert.equal(r.state.profile.name, "Account");
});

/* Per semester (v2.46): made-up courses. */
const copy = (over) => ({ routineSem: "Fall-2026", routine: [{ id: "a", code: "CSE101" }], attendance: {}, marks: {}, history: { "Spring-2027": [{ code: "CSE202" }] }, semStore: {}, ...over });

test("a device that opens a semester for the first time doesn't wipe what the phone recorded in it", () => {
  const laptop = copy(), snap = snapshot(laptop);
  Object.assign(laptop, { history: { "Fall-2026": [{ code: "CSE101" }] }, routineSem: "Spring-2027", routine: [{ id: "x", code: "CSE202" }], semStore: { "Fall-2026": { attendance: {}, marks: {} } } });
  stamp(laptop, snap, 9000); // much later than the phone's edits
  const phone = copy({ routineSem: "Spring-2027", routine: [{ id: "p", code: "CSE202" }], attendance: { CSE202: { held: 4 } }, marks: { CSE202: { quiz: 8 } }, history: {}, _t: { attendance: 500, marks: 500, "attendance@Spring-2027": 500, "marks@Spring-2027": 500 } });
  const m = merge(laptop, phone).state;
  assert.deepEqual([m.attendance, m.marks], [{ CSE202: { held: 4 } }, { CSE202: { quiz: 8 } }]);
  assert.equal(m.history["Fall-2026"][0].code, "CSE101");
});

test("attendance stays with its semester when two devices show different ones", () => {
  const start = copy({ semStore: { "Spring-2027": { attendance: { CSE202: { held: 1 } }, marks: {} } } });
  const a = structuredClone(start), b = structuredClone(start), as = snapshot(a), bs = snapshot(b);
  Object.assign(b, { history: { "Fall-2026": [{ code: "CSE101" }] }, routineSem: "Spring-2027", routine: [{ id: "q", code: "CSE202" }], attendance: { CSE202: { held: 1 } }, semStore: { "Fall-2026": { attendance: {}, marks: {} } } });
  stamp(b, bs, 1000);
  a.attendance = { CSE101: { held: 7 } }; stamp(a, as, 2000);
  for (const m of [merge(a, b).state, merge(b, a).state]) {
    assert.equal(m.routineSem, "Spring-2027");
    assert.deepEqual([m.routine[0].code, m.attendance], ["CSE202", { CSE202: { held: 1 } }]);
    assert.deepEqual(m.semStore["Fall-2026"].attendance, { CSE101: { held: 7 } });
  }
});

test("a copy saved by an older version still merges by its field times", () => {
  const old = copy({ attendance: { CSE101: { held: 3 } }, _t: { attendance: 50 } }), now = copy({ attendance: { CSE101: { held: 2 } }, _t: { "attendance@Fall-2026": 20 } });
  assert.deepEqual(merge(now, old).state.attendance, { CSE101: { held: 3 } });
});
