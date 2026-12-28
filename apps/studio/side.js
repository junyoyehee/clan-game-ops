// 오른쪽 판의 폭. 왼쪽 가장자리를 끌거나 화살표로 바꾸고, 두 번 누르면 처음 폭으로 온다. 이 브라우저에 남는다
import { h, $, kept } from './dom.js';
const FIRST = 324,
  LEAST = 260,
  ROOM = 640, // 왼쪽에 남기는 자리
  KEY = 'side';
const most = () => Math.max(FIRST, innerWidth - ROOM),
  fit = (v) => Math.round(Math.max(LEAST, Math.min(most(), v)));
let want = +kept((l) => l.getItem(KEY)) || FIRST; // 창이 좁아져 줄어들어도 고른 폭은 잊지 않는다
const bars = [];
const paint = () => {
  const w = fit(want);
  document.documentElement.style.setProperty('--side', w + 'px');
  for (const b of bars) {
    b.setAttribute('aria-valuenow', w);
    b.setAttribute('aria-valuemin', LEAST);
    b.setAttribute('aria-valuemax', most());
  }
};
const set = (v, keep) => {
  want = fit(v);
  paint();
  if (keep) kept((l) => (want === FIRST ? l.removeItem(KEY) : l.setItem(KEY, want)));
};
const bar = (home, cls) => {
  let from = null;
  const b = h('div', {
    class: 'widen ' + cls,
    role: 'separator',
    tabindex: '0',
    title: '끌어서 폭 바꾸기. 두 번 누르면 처음 폭',
    'aria-orientation': 'vertical',
    'aria-label': '오른쪽 판의 폭. 왼쪽과 오른쪽 화살표로 바꾼다',
    onpointerdown: (e) => {
      if (e.button) return;
      b.setPointerCapture(e.pointerId); // 게임 위를 지나도 놓치지 않는다
      from = e.clientX + fit(want);
      b.classList.add('held');
      e.preventDefault();
      b.focus({ preventScroll: true });
    },
    onpointermove: (e) => {
      if (from !== null) set(from - e.clientX);
    },
    ondblclick: () => set(FIRST, true),
    onkeydown: (e) => {
      const d = { ArrowLeft: 24, ArrowRight: -24 }[e.key];
      if (e.key === 'Home') set(FIRST, true);
      else if (d) set(fit(want) + d, true);
      else return;
      e.preventDefault();
    },
  });
  const end = () => {
    if (from === null) return;
    from = null;
    b.classList.remove('held');
    set(want, true);
  };
  b.addEventListener('pointerup', end);
  b.addEventListener('pointercancel', end);
  bars.push(b);
  home.append(b);
};
bar(document.querySelector('main'), 'atdock');
bar($('ttab'), 'atinfo');
addEventListener('resize', paint);
paint();
