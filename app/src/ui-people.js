/* Community and teaching features:
   · Blog: students, teachers and alumni write (tips, experiences, career, study…); readers mark posts "Helpful".
   · Jobs & internships: alumni and teachers post openings for students.
   · Mentors: alumni who offer mentoring; students send a request, the alumnus accepts with a reply.
   · Office hours: teachers publish office hours; students request a consultation.
   · Teaching hub (teachers): profile + office hours, consultation inbox, announcements to a course/section.
   · Alumni hub (alumni): mentoring switch, mentoring requests, own job posts.
   All writes go through Supabase RLS (migration 0009), which checks the account's role server-side. */
const CATS = [["tips", "Tips", "bulb"], ["experience", "Experience", "heart"], ["career", "Career", "briefcase"], ["study", "Study", "book"], ["campus", "Campus life", "building"], ["research", "Research", "brain"], ["other", "Other", "notes"]];
const ROLE_LBL = { student: "Student", faculty: "Teacher", alumni: "Alumni", admin: "EWUdiots team" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function install(ctx) {
  const { pages, icon, esc, $, $$, toast, openModal, closeModal, modalHead, busy, confirmModal } = ctx;
  const S = () => ctx.S, sb = () => ctx.cloud.sb, me = () => ctx.C.user, myRole = () => ctx.cloud.roleOf(me());
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const myName = () => S().profile?.name || (me()?.user_metadata?.name) || (me()?.email || "").split("@")[0];
  const ago = (d) => { const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : ctx.fmtDate(d); };
  // Signed-out or local-only: explain instead of failing.
  const gate = (why, roles) => {
    if (!ctx.cloud.enabled) return ctx.empty("icon:cloudoff", "Needs the EWUdiots server", "This build runs on this device only.");
    if (!me()) return ctx.empty("icon:user", "Sign in first", why, `<a class="btn primary" href="#/login?from=profile">${icon("user")} Sign in or create an account</a>`);
    if (roles && !roles.includes(myRole())) return ctx.empty("icon:lock", "Not for this account", `This page is for ${roles.map((r) => ROLE_LBL[r].toLowerCase()).join(" and ")} accounts.`);
    return "";
  };
  // Plain text → paragraphs, with safe https links.
  const prose = (t) => esc(t).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, "<br>").replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>')}</p>`).join("");
  const roleChip = (r) => `<span class="role-chip ${r}">${esc(ROLE_LBL[r] || r)}</span>`;
  const cache = {};
  const load = async (key, fn, force = false) => { if (!force && cache[key] && Date.now() - cache[key].at < 60e3) return cache[key].v; const v = await fn(); cache[key] = { at: Date.now(), v }; return v; };
  const later = (key, fn) => { if (cache[key]) return cache[key].v; load(key, fn).then(() => ctx.rerender()).catch((e) => { cache[key] = { at: Date.now(), v: { error: e.message } }; ctx.rerender(); }); return null; };
  const bust = (...keys) => keys.forEach((k) => delete cache[k]);
  const loading = `<div class="grid g2 mt">${[1, 2, 3, 4].map(() => '<div class="skel" style="height:130px"></div>').join("")}</div>`;

  /* ═════════ BLOG ═════════ */
  let bCat = "all", bQ = "";
  pages.blog = () => {
    const head = ctx.head("Blog", "Tips, stories and advice from EWU students, teachers and alumni.", me() && ["student", "faculty", "alumni"].includes(myRole()) ? `<a class="btn primary" href="#/write">${icon("edit")} Write</a>` : "");
    if (!ctx.cloud.enabled) return head + `<section class="card">${gate()}</section>`;
    const rows = later("blog", async () => ok(await sb().from("blog_feed").select("*").eq("status", "published").order("created_at", { ascending: false }).limit(200)));
    if (!rows) return head + loading;
    if (rows.error) return head + `<div class="alert red">${icon("alert")}<div><b>Couldn't load the blog</b><p>${esc(rows.error)}</p></div></div>`;
    const q = bQ.trim().toLowerCase(), list = rows.filter((p) => (bCat === "all" || p.category === bCat) && (!q || `${p.title} ${p.body} ${p.author_name}`.toLowerCase().includes(q)));
    const top = bCat === "all" && !q ? rows.slice().sort((a, b) => b.claps - a.claps)[0] : null;
    return `${head}<div class="row nowrap"><div class="searchbar grow">${icon("search")}<input class="input" id="bq" type="search" value="${esc(bQ)}" placeholder="Search posts" aria-label="Search posts"></div></div>
      <div class="chips mt-s">${[["all", "All", "grid"], ...CATS].map(([v, l, ic]) => `<button class="chip" data-bc="${v}" aria-pressed="${bCat === v}">${icon(ic, "sm")} ${l}</button>`).join("")}</div>
      ${top && top.claps ? `<a class="blog-lead mt" href="#/post?id=${top.id}"><span class="eyebrow">Most helpful</span><h2>${esc(top.title)}</h2><p>${esc(top.body.slice(0, 180))}…</p><span class="xs">${esc(top.author_name)} · ${roleChip(top.author_role)} · ${icon("thumb", "sm")} ${top.claps}</span></a>` : ""}
      <div class="blog-grid mt">${list.map((p) => `<a class="blog-card" href="#/post?id=${p.id}">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="" loading="lazy">` : `<span class="blog-ic">${icon((CATS.find((c) => c[0] === p.category) || CATS[6])[2])}</span>`}
        <div class="min0"><span class="pill">${esc((CATS.find((c) => c[0] === p.category) || CATS[6])[1])}</span><b>${esc(p.title)}</b><p class="xs">${esc(p.body.slice(0, 110))}…</p>
        <span class="xs">${esc(p.author_name)} · ${roleChip(p.author_role)} · ${ago(p.created_at)} · ${icon("thumb", "sm")} ${p.claps}</span></div></a>`).join("") || `<div class="card">${ctx.empty("icon:notes", "No posts here yet", "Be the first to share a tip.", me() ? `<a class="btn primary" href="#/write">${icon("edit")} Write a post</a>` : "")}</div>`}</div>`;
  };
  pages.blog.mount = (el) => {
    $("#bq", el)?.addEventListener("input", (e) => { bQ = e.target.value; clearTimeout(pages.blog.t); pages.blog.t = setTimeout(() => { ctx.rerender(); $("#bq")?.focus(); const i = $("#bq"); i && i.setSelectionRange(i.value.length, i.value.length); }, 250); });
    $$("[data-bc]", el).forEach((b) => b.addEventListener("click", () => { bCat = b.dataset.bc; ctx.rerender(); }));
  };
  pages.post = () => {
    const id = ctx.qparam("id"), back = ctx.subHead("Blog", "", "#/blog");
    const p = later(`post:${id}`, async () => ok(await sb().from("blog_feed").select("*").eq("id", id).maybeSingle()));
    if (!p) return back + loading;
    if (p.error || !p.id) return back + `<section class="card">${ctx.empty("icon:notes", "Post not found", "It may have been removed.")}</section>`;
    const clapped = cache[`clap:${id}`]?.v;
    if (me() && clapped === undefined) later(`clap:${id}`, async () => Boolean((ok(await sb().from("blog_claps").select("post_id").eq("post_id", id).eq("user_id", me().id))).length));
    return `${back}<article class="blog-read">${p.cover_url ? `<img class="blog-cover" src="${esc(p.cover_url)}" alt="">` : ""}
      <span class="pill">${esc((CATS.find((c) => c[0] === p.category) || CATS[6])[1])}</span><h1>${esc(p.title)}</h1>
      <div class="row nowrap author"><span class="avatar">${esc(ctx.initials(p.author_name))}</span><div><b>${esc(p.author_name)}</b><span class="xs" style="display:block">${roleChip(p.author_role)} · ${ago(p.created_at)} · ${Math.max(1, Math.round(p.body.split(/\s+/).length / 200))} min read</span></div></div>
      <div class="prose">${prose(p.body)}</div>
      <div class="row mt-l"><button class="btn ${clapped ? "primary" : "outline"}" id="clap" ${me() ? "" : "disabled"}>${icon("thumb")} Helpful · ${p.claps}</button><button class="btn ghost" id="share">${icon("share")} Share</button><span class="grow"></span>
        ${p.mine ? `<a class="btn ghost" href="#/write?id=${p.id}">${icon("edit")} Edit</a><button class="btn ghost" id="del">${icon("trash")}</button>` : me() ? `<button class="btn ghost" id="rep">${icon("flag")} Report</button>` : ""}</div></article>`;
  };
  pages.post.mount = (el) => {
    const id = ctx.qparam("id"), p = cache[`post:${id}`]?.v;
    $("#clap", el)?.addEventListener("click", async () => {
      const on = !cache[`clap:${id}`]?.v;
      try { if (on) ok(await sb().from("blog_claps").insert({ post_id: id })); else ok(await sb().from("blog_claps").delete().eq("post_id", id).eq("user_id", me().id)); bust(`post:${id}`, `clap:${id}`, "blog"); ctx.rerender(); } catch (e) { toast(e.message, "error"); }
    });
    $("#share", el)?.addEventListener("click", () => ctx.native.share({ title: p?.title, text: p?.title, url: `${ctx.SITE}/app.html#/post?id=${id}` }).then((r) => r === "copied" && toast("Link copied")).catch(() => {}));
    $("#del", el)?.addEventListener("click", () => confirmModal("Delete this post?", "It disappears for everyone.", "Delete", async () => { ok(await sb().from("blog_posts").delete().eq("id", id)); bust("blog"); ctx.go("#/blog"); toast("Post deleted", "info"); }, true));
    $("#rep", el)?.addEventListener("click", () => confirmModal("Report this post?", "The team will check it. Three reports hide a post until then.", "Report", async () => { await ctx.cloud.report(me().id, "blog", id, "Reported from the blog"); toast("Thanks, the team will check it", "info"); }, true, "flag"));
  };
  pages.write = () => {
    const back = ctx.subHead("Write a post", "Shown with your name and role", "#/blog"), g = gate("Sign in to write for the blog.", ["student", "faculty", "alumni"]);
    if (g) return back + `<section class="card">${g}</section>`;
    const id = ctx.qparam("id"), p = id ? cache[`post:${id}`]?.v || {} : {};
    return `${back}<form class="card stack" id="wf" style="max-width:760px;margin:0 auto" novalidate>
      <label class="field">Title<input class="input" name="title" required minlength="5" maxlength="140" value="${esc(p.title || "")}" placeholder="5 things I wish I knew before my first semester"></label>
      <label class="field">Category<select class="select" name="category">${CATS.map(([v, l]) => `<option value="${v}" ${p.category === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="field">Your post<textarea class="input" name="body" rows="14" required minlength="40" maxlength="20000" placeholder="Write freely. Leave an empty line between paragraphs.">${esc(p.body || "")}</textarea><span class="hint" id="wc">0 words</span></label>
      <label class="field">Cover image link (optional, https)<input class="input" name="cover_url" type="url" pattern="https://.+" value="${esc(p.cover_url || "")}"></label>
      <p class="xs">Be kind and honest. No personal attacks or private information about others. Posts can be reported and hidden.</p>
      <div class="row"><span class="grow"></span><button class="btn primary lg">${icon("check")} ${id ? "Save changes" : "Publish"}</button></div></form>`;
  };
  pages.write.mount = (el) => {
    const f = $("#wf", el); if (!f) return;
    const wc = () => { $("#wc", el).textContent = `${f.body.value.trim().split(/\s+/).filter(Boolean).length} words`; }; f.body.addEventListener("input", wc); wc();
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(f)), b = f.querySelector("button.primary"), id = ctx.qparam("id");
      if (d.title.trim().length < 5) return toast("Give it a title (5+ characters)", "warn"); if (d.body.trim().length < 40) return toast("Write a little more (40+ characters)", "warn");
      busy(b, true, "Publishing…");
      try {
        const row = { title: d.title.trim(), body: d.body.trim(), category: d.category, cover_url: d.cover_url.trim(), updated_at: new Date().toISOString() };
        const r = id ? ok(await sb().from("blog_posts").update(row).eq("id", id).select("id").single()) : ok(await sb().from("blog_posts").insert({ ...row, author_name: myName().slice(0, 80) }).select("id").single());
        bust("blog", `post:${r.id}`); toast(id ? "Saved" : "Published", "success"); ctx.study?.award?.(15, "blog post"); ctx.go(`#/post?id=${r.id}`);
      } catch (err) { busy(b, false); toast(/limit|row-level/i.test(err.message) ? "You've posted a lot today. Try again tomorrow." : err.message, "error"); }
    });
  };

  /* ═════════ JOBS & INTERNSHIPS ═════════ */
  let jKind = "all";
  pages.jobs = () => {
    const can = me() && ["alumni", "faculty"].includes(myRole());
    const head = ctx.head("Jobs & internships", "Openings shared by EWU alumni and teachers.", can ? `<button class="btn primary" id="jnew">${icon("plus")} Post an opening</button>` : "");
    const g = gate("Sign in to see openings shared by alumni and teachers."); if (g) return head + `<section class="card">${g}</section>`;
    const rows = later("jobs", async () => ok(await sb().from("job_posts").select("*").neq("status", "hidden").order("created_at", { ascending: false }).limit(200)));
    if (!rows) return head + loading;
    const list = (rows.error ? [] : rows).filter((j) => jKind === "all" || j.kind === jKind);
    return `${head}<div class="chips">${[["all", "All"], ["job", "Jobs"], ["internship", "Internships"], ["part-time", "Part-time"], ["research", "Research"]].map(([v, l]) => `<button class="chip" data-jk="${v}" aria-pressed="${jKind === v}">${l}</button>`).join("")}</div>
      <div class="grid g2 mt">${list.map((j) => { const closed = j.status === "closed" || (j.deadline && ctx.daysUntil(j.deadline) < 0); return `<article class="card job ${closed ? "dim" : ""}"><div class="row nowrap top"><span class="itile ${j.kind === "internship" ? "green" : j.kind === "research" ? "purple" : "blue"}">${icon(j.kind === "research" ? "brain" : "briefcase")}</span>
        <div class="grow min0"><b style="font-size:16px">${esc(j.title)}</b><p class="small muted">${esc(j.company)} · ${esc(j.location)}</p></div><span class="pill ${closed ? "" : "green"}">${closed ? "Closed" : esc(j.kind)}</span></div>
        ${j.details ? `<p class="small mt-s">${esc(j.details.slice(0, 260))}${j.details.length > 260 ? "…" : ""}</p>` : ""}
        <p class="xs mt-s">Shared by ${esc(j.author_name)} · ${roleChip(j.author_role)} · ${ago(j.created_at)}${j.deadline ? ` · apply by ${ctx.fmtDate(j.deadline)}` : ""}</p>
        <div class="row mt-s">${j.link && !closed ? `<a class="btn sm primary" href="${esc(j.link)}" target="_blank" rel="noopener nofollow">${icon("external", "sm")} Apply</a>` : ""}${j.author_id === me().id ? `<button class="btn sm ghost" data-jc="${j.id}">${j.status === "closed" ? "Reopen" : "Close"}</button><button class="btn sm ghost" data-jd="${j.id}" aria-label="Delete">${icon("trash", "sm")}</button>` : ""}</div></article>`; }).join("")
        || `<div class="card">${ctx.empty("icon:briefcase", "No openings yet", can ? "Share one from your company or lab." : "Alumni and teachers post jobs and internships here.")}</div>`}</div>`;
  };
  pages.jobs.mount = (el) => {
    $$("[data-jk]", el).forEach((b) => b.addEventListener("click", () => { jKind = b.dataset.jk; ctx.rerender(); }));
    const rows = cache.jobs?.v || [];
    $$("[data-jc]", el).forEach((b) => b.addEventListener("click", async () => { const j = rows.find((x) => x.id === b.dataset.jc); try { ok(await sb().from("job_posts").update({ status: j.status === "closed" ? "open" : "closed" }).eq("id", j.id)); bust("jobs"); ctx.rerender(); } catch (e) { toast(e.message, "error"); } }));
    $$("[data-jd]", el).forEach((b) => b.addEventListener("click", () => confirmModal("Delete this opening?", "", "Delete", async () => { ok(await sb().from("job_posts").delete().eq("id", b.dataset.jd)); bust("jobs"); ctx.rerender(); }, true)));
    $("#jnew", el)?.addEventListener("click", () => openModal(modalHead("Post an opening") + `<form id="jf" class="grid g2">
      <label class="field full-row">Title<input class="input" name="title" required minlength="3" maxlength="120" placeholder="Junior Software Engineer"></label>
      <label class="field">Company / lab<input class="input" name="company" required minlength="2" maxlength="120"></label><label class="field">Location<input class="input" name="location" maxlength="80" value="Dhaka"></label>
      <label class="field">Type<select class="select" name="kind"><option value="job">Job</option><option value="internship">Internship</option><option value="part-time">Part-time</option><option value="research">Research assistant</option></select></label><label class="field">Apply by<input class="input" name="deadline" type="date"></label>
      <label class="field full-row">How to apply (https link)<input class="input" name="link" type="url" pattern="https://.+" placeholder="https://…"></label>
      <label class="field full-row">Details<textarea class="input" name="details" rows="4" maxlength="4000" placeholder="Requirements, salary range, who should apply…"></textarea></label>
      <div class="row full-row"><span class="grow"></span><button class="btn primary">${icon("check")} Post</button></div></form>`, (m) => $("#jf", m).addEventListener("submit", async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), b = e.target.querySelector("button.primary"); busy(b, true);
      try { ok(await sb().from("job_posts").insert({ title: d.title.trim(), company: d.company.trim(), location: d.location.trim() || "Dhaka", kind: d.kind, deadline: d.deadline || null, link: d.link.trim(), details: d.details.trim(), author_name: myName().slice(0, 80) })); closeModal(); bust("jobs"); ctx.rerender(); toast("Opening posted", "success", "Students can see it now."); }
      catch (err) { busy(b, false); toast(err.message, "error"); }
    })));
  };

  /* ═════════ MENTORS (students ↔ alumni) ═════════ */
  pages.mentors = () => {
    const head = ctx.head("Alumni mentors", "Ask EWU graduates for career advice, higher-study help or a CV review.");
    const g = gate("Sign in to message alumni mentors."); if (g) return head + `<section class="card">${g}</section>`;
    const rows = later("mentors", async () => ok(await sb().from("alumni_profiles").select("id, name, role, org, country, dept, mentor_topics, linkedin").eq("mentor", true).eq("status", "approved").not("user_id", "is", null).limit(300)));
    const mine = later("myMentorReq", async () => ok(await sb().from("mentor_requests").select("*").eq("student_id", me().id).order("created_at", { ascending: false })));
    if (!rows || !mine) return head + loading;
    return `${head}${(mine.error ? [] : mine).length ? `<section class="card"><div class="card-h"><h2>Your requests</h2></div>${mine.map((r) => { const m = (rows.error ? [] : rows).find((x) => x.id === r.mentor_profile_id); return `<div class="lrow"><span class="itile sm ${r.status === "accepted" ? "green" : r.status === "declined" ? "red" : "amber"}">${icon(r.status === "accepted" ? "checkc" : r.status === "declined" ? "x" : "clock")}</span><span class="body"><b>${esc(m?.name || "Mentor")} · ${esc(r.topic)}</b><span>${esc(r.status)}${r.reply ? ` · “${esc(r.reply)}”` : ""}</span></span></div>`; }).join("")}</section>` : ""}
      <div class="grid g2 mt">${(rows.error ? [] : rows).map((a) => `<article class="card mentor"><div class="row nowrap"><span class="avatar">${esc(ctx.initials(a.name))}</span><div class="grow min0"><b>${esc(a.name)}</b><p class="small muted">${esc(a.role)} · ${esc(a.org)}</p><p class="xs">${icon("pin", "sm")} ${esc(a.country)}${a.dept ? ` · ${esc(a.dept)}` : ""}</p></div></div>
        ${a.mentor_topics ? `<p class="small mt-s"><b>Can help with:</b> ${esc(a.mentor_topics)}</p>` : ""}<div class="row mt-s"><button class="btn sm primary" data-ask="${a.id}">${icon("mail", "sm")} Ask for mentoring</button>${a.linkedin ? `<a class="btn sm ghost" href="${esc(a.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : ""}</div></article>`).join("")
        || `<div class="card">${ctx.empty("icon:community", "No mentors yet", "Alumni can offer mentoring from their Alumni hub.")}</div>`}</div>`;
  };
  pages.mentors.mount = (el) => $$("[data-ask]", el).forEach((b) => b.addEventListener("click", () => {
    const a = (cache.mentors?.v || []).find((x) => String(x.id) === b.dataset.ask);
    openModal(modalHead(`Ask ${a.name}`) + `<form id="mr" class="stack"><label class="field">Topic<input class="input" name="topic" required minlength="3" maxlength="120" placeholder="Applying for an MSc in Germany"></label>
      <label class="field">Message<textarea class="input" name="message" rows="5" required minlength="10" maxlength="1500" placeholder="Introduce yourself (department, semester) and what you'd like help with."></textarea></label>
      <p class="xs">${esc(a.name)} sees your name, email and message, and can reply here.</p><button class="btn primary">${icon("mail")} Send request</button></form>`, (m) => $("#mr", m).addEventListener("submit", async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), btn = e.target.querySelector("button"); busy(btn, true);
      try { ok(await sb().from("mentor_requests").insert({ mentor_profile_id: a.id, topic: d.topic.trim(), message: d.message.trim(), student_name: myName().slice(0, 80) })); closeModal(); bust("myMentorReq"); ctx.rerender(); toast("Request sent", "success", "You'll see the reply here."); }
      catch (err) { busy(btn, false); toast(/row-level/i.test(err.message) ? "Only students can send up to 5 requests a day" : err.message, "error"); }
    }));
  }));

  /* ═════════ OFFICE HOURS & CONSULTATIONS (students) ═════════ */
  let oQ = "";
  const hoursText = (h) => (Array.isArray(h) && h.length ? h.map((x) => `${DAYS[x.day]} ${ctx.fmt12(x.start)}–${ctx.fmt12(x.end)}`).join(" · ") : "Posted on faculty door & syllabus");
  pages.office = () => {
    const head = ctx.head("Office hours & Consultations", "See faculty office rooms, phone extensions, consultation hours and request a meeting.");
    const signedIn = !!me();
    const rows = signedIn ? later("teachers", async () => ok(await sb().from("teacher_profiles").select("*").order("name").limit(500))) : [];
    const mine = signedIn ? later("myConsult", async () => ok(await sb().from("consult_requests").select("*").eq("student_id", me().id).order("created_at", { ascending: false }).limit(30))) : [];
    if (signedIn && (!rows || !mine)) return head + loading;

    const myInits = new Set(S().routine.map((r) => String(r.faculty || "").toUpperCase()));
    const profileMap = new Map((Array.isArray(rows) ? rows : (rows?.error ? [] : rows || [])).map((t) => [String(t.init || "").toUpperCase(), t]));

    // Official 412 faculty members dataset
    const allFac = [...(ctx.facultyIndex?.().values() || [])];
    const combined = allFac.map((f) => {
      const prof = profileMap.get(String(f.init || "").toUpperCase()) || {};
      return {
        ...f,
        ...prof,
        user_id: prof.user_id || null,
        name: f.name || prof.name || f.init,
        init: f.init || prof.init || "",
        room: f.room || prof.room || "",
        ext: f.ext || prof.ext || "",
        dept: f.dept || prof.dept || "",
        email: f.email || prof.email || "",
        designation: f.designation || prof.designation || "Faculty Member",
        office_hours: prof.office_hours || f.office_hours || null,
        consult_open: prof.consult_open ?? true,
        hasProfile: !!prof.user_id
      };
    });

    const q = oQ.toLowerCase().trim();
    const list = combined.filter((t) => !q || `${t.name} ${t.init} ${t.dept} ${t.room} ${t.email}`.toLowerCase().includes(q))
      .sort((a, b) => myInits.has(b.init) - myInits.has(a.init) || (a.name || "").localeCompare(b.name || ""));

    const mineList = Array.isArray(mine) ? mine : (mine?.error ? [] : mine || []);

    return `${head}${mineList.length ? `<section class="card"><div class="card-h"><h2>Your consultation requests</h2></div>${mineList.map((r) => { const t = list.find((x) => x.user_id === r.teacher_id); return `<div class="lrow"><span class="itile sm ${r.status === "accepted" ? "green" : r.status === "declined" ? "red" : r.status === "done" ? "blue" : "amber"}">${icon("calendar")}</span><span class="body"><b>${esc(t?.name || "Teacher")} · ${esc(r.topic)}</b><span>${esc(r.status)}${r.reply ? ` · “${esc(r.reply)}”` : ""}</span></span></div>`; }).join("")}</section>` : ""}
      <div class="searchbar mt">${icon("search")}<input class="input" id="oq" type="search" aria-label="Search faculty" value="${esc(oQ)}" placeholder="Search 412 faculty by name, initials, department or room…"></div>
      <p class="xs mt-s muted">Showing ${list.length} faculty members across departments · East West University</p>
      <div class="grid g2 mt">${list.slice(0, 40).map((t) => `<article class="card"><div class="row nowrap"><span class="avatar">${esc(ctx.initials(t.name))}</span><div class="grow min0"><b>${esc(t.name)}${t.init ? ` (${esc(t.init)})` : ""}</b><p class="small muted">${esc([t.designation, t.dept].filter(Boolean).join(" · "))}</p></div>${myInits.has(t.init) ? '<span class="pill purple">Your teacher</span>' : ""}</div>
        <p class="small mt-s">${icon("clock", "sm")} ${esc(hoursText(t.office_hours))}</p>
        <div class="row wrap xs mt-xs" style="gap:10px">
          ${t.room ? `<span>${icon("room", "sm")} Room <b>${esc(t.room)}</b></span>` : ""}
          ${t.ext ? `<span>${icon("phone", "sm")} Ext: <b>${esc(t.ext)}</b></span>` : ""}
          ${t.email ? `<span>${icon("mail", "sm")} <b>${esc(t.email)}</b></span>` : ""}
        </div>
        ${t.note ? `<p class="xs mt-s">${esc(t.note)}</p>` : ""}
        <div class="row mt-s" style="gap:6px">
          ${t.hasProfile && t.consult_open ? `<button class="btn sm primary" data-cr="${t.user_id}">${icon("calendar", "sm")} Request consultation</button>` : t.email ? `<a class="btn sm primary" href="mailto:${esc(t.email)}?subject=${encodeURIComponent("Consultation Request · " + (myInits.has(t.init) ? "Student in your class" : "EWU Student"))}">${icon("mail", "sm")} Email for consultation</a>` : '<span class="xs">Consultation in office room</span>'}
          ${t.room ? `<a class="btn sm ghost" href="#/map?to=${encodeURIComponent(t.room)}">${icon("map", "sm")} Directions</a>` : ""}
        </div></article>`).join("")
        || `<div class="card full-row">${ctx.empty("icon:users", "No faculty found", "Try searching by department (e.g. CSE, BA, EEE) or name.")}</div>`}</div>
      ${list.length > 40 ? `<p class="xs mt-s" style="text-align:center">Showing top 40 of ${list.length}. Type in the search box to find more.</p>` : ""}`;
  };
  pages.office.mount = (el) => {
    $("#oq", el)?.addEventListener("input", (e) => { oQ = e.target.value; clearTimeout(pages.office.t); pages.office.t = setTimeout(() => { ctx.rerender(); const i = $("#oq"); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }, 250); });
    $$("[data-cr]", el).forEach((b) => b.addEventListener("click", () => {
      const t = (cache.teachers?.v || []).find((x) => x.user_id === b.dataset.cr), courses = [...new Set(S().routine.filter((r) => String(r.faculty || "").toUpperCase() === t.init).map((r) => r.code))];
      openModal(modalHead(`Consult ${t.name}`) + `<form id="cf" class="stack"><label class="field">Course${courses.length ? `<select class="select" name="course">${courses.map((c) => `<option>${esc(c)}</option>`).join("")}<option value="">Other</option></select>` : `<input class="input" name="course" maxlength="12" placeholder="CSE207">`}</label>
        <label class="field">What do you need help with?<input class="input" name="topic" required minlength="3" maxlength="140" placeholder="Doubt about Assignment 2, question 3"></label>
        <label class="field">When suits you?<input class="input" name="preferred" maxlength="80" placeholder="${esc(hoursText(t.office_hours).split(" · ")[0] || "Sunday after 2 PM")}"></label>
        <button class="btn primary">${icon("mail")} Send request</button></form>`, (m) => $("#cf", m).addEventListener("submit", async (e) => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), btn = e.target.querySelector("button"); busy(btn, true);
        try { ok(await sb().from("consult_requests").insert({ teacher_id: t.user_id, course: String(d.course || "").toUpperCase().replace(/\s/g, ""), topic: d.topic.trim(), preferred: d.preferred.trim(), student_name: myName().slice(0, 80) })); closeModal(); bust("myConsult"); ctx.rerender(); toast("Request sent", "success", "You'll see the teacher's answer here."); }
        catch (err) { busy(btn, false); toast(/row-level/i.test(err.message) ? "Only students can request (up to 5 a day)" : err.message, "error"); }
      }));
    }));
  };

  /* ═════════ TEACHING HUB (teachers) ═════════ */
  let thTab = "requests";
  pages.teach = () => {
    const head = ctx.head("Teaching hub", "Office hours, consultations and announcements to your students.");
    const g = gate("Sign in with your EWU university email (name@ewubd.edu).", ["faculty"]); if (g) return head + `<section class="card">${g}</section>`;
    const prof = later("tprof", async () => ok(await sb().from("teacher_profiles").select("*").eq("user_id", me().id).maybeSingle()) || {});
    const reqs = later("treqs", async () => ok(await sb().from("consult_requests").select("*").eq("teacher_id", me().id).order("created_at", { ascending: false }).limit(100)));
    const notes = later("tnotes", async () => ok(await sb().from("course_notices").select("*").eq("teacher_id", me().id).order("created_at", { ascending: false }).limit(50)));
    if (!prof || !reqs || !notes) return head + loading;
    const p = prof.error ? {} : prof, pend = (reqs.error ? [] : reqs).filter((r) => r.status === "pending").length;
    const tabs = ctx.seg([["requests", `Consultations${pend ? ` (${pend})` : ""}`], ["notices", "Announcements"], ["profile", "Profile & office hours"]], thTab, "data-th");
    let body = "";
    if (!p.user_id && thTab !== "profile") body = `<div class="alert amber">${icon("info")}<div class="grow"><b>Set up your teaching profile first</b><p>Add your name, initials and office hours so students can find you.</p></div><button class="btn sm primary" data-th="profile">Set up</button></div>`;
    else if (thTab === "requests") body = (reqs.error ? [] : reqs).map((r) => `<article class="card"><div class="row"><span class="pill ${r.status === "pending" ? "amber" : r.status === "accepted" ? "green" : r.status === "declined" ? "red" : ""}">${esc(r.status)}</span>${r.course ? `<span class="pill">${esc(r.course)}</span>` : ""}<span class="grow"></span><span class="xs">${ago(r.created_at)}</span></div>
        <p class="mt-s"><b>${esc(r.topic)}</b></p><p class="small muted">${esc(r.student_name || "Student")} · <a href="mailto:${esc(r.student_email)}">${esc(r.student_email)}</a>${r.preferred ? ` · prefers ${esc(r.preferred)}` : ""}</p>${r.reply ? `<p class="xs mt-s">Your reply: “${esc(r.reply)}”</p>` : ""}
        <div class="row mt-s">${r.status === "pending" ? `<button class="btn sm primary" data-ans="${r.id}:accepted">${icon("check", "sm")} Accept</button><button class="btn sm ghost" data-ans="${r.id}:declined">Decline</button>` : r.status === "accepted" ? `<button class="btn sm" data-ans="${r.id}:done">Mark as done</button>` : ""}</div></article>`).join("") || `<div class="card">${ctx.empty("icon:calendar", "No requests yet", "Students request consultations from the Office hours page.")}</div>`;
    else if (thTab === "notices") body = `<form class="card stack" id="nf"><b>Announce to a course</b><div class="grid g2"><label class="field">Course<input class="input" name="course" required pattern="[A-Za-z]{2,4}\\s?[0-9]{3,4}[A-Za-z]?" placeholder="CSE207"></label><label class="field">Section (empty = all sections)<input class="input" name="section" inputmode="numeric" maxlength="3" placeholder="2"></label></div>
        <label class="field">Title<input class="input" name="title" required minlength="3" maxlength="140" placeholder="Quiz 2 moved to Thursday"></label><label class="field">Details<textarea class="input" name="body" rows="3" maxlength="3000"></textarea></label>
        <p class="xs">Students who have this course on their routine get it in their notifications.</p><button class="btn primary">${icon("megaphone")} Send announcement</button></form>
        ${(notes.error ? [] : notes).map((n) => `<div class="lrow"><span class="itile sm orange">${icon("megaphone")}</span><span class="body"><b>${esc(n.course)}${n.section ? ` · Sec ${esc(n.section)}` : ""}: ${esc(n.title)}</b><span>${ago(n.created_at)}</span></span><button class="btn sm ghost" data-nd="${n.id}" aria-label="Delete">${icon("trash", "sm")}</button></div>`).join("")}`;
    else body = `<form class="card stack" id="pfm"><div class="grid g2"><label class="field">Name<input class="input" name="name" required minlength="2" maxlength="80" value="${esc(p.name || myName())}"></label><label class="field">Routine initials<input class="input" name="init" maxlength="8" pattern="[A-Za-z]{2,8}" value="${esc(p.init || "")}" placeholder="NHR"></label>
        <label class="field">Department<input class="input" name="dept" value="${esc(p.dept || "")}" placeholder="CSE"></label><label class="field">Designation<input class="input" name="designation" value="${esc(p.designation || "")}" placeholder="Assistant Professor"></label>
        <label class="field">Office room<input class="input" name="room" value="${esc(p.room || "")}" placeholder="636"></label><label class="field">Note for students<input class="input" name="note" maxlength="300" value="${esc(p.note || "")}" placeholder="Email me before coming"></label></div>
        <b class="mt">Office hours</b><div id="oh" class="stack" style="gap:6px"></div><button type="button" class="btn sm outline" id="ohadd">${icon("plus", "sm")} Add a time</button>
        <label class="sw-row"><span class="grow">Students can request consultations</span><input type="checkbox" class="switch" name="consult_open" ${p.consult_open !== false ? "checked" : ""}></label>
        <button class="btn primary">${icon("check")} Save profile</button></form>`;
    return `${head}${tabs}<div class="stack mt">${body}</div>`;
  };
  pages.teach.mount = (el) => {
    $$("[data-th]", el).forEach((b) => b.addEventListener("click", () => { thTab = b.dataset.th; ctx.rerender(); }));
    $$("[data-ans]", el).forEach((b) => b.addEventListener("click", () => {
      const [id, status] = b.dataset.ans.split(":");
      const send = async (reply) => { try { ok(await sb().from("consult_requests").update({ status, reply: reply.slice(0, 1000) }).eq("id", id)); bust("treqs"); ctx.rerender(); toast(`Request ${status}`); } catch (e) { toast(e.message, "error"); } };
      if (status === "done") return send("");
      openModal(modalHead(status === "accepted" ? "Accept and reply" : "Decline") + `<form id="rf" class="stack"><label class="field">Message to the student<textarea class="input" name="r" rows="3" maxlength="1000" placeholder="${status === "accepted" ? "Come to room 636 on Sunday at 2 PM." : "Sorry, I'm away this week."}"></textarea></label><button class="btn primary">Send</button></form>`, (m) => $("#rf", m).addEventListener("submit", (e) => { e.preventDefault(); closeModal(); send(String(new FormData(e.target).get("r") || "").trim()); }));
    }));
    $("#nf", el)?.addEventListener("submit", async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), b = e.target.querySelector("button.primary"), prof = cache.tprof?.v || {}; busy(b, true);
      try { ok(await sb().from("course_notices").insert({ course: d.course.toUpperCase().replace(/\s/g, ""), section: d.section.trim(), title: d.title.trim(), body: d.body.trim(), teacher_name: prof.name || myName() })); bust("tnotes"); ctx.rerender(); toast("Announcement sent", "success"); }
      catch (err) { busy(b, false); toast(err.message, "error"); }
    });
    $$("[data-nd]", el).forEach((b) => b.addEventListener("click", async () => { try { ok(await sb().from("course_notices").delete().eq("id", b.dataset.nd)); bust("tnotes"); ctx.rerender(); } catch (e) { toast(e.message, "error"); } }));
    const f = $("#pfm", el); if (!f) return;
    let hours = ((cache.tprof?.v || {}).office_hours || []).slice();
    const drawH = () => { $("#oh", el).innerHTML = hours.map((h, i) => `<div class="row nowrap"><select class="select" data-hd="${i}">${DAYS.map((d, k) => `<option value="${k}" ${h.day === k ? "selected" : ""}>${d}</option>`).join("")}</select><input class="input" type="time" data-hs="${i}" value="${h.start}"><input class="input" type="time" data-he="${i}" value="${h.end}"><button type="button" class="btn sm ghost" data-hx="${i}" aria-label="Remove">${icon("x", "sm")}</button></div>`).join("") || '<p class="xs">No office hours yet.</p>';
      $$("[data-hd]", el).forEach((s) => s.addEventListener("change", () => { hours[s.dataset.hd].day = Number(s.value); }));
      $$("[data-hs]", el).forEach((s) => s.addEventListener("change", () => { hours[s.dataset.hs].start = s.value; }));
      $$("[data-he]", el).forEach((s) => s.addEventListener("change", () => { hours[s.dataset.he].end = s.value; }));
      $$("[data-hx]", el).forEach((b) => b.addEventListener("click", () => { hours.splice(Number(b.dataset.hx), 1); drawH(); })); };
    drawH(); $("#ohadd", el).addEventListener("click", () => { hours.push({ day: 0, start: "10:00", end: "12:00" }); drawH(); });
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(f)), b = f.querySelector("button.primary"); busy(b, true);
      try { ok(await sb().from("teacher_profiles").upsert({ user_id: me().id, name: d.name.trim(), init: d.init.trim().toUpperCase(), dept: d.dept.trim(), designation: d.designation.trim(), room: d.room.trim(), note: d.note.trim(), consult_open: f.consult_open.checked,
        office_hours: hours.filter((h) => h.start && h.end && h.end > h.start).sort((a, b) => a.day - b.day || a.start.localeCompare(b.start)), updated_at: new Date().toISOString() }));
        S().profile = Object.assign(S().profile || {}, { name: d.name.trim(), init: d.init.trim().toUpperCase(), department: d.dept.trim() }); ctx.save();
        bust("tprof", "teachers"); thTab = "requests"; ctx.rerender(); toast("Profile saved", "success", "Students see your office hours now."); }
      catch (err) { busy(b, false); toast(err.message, "error"); }
    });
  };

  /* ═════════ ALUMNI HUB (alumni) ═════════ */
  pages.alumhub = () => {
    const head = ctx.head("Alumni hub", "Mentor students, share openings and keep your profile up to date.");
    const g = gate("Sign in with your alumni account.", ["alumni"]); if (g) return head + `<section class="card">${g}</section>`;
    const prof = later("aprof", async () => ok(await sb().from("alumni_profiles").select("*").eq("user_id", me().id).maybeSingle()) || {});
    const reqs = later("areqs", async () => ok(await sb().from("mentor_requests").select("*").order("created_at", { ascending: false }).limit(100)));
    if (!prof || !reqs) return head + loading;
    const p = prof.error ? {} : prof, list = reqs.error ? [] : reqs.filter((r) => r.mentor_profile_id === p.id);
    return `${head}<div class="grid g3">${[["community", "green", "Alumni directory", "Where graduates are now", "#/alumni"], ["briefcase", "blue", "Post a job or internship", "Help students get hired", "#/jobs"], ["edit", "purple", "Write for the blog", "Share your experience", "#/write"]].map(([ic, t, b, s, h]) => `<a class="dtile" href="${h}"><span class="itile ${t}">${icon(ic)}</span><div class="min0"><b>${b}</b><span>${s}</span></div></a>`).join("")}</div>
      <section class="card mt"><div class="card-h"><h2>Your alumni profile</h2>${p.id ? `<span class="pill ${p.status === "approved" ? "green" : "amber"}">${esc(p.status)}</span>` : ""}</div>
        ${p.id ? `<p><b>${esc(p.name)}</b> · ${esc(p.role)} at ${esc(p.org)} · ${esc(p.country)}</p>
          <form id="mt" class="stack mt"><label class="sw-row"><span class="grow"><b>Mentor EWU students</b><span class="xs" style="display:block">Students can ask you for advice. You choose whom to answer.</span></span><input type="checkbox" class="switch" name="mentor" ${p.mentor ? "checked" : ""} ${p.status === "approved" ? "" : "disabled"}></label>
          <label class="field">What can you help with?<input class="input" name="topics" maxlength="200" value="${esc(p.mentor_topics || "")}" placeholder="CV reviews, software jobs, MSc in Germany"></label><button class="btn primary" ${p.status === "approved" ? "" : "disabled"}>${icon("check")} Save</button>${p.status !== "approved" ? '<p class="xs">Mentoring opens once the team approves your profile.</p>' : ""}</form>`
          : `<p class="small muted">Add yourself to the Alumni section so students can find you and you can mentor.</p><a class="btn primary mt-s" href="#/alumni">${icon("plus")} Add my alumni profile</a>`}</section>
      <section class="card mt"><div class="card-h"><h2>Mentoring requests</h2></div>${list.map((r) => `<div class="lrow"><span class="itile sm ${r.status === "pending" ? "amber" : r.status === "accepted" ? "green" : "red"}">${icon("mail")}</span><span class="body"><b>${esc(r.student_name || "Student")}: ${esc(r.topic)}</b><span>${esc(r.message.slice(0, 160))} · <a href="mailto:${esc(r.student_email)}">${esc(r.student_email)}</a> · ${ago(r.created_at)}</span></span>
        ${r.status === "pending" ? `<button class="btn sm primary" data-ma="${r.id}:accepted">Accept</button><button class="btn sm ghost" data-ma="${r.id}:declined">Decline</button>` : `<span class="pill">${esc(r.status)}</span>`}</div>`).join("") || '<p class="small muted">No requests yet.</p>'}</section>`;
  };
  pages.alumhub.mount = (el) => {
    $("#mt", el)?.addEventListener("submit", async (e) => {
      e.preventDefault(); const f = e.target;
      try { ok(await sb().rpc("set_my_mentoring", { on_: f.mentor.checked, topics: f.topics.value.trim() })); bust("aprof", "mentors"); toast(f.mentor.checked ? "You're now listed as a mentor" : "Mentoring turned off"); ctx.rerender(); } catch (err) { toast(err.message, "error"); }
    });
    $$("[data-ma]", el).forEach((b) => b.addEventListener("click", () => {
      const [id, status] = b.dataset.ma.split(":");
      openModal(modalHead(status === "accepted" ? "Accept and reply" : "Decline") + `<form id="rf" class="stack"><label class="field">Reply<textarea class="input" name="r" rows="3" maxlength="1500" placeholder="${status === "accepted" ? "Happy to help! Email me at … or message me on LinkedIn." : "Sorry, I can't take this on right now."}"></textarea></label><button class="btn primary">Send</button></form>`,
        (m) => $("#rf", m).addEventListener("submit", async (e) => { e.preventDefault(); closeModal(); try { ok(await sb().from("mentor_requests").update({ status, reply: String(new FormData(e.target).get("r") || "").trim() }).eq("id", id)); bust("areqs"); ctx.rerender(); toast("Reply sent"); } catch (err) { toast(err.message, "error"); } }));
    }));
  };

  /* ═════════ STUDENT BOOK & LAB GEAR EXCHANGE ═════════ */
  const SEED_EXCHANGE = [
    { id: "ex-1", title: "Stewart Calculus (Early Transcendentals 8th Ed)", course: "MAT101", cat: "books", price: 350, cond: "Good", spot: "AB2 Cafeteria", seller: "Rahim", contact: "+8801700000001", wa: "8801700000001", email: "student1@ewubd.edu", desc: "Essential for MAT101 and MAT102. Clean pages, no torn sheets." },
    { id: "ex-2", title: "Official EWU Lab Coat (Size L)", course: "CHE109", cat: "gear", price: 250, cond: "Like New", spot: "Ground Floor Lobby", seller: "Tanvir", contact: "+8801800000002", wa: "8801800000002", email: "student2@ewubd.edu", desc: "Washed and clean with EWU crest patch. Only used for 1 semester." },
    { id: "ex-3", title: "Casio fx-991EX ClassWiz Scientific Calculator", course: "MAT205", cat: "calc", price: 1200, cond: "Like New", spot: "Library Entrance", seller: "Sadia", contact: "+8801900000003", wa: "8801900000003", email: "student3@ewubd.edu", desc: "Original QR-verifiable Casio fx-991EX with solar cell. Works perfectly for all exams." },
    { id: "ex-4", title: "Digital Logic Design Kit (Breadboard + ICs + Wires)", course: "CSE209", cat: "gear", price: 450, cond: "Good", spot: "AB2 4th Floor Lab", seller: "Fahim", contact: "+8801500000004", wa: "8801500000004", email: "student4@ewubd.edu", desc: "Includes solderless breadboard, 7408 AND, 7432 OR, 7404 NOT, LEDs, resistors and jumper wires." },
    { id: "ex-5", title: "Introductory Circuit Analysis by Boylestad", course: "EEE101", cat: "books", price: 400, cond: "Used", spot: "Cafeteria", seller: "Nabil", contact: "+8801600000005", wa: "8801600000005", email: "student5@ewubd.edu", desc: "Hardcover international edition. Very helpful for circuit theory." },
    { id: "ex-6", title: "Data Structures & Algorithms Handwritten Bound Notes", course: "CSE103", cat: "notes", price: 0, cond: "Good", spot: "Library Study Zone", seller: "Abrar (Senior)", contact: "+8801300000006", wa: "8801300000006", email: "senior@ewubd.edu", desc: "Free gift for juniors! Contains full lecture summaries, binary tree diagrams, and past midterm/final solutions." }
  ];

  let exQ = "", exCat = "all";
  pages.exchange = () => {
    const St = S(), userListings = (St.exchangeListings = St.exchangeListings || []);
    const allListings = St.demo ? [...userListings, ...SEED_EXCHANGE] : userListings; // samples have made-up sellers: demo only
    const q = exQ.toLowerCase().trim();
    const filtered = allListings.filter((item) => {
      const matchCat = exCat === "all" || item.cat === exCat;
      const matchQ = !q || `${item.title} ${item.course} ${item.desc} ${item.spot}`.toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    const CATS = [
      ["all", "All Items"],
      ["books", "Textbooks", "books"],
      ["gear", "Lab gear", "shirt"],
      ["calc", "Calculators", "calc"],
      ["notes", "Notes", "notes"],
      ["free", "Free", "award"]
    ];

    return `${ctx.subHead("Book & Lab Exchange", "Student-to-student marketplace", "#/more")}
      <div style="max-width:860px;margin:0 auto">
        <section class="card" style="background:linear-gradient(135deg, var(--card), var(--card-subtle));border-left:4px solid var(--green)">
          <div class="row between wrap" style="gap:12px;align-items:center">
            <div style="flex:1 1 220px;min-width:0">
              <b style="font-size:17px">Campus Course Material Exchange</b>
              <p class="small muted" style="margin:2px 0 0">Keep a list of books, lab coats and calculators you want to sell or give away. It's private to your account for now: other students can't see it yet.</p>
            </div>
            <button class="btn primary sm" style="flex:none;white-space:nowrap" id="ex-new-btn">${icon("plus")} Post listing</button>
          </div>
        </section>

        <div class="searchbar mt">${icon("search")}<input class="input" id="ex-q" type="search" aria-label="Search listings" value="${esc(exQ)}" placeholder="Search by course code (e.g. CSE103, MAT101) or item…"></div>

        <div class="row nowrap mt-s ex-cats" style="gap:6px;overflow-x:auto;padding-bottom:4px">
          ${CATS.map(([k, l, ic]) => `<button class="chip ${exCat === k ? "primary" : ""}" style="flex:none;white-space:nowrap" data-ex-cat="${k}" aria-pressed="${exCat === k}">${ic ? icon(ic, "sm") + " " : ""}${l}</button>`).join("")}
        </div>

        <div class="grid g2 mt" id="ex-grid">
          ${filtered.map((item) => {
            const isMine = userListings.some((x) => x.id === item.id);
            const isFree = item.price === 0 || item.cat === "free";
            const sample = SEED_EXCHANGE.includes(item), waLink = item.wa ? `https://wa.me/${item.wa.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${item.seller}! I saw your "${item.title}" on EWUdiots Exchange. Is it still available?`)}` : "";

            return `<article class="card row nowrap between" style="gap:12px;flex-direction:column">
              <div>
                <div class="row between nowrap" style="margin-bottom:6px">
                  <span class="pill purple"><b>${esc(item.course || "General")}</b></span>
                  <span class="pill ${isFree ? "green" : "amber"}"><b>${isFree ? "FREE" : `৳${item.price}`}</b></span>
                </div>
                <h3 style="margin:0 0 4px;font-size:16px">${esc(item.title)}</h3>
                <p class="small muted" style="margin:0 0 8px">${esc(item.desc || "")}</p>
                <div class="row wrap xs muted" style="gap:10px">
                  <span>${icon("shield", "sm")} Condition: <b>${esc(item.cond)}</b></span>
                  <span>${icon("pin", "sm")} Meetup: <b>${esc(item.spot)}</b></span>
                  <span>${icon("user", "sm")} Seller: <b>${esc(item.seller)}</b></span>
                </div>
              </div>

              <div class="row between mt-s" style="border-top:1px solid var(--border);padding-top:10px;margin-top:auto">
                ${isMine ? `
                  <span class="pill green">Your Listing</span>
                  <button class="btn sm danger-soft" data-ex-del="${esc(item.id)}">${icon("trash", "sm")} Remove</button>
                ` : sample ? `<span class="pill">Sample listing</span>` : `
                  <div class="row nowrap" style="gap:6px">
                    ${waLink ? `<a class="btn sm primary" href="${esc(waLink)}" target="_blank" rel="noopener">${icon("chat", "sm")} WhatsApp</a>` : ""}
                    ${item.email ? `<a class="btn sm outline" href="mailto:${esc(item.email)}?subject=${encodeURIComponent("EWUdiots Exchange: " + item.title)}">${icon("mail", "sm")} Email</a>` : ""}
                    ${item.contact && !waLink ? `<a class="btn sm outline" href="tel:${esc(item.contact)}">${icon("phone", "sm")} Call</a>` : ""}
                  </div>
                `}
              </div>
            </article>`;
          }).join("") || `<div class="card full-row">${ctx.empty("icon:store", "No listings found", "Try another keyword or category, or be the first to post a listing!", `<button class="btn primary" id="ex-empty-post">${icon("plus")} Post an item</button>`)}</div>`}
        </div>
      </div>`;
  };

  pages.exchange.mount = (el) => {
    $("#ex-q", el)?.addEventListener("input", (e) => {
      exQ = e.target.value;
      clearTimeout(pages.exchange.t);
      pages.exchange.t = setTimeout(() => {
        ctx.rerender();
        const i = $("#ex-q"); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length);
      }, 250);
    });

    $$("[data-ex-cat]", el).forEach((b) => b.addEventListener("click", () => {
      exCat = b.dataset.exCat;
      ctx.rerender();
    }));

    const openNewModal = () => {
      const St = S();
      const p = St.profile || {};
      openModal(modalHead("Post Course Material or Book") + `<form id="ex-post-f" class="stack">
        <label class="field"><span class="xs bold">Item Title *</span><input class="input" name="title" required maxlength="100" placeholder="e.g. Stewart Calculus 8th Edition"></label>
        <div class="grid g2" style="gap:10px">
          <label class="field"><span class="xs bold">Course Code</span><input class="input" name="course" maxlength="12" placeholder="e.g. MAT101 or CSE103"></label>
          <label class="field"><span class="xs bold">Category</span>
            <select class="select sm block" name="cat">
              <option value="books">Textbook</option>
              <option value="gear">Lab Coat &amp; Gear</option>
              <option value="calc">Calculator / Kit</option>
              <option value="notes">Notes / Guide</option>
              <option value="free">Free Donation</option>
            </select>
          </label>
        </div>
        <div class="grid g2" style="gap:10px">
          <label class="field"><span class="xs bold">Condition</span>
            <select class="select sm block" name="cond">
              <option value="Like New">Like New</option>
              <option value="Good" selected>Good</option>
              <option value="Used">Used / Highlighted</option>
            </select>
          </label>
          <label class="field"><span class="xs bold">Price (BDT)</span><input class="input" name="price" type="number" min="0" max="50000" placeholder="0 if free" value="200"></label>
        </div>
        <label class="field"><span class="xs bold">Campus Meetup Spot</span><input class="input" name="spot" required maxlength="60" placeholder="e.g. AB2 Cafeteria, Ground Floor Lobby, Library"></label>
        <div class="grid g2" style="gap:10px">
          <label class="field"><span class="xs bold">WhatsApp / Phone *</span><input class="input" name="contact" required maxlength="20" placeholder="017xxxxxxxx"></label>
          <label class="field"><span class="xs bold">Your Name</span><input class="input" name="seller" maxlength="50" value="${esc(p.name || "")}" placeholder="Student name"></label>
        </div>
        <label class="field"><span class="xs bold">Short Description</span><textarea class="input" name="desc" rows="2" maxlength="250" placeholder="Condition details, edition, included accessories…"></textarea></label>
        <button class="btn primary block">${icon("check")} Publish Listing</button>
      </form>`, (m) => {
        $("#ex-post-f", m)?.addEventListener("submit", (e) => {
          e.preventDefault();
          const d = Object.fromEntries(new FormData(e.target));
          const St = S();
          St.exchangeListings = St.exchangeListings || [];
          const phone = String(d.contact || "").replace(/\D/g, "");
          const wa = phone.startsWith("0") ? "88" + phone : phone;

          St.exchangeListings.unshift({
            id: ctx.uid(),
            title: d.title.trim(),
            course: String(d.course || "General").toUpperCase().replace(/\s/g, ""),
            cat: d.cat || "books",
            price: Number(d.price) || 0,
            cond: d.cond || "Good",
            spot: d.spot.trim(),
            seller: (d.seller || "EWU Student").trim(),
            contact: d.contact.trim(),
            wa,
            desc: d.desc.trim(),
            postedAt: Date.now()
          });
          ctx.save();
          closeModal();
          ctx.rerender();
          toast("Listing published!", "success", "Your item is now visible to everyone on EWUdiots.");
        });
      });
    };

    $("#ex-new-btn", el)?.addEventListener("click", openNewModal);
    $("#ex-empty-post", el)?.addEventListener("click", openNewModal);

    $$("[data-ex-del]", el).forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.exDel;
      ctx.confirmModal("Remove listing?", "Remove this item from the exchange?", "Remove", () => {
        const St = S();
        St.exchangeListings = (St.exchangeListings || []).filter((x) => x.id !== id);
        ctx.save();
        ctx.rerender();
        toast("Listing removed", "info");
      });
    }));
  };

  /* Course announcements for the student's courses (shown in Notifications). */
  async function courseNotices() {
    if (!ctx.cloud.enabled || !me() || !S().routine.length) return [];
    const codes = [...new Set(S().routine.map((r) => r.code))];
    const rows = ok(await sb().from("course_notices").select("*").in("course", codes).gt("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(40)) || [];
    const mySec = Object.fromEntries(S().routine.map((r) => [r.code, String(r.sec || "")]));
    return rows.filter((n) => !n.section || n.section === mySec[n.course]);
  }
  return { courseNotices, refresh: () => Object.keys(cache).forEach((k) => delete cache[k]) };
}
