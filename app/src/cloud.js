/* Supabase connection. The app is local-first: everything works offline and
   without an account; signing in adds backup/sync across devices and unlocks
   the shared features (faculty directory, reviews, vault, free rooms, course materials). */
import { createClient } from "@supabase/supabase-js";

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const enabled = Boolean(URL && KEY);
export const sb = enabled ? createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }) : null;

export const EWU_EMAIL = /^\d{4}-\d-\d{2}-\d{3}@std\.ewubd\.edu$/i;
const need = () => { if (!sb) throw new Error("Cloud features aren't configured in this build."); };
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

/* ---------- Auth: 6-digit code sent to the EWU student email ---------- */
export async function sendCode(email) {
  need();
  if (!EWU_EMAIL.test(email.trim())) throw new Error("Use your EWU student email, e.g. 2026-2-60-123@std.ewubd.edu");
  ok(await sb.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } }));
}
export async function verifyCode(email, token) {
  need();
  return ok(await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: token.trim(), type: "email" })).user;
}
/* ---------- Password accounts ----------
   Students sign up with their EWU student email (after scanning both sides of the ID card); alumni and faculty with
   any email. Every new account proves its email with a 6-digit code. Signing in afterwards is ID/email + password,
   and the session stays on the device until you log out. "Forgot password" emails a code to set a new one. */
export const STUDENT_ID = /^\d{4}-\d-\d{2}-\d{3}$/;
export const emailFor = (idOrEmail) => { const v = String(idOrEmail || "").trim().toLowerCase(); return STUDENT_ID.test(v) ? `${v}@std.ewubd.edu` : v; };
const friendly = (m) => /invalid login/i.test(m) ? "Wrong ID/email or password." : /signups? not allowed|user not found/i.test(m) ? "There's no account with that ID or email yet. Create one first." : /not confirmed/i.test(m) ? "Please verify your email first. We can send a new code." :
  /expired|invalid.*(otp|token)|token.*(expired|invalid)/i.test(m) ? "That code is wrong or expired." : /rate|seconds|too many/i.test(m) ? "Please wait a minute and try again." :
  /weak|at least|characters/i.test(m) ? "Use at least 8 characters with letters and numbers." : m;
const authOk = ({ data, error }) => { if (error) throw Object.assign(new Error(friendly(error.message)), { raw: error.message }); return data; };
export async function signUp({ email, password, role = "student", name = "" }) {
  need();
  email = emailFor(email);
  if (role === "student" && !EWU_EMAIL.test(email)) throw new Error("Students sign up with their EWU student email, e.g. 2026-2-60-123@std.ewubd.edu");
  const d = authOk(await sb.auth.signUp({ email, password, options: { data: { role, name: name.trim() } } }));
  // Supabase answers an existing, verified email with an empty identity list instead of an error.
  if (d.user && Array.isArray(d.user.identities) && !d.user.identities.length) throw Object.assign(new Error("An account with this email already exists. Sign in, or use Forgot password."), { exists: true });
  return email;
}
export async function verifySignup(email, token) {
  need();
  const r = await sb.auth.verifyOtp({ email: emailFor(email), token: token.trim(), type: "signup" });
  if (!r.error) return r.data.user;
  return authOk(await sb.auth.verifyOtp({ email: emailFor(email), token: token.trim(), type: "email" })).user;
}
export async function resendSignup(email) { need(); authOk(await sb.auth.resend({ type: "signup", email: emailFor(email) })); }
export async function signInPassword(idOrEmail, password) { need(); return authOk(await sb.auth.signInWithPassword({ email: emailFor(idOrEmail), password })).user; }
export async function forgotPassword(idOrEmail) { need(); authOk(await sb.auth.resetPasswordForEmail(emailFor(idOrEmail))); return emailFor(idOrEmail); }
export async function resetPassword(email, token, password) {
  need();
  authOk(await sb.auth.verifyOtp({ email: emailFor(email), token: token.trim(), type: "recovery" }));
  return authOk(await sb.auth.updateUser({ password })).user;
}
export async function changePassword(password) { need(); authOk(await sb.auth.updateUser({ password })); }
export const roleOf = (user) => user?.app_metadata?.role || "";
// Set only by the server (public.verify_my_card / admins), so the phone can't claim it.
export const cardVerified = (user) => user?.app_metadata?.card_verified === true;
export async function verifyMyCard(cardId) { need(); ok(await sb.rpc("verify_my_card", { card_id: cardId })); await sb.auth.refreshSession(); return currentUser(); }
/* Passwordless sign-in for existing accounts (e.g. after scanning the ID card): a 6-digit code to the account's email. */
export async function sendLoginCode(idOrEmail) {
  need(); const email = emailFor(idOrEmail);
  authOk(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } }));
  return email;
}
export async function verifyLoginCode(email, token) { need(); return authOk(await sb.auth.verifyOtp({ email: emailFor(email), token: token.trim(), type: "email" })).user; }

/* ---------- Messages from the team, and feedback to the team ---------- */
/* Offered-course lists per semester, refreshed every 30 minutes from ewucoursetracker.live (public, read-only). */
export async function offeredIndex() { if (!sb) return []; return ok(await sb.from("offered_lists").select("sem, updated_at, courses")) || []; }
export async function offeredList(sem) { if (!sb) return null; return ok(await sb.from("offered_lists").select("data, updated_at").eq("sem", sem).maybeSingle()); }
export async function fetchMessages() {
  if (!sb) return [];
  const q = (cols) => sb.from("user_messages").select(cols).order("created_at", { ascending: false }).limit(30);
  let r = await q("id, title, body, link, created_at, allow_reply");
  if (r.error) r = await q("id, title, body, link, created_at"); // before the 0034 replies migration is applied
  return ok(r) || [];
}
// A student's reply to a notification that invited replies (RLS keeps it private to them and to staff).
export async function sendMessageReply(messageId, body) { need(); return ok(await sb.from("message_replies").insert({ message_id: messageId, body: String(body).trim() }).select("id, body, created_at, user_id").single()); }
export async function fetchReplies(messageId) { if (!sb) return []; const r = await sb.from("message_replies").select("id, body, created_at, user_id").eq("message_id", messageId).order("created_at"); return r.error ? [] : (r.data || []); }

/* Quick messages: a student's private 5-day chat with the team. Reads prune anything older than 5 days first. */
export async function quickMessages() { if (!sb) return []; await sb.rpc("purge_quick_messages").catch(() => {}); const r = await sb.from("quick_messages").select("id, from_staff, body, created_at").order("created_at"); return r.error ? [] : (r.data || []); }
export async function sendQuickMessage(body) { need(); return ok(await sb.from("quick_messages").insert({ body: String(body).trim() }).select("id, from_staff, body, created_at").single()); }
// Staff side: every student's quick-message thread (newest activity first), and a staff reply into one thread.
export async function quickThreads() { if (!sb) return []; await sb.rpc("purge_quick_messages").catch(() => {}); return ok(await sb.from("quick_messages").select("id, user_id, from_staff, body, created_at").order("created_at", { ascending: false }).limit(500)) || []; }
export async function replyQuick(userId, body) { need(); return ok(await sb.from("quick_messages").insert({ user_id: userId, from_staff: true, body: String(body).trim() }).select("id, user_id, from_staff, body, created_at").single()); }

/* Course groups: one chat per course section per semester. syncCourseGroups adds the student to the groups for the
   sections in their routine and removes them from this semester's groups they no longer take (dropped/withdrawn). */
export async function syncCourseGroups(routine = [], semester = "", profile = null) {
  if (!sb) return;
  const sem = semester || (typeof window !== "undefined" && window.__ctx?.currentSemester?.()) || "";
  if (!sem) return;
  const { data: { user } = {} } = await sb.auth.getUser();
  if (!user) return;

  const prof = profile || (typeof window !== "undefined" && window.__ctx?.S?.()?.profile) || {};
  const sName = prof.name || user.user_metadata?.full_name || "";
  const sId = prof.id || "";
  const sEmail = user.email || (sId ? `${sId}@std.ewubd.edu` : "");

  const want = [...new Map(routine.filter((r) => r.code).map((r) => [`${r.code}|${r.sec || ""}`, { code: String(r.code).toUpperCase(), section: String(r.sec || "") }])).values()];
  const keep = [];
  for (const w of want) {
    await sb.from("course_groups").upsert({ code: w.code, section: w.section, semester: sem }, { onConflict: "code,section,semester", ignoreDuplicates: true });
    const g = await sb.from("course_groups").select("id").eq("code", w.code).eq("section", w.section).eq("semester", sem).maybeSingle();
    if (g.data) {
      keep.push(g.data.id);
      const memberPayload = {
        group_id: g.data.id,
        user_id: user.id,
        student_name: sName,
        student_email: sEmail,
        student_id: sId
      };
      const res = await sb.from("course_group_members").upsert(memberPayload, { onConflict: "group_id,user_id" });
      if (res.error) {
        await sb.from("course_group_members").upsert({ group_id: g.data.id }, { onConflict: "group_id,user_id", ignoreDuplicates: true });
      }
    }
  }
  // Leave this semester's groups that are no longer in the routine (delete only removes my own rows, by RLS).
  try {
    const mine = await sb.from("course_group_members").select("group_id, course_groups!inner(semester)").eq("course_groups.semester", sem);
    const stale = (mine.data || []).map((m) => m.group_id).filter((id) => !keep.includes(id));
    if (stale.length) await sb.from("course_group_members").delete().in("group_id", stale);
  } catch { /* best effort cleanup */ }
}
export async function courseGroup(code, section, semester) {
  if (!sb) return null;
  const codeNorm = String(code || "").toUpperCase().trim();
  const secNorm = String(section || "").trim();
  const sem = semester || "";

  let g = null;
  if (secNorm && sem) {
    const r = await sb.from("course_groups").select("id, code, section, semester").eq("code", codeNorm).eq("section", secNorm).eq("semester", sem).maybeSingle();
    if (r.data) g = r.data;
  }
  if (!g && secNorm) {
    const r = await sb.from("course_groups").select("id, code, section, semester").eq("code", codeNorm).eq("section", secNorm).order("created_at", { ascending: false }).limit(1);
    if (r.data?.[0]) g = r.data[0];
  }
  if (!g) {
    const r = await sb.from("course_groups").select("id, code, section, semester").eq("code", codeNorm).order("created_at", { ascending: false }).limit(1);
    if (r.data?.[0]) g = r.data[0];
  }
  if (!g) return null;

  let membersRes = await sb.from("course_group_members").select("user_id, joined_at, student_name, student_email, student_id").eq("group_id", g.id).order("joined_at", { ascending: true }).limit(500);
  if (membersRes.error) {
    membersRes = await sb.from("course_group_members").select("user_id, joined_at").eq("group_id", g.id).order("joined_at", { ascending: true }).limit(500);
  }
  let msgsRes = await sb.from("course_group_messages").select("id, user_id, body, created_at, author_name, author_email").eq("group_id", g.id).order("created_at", { ascending: true }).limit(200);
  if (msgsRes.error) {
    msgsRes = await sb.from("course_group_messages").select("id, user_id, body, created_at").eq("group_id", g.id).order("created_at", { ascending: true }).limit(200);
  }
  const members = membersRes.data || [];
  const messages = msgsRes.data || [];
  return { id: g.id, group: g, members: members.length, memberList: members, messages };
}
export async function sendCourseGroupMessage(groupId, body, authorName = "", authorEmail = "") {
  need();
  const trimmed = String(body).trim();
  const res = await sb.from("course_group_messages").insert({
    group_id: groupId,
    body: trimmed,
    author_name: authorName,
    author_email: authorEmail
  }).select("id, user_id, body, created_at, author_name, author_email").single();
  if (res.error) {
    return ok(await sb.from("course_group_messages").insert({ group_id: groupId, body: trimmed }).select("id, user_id, body, created_at").single());
  }
  return ok(res);
}

/* Web push subscriptions for this signed-in user's devices (the server sends to them with the service key). */
export async function savePush({ endpoint, keys, kind }) { if (!sb) return; try { await sb.from("push_subscriptions").upsert({ endpoint, keys: keys || {}, kind: kind || "web" }, { onConflict: "user_id,endpoint" }); } catch { /* best effort */ } }
export async function deletePush(endpoint) { if (!sb) return; await sb.from("push_subscriptions").delete().eq("endpoint", endpoint); }
export async function sendFeedback(kind, body, version) { need(); ok(await sb.from("feedback").insert({ kind, body: body.trim(), app_version: version })); }

export async function currentUser() { if (!sb) return null; const { data } = await sb.auth.getUser(); return data.user || null; }
export const onAuth = (fn) => sb && sb.auth.onAuthStateChange((_e, session) => fn(session?.user || null));
export async function signOut() { if (sb) await sb.auth.signOut(); }

/* ---------- Private data backup (one JSON document per student) ---------- */
export async function pullData(userId) {
  need();
  return ok(await sb.from("user_data").select("data, updated_at").eq("user_id", userId).maybeSingle());
}
export async function pushData(userId, data) {
  need();
  const updated_at = new Date().toISOString();
  ok(await sb.from("user_data").upsert({ user_id: userId, data, updated_at }));
  return updated_at;
}

/* ---------- ID card pictures (private bucket "idcards", one folder per student, owner-only) ---------- */
const CARD_FILES = ["front", "back", "photo"];
export async function uploadCard(userId, side, dataUrl) {
  need();
  const blob = await (await fetch(dataUrl)).blob();
  ok(await sb.storage.from("idcards").upload(`${userId}/${side}.jpg`, blob, { contentType: blob.type || "image/jpeg", upsert: true }));
}
export async function downloadCard(userId, side) {
  need();
  const { data, error } = await sb.storage.from("idcards").download(`${userId}/${side}.jpg`);
  if (error || !data) return null;
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(data); });
}
export async function deleteCards(userId) { need(); ok(await sb.storage.from("idcards").remove(CARD_FILES.map((s) => `${userId}/${s}.jpg`))); }

/* ---------- Alumni profile (reviewed by an admin before it shows) ---------- */
export async function submitAlumni(p) {
  need();
  const { data } = await sb.auth.getUser(); if (!data.user) throw new Error("Sign in first.");
  const row = { user_id: data.user.id, status: "pending", name: p.name.trim(), role: p.role.trim(), org: p.org.trim(), country: (p.country || "Bangladesh").trim(), dept: (p.dept || "").trim(), grad_year: p.grad_year || null, sector: p.sector || "", note: (p.note || "").trim(), linkedin: (p.linkedin || "").trim() };
  ok(await sb.from("alumni_profiles").upsert(row, { onConflict: "user_id" }));
}

/* ---------- Portal pages sent by the Chrome extension (table portal_inbox, own rows only) ---------- */
export async function fetchInbox() {
  if (!sb) return [];
  return ok(await sb.from("portal_inbox").select("id, pages, created_at").order("created_at").limit(20)) || [];
}
export async function clearInbox(ids) { if (sb && ids.length) ok(await sb.from("portal_inbox").delete().in("id", ids)); }

/* ---------- Crowd-sourced timetable + faculty ---------- */
export async function contribute({ semester, rows = [], faculty = [] }) {
  if (!sb || !semester) return;
  const fac = faculty.filter((f) => /^[A-Z]{2,8}$/.test(f.init) && (f.name || f.email))
    .map((f) => ({ init: f.init, name: f.name || "", email: /@ewubd\.edu$/i.test(f.email || "") ? f.email : "", updated_at: new Date().toISOString() }));
  if (fac.length) await sb.from("faculty").upsert(fac, { onConflict: "init" });
  const secs = rows.filter((r) => r.code && r.days && r.start && r.end).map((r) => ({
    semester, course: r.code, sec: r.sec || "?", kind: r.lab ? "lab" : "class", title: r.title || "", days: r.days,
    start_time: r.start, end_time: r.end, room: r.room || "", faculty: r.faculty || "",
    capacity: r.capacity ?? null, enrolled: r.enrolled ?? null, updated_at: new Date().toISOString()
  }));
  if (secs.length) await sb.from("sections").upsert(secs, { onConflict: "semester,course,sec,kind" });
}
export async function fetchSections(semester) {
  need();
  return ok(await sb.from("sections").select("*").eq("semester", semester).limit(5000));
}
export async function fetchFaculty() {
  need();
  const [fac, rat] = await Promise.all([sb.from("faculty").select("*").order("name").limit(2000), sb.from("faculty_ratings").select("*")]);
  const ratings = Object.fromEntries((ok(rat) || []).map((r) => [r.faculty_init, r]));
  return (ok(fac) || []).map((f) => ({ ...f, rating: ratings[f.init]?.rating ? Number(ratings[f.init].rating) : null, reviews: ratings[f.init]?.reviews || 0 }));
}

/* ---------- Reviews ---------- */
export async function fetchReviews(init) {
  need();
  return ok(await sb.from("reviews_public").select("*").eq("faculty_init", init).order("created_at", { ascending: false }).limit(50));
}
export async function postReview(userId, r) {
  need();
  // Directory-only faculty ("@SLUG") need their faculty row before a review can reference it.
  if (r.init.startsWith("@")) ok(await sb.from("faculty").upsert({ init: r.init, name: r.name || "", email: /@ewubd\.edu$/i.test(r.email || "") ? r.email : "", updated_at: new Date().toISOString() }, { onConflict: "init", ignoreDuplicates: true }));
  ok(await sb.from("reviews").upsert({ user_id: userId, faculty_init: r.init, stars: r.stars, tags: r.tags, course: r.course || "", body: r.text || "" }, { onConflict: "faculty_init,user_id" }));
}
export async function report(userId, type, id, reason = "") {
  need();
  ok(await sb.from("reports").upsert({ user_id: userId, target_type: type, target_id: id, reason }, { onConflict: "target_type,target_id,user_id" }));
}

/* ---------- Study vault ---------- */
export async function listResources() {
  need();
  return ok(await sb.from("resources_ranked").select("*").order("votes", { ascending: false }).limit(500));
}
export async function uploadResource(userId, file, meta) {
  need();
  const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-80)}`;
  ok(await sb.storage.from("vault").upload(path, file, { contentType: file.type || undefined, upsert: false }));
  ok(await sb.from("resources").insert({ user_id: userId, course: meta.course, type: meta.type, title: meta.title, file_path: path, size_bytes: file.size }));
}
export async function voteResource(userId, id, on) {
  need();
  if (on) ok(await sb.from("resource_votes").upsert({ resource_id: id, user_id: userId }));
  else ok(await sb.from("resource_votes").delete().eq("resource_id", id).eq("user_id", userId));
}
export async function myVotes(userId) {
  need();
  return new Set((ok(await sb.from("resource_votes").select("resource_id").eq("user_id", userId)) || []).map((v) => v.resource_id));
}
/* Peer rating, 1–5 stars (0 removes yours). */
export async function rateResource(userId, id, stars) {
  need();
  if (stars) ok(await sb.from("resource_ratings").upsert({ resource_id: id, user_id: userId, stars }));
  else ok(await sb.from("resource_ratings").delete().eq("resource_id", id).eq("user_id", userId));
}
/* Advising Assist: has an admin let this account use it? */
export async function autoAdviseAllowed(userId) {
  need();
  return Boolean((ok(await sb.from("auto_advise_access").select("user_id").eq("user_id", userId).maybeSingle()) || null));
}
/* Course materials: shared files and links per course, tagged with teacher, section, semester and topic. */
export async function listMaterials({ course = "", faculty = "" } = {}) {
  need();
  let q = sb.from("resources_ranked").select("*").order("created_at", { ascending: false }).limit(400);
  if (course) q = q.eq("course", course);
  if (faculty) q = q.eq("faculty", faculty);
  return ok(await q) || [];
}
export async function shareMaterial(userId, file, meta) {
  need();
  let path = null;
  if (file) {
    path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-80)}`;
    ok(await sb.storage.from("vault").upload(path, file, { contentType: file.type || undefined, upsert: false }));
  }
  ok(await sb.from("resources").insert({ user_id: userId, file_path: path, size_bytes: file ? file.size : 0, source: file ? "upload" : meta.source || "link", ...meta }));
}
/* Google Classroom import: titles + links, never added twice (ext_id). */
export async function importMaterials(userId, rows, who) {
  need();
  const data = rows.map((r) => ({ ...r, user_id: userId, file_path: null, size_bytes: 0, status: "published", uploader_name: (who.name || "").slice(0, 80), uploader_role: who.role }));
  for (let i = 0; i < data.length; i += 100) ok(await sb.from("resources").upsert(data.slice(i, i + 100), { onConflict: "ext_id", ignoreDuplicates: true }));
}
export async function deleteMaterial(id, path) { need(); ok(await sb.from("resources").delete().eq("id", id)); if (path) await sb.storage.from("vault").remove([path]).catch(() => {}); }
export async function downloadUrl(path) {
  need();
  return ok(await sb.storage.from("vault").createSignedUrl(path, 300)).signedUrl;
}

/* ---------- Account deletion ---------- */
export async function deleteAccount(userId) {
  need();
  const { data: files } = await sb.storage.from("vault").list(userId, { limit: 1000 });
  if (files?.length) await sb.storage.from("vault").remove(files.map((f) => `${userId}/${f.name}`));
  await deleteCards(userId).catch(() => {});
  ok(await sb.rpc("delete_my_account"));
  await sb.auth.signOut();
}
