// 一期导师日报：总解读、分栏轮播、面试谈资。线上首页、往期页和出稿脚本的草稿页共用这一份。
// 数据形状见 scripts/lib/issue.ts 的 pageData；文字字段支持行内 Markdown：**加粗**、[文字](链接)。

/* ---------- 渲染 ---------- */
const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const link = (label, url) => /^https?:\/\//.test(url) ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
const md = (s) => esc(s)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => link(label, url))
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
export const weekday = (date) => "周" + "日一二三四五六"[new Date(date + "T00:00:00Z").getUTCDay()];
export const dayLabel = (date) => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;
export const parts = (title) => title.split("·").map((p) => `<span>${esc(p)}</span>`).join("");

/* 盒子图形：信号不同，动法不同（偏紧挤压、在扩开盖、整合合拢、调整错位）。 */
function prism(cx, ty, w, h, faces = "tlr") {
  const m = ty + w / 2, b = ty + w;
  return (faces.includes("t") ? `<path class="t" d="M${cx} ${ty}l${w} ${w / 2}L${cx} ${b}L${cx - w} ${m}z"/>` : "")
    + (faces.includes("l") ? `<path class="l" d="M${cx - w} ${m}L${cx} ${b}v${h}L${cx - w} ${m + h}z"/>` : "")
    + (faces.includes("r") ? `<path class="r" d="M${cx} ${b}L${cx + w} ${m}v${h}L${cx} ${b + h}z"/>` : "");
}
export function glyph(signal = "") {
  let kind = "plain", body = `<g class="box">${prism(48, 14, 26, 26)}</g>`;
  if (signal.includes("紧")) {
    kind = "tight";
    body = `<g class="box">${prism(48, 14, 24, 26)}<path d="M24 39L48 51L72 39" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="5"/></g>
      <path class="in-l" d="M2 30l10 11-10 11" fill="none" stroke="currentColor" stroke-width="4"/>
      <path class="in-r" d="M94 30l-10 11 10 11" fill="none" stroke="currentColor" stroke-width="4"/>`;
  } else if (signal.includes("扩")) {
    kind = "grow";
    body = `<path d="M48 30l24 12-24 12-24-12z" fill="#000" fill-opacity=".35"/>${prism(48, 30, 24, 20, "lr")}
      <g class="bit">${prism(38, 14, 7, 7)}</g><g class="bit">${prism(60, 10, 6, 6)}</g>
      <g class="lid">${prism(48, 14, 25, 4)}</g>`;
  } else if (signal.includes("整合")) {
    kind = "merge";
    body = `<g class="a">${prism(22, 22, 17, 19)}</g><g class="b">${prism(74, 22, 17, 19)}</g>`;
  } else if (signal.includes("调整")) {
    kind = "shift";
    body = `<g class="b">${prism(48, 36, 24, 10)}</g><g class="a">${prism(48, 14, 24, 10)}</g>`;
  }
  return `<svg class="glyph g-${kind}" viewBox="0 0 96 80" aria-hidden="true">${body}</svg>`;
}

function figure(stat) {
  if (!stat) return "";
  return `<div class="figure"><div class="num">${stat.pre ? `<small>${esc(stat.pre)}</small>` : ""}<b>${esc(stat.value).replace("→", "<i>→</i>")}</b>${stat.unit ? `<small>${esc(stat.unit)}</small>` : ""}</div><div class="label">${esc(stat.label)}</div></div>`;
}

function card(item, wide, delay) {
  const level = item.confidence.startsWith("高") ? 3 : item.confidence.startsWith("中") ? 2 : 1;
  const extra = (item.links || []).filter((l) => !item.happened.includes(l.url)).map((l) => link(esc(l.label), l.url)).join(" · ");
  const head = `${figure(item.stat)}<h3>${md(item.title)}</h3>
    <div class="conf"><i aria-hidden="true">${[1, 2, 3].map((n) => `<s class="${n <= level ? "on" : ""}"></s>`).join("")}</i>把握：${esc(item.confidence)}</div>`;
  const happened = `<div class="fact"><h4>发生了什么</h4><p>${md(item.happened)} ${extra}</p></div>`;
  const affects = item.affects ? `<div class="fact"><h4>${esc(item.affectsLabel || "影响谁")}${item.inferred ? "<em>推断</em>" : ""}</h4><p>${md(item.affects)}</p></div>` : "";
  const action = item.action ? `<div class="todo"><h4>这周做什么</h4><p>${md(item.action)}</p></div>` : "";
  return wide
    ? `<article class="wide" style="--d:${delay}s">${head}<div class="pair">${happened}${affects}</div>${action}</article>`
    : `<article style="--d:${delay}s">${head}${happened}${affects}${action}</article>`;
}

function plan(todo, delay) {
  if (!todo) return "";
  return `<article class="plan" style="--d:${delay}s"><h3>${esc(todo.title)}</h3>
    <div class="head">${todo.head.map(esc).join(" → ")}</div>
    <ol>${todo.rows.map(([a, b]) => `<li><b>${esc(a)}</b><span>${md(b)}</span></li>`).join("")}</ol></article>`;
}

const MARKUP = `
  <header class="hero"><div class="wrap">
    <div class="lead">
      <div>
        <p class="kicker" id="kicker"></p>
        <h1 id="headline"></h1>
      </div>
      <aside class="ticket" id="ticket"></aside>
    </div>
    <ol class="points" id="points"></ol>
    <div class="board">
      <table role="table" aria-label="各方向今天的信号">
        <thead><tr><th scope="col">图示</th><th scope="col">方向</th><th scope="col">今天的信号</th><th scope="col">一句话</th></tr></thead>
        <tbody id="signals"></tbody>
      </table>
      <p class="boardnote" id="boardnote"></p>
    </div>
  </div></header>
  <div class="wrap">
    <div class="sectionhead"><h2 id="decktitle">分栏解读</h2><p id="hint"></p></div>
    <section class="deck" id="deck" aria-roledescription="轮播" aria-labelledby="decktitle">
      <div class="tabs" id="tabs" role="tablist" aria-label="分栏"></div>
      <div class="stage" id="stage">
        <div class="flood" id="flood" hidden></div>
        <div class="panels" id="panels"></div>
      </div>
    </section>
    <div class="sectionhead" id="talkhead"><h2>今日面试谈资</h2></div>
    <section class="talk" id="talk"></section>
    <p class="disclaimer" id="disclaimer"></p>
  </div>`;

/* 观点和任务票下面的依据：列出当天资讯的标题，点开是原文。 */
const basisLine = (label, links) => links?.length
  ? `<div class="basis"><b>${label}</b>${links.map((l) => `<span>${link(esc(l.title), l.url)}<small>${esc(l.label)}</small></span>`).join("")}</div>` : "";

let sections = [];

function render(data, options) {
  sections = data.sections;
  const table = data.overview.table;
  document.documentElement.style.setProperty("--tabs", sections.length);
  document.documentElement.style.setProperty("--signals", table.length || 1);
  $("hint").textContent = data.readingHint || "";

  /* 总解读：第一段拆成“我的判断”和大标题，“第几，……”做成卡片（序号不显示），“今天就做”做成任务票。 */
  const points = [], basis = data.overview.basis;
  data.overview.paragraphs.forEach((p, i) => {
    const point = p.match(/^\*\*第.，(.+?)\*\*\s*(.*)$/);
    const task = p.match(/^\*\*(今天就做.+?)[：:]\*\*\s*(.*)$/);
    if (i === 0) {
      const [, kicker = "总解读", title] = p.replace(/\*\*/g, "").match(/^(?:(.+?)：)?(.*)$/);
      $("kicker").textContent = `${dayLabel(data.date)} ${weekday(data.date)} · ${kicker === "我的判断" ? "导师每日观点" : kicker}`;
      $("headline").innerHTML = title.split(/(?<=，)/).map((row) => {
        const html = data.overview.highlight ? esc(row).replace(esc(data.overview.highlight), "<mark>$&</mark>") : esc(row);
        return `<span class="row"><span>${html}</span></span>`;
      }).join("");
    } else if (task) {
      $("ticket").innerHTML = `<h2>${esc(task[1])}</h2><p>${md(task[2])}</p>${basisLine("对应资讯", basis?.action)}`;
    } else if (point) {
      const from = basis?.points[points.length];
      points.push(from
        ? `<li class="sourced"><h3>${md(point[1])}</h3><p class="event"><b>今天的事</b>${md(from.fact)}</p><p>${md(point[2])}</p>${basisLine("依据", from.links)}</li>`
        : `<li><h3>${md(point[1])}</h3><p>${md(point[2])}</p></li>`);
    } else {
      points.push(`<li><p>${md(p)}</p></li>`);
    }
  });
  $("points").innerHTML = points.join("");
  // 兜底：观点不足三条时按条数分列；大标题单个短句超过 9 个字时按比例缩小。
  document.documentElement.style.setProperty("--points", Math.min(3, points.length) || 1);
  const longest = Math.max(...[...$("headline").querySelectorAll(".row")].map((row) => row.textContent.length));
  $("headline").style.setProperty("--fit", Math.max(0.55, Math.min(1, 9 / longest)));
  $("ticket").hidden = !$("ticket").innerHTML;

  $("signals").innerHTML = table.map((row) => {
    const index = sections.findIndex((s) => s.title === row.section);
    return `<tr role="row" data-key="${sections[index]?.key || ""}" data-jump="${index}">
      <td role="cell">${glyph(row.signal)}</td>
      <td role="cell"><button type="button">${esc(row.section)}</button></td>
      <td role="cell" class="word">${esc(row.signal)}</td>
      <td role="cell" class="say">${md(row.line)}</td></tr>`;
  }).join("");
  $("boardnote").textContent = data.overview.note || "";

  const rows = sections.map((s) => table.find((r) => r.section === s.title));
  $("tabs").innerHTML = sections.map((s, i) => `
    <button type="button" class="tab" role="tab" id="tab-${s.key}" data-key="${s.key}" aria-controls="panel-${s.key}" aria-selected="false" tabindex="-1">
      <span class="tname">${parts(s.title)}</span><span class="tsig">${esc(rows[i]?.signal || (s.note ? "周更" : ""))}</span>
      ${glyph(rows[i]?.signal)}<span class="tbar" aria-hidden="true"><i></i></span>
    </button>`).join("");

  $("panels").innerHTML = sections.map((s, i) => {
    const row = rows[i];
    const single = s.items.length === 1 && !s.todo;
    return `<div class="panel" role="tabpanel" id="panel-${s.key}" data-key="${s.key}" aria-labelledby="tab-${s.key}">
      <div class="side">
        <h3 class="vname${/^[A-Za-z]/.test(s.title) ? " latin" : ""}" style="--d:.16s">${parts(s.title)}</h3>
        ${row ? `<span class="pill" style="--d:.22s">${esc(row.signal)}</span><p class="say" style="--d:.28s">${md(row.line)}</p>` : ""}
        ${s.note ? `<p class="why" style="--d:.28s">${md(s.note)}</p>` : ""}
        ${options.direction ? `<div class="sidelinks">
          <button type="button" class="mine" data-mine="${s.key}" aria-pressed="false"></button>
          <a class="more" href="#/feed?d=${s.key}">看这个方向的全部情报</a></div>` : ""}
        ${glyph(row?.signal)}
      </div>
      <div class="cards">${s.items.map((item, n) => card(item, single, 0.24 + n * 0.09)).join("")}${plan(s.todo, 0.24 + s.items.length * 0.09)}</div>
    </div>`;
  }).join("");

  const t = data.talkingPoint;
  $("talk").hidden = $("talkhead").hidden = !t;
  if (t) $("talk").innerHTML = `
    <div class="ask"><p>问题</p><h2>${md(t.title)}</h2><span class="q" aria-hidden="true">?</span></div>
    <div class="answer">
      <div class="step"><h3>事实</h3><p>${md(t.fact)}</p></div>
      <div class="step"><h3>分析框架</h3><p>${md(t.frame)}</p></div>
      <div class="bubble"><h3>你可以这样说</h3><p>${md(t.say)}</p></div>
    </div>`;
  $("disclaimer").textContent = data.disclaimer || "";
}

/* ---------- 轮播 ---------- */
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 1040px)"); // 卡片单列、舞台高度随栏变化
let state;
/* 每栏停留的秒数；鼠标悬停、键盘操作、点按暂停时不计时。 */
const STAY_SECONDS = 5;

function paused() {
  return state.stopped || state.hover || state.focus || !state.visible || document.hidden;
}

/* 当前栏目名下的进度条。 */
function paint() {
  const done = Math.min(1, state.elapsed / STAY_SECONDS);
  $("tabs").children[state.index].querySelector("i").style.transform = `scaleX(${done})`;
}

let floodTimer = 0;
function go(index) {
  const next = (index + sections.length) % sections.length;
  const first = state.index < 0;
  state.index = next;
  state.elapsed = 0;
  const key = sections[next].key;
  const stage = $("stage"), flood = $("flood"), deck = $("deck");
  deck.dataset.edge = next === 0 ? "first" : next === sections.length - 1 ? "last" : "";
  [...$("tabs").children].forEach((tab, i) => {
    tab.setAttribute("aria-selected", String(i === next));
    tab.tabIndex = i === next ? 0 : -1;
  });
  [...$("panels").children].forEach((panel, i) => {
    panel.classList.toggle("active", i === next);
    panel.classList.toggle("entering", i === next && !first);
  });

  /* 新颜色从当前标签处漫开，盖满舞台后再换底色。 */
  clearTimeout(floodTimer);
  const paintStage = () => { stage.dataset.key = key; flood.hidden = true; };
  if (first || reducedMotion.matches || !flood.animate) paintStage();
  else {
    const tab = $("tabs").children[next];
    const x = tab.getBoundingClientRect().left + tab.offsetWidth / 2 - stage.getBoundingClientRect().left;
    const radius = Math.hypot(Math.max(x, stage.offsetWidth - x), stage.offsetHeight);
    flood.dataset.key = key;
    flood.style.background = "var(--c)";
    flood.hidden = false;
    flood.getAnimations().forEach((a) => a.cancel());
    flood.animate([{ clipPath: `circle(0px at ${x}px 0px)` }, { clipPath: `circle(${radius}px at ${x}px 0px)` }], { duration: 640, easing: "cubic-bezier(.55,0,.25,1)", fill: "forwards" });
    floodTimer = setTimeout(paintStage, 660);
  }
  paint();
}

/* 翻栏。窄屏上如果已经读到下面，回到这一栏开头。 */
function goByUser(index) {
  go(index);
  const top = $("stage").getBoundingClientRect().top - $("tabs").offsetHeight - parseFloat(getComputedStyle($("deck")).scrollMarginTop);
  if (narrow.matches && top < 0) scrollBy({ top, behavior: "instant" });
}

function toggle() { state.stopped = !state.stopped; paint(); }

/** 我投的方向：按钮文字跟着选择变。 */
function paintMine(direction) {
  for (const button of $("panels").querySelectorAll("[data-mine]")) {
    const mine = button.dataset.mine === direction;
    button.setAttribute("aria-pressed", String(mine));
    button.textContent = mine ? "我投这个方向 ✓" : "设为我的方向";
  }
}

/**
 * 把一期日报放进 root，返回拆除函数。
 * options.direction 是 { get, set }：读者选的方向，轮播从这一栏开始；草稿页不传，就不显示相关按钮。
 */
export function mountIssue(root, data, options = {}) {
  root.innerHTML = MARKUP;
  state = { index: -1, elapsed: 0, stopped: reducedMotion.matches, hover: false, focus: false, visible: false };
  render(data, options);
  if (!sections.length) { $("deck").hidden = true; return () => {}; }
  const mine = options.direction?.get();
  go(Math.max(0, sections.findIndex((s) => s.key === mine)));
  paintMine(mine);
  const cleanup = new AbortController(), { signal } = cleanup;

  const deck = $("deck"), tabs = $("tabs"), stage = $("stage");
  let pointer = "mouse";
  deck.addEventListener("pointerdown", (e) => { pointer = e.pointerType; state.focus = false; });
  deck.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { state.hover = true; paint(); } });
  deck.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { state.hover = false; paint(); } });
  deck.addEventListener("focusin", (e) => { state.focus = e.target.matches(":focus-visible"); paint(); });
  deck.addEventListener("focusout", (e) => { if (!deck.contains(e.relatedTarget)) { state.focus = false; paint(); } });

  tabs.addEventListener("click", (e) => {
    const tab = e.target.closest(".tab");
    if (tab) { const i = [...tabs.children].indexOf(tab); if (i !== state.index) goByUser(i); }
  });
  $("panels").addEventListener("click", (e) => {
    const mineButton = e.target.closest("[data-mine]");
    if (mineButton) {
      const key = mineButton.getAttribute("aria-pressed") === "true" ? null : mineButton.dataset.mine;
      options.direction.set(key);
      return paintMine(key);
    }
    if (pointer === "touch" && !e.target.closest("a") && !String(getSelection())) toggle(); // 手机：点一下暂停或继续
  });

  let touch = null;
  stage.addEventListener("touchstart", (e) => { touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) goByUser(state.index + (dx < 0 ? 1 : -1));
    touch = null;
  }, { passive: true });

  /* 键盘：焦点在栏目标签上时 ← → Home End 切栏，空格暂停。 */
  tabs.addEventListener("keydown", (e) => {
    const target = { ArrowLeft: state.index - 1, ArrowRight: state.index + 1, Home: 0, End: sections.length - 1 }[e.key];
    if (target !== undefined) { e.preventDefault(); goByUser(target); tabs.children[state.index].focus(); }
    else if (e.key === " ") { e.preventDefault(); toggle(); }
  });

  $("signals").addEventListener("click", (e) => {
    const row = e.target.closest("[data-jump]");
    if (!row || row.dataset.jump < 0) return;
    go(Number(row.dataset.jump));
    deck.scrollIntoView({ block: "start" });
    tabs.children[state.index].focus({ preventScroll: true });
  });

  reducedMotion.addEventListener("change", () => { state.stopped = reducedMotion.matches; paint(); }, { signal });
  const observer = new IntersectionObserver(([entry]) => { state.visible = entry.isIntersecting; paint(); }, { rootMargin: narrow.matches ? "-45% 0px -30% 0px" : "0px 0px -30% 0px" }); // 窄屏上读到下面的内容时不翻页，免得页面跳动
  observer.observe(stage);

  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now(), delta = (now - last) / 1000;
    last = now;
    if (!paused()) {
      state.elapsed += delta;
      if (state.elapsed >= STAY_SECONDS) return goByUser(state.index + 1);
    }
    paint();
  }, 200);

  return () => { cleanup.abort(); observer.disconnect(); clearInterval(timer); clearTimeout(floodTimer); };
}
