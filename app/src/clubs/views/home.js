/* Club home (#/club/home): search, my clubs as a row of badges, quick actions, what's on next, my agenda, tasks, news
   and chats. Someone in no club yet (or signed out) gets the same page without the personal parts, plus clubs to follow. */

/** @param {Record<string, any>} pages @param {any} kit */
export function register(pages, kit) {
  const { ui, icon, esc, api, store } = kit;

  pages["club/home"] = () => {
    if (!api) return kit.gate("clubs");
    const mine = kit.myClubs(), ms = kit.memberships();
    if (kit.me() && ms.loading && !ms.value) return ui.skeleton(4, 110);
    const evE = store.use("club:upcoming", api.upcomingClubEvents, { ttl: 60e3 });
    return `<div class="ck-home">
      <a class="hm-search ck-find" href="#/club/explore">${icon("search")}<span>Search clubs and events</span></a>
      ${mine.length ? badges(mine) : hello()}
      ${acts(mine)}
      ${whatsOn(evE, mine)}
      ${mine.length ? personal(mine, evE) : ""}
      ${suggest(mine)}
      <p class="xs ck-foot">Unofficial · not affiliated with EWU</p></div>`;
  };
  pages["club/home"].mount = (el) => kit.bindRetry(el);

  /* My clubs: tap one to open its members' space; the dot means unread messages there. */
  function badges(mine) {
    const ch = store.use("me:channels", api.channels, { ttl: 30e3 }).value || [];
    return `<section><div class="ck-sec"><h2>Your clubs</h2><a href="#/club/mine">See all</a></div>
      <div class="ck-badges">${mine.map((m) => { const n = ch.filter((c) => c.club_id === m.club_id).reduce((s, c) => s + (c.unread || 0), 0);
        return `<a href="#/club/space?c=${m.club_id}" style="--cc:${esc(m.color)}"><span class="ck-ring">${ui.logo(m, "lg")}${n ? `<i class="badge-n" aria-label="${n} unread">${n > 9 ? "9+" : n}</i>` : ""}</span><b class="ellipsis">${esc(m.short_name || m.name)}</b><small class="ellipsis">${esc(m.title || m.role_name || "Member")}</small></a>`; }).join("")}
        <a href="#/club/explore"><span class="ck-ring add">${icon("plus")}</span><b>Find more</b></a></div></section>`;
  }
  const hello = () => { const n = (store.use("clubs:all", api.listClubs, { ttl: 5 * 60e3 }).value || []).length;
    return `<section class="ck-hello"><h1>Find your people at EWU</h1><p>${n ? `${ui.plural(n, "club")} to explore.` : "Every EWU club in one place."} Follow the ones you like, get tickets to their events and apply to join.</p>
      <div class="row"><a class="btn white" href="#/club/explore">Explore clubs</a>${kit.me() ? "" : `<a class="btn glass" href="#/login?from=profile">Sign in</a>`}</div></section>`; };

  function acts(mine) {
    const tasks = mine.length ? (store.use("me:tasks", api.myTasks, { ttl: 45e3 }).value || []).length : 0;
    const list = mine.length
      ? [["calendar", "blue", "Events", "#/club/events"], ["ticket", "green", "Tickets", "#/club/tickets"], ["checksq", "orange", "Tasks", "#/club/me?tab=tasks", tasks], ["clipboard", "purple", "Meetings", "#/club/meetings"], ["megaphone", "pink", "News", "#/club/feed"]]
      : [["community", "purple", "Clubs", "#/club/explore"], ["calendar", "blue", "Events", "#/club/events"], ["megaphone", "pink", "News", "#/club/feed"], ["bag", "orange", "Merch", "#/club/store"], ["help", "green", "Help", "#/club/help"]];
    return `<nav class="ck-acts" aria-label="Quick actions">${list.map(([ic, tone, l, h, n]) => `<a href="${h}"><span class="itile ${tone}">${icon(ic)}${n ? `<i class="badge-n">${n > 9 ? "9+" : n}</i>` : ""}</span>${l}</a>`).join("")}</nav>`;
  }

  /* Events of every club, mine first. */
  function whatsOn(evE, mine) {
    const ids = new Set(mine.map((m) => m.club_id));
    return `<section><div class="ck-sec"><h2>What's on</h2><a href="#/club/events">See all</a></div>
      ${ui.view(evE, (rows) => { const list = rows.filter((e) => new Date(e.ends_at || e.starts_at) > Date.now()).sort((a, b) => ids.has(b.club_id) - ids.has(a.club_id) || new Date(a.starts_at) - new Date(b.starts_at)).slice(0, 8);
        return list.length ? `<div class="ck-rail ${list.length === 1 ? "one" : ""}">${list.map((e) => ui.eventCard(e)).join("")}</div>` : `<p class="ck-none">No club events are planned right now. Follow clubs to hear about the next one.</p>`; }, { n: 1, h: 230 })}</section>`;
  }

  function personal(mine, evE) {
    const ids = mine.map((m) => m.club_id);
    const mtE = store.use(`me:meetings:${ids.join(",")}`, () => api.myMeetings(ids), { ttl: 60e3 });
    const tkE = store.use("me:tasks", api.myTasks, { ttl: 45e3 });
    const anE = store.use(`me:ann:${ids.join(",")}`, () => api.feed({ clubIds: ids, kind: "announcement", limit: 4 }), { ttl: 60e3 });
    const chE = store.use("me:channels", api.channels, { ttl: 30e3 });
    const agenda = [...(evE.value || []).filter((e) => ids.includes(e.club_id)).map((e) => ({ at: e.starts_at, title: e.title, place: e.venue, kind: "Event", href: `#/club/event?id=${e.id}` })),
      ...(mtE.value || []).map((m) => ({ at: m.starts_at, title: m.title, place: m.location || (m.online_link ? "Online" : ""), kind: "Meeting", href: `#/club/meeting?id=${m.id}` }))]
      .filter((x) => new Date(x.at) > Date.now() - 3 * 36e5).sort((a, b) => new Date(a.at) - new Date(b.at)).slice(0, 4);
    const chats = (chE.value || []).filter((c) => c.last_body).slice(0, 3);
    return `<div class="ck-cols"><section><div class="ck-sec"><h2>Coming up for you</h2></div>
        ${agenda.length ? `<div class="cl-list">${agenda.map((x) => ui.agendaRow(x)).join("")}</div>` : `<p class="ck-none">No meetings or events from your clubs yet.</p>`}</section>
      <section><div class="ck-sec"><h2>Your tasks</h2><a href="#/club/me?tab=tasks">See all</a></div>
        ${ui.view(tkE, (rows) => (rows.length ? `<div class="cl-list">${rows.slice(0, 4).map(taskRow).join("")}</div>` : `<p class="ck-none">You have no open tasks.</p>`), { n: 2, h: 56 })}</section>
      <section><div class="ck-sec"><h2>News from your clubs</h2><a href="#/club/feed">See all</a></div>
        ${ui.view(anE, (rows) => (rows.length ? `<div class="cl-list">${rows.slice(0, 3).map((p) => `<a class="cl-li" href="#/club/post?id=${p.id}">${ui.logo(p.clubs || {}, "sm")}<span class="body"><b class="clamp2">${esc(p.title)}</b><span>${esc(p.clubs?.short_name || p.clubs?.name || "")} · ${ui.ago(p.created_at)}</span></span></a>`).join("")}</div>` : `<p class="ck-none">Your clubs haven't posted yet.</p>`), { n: 2, h: 56 })}</section>
      ${chats.length ? `<section><div class="ck-sec"><h2>Chats</h2><a href="#/club/messages">See all</a></div><div class="cl-list">${chats.map((c) => `<a class="cl-li" href="#/club/chat?id=${c.id}">${c.kind === "dm" ? ui.ava(c.other_name) : ui.logo({ name: c.club_name, short_name: c.club_short, color: c.club_color, logo_url: c.club_logo }, "sm")}
          <span class="body"><b class="ellipsis">${esc(c.name)}</b><span class="ellipsis">${esc(c.last_author ? `${c.last_author.split(" ")[0]}: ` : "")}${esc(c.last_body)}</span></span>${c.unread ? `<span class="badge-n" aria-label="${c.unread} unread">${c.unread > 9 ? "9+" : c.unread}</span>` : ""}</a>`).join("")}</div></section>` : ""}</div>`;
  }
  function taskRow(t) {
    const due = t.due ? new Date(`${t.due}T23:59:00+06:00`) : null, late = due && due < Date.now();
    return `<a class="cl-li" href="#/club/task?id=${t.id}"><span class="itile sm ${t.status === "doing" ? "blue" : "gray"}">${icon(t.status === "doing" ? "clock" : "checksq")}</span>
      <span class="body"><b class="clamp2">${esc(t.title)}</b><span>${esc(t.clubs?.short_name || "")}${due ? ` · <span class="${late ? "ck-late" : ""}">${late ? "Overdue since" : "Due"} ${ui.dateShort(due)}</span>` : ""}</span></span>${t.priority === "high" ? ui.st(["High", "red"]) : ""}</a>`;
  }

  /* Clubs worth a look: recruiting first, then the ones already active here. */
  function suggest(mine) {
    const all = store.use("clubs:all", api.listClubs, { ttl: 5 * 60e3 }).value || [], counts = store.use("clubs:counts", api.counts, { ttl: 60e3 }).value || {};
    const in_ = new Set(mine.map((m) => m.club_id)), follows = kit.me() ? store.use("me:follows", api.follows).value || [] : [];
    const list = all.filter((c) => !in_.has(c.id) && !follows.includes(c.id)).sort((a, b) => (b.recruiting && b.status === "active") - (a.recruiting && a.status === "active") || (b.status === "active") - (a.status === "active")).slice(0, 8);
    return list.length ? `<section><div class="ck-sec"><h2>Clubs to follow</h2><a href="#/club/explore">See all</a></div><div class="ck-rail">${list.map((c) => ui.clubCard(c, { ...(counts[c.id] || {}), follow: true })).join("")}</div></section>` : "";
  }
}
