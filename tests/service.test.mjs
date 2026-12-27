// 진짜 게임에 선물을 보내는 길. 흉내 서버에만 닿는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { openService, takeKey } from '../packages/service/index.mjs';
import { TEAM } from '../packages/protocol/agents.mjs';
import { idsIn, refuseRule, sayRule } from '../packages/audience/index.mjs';
import { dayOf, refuseDay } from '../packages/gifts/index.mjs';
import { toolsOf } from '../apps/server/team.mjs';
import { KEY, id, openFake } from './fake-service.mjs';
const GROUPS = [
    { kind: 'goods', name: '살림', most: 500, pick: null, items: [{ id: 'food', name: '먹을거리' }] },
    { kind: 'arm', name: '무기', most: 10, pick: { lv: [{ id: 1, name: '1단계' }] }, items: [{ id: '0', name: '창' }] },
  ],
  FOOD = [{ kind: 'goods', id: 'food', n: 3 }],
  gift = (to, items = FOOD) => ({ to, from: '하늘', note: '', items });
const open = async (t, o) => {
  const f = await openFake(o);
  t.after(f.close);
  return [f, openService({ url: f.url, key: KEY })];
};
test('열쇠가 없거나 주소가 다르면 아무 데도 닿지 않는다', async () => {
  const never = () => assert.fail('바깥에 닿았다');
  for (const x of [
    {},
    { key: KEY },
    { url: 'https://a.example' },
    { url: 'https://a.example', key: 'short' },
    { url: 'http://a.example', key: KEY },
    { url: '엉뚱', key: KEY },
  ]) {
    const s = openService(x, { fetch: never });
    assert.equal(s.state().on, false);
    assert.ok(s.state().why);
    await assert.rejects(s.find({ by: 'any', name: '가' }));
    await assert.rejects(s.history());
    assert.throws(() => s.ready({ gift: gift({ all: true }) }, GROUPS, () => true));
  }
  const env = { OPS_KEY: KEY, OPS_SERVICE_URL: 'https://a.example', PATH: 'x' };
  assert.equal(takeKey(env).key, KEY);
  assert.equal(env.OPS_KEY, undefined, '뒤에 켜는 프로그램에는 넘어가지 않는다');
  assert.ok(!JSON.stringify(openService({ url: 'https://a.example', key: KEY }).state()).includes(KEY));
});
test('끝까지 이어서 찾는다', async (t) => {
  const [f, s] = await open(t),
    r = await s.find({ by: 'tribe', name: '솔방울' });
  assert.deepEqual(
    r.list.map((p) => p.id),
    [id(1), id(250)],
  );
  assert.equal(r.whole, true);
  assert.equal(f.calls.length, 3);
  await assert.rejects(s.find({ by: 'tribe', name: ' ' }), /이름을 적는다/);
});
test('찾아서 고른 곳에만, 굳혀 보인 것만 나간다', async (t) => {
  const [f, s] = await open(t);
  assert.throws(() => s.ready({ gift: gift({ id: id(1) }) }, GROUPS), /받을 곳/);
  assert.throws(() => s.ready({ gift: gift({ by: 'any', name: '솔방울' }) }, GROUPS), /받을 곳/);
  await s.find({ by: 'tribe', name: '솔방울' });
  const at = (items, more) => () => s.ready({ gift: gift({ id: id(1) }, items), ...more }, GROUPS);
  assert.throws(at([{ kind: 'goods', id: 'gold', n: 1 }]), /게임에 없는/);
  assert.throws(at([{ kind: 'goods', id: 'food', n: 501 }]), /500까지/);
  assert.throws(at([{ kind: 'arm', id: '0', n: 1 }]), /고르지 않은/);
  assert.throws(at(FOOD, { until: '2020-01-01' }), /지났다/);
  assert.throws(() => s.ready({ gift: gift({ id: id(1) }) }, []), /게임이 떠야/);
  const day = dayOf(Date.now()),
    r = s.ready({ gift: gift({ id: id(1) }), until: day }, GROUPS);
  assert.equal(r.home.tribe, '솔방울 부족');
  assert.equal(f.gifts.length, 0, '보기만 해서는 나가지 않는다');
  await assert.rejects(s.send({ id: 'ops-none' }), /다시 본다/);
  assert.equal((await s.send({ id: r.id })).sent, true);
  assert.deepEqual(f.gifts[0].doc.to, { id: id(1) });
  await assert.rejects(s.send({ id: r.id }), /다시 본다/);
  assert.equal(f.gifts.length, 1);
  const h = await s.history();
  assert.equal(h.list[0].to.tribe, '솔방울 부족');
  assert.equal(h.list[0].until, day);
  await s.revoke({ id: r.id });
  await assert.rejects(s.revoke({ id: r.id }), /이미 거두었/);
  assert.ok((await s.history()).list[0].revoked);
});
test('모두에게는 한 번 더 묻고, 두 번 눌러도 한 번만 나간다', async (t) => {
  const [f, s] = await open(t),
    r = s.ready({ gift: gift({ all: true }) }, GROUPS, () => true);
  await assert.rejects(s.send({ id: r.id }), /한 번 더/);
  assert.equal(f.gifts.length, 0);
  const l = await Promise.allSettled([s.send({ id: r.id, sure: true }), s.send({ id: r.id, sure: true })]);
  assert.equal(l.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(f.gifts.length, 1);
});
test('큰 선물은 한 마을에 보내도 한 번 더 묻는다', async (t) => {
  const [f, s] = await open(t);
  await s.find({ by: 'tribe', name: '솔방울' });
  const r = s.ready({ gift: gift({ id: id(1) }, [{ kind: 'goods', id: 'food', n: 251 }]) }, GROUPS);
  assert.deepEqual(r.big, ['먹을거리 × 251']);
  await assert.rejects(s.send({ id: r.id }), /한 번 더/);
  assert.equal(f.gifts.length, 0);
  assert.equal((await s.send({ id: r.id, sure: true })).sent, true);
});
test('답을 못 받으면 같은 번호로 다시 보내 두 번 가지 않는다', async (t) => {
  const [f, s] = await open(t);
  for (const [down, n] of [
    ['before', 1],
    ['after', 2],
  ]) {
    const r = s.ready({ gift: gift({ all: true }) }, GROUPS, () => true);
    f.down = down;
    assert.equal((await s.send({ id: r.id, sure: true })).sent, false);
    f.down = '';
    assert.equal((await s.send({ id: r.id, sure: true })).sent, true);
    assert.equal(f.gifts.length, n);
  }
});
test('거절한 까닭을 말하고 열쇠는 글에 넣지 않는다', async (t) => {
  const [f, s] = await open(t);
  f.off = true;
  await assert.rejects(
    s.send({ id: s.ready({ gift: gift({ all: true }) }, GROUPS, () => true).id, sure: true }),
    /꺼져 있다/,
  );
  const bad = openService({ url: f.url, key: 'x'.repeat(40) });
  await assert.rejects(bad.history(), (e) => /열쇠를 받아 주지/.test(e.message) && !e.message.includes('xxx'));
  const gone = openService(
    { url: 'https://a.example', key: KEY },
    { fetch: async () => Promise.reject(new Error(`Bearer ${KEY}`)) },
  );
  await assert.rejects(gone.history(), (e) => /닿지 않는다/.test(e.message) && !(e.stack + e.cause).includes(KEY));
});
test('마지막 날은 한국 시간으로 센다', () => {
  const late = Date.parse('2026-12-27T15:30:00Z'); // 한국은 이미 28일
  assert.equal(dayOf(late), '2026-12-28');
  assert.match(refuseDay('2026-12-27', late), /지났다/);
  assert.equal(refuseDay('2026-12-28', late), null);
  assert.match(refuseDay('2027-02-29', late), /다시 고른다/);
});
test('마을을 보되 전자우편과 로그인 자료는 버린다', async (t) => {
  const [f, s] = await open(t);
  await assert.rejects(s.village({ id: id(3) }), /아직 열지 않았다/);
  await assert.rejects(s.village({ id: '../gifts' }), /번호가 다르다/);
  f.save = { v: 2, people: [], food: 3 };
  const v = await s.village({ id: id(3) });
  assert.equal(v.save.food, 3);
  assert.equal(v.tribe, '지은 부족 2');
  assert.equal(v.limits[0].level, 'warn');
  assert.ok(!/example\.com|abc/.test(JSON.stringify(v)));
  const p = await s.past({ id: id(3) });
  assert.match(p.edits.why, /아직/);
  assert.deepEqual(p.gifts, { list: [], why: '' });
  f.edits = [
    { id: 'e1', at: 1, by: '지은 운영자', why: '까닭', changes: [{ path: ['food'], from: 1, to: 3 }], answer: 'odd' },
  ];
  assert.deepEqual((await s.past({ id: id(3) })).edits.list[0].changes, [{ path: ['food'], from: 1, to: 3 }]);
});
test('담당에게는 선물을 보내는 도구가 없다', () => {
  for (const a of TEAM)
    assert.deepEqual(
      toolsOf(a.id, { gm: { state: () => ({ events: [] }), kit: () => null }, customers: null })
        .map((x) => x.name)
        .filter((n) => /gift|service|send/.test(n)),
      [],
    );
});

const KIT = { lands: [{ id: 'a', name: '제주' }], eras: [{ id: 1, name: '첫 시대' }] },
  rule = (x) => ({ all: [], any: [], not: [], ...x });
test('조건은 정해진 이름과 모양만 받는다', () => {
  for (const c of [
    { f: 'email', is: 'x' },
    { f: '__proto__' },
    { f: 'people' },
    { f: 'people', min: 5, max: 1 },
    { f: 'people', min: -1 },
    { f: 'people', min: 1, sql: '1=1' },
    { f: 'region', is: ['없는 곳'] },
    { f: 'start', from: '2026-02-31' },
    { f: 'seen', op: 'in', days: 0 },
    { f: 'id', is: ['../x'] },
    { f: 'gift', id: 'a b', is: 'got' },
  ])
    assert.ok(refuseRule(rule({ all: [c] }), KIT), JSON.stringify(c));
  assert.ok(refuseRule(rule(), KIT));
  assert.ok(refuseRule({ all: [] }, KIT));
  const r = rule({
    all: [
      { f: 'region', is: ['a'] },
      { f: 'seen', op: 'in', days: 7 },
    ],
    not: [{ f: 'gift', id: 'g1', is: 'got' }],
  });
  assert.equal(refuseRule(r, KIT), null);
  assert.equal(
    sayRule(r, KIT, () => '새해'),
    '고장이 제주이고 7일 안에 들어온 마을, 단 「새해」 선물을 받은 곳은 빼기',
  );
  assert.deepEqual(idsIn(`마을 ${id(3)}, ${id(3)}\n${id(4)} abc`), [id(3), id(4)]);
});
test('세어 본 조건만, 받아 본 선물만, 한 번 더 물은 뒤에 나간다', async (t) => {
  const [f, s] = await open(t),
    r = rule({ all: [{ f: 'people', min: 240 }] }),
    go = (c, more, tried = () => true) => s.ready({ gift: gift({ crowd: c }), ...more }, GROUPS, tried);
  assert.deepEqual(await s.open(), { rich: false, total: null, named: true });
  await assert.rejects(s.crowd({ rule: r }, KIT), /아직 열지/);
  f.rich = true;
  assert.deepEqual(await s.open(), { rich: true, total: 250, named: true });
  const c = await s.crowd({ rule: r }, KIT);
  assert.equal(c.count, 10);
  assert.ok(!JSON.stringify(c).includes('about'));
  assert.throws(() => s.ready({ gift: gift({ crowd: 'x' }) }, GROUPS, () => true), /받을 곳/);
  assert.throws(() => s.ready({ gift: gift({ audience: r }) }, GROUPS, () => true), /받을 곳/);
  assert.throws(() => go(c.crowd, {}, () => false), /먼저 받아 본다/);
  const a = go(c.crowd);
  assert.equal(a.count, 10);
  await assert.rejects(s.send({ id: a.id }), /한 번 더/);
  f.homes[0].about.people = 999;
  await assert.rejects(s.send({ id: a.id, sure: true }), /수가 달라졌다/);
  assert.equal(f.gifts.length, 0);
  const b = go((await s.crowd({ rule: r }, KIT)).crowd);
  f.down = 'after';
  assert.equal((await s.send({ id: b.id, sure: true })).sent, false);
  f.down = '';
  assert.equal((await s.send({ id: b.id, sure: true })).sent, true);
  assert.equal(f.gifts.length, 1);
  const g = f.gifts[0];
  assert.equal(f.take(b.id, id(250)), false, '나가기 전에는 받지 못한다');
  g.starts = 1;
  assert.equal(f.take(b.id, id(250)), true);
  assert.deepEqual(await s.reach({ id: b.id }), { got: 1, left: 10 });
  await s.hold({ id: b.id, on: true });
  assert.equal(f.take(b.id, id(249)), false);
  assert.ok((await s.history()).list[0].paused);
  await s.hold({ id: b.id, on: false });
  assert.equal(f.take(b.id, id(249)), true);
  await assert.rejects(s.hold({ id: '../x', on: true }));
  await assert.rejects(s.reach({ id: '../x' }));
  const none = await s.crowd({ rule: rule({ all: [{ f: 'people', min: 5000 }] }) }, KIT);
  assert.throws(() => go(none.crowd), /맞는 마을이 없다/);
});

test('보자기는 진짜 게임이 받을 수 있을 때만 싣는다', async (t) => {
  const [f, s] = await open(t),
    go = (wrap) => s.ready({ gift: { ...gift({ all: true }), wrap } }, GROUPS, () => true).doc.wrap,
    red = { c: 'red', p: 'cloud' };
  assert.equal(go(red), undefined);
  f.rich = true;
  await s.open();
  assert.deepEqual(go(red), red);
  for (const w of [{ c: 'red' }, { ...red, x: 1 }, { c: '<b>', p: 'cloud' }, 'red'])
    assert.throws(() => go(w), /보자기/);
});
test('게임만 먼저 나가 선물 주소가 없으면 그렇게 말한다', async () => {
  const s = openService(
    { url: 'https://a.example', key: KEY },
    { fetch: async () => new Response('', { status: 404 }) },
  );
  assert.deepEqual(await s.open(), { rich: false, total: null, named: false });
  await assert.rejects(s.history(), /아직 열지 않았다/);
  await assert.rejects(s.find({ by: 'any', name: '가' }), /아직 열지 않았다/);
});

test('이름 등록이 끝났다고 확인되기 전에는 보내지 않고, 등록을 대신 시작하지도 않는다', async (t) => {
  const [f, s] = await open(t);
  f.named = false;
  assert.equal((await s.open()).named, false);
  await s.find({ by: 'tribe', name: '솔방울' });
  const r = s.ready({ gift: gift({ id: id(1) }) }, GROUPS);
  await assert.rejects(s.send({ id: r.id }), /이름 등록이 끝난 뒤/);
  assert.equal(f.gifts.length, 0);
  assert.ok(f.calls.filter((c) => c.path === 'names').every((c) => c.method === 'GET'));
  f.named = true;
  assert.equal((await s.send({ id: r.id })).sent, true);
});
