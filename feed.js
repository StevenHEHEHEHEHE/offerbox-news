// 情报列表：六个方向盒子 + 类型 + 搜索，左边列表、右边阅读面板（窄屏改用抽屉）。
import { esc, glyph, parts, reducedMotion, weekday } from "./issue.js?v=1798866005751";

const PAGE = 40;
const beijing = (iso) => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString();
const sectionLabel = (meta, key) => meta.sections.find((s) => s.key === key)?.label;
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>';

/** 转义后把搜索词标出来。 */
function marked(text, q) {
  if (!q) return esc(text);
  const lower = text.toLowerCase();
  let out = "", from = 0;
  for (let at = lower.indexOf(q); at >= 0; at = lower.indexOf(q, from)) {
    out += `${esc(text.slice(from, at))}<mark>${esc(text.slice(at, at + q.length))}</mark>`;
    from = at + q.length;
  }
  return out + esc(text.slice(from));
}

function rowHtml(it, { meta, starred, q = "", withDate = true }) {
  const at = beijing(it.timelineAt), label = sectionLabel(meta, it.section);
  return `<li class="entry${it.selected ? " picked" : ""}" data-id="${esc(it.id)}">
    <div class="rowmeta">${it.selected ? '<span class="pick">精选</span>' : ""}${label ? `<span class="dir" data-key="${it.section}">${esc(label)}</span>` : ""}
      <span>${esc(it.source?.name || "")}</span><time datetime="${esc(it.timelineAt)}">${withDate ? `${Number(at.slice(5, 7))}月${Number(at.slice(8, 10))}日 ` : ""}${at.slice(11, 16)}</time></div>
    <h3><a href="#/item/${encodeURIComponent(it.id)}">${marked(it.title, q)}</a></h3>
    ${it.summary ? `<p>${marked(it.summary, q)}</p>` : ""}
    <button type="button" class="star" data-star="${esc(it.id)}" aria-label="收藏" aria-pressed="${starred.has(it.id)}">${STAR}</button></li>`;
}
export const rowsHtml = (items, options) => items.map((it) => rowHtml(it, options)).join("");

/** 一条情报的阅读面板；电脑右栏、抽屉和整页共用。 */
export function readerHtml(it, { meta, items, starred, q = "", drawer = false, keys = false }) {
  const at = beijing(it.publishedAt || it.timelineAt), url = it.links?.original || "";
  const label = sectionLabel(meta, it.section);
  const tags = new Set(it.tags || []);
  // 相关：共同标签多的在前，同样多的按时间。
  const related = items.filter((o) => o.id !== it.id).map((o) => [o, (o.tags || []).filter((t) => tags.has(t)).length])
    .filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o]) => o);
  return `<div class="reader">
    <div class="cap" data-key="${it.section || ""}"><p>${label ? `<span>${esc(label)}</span>` : ""}<span>${esc(it.source?.name || "")}</span><time>${Number(at.slice(5, 7))}月${Number(at.slice(8, 10))}日 ${at.slice(11, 16)}</time></p>
      <h2>${marked(it.title, q)}</h2>${drawer ? '<button type="button" class="close" aria-label="关闭"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button>' : ""}</div>
    <div class="body" tabindex="0">
      ${it.summary ? `<h3>AI 导读</h3><p>${marked(it.summary, q)}</p>` : "<p>这条没有导读，请看原文。</p>"}
      ${it.reason ? `<div class="why"><h3>为什么值得看</h3><p>${esc(it.reason)}</p></div>` : ""}
      ${tags.size ? `<div class="tags">${[...tags].map((t) => `<a href="#/feed?q=${encodeURIComponent(t)}">${esc(t)}</a>`).join("")}</div>` : ""}
      ${related.length ? `<div class="related"><h3>相关情报</h3>${related.map((o) => `<a href="#/item/${encodeURIComponent(o.id)}">${esc(o.title)}</a>`).join("")}</div>` : ""}
      ${keys ? '<p class="keys"><kbd>J</kbd> <kbd>K</kbd> 换一条　<kbd>S</kbd> 收藏　<kbd>O</kbd> 打开原文</p>' : ""}
    </div>
    <div class="acts">${/^https?:\/\//i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">读原文</a>` : ""}
      <button type="button" data-text="1" data-star="${esc(it.id)}" aria-pressed="${starred.has(it.id)}">${starred.has(it.id) ? "已收藏" : "收藏"}</button>
      <button type="button" data-copy="${esc(it.id)}">复制链接</button></div>
  </div>`;
}

/** 类型：全部、精选，再加站点的内容分类。 */
function typesOf(meta) {
  return [{ key: "", label: "全部", match: () => true }, { key: "featured", label: "精选", match: (it) => it.selected },
    ...meta.categories.filter((c) => c.inFilter).map((c) => ({ key: c.key, label: c.label, match: (it) => it.category === c.key }))];
}

export function mountFeed(root, { meta, items, starred, seen, onlyStarred, params, issue, mine, onRoute }) {
  const types = typesOf(meta);
  const wide = matchMedia("(min-width: 1101px)");
  const cleanup = new AbortController(), { signal } = cleanup;
  const state = { d: params.get("d") || "", t: params.get("t") || "", q: params.get("q") || "", shown: PAGE, open: null };
  if (!sectionLabel(meta, state.d)) state.d = "";
  if (!types.some((t) => t.key === state.t)) state.t = "";
  const directions = [{ key: "", label: "全部" }, ...[...meta.sections].sort((a, b) => (b.key === mine) - (a.key === mine))];
  const signalOf = (key) => issue?.table.find((r) => r.section === sectionLabel(meta, key));
  let list = [];

  root.innerHTML = `
    <header class="band"><div class="flood" hidden></div><div class="wrap">
      <div class="bandhead"><div><h1></h1><p class="sub"></p></div><div class="bigglyph"></div></div>
      <div class="boxes" role="group" aria-label="按方向看"></div></div></header>
    <div class="filters"><div class="wrap"><div class="chips" role="group" aria-label="按类型看"></div>
      <label class="find"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z M15.5 15.5L21 21"/></svg>
        <input id="q" type="search" autocomplete="off" aria-label="搜索情报" placeholder="搜公司、岗位、关键词" /></label></div></div>
    <div class="wrap split"><div class="list"></div><aside class="pane" aria-label="阅读面板"></aside></div>`;
  const $ = (selector) => root.querySelector(selector);
  const band = $(".band"), flood = $(".band .flood"), pane = $(".pane"), listEl = $(".list"), input = $("#q");
  input.value = state.q;

  const type = () => types.find((t) => t.key === state.t);
  const bandKey = () => state.d || (state.t === "interview" ? "interview" : "");
  const query = () => state.q.trim().toLowerCase();
  const matches = (it, { d = state.d, t = type() } = {}) => {
    if (d && !it.directions.includes(d)) return false;
    if (!t.match(it)) return false;
    const q = query();
    if (!onlyStarred && !q && meta.folded?.[it.id]) return false;
    return !q || [it.title, it.summary, it.source?.name, ...(it.tags || [])].join(" ").toLowerCase().includes(q);
  };

  /* 页头换色：从点的地方漫开。 */
  let floodTimer = 0;
  function paintBand(origin) {
    const key = bandKey();
    clearTimeout(floodTimer);
    const done = () => { band.dataset.key = key; flood.hidden = true; };
    if (!origin || reducedMotion.matches || band.dataset.key === key) return done();
    const at = origin.getBoundingClientRect(), box = band.getBoundingClientRect();
    const x = at.left + at.width / 2 - box.left, y = at.top + at.height / 2 - box.top;
    flood.dataset.key = key;
    flood.hidden = false;
    flood.getAnimations().forEach((a) => a.cancel());
    flood.animate([{ clipPath: `circle(0 at ${x}px ${y}px)` }, { clipPath: `circle(${Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y))}px at ${x}px ${y}px)` }],
      { duration: 560, easing: "cubic-bezier(.55,0,.25,1)", fill: "forwards" });
    floodTimer = setTimeout(done, 570);
  }

  function renderHead() {
    const row = signalOf(state.d), label = sectionLabel(meta, state.d), lead = meta.sections.find((s) => s.key === state.d)?.lead;
    $("h1").textContent = label || (onlyStarred ? "收藏" : state.t === "interview" ? "面经" : "情报");
    $(".sub").innerHTML = row ? `${Number(issue.date.slice(5, 7))}月${Number(issue.date.slice(8, 10))}日的信号：<b>${esc(row.signal)}</b>。${esc(row.line)}`
      : onlyStarred ? "收藏只存在这台设备的浏览器里，换设备或清缓存会丢。"
      : state.t === "interview" ? "面试真题、流程和备考方法。先选你投的方向，再搜公司名。"
      : lead ? `${lead.label}排在前面，${lead.rest}在后，各自按时间排。` : label ? "这个方向的公开消息，按时间排。" : "日报背后的素材都在这里，按方向、类型和关键词翻。";
    $(".bigglyph").innerHTML = glyph(row?.signal);
    $(".boxes").innerHTML = directions.map((d) => `<button type="button" class="dirbox${d.key && d.key === mine ? " mine" : ""}" data-key="${d.key}" data-d="${d.key}" aria-pressed="${d.key === state.d}">
      <b>${esc(d.label)}</b><small>${items.filter((it) => matches(it, { d: d.key })).length} 条</small>${glyph(signalOf(d.key)?.signal)}</button>`).join("");
    $(".chips").innerHTML = types.filter((t) => t.key === "" || t.key === state.t || items.some(t.match))
      .map((t) => `<button type="button" data-t="${t.key}" aria-pressed="${t.key === state.t}">${esc(t.label)}</button>`).join("");
  }

  /** 有的方向分两段排：先放带指定标签的，其余在后；段内仍按时间。J/K 和“再看”按这个顺序走。 */
  function segments() {
    const found = items.filter((it) => matches(it));
    const lead = meta.sections.find((s) => s.key === state.d)?.lead;
    if (!lead) return [{ items: found }];
    const first = (it) => (it.tags || []).includes(lead.tag);
    return [{ label: lead.label, items: found.filter(first) }, { label: lead.rest, items: found.filter((it) => !first(it)) }]
      .filter((s) => s.items.length);
  }

  /** 一段按天分组；“上次看到这里”画在本段新旧交界处。 */
  function daysHtml(segment, visible) {
    const days = new Map();
    let divided = !seen || Date.parse(segment[0].timelineAt) <= seen;
    for (const it of visible) {
      const day = beijing(it.timelineAt).slice(0, 10);
      if (!days.has(day)) days.set(day, []);
      if (!divided && Date.parse(it.timelineAt) <= seen) { divided = true; days.get(day).push('<li class="seen">上次看到这里</li>'); }
      days.get(day).push(rowHtml(it, { meta, starred, q: query(), withDate: false }));
    }
    const total = new Map();
    for (const it of segment) { const day = beijing(it.timelineAt).slice(0, 10); total.set(day, (total.get(day) || 0) + 1); }
    return [...days].map(([day, rows]) => `<section class="day"><h2 class="dayhead"><b>${Number(day.slice(8))}</b>${Number(day.slice(5, 7))}月 ${weekday(day)}<br>${total.get(day)} 条</h2><ol class="rows">${rows.join("")}</ol></section>`).join("");
  }

  function renderList() {
    const sections = segments();
    list = sections.flatMap((s) => s.items);
    if (!list.length) {
      const filtered = state.d || state.t || state.q;
      listEl.innerHTML = `<div class="empty">${filtered
        ? `<h2>没有符合的情报</h2><p>${state.q ? `没搜到“${esc(state.q)}”。换个更短的词，或者放宽方向和类型。` : "这个方向下暂时没有这一类消息。"}</p><button type="button" data-reset>清掉筛选</button>`
        : onlyStarred ? '<h2>还没有收藏</h2><p>看到有用的，点标题右边的书签，就会出现在这里。</p><a class="go" href="#/feed">去看情报</a>' : "<h2>还没有情报</h2><p>下次更新后再来看。</p>"}</div>`;
      pane.hidden = true;
      return;
    }
    let room = state.shown;
    listEl.innerHTML = sections.map((s) => {
      const visible = s.items.slice(0, room);
      room -= visible.length;
      return visible.length ? `${s.label ? `<h2 class="seghead">${esc(s.label)}<small>${s.items.length} 条</small></h2>` : ""}${daysHtml(s.items, visible)}` : "";
    }).join("")
      + (list.length > state.shown ? `<button type="button" class="more-rows">再看 ${Math.min(PAGE, list.length - state.shown)} 条</button>` : "");
    pane.hidden = false;
    select(list.some((it) => it.id === state.open) ? state.open : list[0].id);
  }

  function select(id, scroll = false) {
    const changed = state.open !== id || !pane.firstChild;
    state.open = id;
    for (const row of listEl.querySelectorAll(".entry")) {
      const on = wide.matches && row.dataset.id === id;
      on ? row.setAttribute("aria-current", "true") : row.removeAttribute("aria-current");
      if (on && scroll) row.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
    }
    if (changed) pane.innerHTML = readerHtml(items.find((it) => it.id === id), { meta, items, starred, q: query(), keys: true });
  }

  /** 筛选写进地址，能分享、能后退；不触发路由。 */
  function apply(origin) {
    state.shown = PAGE;
    const next = new URLSearchParams(Object.entries({ d: state.d, t: state.t, q: state.q.trim() }).filter(([, v]) => v));
    history.replaceState(null, "", `#/${onlyStarred ? "starred" : "feed"}${next.size ? `?${next}` : ""}`);
    onRoute(onlyStarred ? "starred" : state.t === "interview" ? "interview" : "feed");
    pane.replaceChildren();
    renderHead();
    paintBand(origin);
    renderList();
    const top = $(".filters").offsetTop - parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav"));
    if (scrollY > top) scrollTo(0, top);
  }

  root.addEventListener("click", (e) => {
    const box = e.target.closest("[data-d]"), chip = e.target.closest("[data-t]");
    if (box) {
      state.d = state.d === box.dataset.d ? "" : box.dataset.d;
      apply(box);
      $(`[data-d="${state.d}"]`).focus({ preventScroll: true });
    } else if (chip) {
      state.t = chip.dataset.t;
      apply(chip);
      $(`[data-t="${state.t}"]`).focus({ preventScroll: true });
    } else if (e.target.closest("[data-reset]")) {
      Object.assign(state, { d: "", t: "", q: "" });
      input.value = "";
      apply();
    } else if (e.target.closest(".more-rows")) {
      state.shown += PAGE;
      renderList();
    } else if (wide.matches && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      const a = e.target.closest('a[href^="#/item/"]');
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      select(decodeURIComponent(a.hash.slice("#/item/".length)));
    }
  }, { signal });

  let typing;
  input.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(() => { state.q = input.value; apply(); }, 120); }, { signal });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") { input.value = state.q = ""; apply(); input.blur(); } }, { signal });

  document.addEventListener("keydown", (e) => {
    if (!wide.matches || !list.length || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea") || document.querySelector("dialog[open]")) return;
    const key = e.key.toLowerCase(), at = list.findIndex((it) => it.id === state.open);
    if (key === "j" || key === "k") {
      const next = Math.max(0, Math.min(list.length - 1, at + (key === "j" ? 1 : -1)));
      if (next >= state.shown) { state.shown += PAGE; renderList(); }
      select(list[next].id, true);
    } else if (key === "s") pane.querySelector("[data-star]")?.click();
    else if (key === "o") pane.querySelector(".acts a")?.click();
  }, { signal });
  wide.addEventListener("change", () => select(state.open), { signal });

  renderHead();
  paintBand();
  renderList();
  return () => { cleanup.abort(); clearTimeout(floodTimer); clearTimeout(typing); };
}
