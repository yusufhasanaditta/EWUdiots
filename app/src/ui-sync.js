/* Portal sync: choose a method → scanning progress → review & confirm ("Data Sync Flow" board).
   Also the Chrome-extension bridge and the #ext= hand-off from the extension popup. */
import { readText, isImageFile } from "./ocr.js";
import { start as portalStart, signIn as portalSignIn, readAll as portalRead, stepsFor, PARTS, ALL_PARTS } from "./portalsync.js";
import { runAssist, planPicks, cfgProblem } from "./autoadvise.ts";
import { apiToParsed, normSemester } from "./parser.js";
import { iso } from "./semplan.js";
import { activeSem, admitSem, logSync, mergeAttendance, semKey, semRange } from "./semester.ts";
import { syncSnap, syncDiff } from "./smart.ts";
import { attendanceFrom, attendanceUnread, ledgerFrom, offeredCourses, marksFromPortal } from "./portaldata.ts";

export function install(ctx) {
  const { pages, icon, esc, uid, $, $$, toast, busy } = ctx;
  const S = () => ctx.S;
  let pending = null, method = "img", stage = "pick", scan = null, extDetected = false, rvTab = "courses";

  const METHODS = [
    ["portal", "lock", "red", "Sign in to the EWU portal", "Type your student ID and portal password. Everything is read in one go."],
    ["img", "image", "purple", "Upload a Screenshot", "Take or upload a screenshot from your EWU portal (routine, marks, etc)."],
    ["txt", "paste", "green", "Paste Data", "Copy and paste directly from the portal."],
    ["ext", "chrome", "blue", "Use Chrome Extension", "Sync with one click using our browser extension."]
  ];
  /* iPhone (app or Safari) and other phones without the Android sign-in: Photo Sync first, no extension option. */
  const isIOS = () => ctx.native.platform === "ios" || /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isPhone = () => ctx.native.isNative || matchMedia("(pointer: coarse)").matches;
  const methods = () => {
    if (ctx.native.canPortalSync()) return METHODS;
    const photo = ["img", "image", "purple", isIOS() ? "Photo Sync for iPhone" : "Photo Sync", "Screenshot your portal pages (routine, grades, profile) and pick them all at once. They're read on this device."];
    return [photo, ...METHODS.filter(([k]) => k === "txt" || (k === "ext" && !isPhone()))];
  };
  const brandHead = (back) => ctx.subHead("Sync portal", "Unofficial · not affiliated with EWU", back);
  const TIPS = [["reset", "Turn your phone sideways", "or tap Desktop site in your browser so the whole table fits."], ["search", "One table per screenshot", "Zoom until the text is sharp. Several screenshots are fine."], ["shield", "Crop out private info", "We skip NID, phone and address anyway."]];

  // Home's one-tap re-sync (#/sync?parts=fees): only those parts this time; the student's usual choice stays saved.
  let once = null;
  addEventListener("hashchange", () => { if (!location.hash.startsWith("#/sync")) once = null; }); // backing out forgets it
  pages.sync = () => {
    const only = (ctx.qparam("parts") || "").split(",").filter((x) => ALL_PARTS.includes(x));
    if (only.length) { history.replaceState(null, "", "#/sync"); if (!pending && !Object.keys(portal.steps).length && ctx.native.canPortalSync()) { once = only; advise = null; stage = "portal"; } }
    if (ctx.qparam("advise")) { history.replaceState(null, "", "#/sync"); stage = "portal"; advise = { result: null }; }
    if (pending) return reviewView();
    if (stage === "scan") return scanView();
    if (stage === "paste") return `${brandHead("#/sync")}<div style="max-width:640px;margin:0 auto">
      <h1 style="font-size:28px">Paste from the <span class="hl">EWU portal</span></h1>
      <ol class="small muted" style="padding-left:18px;margin:10px 0 14px;line-height:1.8"><li>Open a portal page (e.g. <b>My Class Schedule</b> → Show Courses).</li><li>Press <span class="kbd">Ctrl</span>+<span class="kbd">A</span> then <span class="kbd">Ctrl</span>+<span class="kbd">C</span>.</li><li>Paste below. Repeat for Grade Report, Degree Review, Advising Slip…</li></ol>
      <label class="field">Portal text<textarea class="input" id="paste-in" rows="10" placeholder="Paste here…"></textarea></label>
      <div class="row mt"><button class="btn neutral" id="sy-back">Back</button><button class="btn primary grow" id="parse-btn">${icon("sparkle")} Read my data</button></div></div>`;
    if (stage === "portal") return portalView();
    if (stage === "ext") return `${brandHead("#/sync")}<div style="max-width:640px;margin:0 auto">
      <h1 style="font-size:28px">Sync with the <span class="hl">Chrome extension</span></h1>
      <div class="card mt stack">
        <div class="row nowrap"><span class="itile blue">${icon("chrome")}</span><div class="grow"><b>1. Install the EWUdiots extension</b><p class="small muted">On a computer, in Chrome or Edge.</p></div></div>
        <div class="row nowrap"><span class="itile purple">${icon("globe")}</span><div class="grow"><b>2. Open your portal pages</b><p class="small muted">Profile, Class Schedule, Grade Report, Degree Review, Advising Slip, Offered Courses. Each saves automatically.</p></div></div>
        <div class="row nowrap"><span class="itile green">${icon("sync")}</span><div class="grow"><b>3. Press "Send to EWUdiots"</b><p class="small muted">Click the extension icon. Your data opens here for review.</p></div></div>
      </div>
      <div class="alert ${extDetected ? "green" : "amber"} mt" id="ext-status"><span class="a-ic">${icon(extDetected ? "check" : "info")}</span><div><b>${extDetected ? "Extension connected" : "Not connected on this page"}</b><p>${extDetected ? "Import everything the extension has saved." : "Click the extension icon and press Send to EWUdiots."}</p></div></div>
      <div class="row mt"><button class="btn neutral" id="sy-back">Back</button><button class="btn primary grow" id="ext-pull" ${extDetected ? "" : "disabled"}>${icon("download")} Import from extension</button></div></div>`;
    return `${brandHead(S().onboarded ? "#/home" : "#/welcome")}<div style="max-width:640px;margin:0 auto">
      <h1 style="font-size:30px;margin-top:8px">Sync your data<br>from the <span class="hl">EWU portal</span></h1>
      <p class="muted" style="margin:8px 0 18px">Choose a method to import your routine, courses, marks and more.</p>
      ${!ctx.native.canPortalSync() && isPhone() ? `<div class="alert purple" style="margin-bottom:12px"><span class="a-ic">${icon("image")}</span><div class="grow"><b>How Photo Sync works</b><p>1. Open the portal in ${isIOS() ? "Safari" : "your browser"} and sign in. 2. Screenshot Class Schedule, Grade Report and Profile, one table per screenshot. 3. Come back and pick all the screenshots. They're read here; nothing is uploaded.</p><a class="btn sm outline mt-s" href="https://portal.ewubd.edu" target="_blank" rel="noopener">${icon("external", "sm")} Open the EWU portal</a></div></div>` : ""}
      ${methods().map(([k, ic, tone, t, d]) => `<button class="method" data-m="${k}" aria-pressed="${method === k}"><span class="itile ${tone}">${icon(ic)}</span><span class="grow"><b>${t}</b><span>${d}</span></span>${icon("chevR")}</button>`).join("")}
      <input type="file" id="file-in" accept="image/*" multiple class="sr-only">
      <details class="card soft mt shot-tips"><summary><span class="itile sm yellow">${icon("bulb")}</span><b>Tips for screenshots that read well</b></summary>
        <div class="stack mt-s">${TIPS.map(([ic, t, d]) => `<div class="row nowrap top"><span class="itile sm purple">${icon(ic)}</span><div><b class="small">${t}</b><p class="xs">${d}</p></div></div>`).join("")}</div></details>
      <div class="privacy">${icon("shield")}<div><b>Your Privacy, Our Priority</b><p>We never read your NID, address, phone or password. Your data stays on your device and is used only to make your experience better.</p></div></div>
      <div class="row nowrap mt" style="align-items:flex-end"><div class="mascot-card" style="background:none;padding:0;min-height:0;flex:1"><img src="/img/mascot-thumbs.webp" alt="" style="width:120px;margin:0"><span class="scribble" style="font-size:22px;transform:rotate(-8deg)">Easy and<br>Secure!${ctx.swoosh}</span></div>
        <button class="btn primary lg" id="sy-go">Continue ${icon("arrow")}</button></div>
      ${ctx.semReport()}
      ${!S().onboarded ? `<p class="xs" style="text-align:center;margin-top:14px"><a href="#" id="sy-demo">Just exploring? Try with demo data</a></p>` : ""}</div>`;
  };

  function scanView() {
    const s = scan, p = (k) => Math.round(s[k] * 100);
    const step = (k, l) => `<div class="sp ${s[k] >= 1 ? "done" : s.cur === k ? "cur" : ""}"><span class="dotc">${s[k] >= 1 ? icon("check") : ""}</span><div><b style="font-weight:500">${l}</b>${ctx.bar(p(k), "thin")}</div><span class="small muted num">${p(k)}%</span></div>`;
    return `${brandHead("#/sync")}<div style="max-width:560px;margin:0 auto">
      <h1 style="font-size:28px">Scanning your screenshot…</h1><p class="muted" style="margin-top:6px">We're extracting your classes, marks, and more. This may take a few seconds.</p>
      <img class="scan-art" src="/img/scan.webp" alt="" width="300" height="240">
      <div class="card mt"><div class="steps" aria-live="polite">${step("up", "Uploading image")}${step("ocr", "Reading text (OCR)")}${step("id", "Identifying courses & data")}${step("prep", "Preparing for review")}</div><p class="xs muted mt-s" id="sc-note" aria-live="polite"></p></div>
      ${s.found ? `<div class="card soft mt row nowrap top"><span class="itile yellow">${icon("bulb")}</span><div><b>Looks good so far!</b><p class="small muted">We've detected ${s.found}. Please review and confirm them on the next screen.</p></div></div>` : ""}
      ${s.error ? `<div class="alert red mt"><span class="a-ic">${icon("x")}</span><div class="grow"><b>Couldn't extract text</b><p>${esc(s.error)}</p></div></div><div class="row mt"><button class="btn neutral grow" id="sc-retry">Try Again</button><button class="btn outline grow" id="sc-paste">Paste text instead</button></div>` : ""}</div>`;
  }

  pages.sync.mount = (el) => {
    if (pending) return mountReview(el);
    if (stage === "scan") {
      const on = (s, fn) => { const b = $(s, el); b && b.addEventListener("click", fn); };
      on("#sc-retry", () => { stage = "pick"; scan = null; ctx.rerender(); setTimeout(() => $("#file-in")?.click(), 50); });
      on("#sc-paste", () => { stage = "paste"; scan = null; ctx.rerender(); });
      return;
    }
    const back = $("#sy-back", el); back && back.addEventListener("click", () => { stage = "pick"; ctx.rerender(); });
    if (stage === "paste") {
      $("#parse-btn", el).addEventListener("click", () => {
        const txt = $("#paste-in", el).value.trim();
        if (!txt) return toast("Paste some text from the portal first", "warn");
        finishParse([ctx.parsePortalText(txt)], "pasted text");
      });
      return;
    }
    if (stage === "portal") { mountPortal(el); return; }
    if (stage === "ext") { $("#ext-pull", el).addEventListener("click", requestExtension); window.postMessage({ type: "EWUD_APP_PING" }, location.origin); return; }
    $$("[data-m]", el).forEach((b) => b.addEventListener("click", () => { method = b.dataset.m; $$("[data-m]", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); if (method === "img") $("#file-in", el).click(); }));
    $("#file-in", el).addEventListener("change", (e) => { const files = [...e.target.files]; e.target.value = ""; readImages(files); });
    $("#sy-go", el).addEventListener("click", () => { if (method === "img") $("#file-in", el).click(); else { stage = { txt: "paste", portal: "portal" }[method] || "ext"; ctx.rerender(); } });
    const demo = $("#sy-demo", el); demo && demo.addEventListener("click", (e) => { e.preventDefault(); ctx.loadDemo(); });
  };
  document.addEventListener("paste", (e) => {
    if (ctx.route() !== "sync" || pending || stage !== "pick") return;
    const files = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile());
    if (files.length) { e.preventDefault(); readImages(files); }
  });

  const paint = () => { if (ctx.route() === "sync") ctx.rerender(); };
  async function readImages(files) {
    files = files.filter(isImageFile);
    if (!files.length) return toast("Choose a screenshot (PNG or JPG)", "warn", "Pick the picture from your gallery or files.");
    stage = "scan"; scan = { up: 1, ocr: 0, id: 0, prep: 0, cur: "ocr", found: "" }; paint();
    const results = [], raws = [];
    for (const [i, f] of files.entries()) {
      try {
        {
          const prog = (pr) => { scan.ocr = (i + pr) / files.length; const b = $(".steps .sp:nth-child(2) .bar span"); if (b) b.style.width = Math.round(scan.ocr * 100) + "%"; };
          const onStep = (st, pr) => { const n = $("#sc-note"); if (n) n.textContent = st === "download" ? `Getting the text reader ready (first time only, about 5 MB)… ${Math.round(pr * 100)}%` : "Starting the text reader…"; };
          let t = await readText(f, prog, { onStep }), r = ctx.parsePortalText(t);
          // Zoomed-out pages have tiny text: if rows were clearly missed, read once more at a bigger size and keep the better result.
          if (missedRows(t, r)) { const t2 = await readText(f, prog, { boost: true, onStep }), r2 = ctx.parsePortalText(t2); if (rowsOf(r2) > rowsOf(r)) { t = t2; r = r2; } }
          raws.push(t); results.push(r);
        }
      } catch (err) { scan.error = `${err.message || "The file might be scanned or low quality."} Try a sharper screenshot, or paste the text instead.`; scan.cur = ""; paint(); return; }
    }
    scan.ocr = 1; scan.cur = "id"; paint();
    const r = mergeResults(results);
    scan.id = 1; scan.cur = "prep"; scan.found = summary(r) || ""; paint();
    if (isEmptyResult(r)) { scan.error = "We couldn't find portal data in that screenshot."; scan.cur = ""; paint(); return; }
    setTimeout(() => { scan.prep = 1; paint(); setTimeout(() => finishParse(null, "screenshot", raws.join("\n\n—\n\n"), r), 600); }, 500);
  }
  const rowsOf = (r) => r.routine.length + r.offered.length + r.grades.length + r.recommended.length + r.payments.schedule.length;
  const missedRows = (t, r) => {
    const times = (t.match(/\d{1,2}[:.]?\d{2}\s*[AaPp]\.?[Mm]/g) || []).length, codes = new Set(t.match(/\b[A-Z]{2,4}\s?[0-9OIl]{3,4}\b/g) || []).size;
    return (times >= 3 && (r.routine.length + r.offered.length) * 2 < times - 1) || (codes >= 3 && rowsOf(r) < codes * 0.6);
  };
  const summary = (r) => [r.routine.length && `${new Set(r.routine.map((x) => x.code)).size} courses`, r.grades.length && `${r.grades.length} grades`, r.payments.schedule.length && `${r.payments.schedule.length} fee deadline${r.payments.schedule.length > 1 ? "s" : ""}`,
    r.offered.length && `${r.offered.length} offered sections`, r.history && Object.keys(r.history).length > 1 && `${Object.keys(r.history).length} semesters of classes`, r.ledger && "your fee ledger", r.portalAtt && "attendance", r.portalOffered && `${r.portalOffered.courses.length} offered courses with live seats`, r.curriculum?.length && `${r.curriculum.length} curriculum courses`, r.degree.length && "degree progress", Object.keys(r.profile).length && "your profile"].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1");
  function mergeResults(list) {
    const out = ctx.mergeParsed(list, new Date(), activeSem(iso(Date.now()), (s) => semRange(s, ctx.acal?.eventsOf(s) || [], { ...S().semDates, ...Object.assign({}, ...list.map((x) => x.semDates || {})) })));
    out.routine = out.routine.map((r) => ({ ...r, id: uid(), keep: true }));
    return out;
  }
  const isEmptyResult = (r) => !r.routine.length && !r.offered.length && !r.grades.length && !r.degree.length && !r.payments.schedule.length && !Object.keys(r.profile).length && !Object.keys(r.rules).length && !r.recommended.length && !r.ledger && !r.curriculum?.length && !r.portalAtt && !r.portalOffered;
  function finishParse(list, source, raw = "", merged = null) {
    const r = merged || mergeResults(list);
    r.source = source; r.raw = raw;
    if (isEmptyResult(r)) { toast("Couldn't find portal data in that", "warn", "Try another page or use Paste Data."); return null; }
    pending = r; stage = "pick"; scan = null; rvTab = r.routine.length ? "courses" : r.grades.length ? "grades" : r.payments.schedule.length ? "fees" : "personal";
    if (location.hash.startsWith("#/sync")) ctx.rerender(); else location.hash = "#/sync";
    return r;
  }
  const clearInbox = (r) => { if (r?.inboxIds?.length) ctx.cloud.clearInbox(r.inboxIds).catch((e) => console.warn("Inbox clear failed", e)); };

  /* ───────── Review ───────── */
  function reviewView() {
    const p = pending, sem = p.sem || S().routineSem || ctx.currentSemester();
    const nHist = Object.keys(p.history || {}).length, other = p.offered.length + p.degree.length + Object.keys(p.rules).length + p.recommended.length + (nHist > 1 ? 1 : 0) + (p.curriculum?.length ? 1 : 0);
    const tabs = [["courses", `Courses (${new Set(p.routine.map((r) => r.code)).size})`], ["grades", `Grades (${p.grades.length})`], ["fees", `Fees (${p.payments.schedule.length + (p.ledger ? 1 : 0)})`], ["personal", "Personal (1)"]].concat(other ? [["other", `Other (${(p.offered.length ? 1 : 0) + (p.degree.length ? 1 : 0) + (Object.keys(p.rules).length ? 1 : 0) + (p.recommended.length ? 1 : 0) + (nHist > 1 ? 1 : 0) + (p.curriculum?.length ? 1 : 0)})`]] : []);
    const fields = [["name", "Full name"], ["id", "Student ID"], ["program", "Program"], ["department", "Department"], ["advisor", "Advisor"], ["cgpa", "CGPA (portal)"], ["creditsDone", "Credits earned"], ["creditsTotal", "Credits required"]];
    let body = "";
    if (rvTab === "courses") body = p.routine.length ? `<div class="card-h"><h2><span class="itile sm purple">${icon("school")}</span> Your Courses</h2><span class="xs">${p.routine.length} items</span></div>
      <div class="row small" style="margin-bottom:6px"><label class="field" style="flex-direction:row;align-items:center;gap:8px">Semester <input class="input" id="rv-sem" value="${esc(sem)}" style="width:140px;min-height:38px"></label></div>
      <div class="table-wrap"><table class="rv-table" id="rv-table"><thead><tr><th><span class="sr-only">Include</span></th><th>Course Code</th><th>Course Title</th><th>Section</th><th>Days</th><th>Start</th><th>End</th><th>Room</th><th>Faculty</th><th>Lab</th><th></th></tr></thead><tbody>${p.routine.map(rvRow).join("")}</tbody></table></div>
      <div class="row between mt-s"><button class="btn outline sm" id="rv-add">${icon("plus")} Add Manually</button><label class="row small"><input type="checkbox" class="check" id="rv-all" ${p.routine.every((r) => r.keep) ? "checked" : ""}> Select All</label></div>
      <p class="xs mt-s">Days: S Sun · M Mon · T Tue · W Wed · R Thu · F Fri · A Sat. This replaces your current routine.</p>`
      : ctx.empty("icon:calendar", "No classes in this sync", "Sync your Class Schedule or Advising Slip to get your routine.");
    else if (rvTab === "grades") body = p.grades.length ? `<div class="table-wrap"><table class="rv-table"><thead><tr><th>Semester</th><th>Course</th><th>Title</th><th>Cr</th><th>Grade</th></tr></thead><tbody>${p.grades.map((g) => `<tr><td class="small">${esc(g.sem || "—")}</td><td><b>${esc(g.code)}</b></td><td class="small">${esc(g.title)}</td><td class="num">${esc(g.cr)}</td><td><span class="pill purple">${esc(g.g)}</span></td></tr>`).join("")}</tbody></table></div>` : ctx.empty("icon:bars", "No grades in this sync", "Sync your Grade Report to see your CGPA.");
    else if (rvTab === "fees") body = p.payments.schedule.length || p.ledger ? (p.ledger ? `<div class="lrow"><span class="itile blue">${icon("receipt")}</span><div class="body"><b>Accounts ledger</b><span>${p.ledger.semesters.length} semesters · paid ${ctx.fmtMoney(p.ledger.paid)}</span></div><b class="num">${p.ledger.due ? `${ctx.fmtMoney(p.ledger.due)} due` : "Nothing due"}</b></div>` : "") + p.payments.schedule.map((x) => `<div class="lrow"><span class="itile ${x.late ? "orange" : "green"}">${icon("wallet")}</span><div class="body"><b>${esc(x.label || (x.late ? "With late fee" : "Regular deadline"))}${x.paid ? " · paid" : ""}</b><span>${ctx.fmtDate(x.due)}</span></div><b class="num">${ctx.fmtMoney(x.amount)}</b></div>`).join("") : ctx.empty("icon:wallet", "No fees in this sync", "Sync your Advising / Deposit Slip to track payments.");
    else if (rvTab === "personal") body = `<div class="grid g2">${fields.map(([k, l]) => `<label class="field">${l}<input class="input" data-pf="${k}" value="${esc(p.profile[k] ?? S().profile?.[k] ?? "")}"></label>`).join("")}</div>`;
    else body = `<div class="stack">${p.offered.length ? `<div class="lrow"><span class="itile blue">${icon("calcheck")}</span><div class="body"><b>${p.offered.length} offered sections</b><span>${new Set(p.offered.map((o) => o.code)).size} courses for the advising planner${p.offeredSem ? ` · ${esc(p.offeredSem)}` : ""}</span></div></div>` : ""}
      ${p.degree.length ? `<div class="lrow"><span class="itile green">${icon("cap")}</span><div class="body"><b>Degree progress</b><span>${p.degree.length} requirement categories</span></div></div>` : ""}
      ${Object.keys(p.rules).length ? `<div class="lrow"><span class="itile purple">${icon("list")}</span><div class="body"><b>Advising rules</b><span>${Object.entries(p.rules).map(([k, v]) => `${esc(k)} ${esc(v)}`).join(" · ")}</span></div></div>` : ""}
      ${nHist > 1 ? `<div class="lrow"><span class="itile teal">${icon("calendar")}</span><div class="body"><b>${nHist} semesters of classes</b><span>${Object.keys(p.history).map(esc).join(", ")}</span></div></div>` : ""}
      ${p.curriculum?.length ? `<div class="lrow"><span class="itile blue">${icon("books")}</span><div class="body"><b>Curriculum</b><span>${p.curriculum.length} courses in your degree</span></div></div>` : ""}
      ${p.recommended.length ? `<div class="lrow"><span class="itile orange">${icon("star")}</span><div class="body"><b>Recommended courses</b><span>${p.recommended.map((r) => esc(r.code)).join(", ")}</span></div></div>` : ""}</div>`;
    return `<div class="sub-head"><button class="icon-btn" id="rv-x" aria-label="Discard">${icon("chevL")}</button><div style="text-align:center"><span class="logo" style="padding:0;align-items:center"><span class="word" style="font-size:24px">EWU<i>diots</i></span></span></div><div></div></div>
      <div style="max-width:980px;margin:0 auto">
      <h1>Review Your Data</h1><p class="muted" style="margin:6px 0 14px">We found the following information from ${esc(p.source)}. Please check and edit if needed.</p>
      ${ctx.seg(tabs, rvTab, "data-rv")}
      <section class="card mt">${body}</section>
      ${p.raw ? `<details class="mt"><summary class="small muted">Show the raw text we read</summary><pre class="raw">${esc(p.raw)}</pre></details>` : ""}
      <div class="row mt sticky-bottom"><button class="btn neutral lg" id="rv-cancel">Discard</button><button class="btn primary lg grow" id="rv-save">Confirm &amp; Continue ${icon("arrow")}</button></div></div>`;
  }
  const rvRow = (r) => `<tr data-id="${r.id}"><td><input type="checkbox" class="check" data-k="keep" ${r.keep ? "checked" : ""} aria-label="Include ${esc(r.code)}"></td>${["code", "title", "sec", "days", "start", "end", "room", "faculty"].map((k) => `<td><input class="input" data-k="${k}" value="${esc(r[k])}" aria-label="${k}" ${k === "start" || k === "end" ? 'type="time"' : ""} style="min-width:${k === "title" ? 150 : k === "room" ? 120 : k === "start" || k === "end" ? 104 : 64}px"></td>`).join("")}<td><input type="checkbox" class="check" data-k="lab" ${r.lab ? "checked" : ""} aria-label="Lab"></td><td><button class="btn sm icon-only ghost" data-del aria-label="Remove row">${icon("trash")}</button></td></tr>`;
  function readReview(el) {
    $$("[data-pf]", el).forEach((i) => { pending.profile[i.dataset.pf] = i.value.trim(); });
    const table = $("#rv-table", el);
    if (table) pending.routine = $$("tbody tr", table).map((tr) => {
      const o = { ...(pending.routine.find((r) => r.id === tr.dataset.id) || {}), id: tr.dataset.id };
      $$("[data-k]", tr).forEach((i) => { o[i.dataset.k] = i.type === "checkbox" ? i.checked : i.value.trim(); });
      o.code = o.code.toUpperCase().replace(/\s/g, ""); o.days = o.days.toUpperCase(); return o;
    });
    const sem = $("#rv-sem", el); if (sem) pending.sem = ctx.normSemester(sem.value) || ctx.currentSemester();
  }
  function mountReview(el) {
    const discard = () => { clearInbox(pending); pending = null; ctx.rerender(); };
    $("#rv-cancel", el).addEventListener("click", discard); $("#rv-x", el).addEventListener("click", discard);
    $$("[data-rv]", el).forEach((b) => b.addEventListener("click", () => { readReview(el); rvTab = b.dataset.rv; ctx.rerender(); }));
    const add = $("#rv-add", el);
    add && add.addEventListener("click", () => { readReview(el); pending.routine.push({ id: uid(), code: "", title: "", sec: "", days: "", start: "08:30", end: "10:00", room: "", faculty: "", keep: true }); ctx.rerender(); });
    const all = $("#rv-all", el); all && all.addEventListener("change", () => $$('[data-k="keep"]', el).forEach((c) => { c.checked = all.checked; }));
    const t = $("#rv-table", el);
    t && t.addEventListener("click", (e) => { if (e.target.closest("[data-del]")) e.target.closest("tr").remove(); });
    $("#rv-save", el).addEventListener("click", () => {
      readReview(el);
      pending.routine = pending.routine.filter((r) => r.keep);
      const bad = pending.routine.filter((r) => !r.code || !ctx.dayIdx(r.days).length || !r.start || !r.end || ctx.toMin(r.end) <= ctx.toMin(r.start));
      if (bad.length) { rvTab = "courses"; ctx.rerender(); return toast(`${bad.length} row(s) need a course code, valid days and times`, "error"); }
      pending.routine.forEach((r) => delete r.keep);
      applyParsed(pending);
      clearInbox(pending);
      pending = null; toast("Saved to your profile", "success", "Your routine, courses and progress are up to date."); ctx.go("#/home");
    });
  }
  /* The portal's class-by-class attendance of this semester onto the app's own class list, so the estimator (ring,
     "can miss", what-if) runs on the official record. Cancelled marks you set stay. */
  function importPortalMarks(St) {
    const now = St.portalAtt?.sems?.find((x) => x.sem === St.routineSem);
    if (!now || !ctx.acal?.sessionsFor) return;
    for (const c of now.courses) {
      if (!c.days.length || !St.routine.some((r) => r.code === c.code)) continue;
      const a = (St.attendance[c.code] = St.attendance[c.code] || { held: 0, missed: 0 });
      a.marks = marksFromPortal(ctx.acal.sessionsFor(c.code), c.days, a.marks || {});
      const m = Object.values(a.marks); a.held = m.filter((v) => v === "p" || v === "a").length; a.missed = m.filter((v) => v === "a").length;
    }
  }
  /* What the portal's JSON adds beyond the class schedule: attendance, the ledger with its balance, every department's offered courses. */
  function apiExtras(api) {
    const sems = attendanceFrom(api?.attendance), ledger = api?.ledger ? ledgerFrom(api.ledger.rows, api.ledger.balance) : null;
    const rows = api?.offeredAll?.length ? apiToParsed({ offered: api.offeredAll, offeredSem: api.offeredAllSem }).flatMap((x) => x.offered) : [];
    const sem = normSemester(api?.offeredAllSem || "");
    return { portalAtt: sems.length ? { at: new Date().toISOString(), sems } : null, ledger, portalOffered: rows.length && sem ? { sem, updated: new Date().toISOString(), courses: offeredCourses(rows) } : null };
  }
  /* Per-semester counts and failures of this read (Sync → What's synced). */
  function semEntries(api, r) {
    const raw = api?.attendance, unread = Object.fromEntries(attendanceUnread(raw, r.portalAtt?.sems || [])), count = (list) => Object.entries(list.reduce((m, x) => { if (x.sem) m[x.sem] = (m[x.sem] || 0) + 1; return m; }, {}));
    return [...(api?.log || []).map((l) => (l.part === "attendance" && unread[l.sem] !== undefined ? { ...l, n: 0, error: `The portal's attendance looks different (${unread[l.sem]})` } : l)),
      ...count(r.grades).map(([sem, n]) => ({ part: "results", sem, n })), ...(r.ledger?.semesters || []).map((x) => ({ part: "fees", sem: x.sem, n: 1 })),
      ...(api?.ledgerError ? [{ part: "fees", sem: ctx.liveSem(), n: 0, error: api.ledgerError }] : [])];
  }
  function applyParsed(p) {
    const s = S();
    if (s.demo) { const keep = s.study.demo ? null : s.study; const theme = s.theme; ctx.resetState(); Object.assign(ctx.S, { theme }); if (keep) ctx.S.study = keep; }
    const St = S();
    const firstSync = !St.lastImport, before = syncSnap(St), now = new Date().toISOString();
    const pf = Object.fromEntries(Object.entries(p.profile).filter(([, v]) => v !== "" && v !== undefined));
    ["cgpa", "creditsDone", "creditsTotal"].forEach((k) => { if (pf[k] !== undefined) pf[k] = Number(pf[k]) || undefined; });
    St.profile = Object.assign({ name: "Student", id: "", creditsTotal: 140, semester: ctx.currentSemester() }, St.profile || {}, pf, { source: p.source });
    if (p.semDates && Object.keys(p.semDates).length) St.semDates = { ...(St.semDates || {}), ...p.semDates };
    // Every semester's classes go to their own semester. Only the one on screen touches the routine you see, so reading
    // next semester's schedule never replaces this one; then the calendar decides what to show (semester.ts).
    const read = { ...p.history, ...(p.routine.length ? { [p.sem || ctx.currentSemester()]: p.routine } : {}) };
    for (const [sem, rows] of Object.entries(read)) {
      if (!rows.length) continue;
      if (sem === St.routineSem) { const gone = ctx.droppedCodes(sem); St.routine = rows.filter((r) => !gone.has(r.code)).map(({ keep, ...r }) => ({ ...r, id: r.id || uid() })); } // courses dropped in EWUdiots stay dropped
      St.history = { ...St.history, [sem]: rows.map(({ id, keep, ...r }) => r) };
    }
    if (!St.routineSem && Object.keys(read).length) { const live = ctx.liveSem(); ctx.putSemester(read[live]?.length ? live : p.sem || Object.keys(read)[0]); }
    ctx.autoSemester();
    if (p.ledger) St.ledger = { ...p.ledger, at: new Date().toISOString() };
    if (p.portalAtt) St.portalAtt = { at: p.portalAtt.at, sems: mergeAttendance(St.portalAtt?.sems || [], p.portalAtt.sems) };
    importPortalMarks(St);
    if (p.semLog?.length) St.semLog = logSync(St.semLog || {}, p.semLog, now);
    if (p.portalOffered) ctx.savePortalOffered(p.portalOffered);
    if (p.curriculum?.length) St.curriculum = p.curriculum;
    if (p.grades.length) {
      const key = (g) => g.code + "|" + (g.sem || "");
      const have = new Map(St.grades.map((g) => [key(g), g]));
      p.grades.forEach((g) => {
        if (!g.sem && St.grades.some((x) => x.code === g.code)) return; // degree-review rows without semester
        have.set(key(g), { ...have.get(key(g)), ...g, id: have.get(key(g))?.id || uid() });
      });
      St.grades = [...have.values()];
    }
    if (p.offered.length) {
      const sem = p.offeredSem || ctx.nextSemesterGuess();
      St.planner.offered = { ...(St.planner.offeredSem === sem ? St.planner.offered : {}), ...ctx.offeredToPlanner(p.offered, St.planner.offered || {}) };
      St.planner.offeredSem = sem; St.planner.courses = St.planner.courses.filter((c) => St.planner.offered[c]); St.planner.pins = {};
    }
    p.faculty.forEach((f) => { St.faculty[f.init] = { ...St.faculty[f.init], ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) }; });
    if (p.payments.schedule.length) St.payments = { ...p.payments, semester: p.payments.semester || ctx.liveSem() };
    if (p.degree.length) St.degree = ctx.cleanDegree(p.degree);
    if (Object.keys(p.rules).length) St.rules = { ...St.rules, ...p.rules };
    if (p.recommended.length) St.recommended = p.recommended;
    St.demo = false; St.onboarded = true; St.lastImport = now;
    // For Home's sync card: when each part was last read, and what this sync changed.
    const got = { schedule: p.routine.length || Object.keys(p.history || {}).length, attendance: p.portalAtt, fees: p.ledger || p.payments.schedule.length, academic: p.grades.length || p.degree.length, offered: p.portalOffered || p.offered.length };
    St.syncAt = { ...St.syncAt, ...Object.fromEntries(Object.keys(got).filter((k) => got[k]).map((k) => [k, now])) };
    St.syncLog = { at: now, first: firstSync, changes: firstSync ? [] : syncDiff(before, syncSnap(St)).slice(0, 12) };
    ctx.logEvent("System", "sync", "teal", "Portal synced", St.syncLog.changes.length ? `${St.syncLog.changes.slice(0, 3).map((c) => c.text).join(". ")}.` : summary(p) ? `Imported ${summary(p)}.` : "Your data is up to date.", "#/home");
    ctx.save();
    ctx.study.award(firstSync ? 30 : 10, "portal synced");
    if (ctx.C.user) {
      ctx.cloud.contribute({ semester: p.sem || St.routineSem, rows: p.routine, faculty: p.faculty }).catch(() => {});
      if (p.offered.length) ctx.cloud.contribute({ semester: St.planner.offeredSem, rows: p.offered }).catch(() => {});
      // Keep the student's course-section groups in step with the freshly synced routine.
      const live = ctx.liveRoutine(); ctx.cloud.syncCourseGroups(live.rows, live.sem).catch(() => {});
    }
  }

  /* ───────── EWU portal sign-in (Android app, src/portalsync.js) ─────────
     The password is typed into EWU's own login form inside the phone and goes only to EWU, never to EWUdiots. If the
     student ticks "Remember on this phone", the plugin keeps it encrypted with a key in Android's keystore, and later
     sign-ins fill it in natively (this code never reads it back). The student always answers EWU's small sum. */
  const portal = { st: null, steps: {}, error: "", opening: false, id: "", saved: null };
  // Which parts to read: the student's last choice on this phone, everything the first time.
  const PARTS_KEY = "ewudiots.sync.parts";
  const wantParts = () => { if (once) return once; try { const v = JSON.parse(localStorage.getItem(PARTS_KEY) || "null"); return Array.isArray(v) && v.length ? v.filter((x) => ALL_PARTS.includes(x)) : ALL_PARTS; } catch { return ALL_PARTS; } };
  /* Advising Assist (#/sync?advise=1): the same sign-in, then the planner's pinned sections are added in the student's
     own portal session (src/autoadvise.ts) instead of reading pages. advise = null when not in this mode. */
  let advise = null;
  const pinLabel = (p) => `${esc(p.code)} · Sec ${esc(p.sec)}`;
  function adviseResultView() {
    const r = advise.result, why = (p) => { const a = r.added.find((x) => x.code === p.code && x.sec === p.sec); return r.notFound.some((x) => x.code === p.code && x.sec === p.sec) ? "This section isn't open to you on the portal. Pick another section in the planner." : a ? a.msg || (a.ok ? "Added, but it didn't show in your selected list. Check on the portal." : "The portal didn't add it.") : r.stopped || "Not tried."; };
    return `${brandHead("#/planner")}<div style="max-width:560px;margin:0 auto">
      <div class="ps-hero"><span class="ps-lock">${icon(r.missing.length ? "alert" : "checkc")}</span><div><h1>${r.missing.length ? `${r.done.length} of ${r.done.length + r.missing.length} added` : "All your sections are added"}</h1><p class="muted">Read back from your advising list on the portal. Check it on the portal before advising closes.</p></div></div>
      <section class="card mt"><ul class="aa-list">${r.done.map((p) => `<li><span class="itile sm green">${icon("check", "sm")}</span><b class="grow">${pinLabel(p)}</b><span class="pill green">Added</span></li>`).join("")}
        ${r.missing.map((p) => `<li><span class="itile sm red">${icon("x", "sm")}</span><span class="grow"><b>${pinLabel(p)}</b><span class="xs muted" style="display:block">${esc(why(p))}</span></span></li>`).join("")}</ul></section>
      ${r.unpinned.length ? `<div class="alert amber mt"><span class="a-ic">${icon("info")}</span><div><b>Skipped: no section pinned</b><p>${esc(r.unpinned.join(", "))}. Pin a section in the planner, then run this again.</p></div></div>` : ""}
      <div class="row mt" style="gap:8px"><a class="btn outline grow" href="#/planner">${icon("calcheck", "sm")} Back to planner</a><a class="btn primary grow" href="https://portal.ewubd.edu" target="_blank" rel="noopener">${icon("external", "sm")} Check on the portal</a></div></div>`;
  }
  /* The reading progress: a line from the portal to the phone that fills as parts arrive. Updated in place, so it glides. */
  const stepPct = () => { const v = Object.values(portal.steps); return v.length ? Math.round((100 * v.filter((x) => x === "done" || x === "skipped").length) / v.length) : 0; };
  const stepText = () => { const now = Object.entries(portal.steps).find(([, v]) => v === "reading"); return `<b class="num">${stepPct()}%</b> ${now ? `Reading ${esc(now[0].toLowerCase())}…` : stepPct() === 100 ? "Putting it together…" : "Connecting…"}`; };
  const stepRows = () => Object.entries(portal.steps).map(([l, v]) => `<div class="ps-step ${v}"><span class="ps-dot">${v === "done" ? icon("check", "sm") : v === "skipped" ? icon("minus", "sm") : v === "reading" ? '<i class="spin"></i>' : ""}</span><b>${esc(l)}</b><span class="xs">${v === "done" ? esc(portal.notes?.[l] || "Read") : v === "skipped" ? "Not available" : v === "reading" ? "Reading…" : "Waiting"}</span></div>`).join("");
  function paintSteps() {
    if (ctx.route() !== "sync") return;
    const rows = $("#ps-steps"); if (!rows) return ctx.rerender();
    rows.innerHTML = stepRows(); $("#ps-now").innerHTML = stepText(); $("#ps-fill").style.transform = `scaleX(${stepPct() / 100})`;
  }
  function portalView() {
    if (advise?.result) return adviseResultView();
    const id = portal.id || portal.saved?.id || S().profile?.id || (ctx.C.user?.email || "").split("@")[0].replace(/[^\d-]/g, "");
    if (!ctx.native.canPortalSync()) return `${brandHead("#/sync")}<div style="max-width:560px;margin:0 auto"><div class="card">${ctx.empty("icon:lock", isIOS() ? "On iPhone, use Photo Sync" : "Portal sign-in works in the Android app", "Browsers don't let one website sign in to another for you. On a computer, the Chrome extension does the same in one click.", `<button class="btn primary" id="ps-photo">${icon("image")} Use Photo Sync instead</button>${isPhone() ? "" : `<button class="btn" id="ps-ext">${icon("chrome")} Use the extension</button>`}`)}</div><button class="btn ghost block mt" id="sy-back">Back</button></div>`;
    const st = portal.st, steps = Object.entries(portal.steps), ready = Boolean(st && (st.first || st.login === false));
    const remembered = Boolean(portal.saved?.saved && portal.saved.id === id);
    return `${brandHead("#/sync")}<div style="max-width:560px;margin:0 auto">
      <div class="ps-hero"><span class="ps-lock">${icon("lock")}</span><div><h1>${advise ? `Add your pinned sections` : `Sign in to the <span class="hl">EWU portal</span>`}</h1><p class="muted">${advise ? "Sign in and answer EWU's check. Then the sections pinned in your planner are added to your advising, and we read your list back to confirm." : "Every semester's class schedule, attendance, grades, CGPA, offered courses with live seats, advisor and fees, read straight from portal.ewubd.edu."}</p></div></div>
      ${steps.length ? `<section class="card mt ps-run"><div class="ps-route" aria-hidden="true"><span class="itile purple">${icon("school")}</span><span class="ps-line"><i id="ps-fill" style="transform:scaleX(${stepPct() / 100})"></i></span><span class="itile green">${icon("phone")}</span></div><p class="small" id="ps-now" role="status">${stepText()}</p></section><section class="card mt ps-steps" id="ps-steps">${stepRows()}</section>`
      : `<form id="ps-form" class="card mt stack" novalidate autocomplete="off">
        <label class="field">Student ID<input class="input" name="id" inputmode="numeric" value="${esc(id)}" placeholder="2024-1-60-123" required></label>
        ${st && st.login === false ? `<div class="alert green">${icon("checkc")}<div><b>Already signed in to the portal on this phone</b></div></div>`
          : `${remembered ? `<div class="ps-saved"><span class="itile sm green">${icon("lock")}</span><div class="grow min0"><b>Password remembered on this phone</b><span class="xs">Encrypted by Android. Only the sum below is needed.</span></div><button type="button" class="btn ghost sm" id="ps-forget">Forget</button></div>`
            : `<label class="field">Portal password<span class="pw-wrap"><input class="input" name="password" type="password" autocomplete="off" required><button type="button" class="pw-eye" data-eye aria-label="Show password">${icon("eye", "sm")}</button></span></label>
          <label class="check-row"><input type="checkbox" class="check" name="remember"> <span><b>Remember on this phone</b><span class="xs">Kept encrypted in Android's keystore, never sent anywhere. Next time you only answer the sum.</span></span></label>`}
        <label class="field">EWU's check: what is <b>${st && st.first ? `${esc(st.first)} + ${esc(st.second)}` : "…"}</b>?<input class="input" name="answer" inputmode="numeric" maxlength="3" ${ready ? "" : "disabled"} placeholder="${ready ? "Answer" : "Loading the portal…"}"></label>`}
        ${advise ? "" : `<fieldset class="ps-parts"><legend>What to read</legend>${PARTS.map((p) => `<label class="ps-part"><input type="checkbox" class="check" name="part" value="${p.id}" ${wantParts().includes(p.id) ? "checked" : ""}><span><b>${esc(p.label)}</b><span class="xs">${esc(p.hint)}</span></span></label>`).join("")}</fieldset>`}
        ${portal.error ? `<div class="alert red">${icon("alert")}<div><b>${esc(portal.error)}</b></div></div>` : ""}
        <button class="btn primary lg block" ${ready ? "" : "disabled"}>${advise ? `${icon("zap")} Sign in &amp; add my sections` : `${icon("sync")} Sign in &amp; sync`}</button>
        ${!st && portal.error ? `<button type="button" class="btn ghost block" id="ps-retry">${icon("reset")} Try again</button>` : ""}</form>`}
      <div class="privacy">${icon("shield")}<div><b>Your password stays between you and EWU</b><p>It's typed into EWU's own sign-in form on this phone and never sent to EWUdiots. We read only academic details (never your NID, phone, address or date of birth) and sign you out of the portal when we're done.</p></div></div>
      <button class="btn ghost block mt" id="sy-back">Back</button></div>`;
  }
  function mountPortal(el) {
    const P = ctx.native.PortalSync;
    $("#sy-back", el)?.addEventListener("click", () => { if (advise) { advise = null; ctx.go("#/planner"); } once = null; stage = "pick"; Object.assign(portal, { st: null, steps: {}, error: "" }); if (ctx.native.canPortalSync()) P.close().catch(() => {}); ctx.rerender(); });
    $("#ps-ext", el)?.addEventListener("click", () => { stage = "ext"; ctx.rerender(); });
    $("#ps-photo", el)?.addEventListener("click", () => { stage = "pick"; method = "img"; ctx.rerender(); setTimeout(() => $("#file-in")?.click(), 60); });
    $("#ps-retry", el)?.addEventListener("click", () => { portal.error = ""; ctx.rerender(); });
    $$("[data-eye]", el).forEach((b) => b.addEventListener("click", () => { const i = b.previousElementSibling; i.type = i.type === "password" ? "text" : "password"; }));
    if (!ctx.native.canPortalSync()) return;
    if (portal.saved === null) { portal.saved = {}; P.savedLogin().then((r) => { portal.saved = r || {}; if (r?.saved && stage === "portal") ctx.rerender(); }).catch(() => {}); }
    $("#ps-forget", el)?.addEventListener("click", async () => { await P.forgetLogin().catch(() => {}); portal.saved = {}; toast("Password forgotten on this phone", "success"); ctx.rerender(); });
    if (!portal.st && !portal.opening && !portal.error) {
      portal.opening = true;
      portalStart(P).then((st) => { portal.st = st; }).catch((e) => { portal.error = e.message || "Couldn't reach the EWU portal."; })
        .finally(() => { portal.opening = false; if (ctx.route() === "sync" && stage === "portal") ctx.rerender(); });
    }
    $("#ps-form", el)?.addEventListener("submit", async (e) => {
      e.preventDefault(); const fd = new FormData(e.target), f = Object.fromEntries(fd), b = e.target.querySelector("button.primary");
      const want = fd.getAll("part").map(String);
      if (!advise && !want.length) { portal.error = "Tick at least one thing to read."; ctx.rerender(); return; }
      if (!advise && !once) try { localStorage.setItem(PARTS_KEY, JSON.stringify(want)); } catch { /* private mode: ask again next time */ }
      portal.id = String(f.id || "").trim(); busy(b, true, "Signing in…");
      const useSaved = Boolean(portal.saved?.saved && portal.saved.id === portal.id && !f.password);
      const P0 = S().planner, { picks, unpinned } = planPicks(P0.courses, P0.pins || {});
      const stop = advise && (cfgProblem(ctx.content.data.settings.autoadvise) || (ctx.C.autoAdvise !== true ? "Your account doesn't have Advising Assist. Ask an admin." : !picks.length ? "Pin a section for each course in the planner first." : ""));
      if (stop) { busy(b, false); portal.error = stop; ctx.rerender(); return; }
      try {
        if (portal.st.login !== false) await portalSignIn(P, { id: portal.id, password: f.password, answer: f.answer, useSaved });
        if (f.remember && f.password) P.rememberLogin({ username: portal.id, password: f.password }).then(() => { portal.saved = { id: portal.id, saved: true }; }).catch(() => {});
        if (advise) {
          busy(b, true, "Adding your sections…");
          const res = await runAssist(P, picks);
          await P.close().catch(() => {});
          Object.assign(portal, { st: null, steps: {}, error: "" }); advise.result = { ...res, unpinned };
          ctx.logEvent?.("Academic", "calcheck", res.missing.length ? "orange" : "green", "Advising Assist", `${res.done.length} of ${picks.length} sections added`, "#/planner");
          ctx.rerender(); return;
        }
        once = null; portal.error = ""; portal.steps = {}; stepsFor(want).forEach((l) => { portal.steps[l] = "waiting"; }); ctx.rerender();
        portal.notes = {};
        // From the student's first semester; finished semesters whose classes are already here aren't read again.
        const St0 = S(), have = (St0.portalAtt?.sems || []).filter((x) => ctx.semPhase(x.sem) === "past" && !St0.semLog?.[x.sem]?.attendance?.error && x.courses.length && x.courses.every((c) => c.days.length)).map((x) => x.sem);
        const got = await portalRead(P, (label, v, note) => { portal.steps[label] = v; portal.notes[label] = note || ""; paintSteps(); }, want, { from: semKey(admitSem(portal.id)), have });
        await P.close().catch(() => {});
        Object.assign(portal, { st: null, steps: {} });
        const list = [...apiToParsed(got.api), ...got.pages.map((pg) => ctx.parsePortalText(pg.text, pg.kind))];
        const ex = apiExtras(got.api), merged = mergeResults(list);
        if (ex.ledger) merged.ledger = ex.ledger; // the portal's own balance beats the page read
        Object.assign(merged, { portalAtt: ex.portalAtt, portalOffered: ex.portalOffered }); merged.semLog = semEntries(got.api, merged);
        const names = [got.api?.semesters?.length && `class schedule (${got.api.semesters.length} semesters)`, (got.api?.offered?.length || ex.portalOffered) && "offered courses", ex.portalAtt && "attendance", ...got.pages.map((pg) => pg.page)].filter(Boolean);
        // Nothing new to review: keep the report, and say whether that's because it's all here or because it failed.
        if (isEmptyResult(merged) && got.api) {
          const bad = merged.semLog.find((l) => l.error), why = bad?.error || got.api.attendanceError || got.api.error;
          S().semLog = logSync(S().semLog || {}, merged.semLog, new Date().toISOString()); ctx.save();
          if (!why && have.length) toast("Already up to date", "success", "Finished semesters are saved here, and the portal has nothing new.");
          else portal.error = why ? `The portal didn't give your data: ${why}. Try again in a few minutes.` : "Signed in, but the portal has no data for the parts you picked.";
          ctx.rerender(); return;
        }
        const r = finishParse(list, `EWU portal (${names.join(", ")})`, "", merged);
        if (r) toast("Read from the EWU portal", "success", "Check everything and press Save.");
        else { portal.error = "Signed in, but no academic pages could be read. Try again, or use a screenshot."; ctx.rerender(); }
      } catch (x) {
        busy(b, false);
        portal.error = x.message || "Sign-in failed."; portal.st = x.status?.first ? x.status : portal.st; portal.steps = {};
        if (!x.field && !x.status) { portal.st = null; P.close().catch(() => {}); }
        ctx.rerender();
      }
    });
  }

  /* ───────── Extension bridge (extension/bridge.js) ───────── */
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || typeof e.data !== "object") return;
    if (e.data.type === "EWUD_EXT_READY") {
      extDetected = true;
      if (ctx.route() === "sync" && stage === "ext") ctx.rerender();
    }
    if (e.data.type === "EWUD_EXT_DATA") importExtPages(e.data.payload?.pages || []);
  });
  function importExtPages(list) {
    if (!list.length) { toast("No portal pages saved yet", "warn", "Open the portal and the extension saves each page."); return null; }
    return finishParse(list.map((pg) => ctx.parsePortalText(pg.text || "")), `extension (${list.map((p) => p.page).join(", ")})`);
  }
  function requestExtension() { window.postMessage({ type: "EWUD_APP_REQUEST" }, location.origin); }
  window.postMessage({ type: "EWUD_APP_PING" }, location.origin);
  /* The extension popup's "Send to EWUdiots" opens app.html#ext=<base64url JSON>.
     It works on any domain, and a URL fragment is never sent to a server. */
  function takeExtHandoff() {
    const m = location.hash.match(/^#ext=([\w-]+)/);
    if (!m) return;
    history.replaceState(null, "", "#/sync");
    try {
      const bin = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
      importExtPages(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))).pages || []);
    } catch { toast("Couldn't read the data from the extension", "error", "Press Send to EWUdiots again."); }
    ctx.rerender();
  }
  /* Pages the extension saved to this account: open them for review, then empty the inbox. */
  let inboxBusy = false;
  async function checkInbox() {
    if (inboxBusy || !ctx.C.user || pending || ctx.modalOpen()) return; // never replace a review that's open
    inboxBusy = true;
    try {
      const rows = await ctx.cloud.fetchInbox();
      if (!rows.length) return false;
      const latest = new Map(); // newest copy of each page kind wins
      rows.flatMap((r) => r.pages || []).forEach((p) => latest.set(p.kind || p.page, p));
      const ids = rows.map((r) => r.id), r = importExtPages([...latest.values()]);
      if (!r) { await ctx.cloud.clearInbox(ids); return false; } // nothing usable in them
      r.inboxIds = ids; // deleted from the account once you Save or Discard
      toast("Portal pages from your Chrome extension", "info", "Check them and press Save.");
      return true;
    } catch (e) { console.warn("Inbox check failed", e); return false; }
    finally { inboxBusy = false; }
  }
  return { importPortalMarks, takeExtHandoff, checkInbox, openSync: (m) => { method = m; stage = m === "img" ? "pick" : m === "txt" ? "paste" : m === "portal" ? "portal" : "ext"; ctx.go("#/sync"); } };
}
