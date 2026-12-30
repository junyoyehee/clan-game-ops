// 맵 제작기. 옆 판에서 색감, 나무, 지붕을 고치고, 위에서 본 전체 그림에서 건물과 물길을 끌어 옮긴다. 두 곳과 게임은 같은 맵 파일을 본다
import { SEASON } from '/gm.mjs';
import { PLAZA, POND, TREE, atOf, checkMap, flowOf, handMap, moveBit, moveTo, paintRoof, startMap } from '/maps.mjs';
import { able, bits, dropBit, forgetPics, itemBox, patchBox, picOf, pickBit, putAt, thing } from './map-bits.js';
import { $, btn, field, fold, h, options, say } from './dom.js';
import { fit, run, toGame } from './game.js';
import { S } from './store.js';

const NS = 'http://www.w3.org/2000/svg',
  FAR = 125, // 땅은 가로보다 앞뒤가 짧게 셈한다. 게임의 땅과 같은 비율이다
  WIDE = 210;
let tool = 'place',
  picked = null,
  hold = null, // 끌거나 보내는 동안의 맵
  later = 0,
  shown = '',
  told = null;
export const kit = () => S.maps,
  doc = () => hold ?? S.gm?.map ?? null;
const home = () => kit().bases.find((b) => b.id === doc().base),
  place = (k) => kit().places.find((p) => p.k === k),
  bad = () => checkMap(doc(), kit(), startMap(home())),
  copy = (x) => JSON.parse(JSON.stringify(x)),
  r3 = (x) => Math.round(x * 1000) / 1000;
export const mapOpen = () => S.tab === 'game' && S.panel === 'map' && !!S.gm?.map && !!kit();
/** 끌어 옮긴 것이 아직 가는 중이면 다 넣은 뒤에 되돌린다 */
export const settle = () => hold && edit(hold, '조금 옮겼다');
export async function edit(map, done) {
  clearTimeout(later);
  hold = map;
  if (JSON.stringify(map) !== JSON.stringify(S.gm.map)) await run({ type: 'map_edit', map }, done);
  if (hold === map) hold = null;
  drawMap(true);
}
export const change = (f, done) => {
  const d = copy(doc());
  edit(f(d) ?? d, done);
};
const moveIt = (k, at) =>
  edit(moveTo(doc(), place(k), at), at ? `${place(k).name} 자리를 옮겼다` : `${place(k).name}: 처음 자리로`);
export function pickPlace(k) {
  picked = k;
  tool = 'place';
  drawMap(true);
}
/** 게임 화면에서 건물을 잡아 끌었을 때 */
export function heardSpot({ k, at }) {
  if (!mapOpen()) return;
  const [kind, i] = k.split(':');
  if (tool === 'item' || tool === 'patch') {
    if (!k) return putAt(tool, at);
    if (kind !== tool || !doc()[`${tool === 'item' ? 'items' : 'patches'}`]?.[+i]) return;
    bits.sel = +i;
    return at ? edit(moveBit(doc(), tool, +i, at), '옮겼다') : drawMap(true);
  }
  if (!place(k)) return;
  picked = k;
  tool = 'place';
  if (at) moveIt(k, at);
  else drawMap(true);
}
// ── 옆 판 ──
export const mapPanel = () => [h('div', { id: 'mapbox' })];
function shelf() {
  const l = S.gm.maps ?? [];
  return [
    h('h3', {}, '모아 둔 맵'),
    l.length
      ? h(
          'ul',
          { id: 'mapshelf' },
          l.map((m) =>
            h(
              'li',
              { class: 'row' },
              h(
                'span',
                { style: 'flex:1' },
                m.name,
                h('small', {}, ` ${kit().bases.find((b) => b.id === m.base)?.name ?? ''}`),
              ),
              btn('열기', () => run({ type: 'map_load', id: m.id }, `${m.name} 맵을 열었다`)),
              m.old
                ? btn('앞의 판', () => run({ type: 'map_load', id: m.id, old: 0 }, `${m.name}: 바로 앞의 판을 열었다`))
                : null,
              btn(
                '지우기',
                (e) => {
                  if (e.target.dataset.sure) run({ type: 'map_drop', id: m.id }, `${m.name} 맵을 지웠다`);
                  else {
                    e.target.dataset.sure = 1;
                    e.target.textContent = '정말 지우기';
                  }
                },
                { 'aria-label': `${m.name} 지우기` },
              ),
            ),
          ),
        )
      : h('p', { class: 'dim' }, '아직 없다. 만들던 맵을 「저장」하면 여기에 모인다.'),
  ];
}
const opener = () =>
  h('input', {
    id: 'mapfile',
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let map;
      try {
        map = JSON.parse(await f.text());
      } catch {
        return say('읽을 수 없는 파일이다');
      }
      run({ type: 'map_file', map }, `${f.name} 파일을 열었다`);
    },
  });
function startPanel() {
  return [
    h('h2', {}, '맵 만들기'),
    h('p', { class: 'dim' }, '있는 땅의 사본에서 시작한다. 시험 마을에만 보이고, 게임의 땅은 그대로이다.'),
    h('h3', {}, '새 맵 (어느 땅의 사본으로)'),
    h(
      'div',
      { class: 'chips three' },
      kit().bases.map((b) =>
        btn(b.name, () => run({ type: 'map_open', base: b.id }, `${b.name}의 사본을 열었다`), { 'data-base': b.id }),
      ),
    ),
    ...shelf(),
    h(
      'div',
      { class: 'row' },
      btn('맵 파일 열기', () => $('mapfile').click()),
    ),
    opener(),
  ];
}
export const pickColor = (id, label, value, f) =>
  h(
    'label',
    { class: 'swatch' },
    h('input', { type: 'color', id, value, onchange: (e) => f(e.target.value) }),
    h('span', {}, label),
  );
const SKY = ['하늘 위', '하늘 아래', '가까운 땅', '먼 땅'],
  WATER = ['물가', '얕은 물', '물', '깊은 물'];
function colors(d) {
  const q = S.gm.look?.season ?? 0,
    s = d.season[q];
  return fold(
    '색감',
    h(
      'div',
      { class: 'chips' },
      SEASON.map((n, i) =>
        btn(n, () => run({ type: 'season', to: i }, `철: ${n}`), { 'aria-pressed': String(i === q), 'data-mapsn': i }),
      ),
    ),
    h('p', { class: 'dim' }, '철을 누르면 게임도 그 철이 된다. 색은 철마다 따로 정한다.'),
    h('h4', {}, '하늘과 땅'),
    h(
      'div',
      { class: 'swatches' },
      SKY.map((n, i) => pickColor(`csky${i}`, n, s.sky[i], (c) => change((x) => void (x.season[q].sky[i] = c), n))),
      pickColor('cpath', '길', s.path, (c) => change((x) => void (x.season[q].path = c), '길')),
    ),
    h('h4', {}, '물'),
    h(
      'div',
      { class: 'swatches' },
      WATER.map((n, i) =>
        pickColor(`cwater${i}`, n, s.water[i], (c) => change((x) => void (x.season[q].water[i] = c), n)),
      ),
    ),
    field(
      '다른 땅의 색 입히기 (사철 모두)',
      h(
        'select',
        {
          id: 'cpalette',
          onchange: (e) => {
            const b = kit().bases.find((x) => x.id === e.target.value);
            if (b) change((x) => void (x.season = copy(b.season)), `${b.name}의 색을 입혔다`);
          },
        },
        options({ '': '고르기', ...Object.fromEntries(kit().bases.map((b) => [b.id, b.name])) }, ''),
      ),
    ),
    h(
      'div',
      { class: 'row', style: 'margin-top:8px' },
      btn(
        '이 철의 색을 사철에',
        () => change((x) => void (x.season = SEASON.map(() => copy(s))), '사철에 같은 색을 넣었다'),
        { id: 'csame' },
      ),
    ),
  );
}
function placeBox(d) {
  const l = kit().places,
    p = place(picked),
    at = p && atOf(d, p),
    num = (id, i, label, min, max) =>
      field(
        label,
        h('input', {
          id,
          type: 'number',
          min,
          max,
          step: 0.005,
          value: at[i],
          onchange: (e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) moveIt(p.k, i ? [at[0], v] : [v, at[1]]);
          },
        }),
      );
  return [
    field(
      '고른 것',
      h(
        'select',
        { id: 'mpick', onchange: (e) => pickPlace(e.target.value || null) },
        options(
          { '': '전체 그림에서 누르거나 여기서 고른다', ...Object.fromEntries(l.map((x) => [x.k, x.name])) },
          picked ?? '',
        ),
      ),
    ),
    p
      ? h(
          'div',
          { class: 'pair' },
          num('mx', 0, '옆 (0 왼쪽 ~ 1)', 0, 1),
          num('mv', 1, '앞뒤 (-1.3 뒤 ~ 1 앞)', -1.3, 1),
        )
      : h('p', { class: 'dim' }, '게임 화면에서 건물을 바로 끌어도 된다.'),
    p
      ? h(
          'div',
          { class: 'row', style: 'margin-top:8px' },
          btn('처음 자리로', () => moveIt(p.k, home().move[p.k] ?? null), { id: 'mback' }),
          h('small', {}, '화살표로 조금씩 옮긴다'),
        )
      : null,
  ];
}
export const slider = (id, label, value, min, max, step, f) => {
  const o = h('output', {}, String(value));
  return h(
    'label',
    { class: 'field' },
    h('span', {}, label, o),
    h('input', {
      id,
      type: 'range',
      min,
      max,
      step,
      value,
      oninput: (e) => (o.textContent = e.target.value),
      onchange: (e) => f(Number(e.target.value)),
    }),
  );
};
function riverBox(d) {
  const mean = (l) => l.reduce((n, q) => n + q[1], 0) / l.length,
    base = home().river,
    k = Math.round((mean(d.river.wide) / mean(base.wide)) * 20) / 20;
  return [
    h('p', { class: 'dim' }, '전체 그림에서 물길의 점을 끌어 굽힌다. 뱃나루와 물레방아는 물을 따라간다.'),
    slider('rwide', '물의 너비 (처음 땅의 몇 배)', k, 0.4, 1.8, 0.05, (v) =>
      change(
        (x) => void (x.river.wide = base.wide.map((q) => [q[0], r3(Math.max(0.2, Math.min(4, q[1] * v)))])),
        '물의 너비를 바꾸었다',
      ),
    ),
    slider('rbank', '물가의 너비', d.river.bank, 0, 120, 2, (v) =>
      change((x) => void (x.river.bank = v), '물가의 너비를 바꾸었다'),
    ),
    h(
      'div',
      { class: 'row', style: 'margin-top:8px' },
      btn('물길을 처음대로', () => change((x) => void (x.river = copy(base)), '물길을 처음대로 돌렸다'), {
        id: 'rback',
      }),
    ),
  ];
}
const trees = (d) =>
  fold(
    '나무',
    ...(d.trees
      ? [
          h('p', { class: 'dim' }, '숲은 이 일곱 자리를 차례로 써서 이룬다. 같은 나무를 여러 번 고르면 많아진다.'),
          h(
            'div',
            { class: 'pair' },
            d.trees.map((t, i) =>
              h(
                'select',
                {
                  id: `tree${i}`,
                  'aria-label': `나무 ${i + 1}`,
                  onchange: (e) => change((x) => void (x.trees[i] = e.target.value), '나무를 바꾸었다'),
                },
                options({ ...kit().woods, ...TREE }, t),
              ),
            ),
          ),
        ]
      : [
          h('p', { class: 'dim' }, '이 땅의 숲은 게임이 여러 나무를 섞어 심는다.'),
          btn(
            '직접 고르기',
            () => change((x) => void (x.trees = Object.keys(TREE).slice(0, 7)), '나무를 직접 고른다'),
            { id: 'treeown' },
          ),
        ]),
  );
function roofs(d) {
  const from = Object.keys(kit().roofs).find((c) => kit().roofs[c] === 0);
  if (!from) return null;
  return fold(
    '지붕',
    h(
      'div',
      { class: 'swatches' },
      pickColor('croof', '지붕', d.roof[from] ?? from, (c) =>
        change((x) => paintRoof(x, kit().roofs, c), '지붕을 칠했다'),
      ),
    ),
    h('p', { class: 'dim' }, '밝은 면을 고르면 그늘과 처마의 색은 저절로 맞춘다.'),
    h(
      'div',
      { class: 'row' },
      btn('지붕을 처음대로', () => change((x) => void (x.roof = copy(home().roof)), '지붕을 처음대로 돌렸다')),
    ),
  );
}
function takeFile() {
  const a = h('a', {
    href: URL.createObjectURL(new Blob([JSON.stringify(doc(), null, 1) + '\n'], { type: 'application/json' })),
    download: `${doc().id}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say(`${doc().id}.json 파일로 받았다`);
}
async function takeText() {
  const x = handMap(doc(), startMap(home()), bad(), S.st.commit);
  try {
    await navigator.clipboard.writeText(`${x.title}\n\n${x.body}`);
    say('넘길 글을 복사했다. 개발팀에 준다');
  } catch {
    say('복사하지 못했다. 이 브라우저가 막았다');
  }
}
function editPanel() {
  const d = doc(),
    l = bad();
  return [
    h('h2', {}, d.name),
    h('p', { class: 'dim' }, `${home().name}에서 시작한 맵. 고치는 대로 시험 마을에 입혀진다.`),
    h(
      'div',
      { class: 'row' },
      btn('저장', () => run({ type: 'map_save' }, `${d.name} 맵을 저장했다`), { id: 'mapsave', class: 'main' }),
      btn('넘길 글 복사', takeText, { id: 'maphand' }),
      S.st.page ? null : btn('파일로 받기', takeFile, { id: 'mapget' }),
      btn('닫기', () => run({ type: 'map_close' }, '맵을 닫고 처음 모습으로 돌아왔다'), { id: 'mapclose' }),
    ),
    h('h3', {}, `살필 것 ${l.length}`),
    l.length
      ? h(
          'ul',
          { id: 'mapbad' },
          l.slice(0, 8).map((x) =>
            h(
              'li',
              { class: 'row' },
              h('span', { class: 'no', style: 'flex:1' }, `${x.name}: ${x.why}`),
              btn('보기', () => {
                if (!x.k.startsWith('item:')) return pickPlace(x.k);
                tool = 'item';
                pickBit(+x.k.slice(5));
              }),
            ),
          ),
        )
      : h('p', { class: 'ok', id: 'mapok' }, '✓ 겹치거나 벗어난 것이 없다'),
    l.length > 8 ? h('p', { class: 'dim' }, `그 밖에 ${l.length - 8}곳`) : null,
    h('h3', {}, '만들기'),
    h(
      'div',
      { class: 'chips two' },
      [
        ['place', '건물'],
        ['river', '물길'],
        ['item', '물건'],
        ['patch', '땅 칠하기'],
      ].map(([k, n]) =>
        btn(
          n,
          () => {
            tool = k;
            bits.sel = null;
            drawMap(true);
          },
          { 'aria-pressed': String(tool === k), 'data-maptool': k },
        ),
      ),
    ),
    ...(tool === 'place'
      ? placeBox(d)
      : tool === 'river'
        ? riverBox(d)
        : !able()
          ? [
              h(
                'p',
                { class: 'dim', id: 'bitno' },
                '지금 게임은 물건과 칠한 땅을 아직 그리지 못한다. 게임의 새 판이 들어오면 저절로 열린다.',
              ),
            ]
          : tool === 'item'
            ? itemBox()
            : patchBox()),
    colors(d),
    trees(d),
    roofs(d),
    fold(
      '이름과 소개',
      field(
        '맵 이름',
        h('input', {
          id: 'mapname',
          value: d.name,
          maxLength: 12,
          onchange: (e) => change((x) => void (x.name = e.target.value.trim()), '이름을 바꾸었다'),
        }),
      ),
      field(
        '한 줄 소개',
        h('input', {
          id: 'mapsay',
          value: d.say,
          maxLength: 60,
          onchange: (e) => change((x) => void (x.say = e.target.value.trim()), '소개를 바꾸었다'),
        }),
      ),
      h(
        'div',
        { class: 'row', style: 'margin-top:8px' },
        btn('좌우 뒤집기', () => change((x) => void (x.flip = !x.flip), '좌우를 뒤집었다'), {
          id: 'mapflip',
          'aria-pressed': String(d.flip),
        }),
      ),
    ),
    fold('모아 둔 맵', ...shelf().slice(1)),
  ];
}
// ── 위에서 본 전체 그림 ──
const svg = (tag, props = {}, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) if (v != null) e.setAttribute(k, v);
  e.append(...kids.flat().filter((x) => x != null));
  return e;
};
const px = (d, x) => (d.flip ? 1 - x : x) * WIDE,
  spotOf = (d, e) => {
    const s = $('mapsvg'),
      m = s.getScreenCTM().inverse(),
      q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return [d.flip ? 1 - q.x / WIDE : q.x / WIDE, q.y / FAR];
  };
function picture() {
  const d = doc(),
    q = S.gm.look?.season ?? 0,
    s = d.season[q],
    f = flowOf(d, kit().ground.thick),
    { plaza, field: fr } = kit().ground,
    faulty = new Set(bad().map((x) => x.k)),
    line = (l) => l.map(([x, v]) => `${px(d, x).toFixed(1)} ${(v * FAR).toFixed(1)}`).join('L'),
    band = (k, more = 0) => {
      const w = (v) => (f.wide(v) * k) / 2 + more;
      return `M${line(f.pts.map(([x, v]) => [x - w(v), v]))}L${line(f.pts.map(([x, v]) => [x + w(v), v]).reverse())}Z`;
    },
    round = ([x, v], r, props) =>
      svg('ellipse', { cx: px(d, x), cy: v * FAR, rx: r[0] * WIDE, ry: r[1] * FAR, ...props });
  const at = (k) => atOf(d, place(k)),
    has = (k) => !!place(k);
  const g = [
    svg('rect', { x: 0, y: -1.36 * FAR, width: WIDE, height: 2.42 * FAR, fill: s.sky[2] }),
    svg('rect', { x: 0, y: -1.36 * FAR, width: WIDE, height: 1.3 * FAR, fill: s.sky[3], opacity: 0.45 }),
    svg('path', { d: band(1, d.river.bank / 4200), fill: s.water[0] }),
    svg('path', { d: band(1), fill: s.water[1] }),
    svg('path', { d: band(0.75), fill: s.water[2] }),
    has('pond') && round(at('pond'), POND, { fill: s.water[2], stroke: s.water[0], 'stroke-width': 2 }),
    round(plaza, PLAZA, { fill: s.path, opacity: 0.55 }),
    svg('text', { x: px(d, plaza[0]), y: plaza[1] * FAR + 2, class: 'mnote' }, '비워 두는 가운데'),
    has('field') &&
      svg('rect', {
        x: px(d, at('field')[0]) - fr[0] * WIDE,
        y: (at('field')[1] - fr[1]) * FAR,
        width: fr[0] * WIDE * 2,
        height: fr[1] * FAR * 2,
        rx: 2,
        fill: '#8a5a34',
        opacity: 0.6,
      }),
  ].filter(Boolean);
  const under = (d.patches ?? []).map((p, i) => {
    const props = {
      fill: p.color[q],
      class: `mbit${tool === 'patch' ? '' : ' off'}${tool === 'patch' && bits.sel === i ? ' on' : ''}`,
      'data-patch': i,
      ...(tool === 'patch'
        ? { tabindex: 0, role: 'button', 'aria-label': `${able()?.patches[p.shape] ?? '칠한 땅'} ${i + 1}` }
        : {}),
    };
    return p.shape === 'field'
      ? svg('rect', {
          x: px(d, p.at[0]) - p.r[0] * WIDE,
          y: (p.at[1] - p.r[1]) * FAR,
          width: p.r[0] * WIDE * 2,
          height: p.r[1] * FAR * 2,
          rx: 2,
          ...props,
        })
      : round(p.at, p.r, props);
  });
  g.splice(5, 0, ...under);
  if (able())
    (d.items ?? [])
      .map((it, i) => ({ it, i }))
      .sort((a, b) => a.it.at[1] - b.it.at[1])
      .forEach(({ it, i }) => {
        const x = thing(it.k);
        if (!x) return;
        const n = x.box * WIDE * (it.z ?? 1),
          on = tool === 'item' && bits.sel === i;
        g.push(
          svg(
            'g',
            {
              transform: `translate(${px(d, it.at[0]).toFixed(1)} ${(it.at[1] * FAR).toFixed(1)})`,
              class: `mbit${tool === 'item' ? '' : ' off'}${on ? ' on' : ''}`,
              'data-item': i,
              ...(tool === 'item' ? { tabindex: 0, role: 'button', 'aria-label': `${x.name} ${i + 1}` } : {}),
            },
            on ? svg('ellipse', { rx: n * 0.45, ry: 2.5 }) : null,
            svg('image', {
              href: picOf(it.k),
              x: -n / 2,
              y: -n * 0.92,
              width: n,
              height: n,
              transform: !!it.flip !== !!d.flip ? 'scale(-1 1)' : null,
            }),
          ),
        );
      });
  if (tool === 'river')
    d.river.course.forEach(([x, v], i) => {
      if (v < -1.34 || v > 1.04) return;
      g.push(
        svg('circle', {
          cx: px(d, x),
          cy: v * FAR,
          r: 4,
          class: 'mdot',
          'data-river': i,
          tabindex: 0,
          role: 'button',
          'aria-label': `물길의 점 ${i + 1}`,
        }),
      );
    });
  const spots = kit()
    .places.slice()
    .sort((a, b) => (a.k === picked) - (b.k === picked));
  for (const p of spots) {
    const [x, v] = atOf(d, p),
      n = p.name.length * 5.4 + 5;
    g.push(
      svg(
        'g',
        {
          transform: `translate(${Math.max(n / 2, Math.min(WIDE - n / 2, px(d, x))).toFixed(1)} ${(v * FAR).toFixed(1)})`,
          class: `mplace${p.k === picked ? ' on' : ''}${faulty.has(p.k) ? ' bad' : ''}${tool === 'place' ? '' : ' off'}`,
          'data-place': p.k,
          tabindex: tool === 'place' ? 0 : null,
          role: 'button',
          'aria-label': `${p.name}${faulty.has(p.k) ? ', 살필 것 있음' : ''}`,
        },
        svg('rect', { x: -n / 2, y: -4.6, width: n, height: 9.2, rx: 2.5 }),
        svg('text', { y: 2 }, `${faulty.has(p.k) ? '!' : ''}${p.name}`),
      ),
    );
  }
  return g;
}
const pin = (w) => {
  const k = ['place', 'river', 'item', 'patch'].find((x) => w[x] != null);
  return k && `[data-${k}="${w[k]}"]`;
};
// 새로 그려도 고른 이름표의 초점은 지킨다
function draws() {
  const s = $('mapsvg');
  if (!s) return;
  const had = s.contains(document.activeElement) && pin(document.activeElement.dataset);
  s.replaceChildren(
    svg('clipPath', { id: 'mapclip' }, svg('rect', { x: 0, y: -1.34 * FAR, width: WIDE, height: 2.38 * FAR })),
    svg('g', { 'clip-path': 'url(#mapclip)' }, ...picture()),
  );
  if (had) s.querySelector(had)?.focus();
}
/** 끌거나 화살표를 눌러 옮긴 맵 */
function shifted(d, what, to) {
  if (what.place) return moveTo(d, place(what.place), to);
  if (what.item) return moveBit(d, 'item', +what.item, to);
  if (what.patch) return moveBit(d, 'patch', +what.patch, to);
  const x = copy(d),
    l = x.river.course,
    i = +what.river,
    end = i === 0 || i === l.length - 1;
  l[i] = [
    r3(Math.max(0.05, Math.min(0.95, to[0]))),
    end ? l[i][1] : r3(Math.max(l[i - 1][1] + 0.04, Math.min(l[i + 1][1] - 0.04, to[1]))),
  ];
  return x;
}
function sheet() {
  const s = svg('svg', {
    id: 'mapsvg',
    viewBox: `0 ${-1.34 * FAR} ${WIDE} ${2.38 * FAR}`,
    role: 'group',
    'aria-label': '위에서 본 맵',
  });
  let drag = null;
  const what = (e) => e.target.closest('[data-place],[data-river],[data-item],[data-patch]')?.dataset,
    whereIs = (d, w) =>
      w.place
        ? atOf(d, place(w.place))
        : w.item
          ? d.items[+w.item].at
          : w.patch
            ? d.patches[+w.patch].at
            : d.river.course[+w.river],
    choose = (w) => {
      if (w.place) picked = w.place;
      else if (w.item || w.patch) bits.sel = +(w.item ?? w.patch);
    };
  s.onpointerdown = (e) => {
    const w = what(e);
    if (!w && !e.button && able() && (tool === 'item' || tool === 'patch')) {
      const at = spotOf(doc(), e);
      if (at[0] >= 0 && at[0] <= 1 && at[1] >= -1.3 && at[1] <= 1) putAt(tool, at);
      return;
    }
    if (!w || e.button) return;
    e.preventDefault();
    s.setPointerCapture(e.pointerId);
    const d = doc(),
      p = spotOf(d, e),
      at = whereIs(d, w);
    drag = { w: { ...w }, d, off: [at[0] - p[0], at[1] - p[1]], x: e.clientX, y: e.clientY, far: false };
    choose(w);
    draws();
  };
  s.onpointermove = (e) => {
    if (!drag) return;
    drag.far ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 3;
    if (!drag.far) return;
    const p = spotOf(drag.d, e);
    hold = shifted(drag.d, drag.w, [p[0] + drag.off[0], p[1] + drag.off[1]]);
    draws();
  };
  s.onpointerup = () => {
    if (!drag) return;
    const { far, w } = drag,
      to = hold;
    drag = null;
    if (far && to) edit(to, w.place ? `${place(w.place).name} 자리를 옮겼다` : w.river ? '물길을 굽혔다' : '옮겼다');
    else drawMap(true);
  };
  s.onpointercancel = () => {
    drag = hold = null;
    draws();
  };
  s.onkeydown = (e) => {
    const w = what(e),
      to = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!w) return;
    if (e.key === 'Enter' && w.place) return pickPlace(w.place);
    if (e.key === 'Enter' && (w.item || w.patch)) return pickBit(+(w.item ?? w.patch));
    if ((e.key === 'Delete' || e.key === 'Backspace') && (w.item || w.patch)) {
      e.preventDefault();
      choose(w);
      return dropBit(tool);
    }
    if (!to) return;
    e.preventDefault();
    const d = doc(),
      at = whereIs(d, w),
      n = e.shiftKey ? 0.03 : 0.006;
    choose(w);
    const k = pin(w);
    hold = shifted(d, w, [at[0] + to[0] * n * (d.flip ? -1 : 1), at[1] + to[1] * n]);
    draws();
    s.querySelector(k)?.focus();
    // 여러 번 누른 것은 한 번에 보낸다
    clearTimeout(later);
    later = setTimeout(() => hold && edit(hold, '조금 옮겼다'), 350);
  };
  return h('section', { id: 'mapview', 'aria-label': '전체 그림' }, s);
}
// ── 그리기. 바뀐 것이 있을 때만 새로 그리고, 적던 칸의 초점은 지킨다 ──
export function drawMap(force) {
  const open = mapOpen(),
    small = innerWidth <= 760;
  document.body.classList.toggle('mapping', open && !small);
  const mode = `${open}${tool}`;
  if (S.ready && told !== mode) {
    told = mode;
    toGame({ type: 'mapping', on: open, tool });
  }
  if (!open) $('mapview')?.remove();
  const box = $('mapbox');
  if (!box || S.tab !== 'game') return fit();
  if (!kit()) {
    box.replaceChildren(
      h(
        'p',
        { class: 'dim' },
        S.ready
          ? '이 판의 게임에는 맵을 입힐 길이 없다.'
          : S.off
            ? '게임을 꺼 두었다. 켜면 나온다.'
            : '게임이 뜨는 중이다.',
      ),
    );
    return fit();
  }
  if (picked && !place(picked)) picked = null;
  if (open && bits.sel != null && !doc()[tool === 'item' ? 'items' : 'patches']?.[bits.sel]) bits.sel = null;
  const key = JSON.stringify([S.gm?.map, S.gm?.maps, S.gm?.look?.season, open, small]);
  if (!force && key === shown && box.children.length) return fit();
  shown = key;
  const at = document.activeElement?.closest?.('#mapbox') ? document.activeElement.id : '';
  box.replaceChildren(...(open ? editPanel() : startPanel()).filter(Boolean));
  if (at) $(at)?.focus();
  if (open) {
    const v = $('mapview') ?? sheet();
    if (small) box.children[1].after(v);
    else if (v.parentNode !== $('bench')) $('bench').append(v);
    draws();
  }
  fit();
}
/** 게임이 새로 뜨면 끌기를 다시 켠다 */
export const forgetMap = () => {
  told = null;
  forgetPics();
};
new ResizeObserver(() => mapOpen() && drawMap()).observe($('bench')); // 창이나 오른쪽 판의 폭이 바뀌면 다시 맞춘다
