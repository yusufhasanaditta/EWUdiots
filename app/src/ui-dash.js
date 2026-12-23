/* The student Home: the next class as a trip (when to leave, where, when it ends), quick actions, today as a route with
   stops, the attendance meter, payments, and what the last portal sync changed. One responsive layout for every width.
   Rules (risk, gaps, leave time, sync diff, rollover) are in src/smart.ts; the day route is shared with the Routine page. */
import { tideHtml, hourglassHtml, sandLeft, fillOf } from "./tide.ts";
import { attendanceRoom } from "./portaldata.ts";
import { riskOf, leaveBy, withGaps, rolloverTo } from "./smart.ts";

export function install(ctx, { homeLite, eventsCard, classNote, needsVerify }) {
  const { pages, icon, esc, $, $$, toast } = ctx;
  const S = () => ctx.S, t = ctx.t;
  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const sem = (s) => esc(String(s || "").replace("-", " "));
  const semAfter = (s) => { const [k, y] = String(s).split("-"); return k === "Spring" ? `Summer-${y}` : k === "Summer" ? `Fall-${y}` : `Spring-${Number(y) + 1}`; };
  const pl = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
  const ago = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 6e4)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${pl(Math.round(m / 1440), "day")} ago`; };

  /* ───────── A day as a route: classes are stops, free time is the road between them ─────────
     opts.now: minute of the day when it's today (stops behind you are done); day: ISO date, for attendance; edit: show edit buttons. */
  ctx.dayRoute = (blocks, { now = -1, day = "", edit = false } = {}) => `<ol class="dr">${withGaps(blocks).map((x) => {
    if (x.kind === "gap") return `<li class="dr-gap${now >= x.to ? " past" : ""}"><span class="dr-t"></span><span class="dr-rail" aria-hidden="true"></span><span class="dr-free">${icon("coffee", "sm")} ${dur(x.to - x.from)} free</span></li>`;
    const b = x.b, live = b.s <= now && now < b.e, past = now >= 0 && b.e <= now, key = `${day}|${b.start}`;
    const v = day && S().attendance[b.code]?.marks?.[key], note = day && (S().classNotes || {})[`${b.code}|${key}`], ask = day && past && b.start;
    return `<li class="dr-stop${live ? " live" : ""}${past ? " past" : ""}" style="--cc:${ctx.colorFor(b.code)}"><span class="dr-t num">${ctx.fmtShort(b.s)}<small>${ctx.fmtShort(b.e)}</small></span><span class="dr-rail" aria-hidden="true"><i></i></span>
      <div class="dr-body"><a class="dr-link" href="#/course?c=${encodeURIComponent(b.code)}"><b>${esc(b.code)}${b.lab ? " Lab" : ""}</b>${live ? '<span class="pill purple">Now</span>' : v ? `<span class="pill ${v === "p" ? "green" : v === "a" ? "red" : ""}">${v === "p" ? "Present" : v === "a" ? "Absent" : "Cancelled"}</span>` : ""}
          <span class="dr-sub">${icon("room", "sm")} ${esc(ctx.baseRoom(b.room) || "Room TBA")}${b.title ? ` · ${esc(b.title)}` : ""}</span>${note ? `<span class="dr-sub">${icon("notes", "sm")} ${esc(note)}</span>` : ""}</a>
        ${ask || edit ? `<div class="dr-act">${ask && !v ? `<button class="btn sm dr-p" data-am="${esc(b.code)}" data-k="${esc(key)}" data-v="p">${icon("check", "sm")} Present</button><button class="btn sm dr-a" data-am="${esc(b.code)}" data-k="${esc(key)}" data-v="a">${icon("x", "sm")} Absent</button>` : ""}
          ${ask ? `<button class="btn sm ghost" data-cn="${esc(b.code)}" data-k="${esc(key)}" aria-label="Note what ${esc(b.code)} covered">${icon("edit", "sm")} Note</button>` : ""}
          ${edit ? `<button class="btn sm ghost" data-edit="${esc(b.id)}" aria-label="Edit ${esc(b.code)}">${icon("edit", "sm")} Edit</button>` : ""}</div>` : ""}</div></li>`;
  }).join("")}</ol>`;
  ctx.mountDayRoute = (el) => {
    $$("[data-am]", el).forEach((b) => b.addEventListener("click", () => ctx.attendance.mark(b.dataset.am, b.dataset.k, b.dataset.v)));
    $$("[data-cn]", el).forEach((b) => b.addEventListener("click", () => classNote(b.dataset.cn, b.dataset.k)));
  };

  /* ───────── The next semester has started: offer the switch, never do it silently ───────── */
  ctx.rolloverCard = () => {
    const next = S().demo ? "" : rolloverTo(S(), isoOf(new Date()));
    return next ? `<section class="alert green hm-roll"><span class="a-ic">${icon("sparkle")}</span><div class="grow"><b>${sem(next)} has started</b><p>Make it your current routine. ${sem(S().routineSem)} stays under past semesters.</p></div><button class="btn sm primary" data-rollover="${esc(next)}">Switch to ${sem(next)}</button></section>` : "";
  };
  ctx.mountRollover = (el) => $("[data-rollover]", el)?.addEventListener("click", (e) => {
    const St = S(), next = e.currentTarget.dataset.rollover, gone = new Set((St.dropped || []).filter((d) => d.sem === next).map((d) => d.code));
    if (St.routineSem && St.routine.length) St.history = { ...St.history, [St.routineSem]: St.routine.map(({ id, ...r }) => r) };
    St.routine = St.history[next].filter((r) => !gone.has(r.code)).map((r) => ({ ...r, id: ctx.uid() })); St.routineSem = next;
    ctx.logEvent("Academic", "calendar", "green", `${next.replace("-", " ")} is your current semester`, "Your last semester's routine is kept under past semesters.", "#/routine");
    ctx.save(); ctx.rerender(); toast(`${next.replace("-", " ")} is now your routine`, "success");
  });

  /* ───────── The trip card ───────── */
  const stop = (cls, label, time, sub = "") => `<li class="${cls}"><i aria-hidden="true"></i><span>${label}</span><b class="num">${time}</b>${sub ? `<small>${sub}</small>` : ""}</li>`;
  function tripCard(nc) {
    const at = (() => { const d = new Date(); d.setSeconds(0, 0); return d.getTime() + nc.mins * 6e4; })(), start = nc.live ? at - (nc.e - nc.s) * 6e4 : at;
    const today = nc.mins < 1440 && new Date(at).toDateString() === new Date().toDateString(), prof = ctx.facName(nc.faculty), room = ctx.baseRoom(nc.room);
    // Leaving home matters only for the first class of a day; between classes the walk does.
    const same = ctx.expand(ctx.activeRoutine()).filter((b) => b.day === nc.day && b.e <= nc.s && b.room).sort((a, b) => b.e - a.e)[0];
    const travel = Number(S().settings.travelMin) || 0, leave = same ? null : leaveBy(nc.s, travel), walk = same && room ? ctx.campus.walkBetween(same.room, nc.room) : null;
    const nowM = new Date().getHours() * 60 + new Date().getMinutes(), go = !nc.live && today && leave !== null && nowM >= leave;
    const where = room && ctx.campus.where(room)?.block, go01 = nc.live ? fillOf(Date.now(), start, at) : 1 - sandLeft(Date.now(), start);
    const first = nc.live ? "" : leave !== null ? stop(`t0${go ? " hot" : ""}`, go ? "Leave now" : "Leave home", ctx.fmtShort(leave)) : walk ? stop("t0", `From ${esc(ctx.baseRoom(same.room))}`, `${Math.max(1, Math.round(walk / 60))} min`, "walk") : `<li class="t0 set"><i aria-hidden="true"></i><span>Leave home</span><a href="#/alarms?travel=1">Set time</a></li>`;
    return `<section class="trip${nc.live ? " is-live" : ""}${go ? " is-go" : ""}" data-at="${at}" data-start="${start}" data-live="${nc.live ? 1 : 0}" style="--go:${go01.toFixed(3)}">${nc.live ? tideHtml(go01, { id: "nc-tide", bubbles: 7, cls: "on-violet" }) : ""}
      <div class="trip-top"><span class="trip-chip">${icon(nc.live ? "school" : go ? "alert" : "clock", "sm")} ${go ? "Time to leave" : nc.live ? t("In class now") : t("Next class")}</span><span class="trip-day">${nc.live || today ? t("Today") : nc.mins < 2880 && new Date(at).getDay() === (new Date().getDay() + 1) % 7 ? t("Tomorrow") : new Date(at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</span></div>
      <a class="trip-main" href="#/course?c=${encodeURIComponent(nc.code)}"><span class="min0"><b class="trip-code">${esc(nc.code)}${nc.lab ? " Lab" : ""}</b><span class="trip-title">${esc([nc.title, prof].filter(Boolean).join(" · "))}</span></span>
        <span class="trip-cd" id="nc-cd">${nc.mins < 1440 ? `<b class="num">${nc.mins < 60 ? nc.mins : Math.floor(nc.mins / 60)}</b><small>${nc.mins < 60 ? "min" : `h ${nc.mins % 60} m`}</small>` : `<b class="num">${ctx.fmtShort(nc.s)}</b><small>${nc.s >= 720 ? "PM" : "AM"}</small>`}</span>${!nc.live && nc.mins < 60 ? hourglassHtml(sandLeft(Date.now(), at), { id: "nc-hg" }) : ""}</a>
      <ol class="trip-route">${first}${stop("t1", nc.live ? "Started" : "Class starts", ctx.fmtShort(nc.s), esc(room || "Room TBA"))}${stop("t2", "Ends", ctx.fmtShort(nc.e))}</ol>
      <div class="trip-act">${where ? `<a class="btn sm trip-go" href="#/map?to=${encodeURIComponent(room)}${same && !nc.live ? `&from=room:${encodeURIComponent(ctx.baseRoom(same.room))}` : ""}">${icon("map", "sm")} ${t("Directions")}</a>` : ""}<a class="btn sm trip-alt" href="#/alarms">${icon("bell", "sm")} Reminders</a></div></section>`;
  }
  /* No class ahead: nothing synced yet, the semester is over, or a long holiday. */
  function restCard() {
    const St = S(), today = isoOf(new Date());
    if (!St.routine.length) return `<section class="trip is-rest"><div class="trip-top"><span class="trip-chip">${icon("calendar", "sm")} No routine yet</span></div><b class="trip-code">Add your routine</b><p class="trip-title">Sync your Class Schedule and your next class, room and countdown show here.</p><div class="trip-act"><a class="btn sm trip-go" href="#/sync">${icon("sync", "sm")} Sync portal</a><a class="btn sm trip-alt" href="#/routine?add=1">${icon("plus", "sm")} Add by hand</a></div></section>`;
    const cur = ctx.acal?.semInfo().range, over = Boolean(cur?.end && today > cur.end), key = ctx.semesterKey(St.routineSem);
    const synced = Object.keys(St.history || {}).filter((k) => St.history[k]?.length && ctx.semesterKey(k) > key).sort((a, b) => ctx.semesterKey(a) - ctx.semesterKey(b))[0], next = synced || semAfter(St.routineSem);
    const r = ctx.acal?.semInfo(next).range, known = r?.exact || St.semDates?.[next]?.start, date = known && r.start > today ? r.start : "";
    const days = date ? Math.round((new Date(date + "T00:00:00") - new Date(today + "T00:00:00")) / 864e5) : 0;
    return `<section class="trip is-rest"><div class="trip-top"><span class="trip-chip">${icon("sun", "sm")} ${over ? "Semester break" : "No classes ahead"}</span>${days ? `<span class="trip-day">${pl(days, "day")} to go</span>` : ""}</div>
      <b class="trip-code">${over ? `${sem(St.routineSem)} classes are over` : "Nothing in the next two weeks"}</b><p class="trip-title">${date ? `${sem(next)} classes start ${esc(new Date(date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }))}.` : over ? `We'll show the first class of ${sem(next)} once its dates are out.` : "Your routine picks up again after the holidays."}</p>
      <div class="trip-act">${synced ? `<a class="btn sm trip-go" href="#/routine?sem=${encodeURIComponent(synced)}">${icon("calendar", "sm")} See ${sem(synced)} routine</a>` : `<a class="btn sm trip-go" href="#/planner">${icon("calcheck", "sm")} Plan ${sem(next)}</a>`}<a class="btn sm trip-alt" href="#/calendar">${icon("calendar", "sm")} Calendar</a></div></section>`;
  }

  /* ───────── Cards ───────── */
  const card = (cls, title, link, body) => `<section class="card hm-card ${cls}"><div class="card-h"><h2>${t(title)}</h2>${link ? `<a class="see" href="${link[0]}">${t(link[1])}</a>` : ""}</div>${body}</section>`;
  // The portal's own count wins over marks made in the app, so Home always agrees with the Attendance page.
  const official = (code, min) => {
    const c = S().portalAtt?.sems?.find((x) => x.sem === S().routineSem)?.courses.find((x) => x.code === code); if (!c?.total) return null;
    const pct = Math.round((100 * c.present) / c.total), room = attendanceRoom(c.present, c.total, min);
    return { held: c.total, pct, finalPct: room.needAttend ? Math.min(pct, min - 1) : Math.max(pct, min), left: 1, canMiss: room.canMiss };
  };
  const risks = () => [...new Set(ctx.activeRoutine().map((r) => r.code))].map((code) => { const min = ctx.attendance.minOf(code), st = official(code, min) || ctx.attendance.stats(code); return { code, st, min, r: riskOf(st, min) }; }).filter((x) => x.st.held);
  const RANK = { below: 0, last: 1, careful: 2, safe: 3, done: 4 };
  function meterCard(list) {
    if (!list.length) return card("hm-att", "Attendance meter", null, `<p class="small muted">Mark a class or sync your attendance, and this shows how many you can still miss in each course.</p><a class="btn sm outline mt-s" href="${ctx.syncHref("attendance")}">${icon("sync", "sm")} Sync attendance</a>`);
    return card("hm-att", "Attendance meter", ["#/attendance", "See all"], `<ul class="am">${list.slice().sort((a, b) => RANK[a.r.level] - RANK[b.r.level] || a.st.canMiss - b.st.canMiss).slice(0, 5).map(({ code, st, min, r }) => { const pct = st.pct ?? st.finalPct ?? 0;
      return `<li><a href="#/course?c=${encodeURIComponent(code)}&tab=attendance"><b>${esc(code)}</b><span class="am-bar ${r.tone}" role="img" aria-label="${pct}% attended, ${min}% needed"><i style="transform:scaleX(${pct / 100})"></i><em style="left:${min}%"></em></span><span class="num am-pct">${pct}%</span><span class="pill ${r.tone}">${r.label}</span></a></li>`; }).join("")}</ul>
      <p class="xs mt-s">The line marks the minimum. “Can miss” is how many absences you have to spare.</p>`);
  }
  function moneyCard() {
    const St = S(), L = St.ledger, next = ctx.nextPayment(), d = next ? ctx.daysUntil(next.due) : null, due = L ? L.due : null;
    if (!next && due === null) return card("hm-pay", "Payments", null, `<p class="small muted">Sync fees to see your balance and every payment date here.</p><a class="btn sm outline mt-s" href="${ctx.syncHref("fees")}">${icon("sync", "sm")} Sync fees</a>`);
    const tone = d !== null ? (d <= 3 ? "red" : d <= 10 ? "orange" : "blue") : due > 0 ? "orange" : "green";
    return card("hm-pay", "Payments", ["#/fees", "Ledger"], `<a class="hm-due" href="${next ? "#/fee" : "#/fees"}"><span class="min0"><b class="num">${ctx.fmtMoney(next ? next.amount : due)}</b><small>${next ? `Pay by ${esc(ctx.fmtDate(next.due))}${next.late ? ", late fee included" : ""}` : due > 0 ? "Balance due on the portal" : "Nothing due"}</small></span>
      <span class="pill ${tone}">${d !== null ? (d === 0 ? "Due today" : d === 1 ? "Due tomorrow" : `${d} days left`) : due > 0 ? "Due" : "All paid"}</span></a>${next && due !== null && due !== next.amount ? `<p class="xs mt-s">Balance on the portal ledger: <b class="num">${ctx.fmtMoney(due)}</b></p>` : ""}`);
  }
  const PART = [["schedule", "calendar", "Routine"], ["attendance", "checkc", "Attendance"], ["fees", "wallet", "Fees"], ["academic", "bars", "Grades"], ["offered", "books", "Offered"]];
  /* Opens the portal sign-in with only these parts ticked (the student still signs in and answers EWU's sum). */
  ctx.syncHref = (part) => `#/sync${part ? `?parts=${part}` : ""}`;
  function syncCard() {
    const St = S(), at = St.syncAt || {}, log = St.syncLog, last = St.lastImport, old = last && Date.now() - new Date(last) > 7 * 864e5;
    if (!last) return "";
    return card("hm-sync", "Portal sync", ["#/sync", "Sync all"], `<p class="hm-sy ${old ? "old" : ""}"><span class="hm-dot" aria-hidden="true"></span>Last synced ${ago(last)}${old ? ". Seats, bills and attendance may have moved" : ""}</p>
      ${log ? (log.changes.length ? `<ul class="hm-diff">${log.changes.slice(0, 4).map((c) => `<li><a href="${esc(c.href)}"><span class="hm-dot ${esc(c.tone)}" aria-hidden="true"></span>${esc(c.text)}</a></li>`).join("")}${log.changes.length > 4 ? `<li class="xs">and ${log.changes.length - 4} more</li>` : ""}</ul>` : `<p class="small muted mt-s">${log.first ? "First sync done. Next time, changes are listed here." : "Nothing changed in the last sync."}</p>`) : ""}
      <div class="hm-parts" role="group" aria-label="Sync one part">${PART.map(([id, ic, l]) => `<a href="${ctx.syncHref(id)}" aria-label="Sync ${l}, ${at[id] ? ago(at[id]) : "not synced yet"}">${icon(ic, "sm")}<b>${t(l)}</b><small>${at[id] ? ago(at[id]).replace(" ago", "") : "Not yet"}</small></a>`).join("")}</div>`);
  }
  /* Next semester: the newest course list, what you've picked against the credit load, one tap into the planner. */
  function semCard() {
    const idx = ctx.C.offeredSems, St = S(), P = St.planner;
    if (!idx) { ctx.loadOfferedIndex().then(() => { if (ctx.route() === "home") ctx.rerender(); }); return `<div class="skel hm-skel"></div>`; }
    const x = idx.find((s) => s.sem === P.sem) || idx.find((s) => s.sem === ctx.nextSemesterGuess()) || idx[0];
    if (!x) return "";
    if (P.courses.length && P.sem === x.sem && !ctx.catalogOf(x.sem)) ctx.loadOffered(x.sem); // credits come from the list
    const L = { min: St.rules.minCredit || 9, max: St.rules.maxCredit || 15 }, mine = P.sem === x.sem ? P.courses : [], watched = (St.seatRadar || []).length;
    const cr = mine.reduce((a, c) => a + (ctx.offered()[c]?.cr || 3), 0), ok = cr >= L.min && cr <= L.max;
    return card("hm-next", "Next semester", ["#/offered", "Courses"], `<a class="lrow" href="#/planner"><span class="itile green">${icon("calcheck")}</span><span class="body"><b>${sem(x.sem)} course list is out</b><span>${mine.length ? `${cr} credits picked, take ${L.min}–${L.max}` : `${x.courses ? `${x.courses} courses. ` : ""}Pick ${L.min}–${L.max} credits`}</span></span>${icon("chevR", "chev")}</a>
      ${mine.length ? ctx.bar(Math.min(100, (100 * cr) / L.max), ok ? "green" : "amber") : ""}${watched ? `<a class="lrow" href="#/seatradar"><span class="itile teal">${icon("bell")}</span><span class="body"><b>Watching ${pl(watched, "section")}</b><span>You get an alert when a seat opens</span></span>${icon("chevR", "chev")}</a>` : ""}`);
  }

  const ACTIONS = [["routine", "calendar", "purple", "Routine"], ["attendance", "checkc", "green", "Attendance"], ["fees", "wallet", "orange", "Ledger"], ["offered", "book", "blue", "Offered"], ["vault", "vault", "yellow", "Notes"],
    ["planner", "listcheck", "green", "Advising"], ["faculty", "users", "purple", "Faculty"], ["map", "map", "blue", "Map"], ["grades", "bars", "purple", "CGPA"], ["tasks", "clipboard", "red", "Deadlines"]];

  pages.home = () => {
    if (S().role !== "student") return homeLite();
    const St = S(), now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(), day = isoOf(now);
    const nc = ctx.nextClass(), today = ctx.acal ? ctx.acal.classesOn(day) : [], off = ctx.acal?.offReason(day) || "";
    const { cgpa } = ctx.cgpaOf(St.grades), shown = cgpa || St.profile?.cgpa || 0, streak = ctx.study.streak();
    const open = St.tasks.filter((x) => !x.done), dueToday = open.filter((x) => new Date(x.due).toDateString() === now.toDateString()).length;
    const soon = open.filter((x) => new Date(x.due) > now - 864e5).sort((a, b) => new Date(a.due) - new Date(b.due)).slice(0, 3);
    const R = risks(), bad = R.filter((x) => x.r.tone === "red").length, next = ctx.nextPayment(), payIn = next ? ctx.daysUntil(next.due) : 99;
    const leftN = today.filter((b) => b.e > nowM).length;
    const chips = [["#/routine", "calendar", today.length ? (leftN ? `${pl(leftN, "class", "classes")} left today` : "Classes done today") : "No classes today", ""],
      payIn <= 10 && ["#/fee", "wallet", payIn <= 0 ? "Fee due today" : `Fee due in ${pl(payIn, "day")}`, payIn <= 3 ? "red" : "orange"], bad && ["#/attendance", "alert", `${pl(bad, "course")} at risk`, "red"],
      dueToday && ["#/tasks", "clipboard", `${dueToday} due today`, "orange"], shown && ["#/whatif", "bars", `CGPA ${shown.toFixed(2)}`, ""], ["#/me", "flame", `${streak}-day streak`, ""]].filter(Boolean);
    const b = ctx.content.banner(), img = String(b?.image || "").startsWith("https://");
    const banner = b ? `<div class="alert ${b.tone || "purple"} admin-banner${img ? " has-img" : ""}">${img ? `<img class="bn-img" src="${esc(b.image)}" alt="" loading="lazy">` : ""}<span class="a-ic">${icon(b.tone === "red" ? "alert" : "megaphone")}</span><div class="grow"><b>${esc(b.title || "From the EWUdiots team")}</b><p>${esc(b.text)}</p></div>${b.link ? `<a class="btn sm" href="${esc(b.link)}" ${/^https:/.test(b.link) ? 'target="_blank" rel="noopener"' : ""}>${esc(b.cta || "Open")}</a>` : ""}</div>` : "";
    const U = ctx.C.update, up = !U ? "" : ctx.native.isNative
      ? `<a class="alert green update-card" href="${esc(U.url)}" data-update target="_blank" rel="noopener"><span class="a-ic">${icon("download")}</span><div class="grow"><b>Update available: EWUdiots ${esc(U.version)}</b><p>Tap to update. Your data stays.</p></div>${icon("chevR")}</a>`
      : `<div class="alert green update-card"><span class="a-ic">${icon("download")}</span><div class="grow"><b>Update available: EWUdiots ${esc(U.version)}</b><p>Refresh to load it. Your data stays.</p></div><button class="btn sm primary" id="home-upd-refresh">${icon("reset", "sm")} Refresh</button></div>`;
    const verify = needsVerify() ? `<a class="alert green" href="#/profile?verify=1"><span class="a-ic">${icon("shield")}</span><div class="grow"><b>Verify your student account</b><p>Scan your EWU ID card once to get the verified badge.</p></div>${icon("chevR")}</a>` : "";
    const todayBody = today.length ? ctx.dayRoute(today, { now: nowM, day })
      : off ? `<div class="cg-off-banner"><span class="itile red">${icon("sun")}</span><div><b>${esc(ctx.acal.short(off))}</b><p class="small">University holiday, no classes.</p></div></div>`
        : `<div class="hm-free"><img src="/img/mascot-reading.webp" alt="" width="88" height="88" loading="lazy"><div><b>No classes today</b><p class="small muted">A good day to get ahead.</p><a class="btn sm outline mt-s" href="#/focus">${icon("target", "sm")} Start a focus session</a></div></div>`;
    const tasks = card("hm-tasks", "Due soon", ["#/tasks", "See all"], soon.length ? soon.map((x) => ctx.taskLine(x, { compact: true })).join("") : `<p class="small muted">No deadlines coming up. <a href="#/tasks?add=1">Add one</a></p>`);
    const campus = `${ctx.notices.homeCard() || ""}${ctx.acal?.homeCard() || ""}${eventsCard()}`;
    return `<div class="hm-page"${St.settings.lang === "bn" ? ' lang="bn"' : ""}>${up}${banner}${ctx.demoBanner()}
      <header class="hm-top greet">${ctx.myAvatar("", "a", 'href="#/profile" aria-label="Your profile"')}<div class="min0"><p>${t(ctx.greeting())}</p><h1 class="ellipsis">${esc(ctx.firstName())}</h1></div></header>
      <div class="hm-find"><button class="hm-search" type="button" id="hm-q">${icon("search")}<span>${t("Search courses, rooms, teachers")}</span></button><a class="hm-ask" href="#/ask" aria-label="Ask EWUdiots">${icon("sparkle")}<span>${t("Ask EWUdiots")}</span></a></div>
      <nav class="hm-acts" aria-label="Quick actions">${ACTIONS.map(([id, ic, tone, l]) => `<a data-kubai-trigger href="#/${id}">${ctx.tileIcon(ic, tone)}<span>${t(l)}</span></a>`).join("")}</nav>
      <div class="hm-chips">${chips.map(([h, ic, l, tone]) => `<a class="hm-chip ${tone}" href="${h}">${icon(ic, "sm")} ${l}</a>`).join("")}</div>
      ${ctx.rolloverCard()}${verify}
      <div class="hm-grid"><div class="hm-col">${nc ? tripCard(nc) : restCard()}${card("hm-today", "Today", ["#/routine", "Routine"], todayBody)}${tasks}${semCard()}</div>
        <div class="hm-col">${meterCard(R)}${moneyCard()}${syncCard()}</div></div>
      ${campus ? `<div class="hm-campus"><h2>${t("On campus")}</h2>${campus}</div>` : ""}${ctx.community.homeNews()}</div>`;
  };

  // The countdown ticks every second while Home is open.
  let timer = 0;
  pages.home.mount = (el) => {
    clearInterval(timer);
    $("#home-upd-refresh", el)?.addEventListener("click", () => location.reload());
    $("#hm-q", el)?.addEventListener("click", ctx.palette);
    ctx.mountDayRoute(el); ctx.mountRollover(el);
    const trip = $(".trip[data-at]", el); if (!trip) return;
    const at = Number(trip.dataset.at), start = Number(trip.dataset.start), live = trip.dataset.live === "1", cd = $("#nc-cd", trip), glass = $("#nc-hg", trip), tide = $("#nc-tide", trip);
    const tick = () => {
      if (!document.body.contains(trip)) return clearInterval(timer);
      const now = Date.now(), left = Math.max(0, Math.round((at - now) / 1000));
      if (!left) { clearInterval(timer); return ctx.rerender(); }
      const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60, two = (n) => String(n).padStart(2, "0");
      cd.innerHTML = `<b class="num">${h ? `${h}:${two(m)}` : m}:${two(s)}</b><small>${h ? "hours" : "min"} left</small>`;
      const sand = sandLeft(now, start);
      trip.style.setProperty("--go", (live ? fillOf(now, start, at) : 1 - sand).toFixed(4));
      tide?.style.setProperty("--fill", fillOf(now, start, at).toFixed(4));
      if (glass) { glass.style.setProperty("--sand", sand.toFixed(4)); glass.classList.toggle("is-flowing", sand > 0 && sand < 1); }
    };
    if (live || at - Date.now() < 864e5) { tick(); timer = setInterval(tick, 1000); }
  };
}
