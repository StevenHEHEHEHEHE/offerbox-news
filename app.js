// 1:1 Morandi × Apple Glass static reader matching apps/web layout & interactions.
const STAR_KEY = "offerbox_static_stars_v1";
const THEME_KEY = "offerbox_static_theme_v1";

const state = {
  meta: null,
  hiring: null,
  featured: null,
  all: null,
  reports: null,
  allFilters: { category: "", q: "" },
  hiringFilters: { batch: "", roleTrack: "", industry: "", companyType: "", q: "" },
  stars: loadStars(),
};

const appEl = document.getElementById("app");
const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

function loadStars() {
  try {
    const raw = localStorage.getItem(STAR_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function toggleStar(id) {
  if (state.stars.has(id)) state.stars.delete(id);
  else state.stars.add(id);
  try {
    localStorage.setItem(STAR_KEY, JSON.stringify([...state.stars]));
  } catch {}
}

function initTheme() {
  const saved = (() => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } })();
  if (saved === "dark" || saved === "light") {
    document.documentElement.dataset.theme = saved;
  } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
    document.documentElement.dataset.theme = "dark";
  }
  const btn = document.getElementById("theme-toggle");
  btn?.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  });
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function toBeijing(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + 8 * 3600_000);
}

function fmtDate(iso) {
  const bj = toBeijing(iso);
  return bj ? bj.toISOString().slice(0, 10) : "";
}

function fmtTime(iso) {
  const bj = toBeijing(iso);
  return bj ? bj.toISOString().slice(11, 16) : "";
}

function fmtDayHeading(dayStr) {
  const d = new Date(`${dayStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return { label: dayStr, weekday: "" };
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return { label: `${m}月${day}日`, weekday: WEEKDAYS[d.getUTCDay()] || "" };
}

function fmtUpdated(iso) {
  const bj = toBeijing(iso);
  return bj ? `更新于 ${bj.toISOString().slice(5, 10)} ${bj.toISOString().slice(11, 16)}` : "";
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function ensureBaseData() {
  if (!state.meta) {
    state.meta = await fetchJson("./data/meta.json");
    document.title = `${state.meta.siteName} — 泛商科与互联网科技求职动态`;
    document.getElementById("site-name").textContent = state.meta.siteName;
    const mobileSiteName = document.getElementById("mobile-site-name");
    if (mobileSiteName) mobileSiteName.textContent = state.meta.siteName;
    document.getElementById("updated-at").textContent = fmtUpdated(state.meta.generatedAt);
  }
}

function setActiveNav(tab) {
  for (const el of document.querySelectorAll("[data-tab]")) {
    el.classList.toggle("active", el.dataset.tab === tab);
  }
}

function starIcon(starred) {
  return starred
    ? `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8"><path d="M6 4h12v17l-6-4-6 4V4z"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 4h12v17l-6-4-6 4V4z"/></svg>`;
}

function renderHiringStrip(meta) {
  if (!meta || !meta.employer) return "";
  const tracks = (meta.roleTracks || []).slice(0, 2).join(" / ");
  const locs = (meta.locations || []).slice(0, 2).join("·");
  return `
    <div class="hiring-strip">
      <strong>${esc(meta.employer)}</strong>
      <span class="badge badge-accent">${esc(meta.batch)}</span>
      ${meta.graduationYear && meta.graduationYear !== "详见公告" ? `<span>${esc(meta.graduationYear)}</span>` : ""}
      ${tracks ? `<span>· ${esc(tracks)}</span>` : ""}
      ${locs ? `<span>· ${esc(locs)}</span>` : ""}
      ${meta.applyUrlIsOfficial ? `<a class="apply-link" href="${esc(meta.applyUrl)}" target="_blank" rel="noopener noreferrer">直达网申 ↗</a>` : ""}
    </div>
  `;
}

function groupByDay(items) {
  const groups = new Map();
  for (const it of items) {
    const day = fmtDate(it.timelineAt || it.publishedAt || it.openedAt) || "近期";
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(it);
  }
  return [...groups.entries()];
}

function renderFeedTimeline(items, { showTags = true } = {}) {
  if (!items.length) return `<div class="card empty">暂无符合条件的求职动态。</div>`;
  const catMap = Object.fromEntries((state.meta.categories || []).map((c) => [c.key, c.label]));
  const days = groupByDay(items);

  return days.map(([day, rows]) => {
    const { label, weekday } = fmtDayHeading(day);
    return `
      <section class="day-group">
        <div class="daybar-glass">
          <span class="daybar-date">${esc(label)}</span>
          <span class="daybar-meta">${esc(weekday)} · ${rows.length} 条</span>
        </div>
        <div class="timeline-list">
          ${rows.map((it) => {
            const at = it.timelineAt || it.publishedAt;
            const starred = state.stars.has(it.id);
            const tags = (it.tags || []).slice(0, 3);
            const targetUrl = it.moduleMeta?.hiring?.applyUrl || it.links?.original || "";
            const isExt = /^https?:\/\//i.test(targetUrl);
            const titleLink = isExt
              ? `<a href="${esc(targetUrl)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a>`
              : `<a href="#/item/${encodeURIComponent(it.id)}">${esc(it.title)}</a>`;
            return `
              <div class="timeline-row">
                <div class="time-rail mono">${esc(fmtTime(at))}</div>
                <article class="card card-hover">
                  <header class="card-head">
                    <span>${esc(it.source?.name || "")}</span>
                    <div class="card-head-right">
                      ${it.score != null ? `<span class="score-label">AI 评分 <strong class="mono">${esc(it.score)}</strong></span>` : ""}
                      <button type="button" class="star-btn ${starred ? "starred" : ""}" data-star="${esc(it.id)}" aria-label="收藏">
                        ${starIcon(starred)}
                      </button>
                    </div>
                  </header>
                  <h3 class="card-title">${titleLink}</h3>
                  ${it.summary ? `<p class="card-summary">${esc(it.summary)}</p>` : ""}
                  ${renderHiringStrip(it.moduleMeta?.hiring)}
                  ${showTags && (it.category || tags.length) ? `
                    <div class="card-tags">
                      ${it.category ? `<button type="button" data-jump-cat="${esc(it.category)}">${esc(catMap[it.category] || it.category)}</button>` : ""}
                      ${tags.map((t) => `<button type="button" data-jump-q="${esc(t)}">#${esc(t)}</button>`).join("")}
                    </div>
                  ` : ""}
                  ${it.reason ? `<p class="card-reason">推荐理由：${esc(it.reason)}</p>` : ""}
                </article>
              </div>
            `;
          }).join("")}
        </div>
      </section>
    `;
  }).join("");
}

function bindCardActions(rerender) {
  for (const btn of appEl.querySelectorAll("[data-star]")) {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleStar(btn.dataset.star);
      rerender();
    });
  }
  for (const btn of appEl.querySelectorAll("[data-jump-cat]")) {
    btn.addEventListener("click", () => {
      state.allFilters.category = btn.dataset.jumpCat;
      location.hash = "#/all";
      renderAllPage();
    });
  }
  for (const btn of appEl.querySelectorAll("[data-jump-q]")) {
    btn.addEventListener("click", () => {
      state.allFilters.q = btn.dataset.jumpQ;
      location.hash = "#/all";
      renderAllPage();
    });
  }
}

async function renderAllPage() {
  setActiveNav("all");
  if (!state.all) state.all = await fetchJson("./data/all.json");
  const f = state.allFilters;
  const q = f.q.trim().toLowerCase();

  const filtered = (state.all.items || []).filter((it) => {
    if (f.category && it.category !== f.category) return false;
    if (q) {
      const hay = [it.title, it.summary, it.source?.name, ...(it.tags || [])].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const pills = [
    `<button type="button" class="pill-btn ${!f.category ? "active" : ""}" data-cat="">全部</button>`,
    ...(state.meta.categories || []).map((c) => `<button type="button" class="pill-btn ${f.category === c.key ? "active" : ""}" data-cat="${esc(c.key)}">${esc(c.label)}</button>`),
  ].join("");

  appEl.innerHTML = `
    <h1 class="page-title">全部求职动态</h1>
    <div class="toolbar-row">
      <div class="pill-track">${pills}</div>
      <form class="search-box" id="all-search-form">
        <input id="all-q" type="search" value="${esc(f.q)}" placeholder="搜索标题、摘要…" />
        <span class="kbd">/</span>
      </form>
    </div>
    ${renderFeedTimeline(filtered, { showTags: true })}
  `;

  document.getElementById("all-search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    state.allFilters.q = document.getElementById("all-q").value || "";
    renderAllPage();
  });
  for (const btn of appEl.querySelectorAll("[data-cat]")) {
    btn.addEventListener("click", () => {
      state.allFilters.category = btn.dataset.cat;
      renderAllPage();
    });
  }
  bindCardActions(renderAllPage);
}

async function renderFeaturedPage() {
  setActiveNav("featured");
  if (!state.featured) state.featured = await fetchJson("./data/featured.json");
  const items = state.featured.items || [];
  appEl.innerHTML = `
    <h1 class="page-title">精选</h1>
    ${items.length ? renderFeedTimeline(items, { showTags: false }) : `<div class="card empty">暂无精选条目，可先前往 <a class="apply-link" href="#/all">全部求职动态</a> 或 <a class="apply-link" href="#/hiring">校招开启</a> 浏览。</div>`}
  `;
  bindCardActions(renderFeaturedPage);
}

async function renderStarredPage() {
  setActiveNav("starred");
  if (!state.all) state.all = await fetchJson("./data/all.json");
  const items = (state.all.items || []).filter((it) => state.stars.has(it.id));
  appEl.innerHTML = `
    <h1 class="page-title">收藏</h1>
    ${items.length ? renderFeedTimeline(items, { showTags: true }) : `<div class="card empty">还没有收藏任何条目，点击卡片右上角书签即可保存在本机浏览器。</div>`}
  `;
  bindCardActions(renderStarredPage);
}

function renderFilterRow(label, key, options, active) {
  const chips = [
    `<button type="button" class="chip ${!active ? "active" : ""}" data-fkey="${esc(key)}" data-fval="">全部</button>`,
    ...options.map((opt) => `<button type="button" class="chip ${active === opt ? "active" : ""}" data-fkey="${esc(key)}" data-fval="${esc(opt)}">${esc(opt)}</button>`),
  ].join("");
  return `<div class="filter-row"><span class="filter-label">${esc(label)}</span>${chips}</div>`;
}

async function renderHiringPage() {
  setActiveNav("hiring");
  if (!state.hiring) state.hiring = await fetchJson("./data/hiring.json");
  const f = state.hiringFilters;
  const q = f.q.trim().toLowerCase();

  const filtered = (state.hiring.items || []).filter((row) => {
    if (f.batch && row.batch !== f.batch) return false;
    if (f.roleTrack && !(row.roleTracks || []).includes(f.roleTrack)) return false;
    if (f.industry && row.industry !== f.industry) return false;
    if (f.companyType && row.companyType !== f.companyType) return false;
    if (q) {
      const hay = [row.employer, row.title, row.summary, ...(row.locations || []), ...(row.roleTracks || [])].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const opts = state.meta.hiringOptions;
  const hasFilters = Boolean(f.batch || f.roleTrack || f.industry || f.companyType || f.q);

  appEl.innerHTML = `
    <div class="toolbar-row" style="margin-bottom: 12px;">
      <h1 class="page-title" style="margin: 0;">校招开启</h1>
      <span class="daybar-meta">共 ${filtered.length} / ${state.hiring.items.length} 条 · 统一展示 7+2 核心字段</span>
    </div>

    <section class="card filter-panel">
      <form class="toolbar-row" id="hiring-search-form" style="margin-bottom: 4px;">
        <div class="search-box" style="flex: 1;">
          <input id="hiring-q" type="search" value="${esc(f.q)}" placeholder="搜索雇主名、城市或岗位关键词（如：字节、上海、管培生）" />
        </div>
        <div style="display:flex; gap:8px;">
          <button type="submit" class="btn-primary">筛选</button>
          ${hasFilters ? `<button type="button" class="chip" id="hiring-clear">清空</button>` : ""}
        </div>
      </form>
      ${renderFilterRow("批次", "batch", opts.batches, f.batch)}
      ${renderFilterRow("岗位", "roleTrack", opts.roleTracks, f.roleTrack)}
      ${renderFilterRow("行业", "industry", opts.industries, f.industry)}
      ${renderFilterRow("性质", "companyType", opts.companyTypes, f.companyType)}
    </section>

    ${filtered.length === 0 ? `<div class="card empty">暂无匹配的校招开启信息。</div>` : `
      <div class="timeline-list">
        ${filtered.map((row) => `
          <article class="card card-hover">
            <header class="card-head">
              <strong style="font-size: 15.5px; color: var(--ink);">${esc(row.employer)}</strong>
              <span class="badge badge-accent">${esc(row.batch)}</span>
              <span class="badge">${esc(row.graduationYear)}</span>
              ${row.industry ? `<span class="badge">${esc(row.industry)}</span>` : ""}
              ${row.companyType ? `<span class="badge">${esc(row.companyType)}</span>` : ""}
              <time class="mono" style="margin-left:auto;">${esc(fmtDate(row.openedAt))}</time>
            </header>
            <h3 class="card-title"><a href="${esc(row.applyUrl || row.originalUrl)}" target="_blank" rel="noopener noreferrer">${esc(row.title)}</a></h3>
            ${row.summary ? `<p class="card-summary">${esc(row.summary)}</p>` : ""}
            <div class="hiring-meta-foot">
              <span><strong>岗位：</strong>${esc((row.roleTracks || []).join(" / "))}</span>
              <span><strong>地点：</strong>${esc((row.locations || []).join(" · "))}</span>
              <span><strong>来源：</strong>${esc(row.sourceName)}</span>
              <a class="apply-link" href="${esc(row.applyUrl || row.originalUrl)}" target="_blank" rel="noopener noreferrer">
                ${row.applyUrlIsOfficial ? "直达官方网申 ↗" : "查看原公告 ↗"}
              </a>
            </div>
          </article>
        `).join("")}
      </div>
    `}
  `;

  document.getElementById("hiring-search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    state.hiringFilters.q = document.getElementById("hiring-q").value || "";
    renderHiringPage();
  });
  document.getElementById("hiring-clear")?.addEventListener("click", () => {
    state.hiringFilters = { batch: "", roleTrack: "", industry: "", companyType: "", q: "" };
    renderHiringPage();
  });
  for (const btn of appEl.querySelectorAll("[data-fkey]")) {
    btn.addEventListener("click", () => {
      const k = btn.dataset.fkey;
      const v = btn.dataset.fval;
      state.hiringFilters[k] = state.hiringFilters[k] === v ? "" : v;
      renderHiringPage();
    });
  }
}

async function renderReportsPage() {
  setActiveNav("reports");
  if (!state.reports) state.reports = await fetchJson("./data/reports.json");
  const list = state.reports.reports || [];
  const kindLabel = { daily: "求职日报", weekly: "求职周报", monthly: "求职月报" };

  appEl.innerHTML = `
    <h1 class="page-title">求职日报</h1>
    ${list.length === 0 ? `<div class="card empty">暂无已出刊的日报或周报。</div>` : `
      <div class="timeline-list">
        ${list.map((r) => `
          <article class="card">
            <header class="card-head">
              <span class="badge badge-accent">${esc(kindLabel[r.kind] || r.kind)}</span>
              <time class="mono" style="margin-left:auto;">${esc(r.key)}</time>
            </header>
            <h2 class="card-title">${esc(r.title)}</h2>
            ${r.summary ? `<p class="card-summary">${esc(r.summary)}</p>` : ""}
          </article>
        `).join("")}
      </div>
    `}
  `;
}

async function renderItemDetail(id) {
  setActiveNav("");
  let item;
  try {
    item = await fetchJson(`./data/items/${encodeURIComponent(id)}.json`);
  } catch {
    appEl.innerHTML = `<div class="card empty">未找到该条目。<p><a class="apply-link" href="#/all">返回全部求职动态</a></p></div>`;
    return;
  }

  const h = item.moduleMeta?.hiring;
  const actionUrl = h?.applyUrl || item.links?.original || "#";

  appEl.innerHTML = `
    <a class="back-link" href="javascript:history.back()">← 返回列表</a>
    <article class="card" style="padding: 24px 28px;">
      <header class="card-head">
        <strong style="color: var(--ink-2);">${esc(item.source?.name || "")}</strong>
        <span>·</span>
        <time class="mono">${esc(fmtDate(item.publishedAt || item.timelineAt))} ${esc(fmtTime(item.publishedAt || item.timelineAt))}</time>
        ${item.score != null ? `<span class="score-label" style="margin-left:auto;">AI 评分 <strong class="mono">${esc(item.score)}</strong></span>` : ""}
      </header>

      <h1 style="margin: 12px 0 14px; font-size: 24px; line-height: 1.4;">${esc(item.title)}</h1>

      ${h ? `
        <section class="hiring-strip" style="display:block; padding: 14px 16px; margin: 16px 0;">
          <div class="card-head">
            <strong style="font-size: 16px; color: var(--ink);">${esc(h.employer)}</strong>
            <span class="badge badge-accent">${esc(h.batch)}</span>
            ${h.industry ? `<span class="badge">${esc(h.industry)}</span>` : ""}
            ${h.companyType ? `<span class="badge">${esc(h.companyType)}</span>` : ""}
            <a class="btn-primary" style="margin-left:auto;" href="${esc(actionUrl)}" target="_blank" rel="noopener noreferrer">
              ${h.applyUrlIsOfficial ? "直达官方网申 ↗" : "查看原招聘公告 ↗"}
            </a>
          </div>
          <dl class="detail-grid">
            <div><dt>面向届别</dt><dd>${esc(h.graduationYear)}</dd></div>
            <div><dt>岗位方向</dt><dd>${esc((h.roleTracks || []).join(" / "))}</dd></div>
            <div><dt>工作地点</dt><dd>${esc((h.locations || []).join(" · "))}</dd></div>
            <div><dt>发布/开启日期</dt><dd class="mono">${esc(fmtDate(h.openedAt))}</dd></div>
          </dl>
        </section>
      ` : ""}

      ${item.summary ? `<section style="margin-top: 18px;"><div class="filter-label" style="margin-bottom: 6px; font-weight: 600;">AI 导读</div><p class="card-summary" style="font-size: 15.5px; color: var(--ink);">${esc(item.summary)}</p></section>` : ""}
      ${item.reason ? `<p class="card-reason">推荐理由：${esc(item.reason)}</p>` : ""}

      <div class="hiring-meta-foot">
        <span>原文版权归来源方 <strong>${esc(item.source?.name || "")}</strong> 所有</span>
        ${item.links?.original ? `<a class="apply-link" href="${esc(item.links.original)}" target="_blank" rel="noopener noreferrer">访问原文链接 ↗</a>` : ""}
      </div>
    </article>
  `;
}

async function router() {
  try {
    await ensureBaseData();
    const hash = location.hash || "#/all";
    if (hash.startsWith("#/item/")) {
      await renderItemDetail(decodeURIComponent(hash.slice("#/item/".length)));
    } else if (hash.startsWith("#/hiring")) {
      await renderHiringPage();
    } else if (hash.startsWith("#/featured")) {
      await renderFeaturedPage();
    } else if (hash.startsWith("#/reports")) {
      await renderReportsPage();
    } else if (hash.startsWith("#/starred")) {
      await renderStarredPage();
    } else {
      await renderAllPage();
    }
  } catch (err) {
    appEl.innerHTML = `<div class="card empty">加载静态快照失败：${esc(err?.message || err)}</div>`;
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) {
    const input = document.getElementById("all-q") || document.getElementById("hiring-q");
    if (input) {
      e.preventDefault();
      input.focus();
    }
  }
});

initTheme();
window.addEventListener("hashchange", router);
router();
