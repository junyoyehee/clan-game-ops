// 시험 마을에 맵 파일을 입히는 손. bridge.js 안에 끼워지며 게임의 맵 자료(SCENERY)와 그리기를 그대로 쓴다.
// 켜져 있는 동안만 바꾼다. 게임의 파일과 이용자의 마을은 그대로이다.
let canMap = typeof SCENERY === 'object' && typeof layout === 'function' && typeof viewOf === 'function';
const scenery = canMap ? { ...SCENERY } : {},
  FLOW = -2.7;
let map = clock.map ?? null;
const r3 = (x) => Math.round(x * 1000) / 1000;
const steps = (l) => (v) => {
  const i = l.findIndex((q) => q[0] >= v);
  if (i < 1) return (i ? l.at(-1) : l[0])[1];
  const [a, b] = [l[i - 1], l[i]];
  return a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0] || 1);
};
const SCREEN = { w: 1280, h: 800, top: 60, bottom: 100 };
const NAMES = {
  school: '배움터',
  portal: '넓은 땅 문',
  brew: '공방',
  books: '글집',
  den: '짐승 우리',
  store: '곳간',
  field: '밭',
  pen: '가축우리',
  temple: '사원',
  tower: '별 보는 대',
  meadow: '꽃밭',
  elder: '큰 나무',
  pond: '연못',
};
// 놓을 그림과 칠할 땅. 게임이 그 칸을 읽는 판에만 있다. box는 그림이 차지하는 땅의 너비(비율)이다
const canBits = canMap && typeof mapThings === 'function' && typeof checkBits === 'function';
function bitKit(W) {
  if (!canBits) return null;
  const things = mapThings().map((x) => {
    const pic = mapPic(x.k, 1);
    return { ...x, pic, box: +/viewBox="\S+ \S+ (\S+)/.exec(pic)[1] / W };
  });
  return {
    things,
    tabs: MAPTABS,
    patches: PATCH7,
    colors: Object.fromEntries(Object.keys(PATCH7).map((k) => [k, patchColors(k)])),
    most: MAPFIT,
    defs: Object.fromEntries(
      [...new Set(things.map((x) => x.land).filter(Boolean))].map((x) => [x, REGIONS[x].defs(1)]),
    ),
  };
}
// 작업대에 주는 것: 땅마다의 지금 모습, 옮길 수 있는 것과 처음 자리
function mapKit() {
  if (!canMap) return null;
  const g = layout({ ...SCREEN, land: 'home' }),
    at = (q) => [r3(q[0] / g.W), r3(q[1] / g.L)],
    yard = (typeof YARD === 'object' ? YARD.list : []).filter((q) => g.at0[q.id]),
    names = { ...NAMES, ...Object.fromEntries(yard.map((q) => [q.id, q.id === 'home' ? '큰 집' : q.name])) };
  const places = Object.keys(names)
    .filter((k) => Array.isArray(g.at0[k]) && !Array.isArray(g.at0[k][0]))
    .map((k) => ({
      k,
      name: names[k],
      at: at(g.at0[k]),
      ...(['meadow', 'pond', 'field'].includes(k) ? { flat: 1 } : {}),
    }));
  const tie = (k, q) => {
    const p = places.find((x) => x.k === k);
    if (p) p.with = [q];
  };
  g.at0.huts.forEach((q, i) =>
    i ? places.push({ k: `huts${i}`, name: `집 ${i}`, at: at(q) }) : tie('home', { k: 'huts0', at: at(q) }),
  );
  if (g.at0.pup) tie('smith', { k: 'pup', at: at(g.at0.pup) });
  const own = ['home', ...MAPS.list.map((m) => m.id)].filter((id) => Object.hasOwn(scenery, id));
  const river = flowOf('home', g.W, g.L);
  return {
    places,
    ground: {
      plaza: at(g.at0.fire),
      field: [r3(g.at0.field[2] / g.W / 2), r3(g.at0.field[3] / g.L / 2)],
      thick: Array.from({ length: 44 }, (_, i) => r3(FLOW + i / 10)).map((v) => [v, river.wide([0, v * g.L]) / g.W]),
    },
    bits: bitKit(g.W),
    movable: Object.keys(g.at0).filter((k) => k !== 'huts' && !Array.isArray(g.at0[k][0])),
    huts: g.at0.huts.length,
    roofs: typeof roofs === 'function' ? roofs(0, 1, 2, 3) : {},
    bases: own.flatMap((id) => {
      try {
        return [baseOf(id)];
      } catch (e) {
        // 게임이 새 모양의 땅을 내놓아도 다른 땅과 게임은 그대로 쓴다
        console.error(`맵을 읽지 못했다: ${id}: ${e.message}`);
        return [];
      }
    }),
  };
}
function baseOf(id) {
  const k = scenery[id],
    course = (k.course ?? HOMEFLOW).map((q) => [...q]),
    // 물의 너비는 함수이거나 [[앞뒤, 배수], …] 목록이다
    wide = Array.isArray(k.wide) ? steps(k.wide) : (k.wide ?? (() => 1));
  return {
    id,
    name: id === 'home' ? '처음의 땅' : MAPS.list.find((m) => m.id === id).name,
    flip: !!k.flip,
    season: [0, 1, 2, 3].map((q) => ({ sky: [...k.sky[q]], water: [...k.water[q]], path: k.path[q] })),
    river: {
      course,
      wide: Array.from({ length: 18 }, (_, i) => r3(FLOW + (i * 4.3) / 17)).map((v) => [v, r3(wide(v) ?? 1)]),
      bank: k.bank ?? 16,
    },
    trees: k.trees ? [...k.trees] : null,
    far: k.far ?? null,
    roof: { ...(k.skin ?? {}) },
    move: JSON.parse(JSON.stringify(k.move ?? {})),
    patches: JSON.parse(JSON.stringify(k.patches ?? [])),
    items: JSON.parse(JSON.stringify(k.items ?? [])),
  };
}
// 땅마다 심는 나무. 이름을 모르는 것은 어느 고장의 나무인지로 부른다: { 열쇠: 이름|null }
function woodsOf(bases) {
  const all = {};
  for (const b of bases) {
    let n = 0;
    for (const k of new Set([...(b.trees ?? []), ...(b.far ? [b.far] : [])]))
      if (!Object.hasOwn(all, k)) all[k] = `${b.name}의 나무 ${++n}`;
  }
  return all;
}
let kit7 = null;
try {
  kit7 = mapKit();
  if (kit7) kit7.woods = woodsOf(kit7.bases);
} catch (e) {
  canMap = false; // 맵만 닫고 게임은 켠다
  console.error(`맵 판을 열지 못했다: ${e.message}`);
}
// 맵이 열려 있으면 시험 마을은 그 땅 위에 선 모습으로 그려진다. 저장에는 적지 않는다
if (canMap) {
  const seenAs = viewOf;
  viewOf = (s, ...a) => {
    const v = seenAs(s, ...a);
    if (map && s === S) {
      v.land = map.base === 'home' ? '' : map.base;
      v.landBy = '';
      delete v.sites; // 마을에서 옮겨 둔 건물이 고치는 맵의 자리를 덮지 않게 한다. 저장은 그대로다
      // 처음의 땅을 고칠 때는 터의 기후나 가까운 고장의 모습이 덮지 않게 한다. 게임이 뒤에 적는 값도 듣지 않는다
      if (map.base === 'home')
        Object.defineProperty(v, 'clime', { get: () => '', set() {}, enumerable: true, configurable: true });
    }
    return v;
  };
}
// WOODS는 게임이 처음부터 가진 나무의 목록이다
const woodOk = (k) => Object.hasOwn(kit7.woods, k) || (typeof WOODS === 'undefined' ? true : WOODS.includes(k));
function putMap(d) {
  if (!canMap) {
    if (d) deny('이 판의 게임에는 맵을 입힐 길이 없다');
    return;
  }
  if (d && !kit7.bases.some((b) => b.id === d.base)) deny('이 판의 게임에 없는 땅이다');
  if (
    d &&
    (Object.keys(d.move).some((k) => k !== 'huts' && !kit7.movable.includes(k)) ||
      Object.keys(d.move.huts ?? {}).some((i) => +i >= kit7.huts))
  )
    deny('이 판의 게임에 없는 건물이 맵에 있다');
  if (d && [...(d.trees ?? []), ...(d.far ? [d.far] : [])].some((k) => !woodOk(k)))
    deny('이 판의 게임에 없는 나무가 맵에 있다');
  if (d?.items?.length || d?.patches?.length) {
    if (!canBits) deny('이 판의 게임은 놓은 물건과 칠한 땅을 아직 그리지 못한다');
    const no = checkBits(d)[0];
    if (no) deny(no);
  }
  for (const [id, k] of Object.entries(scenery)) SCENERY[id] = k;
  map = d;
  if (!d) return;
  // 처음 땅과 다른 칸만 바꾼다. 적어 두지 않은 그림(해, 땅의 무늬, 고장의 볼거리)은 그 땅의 것이 남는다
  const b = kit7.bases.find((x) => x.id === d.base),
    diff = (k) => JSON.stringify(b[k]) !== JSON.stringify(d[k]),
    to = { ...scenery[d.base] };
  if (diff('season')) {
    to.sky = d.season.map((q) => q.sky);
    to.water = d.season.map((q) => q.water);
    to.path = d.season.map((q) => q.path);
  }
  if (diff('river')) {
    to.course = d.river.course;
    to.wide = steps(d.river.wide);
    to.bank = d.river.bank;
  }
  if (diff('trees')) to.trees = d.trees;
  if (diff('far')) to.far = d.far;
  if (diff('roof')) to.skin = d.roof;
  for (const k of ['patches', 'items'])
    if (d[k]?.length) to[k] = d[k];
    else delete to[k];
  to.flip = d.flip;
  to.move = d.move;
  SCENERY[d.base] = to;
}
GM.map = ({ map: d }) => {
  const to = d && (d.base === 'home' ? '' : d.base),
    was = map && (map.base === 'home' ? '' : map.base);
  putMap(d);
  redraw();
  if (to !== was) stage.lookLand?.();
};
// 휜 화면에서 건물을 잡아 끈다. 누른 자리는 게임이 셈해 준다(stage.deco.spot)
let holding = null,
  tap = null,
  mapping = false,
  tool = 'place';
const ghost = document.createElement('div');
ghost.style.cssText =
  'position:fixed;z-index:9999;translate:-50% -135%;padding:3px 9px;border-radius:5px;background:#0a62c4;color:#fff;font:600 14px sans-serif;pointer-events:none;white-space:nowrap';
const spotAt = (e) => stage.deco.spot(e.clientX, e.clientY).map((v) => v / 1000),
  sits = (p) => {
    const i = /^huts(\d)$/.exec(p.k)?.[1];
    return (i ? map.move.huts?.[i] : map.move[p.k]) ?? p.at;
  };
function setMapping(on, to) {
  tool = to ?? 'place';
  mapping = on && canMap && !!stage.deco?.spot;
  if (!mapping) drop();
}
// 끌 수 있는 것들. 물건과 칠한 땅은 차례로 부른다
const grabs = () =>
  tool === 'item' || tool === 'patch'
    ? ((tool === 'item' ? map.items : map.patches) ?? []).map((q, i) => ({
        k: `${tool}:${i}`,
        name: tool === 'item' ? (kit7.bits?.things.find((x) => x.k === q.k)?.name ?? '') : PATCH7[q.shape],
        at: q.at,
        flat: tool === 'patch',
        r: q.r,
      }))
    : tool === 'river'
      ? []
      : kit7.places.map((p) => ({ k: p.k, name: p.name, at: sits(p) }));
function drop() {
  holding = tap = null;
  ghost.remove();
}
const eat = (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
};
const hushClick = () => {
  addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', eat, true), 50);
};
addEventListener(
  'pointerdown',
  (e) => {
    if (!mapping || !map || e.button || busy || visit || !e.target.closest?.('#scene')) return;
    const [x, v] = spotAt(e);
    // 그림은 자리에서 위로 솟으므로 누른 곳보다 앞에 선 것도 찾는다
    const near = grabs()
      .map((p) => ({ p, at: p.at }))
      .filter(({ p, at }) =>
        p.flat
          ? Math.hypot((at[0] - x) / p.r[0], (at[1] - v) / p.r[1]) < 1
          : Math.abs(at[0] - x) < (tool === 'item' ? 0.02 : 0.045) && at[1] - v > -0.03 && at[1] - v < 0.13,
      )
      .sort((a, b) => Math.abs(a.at[0] - x) - Math.abs(b.at[0] - x))[0];
    if (!near) {
      // 빈 곳을 살짝 누르면 놓을 자리로 알리고, 끌면 게임의 화면이 움직인다
      if (tool === 'item' || tool === 'patch') tap = { id: e.pointerId, x: e.clientX, y: e.clientY, at: [x, v] };
      return;
    }
    eat(e);
    holding = { p: near.p, at: near.at, from: [x, v], id: e.pointerId, far: false };
  },
  true,
);
addEventListener(
  'pointermove',
  (e) => {
    if (!holding || e.pointerId !== holding.id) return;
    eat(e);
    holding.far ||= Math.hypot(...spotAt(e).map((v, i) => v - holding.from[i])) > 0.006;
    if (!holding.far) return;
    ghost.textContent = holding.p.name;
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
    if (!ghost.isConnected) document.body.append(ghost);
  },
  true,
);
addEventListener(
  'pointerup',
  (e) => {
    if (tap && e.pointerId === tap.id) {
      const { x, y, at } = tap;
      tap = null;
      if (Math.hypot(e.clientX - x, e.clientY - y) < 6) {
        hushClick();
        say('mapspot', { k: '', at: at.map((v) => Math.round(v * 1000) / 1000) });
      }
      return;
    }
    if (!holding || e.pointerId !== holding.id) return;
    eat(e);
    const { p, at, from, far } = holding,
      now = spotAt(e);
    drop();
    hushClick();
    say('mapspot', { k: p.k, at: far ? at.map((v, i) => Math.round((v + now[i] - from[i]) * 1000) / 1000) : null });
  },
  true,
);
addEventListener('pointercancel', drop, true);
