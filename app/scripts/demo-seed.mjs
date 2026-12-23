/* Made-up portal data on top of the demo account, for screenshots and the UX audit (runs inside the page): gives the
   sync card, ledger, attendance and next semester something to show. Never real student data. */
export function seed(opts = {}) {
  const K = "ewudiots.v2", s = JSON.parse(localStorage.getItem(K)), at = new Date(Date.now() - 2 * 864e5).toISOString(), sem = s.routineSem;
  const day = (n, x) => ({ date: new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), p: x });
  Object.assign(s, { lastImport: at, syncAt: { schedule: at, attendance: at, fees: at }, syncLog: { at, first: false, changes: [{ part: "fees", tone: "orange", text: "New bill: ৳87,700 by 11 Oct", href: "#/fees" }, { part: "attendance", tone: "red", text: "CSE209: 1 more absence (8/12)", href: "#/attendance" }, { part: "schedule", tone: "orange", text: "Room changed: CSE207 (AB2-704)", href: "#/routine" }] },
    history: { [sem]: s.routine, "Spring-2027": s.routine.map((r) => ({ ...r, sec: "2" })) }, seatRadar: [{ code: "CSE246", sec: "1", sem: "", lastSeats: 0 }],
    portalAtt: { at, sems: [{ sem, courses: ["CSE207", "CSE209"].map((code, i) => ({ code, title: "Sample course", sec: "1", total: 12, present: 11 - 3 * i, absent: 1 + 3 * i, pct: i ? 67 : 92, days: [day(2, true), day(4, !i)] })) }] },
    ledger: { at, semesters: [{ sem: "Summer-2026", billed: 80000, paid: 70000, waiver: 10000 }, { sem, billed: 87700, paid: 20000, waiver: 0 }], billed: 167700, paid: 90000, waiver: 10000, due: 67700, balance: 67700, currentDue: null, firstInstallment: "", entries: [], source: "api" } });
  s.settings.travelMin = 45; s.settings.lang = opts.lang || "en"; if (opts.theme) s.theme = opts.theme; localStorage.setItem(K, JSON.stringify(s));
}
/* Pretend it's another moment: every Date is shifted by `off` ms (runs before the app loads). */
export function fakeNow(off) {
  const D = Date;
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } };
}
