import { test } from "node:test";
import assert from "node:assert/strict";
import { isoDay, semName, matrixDays, attCourse, attendanceFrom, attendanceRoom, marksFromPortal, ledgerFrom, offeredCourses } from "../src/portaldata.ts";

test("isoDay reads the portal's date shapes", () => {
  assert.equal(isoDay("2026-09-08T00:00:00"), "2026-09-08");
  assert.equal(isoDay("08/09/2026"), "2026-09-08");
  assert.equal(isoDay("8-Sep-2026"), "2026-09-08");
  assert.equal(isoDay("Sep 8, 2026"), "2026-09-08");
  assert.equal(isoDay("/Date(1788804000000)/"), "2026-09-08");
  assert.equal(isoDay({ ClassDate: "2026-10-01T00:00:00" }), "2026-10-01");
  assert.equal(isoDay("not a date"), "");
});

test("semName gives the app's semester names", () => {
  assert.equal(semName("Fall 2026"), "Fall-2026");
  assert.equal(semName("SPRING-2027"), "Spring-2027");
});

test("matrixDays lines cells up with dates, in any of the shapes the portal may send", () => {
  assert.deepEqual(matrixDays({ Dates: ["2026-09-10", "2026-09-08", "2026-09-15"], Cells: [false, true, null] }),
    [{ date: "2026-09-08", p: true }, { date: "2026-09-10", p: false }, { date: "2026-09-15", p: null }]);
  assert.deepEqual(matrixDays({ Dates: ["2026-09-08"], Cells: [[{ Status: true }]] }), [{ date: "2026-09-08", p: true }]);
  assert.deepEqual(matrixDays({ Cells: [{ AttendanceDate: "2026-09-08", IsPresent: "P" }] }), [{ date: "2026-09-08", p: true }]);
  assert.deepEqual(matrixDays(null), []);
});

test("attCourse takes the portal's totals, else works them out from the days", () => {
  const row = { CourseCode: "CHE109", CourseName: "Engineering Chemistry-I", SectionName: 6, TotalClasses: 35, PresentCount: 31, AbsentCount: 4, AttendancePercentage: 88.57 };
  assert.deepEqual({ ...attCourse(row), days: undefined }, { code: "CHE109", title: "Engineering Chemistry-I", sec: "6", total: 35, present: 31, absent: 4, pct: 88.57, days: undefined });
  const m = { Dates: ["2026-09-08", "2026-09-10", "2026-09-15", "2026-09-17"], Cells: [true, true, false, true] };
  const c = attCourse({ CourseCode: "mat 102" }, m)!;
  assert.deepEqual([c.code, c.total, c.present, c.absent, c.pct], ["MAT102", 4, 3, 1, 75]);
  assert.equal(attCourse({ Title: "no code" }), null);
});

test("attendanceFrom keeps semesters with courses, courses sorted by code", () => {
  const out = attendanceFrom([{ name: "Fall 2026", courses: [{ CourseCode: "MAT102", TotalClasses: 22, PresentCount: 20 }, { CourseCode: "CHE109", TotalClasses: 35, PresentCount: 31 }] }, { name: "Summer 2026", courses: [] }, "junk"]);
  assert.equal(out.length, 1);
  assert.equal(out[0].sem, "Fall-2026");
  assert.deepEqual(out[0].courses.map((c) => [c.code, c.absent]), [["CHE109", 4], ["MAT102", 2]]);
});

test("attendanceRoom: classes you can miss, or must attend to get back to the minimum", () => {
  assert.deepEqual(attendanceRoom(31, 35, 70), { canMiss: 9, needAttend: 0 }); // 31/44 = 70.5%
  assert.deepEqual(attendanceRoom(7, 10, 70), { canMiss: 0, needAttend: 0 });
  assert.deepEqual(attendanceRoom(6, 10, 70), { canMiss: 0, needAttend: 4 }); // 10/14 = 71.4%
  assert.deepEqual(attendanceRoom(0, 0, 70), { canMiss: 0, needAttend: 0 });
});

test("marksFromPortal fills present/absent per class, keeps cancelled, skips holidays and unmarked days", () => {
  const sessions = [{ key: "2026-09-08|08:30", date: "2026-09-08" }, { key: "2026-09-10|08:30", date: "2026-09-10" }, { key: "2026-09-12|08:30", date: "2026-09-12", off: "Holiday" },
    { key: "2026-09-15|08:30", date: "2026-09-15" }, { key: "2026-09-15|13:30", date: "2026-09-15" }, { key: "2026-09-17|08:30", date: "2026-09-17" }];
  const days = [{ date: "2026-09-08", p: true }, { date: "2026-09-10", p: false }, { date: "2026-09-12", p: true }, { date: "2026-09-15", p: true }, { date: "2026-09-15", p: false }, { date: "2026-09-17", p: null }];
  assert.deepEqual(marksFromPortal(sessions, days, { "2026-09-10|08:30": "c", "old|x": "p" }),
    { "2026-09-08|08:30": "p", "2026-09-10|08:30": "c", "2026-09-15|08:30": "p", "2026-09-15|13:30": "a", "old|x": "p" });
});

test("ledgerFrom splits payments from waivers and takes the portal's own due", () => {
  const rows = [
    { VoucherDate: "2026-09-01T00:00:00", SemesterName: "Fall 2026", VoucherType: "Bill", Particulars: "Tuition fee", Debit: "60,000.00", Credit: 0, StudentName: "x" },
    { VoucherDate: "2026-09-02T00:00:00", SemesterName: "Fall 2026", VoucherType: "Waiver", Particulars: "Merit scholarship", Debit: 0, Credit: "15,000.00" },
    { VoucherDate: "2026-09-20T00:00:00", SemesterName: "Fall 2026", VoucherType: "Money Receipt", Particulars: "Bank", Debit: 0, Credit: 25000 },
    { VoucherDate: "2026-01-05T00:00:00", SemesterName: "Spring 2026", VoucherType: "Bill", Debit: 50000, Credit: 0 },
    { VoucherDate: "2026-01-20T00:00:00", SemesterName: "Spring 2026", VoucherType: "Money Receipt", Debit: 0, Credit: 50000 }];
  const L = ledgerFrom(rows, { Balance: "20000.00", CurrentDue: "20000", FirstInstallmentDate: "2026-09-24T00:00:00" })!;
  assert.deepEqual(L.semesters, [{ sem: "Spring-2026", billed: 50000, paid: 50000, waiver: 0 }, { sem: "Fall-2026", billed: 60000, paid: 25000, waiver: 15000 }]);
  assert.deepEqual([L.due, L.balance, L.currentDue, L.firstInstallment], [20000, 20000, 20000, "2026-09-24"]);
  assert.equal(L.entries[0].date, "2026-09-20"); // newest first
  assert.equal(ledgerFrom([], null), null);
  assert.equal(ledgerFrom(rows.slice(0, 2), null)!.due, 45000); // no closing balance: billed − paid − waived
});

test("offeredCourses groups class times into sections with live seats", () => {
  const out = offeredCourses([
    { code: "CSE200", title: "Competitive Programming", sec: "12", days: "M", start: "13:30", end: "15:30", room: "436 (Competitive Programming Lab)", faculty: "ABC", lab: true, cr: 0, capacity: 35, enrolled: 28 },
    { code: "CSE110", title: "Object Oriented Programming", sec: "2", days: "MW", start: "10:10", end: "11:40", room: "AB2-703", faculty: "NSA", cr: 4.5, capacity: 40, enrolled: 40 },
    { code: "CSE110", title: "Object Oriented Programming", sec: "2", days: "R", start: "08:30", end: "10:30", room: "AB3-502 (Lab)", faculty: "NSA", lab: true, cr: 0, capacity: 40, enrolled: 40 },
    { code: "CSE110", sec: "2", days: "MW", start: "10:10", end: "11:40", room: "AB2-703", capacity: 40, enrolled: 40 },
    { code: "CSE110", sec: "1", days: "ST", start: "08:30", end: "10:00", room: "AB2-702", faculty: "NHR", cr: 4.5, capacity: 40, enrolled: 38 }]);
  assert.deepEqual(out.map((c) => [c.code, c.cr, c.sections.map((s) => [s.sec, s.taken, s.capacity, s.slots.length])]), [
    ["CSE110", 4.5, [["1", 38, 40, 1], ["2", 40, 40, 2]]],
    ["CSE200", 3, [["12", 28, 35, 1]]]]);
  assert.equal(out[0].title, "Object Oriented Programming");
});

test("ledgerFrom puts next semester's undated bill first", () => {
  const L = ledgerFrom([
    { Date: "", Semester: "Spring-2027", VoucherType: "Debit Note", Debit: 87700, Credit: 0 },
    { Date: "09/11/2026", Semester: "Fall-2026", VoucherType: "Credit Note", Debit: 0, Credit: 9750 },
    { Date: "22/09/2026", Semester: "Fall-2026", VoucherType: "Receipt", Debit: 0, Credit: 87700 }], { Balance: 77950 })!;
  assert.deepEqual(L.entries.map((e) => e.sem), ["Spring-2027", "Fall-2026", "Fall-2026"]);
  assert.deepEqual(L.semesters.find((s) => s.sem === "Fall-2026"), { sem: "Fall-2026", billed: 0, paid: 87700, waiver: 9750 });
  assert.equal(L.balance, 77950);
});
