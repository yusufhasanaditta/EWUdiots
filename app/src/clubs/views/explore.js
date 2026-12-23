/* Explore (#/club/explore): every EWU club, searchable, with category chips. Clubs that aren't run on EWUdiots yet
   are listed as "Not on EWUdiots yet" with a link to their official page and a way for the president to claim them. */
import { CATEGORIES } from "../perms.js";

/** @param {Record<string, any>} pages @param {any} kit */
export function register(pages, kit) {
  const { ui, icon, esc, api, store } = kit;
  const CAT = { all: ["grid", "purple"], tech: ["zap", "blue"], business: ["briefcase", "orange"], arts: ["star", "pink"], social: ["heart", "red"], debate: ["chat", "teal"], sports: ["trophy", "green"], science: ["cap", "yellow"], other: ["community", "gray"] };
  let q = "", cat = "all", only = "", fromLink = "";

  pages["club/explore"] = () => {
    // A link like #/club/explore?cat=tech (from Home) picks the category once.
    const lc = kit.param("cat") || ""; if (lc && lc !== fromLink) { cat = CATEGORIES[lc] ? lc : "all"; fromLink = lc; }
    const head = kit.head("Clubs");
    if (!api) return head + kit.gate("clubs");
    const ce = store.use("clubs:all", api.listClubs, { ttl: 5 * 60e3 }), counts = store.use("clubs:counts", api.counts, { ttl: 60e3 }).value || {};
    const mine = kit.memberships().value || [], follows = kit.me() ? store.use("me:follows", api.follows).value || [] : [];
    return `${head}
      <div class="searchbar cl-search">${icon("search")}<input class="input" id="ex-q" type="search" placeholder="Robotics, debate, photography…" aria-label="Search clubs" value="${esc(q)}" autocomplete="off"></div>
      <nav class="ck-cats" aria-label="Category">${[["all", "All"], ...Object.entries(CATEGORIES)].map(([v, l]) => `<button data-cat="${v}" aria-pressed="${cat === v}"><span class="itile ${CAT[v][1]}">${icon(CAT[v][0])}</span>${esc(l)}</button>`).join("")}</nav>
      <div class="ck-only">${[["recruiting", "Recruiting"], ...(kit.me() ? [["mine", "My clubs"], ["following", "Following"]] : [])].map(([v, l]) => `<button class="chip" data-only="${v}" aria-pressed="${only === v}">${l}</button>`).join("")}</div>
      <div class="mt">${ui.view(ce, (rows) => {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        const list = rows.filter((c) => (cat === "all" || c.category === cat)
          && (!words.length || words.every((w) => `${c.name} ${c.short_name} ${c.tagline} ${CATEGORIES[c.category]}`.toLowerCase().includes(w)))
          && (only !== "recruiting" || c.recruiting) && (only !== "mine" || mine.some((m) => m.club_id === c.id && m.status === "active")) && (only !== "following" || follows.includes(c.id)))
          // Clubs that are active on EWUdiots first, then by name.
          .sort((a, b) => (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1) || a.name.localeCompare(b.name));
        if (!list.length) return ui.emptyBox("search", "No clubs match", "Try another word or category.");
        const card = (c) => ui.clubCard(c, { ...(counts[c.id] || {}), mine: mine.find((m) => m.club_id === c.id && m.status === "active"), following: follows.includes(c.id), follow: !mine.some((m) => m.club_id === c.id && m.status === "active") });
        const live = list.filter((c) => c.status === "active"), rest = list.filter((c) => c.status !== "active");
        return `${live.length ? `<div class="ck-sec"><h2>On EWUdiots</h2><span class="xs">${ui.plural(live.length, "club")}</span></div><div class="ck-grid">${live.map(card).join("")}</div>` : ""}
          ${rest.length ? `<div class="ck-sec"><h2>${live.length ? "More EWU clubs" : "EWU clubs"}</h2><span class="xs">${ui.plural(rest.length, "club")}</span></div><div class="ck-grid">${rest.map(card).join("")}</div>` : ""}`;
      }, { n: 6, h: 120 })}</div>
      ${kit.me() ? `<button class="ck-row-btn mt" id="ex-request">${icon("plus")}<span class="grow"><b>Is your club missing?</b><small>Register it and the EWUdiots team will check it.</small></span>${icon("chevR", "sm")}</button>` : ""}
      <p class="xs mt" style="text-align:center">Club list from ewubd.edu/clubs. Unofficial · not affiliated with EWU.</p>`;
  };
  pages["club/explore"].mount = (el) => {
    const input = kit.$("#ex-q", el);
    input?.addEventListener("input", () => { q = input.value; const pos = input.selectionStart; kit.ctx.rerender(); const i = kit.$("#ex-q"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } });
    kit.$$("[data-cat]", el).forEach((b) => b.addEventListener("click", () => { cat = b.dataset.cat; kit.ctx.rerender(); }));
    kit.$$("[data-only]", el).forEach((b) => b.addEventListener("click", () => { only = only === b.dataset.only ? "" : b.dataset.only; kit.ctx.rerender(); }));
    kit.$("#ex-request", el)?.addEventListener("click", () => kit.go("#/club/register"));
    kit.bindRetry(el);
  };

}
