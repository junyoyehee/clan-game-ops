// 왼쪽 도구 막대: 그림과 옮기기
import { $, h, kept } from './dom.js';
import { fit } from './game.js';

const ICON = {
  gm: 'M13 2 5 13.500h6L10 22l8-12h-6z',
  event: 'M4 6h16v14H4zM4 10.500h16M8 3v5M16 3v5M9 15.500l2 2 4-4',
  news: 'M4 10v5h3l9 4.500v-14L7 10zM7.500 15l1.500 5h2.500L10 16M19 10q1.500 2.500 0 5',
  note: 'M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5',
  tune: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h8M16 18h4M15 4v4M9 10v4M14 16v4',
  sky: 'M7 14a4 4 0 0 1 .5-7.900A5 5 0 0 1 17 7.500a3.300 3.300 0 0 1 0 6.500zM8 17.500 7 20M12.500 17.500l-1 2.500M17 17.500 16 20',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7Q7 7 7 4.500T9.500 3 12 7Q12 3 14.500 3T17 4.500 12 7',
  map: 'M3 6l6-2.500 6 2.500 6-2.500V18l-6 2.500L9 18l-6 2.500zM9 3.500V18M15 6v14.500',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7',
  wide: 'M3 5h18v11H3zM9 20h6M12 16v4',
  tall: 'M7.500 2.500h9v19h-9zM11 18.500h2',
  hide: 'M2.500 12Q12 1.500 21.500 12 12 22.500 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M4 20 20 4',
  show: 'M2.500 12Q12 1.500 21.500 12 12 22.500 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
};
// 단추에 적힌 글은 이름이 되고 그림이 앞에 선다. 좁은 화면에서는 이름도 작게 보인다
export function face(b, k, name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICON[k]);
  svg.append(p);
  b.replaceChildren(svg, h('span', {}, name.replace(/ \(.*/, '')));
  b.setAttribute('aria-label', name);
  b.dataset.tip = name;
  b.removeAttribute('title');
}
for (const b of $('tools').querySelectorAll('button:not(#grip)')) {
  const k = b.dataset.panel ?? b.dataset.size ?? b.id;
  face(b, k, b.textContent + (k === 'hide' ? ' (F)' : ''));
}
// 손잡이를 끌어 옮긴다. spot이 없으면 제자리이고, 그때만 게임이 옆으로 비켜난다
const HOME = 8,
  small = () => innerWidth <= 760,
  spotKey = () => (small() ? 'tools-small' : 'tools');
let spot = null,
  spotOf = null;
export function placeTools() {
  const t = $('tools'),
    box = $('bench');
  if (spotOf !== spotKey()) {
    spotOf = spotKey();
    try {
      const x = JSON.parse(kept((l) => l.getItem(spotOf)));
      spot = Array.isArray(x) && x.length === 2 && x.every(Number.isFinite) ? x : null;
    } catch {
      spot = null;
    }
  }
  const home = HOME,
    [x, y] = (spot ?? [home, home]).map((v, i) =>
      Math.max(4, Math.min(v, (i ? box.clientHeight - t.offsetHeight : box.clientWidth - t.offsetWidth) - 4)),
    );
  t.style.left = x + 'px';
  t.style.top = y + 'px';
  t.classList.toggle('left', x > box.clientWidth / 2);
  $('gametab').classList.toggle('full', !!spot || document.body.classList.contains('bare'));
  fit();
}
function moveTools(x, y, done) {
  const home = HOME;
  spot = done && Math.hypot(x - home, y - home) < 24 ? null : [x, y];
  placeTools();
  if (done) {
    if (spot) spot = [$('tools').offsetLeft, $('tools').offsetTop];
    kept((l) => (spot ? l.setItem(spotKey(), JSON.stringify(spot)) : l.removeItem(spotKey())));
  }
}
{
  const g = $('grip'),
    t = $('tools');
  let from = null;
  g.onpointerdown = (e) => {
    if (e.button) return;
    g.setPointerCapture(e.pointerId);
    from = [e.clientX - t.offsetLeft, e.clientY - t.offsetTop];
    t.classList.add('held');
  }; // 붙잡아 두어 게임 위를 지나도 놓치지 않는다
  g.onpointermove = (e) => {
    if (from) moveTools(e.clientX - from[0], e.clientY - from[1]);
  };
  g.onpointerup = g.onpointercancel = () => {
    if (!from) return;
    from = null;
    t.classList.remove('held');
    if (spot) moveTools(t.offsetLeft, t.offsetTop, true);
  };
  g.ondblclick = () => moveTools(0, 0, true);
  g.onkeydown = (e) => {
    const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (e.key === 'Home') moveTools(0, 0, true);
    else if (d) moveTools(t.offsetLeft + d[0], t.offsetTop + d[1], true);
    else return;
    e.preventDefault();
  };
}
