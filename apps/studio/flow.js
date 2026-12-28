// 「운영팀」 캔버스. 담당을 노드로, 맡긴 일을 줄로 보인다. 실제 이벤트로만 움직이고 가짜 활동은 없다
import { stateOf, TOOLS } from '/agents.mjs';
import { $, h, kept } from './dom.js';
import { AGENT, icon } from './icons.js';
import { S } from './store.js';
import { memory } from './undo.js';

export const STATE = {
  idle: ['쉬는 중', 'moon'],
  working: ['일하는 중', 'loader'],
  waiting: ['허락 기다림', 'hand'],
  done: ['끝', 'circle-check'],
  failed: ['못 함', 'circle-x'],
};
export const ENGINE = { claude: 'Claude', codex: 'Codex' };
const HUE = { lead: 255, event: 65, balance: 150, news: 305 },
  MORE = [20, 200, 100, 340];
export const team = () => S.team.team,
  mate = (id) => team().find((a) => a.id === id),
  hue = (id) =>
    HUE[id] ??
    MORE[
      Math.max(
        0,
        team().findIndex((a) => a.id === id),
      ) % MORE.length
    ],
  face = (id) => AGENT[id] ?? 'bot',
  clock = () => S.at ?? Date.now(), // 다시 볼 때는 「지금」도 그때이다
  states = () => stateOf(S.team.events, S.at ?? Infinity),
  span = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`;
  },
  thousand = (n) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 1e4 ? 1 : 0)}천`);

const WIDE = 264,
  TALL = 128,
  KEY = 'flow';
let spots = {}, // 사람이 옮긴 자리
  view = { x: 0, y: 0, k: 1 },
  moved = false, // 사람이 화면을 옮기기 전까지만 저절로 맞춘다
  tool = 'move',
  follow = kept((l) => l.getItem('follow')) === '1',
  pick = () => {},
  lately = null;
try {
  spots = JSON.parse(kept((l) => l.getItem(KEY))) ?? {};
} catch {
  spots = {};
}
const spot = (id) => {
  if (Array.isArray(spots[id])) return spots[id];
  const rest = team().filter((a) => a.id !== 'lead'),
    i = rest.findIndex((a) => a.id === id);
  if (i < 0) return [0, ((Math.min(rest.length, 4) - 1) * 168) / 2];
  return [430 + Math.floor(i / 4) * 330, (i % 4) * 168];
};
export const teamPast = memory({
  name: '담당의 자리',
  get: () => spots,
  put: (x) => {
    spots = x;
    kept((l) => l.setItem(KEY, JSON.stringify(spots)));
    drawFlow();
  },
});
const nodes = new Map();
let box, world, wires;
const paint = () => {
  world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`;
  box.style.backgroundPosition = `${view.x}px ${view.y}px`;
  box.style.backgroundSize = `${22 * view.k}px ${22 * view.k}px`;
  foot();
};
const zoom = (k, cx = box.clientWidth / 2, cy = box.clientHeight / 2) => {
  k = Math.max(0.3, Math.min(2, k));
  view = { k, x: cx - ((cx - view.x) * k) / view.k, y: cy - ((cy - view.y) * k) / view.k };
  moved = true;
  paint();
};
export function fitAll(again) {
  if (!box?.clientWidth || (again && moved)) return;
  const l = team().map((a) => spot(a.id)),
    x0 = Math.min(...l.map((p) => p[0])),
    y0 = Math.min(...l.map((p) => p[1])),
    w = Math.max(...l.map((p) => p[0])) + WIDE - x0,
    t = Math.max(...l.map((p) => p[1])) + TALL - y0,
    left = document.body.classList.contains('bare') ? 24 : 70, // 도구 막대를 비켜 선다
    k = Math.max(0.3, Math.min(1.15, (box.clientWidth - left - 24) / w, (box.clientHeight - 48) / t));
  view = {
    k,
    x: left + (box.clientWidth - left - 24 - w * k) / 2 - x0 * k,
    y: (box.clientHeight - t * k) / 2 - y0 * k,
  };
  if (!again) moved = false;
  paint();
}
const center = (id) => {
  const [x, y] = spot(id);
  view = {
    ...view,
    x: box.clientWidth / 2 - (x + WIDE / 2) * view.k,
    y: box.clientHeight / 2 - (y + TALL / 2) * view.k,
  };
  moved = true;
  paint();
};
/** 아래 줄: 이어졌는지, 확대, 일하는 수, 기록 수 */
export function foot() {
  const n = Object.values(states()).filter((s) => s.state === 'working').length;
  $('flowfoot').hidden = S.tab !== 'team';
  $('flowfoot').replaceChildren(
    h('span', { class: S.cut ? 'bad' : 'good' }, icon(S.cut ? 'circle-x' : 'circle-check'), S.cut ? '끊김' : '이어짐'),
    h('span', {}, `확대 ${Math.round(view.k * 100)}%`),
    h('span', {}, `일하는 중 ${n}`),
    h('span', {}, `기록 ${S.team.events.length}`),
  );
}
const path = (a, b) => {
  const [ax, ay] = spot(a),
    [bx, by] = spot(b),
    side = Math.abs(bx - ax) < WIDE / 2, // 같은 줄에 선 둘은 오른쪽으로 돌아 잇는다
    right = side || bx > ax,
    x1 = right ? ax + WIDE : ax,
    x2 = right && !side ? bx : bx + WIDE,
    y1 = ay + 48,
    y2 = by + 48,
    d = Math.max(50, Math.abs(x2 - x1) / 2) * (right ? 1 : -1);
  if (side) return `M${x1} ${y1}C${x1 + 70} ${y1} ${x2 + 70} ${y2} ${x2} ${y2}`;
  return `M${x1} ${y1}C${x1 + d} ${y1} ${x2 - d} ${y2} ${x2} ${y2}`;
};
const svg = (tag, at) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, v);
  return e;
};
/** 맡긴 일의 줄. 그 일이 끝나지 않았으면 점이 흘러간다 */
function drawWires(st) {
  const on = new Set(),
    seen = new Set();
  for (const e of S.team.events) {
    if (e.at > clock()) break;
    if (e.type === 'handed') seen.add(e.agent + '>' + e.to);
    if (e.type === 'started' && e.from !== 'person' && st[e.agent]?.run === e.run && st[e.agent].state === 'working')
      on.add(e.from + '>' + e.agent);
  }
  for (const a of team()) if (a.id !== 'lead') seen.add('lead>' + a.id);
  const key = JSON.stringify([[...seen], [...on], team().map((a) => spot(a.id))]);
  if (wires.dataset.key === key) return;
  wires.dataset.key = key;
  wires.replaceChildren(
    ...[...seen].flatMap((k) => {
      const [a, b] = k.split('>');
      if (!mate(a) || !mate(b)) return [];
      const d = path(a, b),
        hot = on.has(k),
        w = svg('path', { d, class: hot ? 'wire hot' : 'wire', style: `--hue:${hue(b)}` });
      if (!hot || matchMedia('(prefers-reduced-motion: reduce)').matches) return [w];
      const dot = svg('circle', { r: 5, class: 'dot', style: `--hue:${hue(b)}` });
      dot.append(svg('animateMotion', { dur: '1.6s', repeatCount: 'indefinite', path: d }));
      return [w, dot];
    }),
  );
}
function drawNode(a, s) {
  let e = nodes.get(a.id);
  if (!e) {
    e = h('button', { type: 'button', class: 'node', 'data-agent': a.id });
    hold(e, a.id);
    nodes.set(a.id, e);
    world.append(e);
  }
  const [x, y] = spot(a.id),
    [name, pic] = STATE[s.state],
    busy = s.state === 'working';
  e.style.cssText = `left:${x}px;top:${y}px;--hue:${hue(a.id)}`;
  e.classList.toggle('busy', busy);
  e.setAttribute('aria-pressed', String(S.to === a.id));
  const took = s.since ? span((s.until ?? clock()) - s.since) : '';
  const key = JSON.stringify([a.name, a.engine, a.model, s.task, s.state, s.doing, s.steps, s.out, took, a.job]);
  if (e.dataset.key === key) return;
  e.dataset.key = key;
  e.replaceChildren(
    h('strong', {}, icon(face(a.id)), a.name, h('small', {}, ENGINE[a.engine])),
    h('span', { class: 'what' }, s.task ?? a.job),
    h('span', { class: 'how s-' + s.state }, icon(pic), name + (took ? ` · ${took}` : '')),
    h(
      'span',
      { class: 'marks' },
      s.doing ? h('i', { class: 'on' }, icon('wrench'), TOOLS[s.tool]?.name ?? s.doing) : null,
      s.steps ? h('i', {}, `도구 ${s.steps}번`) : null,
      s.in + s.out ? h('i', {}, `쓴 양 ${thousand(s.in + s.out)}`) : null,
    ),
  );
}
export function drawFlow() {
  if (!box) return;
  const st = states();
  for (const [id, e] of nodes)
    if (!mate(id)) {
      e.remove();
      nodes.delete(id);
    }
  for (const a of team()) drawNode(a, st[a.id] ?? { state: 'idle', in: 0, out: 0 });
  drawWires(st);
  const last = S.team.events.at(-1);
  if (follow && S.at === null && last && last.agent !== lately && mate(last.agent)) {
    lately = last.agent;
    center(last.agent);
  }
  fitAll(true);
  foot();
}
/** 노드를 누르면 고르고, 끌면 옮긴다 */
function hold(e, id) {
  let from = null,
    went = false;
  e.onpointerdown = (v) => {
    if (v.button || tool === 'zoom') return;
    v.stopPropagation();
    e.setPointerCapture(v.pointerId);
    from = [v.clientX, v.clientY, ...spot(id)];
    went = false;
  };
  e.onpointermove = (v) => {
    if (!from) return;
    const dx = v.clientX - from[0],
      dy = v.clientY - from[1];
    if (!went && Math.hypot(dx, dy) < 4) return;
    went = true;
    moved = true;
    spots[id] = [Math.round(from[2] + dx / view.k), Math.round(from[3] + dy / view.k)];
    drawFlow();
  };
  e.onpointerup = e.onpointercancel = () => {
    if (from && went) kept((l) => l.setItem(KEY, JSON.stringify(spots)));
    from = null;
  };
  e.onclick = () => {
    if (!went) pick(id);
    went = false;
  };
}
const TOOLBAR = [
  ['move', 'move', '고르고 옮기기 (V)'],
  ['zoom', 'zoom-in', '돋보기 (Z). Alt를 누르면 작게'],
  null,
  ['fit', 'maximize', '전체 보기 (0)'],
  ['tidy', 'layout-grid', '제자리로 정렬'],
  ['follow', 'locate', '새 활동 따라가기'],
  null,
  ['set', 'settings-2', '에이전트 설정'],
  ['hide', 'eye-off', '숨기기 (F)'],
];
export function openFlow({ choose, setup, hide }) {
  pick = choose;
  wires = svg('svg', { 'aria-hidden': 'true' });
  world = h('div', { id: 'world' }, wires);
  box = h('div', { id: 'flow' }, world);
  const act = {
    move: () => (tool = 'move'),
    zoom: () => (tool = 'zoom'),
    fit: () => fitAll(),
    tidy: () => {
      spots = {};
      kept((l) => l.removeItem(KEY));
      drawFlow();
      fitAll();
    },
    follow: () => {
      follow = !follow;
      lately = null;
      kept((l) => (follow ? l.setItem('follow', '1') : l.removeItem('follow')));
      drawFlow();
    },
    set: setup,
    hide: () => (hide(), fitAll(true)),
  };
  const bar = h(
    'nav',
    { id: 'ftools', 'aria-label': '운영팀 도구' },
    TOOLBAR.map((x) =>
      x
        ? h(
            'button',
            { type: 'button', 'data-flow': x[0], 'aria-label': x[2], 'data-tip': x[2], onclick: () => go(x[0]) },
            icon(x[1]),
            h('span', {}, x[2].replace(/[ .(].*/, '')),
          )
        : h('hr'),
    ),
  );
  const mark = () => {
    box.classList.toggle('lens', tool === 'zoom');
    for (const [k, on] of [
      ['move', tool === 'move'],
      ['zoom', tool === 'zoom'],
      ['follow', follow],
    ])
      bar.querySelector(`[data-flow=${k}]`).setAttribute('aria-pressed', String(on));
  };
  const go = (k) => {
    act[k]();
    mark();
  };
  $('teamtab').append(box, bar);
  mark();
  let from = null;
  box.onpointerdown = (e) => {
    if (e.button) return;
    if (tool === 'zoom') {
      const r = box.getBoundingClientRect();
      return zoom(view.k * (e.altKey ? 0.8 : 1.25), e.clientX - r.left, e.clientY - r.top);
    }
    box.setPointerCapture(e.pointerId);
    from = [e.clientX - view.x, e.clientY - view.y];
    box.classList.add('held');
  };
  box.onpointermove = (e) => {
    if (!from) return;
    view = { ...view, x: e.clientX - from[0], y: e.clientY - from[1] };
    moved = true;
    paint();
  };
  box.onpointerup = box.onpointercancel = () => {
    from = null;
    box.classList.remove('held');
  };
  box.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      zoom(view.k * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );
  // 한글을 치는 상태에서도 듣게 e.code로 받는다
  addEventListener('keydown', (e) => {
    if (S.tab !== 'team' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,dialog'))
      return;
    const k = { KeyV: 'move', KeyZ: 'zoom', Digit0: 'fit', KeyF: 'hide' }[e.code];
    if (k) go(k);
  });
  new ResizeObserver(() => fitAll(true)).observe(box);
}
