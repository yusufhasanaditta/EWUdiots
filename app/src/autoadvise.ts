/* Advising Assist: after the student signs in to the EWU portal on their phone (they answer EWU's check themselves),
   add the sections pinned in the Advising Planner to their advising with their own portal session, then read their
   advised list back to show what really got added. Pure logic plus the two scripts that run inside the portal page.
   The portal's "add course" request is set by admins (site_settings key "autoadvise"): { on, path, body }; "{Field}"
   in the path or a body value is taken from that section's row in the portal's GetAllRoutine list. */

export type Pick = { code: string; sec: string };
export type AdviseCfg = { on?: boolean; path?: string; body?: Record<string, unknown> };
export type Req = Pick & { url: string; body: unknown };
export type AddResult = Pick & { ok: boolean; status: number; msg: string };
export type Row = Record<string, unknown>;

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

// Only an advising endpoint that adds; never one that drops, deletes or withdraws.
const PATH_RE = /^\/api\/[A-Za-z]+\/[A-Za-z]+(\/(\{[A-Za-z]+\}|[A-Za-z0-9]+))*$/;
/** Why the admin's setting can't be used, or "" when it can. */
export function cfgProblem(cfg: AdviseCfg | null | undefined): string {
  if (!cfg?.on) return "Advising Assist is switched off right now.";
  if (!cfg.path || !PATH_RE.test(cfg.path) || /drop|delete|remove|withdraw/i.test(cfg.path)) return "Advising Assist isn't set up yet. Add your courses on the portal for now.";
  if (cfg.body !== undefined && (typeof cfg.body !== "object" || cfg.body === null || Array.isArray(cfg.body))) return "Advising Assist isn't set up yet. Add your courses on the portal for now.";
  return "";
}

/** "{Field}" → row[Field] (numbers stay numbers); anything else stays as written. */
export function fill(tpl: unknown, row: Row): unknown {
  if (typeof tpl === "string") { const m = tpl.match(/^\{([A-Za-z]+)\}$/); return m ? row[m[1]] ?? "" : tpl; }
  if (Array.isArray(tpl)) return tpl.map((x) => fill(x, row));
  if (tpl && typeof tpl === "object") return Object.fromEntries(Object.entries(tpl).map(([k, v]) => [k, fill(v, row)]));
  return tpl;
}
export const fillPath = (path: string, row: Row): string => path.replace(/\{([A-Za-z]+)\}/g, (_, f: string) => encodeURIComponent(String(row[f] ?? "")));

/** The portal row for a pick: same course code and section number. */
export const findRow = (rows: Row[], p: Pick): Row | undefined => rows.find((r) => norm(r.CourseCode) === norm(p.code) && secNo(r.SectionName) === secNo(p.sec));

/** One request per pick whose section the portal lists. */
export function buildRequests(picks: Pick[], rows: Row[], cfg: AdviseCfg): { reqs: Req[]; notFound: Pick[] } {
  const reqs: Req[] = [], notFound: Pick[] = [];
  for (const p of picks) {
    const row = findRow(rows, p);
    if (row) reqs.push({ ...p, url: fillPath(String(cfg.path), row), body: fill(cfg.body || {}, row) }); else notFound.push(p);
  }
  return { reqs, notFound };
}

/** Which picks are in the advised list the portal returns afterwards. */
export function confirmed(picks: Pick[], advised: Pick[]): { done: Pick[]; missing: Pick[] } {
  const key = (p: Pick) => `${norm(p.code)}|${secNo(p.sec)}`, has = new Set(advised.map(key));
  return { done: picks.filter((p) => has.has(key(p))), missing: picks.filter((p) => !has.has(key(p))) };
}

/* Page script 1: the portal's section rows for these courses only, and the semester they belong to. */
export const rowsScript = (codes: string[]): string => `(() => { window.__ewud = null; (async () => {
  const want = new Set(${JSON.stringify(codes.map(norm))}), N = (s) => String(s == null ? "" : s).toUpperCase().replace(/\\s+/g, "");
  const r = await fetch("/api/Advising/GetAllRoutine", { credentials: "include", headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("The portal's course list didn't open (" + r.status + ")");
  const all = await r.json(), rows = (Array.isArray(all) ? all : []).filter((c) => c && want.has(N(c.CourseCode)));
  let sem = ((Array.isArray(all) ? all : []).find((c) => c && c.SemesterId) || {}).SemesterId || "";
  if (!sem) { const s = await (await fetch("/api/utility/GetSemesterForDropDown", { credentials: "include" })).json().catch(() => []);
    sem = ((Array.isArray(s) ? s : []).filter((x) => x && x.SemesterId).sort((a, b) => String(b.StartingDate || "").localeCompare(String(a.StartingDate || "")))[0] || {}).SemesterId || ""; }
  window.__ewud = JSON.stringify({ rows, sem });
})().catch((e) => { window.__ewud = JSON.stringify({ error: String(e.message || e) }); }); return "started"; })()`;

/* Page script 2: send each add request one at a time (same portal only), then read the advised list back. */
export const sendScript = (reqs: Req[], sem: string | number): string => `(() => { window.__ewud = null; (async () => {
  const reqs = ${JSON.stringify(reqs)}, sem = ${JSON.stringify(String(sem || ""))};
  const tok = (document.querySelector("input[name=__RequestVerificationToken]") || {}).value;
  const hdr = Object.assign({ Accept: "application/json", "Content-Type": "application/json" }, tok ? { RequestVerificationToken: tok } : {});
  const out = { added: [], advised: [] };
  for (const q of reqs) {
    try {
      const r = await fetch(q.url, { method: "POST", credentials: "include", headers: hdr, body: JSON.stringify(q.body) });
      const t = (await r.text()).replace(/<[^>]*>/g, " ").replace(/\\s+/g, " ").trim().slice(0, 160);
      out.added.push({ code: q.code, sec: q.sec, ok: r.ok, status: r.status, msg: t });
    } catch (e) { out.added.push({ code: q.code, sec: q.sec, ok: false, status: 0, msg: String(e.message || e).slice(0, 160) }); }
  }
  if (sem) { const a = await (await fetch("/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/" + encodeURIComponent(sem), { credentials: "include" })).json().catch(() => []);
    out.advised = (Array.isArray(a) ? a : []).filter((c) => c && c.CourseCode && !/^yes$/i.test(String(c.DropStatus || ""))).map((c) => ({ code: String(c.CourseCode), sec: String(c.SectionName == null ? "" : c.SectionName) })); }
  window.__ewud = JSON.stringify(out);
})().catch((e) => { window.__ewud = JSON.stringify({ added: [], advised: [], error: String(e.message || e) }); }); return "started"; })()`;

/** Run the whole thing on a signed-in PortalSync bridge. */
export async function runAssist(bridge: { exec: (o: Record<string, unknown>) => Promise<{ result?: string }> }, picks: Pick[], cfg: AdviseCfg) {
  const run = async (script: string) => JSON.parse((await bridge.exec({ script, waitJs: "window.__ewud ? 'yes' : 'no'", result: "window.__ewud || ''", timeout: 60000 })).result || "{}");
  const got = await run(rowsScript(picks.map((p) => p.code)));
  if (got.error) throw new Error(got.error);
  const { reqs, notFound } = buildRequests(picks, got.rows || [], cfg);
  const sent = reqs.length ? await run(sendScript(reqs, got.sem)) : { added: [], advised: [] };
  if (sent.error) throw new Error(sent.error);
  return { added: sent.added as AddResult[], notFound, ...confirmed(picks, sent.advised || []) };
}
