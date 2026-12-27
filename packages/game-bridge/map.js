// 시험 마을에 맵 파일을 입히는 손. bridge.js 안에 끼워지며 게임의 맵 자료(SCENERY)와 그리기를 그대로 쓴다.
// 켜져 있는 동안만 바꾼다. 게임의 파일과 이용자의 마을은 그대로이다.
const canMap = typeof SCENERY === 'object' && typeof layout === 'function' && typeof viewOf === 'function',
  scenery = canMap ? { ...SCENERY } : {},
  FLOW = -2.7;
let map = clock.map ?? null;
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
// 작업대에 주는 것: 땅마다의 지금 모습, 옮길 수 있는 것과 처음 자리
function mapKit() {
  if (!canMap) return null;
  const g = layout({ ...SCREEN, land: 'home' }),
    r3 = (x) => Math.round(x * 1000) / 1000,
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
    movable: Object.keys(g.at0).filter((k) => k !== 'huts' && !Array.isArray(g.at0[k][0])),
    huts: g.at0.huts.length,
    roofs: typeof roofs === 'function' ? roofs(0, 1, 2, 3) : {},
    bases: own.map((id) => {
      const k = scenery[id],
        course = (k.course ?? HOMEFLOW).map((q) => [...q]);
      return {
        id,
        name: id === 'home' ? '처음의 땅' : MAPS.list.find((m) => m.id === id).name,
        flip: !!k.flip,
        season: [0, 1, 2, 3].map((q) => ({ sky: [...k.sky[q]], water: [...k.water[q]], path: k.path[q] })),
        river: {
          course,
          wide: Array.from({ length: 18 }, (_, i) => r3(FLOW + (i * 4.3) / 17)).map((v) => [v, r3(k.wide?.(v) ?? 1)]),
          bank: k.bank ?? 16,
        },
        trees: k.trees ? [...k.trees] : null,
        far: k.far ?? null,
        roof: { ...(k.skin ?? {}) },
        move: JSON.parse(JSON.stringify(k.move ?? {})),
      };
    }),
  };
}
const kit7 = mapKit();
// 맵이 열려 있으면 시험 마을은 그 땅 위에 선 모습으로 그려진다. 저장에는 적지 않는다
if (canMap) {
  const seenAs = viewOf;
  viewOf = (s, ...a) => {
    const v = seenAs(s, ...a);
    if (map && s === S) {
      v.land = map.base === 'home' ? '' : map.base;
      v.landBy = '';
    }
    return v;
  };
}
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
  mapping = false;
const ghost = document.createElement('div');
ghost.style.cssText =
  'position:fixed;z-index:9999;translate:-50% -135%;padding:3px 9px;border-radius:5px;background:#0a62c4;color:#fff;font:600 14px sans-serif;pointer-events:none;white-space:nowrap';
const spotAt = (e) => stage.deco.spot(e.clientX, e.clientY).map((v) => v / 1000),
  sits = (p) => {
    const i = /^huts(\d)$/.exec(p.k)?.[1];
    return (i ? map.move.huts?.[i] : map.move[p.k]) ?? p.at;
  };
function setMapping(on) {
  mapping = on && canMap && !!stage.deco?.spot;
  if (!mapping) drop();
}
function drop() {
  holding = null;
  ghost.remove();
}
const eat = (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
};
addEventListener(
  'pointerdown',
  (e) => {
    if (!mapping || !map || e.button || busy || visit || !e.target.closest?.('#scene')) return;
    const [x, v] = spotAt(e);
    // 그림은 자리에서 위로 솟으므로 누른 곳보다 앞에 선 것도 찾는다
    const near = kit7.places
      .map((p) => ({ p, at: sits(p) }))
      .filter(({ at }) => Math.abs(at[0] - x) < 0.045 && at[1] - v > -0.03 && at[1] - v < 0.13)
      .sort((a, b) => Math.abs(a.at[0] - x) - Math.abs(b.at[0] - x))[0];
    if (!near) return;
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
    if (!holding || e.pointerId !== holding.id) return;
    eat(e);
    const { p, at, from, far } = holding,
      now = spotAt(e);
    drop();
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, true), 50);
    say('mapspot', { k: p.k, at: far ? at.map((v, i) => Math.round((v + now[i] - from[i]) * 1000) / 1000) : null });
  },
  true,
);
addEventListener('pointercancel', drop, true);
