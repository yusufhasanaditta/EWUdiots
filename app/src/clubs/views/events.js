/* Club events (#/club/events): search, when-tabs and poster cards grouped into this week, later and past. Everyone sees public events of every
   club (members-only ones of their own clubs); Completed lists the past events of the clubs you're in or follow.
   Club events also appear in the campus Events page. */

/** @param {Record<string, any>} pages @param {any} kit */
export function register(pages, kit) {
  const { ui, icon, esc, api, store } = kit;
  let tab = "all", scope = "all", q = "";

  const stateOf = (e, now = Date.now()) => (new Date(e.starts_at) > now ? "upcoming" : new Date(e.ends_at || new Date(e.starts_at).getTime() + 3 * 36e5) > now ? "ongoing" : "completed");

  pages["club/events"] = () => {
    const managers = kit.clubsWith("events.manage");
    const head = ui.ph("Events", "", `${kit.me() ? `<a class="btn neutral" href="#/club/tickets">${icon("ticket")} My tickets</a>` : ""}${managers.length ? `<a class="btn primary" href="#/club/manage?c=${managers[0].club_id}&tab=events&new=1" aria-label="Create an event">${icon("plus")} Create</a>` : ""}`);
    if (!api) return head + kit.gate("club events");
    const ee = store.use("club:upcoming", api.upcomingClubEvents, { ttl: 60e3 });
    const mine = new Set(kit.myClubs().map((m) => m.club_id));
    const follows = new Set(kit.me() ? store.use("me:follows", api.follows).value || [] : []);
    const ids = [...new Set([...mine, ...follows])];
    const pe = tab === "completed" || tab === "all" ? store.use(`club:past:${ids.join(",")}`, () => api.pastClubEvents(ids), { ttl: 5 * 60e3 }) : { value: [] };
    return `${head}${ui.view(ee, (up) => {
      const now = Date.now(), all = [...up, ...(pe.value || []).filter((e) => !up.some((u) => u.id === e.id))];
      const inScope = all.filter((e) => scope === "all" || mine.has(e.club_id) || follows.has(e.club_id));
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const list = inScope.filter((e) => (tab === "all" || stateOf(e, now) === tab) && (!words.length || words.every((w) => `${e.title} ${e.venue} ${e.clubs?.name} ${ui.dateLong(e.starts_at)}`.toLowerCase().includes(w))))
        .sort((a, b) => (stateOf(a, now) === "completed") - (stateOf(b, now) === "completed") || (stateOf(a, now) === "completed" ? new Date(b.starts_at) - new Date(a.starts_at) : new Date(a.starts_at) - new Date(b.starts_at)));
      const n = (s) => inScope.filter((e) => stateOf(e, now) === s).length;
      const day = 864e5, soon = list.filter((e) => stateOf(e, now) !== "completed"), week = soon.filter((e) => new Date(e.starts_at) - now < 7 * day), later = soon.filter((e) => !week.includes(e)), done = list.filter((e) => stateOf(e, now) === "completed");
      const part = (title, l) => (l.length ? `<div class="ck-sec"><h2>${title}</h2><span class="xs">${ui.plural(l.length, "event")}</span></div><div class="ck-grid ev">${l.map((e) => ui.eventCard(e)).join("")}</div>` : "");
      return `<div class="ck-find-row"><div class="searchbar cl-search grow">${icon("search")}<input class="input" id="ev-q" type="search" placeholder="Search events" aria-label="Search events" value="${esc(q)}" autocomplete="off"></div>
          ${kit.me() ? `<label class="cl-pick">${ui.select("scope", [["all", "All clubs"], ["mine", "My clubs"]], scope, 'id="ev-scope" aria-label="Which clubs"')}</label>` : ""}</div>
        <nav class="cl-seg" aria-label="When">${[["all", "All", 0], ["ongoing", "Now", n("ongoing")], ["upcoming", "Upcoming", n("upcoming")], ["completed", "Past", 0]].map(([v, l, c]) => `<button data-et="${v}" aria-pressed="${tab === v}">${l}${c ? ` <span class="n">${c}</span>` : ""}</button>`).join("")}</nav>
        ${part("This week", week)}${part("Later", later)}${part("Past events", done)}
        ${list.length ? "" : ui.emptyBox("calendar", q ? "No events match" : "No events here", q ? "Try another word, or clear the search." : scope === "mine" ? "Follow more clubs to see their events here." : "When clubs announce events, they show up here.")}`;
    }, { n: 4, h: 120 })}`;
  };
  pages["club/events"].mount = (el) => {
    kit.$$("[data-et]", el).forEach((b) => b.addEventListener("click", () => { tab = b.dataset.et; kit.ctx.rerender(); }));
    kit.$("#ev-scope", el)?.addEventListener("change", (e) => { scope = e.target.value; kit.ctx.rerender(); });
    const input = kit.$("#ev-q", el);
    input?.addEventListener("input", () => { q = input.value; const pos = input.selectionStart; kit.ctx.rerender(); const i = kit.$("#ev-q"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } });
    kit.bindRetry(el);
  };
}
