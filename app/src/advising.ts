/* Online advising slots for Spring 2027 (EWU notice): which date and time a student may advise, from credits completed
   and program. Pure data + lookup, no DOM. Times are Dhaka time (UTC+6). Update SEM and the tables each semester. */

export const SEM = "Spring 2027";

export type Slot = { start: Date; end: Date; note?: string };

const at = (day: string, hm: string): Date => new Date(`${day}T${hm}:00+06:00`);
const slot = (day: string, s: string, e: string, note?: string): Slot => ({ start: at(day, s), end: at(day, e), ...(note ? { note } : {}) });

// Lowest credits of each band (inclusive), newest band first. "110.5 & above", "105.5-110", …
const UG: [number, string, string, string][] = [
  [110.5, "2026-11-30", "18:00", "18:50"], [105.5, "2026-11-30", "19:00", "19:50"], [100.5, "2026-11-30", "20:00", "20:50"],
  [95.5, "2026-11-30", "21:00", "21:50"], [90.5, "2026-11-30", "22:00", "23:00"],
  [85.5, "2026-12-01", "18:00", "18:50"], [80.5, "2026-12-01", "19:00", "19:50"], [75.5, "2026-12-01", "20:00", "20:50"],
  [71.5, "2026-12-01", "21:00", "21:50"], [66.5, "2026-12-01", "22:00", "23:00"],
  [62.5, "2026-12-02", "18:00", "18:50"], [58.5, "2026-12-02", "19:00", "19:50"], [55.5, "2026-12-02", "20:00", "20:50"],
  [50.5, "2026-12-02", "21:00", "21:50"], [46.5, "2026-12-02", "22:00", "23:00"],
  [42.5, "2026-12-03", "18:00", "18:50"], [38.5, "2026-12-03", "19:00", "19:50"], [35.5, "2026-12-03", "20:00", "20:50"],
  [33.5, "2026-12-03", "21:00", "21:50"], [30.5, "2026-12-03", "22:00", "23:00"],
  [25.5, "2026-12-04", "09:00", "09:50"], [20.5, "2026-12-04", "10:00", "10:50"], [15.5, "2026-12-04", "11:00", "11:50"],
  [11.5, "2026-12-04", "14:30", "15:50"],
];

// Program groups as the notice names them; under 11.5 credits the time depends on the group.
export const PROGRAMS = ["CSE", "ICE", "CE", "EEE", "DSA", "GEB", "Math", "B.Pharm", "BBA", "ECO", "ENG", "IS", "LL.B", "SOC", "PPHS", "Graduate"] as const;
export type Program = (typeof PROGRAMS)[number];

const LOW: [Program[], string, string, string][] = [ // 0.5–11 credits
  [["CSE", "ICE"], "2026-12-04", "16:00", "16:50"],
  [["CE", "DSA", "EEE", "GEB", "Math", "B.Pharm"], "2026-12-04", "17:00", "17:50"],
  [["BBA", "ECO"], "2026-12-04", "18:00", "18:50"],
  [["ENG", "IS", "LL.B", "SOC", "PPHS"], "2026-12-04", "19:00", "19:50"],
];
const ZERO: [Program[], string, string, string][] = [ // 0 credits (new students)
  [["BBA", "ECO"], "2026-12-04", "20:00", "20:50"],
  [["ENG", "IS", "LL.B", "SOC", "PPHS"], "2026-12-04", "21:00", "21:50"],
  [["CSE", "ICE", "EEE", "CE"], "2026-12-04", "22:00", "23:00"],
  [["DSA", "Math", "GEB"], "2026-12-05", "09:00", "09:50"],
];

/** The advising slot for credits completed and program, or null when the notice doesn't list one (e.g. B.Pharm, 0 credits). */
export function slotFor(credits: number, program: Program): Slot | null {
  if (program === "Graduate") return slot("2026-12-05", "10:00", "20:00");
  const c = Number(credits) || 0;
  const band = UG.find(([min]) => c >= min);
  if (band) return slot(band[1], band[2], band[3]);
  const row = (c > 0 ? LOW : ZERO).find(([g]) => g.includes(program));
  return row ? slot(row[1], row[2], row[3]) : null;
}

/** Students under this CGPA must meet their advisor in person on 29 November instead. */
export function personalAdvising(cgpa: number, program: Program, admittedBeforeFall2023: boolean): Slot | null {
  if (!(cgpa > 0)) return null;
  if (program === "Graduate") return cgpa <= 2.65 ? slot("2026-11-29", "17:00", "19:00", "Meet your advisor in person") : null;
  return cgpa <= (admittedBeforeFall2023 ? 2.15 : 2.4) ? slot("2026-11-29", "09:00", "16:00", "Meet your advisor in person") : null;
}

/** Best guess of the notice's program group from a department or course prefix ("CSE", "MAT", "BUS"…). */
export function programOf(dept: string): Program {
  const d = String(dept || "").toUpperCase().replace(/[^A-Z]/g, "");
  const map: Record<string, Program> = { MAT: "Math", MATH: "Math", PHR: "B.Pharm", PHARM: "B.Pharm", BPHARM: "B.Pharm", BUS: "BBA", BBA: "BBA", LAW: "LL.B", LLB: "LL.B", ECO: "ECO", ECON: "ECO", PHE: "PPHS" };
  return map[d] || (PROGRAMS as readonly string[]).find((p) => p.toUpperCase() === d) as Program || "CSE";
}
