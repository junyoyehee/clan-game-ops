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
      what === 'sums'
        ? {
            upto: 1,
            days: [
              {
                day: 20261227,
                add: { 'come.day': [0, 0, 0, 0], 'come.in': [-3], 'time.on': 'x', '<b>': [1, 1, 1, 1] },
              },
              { day: 20261226, add: { 'come.day': [2, 0, 0, 0], 'time.on': [0, 0, 0, 120] } },
              { day: 20261225, add: null },
              { day: 1 },
            ],
          }
        : { upto: 2 },
    ),
    v = await s.view({ view: 'people', span: 7 }),
    [none, some, zero] = v.days.slice(-3);
  assert.equal(v.days.length, 7);
  assert.equal(v.days[0].dau, null);
  assert.equal(none.dau, null);
  assert.deepEqual([some.dau, some.on, some.play], [2, 60, 0]);
  assert.deepEqual([zero.dau, zero.came, zero.on, zero.peak], [0, 0, null, null], '아무도 안 왔으면 평균은 없다');
  assert.equal(v.fake, false);
  const paths = asked.map((a) => decodeURIComponent(a));
  assert.ok(
    paths.some((a) => a.startsWith('stats/sums?from=20261101&to=20261227&kind=come')),
    paths.join(),
  );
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
  const { s } = open((what) => (what === 'now' ? { online: 4, today: { 'come.day': [9, 0, 0, 0] }, upto: AT } : 404));
  const t = await s.view();
  assert.equal(t.fake, false);
  assert.deepEqual([t.live.online, t.live.dau], [4, 9]);
  assert.deepEqual([t.yesterday, t.week, t.live.was], [null, null, null]);
  assert.deepEqual(t.closed, ['sums']);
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
  assert.ok(asked.length > 1);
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
  assert.equal(asked.length, n + 3);
});
test('모르는 화면과 기간은 받지 않는다', async () => {
  const { s } = open(() => ({}));
  await assert.rejects(s.view({ view: 'constructor' }), St.StatsError);
  await assert.rejects(s.view({ view: 'people', span: 400 }), St.StatsError);
});
test('달마다 온 사람은 1일부터 쌓고, 빈 날이 있으면 그렇다고 알린다', async () => {
  const { s } = open((what, q) =>
      what === 'sums'
        ? [
            { day: 20261130, add: { 'come.month': [7, 0, 0, 0] } },
            { day: 20261201, add: { 'come.month': [5, 0, 0, 0] } },
            { day: 20261203, add: { 'come.month': [2, 0, 0, 0] } },
          ]
        : {},
    ),
    { month } = await s.view({ view: 'people', span: 7 });
  assert.deepEqual(
    month.now.list.slice(0, 4).map((d) => d.n),
    [5, null, 7, null],
  );
  assert.equal(month.now.list.length, 27);
  assert.equal(month.was.list.length, 30);
  assert.deepEqual([month.was.list.at(-1).n, month.now.whole], [7, false]);
});
test('이레와 서른 날에 온 사람은 겹치지 않게 세고, 잔존율은 그날이 온 사람만 센다', async () => {
  // 사람을 하나하나 흉내 내어 합친 수를 만들고, 진짜로 센 것과 견준다
  const all = Array.from({ length: 60 }, (_, i) => St.addDays(20261227, i - 59)),
    gone = 41, // 모으지 못한 날이 아니라 모두 모은 때를 본다
    came = Array.from({ length: gone }, (_, p) => all.map((_, i) => i >= p && (i * 5 + p) % (2 + (p % 9)) === 0)),
    sums = all.map((day) => ({ day, add: { 'come.day': [0, 0, 0, 0, 0] } })),
    plus = (i, k) => ((sums[i].add[k] ??= [0, 0, 0, 0, 0])[0] += 1);
  for (const p of came) {
    let first = -1,
      last = -1;
    p.forEach((here, i) => {
      if (!here) return;
      if (first < 0) first = i;
      const age = i - first,
        gap = i - last;
      plus(i, 'come.day');
      plus(i, age > 30 ? 'keep.more' : `keep.d${age}`);
      plus(i, last < 0 ? 'gap.none' : gap > 30 ? 'gap.more' : `gap.d${gap}`);
      last = i;
    });
  }
  const { s, asked } = open((what) => (what === 'sums' ? sums : {})),
    v = await s.view({ view: 'people', span: 30 }),
    truth = (i, size) => came.filter((p) => p.slice(i - size + 1, i + 1).some(Boolean)).length;
  v.days.forEach((d, i) => assert.deepEqual([d.wau, d.mau], [truth(30 + i, 7), truth(30 + i, 30)], String(d.day)));
  const from = all.indexOf(20261030), // 서른 날 앞까지 묻는다
    fresh = came.map((p) => p.indexOf(true)).map((first, p) => ({ first, p })),
    known = fresh.filter(({ first }) => first >= from && first + 7 < 60);
  assert.ok(v.kept[7].n > 0 && v.kept[7].n < v.kept[7].of);
  assert.deepEqual(
    v.kept[7],
    known.length ? { n: known.filter(({ first, p }) => came[p][first + 7]).length, of: known.length } : null,
  );
  // 앞의 날까지 묻되 한 번에 92일을 넘지 않는다
  await s.view({ view: 'people', span: 90 });
  for (const a of asked.filter((a) => a.includes('sums'))) {
    const q = new URLSearchParams(a.split('?')[1]);
    assert.ok(St.daysOf(+q.get('from'), +q.get('to')).length <= 92, a);
  }
});
test('아직 그날이 오지 않은 사람은 잔존율에서 빼고, 모은 날이 모자라면 서른 날을 적지 않는다', async () => {
  const { s } = open((what) =>
      what === 'sums'
        ? [
            { day: 20261220, add: { 'keep.d0': [10, 0, 0, 0, 0], 'gap.none': [10, 0, 0, 0, 0] } },
            ...[21, 22, 23, 24, 25, 26].map((d) => ({ day: 20261200 + d, add: {} })),
            {
              day: 20261227,
              add: {
                'keep.d0': [90, 0, 0, 0, 0],
                'keep.d7': [4, 0, 0, 0, 0],
                'gap.d7': [4, 0, 0, 0, 0],
                'gap.none': [90, 0, 0, 0, 0],
              },
            },
          ]
        : {},
    ),
    v = await s.view({ view: 'people', span: 30 });
  assert.deepEqual([v.kept[7], v.kept[14]], [{ n: 4, of: 10 }, null]);
  assert.equal(v.cohorts.length, 2);
  assert.deepEqual([v.days.at(-1).wau, v.days.at(-1).mau, v.days.at(-3).wau], [94, null, null]);
});
test('건강은 모은 날만 더하고, 밤에 논 비율과 나간 비율을 낸다', async () => {
  const add = {
      'come.day': [2, 0, 0, 0],
      'time.on': [0, 0, 0, 200],
      'hour.h01': [0, 0, 0, 50],
      'hour.h20': [0, 0, 0, 150],
    },
    { s } = open((what) =>
      what === 'sums'
        ? [
            { day: 20261226, add: { ...add, 'sad.seen': [4, 0, 0, 0], 'bad.save': [1, 0, 0, 0] } },
            { day: 20261227, add: { ...add, 'sad.left': [1, 0, 0, 0] } },
          ]
        : {},
    ),
    v = await s.view({ view: 'health' });
  assert.deepEqual(v.week, { days: 2, come: 4, on: 100, night: 0.25, sad: { n: 1, of: 4 }, err: 0, slow: 0, save: 1 });
  assert.equal(v.prior, null);
});
test('눈여겨볼 것은 급한 차례로 셋까지이고 까닭을 짐작하지 않는다', () => {
  const day = (dau) => ({ day: 20261227, dau, fresh: 5 }),
    h = { days: 7, come: 200, on: 1000, night: 0.05, sad: { n: 0, of: 0 }, err: 7, slow: 0, save: 0 },
    x = {
      today: 20261228,
      at: AT,
      live: { save: 2, err: 0 },
      yesterday: day(30),
      before: { ...day(120), day: 20261220 },
      week: { ...h, night: 0.2, on: 1500 },
      prior: h,
    },
    l = St.watch(x);
  assert.equal(l.length, 3);
  assert.equal(l[0].tone, 'bad');
  assert.match(l[0].text, /저장 실패가 2번/);
  assert.ok(!l.some((w) => /때문|탓/.test(w.text)));
  const calm = { ...x, live: { save: 0, err: 0 }, yesterday: day(118), week: h };
  assert.deepEqual(St.watch(calm), []);
  assert.deepEqual(St.watch({ ...calm, live: { save: 0, err: 2 } }), [], '오류 두 번에 호들갑 떨지 않는다');
  assert.equal(St.watch({ ...calm, live: { save: 0, err: 30 } }).length, 1);
  assert.deepEqual(St.watch({ ...calm, week: { ...x.week, come: 9 } }), [], '몇 사람의 일로 늘었다고 하지 않는다');
  assert.match(St.watch({ ...calm, yesterday: { ...day(null) } })[0].text, /모이지/);
  assert.deepEqual(St.watch({ ...calm, live: null, yesterday: null, before: null, week: null, prior: null }), []);
});
test('답만 오는 물음도 한 줄로 묶고, 모르는 사람 수는 지어내지 않는다', async () => {
  const { s } = open((what) =>
      what === 'sums'
        ? [
            {
              day: 20261226,
              add: { 'come.day': [20, 0, 0, 0], 'ask.a:yes': [0, 3, 0, 0], 'town.folk-1': [9, 0, 0, 0] },
            },
            { day: 20261227, add: { 'come.day': [30, 0, 0, 0], 'ask.a:yes': [0, 2, 0, 0], 'ask.a:no': [0, 1, 0, 0] } },
          ]
        : {},
    ),
    v = await s.view({ view: 'play', span: 7 }),
    [r] = v.rows;
  assert.deepEqual([v.days, v.come, v.rows.length], [2, 50, 1]);
  assert.deepEqual([r.key, r.how, St.timesOf(r)], ['ask.a', 'once', 6]);
  assert.deepEqual(
    r.answers.map((a) => [a.answer, a.n]),
    [
      ['yes', 5],
      ['no', 1],
    ],
  );
  assert.equal(r.users, null, '하루에 두 답을 고른 사람이 있을 수 있어 더하지 않는다');
  assert.equal(St.reachOf(r, v.come), '세지 않음');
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
  assert.deepEqual((await v.stats('stats/sums?from=20261221&to=20261227&kind=come%2Ctime')).x, {
    what: 'sums',
    q: { from: 20261221, to: 20261227, kind: 'come,time' },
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
test('게임의 이름표에서 종류, 이름, 답, 칸의 이름을 찾고 틀린 모양은 버린다', async () => {
  const plays = {
      kinds: { ask: '물음', bad: 3 },
      list: [
        { key: 'ask.a', kind: 'ask', name: '가', picks: { yes: '그래', no: null } },
        { key: 'town.folk-3', name: '식구: 30명대' },
        { key: 7, name: 'x' },
        null,
      ],
      lands: { z: '새 고장' },
    },
    { s } = open(
      (what) =>
        what === 'sums'
          ? [
              {
                day: 20261227,
                add: Object.fromEntries(
                  Object.entries({
                    'land-z': 9,
                    'land-home': 6,
                    'land-q': 2,
                    'land-r': 1,
                    'folk-3': 18,
                    'era-1': 18,
                  }).map(([k, n]) => ['town.' + k, [n, 0, 0, 0]]),
                ),
              },
            ]
          : {},
      { names: () => ({ plays, eras: [{ id: 1, name: '첫' }], lands: [] }) },
    ),
    v = await s.view({ view: 'village' }),
    say = (what) => v.groups.find((g) => g.what === what).bins.map(([k, n]) => [St.binName(v, k), n]);
  assert.equal(v.names.play['ask.a:yes'], '그래');
  assert.ok(!('bad' in v.names.play) && !('ask.a:no' in v.names.play));
  assert.deepEqual(
    v.groups.map((g) => g.what),
    ['era', 'land', 'folk'],
  );
  assert.deepEqual(say('land'), [
    ['새 고장', 9],
    ['처음의 땅', 6],
    ['다섯 곳보다 적은 칸들', 3],
  ]);
  assert.deepEqual([say('folk'), say('era'), v.all], [[['30명대', 18]], [['첫', 18]], 18]);
  for (const x of [null, [], 'x', { list: 3 }]) assert.deepEqual(St.playNames(x), {});
});
test('셀 수 없는 비율은 지어내지 않고, 끝까지 간 비율은 닫힌 것 가운데로 센다', async () => {
  const { s } = open((what) =>
      what === 'sums'
        ? [
            {
              day: 20261227,
              add: {
                'one.a': [0, 44, 0, 0],
                'menu.a': [90, 0, 0, 0],
                'come.day': [40, 0, 0, 0],
                'trip.a': [50, 25, 15, 400, 20],
                'trip.b': [40, 0, 30, 60],
                'first.a': [9, 0, 0, 0],
                'sad.seen': [9, 0, 0, 0],
              },
            },
          ]
        : {},
    ),
    { rows } = await s.view({ view: 'play' }),
    of = (k) => rows.find((r) => r.key === k),
    say = (k) => [St.timesOf(of(k)), St.doneOf(of(k)), St.eachOf(of(k))],
    x = '세지 않음';
  assert.equal(rows.length, 4, '첫걸음과 슬픈 장면은 놀 거리가 아니다');
  assert.deepEqual(say('one.a'), [44, x, x]);
  assert.deepEqual(say('menu.a'), [90, x, x]);
  assert.deepEqual(say('trip.a'), [50, '63%', '10초']);
  assert.deepEqual([St.reachOf(of('trip.a'), 40), St.eachDay(of('trip.a'))], ['50%', '2.5번']);
  assert.deepEqual(say('trip.b'), [40, '0%', '2초']);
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
  const { s } = open(() => ({ trial: true, online: 2 })),
    v = await s.view();
  assert.deepEqual([v.fake, v.trial], [false, true]);
  assert.match((await s.forAgent({ view: 'people' })).자료, /시험 계정에서만/);
  const { s: all } = open(() => ({ online: 2 }));
  assert.equal((await all.view()).trial, false);
});
