/* Advising Assist: after the student signs in to the EWU portal on their phone (they answer EWU's check themselves),
   add the sections pinned in the Advising Planner the way the portal's own Advising page does, with their own session,
   then read their selected courses back to show what really got added. Pure logic plus two page scripts.
   Portal flow (portal.ewubd.edu/Assets/js/AngularJs/AdvisingStudentController.js):
     GET  /api/Advising/CheckFlowChartOpenStatusNew  → { IsSuccess, Result: "1" open | "2"/"3" add date over | other: F grades first }
     Session is the login cookie only; 401 or islogout means signed out. Rows: one per time slot, SectionId + SectionName (number).
     GET  /api/Advising/GetAllRoutine (Recommended), GetFGradeList, GetDDplusGradeList, GetRetakableGradeList → section rows
     GET  /api/Advising/CheckMultipleLoggedIn → "1" when this is the only session
     POST /api/Advising/AddStudentAdvising { SectionId, RulesByPass: 0, isUndo, isWarningCourse: 0 } → { IsSuccess, Message, isWarningCourse }
     GET  /api/Advising/GetAdvisingData → selected courses
   Admins switch it on or off (site_settings "autoadvise".on) and choose who may use it (auto_advise_access). */

export type Pick = { code: string; sec: string };
export type Row = Record<string, unknown>;
export type Req = Pick & { body: { SectionId: unknown; RulesByPass: 0; isUndo: unknown; isWarningCourse: 0 } };
export type AddResult = Pick & { ok: boolean; msg: string; warning?: boolean };

const norm = (s: unknown): string => String(s ?? "").toUpperCase().replace(/\s+/g, "");
const secNo = (s: unknown): string => String(s ?? "").trim().replace(/^0+(?=\d)/, "");

/** Planned courses with a pinned section, in planner order; the others need a section picked first. */
export function planPicks(courses: string[], pins: Record<string, string | number>): { picks: Pick[]; unpinned: string[] } {
  const picks: Pick[] = [], unpinned: string[] = [];
  for (const code of courses || []) {
    const sec = pins?.[code];
    if (sec === undefined || sec === null || sec === "") unpinned.push(code); else picks.push({ code, sec: String(sec) });
  }
  return { picks, unpinned };
}

/** Why it can't run, or "" when the admins' master switch is on. */
export const cfgProblem = (cfg: { on?: boolean } | null | undefined): string => (cfg?.on ? "" : "Advising Assist is switched off right now.");

/** The portal row for a pick: same course code and section number. */
export const findRow = (rows: Row[], p: Pick): Row | undefined => rows.find((r) => norm(r.CourseCode) === norm(p.code) && secNo(r.SectionName) === secNo(p.sec));

/** The section id the Add button sends: the field named on the live page, else the usual names. */
export const sectionId = (row: Row, field = ""): unknown => [field, "SectionId", "Id", "CourseSectionId"].map((f) => (f ? row[f] : undefined)).find((v) => v !== undefined && v !== null && v !== "");

/** One add request per pick the portal lists; picks it doesn't list (or without an id) are returned apart. */
export function buildRequests(picks: Pick[], rows: Row[], field = "", undo: unknown = 0): { reqs: Req[]; notFound: Pick[] } {
  const reqs: Req[] = [], notFound: Pick[] = [];
  for (const p of picks) {
    const row = findRow(rows, p), id = row && sectionId(row, field);
    if (id === undefined) notFound.push(p); else reqs.push({ ...p, body: { SectionId: id, RulesByPass: 0, isUndo: undo, isWarningCourse: 0 } });
  }
  return { reqs, notFound };
}

/** Which picks are in the selected list read back. A row with no section number counts by course code. */
export function confirmed(picks: Pick[], advised: Pick[]): { done: Pick[]; missing: Pick[] } {
  const ok = (p: Pick) => advised.some((a) => norm(a.code) === norm(p.code) && (!secNo(a.sec) || secNo(a.sec) === secNo(p.sec)));
  return { done: picks.filter(ok), missing: picks.filter((p) => !ok(p)) };
}

/** Field name and undo flag from the Advising page's Add button: ng-click="AddFlowChartSubject(item.SectionId, 0)". */
export function addButtonArgs(html: string): { field: string; undo: unknown } {
  const m = String(html || "").match(/AddFlowChartSubject\(\s*[\w$]+\.([\w$]+)\s*(?:,\s*([\w$."']+))?\s*\)/);
  const u = m?.[2] ?? "0";
  return { field: m?.[1] || "", undo: /^\d+$/.test(u) ? Number(u) : /^(true|false)$/.test(u) ? u === "true" : 0 };
}

const SIGNED_OUT = "The portal signed you out. Sign in again and try once more.";

/* Page script 1: is advising open for this student, the Add button's arguments, and the section rows for these courses. */
export const rowsScript = (codes: string[]): string => `(() => { window.__ewud = null; (async () => {
  const OUT = ${JSON.stringify(SIGNED_OUT)}, want = new Set(${JSON.stringify(codes.map(norm))}), N = (s) => String(s == null ? "" : s).toUpperCase().replace(/\\s+/g, "");
  const get = async (u) => { const r = await fetch(u, { credentials: "include", headers: { Accept: "application/json, text/plain, */*" } }); if (r.status === 401) throw new Error(OUT); if (!r.ok) throw new Error("The portal didn't answer (" + r.status + ")"); return r.json(); };
  const st = await get("/api/Advising/CheckFlowChartOpenStatusNew");
  const open = st && st.IsSuccess ? String(st.Result) : "";
  if (open !== "1") { window.__ewud = JSON.stringify({ closed: open === "2" || open === "3" ? "The last date to add courses is over." : st && !st.IsSuccess ? String(st.Message || "Advising isn't open for you right now.") : open ? "The portal asks you to take your F grade courses first." : "Advising isn't open for you right now." }); return; }
  const html = await (await fetch("/Home/Advising", { credentials: "include" })).text().catch(() => "");
  const m = html.match(/AddFlowChartSubject\\([^)]*\\)/);
  const lists = await Promise.all(["GetAllRoutine", "GetFGradeList", "GetDDplusGradeList", "GetRetakableGradeList"].map((u) => get("/api/Advising/" + u).catch(() => [])));
  const rows = [].concat(...lists.map((l) => (Array.isArray(l) ? l : []))).filter((c) => c && want.has(N(c.CourseCode)));
  window.__ewud = JSON.stringify({ rows, button: m ? m[0] : "" });
})().catch((e) => { window.__ewud = JSON.stringify({ error: String(e.message || e) }); }); return "started"; })()`;

/* Page script 2: add each section one at a time, exactly as the portal's Add button does, then read the selected list. */
export const sendScript = (reqs: Req[]): string => `(() => { window.__ewud = null; (async () => {
  const reqs = ${JSON.stringify(reqs)}, out = { added: [], advised: [] };
  const clean = (t) => String(t == null ? "" : t).replace(/<[^>]*>/g, " ").replace(/\\s+/g, " ").trim().slice(0, 200);
  const hdr = { Accept: "application/json, text/plain, */*", "Content-Type": "application/json;charset=utf-8" };
  for (const q of reqs) {
    try {
      const c = await fetch("/api/Advising/CheckMultipleLoggedIn", { credentials: "include", headers: hdr });
      if (c.status === 401) { out.error = ${JSON.stringify(SIGNED_OUT)}; break; }
      const one = await c.json().catch(() => "");
      if (String(one) !== "1") { out.error = "The portal is open somewhere else too. Sign out there and try again."; break; }
      const r = await fetch("/api/Advising/AddStudentAdvising", { method: "POST", credentials: "include", headers: hdr, body: JSON.stringify(q.body) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 || d.islogout) { out.error = ${JSON.stringify(SIGNED_OUT)}; break; }
      const warn = !d.IsSuccess && String(d.isWarningCourse) === "1";
      out.added.push({ code: q.code, sec: q.sec, ok: !!d.IsSuccess, warning: warn, msg: warn ? "This course has a mandatory field trip. Add it on the portal yourself to confirm." : clean(d.Message) || (r.ok ? "" : "The portal answered " + r.status) });
    } catch (e) { out.added.push({ code: q.code, sec: q.sec, ok: false, msg: clean(e.message || e) }); }
  }
  const a = await (await fetch("/api/Advising/GetAdvisingData", { credentials: "include", headers: hdr })).json().catch(() => []);
  out.advised = (Array.isArray(a) ? a : []).filter((c) => c && c.CourseCode).map((c) => ({ code: String(c.CourseCode), sec: String(c.SectionName == null ? "" : c.SectionName) }));
  window.__ewud = JSON.stringify(out);
})().catch((e) => { window.__ewud = JSON.stringify({ added: [], advised: [], error: String(e.message || e) }); }); return "started"; })()`;

/** Run the whole thing on a signed-in PortalSync bridge. */
export async function runAssist(bridge: { exec: (o: Record<string, unknown>) => Promise<{ result?: string }> }, picks: Pick[]) {
  const run = async (script: string) => JSON.parse((await bridge.exec({ script, waitJs: "window.__ewud ? 'yes' : 'no'", result: "window.__ewud || ''", timeout: 60000 })).result || "{}");
  const got = await run(rowsScript(picks.map((p) => p.code)));
  if (got.error || got.closed) throw new Error(got.closed || got.error);
  const { field, undo } = addButtonArgs(got.button);
  const { reqs, notFound } = buildRequests(picks, got.rows || [], field, undo);
  const sent = reqs.length ? await run(sendScript(reqs)) : { added: [], advised: [] };
  if (sent.error && !sent.added?.length) throw new Error(sent.error);
  return { added: (sent.added || []) as AddResult[], notFound, stopped: sent.error || "", ...confirmed(picks, sent.advised || []) };
}
