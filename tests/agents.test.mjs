import test from 'node:test'; import assert from 'node:assert/strict';
import { isEvent, needsPerson, refuseAgent, stateOf } from '../packages/protocol/agents.mjs';
const a = { id: 'balance', name: '밸런스 담당', job: '숫자를 고친다', engine: 'claude', tools: ['read_values', 'set_value'] }, e = (type, at, more = {}) => ({ type, at, agent: 'balance', run: 'r1', ...more });
test('담당의 정의', () => { assert.equal(refuseAgent(a), null); for (const x of [null, { ...a, id: 'A b' }, { ...a, engine: 'x' }, { ...a, tools: ['bash'] }, { ...a, tools: ['toString'] }, { ...a, tools: ['undo', 'undo'] }, { ...a, admin: true }]) assert.ok(refuseAgent(x)); });
test('공개와 모르는 도구는 사람이 허락한다', () => { assert.ok(needsPerson('request_release')); assert.ok(needsPerson('bash')); assert.ok(!needsPerson('set_value')); });
test('상태는 이벤트로만 바뀐다', () => {
  const l = [e('started', 1, { task: '견주기' }), e('tool', 2, { tool: 'simulate' }), e('asked', 3, { tool: 'request_release', ask: 'q1' }), e('answered', 4, { ask: 'q1', allow: true }), e('result', 5, { kind: 'draft', ref: 'camera' }), e('finished', 6)];
  assert.ok(l.every(isEvent)); assert.equal(stateOf(l, 2).balance.state, 'working'); assert.equal(stateOf(l, 3).balance.state, 'waiting'); assert.equal(stateOf(l).balance.state, 'done'); assert.equal(stateOf(l).balance.results.length, 1);
  assert.equal(stateOf([...l, e('started', 7, { run: 'r2', task: '새 일' }), e('failed', 8, { why: '늦은 소식' })]).balance.state, 'working'); assert.ok(!isEvent(e('progress', 1))); assert.deepEqual(stateOf([]), {});
});
