// 게임 지표를 읽고 거르고 말로 바꾸는 규칙. 바깥에 묻지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as St from '../packages/stats/index.mjs';
import { marksOf } from '../packages/stats/marks.mjs';
import { practice } from '../packages/stats/practice.mjs';
import { openService } from '../packages/service/index.mjs';
import { openSettings } from '../packages/agents/settings.mjs';
import { systemOf, toolsOf } from '../apps/server/team.mjs';
import { TEAM } from '../packages/protocol/agents.mjs';
import { KEY, id, openFake } from './fake-service.mjs';
const AT = Date.parse('2026-12-28T05:00:00Z'), // 한국 시간 28일 오후 두 시
  on = () => ({ on: true, why: '' });
const open = (answer, more = {}) => {
  const asked = [];
  let t = AT;
  const s = St.openStats({
    linked: on,
    practice,
    now: () => t,
    ask: async (path) => {
      asked.push(path);
      const x = answer(path.slice(6).split('?')[0], new URLSearchParams(path.split('?')[1]));
      return typeof x === 'number' ? { code: x, x: null } : { code: 200, x };
    },
    ...more,
  });
  return { s, asked, later: (ms) => (t += ms) };
};
test('하루는 한국 시간으로 센다', () => {
  assert.equal(St.dayAt(Date.parse('2026-12-27T14:59:59Z')), 20261227);
  assert.equal(St.dayAt(Date.parse('2026-12-27T15:00:00Z')), 20261228);
  assert.equal(St.addDays(20261231, 1), 20270101);
  assert.equal(St.addDays(20270301, -1), 20270228);
  assert.deepEqual(St.daysOf(20261230, 20270102), [20261230, 20261231, 20270101, 20270102]);
  assert.equal(St.weekday(20261228), '월');
  assert.equal(St.clock(AT), '14:00');
});
test('스무 명보다 적으면 몇 명 가운데 몇 명인지로 말한다', () => {
  assert.equal(St.part(3, 7), '7명 가운데 3명');
  assert.equal(St.part(3, 19, '번'), '19번 가운데 3번');
  assert.equal(St.part(5, 20), '25%');
  assert.equal(St.part(0, 0), '아직 없음');
  assert.equal(St.part(null, 40), '모름');
  assert.equal(St.part(0, 40), '0%');
});
test('이 정도 흔들림은 달라졌다고 하지 않는다', () => {
  assert.ok(!St.differs(12, 9) && !St.differs(0, 3) && !St.differs(null, 100));
  assert.ok(St.differs(140, 80));
});
test('모으지 않은 날은 0이 아니라 null이고, 이상한 값은 거른다', async () => {
  const { s, asked } = open((what) =>
    what === 'days'
      ? {
          upto: 1,
          share: 0.5,
          days: [{ day: 20261227, dau: 0, fresh: -3, wau: 'x', play: { p50: 60 }, hours: [1] }, { day: 1 }],
        }
      : { upto: 2, share: 0.9 },
  );
  const v = await s.view({ view: 'people', span: 7 });
  assert.equal(v.days.length, 7);
  assert.equal(v.days[0].dau, null);
  assert.deepEqual(
    [v.days[6].dau, v.days[6].fresh, v.days[6].wau, v.days[6].play, v.days[6].hours],
    [0, null, null, 60, null],
  );
  assert.equal(v.fake, false);
  assert.equal(v.share, 0.5, '가장 낮은 비율을 보인다');
  assert.ok(asked.includes('stats/days?from=20261221&to=20261227'), asked.join());
});
test('잇지 않았거나 서버가 열지 않았거나 꺼 두었으면 연습용이라고 적는다', async () => {
  for (const [o, why] of [
    [{ linked: () => ({ on: false, why: '잇지 않았다' }), ask: () => assert.fail('물었다') }, /잇지/],
    [{ ask: async () => ({ code: 404, x: null }) }, /열지 않았다/],
    [{ ask: async () => ({ code: 200, x: { off: true } }) }, /꺼져/],
  ]) {
    const s = St.openStats({ linked: on, practice, now: () => AT, ...o });
    for (const view of Object.keys(St.VIEWS)) {
      const v = await s.view({ view });
      assert.equal(v.fake, true);
      assert.match(v.why, why);
      const b = await s.forAgent({ view });
      assert.equal(Object.keys(b)[0], '연습용');
    }
  }
});
test('진짜 숫자가 오면 연습용을 한 칸도 섞지 않는다', async () => {
  const { s } = open((what) => (what === 'now' ? { online: 4, dau: 9, upto: AT, share: 1 } : 404));
  const t = await s.view();
  assert.equal(t.fake, false);
  assert.equal(t.live.online, 4);
  assert.deepEqual([t.yesterday, t.week, t.live.was], [null, null, null]);
  assert.deepEqual([...t.closed].sort(), ['days', 'health', 'health']);
  const p = await s.view({ view: 'play' });
  assert.equal(p.rows, null);
  assert.deepEqual(p.names.play, {});
});
test('막히면 까닭을 말하고 지어내지 않는다. 막힌 답은 기억하지 않는다', async () => {
  let code = 503;
  const { s, asked } = open((what) => (code === 200 ? { online: 1 } : code));
  await assert.rejects(s.view(), (e) => e instanceof St.StatsError && /503/.test(e.message));
  code = 200;
  assert.equal((await s.view()).live.online, 1);
  assert.ok(asked.length > 2);
});
test('같은 것을 거듭 묻지 않고, 다시 읽기를 누르면 묻는다', async () => {
  const { s, asked, later } = open(() => ({ online: 1 }));
  await s.view();
  const n = asked.length;
  await s.view();
  assert.equal(asked.length, n);
  later(60000);
  await s.view();
  assert.equal(asked.length, n + 1, '지금만 다시 묻는다');
  await s.view({ fresh: true });
  assert.ok(asked.length > n + 3);
});
test('모르는 화면과 기간은 받지 않는다', async () => {
  const { s } = open(() => ({}));
  await assert.rejects(s.view({ view: 'constructor' }), St.StatsError);
  await assert.rejects(s.view({ view: 'people', span: 400 }), St.StatsError);
});
test('잔존율을 모을 때 아직 그날이 오지 않은 사람은 빼고 센다', () => {
  const k = (a, b) => ({ 1: a, 3: b, 7: null, 14: null, 30: null }),
    p = St.pooled([
      { size: 10, kept: k(4, null) },
      { size: 30, kept: k(6, 3) },
    ]);
  assert.deepEqual([p[1], p[3], p[7]], [{ n: 10, of: 40 }, { n: 3, of: 30 }, null]);
});
test('눈여겨볼 것은 급한 차례로 셋까지이고 까닭을 짐작하지 않는다', () => {
  const day = (dau) => ({ day: 20261227, dau, fresh: 5 }),
    x = {
      today: 20261228,
      at: AT,
      share: 0.4,
      live: { save: 2, err: 0 },
      yesterday: day(30),
      before: { ...day(120), day: 20261220 },
      week: { err: 0, long: 60, night: 1, sad: null },
      prior: { err: 0, long: 20, night: 1, sad: null },
    },
    l = St.watch(x);
  assert.equal(l.length, 3);
  assert.equal(l[0].tone, 'bad');
  assert.match(l[0].text, /저장 실패가 2번/);
  assert.ok(!l.some((w) => /때문|탓/.test(w.text)));
  const calm = { ...x, share: 1, live: { save: 0, err: 0 }, yesterday: day(118), week: x.prior };
  assert.deepEqual(St.watch(calm), []);
  assert.match(St.watch({ ...calm, yesterday: { ...day(null) } })[0].text, /아직 모이지/);
  assert.deepEqual(
    St.watch({ ...calm, live: null, yesterday: null, before: null, week: null, prior: null, share: null }),
    [],
  );
});
test('답이 있는 물음은 한 줄로 묶고, 비율은 그 기간에 온 사람으로 나눈다', async () => {
  const { s, asked } = open((what) =>
    what === 'play'
      ? {
          list: [
            { key: 'ask.a', users: 30, n: 40, done: 40, again: 4 },
            { key: 'ask.a:yes', users: 20 },
            { key: '<b>', users: 5 },
          ],
        }
      : what === 'days'
        ? { days: [{ day: 20261227, dau: 50, wau: 60, mau: 100 }] }
        : {},
  );
  const v = await s.view({ view: 'play', span: 7 });
  assert.equal(v.of, 60);
  assert.equal((await s.view({ view: 'play', span: 30 })).of, 100);
  assert.equal(v.rows.length, 1);
  assert.deepEqual(v.rows[0].answers, [{ key: 'ask.a:yes', answer: 'yes', users: 20 }]);
  assert.ok(asked.length);
});
test('세로줄은 그 기간의 소식과 행사만 긋고, 해를 넘긴 행사도 찾는다', () => {
  const l = marksOf(20261220, 20270105, {
    news: [
      { day: '2026.12.28', name: '가' },
      { day: '2026.11.01', name: '나' },
      { day: '', name: '다' },
    ],
    events: [
      { name: '새해', from: [1, 1] },
      { name: '여름', from: [7, 1] },
    ],
  });
  assert.deepEqual(
    l.map((m) => m.day),
    [20261228, 20270101],
  );
});
test('흉내 서버에서 열쇠로 읽고, 정한 주소 밖으로는 가지 않는다', async (t) => {
  const f = await openFake();
  t.after(f.close);
  const v = openService({ url: f.url, key: KEY });
  assert.equal((await v.stats('stats/now')).code, 404);
  f.stats = (what, q) => ({ what, q });
  assert.deepEqual((await v.stats('stats/days?from=20261221&to=20261227')).x, {
    what: 'days',
    q: { from: 20261221, to: 20261227 },
  });
  assert.throws(() => v.stats('stats/../gifts'));
  assert.throws(() => v.stats('stats/skip/../../gifts'));
  assert.ok(f.calls.every((c) => c.method === 'GET'));
});
test('담당은 팀장과 분석만 지표를 읽고, 연습용과 까닭 모름을 지키라고 듣는다', async () => {
  const stats = St.openStats({ linked: () => ({ on: false, why: 'x' }), practice, now: () => AT }),
    of = (a) =>
      toolsOf(a, { gm: { state: () => ({ events: [] }), kit: () => null }, customers: null, stats }).find(
        (x) => x.name === 'read_stats',
      );
  assert.deepEqual(
    TEAM.filter(of).map((a) => a.id),
    ['lead', 'balance'],
  );
  const r = await of(TEAM[0]).run({ view: 'today', span: 30 });
  assert.match(r.연습용, /지어낸/);
  assert.match(systemOf(TEAM[0]), /모르면 모른다고/);
  assert.doesNotMatch(systemOf(TEAM[1]), /read_stats/);
});
test('전에 저장한 팀에도 새 도구가 한 번 들어가고, 사람이 빼면 다시 넣지 않는다', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'ops-set-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  const file = join(d, 'agents.json'),
    where = { root: '/x', work: d },
    first = (await openSettings(file, where)).get(),
    old = {
      ...first,
      team: first.team.map((a) => ({ ...a, name: a.name + '1', tools: a.tools.filter((k) => k !== 'read_stats') })),
    };
  writeFileSync(file, JSON.stringify(old));
  const s = await openSettings(file, where),
    lead = (x) => x.get().team[0];
  assert.equal(lead(s).name, '운영 팀장1');
  assert.ok(lead(s).tools.includes('read_stats'));
  assert.equal(await s.set(old), null);
  assert.ok(!lead(await openSettings(file, where)).tools.includes('read_stats'));
  assert.ok(!('knew' in (await openSettings(file, where)).get()) && readFileSync(file, 'utf8').includes('knew'));
});
test('게임의 이름표에서 종류, 이름, 답, 고장의 이름을 찾고 틀린 모양은 버린다', async () => {
  const plays = {
      kinds: { ask: '물음', bad: 3 },
      list: [{ key: 'ask.a', kind: 'ask', name: '가', picks: { yes: '그래', no: null } }, { key: 7, name: 'x' }, null],
      lands: { z: '새 고장' },
    },
    { s } = open((what) => (what === 'village' ? { land: { z: 9, home: 6 }, era: { 1: 15 } } : {}), {
      names: () => ({ plays, eras: [{ id: 1, name: '첫' }], lands: [] }),
    }),
    v = await s.view({ view: 'village' });
  assert.deepEqual(v.names.play, { ask: '물음', 'ask.a': '가', 'ask.a:yes': '그래' });
  assert.deepEqual(
    [St.binName(v, 'land', 'z'), St.binName(v, 'land', 'home'), St.binName(v, 'era', '1')],
    ['새 고장', '처음의 땅', '첫'],
  );
  for (const x of [null, [], 'x', { list: 3 }]) assert.deepEqual(St.playNames(x), {});
});
test('한 번에 끝나는 일과 열기만 하는 것에는 비율을 지어내지 않는다', async () => {
  const { s } = open((what) =>
      what === 'play'
        ? {
            list: [
              { key: 'one.a', users: 30, n: 0, done: 44, skip: 0, sec: 0, again: 2 },
              { key: 'one.b', users: 0, n: 0, done: 0, skip: 0, sec: 0, again: 0 },
              { key: 'menu.a', users: 40, n: 90, done: 0, skip: 0, sec: 0, again: 20 },
              { key: 'trip.a', users: 25, n: 50, done: 25, skip: 0, sec: 500, again: 5 },
              { key: 'trip.b', users: 25, n: 40, done: 0, skip: 0, sec: 40, again: 5 },
              { key: 'first.a', users: 9 },
              { key: 'sad.seen', users: 9, n: 9 },
            ],
          }
        : {},
    ),
    { rows } = await s.view({ view: 'play' }),
    of = (k) => rows.find((r) => r.key === k),
    say = (k) => [St.timesOf(of(k)), St.rateOf(of(k), 'done'), St.rateOf(of(k), 'again'), St.eachOf(of(k))],
    x = '세지 않음';
  assert.equal(rows.length, 5, '첫걸음과 슬픈 장면은 놀 거리가 아니다');
  assert.deepEqual(say('one.a'), [44, x, x, x]);
  assert.equal(of('one.b').how, 'once');
  assert.deepEqual(say('menu.a'), [90, x, '50%', x]);
  assert.deepEqual(say('trip.a'), [50, '50%', '20%', '평균 10초']);
  assert.equal(St.eachOf({ ...of('trip.a'), mid: 8 }), '8초');
  assert.equal(St.rateOf(of('trip.b'), 'done'), '0%');
});
test('시험 계정은 찾아서 본 곳만 빼고, 이미 뺀 곳은 다시 넣을 수 있다', async (t) => {
  const f = await openFake();
  t.after(f.close);
  const v = openService({ url: f.url, key: KEY }),
    puts = () => f.calls.filter((c) => c.method === 'POST' && c.path === 'stats/skip');
  await assert.rejects(v.skip(), /아직 열지/);
  f.skip = new Set([id(9)]);
  assert.deepEqual(await v.skip(), { list: [{ id: id(9), home: null }] });
  await assert.rejects(v.skip({ id: id(3), skip: true }), /찾아서/);
  await assert.rejects(v.skip({ id: 'x', skip: true }), /찾아서/);
  assert.equal(puts().length, 0);
  const [p] = (await v.find({ by: 'village', name: '지은 마을 7' })).list;
  assert.equal((await v.skip({ id: p.id, skip: true })).list[1].home.village, p.village);
  await v.skip({ id: p.id, skip: true });
  assert.equal(puts().length, 1, '이미 뺀 곳은 다시 적지 않는다');
  await assert.rejects(v.skip({ id: p.id }), /찾아서/);
  await v.skip({ id: id(9), skip: false });
  assert.deepEqual([...f.skip], [p.id]);
  assert.deepEqual(puts()[0].m, { player: p.id, skip: true });
});
test('시험 계정에만 켜 둔 때는 진짜 숫자라도 그렇게 적는다', async () => {
  const { s } = open(() => ({ trial: true, share: 0.01, online: 2 })),
    v = await s.view();
  assert.deepEqual([v.fake, v.trial], [false, true]);
  assert.ok(!v.watch.some((w) => /보낸 사람/.test(w.text)));
  assert.match((await s.forAgent({ view: 'people' })).자료, /시험 계정에서만/);
  const { s: all } = open(() => ({ online: 2 }));
  assert.equal((await all.view()).trial, false);
});
