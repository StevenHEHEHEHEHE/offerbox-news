// Zero-dependency static frontend for OfferBox static snapshots (GitHub Pages / Cloudflare Pages).
const state = {
  meta: null,
  hiring: null,
  featured: null,
  all: null,
  reports: null,
  hiringFilters: { batch: "", roleTrack: "", industry: "", companyType: "", q: "" },
  allFilters: { category: "", q: "" },
};

const appEl = document.getElementById("app");

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  const bj = new Date(d.getTime() + 8 * 3600_000);
  return bj.toISOString().slice(0, 10);
}

function fmtDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const bj = new Date(d.getTime() + 8 * 3600_000);
  return `${bj.toISOString().slice(0, 10)} ${bj.toISOString().slice(11, 16)} 北京时间`;
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function ensureBaseData() {
  if (!state.meta) {
    state.meta = await fetchJson("./data/meta.json");
    document.title = `${state.meta.siteName} — 校招开启与求职动态`;
    document.getElementById("site-name").textContent = state.meta.siteName;
    document.getElementById("site-tagline").textContent = state.meta.tagline || "";
    document.getElementById("footer-note").textContent = `${state.meta.siteName} · ${state.meta.footerNote || ""}`;
    document.getElementById("updated-at").textContent = `快照更新：${fmtDateTime(state.meta.generatedAt)}`;
  }
}

function setActiveNav(tab) {
  for (const a of document.querySelectorAll(".nav a")) {
    a.classList.toggle("active", a.dataset.tab === tab);
  }
}

function demoBannerHtml() {
  if (!state.meta?.demo) return "";
  return `<div class="demo-banner">当前展示的是示例快照（<code>--demo</code> 模式）。本地跑完采集后执行 <code>npm run export:static</code> 并推送 GitHub 即可替换为真实实时数据。</div>`;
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

function renderFilterRow(label, key, options, active) {
  const chips = [
    `<button type="button" class="chip ${!active ? "active" : ""}" data-filter-key="${esc(key)}" data-filter-val="">全部</button>`,
    ...options.map((opt) => `<button type="button" class="chip ${active === opt ? "active" : ""}" data-filter-key="${esc(key)}" data-filter-val="${esc(opt)}">${esc(opt)}</button>`),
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

  const cardsHtml = filtered.length === 0
    ? `<div class="card empty">暂无匹配的校招开启信息${hasFilters ? "，请尝试清空或放宽筛选条件。" : "。"}</div>`
    : `<div class="list">${filtered.map((row) => `
        <article class="card item-card">
          <div class="meta-top">
            <span class="employer">${esc(row.employer)}</span>
            <span class="badge badge-accent">${esc(row.batch)}</span>
            <span class="badge">${esc(row.graduationYear)}</span>
            ${row.industry ? `<span class="badge">${esc(row.industry)}</span>` : ""}
            ${row.companyType ? `<span class="badge">${esc(row.companyType)}</span>` : ""}
            <time class="mono spacer">${esc(fmtDate(row.openedAt))}</time>
          </div>
          <h2 class="item-title"><a href="#/item/${encodeURIComponent(row.articleId)}">${esc(row.title)}</a></h2>
          ${row.summary ? `<p class="item-summary">${esc(row.summary)}</p>` : ""}
          <div class="meta-bottom">
            <span><strong>岗位：</strong>${esc((row.roleTracks || []).join(" / "))}</span>
            <span><strong>地点：</strong>${esc((row.locations || []).join(" · "))}</span>
            <span><strong>来源：</strong>${esc(row.sourceName)}</span>
            <a class="apply-link" href="${esc(row.applyUrl || row.originalUrl)}" target="_blank" rel="noopener noreferrer">
              ${row.applyUrlIsOfficial ? "直达官方网申 ↗" : "查看原公告 ↗"}
            </a>
          </div>
        </article>
      `).join("")}</div>`;

  appEl.innerHTML = `
    ${demoBannerHtml()}
    <section class="page-head">
      <div class="page-head-row">
        <h1>校招开启</h1>
        <span class="count-note">共 ${filtered.length} / ${state.hiring.items.length} 条 · 7+2 核心字段统一展示</span>
      </div>
      <p>聚合高校就业网、国家大学生就业服务平台、牛客校招日程与开源校招表的最新开启公告。</p>
    </section>

    <section class="card filter-panel">
      <form class="search-row" id="hiring-search-form">
        <input class="search-input" id="hiring-q" type="search" value="${esc(f.q)}" placeholder="搜索雇主名、城市或岗位关键词（如：字节、上海、管培生）" />
        <button class="btn btn-primary" type="submit">搜索</button>
        ${hasFilters ? `<button class="btn" type="button" id="hiring-clear">清空</button>` : ""}
      </form>
      ${renderFilterRow("批次", "batch", opts.batches, f.batch)}
      ${renderFilterRow("岗位", "roleTrack", opts.roleTracks, f.roleTrack)}
      ${renderFilterRow("行业", "industry", opts.industries, f.industry)}
      ${renderFilterRow("性质", "companyType", opts.companyTypes, f.companyType)}
    </section>

    ${cardsHtml}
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
  for (const btn of appEl.querySelectorAll("[data-filter-key]")) {
    btn.addEventListener("click", () => {
      const k = btn.dataset.filterKey;
      const v = btn.dataset.filterVal;
      state.hiringFilters[k] = state.hiringFilters[k] === v ? "" : v;
      renderHiringPage();
    });
  }
}

function renderFeedList(items) {
  if (!items.length) return `<div class="card empty">暂无动态数据。</div>`;
  const catMap = Object.fromEntries((state.meta.categories || []).map((c) => [c.key, c.label]));
  return `<div class="list">${items.map((it) => `
    <article class="card item-card">
      <div class="meta-top">
        <span>${esc(it.source?.name || "")}</span>
        ${it.category ? `<span class="badge">${esc(catMap[it.category] || it.category)}</span>` : ""}
        ${it.score != null ? `<span class="badge badge-accent mono">${esc(it.score)} 分</span>` : ""}
        <time class="mono spacer">${esc(fmtDate(it.publishedAt || it.timelineAt))}</time>
      </div>
      <h2 class="item-title"><a href="#/item/${encodeURIComponent(it.id)}">${esc(it.title)}</a></h2>
      ${it.summary ? `<p class="item-summary">${esc(it.summary)}</p>` : ""}
      ${renderHiringStrip(it.moduleMeta?.hiring)}
      ${it.reason ? `<p class="item-reason"><strong>推荐理由：</strong>${esc(it.reason)}</p>` : ""}
    </article>
  `).join("")}</div>`;
}

async function renderFeaturedPage() {
  setActiveNav("featured");
  if (!state.featured) state.featured = await fetchJson("./data/featured.json");
  appEl.innerHTML = `
    ${demoBannerHtml()}
    <section class="page-head">
      <div class="page-head-row">
        <h1>精选动态</h1>
        <span class="count-note">共 ${state.featured.items.length} 条精选</span>
      </div>
      <p>经模型去噪、评分与归并后的高价值校招开启与雇主动态。</p>
    </section>
    ${renderFeedList(state.featured.items)}
  `;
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

  const catChips = [
    `<button type="button" class="chip ${!f.category ? "active" : ""}" data-cat="">全部</button>`,
    ...(state.meta.categories || []).map((c) => `<button type="button" class="chip ${f.category === c.key ? "active" : ""}" data-cat="${esc(c.key)}">${esc(c.label)}</button>`),
  ].join("");

  appEl.innerHTML = `
    ${demoBannerHtml()}
    <section class="page-head">
      <div class="page-head-row">
        <h1>全部动态</h1>
        <span class="count-note">共 ${filtered.length} / ${state.all.items.length} 条</span>
      </div>
    </section>
    <section class="card filter-panel">
      <form class="search-row" id="all-search-form">
        <input class="search-input" id="all-q" type="search" value="${esc(f.q)}" placeholder="站内搜索标题、摘要或来源…" />
        <button class="btn btn-primary" type="submit">搜索</button>
      </form>
      <div class="filter-row"><span class="filter-label">分类</span>${catChips}</div>
    </section>
    ${renderFeedList(filtered)}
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
}

async function renderReportsPage() {
  setActiveNav("reports");
  if (!state.reports) state.reports = await fetchJson("./data/reports.json");
  const list = state.reports.reports || [];
  const kindLabel = { daily: "求职日报", weekly: "求职周报", monthly: "求职月报" };

  appEl.innerHTML = `
    ${demoBannerHtml()}
    <section class="page-head">
      <div class="page-head-row">
        <h1>求职日报与周报</h1>
        <span class="count-note">共 ${list.length} 期</span>
      </div>
    </section>
    ${list.length === 0 ? `<div class="card empty">暂无已出刊的日报或周报。</div>` : `
      <div class="list">${list.map((r) => `
        <article class="card">
          <div class="meta-top">
            <span class="badge badge-accent">${esc(kindLabel[r.kind] || r.kind)}</span>
            <time class="mono spacer">${esc(r.key)}</time>
          </div>
          <h2 class="item-title">${esc(r.title)}</h2>
          ${r.summary ? `<p class="item-summary">${esc(r.summary)}</p>` : ""}
        </article>
      `).join("")}</div>
    `}
  `;
}

async function renderItemDetail(id) {
  setActiveNav("");
  let item;
  try {
    item = await fetchJson(`./data/items/${encodeURIComponent(id)}.json`);
  } catch {
    appEl.innerHTML = `<div class="card empty">未找到该条目（可能已被撤回或超出本次快照范围）。<p><a class="apply-link" href="#/hiring">返回校招开启</a></p></div>`;
    return;
  }

  const h = item.moduleMeta?.hiring;
  const actionUrl = h?.applyUrl || item.links?.original || "#";

  appEl.innerHTML = `
    <a class="back-link" href="#/hiring">← 返回校招开启</a>
    <article class="card">
      <div class="meta-top">
        <span>${esc(item.source?.name || "")}</span>
        ${item.score != null ? `<span class="badge badge-accent mono">${esc(item.score)} 分</span>` : ""}
        <time class="mono spacer">${esc(fmtDate(item.publishedAt || item.timelineAt))}</time>
      </div>
      <h1 style="margin: 10px 0 12px; font-size: 22px; line-height: 1.4;">${esc(item.title)}</h1>

      ${h ? `
        <section style="background: var(--surface-sunk); border-radius: var(--radius-control); padding: 14px; margin: 14px 0;">
          <div class="meta-top">
            <span class="employer">${esc(h.employer)}</span>
            <span class="badge badge-accent">${esc(h.batch)}</span>
            ${h.industry ? `<span class="badge">${esc(h.industry)}</span>` : ""}
            ${h.companyType ? `<span class="badge">${esc(h.companyType)}</span>` : ""}
            <a class="btn btn-primary spacer" href="${esc(actionUrl)}" target="_blank" rel="noopener noreferrer">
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

      ${item.summary ? `<section style="margin-top: 16px;"><div class="filter-label" style="margin-bottom: 6px;">AI 导读</div><p class="item-summary" style="font-size: 15px; color: var(--ink);">${esc(item.summary)}</p></section>` : ""}
      ${item.reason ? `<p class="item-reason"><strong>推荐理由：</strong>${esc(item.reason)}</p>` : ""}

      <div class="meta-bottom">
        <span>原文版权归来源方 <strong>${esc(item.source?.name || "")}</strong> 所有</span>
        ${item.links?.original ? `<a class="apply-link" href="${esc(item.links.original)}" target="_blank" rel="noopener noreferrer">访问原文链接 ↗</a>` : ""}
      </div>
    </article>
  `;
}

async function router() {
  try {
    await ensureBaseData();
    const hash = location.hash || "#/hiring";
    if (hash.startsWith("#/item/")) {
      const id = decodeURIComponent(hash.slice("#/item/".length));
      await renderItemDetail(id);
    } else if (hash.startsWith("#/featured")) {
      await renderFeaturedPage();
    } else if (hash.startsWith("#/all")) {
      await renderAllPage();
    } else if (hash.startsWith("#/reports")) {
      await renderReportsPage();
    } else {
      await renderHiringPage();
    }
  } catch (err) {
    appEl.innerHTML = `<div class="card empty">加载静态快照失败：${esc(err?.message || err)}</div>`;
  }
}

window.addEventListener("hashchange", router);
router();
