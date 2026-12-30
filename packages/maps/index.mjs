// 맵 파일 한 장의 규칙. 화면과 서버가 함께 쓴다. 자리는 모두 비율이다: 옆 0~1, 앞뒤 -1.3~1(물길은 -2.7~1.6). 좌우를 뒤집기 전의 값으로 적는다.
export const MAPCMDS = ['map_open', 'map_edit', 'map_close', 'map_save', 'map_load', 'map_drop', 'map_file'];
export const SHELF = 20; // 모아 두는 맵의 수
export const OLDER = 8; // 맵마다 남기는 앞선 판의 수
export const TREE = {
  cherry: '벚나무',
  pine: '소나무',
  maple: '단풍나무',
  birch: '자작나무',
  ginkgo: '은행나무',
  camellia: '동백나무',
  magnolia: '목련',
  fir: '전나무',
  willow: '버드나무',
};
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x),
  num = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b,
  color = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x),
  words = (x, n) => typeof x === 'string' && x.length <= n && !/[\u0000-\u001f<>]/.test(x),
  many = (x, n, f) => Array.isArray(x) && x.length === n && x.every(f),
  spot = (x) => many(x, 2, (v) => Number.isFinite(v)) && num(x[0], 0, 1) && num(x[1], -1.3, 1),
  key = (k) => /^[a-z][a-zA-Z0-9]*$/.test(k) && !['constructor', 'prototype'].includes(k);
const CELLS = [
  'v',
  'id',
  'name',
  'say',
  'base',
  'flip',
  'season',
  'river',
  'trees',
  'far',
  'roof',
  'move',
  'patches',
  'items',
];
export const MOST = { items: 200, patches: 40 };
/** 고칠 것이 없으면 null, 아니면 까닭 */
export function refuseMap(d) {
  if (!obj(d) || d.v !== 1) return '맵 파일이 아니다';
  const odd = Object.keys(d).find((k) => !CELLS.includes(k));
  if (odd) return `맵 파일에 모르는 칸이 있다: ${String(odd).slice(0, 20)}`;
  if (typeof d.id !== 'string' || !/^[a-z][a-z0-9-]{0,30}$/.test(d.id)) return '맵의 번호가 맞지 않는다';
  if (!words(d.name, 12) || !d.name.trim()) return '맵 이름은 한 자에서 열두 자까지이다';
  if (!words(d.say, 60)) return '한 줄 소개는 예순 자까지이다';
  if (typeof d.base !== 'string' || !key(d.base)) return '어느 땅에서 시작했는지 없다';
  if (typeof d.flip !== 'boolean') return '좌우 뒤집기가 맞지 않는다';
  if (
    !many(
      d.season,
      4,
      (q) => obj(q) && Object.keys(q).length === 3 && many(q.sky, 4, color) && many(q.water, 4, color) && color(q.path),
    )
  )
    return '철마다의 색이 맞지 않는다';
  const r = d.river;
  if (
    !obj(r) ||
    !Array.isArray(r.course) ||
    r.course.length < 4 ||
    r.course.length > 24 ||
    !r.course.every((q) => many(q, 2, (v) => Number.isFinite(v)) && num(q[0], 0.05, 0.95) && num(q[1], -2.7, 1.6)) ||
    r.course.some((q, i) => i && q[1] - r.course[i - 1][1] < 0.04)
  )
    return '물길의 점은 위에서 아래로 차례대로 있어야 한다';
  if (r.course[0][1] !== -2.7 || r.course.at(-1)[1] !== 1.6) return '물길은 땅의 위 끝에서 아래 끝까지 이어져야 한다';
  if (
    !Array.isArray(r.wide) ||
    r.wide.length < 1 ||
    r.wide.length > 40 ||
    !r.wide.every((q) => many(q, 2, (v) => Number.isFinite(v)) && num(q[0], -2.7, 1.6) && num(q[1], 0.2, 4))
  )
    return '물의 너비가 맞지 않는다';
  if (!num(r.bank, 0, 120)) return '물가의 너비가 맞지 않는다';
  // null은 그 땅이 알아서 섞어 심는다는 뜻이다
  // 고장마다 새 나무가 생긴다. 여기서는 모양만 보고, 게임에 있는 나무인지는 게임이 살핀다
  const wood = (k) => typeof k === 'string' && k.length <= 20 && key(k);
  if (d.trees !== null && !many(d.trees, 7, wood)) return '모르는 나무가 있다';
  if (d.far !== null && !wood(d.far)) return '모르는 나무가 있다';
  if (!obj(d.roof) || Object.keys(d.roof).length > 40 || !Object.entries(d.roof).every((q) => q.every(color)))
    return '지붕의 색이 맞지 않는다';
  if (!obj(d.move)) return '건물의 자리가 맞지 않는다';
  for (const [k, v] of Object.entries(d.move)) {
    const ok =
      k === 'huts' ? obj(v) && Object.entries(v).every(([i, q]) => /^\d$/.test(i) && spot(q)) : key(k) && spot(v);
    if (!ok) return '건물의 자리가 땅을 벗어났다';
  }
  // 두 칸은 뒤에 생겨 없는 맵도 있다. 게임에 있는 그림인지는 게임이 살핀다
  const { patches: ps = [], items: is = [] } = d,
    only = (q, l) => obj(q) && Object.keys(q).every((k) => l.includes(k));
  if (!Array.isArray(ps) || ps.length > MOST.patches) return `칠한 땅은 ${MOST.patches}곳까지이다`;
  if (!Array.isArray(is) || is.length > MOST.items) return `물건은 ${MOST.items}개까지이다`;
  if (
    !ps.every(
      (q) =>
        only(q, ['shape', 'at', 'r', 'color']) &&
        /^[a-z]{1,12}$/.test(q.shape) &&
        spot(q.at) &&
        many(q.r, 2, (v) => num(v, 0.01, 0.6)) &&
        many(q.color, 4, color),
    )
  )
    return '칠한 땅이 맞지 않는다';
  if (
    !is.every(
      (q) =>
        only(q, ['k', 'at', 'z', 'flip']) &&
        typeof q.k === 'string' &&
        /^[a-z][a-zA-Z0-9-]{0,30}$/.test(q.k) &&
        spot(q.at) &&
        (q.z === undefined || num(q.z, 0.4, 2.5)) &&
        (q.flip === undefined || typeof q.flip === 'boolean'),
    )
  )
    return '놓은 물건이 맞지 않는다';
  return null;
}
const copy = (x) => JSON.parse(JSON.stringify(x)),
  round = (x) => Math.round(x * 1000) / 1000;
/** 지금 있는 땅의 사본으로 새 맵을 연다. base는 게임이 준 땅 하나이다 */
export function startMap(base, taken = []) {
  let n = 1;
  while (taken.includes(`map-${n}`)) n++;
  const { season, river, trees, far, roof, move, flip, patches = [], items = [] } = copy(base);
  return {
    v: 1,
    id: `map-${n}`,
    name: `${base.name} 사본`.slice(0, 12),
    say: '',
    base: base.id,
    flip,
    season,
    river,
    trees,
    far,
    roof,
    move,
    patches,
    items,
  };
}
// ── 자리. 집은 huts0처럼 부른다 ──
const hut = (k) => /^huts(\d)$/.exec(k)?.[1];
/** 그 건물이 지금 선 자리. places는 게임이 준 처음 자리들이다 */
export const atOf = (d, p) => (hut(p.k) ? d.move.huts?.[hut(p.k)] : d.move[p.k]) ?? p.at;
/** 건물을 옮긴 새 맵. at이 없으면 처음 자리로. 함께 다니는 것(with)도 같은 만큼 옮긴다 */
export function moveTo(d, p, at) {
  const to = copy(d),
    was = atOf(d, p),
    set = (k, v) => {
      const i = hut(k);
      if (i == null) {
        if (v) to.move[k] = v;
        else delete to.move[k];
        return;
      }
      const h = { ...(to.move.huts ?? {}) };
      if (v) h[i] = v;
      else delete h[i];
      if (Object.keys(h).length) to.move.huts = h;
      else delete to.move.huts;
    },
    keep = ([x, v]) => [round(Math.max(0, Math.min(1, x))), round(Math.max(-1.3, Math.min(1, v)))];
  set(p.k, at && keep(at));
  for (const q of p.with ?? []) {
    const now = atOf(d, q);
    set(q.k, at && keep([now[0] + at[0] - was[0], now[1] + at[1] - was[1]]));
  }
  return to;
}
// ── 물건과 칠한 땅 ──
const fit = ([x, v]) => [round(Math.max(0, Math.min(1, x))), round(Math.max(-1.3, Math.min(1, v)))];
export const addItem = (d, { k, at, ...more }) => ({
  ...copy(d),
  items: [...copy(d.items ?? []), { k, at: fit(at), ...more }],
});
export const addPatch = (d, { shape, at, color }) => ({
  ...copy(d),
  patches: [...copy(d.patches ?? []), { shape, at: fit(at), r: [0.06, 0.07], color: [...color] }],
});
/** 놓인 물건(item)이나 칠한 땅(patch)을 옮긴 새 맵 */
export function moveBit(d, tool, i, at) {
  const to = copy(d);
  (tool === 'item' ? to.items : to.patches)[i].at = fit(at);
  return to;
}
/** 물건을 두어도 되는 빈 자리인지 */
export function freeAt(d, { places, ground }, p) {
  const f = flowOf(d, ground.thick),
    of = (k) => places.find((x) => x.k === k),
    field = of('field'),
    pond = of('pond');
  return !(
    p[0] < 0.02 ||
    p[0] > 0.98 ||
    p[1] < -1.26 ||
    p[1] > 0.98 ||
    Math.abs(p[0] - f.x(p[1])) < f.wide(p[1]) / 2 + 0.03 ||
    inside(p, ground.plaza, [PLAZA[0] + 0.02, PLAZA[1] + 0.03]) ||
    (field && inside(p, atOf(d, field), ground.field, true)) ||
    (pond && inside(p, atOf(d, pond), POND)) ||
    places.some((q) => !q.flat && inside(p, atOf(d, q), [0.05, 0.07]))
  );
}
/** 한 자리 둘레에 여러 개를 흩뿌린다. 빈 자리에만 서로 떨어뜨려 놓는다 */
export function scatter(d, kit, { k, at, n, spread, most = MOST.items, rnd = Math.random }) {
  const to = copy(d);
  to.items ??= [];
  let left = n;
  for (let i = 0; i < n * 12 && left && to.items.length < most; i++) {
    const a = rnd() * Math.PI * 2,
      r = Math.sqrt(rnd()) * spread,
      p = fit([at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r * 1.6]);
    if (!freeAt(d, kit, p) || to.items.some((q) => inside(p, q.at, [0.014, 0.022]))) continue;
    to.items.push({ k, at: p, z: Math.round((0.8 + rnd() * 0.4) * 20) / 20, flip: rnd() < 0.5 });
    left--;
  }
  return to;
}
// ── 물길. 점 사이를 게임처럼 둥글게 이어 전체 그림의 물이 게임의 물과 같은 자리에 놓인다. thick은 게임이 준 바탕 너비이다 ──
export function flowOf(d, thick) {
  const l = d.river.course,
    pts = [];
  for (let i = 0; i < l.length - 1; i++) {
    const [a, b, c, e] = [l[i - 1] ?? l[i], l[i], l[i + 1], l[i + 2] ?? l[i + 1]];
    for (let j = 0; j < 9; j++) {
      const t = j / 9;
      pts.push(
        [0, 1].map(
          (k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t ** 3),
        ),
      );
    }
  }
  pts.push(l.at(-1));
  const x = (v) => {
    const i = Math.max(
        1,
        pts.findIndex((q) => q[1] >= v),
      ),
      [a, b] = [pts[i - 1], pts[i]];
    return a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (v - a[1]) / (b[1] - a[1])));
  };
  return { pts, x, wide: (v) => wideAt(thick, v) * wideAt(d.river.wide, v) };
}
/** 적어 둔 점 사이를 이어 읽은 너비 배수 */
export function wideAt(list, v) {
  const i = list.findIndex((q) => q[0] >= v);
  if (i < 0) return list.at(-1)[1];
  if (!i) return list[0][1];
  const [a, b] = [list[i - 1], list[i]];
  return a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0] || 1);
}
// ── 살필 것 ──
export const PLAZA = [0.1, 0.17]; // 비워 두는 가운데의 크기
export const POND = [0.1, 0.11];
const inside = (p, at, r, box) => {
  const x = Math.abs(p[0] - at[0]) / r[0],
    y = Math.abs(p[1] - at[1]) / r[1];
  return box ? x < 1 && y < 1 : Math.hypot(x, y) < 1;
};
const WET = ['duck', 'gull', 'bollard', 'light'];
function faults(d, { places, ground, bits }) {
  const out = [],
    f = flowOf(d, ground.thick),
    l = places.map((p) => ({ ...p, now: atOf(d, p) })),
    of = (k) => l.find((p) => p.k === k)?.now,
    add = (p, why, key = why) => out.push({ k: p.k, name: p.name, why, key: `${p.k}|${key}` });
  l.forEach((p, i) => {
    const [x, v] = p.now;
    if (x < 0.02 || x > 0.98 || v < -1.26 || v > 0.985) add(p, '땅 끝을 넘었다');
    if (Math.abs(x - f.x(v)) < f.wide(v) / 2 + 0.02) add(p, '물 위에 있다');
    if (inside(p.now, ground.plaza, PLAZA)) add(p, '비워 둘 가운데에 있다');
    if (p.k !== 'field' && of('field') && inside(p.now, of('field'), ground.field, true)) add(p, '밭 위에 있다');
    if (p.k !== 'pond' && of('pond') && inside(p.now, of('pond'), POND)) add(p, '연못 위에 있다');
    for (const q of l.slice(i + 1))
      if (!p.flat && !q.flat && Math.abs(x - q.now[0]) < 0.055 && Math.abs(v - q.now[1]) < 0.06)
        add(p, `${q.name} 자리와 겹친다`, q.k);
  });
  // 물건은 막지 않고 알리기만 한다. 물에 두어도 되는 것은 게임의 갈래가 아니라 이름으로 가린다
  (d.items ?? []).forEach((q, i) => {
    const p = { k: `item:${i}`, name: bits?.things.find((x) => x.k === q.k)?.name ?? '물건' };
    if (inside(q.at, ground.plaza, PLAZA)) add(p, '비워 둘 가운데에 있다');
    if (!WET.includes(q.k) && Math.abs(q.at[0] - f.x(q.at[1])) < f.wide(q.at[1]) / 2) add(p, '물 위에 있다');
    const on = l.find((x) => !x.flat && inside(q.at, x.now, [0.03, 0.035]));
    if (on) add(p, `${on.name} 자리와 겹친다`);
  });
  return out;
}
/** 어긋난 곳들. 처음 땅에도 있던 것은 게임이 뜻한 것이라 빼고 알린다 */
export function checkMap(d, kit, home) {
  const was = new Set(faults(home, kit).map((x) => x.key));
  return faults(d, kit)
    .filter((x) => !was.has(x.key))
    .map(({ key: _, ...x }) => x);
}
// ── 지붕의 네 빛깔은 밝은 면 하나에서 만든다 ──
export const shade = (c, k) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(c.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
export function paintRoof(d, roofs, c) {
  const to = copy(d);
  for (const [from, i] of Object.entries(roofs)) to.roof[from] = shade(c, [1, 0.72, 0.6, 0.46][i]);
  return to;
}
/** 무엇이 바뀌었는지 한 줄로 */
export function sayMap(a, b, places = []) {
  const name = (k) => places.find((p) => p.k === k)?.name ?? k,
    same = (k) => JSON.stringify(a[k]) === JSON.stringify(b[k]);
  const p = places.find((q) => JSON.stringify(atOf(a, q)) !== JSON.stringify(atOf(b, q)));
  const l = [
    p && `${name(p.k)} 옮기기`,
    !same('season') && '색감',
    !same('river') && '물길',
    (!same('trees') || !same('far')) && '나무',
    !same('roof') && '지붕 색',
    !same('patches') && '땅 칠하기',
    !same('items') && '물건',
    !same('flip') && '좌우 뒤집기',
    (!same('name') || !same('say')) && '이름과 소개',
  ].filter(Boolean);
  return `맵 고치기: ${l.join(', ') || '그대로'}`;
}
/** 개발팀에 넘길 글. 처음 땅과 다른 칸만 적는다 */
export function handMap(d, home, bad, commit) {
  const diff = { base: d.base, name: d.name, say: d.say };
  for (const k of ['flip', 'season', 'river', 'trees', 'far', 'roof', 'move', 'patches', 'items'])
    if (JSON.stringify(d[k]) !== JSON.stringify(home[k])) diff[k] = d[k];
  return {
    title: `[운영툴] 맵 고치기: ${d.name}`,
    body: `**기준 커밋**: ${commit}\n**시작한 땅**: ${home.name}\n**살핀 것**: ${bad.length ? bad.map((x) => `${x.name}: ${x.why}`).join(', ') : '어긋난 곳 없음'}\n\n처음 땅과 다른 칸만 적는다.\n\n\`\`\`json\n${JSON.stringify(diff, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, t) => `[${t.replace(/\s+/g, ' ')}]`)}\n\`\`\`\n`,
  };
}
