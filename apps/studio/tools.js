// 왼쪽 도구 막대: 그림과 옮기기
import { $, h, kept } from './dom.js';
import { fit } from './game.js';
import { icon } from './icons.js';

const ICON = {
  gm: 'zap',
  event: 'party-popper',
  news: 'megaphone',
  tune: 'sliders-horizontal',
  sky: 'cloud-sun',
  gift: 'gift',
  note: 'message-square',
  call: 'bell',
  map: 'map',
  camera: 'camera',
  wide: 'monitor',
  tall: 'smartphone',
  hide: 'eye-off',
  show: 'eye',
};
// 단추에 적힌 글은 이름이 되고 그림이 앞에 선다. 좁은 화면에서는 이름도 작게 보인다
export function face(b, k, name) {
  b.replaceChildren(icon(ICON[k]), h('span', {}, name.replace(/ \(.*/, '')));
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
