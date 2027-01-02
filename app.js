// 站点外壳：路由、收藏与“我的方向”、抽屉。日报在 issue.js，情报列表在 feed.js。
import { mountIssue, reducedMotion, dayLabel, weekday, esc, glyph } from "./issue.js?v=1798866005751";
import { mountFeed, rowsHtml, readerHtml } from "./feed.js?v=1798866005751";

const STAR_KEY = "offerbox_static_stars_v1";
const THEME_KEY = "offerbox_static_theme_v1";
const DIRECTION_KEY = "offerbox_static_direction_v1";
const SEEN_KEY = "offerbox_static_seen_v1";

const app = document.getElementById("app");
const drawer = document.getElementById("drawer");

/* ---------- 本机存储：隐私模式下可能读写失败，失败就当没存过 ---------- */
const read = (key, store = localStorage) => { try { return store.getItem(key); } catch { return null; } };
const write = (key, value, store = localStorage) => { try { value === null ? store.removeItem(key) : store.setItem(key, value); } catch {} };

/* ---------- 数据 ---------- */
const cache = new Map();
/** 取一个数据文件；同一文件只取一次，失败的不留着，下次再试。 */
function load(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(`./data/${name}.json`).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }).catch((error) => { cache.delete(name); throw error; }));
  }
  return cache.get(name);
}

/** 全部条目：精选可能比“全部”里最早的一条还早，合在一起按时间倒排。 */
let itemsPromise;
function loadItems() {
  itemsPromise ??= Promise.all([load("all"), load("featured")]).then(([all, featured]) => {
    const byId = new Map(all.items.map((it) => [it.id, it]));
    for (const it of featured.items) byId.set(it.id, { ...it, selected: true });
    return [...byId.values()].sort((a, b) => Date.parse(b.timelineAt) - Date.parse(a.timelineAt));
  }).catch((error) => { itemsPromise = undefined; throw error; });
  return itemsPromise;
}

/* ---------- 读者状态 ---------- */
const starred = new Set((() => { try { return JSON.parse(read(STAR_KEY) || "[]"); } catch { return []; } })());
const direction = {
  get: () => read(DIRECTION_KEY),
  set: (key) => { write(DIRECTION_KEY, key); toast(key ? "记住了，下次先看这个方向" : "已取消"); },
};
/** 上次来时最新一条的时间；同一次访问里保持不变，刷新也不丢分隔线。 */
function lastSeen(newest) {
  const session = read(SEEN_KEY, sessionStorage);
  if (session !== null) return Number(session);
  const seen = Number(read(SEEN_KEY) || 0);
  write(SEEN_KEY, String(seen), sessionStorage);
  write(SEEN_KEY, String(newest));
  return seen;
}

let toastTimer;
function toast(text) {
  const el = document.getElementById("toast");
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), 1800);
}

/* 收藏、复制链接在列表、阅读面板和抽屉里都有，统一在这里处理。 */
document.addEventListener("click", async (e) => {
  const star = e.target.closest("[data-star]");
  if (star) {
    const id = star.dataset.star, on = !starred.has(id);
    on ? starred.add(id) : starred.delete(id);
    write(STAR_KEY, JSON.stringify([...starred]));
    for (const button of document.querySelectorAll(`[data-star="${CSS.escape(id)}"]`)) {
      button.setAttribute("aria-pressed", String(on));
      if (button.dataset.text) button.textContent = on ? "已收藏" : "收藏";
    }
    toast(on ? "已收藏，存在这台设备上" : "已取消收藏");
    return;
  }
  const copy = e.target.closest("[data-copy]");
  if (copy) {
    try {
      await navigator.clipboard.writeText(new URL(`#/item/${encodeURIComponent(copy.dataset.copy)}`, location.href).href);
      toast("链接已复制");
    } catch { toast("浏览器不允许复制，请从地址栏复制"); }
  }
});

/* ---------- 页面 ---------- */
// 收藏、原始详情和已发日报仍可访问，折叠的报道也能通过搜索找到。
const active = (it) => it.expiresAt == null || it.expiresAt > Date.now();
async function homePage(date) {
  const [meta, index, all] = await Promise.all([load("meta"), load("issues"), loadItems()]);
  const items = all.filter((it) => active(it) && !meta.folded?.[it.id]);
  const entry = date ? index.issues.find((i) => i.date === date) : index.issues[0];
  if (!entry) {
    if (date) return messagePage("没有这一期", "这一天没有出刊，或者链接写错了。", "#/issues", "看往期");
    return feedPage(new URLSearchParams()); // 还没有日报时，首页就是情报
  }
  const issue = await load(`issues/${entry.date}`);
  const mine = direction.get();
  const label = meta.sections.find((s) => s.key === mine)?.label;
  const own = label ? items.filter((it) => it.directions.includes(mine)) : [];
  const stories = new Set(); // 同一件事的多篇报道只放最新一篇
  const fresh = (own.length ? own : items.filter((it) => it.selected))
    .filter((it) => !it.storyId || (!stories.has(it.storyId) && stories.add(it.storyId))).slice(0, 6);
  return {
    title: `${dayLabel(entry.date)}日报`, nav: date && entry !== index.issues[0] ? "issues" : "home", items: fresh,
    mount() {
      app.innerHTML = `<div id="issue"></div>
        ${fresh.length ? `<section class="wrap fresh"><div class="sectionhead"><h2>${own.length ? `${esc(label)}的最新情报` : "最新精选情报"}</h2>
          <a href="#/feed${own.length ? `?d=${mine}` : ""}">看全部情报</a></div>
          <ol class="rows">${rowsHtml(fresh, { meta, starred })}</ol></section>` : ""}`;
      return mountIssue(document.getElementById("issue"), issue, { direction });
    },
  };
}

async function feedPage(params, onlyStarred = false) {
  const [meta, index, all] = await Promise.all([load("meta"), load("issues"), loadItems()]);
  const items = onlyStarred ? all.filter((it) => starred.has(it.id)) : all.filter(active);
  const seen = onlyStarred ? 0 : lastSeen(Date.parse(all[0]?.timelineAt) || 0);
  const interview = params.get("t") === "interview";
  return {
    title: onlyStarred ? "收藏" : interview ? "面经" : "情报",
    nav: onlyStarred ? "starred" : interview ? "interview" : "feed", items: all,
    mount: () => mountFeed(app, {
      meta, items, starred, seen, onlyStarred, params,
      issue: index.issues[0], mine: direction.get(), onRoute: (nav) => { current.route = location.hash; markNav(nav); },
    }),
  };
}

async function issuesPage() {
  const [meta, index, { reports }, items] = await Promise.all([load("meta"), load("issues"), load("reports"), loadItems()]);
  const known = new Set(items.map((it) => it.id));
  const kinds = { daily: "日报", weekly: "周报", monthly: "月报" };
  const written = reports.filter((r) => r.sections?.some((s) => s.items?.length));
  const rows = index.issues.map((issue) => `<tr>
    <td class="date"><a href="#/issue/${issue.date}"><b>${issue.date.slice(5).replace("-", ".")}</b><span>${esc(issue.headline)}<small>${issue.date.slice(0, 4)} ${weekday(issue.date)}</small></span></a></td>
    ${meta.sections.map((s) => {
      const signal = issue.table.find((r) => r.section === s.label)?.signal;
      return `<td data-key="${s.key}" data-label="${esc(s.label)}"${signal ? `>${glyph(signal)}${esc(signal)}` : ' class="none">本期没写'}</td>`;
    }).join("")}</tr>`).join("");
  return {
    title: "往期", nav: "issues",
    mount() {
      app.innerHTML = `<header class="band archive"><div class="wrap">
          <h1>往期</h1><p class="sub">每期对各方向的判断放在一起，看信号怎么变。</p>
          ${rows ? `<table class="matrix"><thead><tr><th scope="col">日期</th>${meta.sections.map((s) => `<th scope="col">${esc(s.label)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`
            : `<p class="sub">第一期还没出刊。先去<a href="#/feed">情报</a>看看。</p>`}
        </div></header>
        ${written.length ? `<section class="wrap"><div class="sectionhead"><h2>自动汇总</h2><p>系统按时间窗整理的要闻，没有导师判断。</p></div>
          <ul class="reports">${written.map((r) => `<li><details><summary>${esc(kinds[r.kind] || "")} ${esc(r.key)}<small>${r.sections.reduce((n, s) => n + (s.items?.length || 0), 0)} 条</small></summary>
            <div>${r.summary ? `<p>${esc(r.summary)}</p>` : ""}${r.sections.map((s) => `<h3>${esc(s.label)}</h3><ul>${(s.items || []).map((it) => `<li>${known.has(it.itemId) ? `<a href="#/item/${encodeURIComponent(it.itemId)}">${esc(it.title)}</a>`
              : /^https?:/.test(it.sourceUrl) ? `<a href="${esc(it.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a>` : esc(it.title)}</li>`).join("")}</ul>`).join("")}</div></details></li>`).join("")}</ul></section>` : ""}`;
    },
  };
}

function messagePage(title, text, href, action) {
  return { title, nav: "", mount() { app.innerHTML = `<div class="wrap empty"><h2>${esc(title)}</h2><p>${esc(text)}</p><a class="go" href="${href}">${esc(action)}</a></div>`; } };
}

const findItem = async (id) => (await loadItems()).find((it) => it.id === id) ?? load(`items/${encodeURIComponent(id)}`);

/** 直接打开条目链接（RSS、别人分享的）时的整页。 */
async function itemPage(id) {
  const [meta, items] = await Promise.all([load("meta"), loadItems()]);
  let item;
  try { item = await findItem(id); } catch { return messagePage("这条已经不在库里了", "快照只保留最近的情报。", "#/feed", "看最新情报"); }
  return { title: item.title, nav: "feed", mount() { app.innerHTML = `<div class="wrap single"><a class="back" href="#/feed">回到全部情报</a>${readerHtml(item, { meta, items, starred })}</div>`; } };
}

/* ---------- 路由 ---------- */
/** 改版前的地址，RSS 和收藏夹里可能还有。 */
const OLD = { "#/all": "#/feed", "#/featured": "#/feed?t=featured", "#/reports": "#/issues", "#/focus/interview": "#/feed?t=interview", "#/focus/company": "#/feed?t=employer" };

let current = { route: null, destroy: null };
let clicked = true; // 点链接进来的从头看，浏览器前进后退回到原来的位置
const scrolls = new Map();
let navigation = 0;

function pageFor(hash) {
  const [path, query] = hash.split("?");
  const params = new URLSearchParams(query);
  if (path.startsWith("#/feed")) return feedPage(params);
  if (path === "#/starred") return feedPage(params, true);
  if (path === "#/issues") return issuesPage();
  if (path.startsWith("#/issue/")) return homePage(path.slice("#/issue/".length));
  if (path.startsWith("#/item/")) return itemPage(decodeURIComponent(path.slice("#/item/".length)));
  return homePage();
}

function markNav(nav) {
  for (const a of document.querySelectorAll("[data-nav]")) {
    a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  }
}

async function openDrawer(id) {
  const [meta, items] = await Promise.all([load("meta"), loadItems()]);
  const item = await findItem(id);
  drawer.innerHTML = readerHtml(item, { meta, items, starred, drawer: true });
  if (!drawer.open) drawer.showModal();
  drawer.querySelector(".body").scrollTop = 0;
}

async function route() {
  const hash = OLD[location.hash] || (location.hash.startsWith("#/") ? location.hash : "#/");
  if (hash !== location.hash) history.replaceState(null, "", hash);
  const turn = ++navigation, fromClick = clicked;
  clicked = false;
  if (current.route && hash.startsWith("#/item/")) {
    try { await openDrawer(decodeURIComponent(hash.slice("#/item/".length))); return; } catch { /* 库里没有这条，走整页提示 */ }
  }
  if (drawer.open) drawer.close();
  if (hash === current.route) return;
  if (current.route) scrolls.set(current.route, scrollY);

  let page;
  try { page = await pageFor(hash); } catch (error) {
    page = messagePage("没加载出来", `网络可能断了一下（${error?.message || error}）。`, "javascript:location.reload()", "再试一次");
  }
  if (turn !== navigation) return; // 加载期间读者又去了别的页面
  const show = () => {
    current.destroy?.();
    document.title = `${page.title} · Offer盒子情报站`;
    markNav(page.nav);
    current = { route: hash, destroy: page.mount() };
    scrollTo(0, fromClick ? 0 : scrolls.get(hash) ?? 0);
  };
  if (current.route && document.startViewTransition && !reducedMotion.matches && !document.hidden) {
    const transition = document.startViewTransition(show);
    for (const step of [transition.ready, transition.finished]) step.catch(() => {}); // 过渡被浏览器取消时页面照样换好，不算错误
  } else show();
}

document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  clicked = true;
  // 抽屉里换一条：替换地址，这样“返回”总是回到列表。
  if (drawer.contains(a) && a.hash.startsWith("#/item/")) { e.preventDefault(); location.replace(a.hash); }
  else if (a.hash === location.hash) scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
});
drawer.addEventListener("click", (e) => { if (e.target === drawer || e.target.closest(".close")) history.back(); });
drawer.addEventListener("cancel", (e) => { e.preventDefault(); history.back(); });

/* ---------- 顶栏 ---------- */
document.getElementById("skip").addEventListener("click", (e) => { e.preventDefault(); app.focus(); });
document.getElementById("theme-toggle").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  write(THEME_KEY, next);
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!read(THEME_KEY)) document.documentElement.dataset.theme = e.matches ? "dark" : "light";
});

async function openSearch() {
  const ready = () => current.route?.startsWith("#/feed") && document.getElementById("q");
  if (!ready()) { // 收藏页也有搜索框，但只搜收藏；全站搜索去情报页
    clicked = true;
    location.hash = "#/feed";
    for (let i = 0; i < 40 && !ready(); i++) await new Promise((done) => setTimeout(done, 50));
  }
  const input = document.getElementById("q");
  input?.focus();
  input?.select();
}
document.getElementById("search-open").addEventListener("click", openSearch);
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || drawer.open || e.target.closest?.("input, textarea")) return;
  e.preventDefault();
  openSearch();
});

history.scrollRestoration = "manual";
addEventListener("hashchange", route);
route();
load("meta").then((meta) => {
  document.getElementById("site-name").textContent = meta.siteName;
  document.getElementById("footnote").textContent = meta.footerNote;
  const at = new Date(Date.parse(meta.generatedAt) + 8 * 3_600_000).toISOString();
  document.getElementById("updated-at").textContent = `更新于 ${dayLabel(at)} ${at.slice(11, 16)}`;
}).catch(() => {});
