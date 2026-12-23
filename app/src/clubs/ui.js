/* EWUdiots Club: shared building blocks for the club screens (cards, badges, states, form controls, files).
   Everything that puts text into HTML goes through esc(); links and images are https-only (the database checks too). */
import qrcode from "qrcode-generator";
import { CATEGORIES, AUDIENCES, rankTone } from "./perms.js";

const TZ = "Asia/Dhaka";

/** @param {{ icon: Function, esc: (s: unknown) => string, openModal: Function, modalHead: Function, toast: Function }} ctx */
export function createUI(ctx) {
  const { icon, esc } = ctx;

  /* ── Formatting ── */
  // Times read like the boards: "5:00 PM".
  const when = (d, o) => new Date(d).toLocaleString("en-GB", { timeZone: TZ, ...(o.hour ? { hour12: true } : {}), ...o }).replace(/\b(am|pm)\b/, (x) => x.toUpperCase());
  const dateShort = (d) => when(d, { day: "numeric", month: "short" });
  const dateLong = (d) => when(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const dateTime = (d) => when(d, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  function ago(d) {
    const s = Math.max(1, Math.round((Date.now() - new Date(d)) / 1000));
    if (s < 60) return "just now";
    const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
    const dd = Math.round(h / 24); return dd < 7 ? `${dd} d ago` : dateShort(d);
  }
  const initials = (name) => String(name || "?").replace(/^(EWU|IEEE)\s+/i, "").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !/^(of|and|the|for|club|&)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "C";
  /** Plain text with line breaks and https links (no HTML from users ever reaches the page). */
  const rich = (text) => esc(text).replace(/(https:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\n/g, "<br>");
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  /* ── Identity ── */
  const logo = (club, size = "md") => club?.logo_url
    ? `<img class="cl-logo ${size}" src="${esc(club.logo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="cl-logo ${size} mono" style="--cc:${esc(tint(club))}" aria-hidden="true">${esc(club?.short_name?.replace(/^EWU/, "").slice(0, 4) || initials(club?.name))}</span>`;
  /* A club that never picked a colour (all have the database default) gets its category's, so the list isn't one purple wall. */
  const HUE = { tech: "#2563EB", business: "#0F766E", arts: "#DB2777", social: "#DC2626", debate: "#B45309", sports: "#15803D", science: "#0E7490" };
  const tint = (club) => (club?.color && !/^#7c3aed$/i.test(club.color) ? club.color : HUE[club?.category] || "#7C3AED");
  const verified = (club) => (club?.verified ? `<span class="cl-verified" title="Verified by the EWUdiots team">${icon("checkc", "sm")}<span class="sr-only">Verified</span></span>` : "");
  const pill = (text, tone = "") => `<span class="pill ${tone}">${text}</span>`;
  const audiencePill = (v, wing = "") => (v === "public" ? "" : pill(`${icon(v === "exec" ? "lock" : "users", "sm")} ${esc(v === "wing" && wing ? `${wing} wing` : AUDIENCES[v] || v)}`, v === "exec" ? "amber" : "purple"));
  // Position pill with the board's icon: a crown for officers, people for the committee, a person for members.
  const rolePill = (rank, name) => `<span class="cl-role t-${rankTone(rank)}">${icon(rank <= 3 ? "crown" : rank <= 6 ? "users" : "user")}${esc(name)}</span>`;
  const person = (name, sub = "", right = "") => `<div class="lrow"><span class="avatar sm">${esc(initials(name))}</span><span class="body"><b>${esc(name || "Member")}</b>${sub ? `<span>${sub}</span>` : ""}</span>${right}</div>`;

  /** Cover art: the picture, or the club's colour with its initials. Never invents a photo. */
  const cover = (club, img = club?.cover_url) => `<span class="ck-cover" style="--cc:${esc(tint(club))}" aria-hidden="true">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<b>${esc(club?.short_name?.replace(/^EWU\s*|\s*club$/gi, "").slice(0, 8) || initials(club?.name))}</b>`}</span>`;
  /** Follow button: works anywhere (index.js listens for [data-follow]). */
  const followBtn = (club, on) => `<button type="button" class="btn sm ${on ? "neutral" : "soft"}" data-follow="${esc(club.id)}" aria-pressed="${!!on}" aria-label="${on ? "Unfollow" : "Follow"} ${esc(club.name)}">${on ? "Following" : "Follow"}</button>`;
  /** Club card: cover, logo over its edge, name, size, and one action. */
  const clubCard = (club, { members = 0, followers = 0, mine = null, following = false, follow = false } = {}) => `
    <article class="ck-club">${cover(club)}${logo(club, "lg")}
      <a class="ck-link" href="#/club/c?slug=${encodeURIComponent(club.slug)}"><b class="clamp2">${esc(club.name)}${verified(club)}</b></a>
      <span class="ck-sub">${esc(CATEGORIES[club.category] || "Club")}${club.status !== "active" ? " · Not on EWUdiots yet" : members ? ` · ${plural(members, "member")}` : followers ? ` · ${plural(followers, "follower")}` : ""}</span>
      <div class="ck-foot-row">${club.recruiting && club.status === "active" && !mine ? st(["Recruiting", "green"]) : mine ? st([mine.role_name || "Member", "purple"]) : ""}${follow ? followBtn(club, following) : ""}</div></article>`;
  /** Event card with a poster, the day on it, and what it costs. */
  const eventCard = (e) => {
    const tiers = e.ticketing?.enabled ? e.ticketing.tiers || [] : [], low = tiers.length ? Math.min(...tiers.map((x) => Number(x.price) || 0)) : null;
    const c = e.clubs || {}, ended = new Date(e.ends_at || new Date(e.starts_at).getTime() + 3 * 36e5) < Date.now(), live = !ended && new Date(e.starts_at) < Date.now();
    return `<a class="ck-ev ${ended ? "past" : ""}" href="#/club/event?id=${e.id}"><span class="ck-evart">${cover(c, e.image)}${dchip(e.starts_at)}${live ? st(["Happening now", "green"]) : ended ? st(["Ended", "gray"]) : e.visibility === "members" ? st(["Members only", "gray"], "lock") : ""}</span>
      <b class="clamp2">${esc(e.title)}</b><span class="ck-sub">${when(e.starts_at, { weekday: "short" })}${e.all_day ? ", all day" : `, ${time(e.starts_at)}`}${e.venue ? ` · ${esc(e.venue)}` : ""}</span>
      <span class="ck-evby">${logo(c, "xs")}<span class="ellipsis">${esc(c.short_name || c.name || e.organizer || "")}</span>${low !== null ? `<b class="num">${low > 0 ? `From ${money(low)}` : "Free"}</b>` : e.form_id && !ended ? "<b>Register</b>" : ""}</span></a>`;
  };
  /** One dated line: a meeting or an event. */
  const agendaRow = (x) => `<a class="cl-li" href="${x.href}">${dchip(x.at)}<span class="body"><b class="clamp2">${esc(x.title)}</b><span>${time(x.at)}${x.place ? ` · ${esc(x.place)}` : ""}</span></span>${x.kind ? st([x.kind, x.kind === "Meeting" ? "amber" : "purple"]) : ""}</a>`;

  /* ── States ── */
  const skeleton = (n = 3, h = 96) => `<div class="stack">${Array.from({ length: n }, () => `<div class="skel" style="height:${h}px"></div>`).join("")}</div>`;
  const errorBox = (msg, retry = true) => `<div class="alert red" role="alert"><span class="a-ic">${icon("alert")}</span><div class="grow"><b>Couldn't load this</b><p>${esc(msg)}</p></div>${retry ? `<button class="btn sm" data-cl-retry>${icon("reset", "sm")} Retry</button>` : ""}</div>`;
  const emptyBox = (ic, title, text, action = "") => `<div class="card">${ctx.empty(`icon:${ic}`, esc(title), text, action)}</div>`;
  /** Render an entry from store.use(): loading → skeleton, error (with no old value) → message, else render(value). */
  const view = (entry, render, { n = 3, h = 96 } = {}) => (entry.loading && entry.value === undefined ? skeleton(n, h) : entry.error && entry.value === undefined ? errorBox(entry.error) : render(entry.value));

  /* ── Form controls ── */
  const field = (label, control, hint = "") => `<label class="field">${label}${control}${hint ? `<span class="hint">${hint}</span>` : ""}</label>`;
  const input = (name, value = "", attrs = "") => `<input class="input" name="${esc(name)}" value="${esc(value ?? "")}" ${attrs}>`;
  const area = (name, value = "", attrs = "") => `<textarea class="input cl-area" name="${esc(name)}" ${attrs}>${esc(value ?? "")}</textarea>`;
  const select = (name, options, value = "", attrs = "") => `<select class="select" name="${esc(name)}" ${attrs}>${(Array.isArray(options) ? options.map((o) => (Array.isArray(o) ? o : [o, o])) : Object.entries(options)).map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const toggle = (name, checked, label, sub = "") => `<label class="cl-toggle"><span class="grow"><b>${label}</b>${sub ? `<span class="xs">${sub}</span>` : ""}</span><span class="switch"><input type="checkbox" name="${esc(name)}" ${checked ? "checked" : ""}><span></span></span></label>`;
  /** FormData → plain object; checkboxes become booleans. */
  function values(form) {
    const o = Object.fromEntries(new FormData(form));
    form.querySelectorAll('input[type="checkbox"][name]').forEach((c) => { if (!c.closest("[data-multi]")) o[c.name] = c.checked; });
    return o;
  }
  /** Show a field error under the control with that name (or a box at #cl-err). */
  function fail(root, msg) { const box = root.querySelector("#cl-err"); if (box) box.innerHTML = `<div class="alert red mt-s" role="alert"><span class="a-ic">${icon("alert")}</span><div><b>${esc(msg)}</b></div></div>`; else ctx.toast(msg, "error"); }

  /* ── Files ── */
  const pickFile = (accept = "image/*") => new Promise((res) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = accept;
    i.addEventListener("change", () => res(i.files?.[0] || null), { once: true }); i.click();
  });
  /** Shrink a photo before upload (phones send 4–12 MB pictures). */
  async function shrink(file, max = 1600, quality = 0.85) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 900e3) return file;
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", quality));
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  }
  function download(name, content, type = "text/plain") {
    const a = document.createElement("a"); a.href = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30e3);
  }

  /* ── Sheets ── */
  const sheet = (title, body, onMount, opts) => ctx.openModal(`${ctx.modalHead(title)}${body}`, onMount, opts);

  /* ── v2.14 building blocks (clubs-v2.css) ── */
  /** Big page title with a muted line and actions on the right. */
  const ph = (title, sub = "", actions = "") => `<header class="cl-ph"><div class="min0"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${actions ? `<div class="actions">${actions}</div>` : ""}</header>`;
  /** Stat card. d = delta() from charts.js; spark = sparkline SVG. */
  const stat = (ic, tone, num, label, { d = null, spark = "", href = "", sub = "" } = {}) => {
    const tag = href ? "a" : "div";
    return `<${tag} class="cl-stat t-${tone}" ${href ? `href="${href}"` : ""}><span class="itile sm ${tone}">${icon(ic)}</span><span class="txt"><b class="num">${num}</b><span class="lbl">${label}</span></span>
      ${d || spark || sub ? `<span class="foot">${d ? `<span class="d ${d.up ? "up" : "down"}">${d.text}</span>` : sub ? `<span class="xs">${sub}</span>` : "<span></span>"}${spark}</span>` : ""}</${tag}>`;
  };
  const tile = (ic, tone, label, href, badge = 0) => `<a class="ck-tile" href="${href}"><span class="itile ${tone}">${icon(ic)}</span><span>${label}</span>${badge ? `<span class="badge-n">${badge > 9 ? "9+" : badge}</span>` : ""}</a>`;
  /** Pill tabs: items [[value, label, count?]], links built with href(value). */
  const seg = (items, active, href, cls = "") => `<nav class="cl-seg ${cls}" role="tablist">${items.map(([v, l, n]) => `<a role="tab" href="${href(v)}" aria-selected="${v === active}">${l}${n != null ? ` <span class="n">${n}</span>` : ""}</a>`).join("")}</nav>`;
  /** Status pill: [label, tone] from a status table, always text + colour. */
  const st = (pair, ic = "") => `<span class="st ${pair?.[1] || "gray"}">${ic ? icon(ic) : ""}${esc(pair?.[0] || "")}</span>`;
  const ava = (name, photo = "", size = "") => (photo ? `<span class="cl-ava ${size}"><img src="${esc(photo)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>` : `<span class="cl-ava ${size}" aria-hidden="true">${esc(initials(name))}</span>`);
  const avaStack = (people, max = 4) => `<span class="cl-stack">${people.slice(0, max).map((p) => ava(p.display_name || p.name, p.photo_url, "sm")).join("")}${people.length > max ? `<span class="more">+${people.length - max}</span>` : ""}</span>`;
  const dchip = (d, cls = "") => `<span class="cl-dchip ${cls}"><b>${when(d, { day: "2-digit" })}</b><span>${when(d, { month: "short" })}</span></span>`;
  /** Cover art: the image, or the title in big letters on the brand gradient. */
  // Cover art: the photo, or a soft poster with the title's initials (boards show photos; we never invent one).
  const art = (img, text = "") => (img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="cl-ph-art" aria-hidden="true"><b>${esc(initials(text))}</b></span>`);
  const money = (n) => `৳${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
  const time = (d) => when(d, { hour: "numeric", minute: "2-digit" });
  const sec = (title, link = "") => `<div class="cl-sec"><h2>${title}</h2>${link}</div>`;
  /** File-type badge from a name or mime type. */
  function ftype(name = "", mime = "") {
    const s = `${name} ${mime}`.toLowerCase();
    const [k, l] = /pdf/.test(s) ? ["pdf", "PDF"] : /(word|\.docx?\b)/.test(s) ? ["doc", "DOC"] : /(sheet|excel|\.xlsx?\b|\.csv\b|csv)/.test(s) ? ["xls", "XLS"] : /(presentation|\.pptx?\b)/.test(s) ? ["ppt", "PPT"]
      : /(image|\.png|\.jpe?g|\.webp|\.gif)/.test(s) ? ["img", "IMG"] : /zip/.test(s) ? ["zip", "ZIP"] : /^https?:/.test(name) ? ["link", "LINK"] : ["other", "FILE"];
    return `<span class="cl-ftype ${k}" aria-hidden="true">${l}</span>`;
  }
  const size = (b) => (!b ? "" : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
  /** Page numbers for long lists. */
  const pager = (page, pages) => (pages <= 1 ? "" : `<nav class="cl-pager" aria-label="Pages"><button data-pg="${page - 1}" ${page <= 1 ? "disabled" : ""} aria-label="Previous page">${icon("chevL", "sm")}</button>${
    Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1).map((p, i, a) => `${i && p - a[i - 1] > 1 ? "<span>…</span>" : ""}<button data-pg="${p}" ${p === page ? 'aria-current="page"' : ""}>${p}</button>`).join("")
  }<button data-pg="${page + 1}" ${page >= pages ? "disabled" : ""} aria-label="Next page">${icon("chevR", "sm")}</button></nav>`);
  const qrSvg = (text) => { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); };
  /** Confirm before anything consequential, then run fn (errors show as a toast and keep the dialog open). */
  const confirm = (title, text, yes, fn, danger = false) => ctx.confirmModal(title, text, yes, fn, danger);

  return { when, dateShort, dateLong, dateTime, ago, initials, rich, plural, logo, verified, pill, audiencePill, rolePill, person, cover, followBtn, clubCard, eventCard, agendaRow,
    skeleton, errorBox, emptyBox, view, field, input, area, select, toggle, values, fail, pickFile, shrink, download, sheet,
    ph, stat, tile, seg, st, ava, avaStack, dchip, art, money, time, sec, ftype, size, pager, qrSvg, confirm };
}
