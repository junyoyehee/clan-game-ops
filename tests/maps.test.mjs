import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MOST,
  addItem,
  addPatch,
  atOf,
  checkMap,
  freeAt,
  moveBit,
  scatter,
  flowOf,
  handMap,
  moveTo,
  paintRoof,
  refuseMap,
  startMap,
} from '../packages/maps/index.mjs';
import { openGm } from '../apps/server/gm.mjs';
// 지어낸 땅. 게임의 맵 자료가 아니다
const c = '#101010',
  BASE = {
    id: 'plain',
    name: '들판',
    flip: false,
    season: Array.from({ length: 4 }, () => ({ sky: [c, c, c, c], water: [c, c, c, c], path: c })),
    river: {
      course: [
        [0.7, -2.7],
        [0.7, -1],
        [0.7, 0],
        [0.7, 1.6],
      ],
      wide: [
        [-2.7, 1],
        [1.6, 1],
      ],
      bank: 20,
    },
    trees: null,
    far: null,
    roof: {},
    move: {},
  },
  KIT = {
    places: [
      { k: 'a', name: '가게', at: [0.2, 0.2], with: [{ k: 'b', at: [0.25, 0.2] }] },
      { k: 'huts1', name: '집 1', at: [0.9, 0.5] },
    ],
    ground: {
      plaza: [0.47, 0.68],
      field: [0.05, 0.05],
      thick: [
        [-2.7, 0.05],
        [1.6, 0.05],
      ],
    },
    bases: [BASE],
  },
  why = (d) => checkMap(d, KIT, startMap(BASE)).map((x) => x.why);
test('사본은 바른 맵이고 처음 땅을 건드리지 않는다', () => {
  const d = startMap(BASE, ['map-1']);
  assert.equal(refuseMap(d), null);
  assert.equal(d.id, 'map-2');
  d.river.bank = 90;
  assert.equal(BASE.river.bank, 20);
});
test('맞지 않는 맵은 받지 않는다', () => {
  const bad = (f) => {
    const d = structuredClone(startMap(BASE));
    f(d);
    return refuseMap(d);
  };
  for (const f of [
    (d) => (d.v = 2),
    (d) => (d.more = 1),
    (d) => (d.name = '<b>'),
    (d) => (d.id = '../x'),
    (d) => (d.season[0].sky[0] = 'red'),
    (d) => (d.season[0].path = 'url(x)'),
    (d) => (d.river.course[1][1] = 0.5),
    (d) => (d.river.course[0][1] = -2),
    (d) => (d.river.bank = NaN),
    (d) => (d.trees = Array(7).fill('constructor')),
    (d) => (d.roof = { x: c }),
    (d) => (d.move.a = [2, 0]),
    (d) => (d.move.constructor = [0, 0]),
    (d) => (d.move.huts = { 12: [0, 0] }),
  ])
    assert.ok(bad(f), String(f));
  for (const x of [null, [], 'x', {}]) assert.ok(refuseMap(x));
});
test('건물을 옮기면 딸린 것도 가고 땅 끝에서 멈춘다', () => {
  const d = startMap(BASE),
    [p, hut] = KIT.places,
    m = moveTo(d, p, [0.3, 0.4]);
  assert.deepEqual(m.move, { a: [0.3, 0.4], b: [0.35, 0.4] });
  assert.deepEqual(moveTo(m, p, null).move, {});
  const h = moveTo(d, hut, [5, 5]);
  assert.deepEqual(h.move.huts, { 1: [1, 1] });
  assert.deepEqual(atOf(h, hut), [1, 1]);
  assert.equal(refuseMap(h), null);
});
test('물, 가운데, 겹침, 땅 끝을 찾는다', () => {
  const at = (x) => why(moveTo(startMap(BASE), KIT.places[0], x));
  assert.deepEqual(why(startMap(BASE)), []);
  assert.ok(at([0.7, 0.2]).includes('물 위에 있다'));
  assert.ok(at([0.47, 0.68]).includes('비워 둘 가운데에 있다'));
  assert.ok(at([0.9, 0.5]).includes('집 1 자리와 겹친다'));
  assert.ok(at([0, 0.2]).includes('땅 끝을 넘었다'));
  assert.ok(Math.abs(flowOf(BASE, KIT.ground.thick).x(0.5) - 0.7) < 1e-9);
});
test('물건을 놓고 흩뿌리고 땅을 칠한다', () => {
  const d = startMap(BASE),
    old = structuredClone(d);
  delete old.items;
  delete old.patches;
  assert.equal(refuseMap(old), null);
  const one = addItem(old, { k: 'tree', at: [0.3, 5] });
  assert.deepEqual(one.items, [{ k: 'tree', at: [0.3, 1] }]);
  assert.deepEqual(moveBit(one, 'item', 0, [0.1, 0.1]).items[0].at, [0.1, 0.1]);
  const p = addPatch(d, { shape: 'pond', at: [0.3, 0.3], color: [c, c, c, c] });
  assert.equal(refuseMap(p), null);
  let x = 1;
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647,
    many = scatter(d, KIT, { k: 'tree', at: [0.6, 0.3], n: 20, spread: 0.3, rnd });
  assert.ok(many.items.length > 10 && many.items.every((q) => freeAt(d, KIT, q.at)));
  assert.equal(refuseMap(many), null);
  assert.equal(
    scatter(many, KIT, { k: 'tree', at: [0.6, 0.3], n: 9, spread: 0.3, most: 5 }).items.length,
    many.items.length,
  );
  assert.deepEqual(why(addItem(d, { k: 'tree', at: [0.7, 0.3] })), ['물 위에 있다']);
  assert.deepEqual(why(addItem(d, { k: 'duck', at: [0.7, 0.3] })), []);
  const item = { k: 'tree', at: [0.3, 0.3] };
  for (const more of [
    { items: Array(MOST.items + 1).fill(item) },
    { items: [{ ...item, z: 9 }] },
    { items: [{ ...item, k: '<svg>' }] },
    { items: [{ ...item, say: 'x' }] },
    { patches: [{ ...p.patches[0], r: [0, 1] }] },
    { patches: [{ ...p.patches[0], color: ['url(x)', c, c, c] }] },
  ])
    assert.ok(refuseMap({ ...d, ...more }), JSON.stringify(more).slice(0, 60));
});
test('넘길 글에는 다른 칸만 적는다', () => {
  const home = startMap(BASE),
    d = paintRoof(moveTo(home, KIT.places[0], [0.3, 0.4]), { '#aaaaaa': 0, '#bbbbbb': 1 }, '#804020'),
    x = handMap(d, home, [], 'abc'),
    j = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(x.body)[1]);
  assert.deepEqual(Object.keys(j), ['base', 'name', 'say', 'roof', 'move']);
  assert.deepEqual(j.move, d.move);
  assert.equal(j.roof['#aaaaaa'], '#804020');
});
test('맵을 열고 고치고 모아 두고 되돌린다', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'maps-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const first = () => ({ save: { v: 2, people: [] }, off: 0, wx: null });
  let now = first();
  const open = () =>
    openGm(first, 'c1', join(dir, 'v.json'), {
      wait: 200,
      send: (m) => {
        const before = now;
        now = m.type === 'load' ? m.world : { ...now, map: m.cmd.map };
        queueMicrotask(() => gm.heard({ type: 'did', n: m.n, before, after: now, look: { year: 1 } }));
        return true;
      },
    });
  let gm = await open();
  await assert.rejects(gm.run({ type: 'map_open', base: 'plain' }), /없는 땅/);
  gm.heard({ type: 'ready', look: { year: 1 }, maps: KIT });
  await assert.rejects(gm.run({ type: 'map_save' }), /열린 맵이 없다/);
  await gm.run({ type: 'map_open', base: 'plain' });
  const d = gm.state().map;
  await gm.run({ type: 'map_save' });
  await assert.rejects(gm.run({ type: 'map_edit', map: { ...d, river: null } }), /물길/);
  await assert.rejects(gm.run({ type: 'map_edit', map: { ...d, id: 'other' } }), /지금 열린 맵/);
  await gm.run({ type: 'map_edit', map: moveTo(d, KIT.places[0], [0.3, 0.4]) });
  assert.match(gm.state().log.at(-1).what ?? JSON.stringify(gm.state().log), /가게 옮기기/);
  await gm.run({ type: 'map_save' });
  assert.equal(gm.state().maps[0].old, 1);
  await gm.run({ type: 'undo' });
  assert.deepEqual(gm.state().map.move, {});
  await gm.run({ type: 'map_close' });
  assert.equal(gm.state().map, null);
  await gm.idle();
  gm = await open();
  gm.heard({ type: 'ready', look: { year: 1 }, maps: KIT });
  await gm.run({ type: 'map_load', id: 'map-1' });
  assert.deepEqual(gm.state().map.move.a, [0.3, 0.4]);
  await gm.run({ type: 'map_load', id: 'map-1', old: 0 });
  assert.deepEqual(gm.state().map.move, {});
  await gm.run({ type: 'map_drop', id: 'map-1' });
  assert.equal(gm.state().maps.length, 0);
});
