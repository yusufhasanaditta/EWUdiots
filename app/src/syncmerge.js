/* Merging one account's data between devices (phone app, web, desktop).
   Every top-level part of the state (profile, grades, tasks…) carries the time it was last edited on a device, in
   state._t. When two copies meet, each part comes from whichever side edited it last, so a stale device can no longer
   overwrite a newer edit made elsewhere just because it saved something unrelated.
   Classes, attendance and marks are timed per semester ("attendance@Fall-2026"): two devices can show different
   semesters, and putting another semester on screen isn't an edit. Pure: unit-tested. */
export const META = new Set(["updatedAt", "syncedAt", "lastSync", "theme", "_t"]);
const json = (v) => JSON.stringify(v === undefined ? null : v);

const PER_SEM = new Set(["routine", "attendance", "marks", "history", "semStore"]);
const bare = (rows) => (rows || []).map(({ id: _id, ...r }) => r); // row ids are made up per device
/* A copy's per-semester parts: "routine@Fall-2026" → its rows. The semester on screen lives in the top-level fields,
   the others in history and semStore. */
function semParts(state, on = state.routineSem || "") {
  const out = {};
  for (const [sem, rows] of Object.entries(state.history || {})) if (sem !== on) out[`routine@${sem}`] = bare(rows);
  for (const [sem, kept] of Object.entries(state.semStore || {})) if (sem !== on) for (const k of ["attendance", "marks"]) out[`${k}@${sem}`] = kept?.[k] || {};
  if ("routine" in state) out[`routine@${on}`] = bare(state.routine);
  for (const k of ["attendance", "marks"]) if (k in state) out[`${k}@${on}`] = state[k] || {};
  return out;
}
/* When a semester part was edited; copies saved before v2.46 only timed the field it lived in. */
function timeOf(t, key, on) {
  if (key in t) return t[key];
  const [part, sem] = key.split("@");
  return t[sem === on ? part : part === "routine" ? "history" : "semStore"] || 0;
}

/* What each part looked like when last saved or synced (to spot real edits). */
export function snapshot(state) {
  const snap = {};
  for (const k of Object.keys(state)) if (!META.has(k)) snap[k] = json(state[k]);
  for (const [k, v] of Object.entries(semParts(state))) snap[k] = json(v);
  return snap;
}

/* Record edit times for the parts that changed since `snap` (updated in place). Returns the changed part names. */
export function stamp(state, snap, now = Date.now()) {
  const changed = [];
  state._t = state._t || {};
  for (const k of Object.keys(state)) {
    if (META.has(k)) continue;
    const j = json(state[k]);
    if (snap[k] !== j) { snap[k] = j; state._t[k] = now; changed.push(k); }
  }
  for (const [k, v] of Object.entries(semParts(state))) {
    const j = json(v);
    if (snap[k] === j) continue;
    // A semester opened here for the first time starts empty: that must never beat what another device has for it.
    state._t[k] = !(k in snap) && (j === "{}" || j === "[]") ? 0 : now; snap[k] = j;
  }
  return changed;
}

/* Combine this device's copy with the account's copy. On a tie (parts never edited since this sync format existed),
   the account's copy wins. fromRemote: something came from the account; keepLocal: the account needs our parts. */
export function merge(local, remote) {
  const lt = local._t || {}, rt = remote._t || {}, out = { ...local }, t = { ...lt };
  let fromRemote = false, keepLocal = false;
  const take = (k, a, b, L, R) => {
    const same = json(L[k]) === json(R[k]), useRemote = !(k in R) ? false : !(k in L) ? true : b >= a;
    if (useRemote) { if (!same) fromRemote = true; if (b) t[k] = b; else delete t[k]; } else if (!same) keepLocal = true;
    return useRemote;
  };
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)].filter((k) => !META.has(k) && !PER_SEM.has(k)));
  for (const k of keys) if (take(k, lt[k] || 0, rt[k] || 0, local, remote)) out[k] = remote[k];

  const on = out.routineSem || "", lOn = local.routineSem || on, rOn = remote.routineSem || on, L = semParts(local, lOn), R = semParts(remote, rOn);
  for (const k of new Set([...Object.keys(L), ...Object.keys(R)])) {
    const a = timeOf(lt, k, lOn), b = timeOf(rt, k, rOn), won = take(k, a, b, L, R), v = won ? R[k] : L[k], time = won ? b : a, [part, sem] = k.split("@");
    t[k] = time;
    if (sem === on) {
      const src = won ? (rOn === on ? remote : null) : lOn === on ? local : null; // same rows, so keep the ids they have
      out[part] = part === "routine" ? src?.routine || v.map((r, i) => ({ ...r, id: `${r.code}-${i}` })) : v;
    } else if (part === "routine") out.history = { ...out.history, [sem]: v };
    else out.semStore = { ...out.semStore, [sem]: { ...out.semStore?.[sem], [part]: v } };
  }
  if (out.semStore?.[on]) { out.semStore = { ...out.semStore }; delete out.semStore[on]; }
  for (const k of PER_SEM) if (lt[k] || rt[k]) t[k] = Math.max(lt[k] || 0, rt[k] || 0); // for devices still on an older version
  out._t = t;
  return { state: out, fromRemote, keepLocal };
}
