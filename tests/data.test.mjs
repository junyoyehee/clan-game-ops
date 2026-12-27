import test from 'node:test'; import assert from 'node:assert/strict';
import { readValue, writeValues } from '../packages/game-data/index.mjs';
import { refuse, RULES, VALUES } from '../packages/schema/index.mjs';
import { draftIssue, sendIssue } from '../packages/github/issue.mjs';
import { forGame, TAG } from '../packages/protocol/index.mjs';
const src = `// 머리말\nexport const CAMERA = {\n  start: [0.5, 0.6], // 처음\n  far: 0.4, bend: [[2.1, 0.5], [1.4, -0.4]],\n  sum: 1 + 2, "near": .9,\n};\n`;
test('숫자 글자만 바뀌고 주석과 모양은 남는다', () => {
  assert.equal(writeValues(src, { 'CAMERA.start.1': 0.65, 'CAMERA.bend.1.1': 0.3, 'CAMERA.far': 0.35 }), src.replace('0.6]', '0.65]').replace('-0.4', '0.3').replace('far: 0.4', 'far: 0.35'));
  assert.equal(readValue(src, 'CAMERA.bend.1.1'), -0.4); assert.equal(readValue(src, 'CAMERA.near'), 0.9);
});
test('식, 없는 자리, 숫자가 아닌 값은 막는다', () => {
  assert.throws(() => writeValues(src, { 'CAMERA.sum': 3 }), /식이다/); assert.throws(() => readValue(src, 'CAMERA.nope')); assert.throws(() => readValue(src, 'CAMERA.start.7')); assert.throws(() => readValue(src, 'CAMERA.constructor')); assert.throws(() => writeValues(src, { 'CAMERA.far': NaN }));
});
test('범위와 값 사이의 규칙', () => {
  assert.equal(refuse('CAMERA.far', 0.35), null); assert.ok(refuse('CAMERA.far', 9)); assert.ok(refuse('CAMERA.far', '0.4')); assert.ok(refuse('TUNING.spark', 1)); assert.ok(refuse('CAMERA.far', 0.355));
  const at = { 'CAMERA.far': 0.4, 'CAMERA.near': 0.9, 'CAMERA.start.0': 0.5, 'CAMERA.start.1': 0.95 }; assert.match(RULES[0]((id) => at[id]), /처음 크기/);
  assert.equal(new Set(VALUES.map((v) => v.id)).size, VALUES.length);
});
test('정해 둔 말만 게임에 닿는다', () => {
  assert.ok(forGame({ tag: TAG, type: 'set', id: 'CAMERA.far', value: 1 })); for (const m of [null, 'x', { tag: TAG, type: 'toString' }, { tag: TAG, type: 'set', id: 'S.food', value: 1 }, { tag: TAG, type: 'set', id: 'CAMERA.far', value: '1' }]) assert.ok(!forGame(m));
});
test('이슈 글과 보내는 모양', async () => {
  const i = draftIssue({ repo: 'a/b', ref: 'main', commit: 'abc', rows: [{ id: 'CAMERA.far', name: '가장 멀리', file: 'data/camera.js', from: 0.4, to: 0.35 }], diff: '-a\n+b' }); assert.match(i.title, /^\[운영툴\]/);
  let got; await sendIssue(i, { run: async (args, input) => { got = [args, JSON.parse(input)]; return {}; } }); assert.equal(got[0][3], 'repos/a/b/issues'); assert.equal(got[1].title, i.title); for (const repo of ['../x', 'a/..', 'a', 'a/b/c']) assert.throws(() => sendIssue({ ...i, repo }, { run: () => assert.fail('보내면 안 된다') }), /이상하다/);
});
