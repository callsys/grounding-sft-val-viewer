'use strict';
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const pct = (v, d = 1) => (v === null || v === undefined ? '–' : (100 * v).toFixed(d) + '%');
const COLOR = { gt: 'var(--gt)', kimi: 'var(--kimi)', base: 'var(--base)', tuned: 'var(--tuned)' };
const SHORT = { gt: '标注', kimi: 'Kimi', base: '训练前', tuned: '训练后' };
let DATA, rows = [], shown = [], current = -1;
const visible = { gt: true, kimi: true, base: true, tuned: true };

function table(head, body, parent) {
  const wrap = el('div', 'scroll'), t = el('table'), tr = el('tr');
  head.forEach((h) => tr.appendChild(el('th', '', h)));
  t.appendChild(tr);
  body.forEach((cells) => {
    const r = el('tr');
    cells.forEach((c) => { const td = el('td'); if (c instanceof Node) td.appendChild(c); else td.textContent = c; r.appendChild(td); });
    t.appendChild(r);
  });
  wrap.appendChild(t); parent.appendChild(wrap);
  return t;
}
function nameCell(key, name) { const s = el('span'); const sw = el('span', 'swatch'); sw.style.background = COLOR[key]; s.append(sw, name); return s; }
function barCell(v, key) {
  const d = el('div', 'bar'), i = el('i'); i.style.width = (100 * v * 0.8) + '%'; i.style.background = COLOR[key];
  d.title = pct(v, 2); d.append(i, el('b', '', pct(v))); return d;
}

function renderSummary() {
  const body = DATA.models.map(({ key, name }) => {
    const s = DATA.summary[key];
    return [nameCell(key, name), barCell(s.acc, key), pct(s.iou75), pct(s.iou90), s.miou.toFixed(3), pct(s.point_acc), pct(s.parsed),
      s.truncated + ' 题', Math.round(s.tokens).toLocaleString()];
  });
  const t = table(['', '准确率', '框 IoU≥0.75', '框 IoU≥0.9', '框平均 IoU', '点题准确率', '答案可解析', '被输出上限截断', '平均输出 token'], body, $('summary'));
  t.querySelectorAll('tr').forEach((r) => r.children[1] && r.children[1].classList.add('barcell'));
  const p = DATA.paired;
  $('paired').textContent = `训练前后配对比较：两者都对 ${p.both} 题，只有训练后对 ${p.tuned_only} 题，只有训练前对 ${p.base_only} 题，都错 ${p.neither} 题；` +
    `准确率差 ${(100 * p.diff).toFixed(1)} 个百分点（95% 区间 ${(100 * p.ci[0]).toFixed(1)}–${(100 * p.ci[1]).toFixed(1)}）。` +
    `作为对照，清洗后的教师答案（训练目标）在这 500 题上按同一判分为 ${pct(DATA.clean_acc)}。`;
  const forms = Object.entries(DATA.by_form).map(([f, v]) => [f, v.n, ...DATA.models.map((m) => pct(v[m.key]))]);
  table(['坐标形式', '题数', ...DATA.models.map((m) => m.name)], forms, $('byform'));
}

const OUTCOMES = [
  ['all', '全部', () => true],
  ['improved', '训练前错 → 训练后对', (r) => !r.m.base.ok && r.m.tuned.ok],
  ['regressed', '训练前对 → 训练后错', (r) => r.m.base.ok && !r.m.tuned.ok],
  ['both', '训练前后都对', (r) => r.m.base.ok && r.m.tuned.ok],
  ['neither', '训练前后都错', (r) => !r.m.base.ok && !r.m.tuned.ok],
  ['trunc', '训练后被输出上限截断', (r) => r.m.tuned.fin === 'length'],
  ['beatkimi', 'Kimi 错、训练后对', (r) => r.m.kimi && !r.m.kimi.ok && r.m.tuned.ok],
  ['losekimi', 'Kimi 对、训练后错', (r) => r.m.kimi && r.m.kimi.ok && !r.m.tuned.ok],
];
function fillSelect(sel, options) { options.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; sel.appendChild(o); }); }
function mark(m) { const s = el('span', 'v ' + (m.ok ? 'ok' : 'no'), m.ok ? '✓' : '✗'); return s; }

function applyFilters() {
  const f = OUTCOMES.find((o) => o[0] === $('fOutcome').value)[2], form = $('fForm').value, ds = $('fDataset').value, q = $('fText').value.trim().toLowerCase();
  shown = rows.filter((r) => f(r) && (!form || r.form === form) && (!ds || r.dataset === ds) && (!q || r.q.toLowerCase().includes(q)));
  $('count').textContent = `${shown.length} / ${rows.length} 题`;
  const list = $('list'); list.textContent = '';
  shown.forEach((r) => {
    const li = el('li'); li.dataset.i = r.i;
    li.appendChild(el('span', 't', r.q));
    const m = el('span', 'm');
    DATA.models.forEach(({ key }) => { if (!r.m[key]) return; const s = el('span'); s.append(SHORT[key] + ' ', mark(r.m[key])); m.appendChild(s); });
    m.appendChild(el('span', '', r.form));
    li.appendChild(m);
    li.onclick = () => select(r.i);
    list.appendChild(li);
  });
  if (!shown.some((r) => r.i === current)) select(shown.length ? shown[0].i : -1); else highlight();
}
function highlight() {
  document.querySelectorAll('#list li').forEach((li) => li.classList.toggle('sel', Number(li.dataset.i) === current));
  const s = document.querySelector('#list li.sel'); const L = $('list'); if (s && (s.offsetTop < L.scrollTop || s.offsetTop + s.offsetHeight > L.scrollTop + L.clientHeight)) L.scrollTop = s.offsetTop - L.clientHeight / 3;
}

function drawOverlay(stage, r) {
  stage.querySelectorAll('svg, .dot').forEach((n) => n.remove());
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none');
  // Everything outside the spotlighted box is washed out; the box itself keeps the original image.
  const dim = document.createElementNS(NS, 'path'); dim.setAttribute('class', 'dim'); dim.setAttribute('fill-rule', 'evenodd');
  svg.appendChild(dim);
  stage._boxes = {};
  const casings = [], lines = [];
  const items = [['gt', r.gt]];
  DATA.models.forEach(({ key }) => { if (r.m[key] && r.m[key].geo) items.push([key, r.m[key].geo]); });
  items.forEach(([key, g]) => {
    if (!visible[key]) return;
    if (g.length === 2) {
      const d = el('span', 'dot'); d.dataset.k = key;
      d.style.cssText = `left:${100 * g[0]}%;top:${100 * g[1]}%;background:${COLOR[key]};`;
      d.title = SHORT[key]; stage.appendChild(d);
      return;
    }
    const x = Math.min(g[0], g[2]), y = Math.min(g[1], g[3]), w = Math.abs(g[2] - g[0]), h = Math.abs(g[3] - g[1]);
    stage._boxes[key] = [x, y, w, h];
    // Thin outline over a thin light casing. All casings go below all outlines, so a casing never hides another box's line.
    [['var(--halo)', 3.5, casings], [COLOR[key], 1.5, lines]].forEach(([stroke, width, layer], n) => {
      const grp = document.createElementNS(NS, 'g'); grp.dataset.k = key;
      const rect = document.createElementNS(NS, 'rect');
      rect.setAttribute('x', x); rect.setAttribute('y', y); rect.setAttribute('width', w); rect.setAttribute('height', h);
      rect.style.stroke = stroke; rect.style.strokeWidth = width + 'px';
      if (n === 0) rect.style.opacity = 0.7;
      grp.appendChild(rect);
      if (n === 1) { const title = document.createElementNS(NS, 'title'); title.textContent = SHORT[key]; grp.appendChild(title); }
      layer.push(grp);
    });
  });
  casings.concat(lines).forEach((g) => svg.appendChild(g));
  stage.appendChild(svg);
  spotlight(stage, stage.dataset.focus);
}
// Spotlight the hovered series' box; with nothing hovered (or no drawable box for it), the annotated box.
function spotlight(stage, key) {
  const dim = stage.querySelector('path.dim'); if (!dim) return;
  const b = (key && stage._boxes[key]) || stage._boxes.gt;
  dim.setAttribute('d', b ? `M0 0H1V1H0Z M${b[0]} ${b[1]}h${b[2]}v${b[3]}h${-b[2]}Z` : '');
}
function focusOn(node, stage, key) {
  node.addEventListener('mouseenter', () => { stage.dataset.focus = key; spotlight(stage, key); });
  node.addEventListener('mouseleave', () => { delete stage.dataset.focus; spotlight(stage); });
}

function card(title, key, m, text) {
  const c = el('div', 'card'), h = el('h3');
  if (key) { const sw = el('span', 'swatch'); sw.style.background = COLOR[key]; h.appendChild(sw); }
  h.append(title + ' ');
  if (m) h.appendChild(el('span', 'v ' + (m.ok ? 'ok' : 'no'), m.ok ? '✓ 正确' : '✗ 错误'));
  c.appendChild(h);
  if (m) {
    const bits = [];
    if (m.iou !== undefined && m.geo !== undefined ? m.geo && m.geo.length === 4 : m.iou !== undefined) bits.push('IoU ' + m.iou.toFixed(3));
    if (m.tok) bits.push(m.tok.toLocaleString() + ' 输出 token');
    if (m.fin === 'length') bits.push('被输出上限截断，没有给出最终答案');
    else if (m.parsed === false) bits.push('答案无法解析成坐标');
    c.appendChild(el('div', 'meta', bits.join(' · ')));
    c.appendChild(el('div', 'ans' + (m.a ? '' : ' empty'), m.a || '（没有最终答案）'));
  }
  const d = el('details'); d.open = true;
  d.appendChild(el('summary', '', 'thinking'));
  const t = el('div', 'think', text === undefined ? '加载中…' : (text || '（没有 thinking 内容）'));
  d.appendChild(t); c.appendChild(d);
  return [c, t];
}

async function select(i) {
  current = i; highlight();
  const box = $('detail'); box.textContent = '';
  if (i < 0) { box.appendChild(el('p', 'note', '没有符合筛选条件的题目。')); return; }
  const r = rows[i];
  history.replaceState(null, '', '#' + i);
  const nav = el('div', 'nav'), pos = shown.findIndex((x) => x.i === i);
  const prev = el('button', '', '← 上一题'), next = el('button', '', '下一题 →');
  prev.onclick = () => pos > 0 && select(shown[pos - 1].i); next.onclick = () => pos < shown.length - 1 && select(shown[pos + 1].i);
  nav.append(prev, next, el('span', 'note', `第 ${pos + 1} / ${shown.length} 题（方向键也可切换）`));
  box.appendChild(nav);
  box.appendChild(el('div', 'question', r.q));
  box.appendChild(el('div', 'meta', `${r.id} · ${r.kind}${r.role ? ' / ' + r.role : ''} · 坐标形式 ${r.form} · 原图 ${r.w}×${r.h} · 标注答案 ${r.gt_answer}`));
  const stage = el('div', 'stage');
  const legend = el('div', 'legend');
  [['gt', '标注框'], ...DATA.models.map((m) => [m.key, m.name])].forEach(([key, name]) => {
    if (key !== 'gt' && !r.m[key]) return;
    const l = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = visible[key];
    cb.onchange = () => { visible[key] = cb.checked; drawOverlay(stage, r); };
    l.append(cb, ' ', nameCell(key, name + (key !== 'gt' && !r.m[key].geo ? '（无可画的答案）' : '')));
    focusOn(l, stage, key);
    legend.appendChild(l);
  });
  box.appendChild(legend);
  box.appendChild(el('div', 'meta', '默认把标注框以外的内容变淡。鼠标停在上面某一项或下方某组的卡片上，改为突出那一组的框；取消勾选可隐藏。'));
  const img = el('img');
  img.src = 'img/' + r.img; img.alt = '题目图片'; img.loading = 'eager';
  stage.appendChild(img); box.appendChild(stage);
  drawOverlay(stage, r);
  const cards = el('div', 'cards'), slots = {};
  DATA.models.forEach(({ key, name }) => { if (!r.m[key]) return; const [c, t] = card(name, key, r.m[key]); slots[key] = t; focusOn(c, stage, key); cards.appendChild(c); });
  const [cc, ct] = card(`清洗后的教师轨迹（训练目标，${r.teacher || 'Kimi'}）`, null, { ok: r.clean.ok, iou: r.clean.iou, a: r.clean.a, geo: r.shape === 'box' ? [0, 0, 0, 0] : [0, 0] });
  slots.clean = ct; cards.appendChild(cc);
  box.appendChild(cards);
  try {
    const d = await (await fetch(`data/d/${i}.json`)).json();
    if (current !== i) return;
    Object.entries(slots).forEach(([key, node]) => { node.textContent = (d[key] && d[key].reasoning) || '（没有 thinking 内容）'; });
  } catch (e) {
    Object.values(slots).forEach((node) => { node.textContent = 'thinking 加载失败：' + e; });
  }
}

async function main() {
  DATA = await (await fetch('data/index.json', { cache: 'no-cache' })).json();
  rows = DATA.rows;
  renderSummary();
  fillSelect($('fOutcome'), OUTCOMES.filter((o) => DATA.summary.kimi || !o[0].endsWith('kimi')).map((o) => [o[0], o[1]]));
  fillSelect($('fForm'), [['', '全部'], ...[...new Set(rows.map((r) => r.form))].sort().map((f) => [f, f])]);
  fillSelect($('fDataset'), [['', '全部'], ...[...new Set(rows.map((r) => r.dataset))].sort().map((f) => [f, f])]);
  ['fOutcome', 'fForm', 'fDataset'].forEach((id) => { $(id).onchange = applyFilters; });
  $('fText').oninput = applyFilters;
  const h = parseInt(location.hash.slice(1), 10);
  applyFilters();
  if (Number.isInteger(h) && h >= 0 && h < rows.length) select(h);
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    const pos = shown.findIndex((x) => x.i === current);
    if (e.key === 'ArrowRight' && pos < shown.length - 1) select(shown[pos + 1].i);
    if (e.key === 'ArrowLeft' && pos > 0) select(shown[pos - 1].i);
  });
}
main().catch((e) => { document.body.appendChild(el('p', 'note', '数据加载失败：' + e)); });
