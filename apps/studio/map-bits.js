// 맵 제작기의 물건 놓기와 땅 칠하기. 놓을 그림과 한도는 게임이 준다
import { SEASON } from '/gm.mjs';
import { addItem, addPatch, scatter } from '/maps.mjs';
import { btn, field, h, options } from './dom.js';
import { change, doc, drawMap, edit, kit, pickColor, slider } from './map.js';
import { S } from './store.js';

/** 고른 것. sel은 놓인 물건이나 칠한 땅의 차례, brush는 놓을 그림 */
export const bits = { sel: null, brush: '', tab: 'tree', shape: 'field', many: false, n: 6, spread: 0.08 };
const pics = new Map();
export const able = () => kit()?.bits ?? null,
  thing = (k) => able()?.things.find((x) => x.k === k),
  listOf = (tool) => doc()?.[tool === 'item' ? 'items' : 'patches'] ?? [];
/** 그림 하나를 주소로. 고장의 빛깔 정의를 함께 싼다 */
export function picOf(k) {
  if (!pics.has(k)) {
    const x = thing(k);
    pics.set(
      k,
      `data:image/svg+xml,${encodeURIComponent(x.pic.replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" ').replace('>', `>${able().defs[x.land] ?? ''}`))}`,
    );
  }
  return pics.get(k);
}
export const forgetPics = () => {
  pics.clear();
  bits.sel = null;
};
const full = (tool) => listOf(tool).length >= able().most[tool === 'item' ? 'items' : 'patches'];
/** 빈 곳을 눌렀을 때. 고른 그림을 놓거나 땅을 칠한다 */
export function putAt(tool, at) {
  const d = doc();
  if (tool === 'item') {
    if (!bits.brush || full(tool)) return pickBit(null);
    const x = thing(bits.brush);
    if (bits.many) {
      const to = scatter(d, kit(), { k: bits.brush, at, n: bits.n, spread: bits.spread, most: able().most.items });
      bits.sel = null;
      return edit(to, `${x.name} ${to.items.length - listOf(tool).length}개를 흩뿌렸다`);
    }
    bits.sel = listOf(tool).length;
    return edit(addItem(d, { k: bits.brush, at }), `${x.name} 놓기`);
  }
  if (full(tool)) return pickBit(null);
  bits.sel = listOf(tool).length;
  return edit(
    addPatch(d, { shape: bits.shape, at, color: able().colors[bits.shape] }),
    `${able().patches[bits.shape]} 칠하기`,
  );
}
export function pickBit(i) {
  bits.sel = i;
  drawMap(true);
}
export function dropBit(tool) {
  const i = bits.sel;
  if (i == null) return;
  bits.sel = null;
  change((x) => void (tool === 'item' ? x.items : x.patches).splice(i, 1), '치웠다');
}
const redo = (f) => () => {
    f();
    drawMap(true);
  },
  clear = (tool) =>
    btn(
      '모두 치우기',
      (e) => {
        if (!e.target.dataset.sure) {
          e.target.dataset.sure = 1;
          e.target.textContent = '정말 모두 치우기';
          return;
        }
        bits.sel = null;
        change((x) => void (x[tool === 'item' ? 'items' : 'patches'] = []), '모두 치웠다');
      },
      { id: 'bitclear', disabled: !listOf(tool).length },
    );
export function itemBox() {
  const a = able(),
    l = listOf('item'),
    q = l[bits.sel];
  return [
    h(
      'p',
      { class: 'dim', id: 'bitcount' },
      `그림을 고르고 전체 그림이나 게임의 빈 곳을 누른다. ${l.length}/${a.most.items}개`,
    ),
    q ? itemSel(q) : null,
    h(
      'div',
      { class: 'chips three' },
      a.tabs.map(([k, n]) =>
        btn(
          n,
          redo(() => (bits.tab = k)),
          { 'aria-pressed': String(k === bits.tab), 'data-bittab': k },
        ),
      ),
    ),
    h(
      'div',
      { id: 'bitpics' },
      a.things
        .filter((x) => x.tab === bits.tab)
        .map((x) =>
          h(
            'button',
            {
              type: 'button',
              title: x.name,
              'data-thing': x.k,
              'aria-pressed': String(bits.brush === x.k),
              onclick: redo(() => {
                bits.brush = bits.brush === x.k ? '' : x.k;
                bits.sel = null;
              }),
            },
            h('img', { src: picOf(x.k), alt: '' }),
            h('span', {}, x.name),
          ),
        ),
    ),
    h(
      'div',
      { class: 'chips two', style: 'margin-top:8px' },
      btn(
        '하나씩',
        redo(() => (bits.many = false)),
        { 'aria-pressed': String(!bits.many) },
      ),
      btn(
        '흩뿌리기',
        redo(() => (bits.many = true)),
        { 'aria-pressed': String(bits.many), id: 'bitmany' },
      ),
    ),
    bits.many ? slider('bitn', '한 번에 놓을 수', bits.n, 2, 20, 1, (v) => (bits.n = v)) : null,
    bits.many ? slider('bitspread', '퍼지는 넓이', bits.spread, 0.03, 0.25, 0.01, (v) => (bits.spread = v)) : null,
    bits.many ? h('p', { class: 'dim' }, '물, 가운데, 밭, 건물 자리는 저절로 피한다.') : null,
    h('div', { class: 'row', style: 'margin-top:8px' }, clear('item')),
  ];
}
function itemSel(q) {
  const i = bits.sel,
    [a, b] = able().most.z;
  return h(
    'div',
    { id: 'bitsel' },
    h('h4', {}, `고른 물건: ${thing(q.k)?.name ?? q.k}`),
    slider('bitz', '크기', q.z ?? 1, a, b, 0.05, (v) => change((x) => void (x.items[i].z = v), '크기를 바꾸었다')),
    h(
      'div',
      { class: 'row', style: 'margin-top:8px' },
      btn('뒤집기', () => change((x) => void (x.items[i].flip = !x.items[i].flip), '물건을 뒤집었다')),
      btn('치우기', () => dropBit('item'), { id: 'bitdrop' }),
    ),
  );
}
export function patchBox() {
  const a = able(),
    l = listOf('patch'),
    i = bits.sel,
    q = l[i],
    sn = S.gm.look?.season ?? 0,
    size = (id, n, label) =>
      slider(id, label, q.r[n], 0.02, 0.4, 0.01, (v) => change((x) => void (x.patches[i].r[n] = v), '크기를 바꾸었다'));
  return [
    h('p', { class: 'dim', id: 'bitcount' }, `종류를 고르고 빈 곳을 누르면 칠해진다. ${l.length}/${a.most.patches}곳`),
    h(
      'div',
      { class: 'chips three' },
      Object.entries(a.patches).map(([k, n]) =>
        btn(
          n,
          redo(() => {
            bits.shape = k;
            bits.sel = null;
          }),
          { 'aria-pressed': String(k === bits.shape), 'data-shape': k },
        ),
      ),
    ),
    ...(q
      ? [
          h('h4', {}, `고른 땅: ${a.patches[q.shape]}`),
          size('bitw', 0, '가로'),
          size('bith', 1, '세로'),
          field(
            '종류 바꾸기',
            h(
              'select',
              {
                id: 'bitshape',
                onchange: (e) =>
                  change(
                    (x) =>
                      void Object.assign(x.patches[i], { shape: e.target.value, color: [...a.colors[e.target.value]] }),
                    '종류를 바꾸었다',
                  ),
              },
              options(a.patches, q.shape),
            ),
          ),
          h(
            'div',
            { class: 'swatches', style: 'margin-top:8px' },
            SEASON.map((n, k) =>
              pickColor(`bitc${k}`, k === sn ? `${n} (지금)` : n, q.color[k], (c) =>
                change((x) => void (x.patches[i].color[k] = c), `${n}의 색을 바꾸었다`),
              ),
            ),
          ),
        ]
      : []),
    h(
      'div',
      { class: 'row', style: 'margin-top:8px' },
      q ? btn('치우기', () => dropBit('patch'), { id: 'bitdrop' }) : null,
      clear('patch'),
    ),
  ];
}
