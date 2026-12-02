import { test } from "node:test";
import assert from "node:assert/strict";
import { slotFor, personalAdvising, programOf } from "../src/advising.ts";

const hm = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

test("credit bands map to the notice's dates and times", () => {
  assert.equal(hm(slotFor(120, "CSE")!.start), "30 Nov, 18:00");
  assert.equal(hm(slotFor(110, "CSE")!.start), "30 Nov, 19:00");
  assert.equal(hm(slotFor(71.5, "BBA")!.start), "01 Dec, 21:00");
  assert.equal(hm(slotFor(71, "BBA")!.start), "01 Dec, 22:00");
  assert.equal(hm(slotFor(32, "CSE")!.start), "03 Dec, 22:00");
  assert.equal(hm(slotFor(12, "ENG")!.start), "04 Dec, 14:30");
});

test("under 11.5 credits the program decides the time", () => {
  assert.equal(hm(slotFor(7.5, "CSE")!.start), "04 Dec, 16:00");
  assert.equal(hm(slotFor(7.5, "B.Pharm")!.start), "04 Dec, 17:00");
  assert.equal(hm(slotFor(0, "DSA")!.start), "05 Dec, 09:00");
  assert.equal(slotFor(0, "B.Pharm"), null);
  assert.equal(hm(slotFor(0, "Graduate")!.end), "05 Dec, 20:00");
});

test("low CGPA means advising in person", () => {
  assert.ok(personalAdvising(2.3, "CSE", false));
  assert.equal(personalAdvising(2.3, "CSE", true), null);
  assert.equal(personalAdvising(0, "CSE", false), null);
  assert.ok(personalAdvising(2.6, "Graduate", false));
});

test("program guess from department prefix", () => {
  assert.equal(programOf("MAT"), "Math");
  assert.equal(programOf("bus"), "BBA");
  assert.equal(programOf("EEE"), "EEE");
});
