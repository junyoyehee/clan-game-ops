// 「운영팀」의 아래 타임라인: 담당마다 한 줄, 다시 보기. 아무도 일하지 않은 긴 틈은 짧게 접어 보인다
import { TOOLS } from '/agents.mjs';
import { $, btn, h, kept } from './dom.js';
import { clock, face, hue, mate, span, team } from './flow.js';
import { icon } from './icons.js';
import { S } from './store.js';

const GAP = 3000; // 접은 틈의 길이
let speed = 1,
  playing = null,
  redraw = () => {};
export const onTime = (f) => (redraw = f);
/** 일 하나씩: { agent, run, a, b, bad, calls } */
function runs() {
  const m = new Map();
  for (const e of S.team.events) {
    if (e.type === 'started') m.set(e.run, { agent: e.agent, run: e.run, a: e.at, b: null, task: e.task, calls: [] });
    const r = m.get(e.run);
    if (!r) continue;
    if (e.type === 'call') r.calls.push(e);
    if (e.type === 'finished' || e.type === 'failed') Object.assign(r, { b: e.at, bad: e.type === 'failed' });
  }
  return [...m.values()];
}
/** 진짜 시각과 접은 시각을 오간다 */
function folded(l) {
  const now = Date.now(),
    parts = [];
  for (const r of l) {
    const b = r.b ?? now,
      p = parts.at(-1);
    if (p && r.a <= p.b + GAP) p.b = Math.max(p.b, b);
    else parts.push({ a: r.a, b });
  }
  let at = 0;
  for (const p of parts) {
    p.at = at;
    at += Math.max(500, p.b - p.a) + GAP;
  }
  const all = Math.max(1000, at - GAP);
  return {
    all,
    parts,
    put: (t) => {
      const p = parts.findLast((p) => p.a <= t);
      return p ? p.at + Math.min(t - p.a, p.b - p.a) : 0;
    },
    back: (x) => {
      const p = parts.findLast((p) => p.at <= x) ?? parts[0];
      return p.a + Math.min(x - p.at, p.b - p.a);
    },
  };
}
const go = (t) => {
  S.at = t;
  redraw();
};
export const toLive = () => {
  playing = null;
  go(null);
};
function step(n) {
  playing = null;
  const l = S.team.events,
    now = clock(),
    i = n > 0 ? l.findIndex((e) => e.at > now) : l.findLastIndex((e) => e.at < now);
  if (i >= 0) go(l[i].at);
  else if (n > 0) toLive();
}
function play() {
  if (playing) {
    playing = null;
    return redraw();
  }
  const f = folded(runs());
  let x = S.at === null ? 0 : f.put(S.at),
    was = performance.now();
  if (x >= f.all - 50) x = 0;
  const mine = (playing = {}),
    tick = (t) => {
      if (playing !== mine) return;
      x += (t - was) * speed;
      was = t;
      const f = folded(runs());
      if (x >= f.all) return toLive();
      go(f.back(x));
      requestAnimationFrame(tick);
    };
  requestAnimationFrame(tick);
}
export function timeline() {
  const l = runs(),
    f = folded(l),
    pc = (x) => `${(x / f.all) * 100}%`,
    any = l.length > 0;
  const seek = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    playing = null;
    go(f.back(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * f.all));
  };
  return [
    h(
      'div',
      { class: 'thead' },
      h('h2', {}, '일한 기록'),
      btn('', () => step(-1), { id: 'tprev', icon: 'skip-back', 'aria-label': '한 건 앞으로', disabled: !any }),
      btn('', play, {
        id: 'tplay',
        icon: playing ? 'pause' : 'play',
        'aria-label': playing ? '다시 보기 멈추기' : '다시 보기',
        disabled: !any,
      }),
      btn('', () => step(1), {
        id: 'tnext',
        icon: 'skip-forward',
        'aria-label': '한 건 뒤로',
        disabled: S.at === null,
      }),
      h(
        'select',
        {
          'aria-label': '다시 보기 빠르기',
          onchange: (e) => (speed = +e.target.value),
        },
        [0.5, 1, 2, 4].map((v) => h('option', { value: v, selected: v === speed }, `${v}배`)),
      ),
      S.at === null
        ? h('span', { class: 'dim', id: 'twhen' }, any ? '실시간' : '아직 한 일이 없다')
        : [
            h('b', { id: 'twhen' }, new Date(S.at).toTimeString().slice(0, 8)),
            btn('실시간으로', toLive, { id: 'tlive', icon: 'radio', class: 'main' }),
          ],
    ),
    h(
      'div',
      { class: 'lanes' },
      team().map((a) =>
        h(
          'div',
          { class: 'lane', style: `--hue:${hue(a.id)}` },
          h('b', {}, icon(face(a.id)), a.name),
          h(
            'div',
            { class: 'track', onclick: any ? seek : null },
            l
              .filter((r) => r.agent === a.id)
              .map((r) => {
                const x = f.put(r.a),
                  w = Math.max(f.all / 300, f.put(r.b ?? Date.now()) - x);
                return h(
                  'span',
                  {
                    class: `run${r.b ? (r.bad ? ' bad' : '') : ' now'}`,
                    'data-run': r.run,
                    style: `left:${pc(x)};width:${pc(w)}`,
                    title: `${r.task}\n${r.b ? span(r.b - r.a) : '일하는 중'}`,
                  },
                  r.calls.map((c) =>
                    h('i', {
                      style: `left:${((f.put(c.at) - x) / w) * 100}%`,
                      title: TOOLS[c.tool].name,
                    }),
                  ),
                );
              }),
          ),
        ),
      ),
      any ? h('div', { class: 'heads' }, h('i', { id: 'head', style: `left:${pc(f.put(clock()))}` })) : null,
    ),
  ];
}
// 아래 판의 높이. 위 가장자리를 끌거나 화살표로 바꾸고, 두 번 누르면 처음 높이로 온다
{
  const FIRST = 164,
    KEY = 'low',
    root = document.documentElement.style;
  let tall = +kept((l) => l.getItem(KEY)) || FIRST,
    from = null;
  const set = (v, keep) => {
    tall = Math.round(Math.max(110, Math.min(innerHeight * 0.6, v)));
    root.setProperty('--low', tall + 'px');
    if (keep) kept((l) => (tall === FIRST ? l.removeItem(KEY) : l.setItem(KEY, tall)));
  };
  const bar = h('div', {
    class: 'taller',
    role: 'separator',
    tabindex: '0',
    title: '끌어서 높이 바꾸기. 두 번 누르면 처음 높이',
    'aria-orientation': 'horizontal',
    'aria-label': '아래 판의 높이. 위와 아래 화살표로 바꾼다',
    onpointerdown: (e) => {
      if (e.button) return;
      bar.setPointerCapture(e.pointerId);
      from = e.clientY + tall;
      bar.classList.add('held');
    },
    onpointermove: (e) => from !== null && set(from - e.clientY),
    ondblclick: () => set(FIRST, true),
    onkeydown: (e) => {
      const d = { ArrowUp: 20, ArrowDown: -20 }[e.key];
      if (!d) return;
      set(tall + d, true);
      e.preventDefault();
    },
  });
  bar.onpointerup = bar.onpointercancel = () => {
    if (from === null) return;
    from = null;
    bar.classList.remove('held');
    set(tall, true);
  };
  $('bench').append(bar);
  set(tall);
}
export const nameOf = (id) => (id === 'person' ? '나' : (mate(id)?.name ?? id));
