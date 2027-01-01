import { giftDoc, matches, pour, refuseGift, refuseItems, sayItem, startBags } from '../packages/gifts/index.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fit, level, said, openHelp, readOut, sheet, snap, within } from '../packages/schema/sheet.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { listNumbers, readValue, writeValues } from '../packages/game-data/index.mjs';
import { refuse, RULES, VALUES } from '../packages/schema/index.mjs';
import { makeCatalog } from '../packages/schema/make.mjs';
import { learnWeather, refuseGm, WEATHER } from '../packages/gm/index.mjs';
import { catalog } from '../packages/schema/index.mjs';
import { openCatalog, under } from '../apps/server/catalog.mjs';
import { moreFiles, tuningRules, tuningValues } from '../packages/schema/tuning.mjs';
import { openDraft } from '../apps/server/draft.mjs';
import { draftIssue, sendIssue } from '../packages/github/issue.mjs';
import { forGame, TAG } from '../packages/protocol/index.mjs';
const src = `// 머리말\nexport const CAMERA = {\n  start: [0.5, 0.6], // 처음\n  far: 0.4, bend: [[2.1, 0.5], [1.4, -0.4]],\n  sum: 1 + 2, "near": .9,\n};\n`;
test('숫자 글자만 바뀌고 주석과 모양은 남는다', () => {
  assert.equal(
    writeValues(src, { 'CAMERA.start.1': 0.65, 'CAMERA.bend.1.1': 0.3, 'CAMERA.far': 0.35 }),
    src.replace('0.6]', '0.65]').replace('-0.4', '0.3').replace('far: 0.4', 'far: 0.35'),
  );
  assert.equal(readValue(src, 'CAMERA.bend.1.1'), -0.4);
  assert.equal(readValue(src, 'CAMERA.near'), 0.9);
});
test('식, 없는 자리, 숫자가 아닌 값은 막는다', () => {
  assert.throws(() => writeValues(src, { 'CAMERA.sum': 3 }), /식이다/);
  assert.throws(() => readValue(src, 'CAMERA.nope'));
  assert.throws(() => readValue(src, 'CAMERA.start.7'));
  assert.throws(() => readValue(src, 'CAMERA.constructor'));
  assert.throws(() => writeValues(src, { 'CAMERA.far': NaN }));
});
test('범위와 값 사이의 규칙', () => {
  assert.equal(refuse('CAMERA.far', 0.35), null);
  assert.ok(refuse('CAMERA.far', 9));
  assert.ok(refuse('CAMERA.far', '0.4'));
  assert.ok(refuse('TUNING.spark', 1));
  assert.ok(refuse('CAMERA.far', 0.355));
  const at = { 'CAMERA.far': 0.4, 'CAMERA.near': 0.9, 'CAMERA.start.0': 0.5, 'CAMERA.start.1': 0.95 };
  assert.match(
    RULES[0]((id) => at[id]),
    /처음 크기/,
  );
  assert.equal(new Set(VALUES.map((v) => v.id)).size, VALUES.length);
});
test('정해 둔 말만 게임에 닿는다', () => {
  assert.ok(forGame({ tag: TAG, type: 'set', id: 'CAMERA.far', value: 1 }));
  for (const m of [
    null,
    'x',
    { tag: TAG, type: 'toString' },
    { tag: TAG, type: 'set', id: 'S.food', value: 1 },
    { tag: TAG, type: 'set', id: 'TUNING', value: 1 },
    { tag: TAG, type: 'set', id: 'CAMERA.far', value: { x: 1 } },
    { tag: TAG, type: 'set', id: 'CAMERA.far', value: NaN },
  ])
    assert.ok(!forGame(m));
});
test('이슈 글과 보내는 모양', async () => {
  const i = draftIssue({
    repo: 'a/b',
    ref: 'main',
    commit: 'abc',
    rows: [{ id: 'CAMERA.far', name: '가장 멀리', file: 'data/camera.js', from: 0.4, to: 0.35 }],
    diff: '-a\n+b',
  });
  assert.match(i.title, /^\[운영툴\]/);
  let got;
  await sendIssue(i, {
    run: async (args, input) => {
      got = [args, JSON.parse(input)];
      return {};
    },
  });
  assert.equal(got[0][3], 'repos/a/b/issues');
  assert.equal(got[1].title, i.title);
  for (const repo of ['../x', 'a/..', 'a', 'a/b/c'])
    assert.throws(() => sendIssue({ ...i, repo }, { run: () => assert.fail('보내면 안 된다') }), /이상하다/);
});
const tun = `export const TUNING = { rain: 0.2, most: 5, half: 2 };\nconst made = (x) => x * 3;\nexport const FOES = [{ id: 'a', name: '곰', power: 3, el: 2, text: '힘이 3이다' }, { id: 'b', name: '범', power: 7, el: 1 }];\nexport const TRIP = { most: TUNING.most, lv: [4, 10], sum: 1 + 2, list: made(4) };\n`;
const words = {
  groups: { 날: { rain: '비가 올 가망', most: '능력의 끝' } },
  roots: { FOES: ['싸움', '괴물'], TRIP: ['길', '여행'] },
  words: { power: '힘', lv: '단계' },
  lists: {},
  lock: ['*.el'],
  order: [['TRIP.lv.0', 'TRIP.lv.1']],
  max: { 'TUNING.most': 6 },
  reload: [],
};
test('설정 파일의 숫자를 저절로 찾는다', () => {
  assert.deepEqual(
    listNumbers(tun).map((x) => x.id),
    [
      'TUNING.rain',
      'TUNING.most',
      'TUNING.half',
      'FOES.0.power',
      'FOES.0.el',
      'FOES.1.power',
      'FOES.1.el',
      'TRIP.lv.0',
      'TRIP.lv.1',
    ],
  );
  assert.deepEqual(listNumbers(tun).find((x) => x.id === 'TUNING.most').also, ['TRIP.most']);
  for (const x of listNumbers(tun)) assert.equal(readValue(tun, x.id), x.value);
});
test('이름표로 이름과 범위를 붙이고, 없으면 적힌 이름을 쓴다', () => {
  const v = tuningValues(tun, words),
    at = (id) => v.find((x) => x.id === id);
  assert.equal(at('TUNING.rain').full, '비가 올 가망');
  assert.deepEqual([at('TUNING.rain').min, at('TUNING.rain').max], [0, 1]);
  assert.equal(at('TUNING.most').max, 6);
  assert.equal(at('FOES.0.power').full, '괴물 · 곰 · 힘');
  assert.match(at('FOES.0.power').hint, /설명 글/);
  assert.equal(at('FOES.0.el'), undefined);
  for (const bad of [null, [], 'x', { lock: 3, words: [], groups: { a: null } }]) {
    const l = tuningValues(tun, bad);
    assert.equal(l.length, 9);
    assert.equal(l[0].full, 'rain');
  }
});
test('설정값 초안: 막고, 되돌리고, 모두 원래대로', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ops-d-')),
    v = tuningValues(tun, words),
    game = { ref: 'main', commit: 'c'.repeat(40), source: async () => tun },
    open = () => openDraft(game, join(dir, 'd.json'), catalog(v, tuningRules(v, words))),
    d = await open(),
    at = (id) => d.state().values.find((x) => x.id === id).value;
  await d.run({ type: 'set', id: 'FOES.1.power', value: 9 });
  await assert.rejects(d.run({ type: 'set', id: 'TRIP.lv.0', value: 10 }), /작아야/);
  await assert.rejects(d.run({ type: 'set', id: 'FOES.0.el', value: 1 }), /목록에 없다/);
  await assert.rejects(d.run({ type: 'set', id: 'FOES.0.power', value: 3.5 }), /씩만/);
  assert.equal(readValue((await d.files())['data/tuning.js'], 'FOES.1.power'), 9);
  assert.equal(d.rows()[0].name, '괴물 · 범 · 힘');
  assert.equal((await d.diff()).split('\n').length, 5);
  await d.run({ type: 'reset', file: 'data/tuning.js' });
  assert.equal(at('FOES.1.power'), 7);
  await d.run({ type: 'undo' });
  assert.equal(at('FOES.1.power'), 9);
  const again = await open();
  assert.equal(again.state().changed, 1);
  rmSync(dir, { recursive: true });
});
const heaven = `export const SKY = { leaves: { n: 1, way: 15 }, fog: { haze: 0.25, odd: 3 }, sleet: { n: 1.2, way: -10, deep: { n: 1 } } };\n`,
  wx = `export const WEATHER = [{ id: 'fog', name: '안개' }, { id: 'sleet', name: '진눈깨비', gain: [1, 1] }, { id: 'x y', name: '이상' }];\n`;
test('하늘: 약속한 칸만 막대가 되고, 게임의 날씨가 GM 단추가 된다', () => {
  const c = makeCatalog({ names: null, tuning: wx, sky: heaven });
  assert.deepEqual(
    c.VALUES.filter((v) => v.id.startsWith('SKY.')).map((v) => v.full),
    ['가을 낙엽 · 밀도', '가을 낙엽 · 방향', '안개 · 뿌연 정도', '진눈깨비 · 밀도', '진눈깨비 · 방향'],
  );
  assert.equal(c.refuse('SKY.sleet.way', -80), null);
  assert.ok(c.refuse('SKY.sleet.way', -81));
  assert.ok(c.refuse('SKY.fog.odd', 1));
  assert.equal(
    makeCatalog({ names: null, tuning: wx, sky: null }).VALUES.some((v) => v.id.startsWith('SKY.')),
    false,
  );
  assert.deepEqual(
    c.weather.map((w) => w.id),
    ['fog', 'sleet'],
  );
  const was = Object.entries(WEATHER).map(([id, name]) => ({ id, name }));
  learnWeather(c.weather);
  assert.equal(refuseGm({ type: 'weather', to: 'sleet' }), null);
  assert.ok(refuseGm({ type: 'weather', to: 'rain' }));
  learnWeather(was);
  assert.equal(refuseGm({ type: 'weather', to: 'rain' }), null);
});
test('설정 판: 차례가 있으면 선, 견줄 것은 막대, 홀로면 하나로 묶고 빠뜨리지 않는다', () => {
  const v = (id, part, name, more = {}) => ({
    id,
    group: 'ㄱ',
    part,
    name,
    full: part ? `${part} · ${name}` : name,
    min: 0,
    max: 4,
    step: 0.1,
    base: 1,
    value: 1,
    ...more,
  });
  const l = [
      v('a', '', '양 · 봄'),
      v('b', '', '양 · 여름'),
      v('c', '', '비 올 가망', { max: 1 }),
      v('d', '짐승 · 곰', '힘'),
      v('e', '짐승 · 범', '힘'),
      v('f', '집 · 헛간', '값 · 1단계 · 돌'),
      v('g', '집 · 헛간', '값 · 2단계 · 돌'),
      v('h', '홀로', '홀로'),
    ],
    s = sheet(l);
  assert.deepEqual(
    s.map((x) => [x.name, x.cards.map((c) => [c.title, c.kind, c.items.map((i) => i.label).join()])]),
    [
      [
        '바탕',
        [
          ['양', 'line', '봄,여름'],
          ['비 올 가망', 'one', '비 올 가망'],
          ['홀로', 'one', '홀로'],
        ],
      ],
      ['집 · 헛간', [['값 · 돌', 'line', '1단계,2단계']]],
      ['짐승', [['힘', 'bars', '곰,범']]],
    ],
  );
  assert.equal(readOut(l[2], 0.18), '100번에 18번꼴');
  assert.equal(readOut(l[2], 0.0015), '1000번에 1.5번꼴');
  const t = v('t', '', '거두는 배수');
  assert.equal(readOut(t, 1.15), '15% 늘린다');
  assert.equal(readOut(t, 0.8), '20% 줄인다');
  assert.equal(readOut(t, 1), '그대로');
  assert.equal(snap(l[0], 1.26), 1.3);
  assert.equal(snap(l[0], 99), 4);
  assert.ok(Math.abs(within(0.5, 2) - 0.75) < 1e-9);
  const hp = openHelp({ say: { 'a.*': { say: '넓은 것' }, 'a.b': { say: '꼭 맞는 것' } } });
  assert.equal(hp.of('a.b').say, '꼭 맞는 것');
  assert.equal(hp.of('a.c').say, '넓은 것');
  assert.equal(hp.of('b'), null);
  assert.equal(openHelp(null).of('a'), null);
});
test('여러 값을 한 번에: 하나라도 안 되면 모두 넣지 않고, 되돌리기는 한 번이다', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'ops-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  const s = 'export const T = { a: 1, b: 2 };\n',
    V = ['a', 'b'].map((k) => ({ id: `T.${k}`, file: 'x.js', name: k, min: 0, max: 9, step: 1 }));
  const o = await openDraft(
      { ref: 'r', commit: 'c'.repeat(40), source: async () => s },
      join(d, 'x.json'),
      catalog(V, [(get) => (get('T.a') < get('T.b') ? null : '「a」는 「b」보다 작아야 한다')]),
    ),
    now = (x) => x.values.map((v) => v.value);
  assert.deepEqual(now(await o.run({ type: 'many', set: { 'T.a': 5, 'T.b': 6 } })), [5, 6]);
  await assert.rejects(o.run({ type: 'many', set: { 'T.a': 1, 'T.b': 99 } }), /b: 0부터 9까지만/);
  await assert.rejects(o.run({ type: 'many', set: { 'T.a': 7 } }), /작아야/);
  await assert.rejects(o.run({ type: 'many', set: { 'T.z': 7 } }), /목록에 없다/);
  assert.deepEqual(now(o.state()), [5, 6]);
  const n = o.state().log.length;
  await o.run({ type: 'many', set: null });
  assert.equal(o.state().log.length, n);
  assert.deepEqual(now(await o.run({ type: 'undo' })), [1, 2]);
});
test('선물: 이름의 일부나 첫소리로 찾고, 모양이 다르면 막는다', () => {
  const v = { village: '솔숲', god: '새벽 별', tribe: '물가 부족' };
  assert.ok(matches(v, 'tribe', '물가부'));
  assert.ok(matches(v, 'god', 'ㅅㅂㅂ'));
  assert.ok(matches(v, 'any', '솔'));
  assert.ok(!matches(v, 'god', '물가'));
  assert.ok(!matches(v, 'any', ' '));
  const g = { to: { by: 'god', name: ' 새벽 ' }, from: '하늘', note: '', items: [{ kind: 'goods', id: 'food', n: 3 }] };
  assert.equal(refuseGift(g), null);
  for (const [bad, why] of [
    [{ to: { by: 'mail', name: 'ㄱ' } }, /받을 곳/],
    [{ to: { by: 'god', name: ' ' } }, /받을 곳/],
    [{ items: [] }, /하나는/],
    [{ items: Array(21).fill(g.items[0]) }, /20가지/],
    [{ note: '<b>' }, /한마디/],
    [{ from: '' }, /보내는 이/],
    [{ items: [{ kind: 'goods', id: 'food', n: 0 }] }, /모양/],
    [{ items: [{ kind: 'goods', id: 'food', n: 1, x: 1 }] }, /모양/],
    [{ x: 1 }, /모양/],
  ])
    assert.match(refuseGift({ ...g, ...bad }) ?? '', why);
  assert.deepEqual(giftDoc(g, 'g1').to, { by: 'god', name: '새벽' });
  assert.equal(
    sayItem({ kind: 'c', id: '1', n: 2, el: 0, lv: 1 }, [
      {
        kind: 'c',
        most: 5,
        items: [{ id: '1', name: '옷' }],
        pick: { el: [{ id: 0, name: '불' }], lv: [{ id: 1, name: '1단계' }] },
      },
    ]),
    '불 옷 1단계 × 2',
  );
});
test('마을 이름: 열두 자까지, 화면의 코드가 될 글자는 막는다', () => {
  assert.equal(refuseGm({ type: 'village', name: '솔바람골' }), null);
  for (const name of ['', '  ', '가'.repeat(13), '<b>', 3])
    assert.match(refuseGm({ type: 'village', name }) ?? '', /맞지 않는다/);
});

const pack = `export const M = [{ id: 'a', name: '곰', el: 1, ok: true, c: '#aabbcc' }];
export const D = [[['clear', 0.4], ['rain', 0.35], ['fog', 0.25]]];
`;
const packNames = {
  files: { 'src/sim/x.js': ['M', 'D'], '../secret.js': ['M'], 'src/../y.js': ['M'] },
  picks: { 'M.*.el': { 0: '나무', 1: '불' } },
  open: ['M.*.name', 'M.*.ok', 'M.*.c'],
  sums: ['D.0'],
  lock: ['M.*'],
  roots: { M: ['짐승', '괴물'], D: ['날씨', '올 가망'] },
  words: { el: '속성', clear: '맑음', 'D.#.#.#': '' },
};
test('숫자가 아닌 값: 고르기, 켜고 끄기, 글, 색을 저마다의 규칙으로만 바꾼다', () => {
  assert.deepEqual(
    moreFiles(packNames).map(([f]) => f),
    ['src/sim/x.js'],
  );
  const c = makeCatalog({
    names: packNames,
    tuning: 'export const T = { a: 1 };',
    sky: null,
    more: { 'src/sim/x.js': pack },
  });
  assert.deepEqual(
    c.VALUES.filter((v) => v.type).map((v) => [v.id, v.type]),
    [
      ['M.0.name', 'text'],
      ['M.0.el', 'pick'],
      ['M.0.ok', 'bool'],
      ['M.0.c', 'color'],
    ],
  );
  assert.equal(c.find('M.0.id'), undefined);
  assert.equal(c.find('D.0.0.1').full, '올 가망 · 1번째 · 맑음');
  for (const [id, good, bad] of [
    ['M.0.el', 0, 2],
    ['M.0.ok', false, 0],
    ['M.0.c', '#010203', 'red'],
    ['M.0.name', '큰 곰', '<img>'],
  ]) {
    assert.equal(c.refuse(id, good), null);
    assert.ok(c.refuse(id, bad));
  }
  for (const bad of ['', ' ', ' 곰', "곰'", '곰\n', '가'.repeat(15), 3]) assert.ok(c.refuse('M.0.name', bad));
  const v = c.find('M.0.name');
  assert.equal(fit(v, ' <b>큰 곰</b> '), 'b큰 곰/b');
  assert.equal(fit(v, '<>'), undefined);
  assert.equal(said(c.find('M.0.el'), 1), '불');
  const out = writeValues(pack, { 'M.0.name': "it's \\", 'M.0.el': 0, 'M.0.ok': false, 'D.0.1.1': 0.5 });
  assert.ok(out.includes("name: 'it\\'s \\\\', el: 0, ok: false"));
  assert.ok(out.includes("['rain', 0.5]"));
  assert.throws(() => writeValues(pack, { 'M.0.name': 3 }), /갈래/);
  assert.throws(() => writeValues(pack, { 'M.0.name': 'a\nb' }), /쓸 수 없는/);
});
test('합이 정해진 묶음: 하나를 바꾸면 나머지가 맞춰지고, 어긋난 합은 막는다', () => {
  const c = makeCatalog({
      names: packNames,
      tuning: 'export const T = { a: 1 };',
      sky: null,
      more: { 'src/sim/x.js': pack },
    }),
    l = c.VALUES.filter((v) => v.sum),
    was = { 'D.0.0.1': 0.4, 'D.0.1.1': 0.35, 'D.0.2.1': 0.25 },
    total = (o) =>
      +Object.values(o)
        .reduce((a, b) => a + b, 0)
        .toFixed(6);
  assert.equal(l.length, 3);
  for (let x = 0; x <= 100; x++) {
    const o = level(l, (v) => was[v.id], 'D.0.1.1', x / 100);
    assert.equal(total(o), 1);
    assert.equal(o['D.0.1.1'], x / 100);
    assert.ok(l.every((v) => c.refuse(v.id, o[v.id]) === null));
  }
  assert.equal(total(level(l, (v) => (v.id === 'D.0.0.1' ? 1 : 0), 'D.0.0.1', 0.5)), 1);
  const rule = (o) => c.RULES.map((r) => r((id) => o[id])).find(Boolean);
  assert.equal(rule(was), undefined);
  assert.match(rule({ ...was, 'D.0.0.1': 0.9 }), /100%/);
});
test('이름표 보태기: 같은 칸은 게임의 것이 이긴다', () => {
  assert.deepEqual(under({ a: { x: 1 }, l: [1] }, { a: { x: 2, y: 3 }, l: [1, 2], b: 4 }), {
    a: { x: 1, y: 3 },
    l: [1, 2],
    b: 4,
  });
  assert.equal(under(null, undefined), null);
  assert.deepEqual(under(null, { a: 1 }), { a: 1 });
});

test('보따리: 합을 보고, 넘치면 조금도 담지 않는다', () => {
  const groups = [
      { kind: 'goods', most: 500, items: [{ id: 'food', name: '먹을거리' }] },
      { kind: 'cloth', most: 10, pick: { lv: [{ id: 1, name: '1단계' }] }, items: [{ id: '3', name: '두루마기' }] },
    ],
    bag = (n, id = 'food') => ({ name: '가', items: [{ kind: 'goods', id, n }] }),
    had = [{ kind: 'goods', id: 'food', n: 300 }];
  assert.equal(pour(had, bag(200), groups).items[0].n, 500);
  assert.match(pour(had, bag(201), groups).why, /한도/);
  assert.equal(had[0].n, 300);
  assert.match(pour([], bag(1, 'gone'), groups).why, /없는 것/);
  const l = startBags(groups);
  assert.ok(l.every((b) => pour([], b, groups).items));
  assert.deepEqual(l.find((b) => b.id === 'style').items, [{ kind: 'cloth', id: '3', n: 1, lv: 1 }]);
});

test('이름표의 min으로 0까지 내리고, 켜고 끄는 숫자는 골라서 끈다', () => {
  const src = 'export const M = { show: 1, bone: 3, tries: 3 };',
    of = (names) => Object.fromEntries(tuningValues(src, names).map((v) => [v.id, v]));
  assert.equal(of({})['M.bone'].min, 1);
  const l = of({ min: { 'M.bone': 0, 'M.tries': 5 }, picks: { 'M.show': { 0: '꺼짐', 1: '켜짐' } } });
  assert.equal(l['M.bone'].min, 0);
  assert.equal(l['M.tries'].min, 3); // 지금 값보다 높은 끝은 듣지 않는다
  assert.deepEqual(
    l['M.show'].picks.map((x) => x.value),
    [0, 1],
  );
});

test('새 파일의 운영 칸: 이름표의 묶음을 스스로 찾고, 게임이 적어 둔 칸과 끝만 보인다', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ops-cat-')),
    put = async (f, t) => (await mkdir(join(dir, f, '..'), { recursive: true }), writeFile(join(dir, f), t)),
    num = (key, min, max) => ({ key, type: 'number', min, max });
  await put('data/tuning.js', 'export const T = { a: 3 };');
  await put(
    'data/one.js',
    'export const LAMP = { show: 1, oil: 4, won: 900 };\nexport const DAYS = [{ wax: 2 }];\nexport const HID = { z: 1 };',
  );
  await put('data/two.js', 'export const LAMP = { show: 0 };');
  await put(
    'data/names.json',
    JSON.stringify({
      roots: { T: ['가', '나'], LAMP: ['마을', '등불'], DAYS: ['마을', '날마다'] },
      words: { 'LAMP.show': '보이기', 'LAMP.oil': '기름', 'DAYS.0.wax': '날마다 · 첫날의 밀랍' },
    }),
  );
  const controls = [{ key: 'LAMP.show', type: 'switch' }, num('LAMP.oil', 0, 7), num('DAYS.0.wax', 1, 5)];
  const game = { dir, source: (f) => readFile(join(dir, f), 'utf8') },
    seen = async () => (await openCatalog(game, join(dir, 'none'))).VALUES.filter((v) => /one|two/.test(v.file));
  await put('ops/release.json', JSON.stringify({ features: [{ controls }] }));
  assert.deepEqual(
    (await seen()).map((v) => [v.id, v.file, v.name, v.type ?? [v.min, v.max]]),
    [
      ['LAMP.show', 'data/one.js', '보이기', 'pick'],
      ['LAMP.oil', 'data/one.js', '기름', [0, 7]],
      ['DAYS.0.wax', 'data/one.js', '첫날의 밀랍', [1, 5]],
    ],
  );
  await put('ops/release.json', '{'); // 적어 둔 것이 없거나 깨졌으면 모두 보인다
  assert.equal((await seen()).length, 4);
  await rm(dir, { recursive: true });
});
test('닫아 둔 묶음은 보내지도 담지도 못한다', () => {
  const g = [{ kind: 'land', name: '맵', most: 1, items: [{ id: 'a', name: '가' }], shut: '지금은 받지 못한다' }],
    items = [{ kind: 'land', id: 'a', n: 1 }];
  assert.match(refuseItems(items, g), /받지 못한다/);
  assert.match(pour([], { name: '꾸러미', items }, g).why, /받지 못한다/);
});
