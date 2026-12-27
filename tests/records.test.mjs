import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Conflict, leaks, openRecords } from '../packages/records/index.mjs';
import { fileStore } from '../packages/records/file-store.mjs';
// 모두 시험을 위해 지어낸 자료다. 실제 이용자의 문의가 아니다
const kim = { person: '시험 운영자 가' },
  lee = { person: '시험 운영자 나' },
  bot = (agent) => ({ ...kim, agent, engine: 'claude' });
const open = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'rec-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return openRecords(fileStore(d));
};
test('공지: 초안은 담당이 쓰고, 사람이 허락해야 나간다', async (t) => {
  const r = open(t);
  let q = await r.create('notice', { title: '시험 공지' }, bot('news'));
  q = await r.edit(q.id, 1, { body: '지어낸 글', at: '2027-01-01' }, bot('news'));
  await assert.rejects(r.finish(q.id, q.version, bot('news')), /허락/);
  await assert.rejects(r.approve(q.id, q.version, bot('lead')), /사람만/);
  q = await r.approve(q.id, q.version, kim);
  const again = await r.edit(q.id, q.version, { body: '바뀐 글' }, bot('news'));
  assert.equal(again.approved, null);
  await assert.rejects(r.finish(q.id, again.version, kim), /허락/);
  q = await r.approve(q.id, again.version, kim);
  q = await r.finish(q.id, q.version, kim);
  assert.equal(q.state, 'sent');
  assert.deepEqual([q.log[1].person, q.log[1].agent, q.log[1].engine], [kim.person, 'news', 'claude']);
  await assert.rejects(r.edit(q.id, q.version, { body: 'x' }, kim), /끝난/);
  await assert.rejects(r.create('inquiry', {}, kim), /모르는/);
});
test('두 사람이 함께 고치면 뒤의 것을 막는다', async (t) => {
  const r = open(t),
    n = await r.create('notice', { title: '시험 공지' }, kim),
    l = await Promise.allSettled([r.edit(n.id, 1, { body: '가' }, kim), r.edit(n.id, 1, { body: '나' }, lee)]);
  assert.deepEqual(l.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assert.ok(l.find((x) => x.reason).reason instanceof Conflict);
  await assert.rejects(r.create('notice', {}, {}), /누가/);
  assert.equal((await r.list('notice')).length, 1);
});
test('이벤트: 만든 담당은 점검할 수 없고, 점검이 모두 되어야 허락한다', async (t) => {
  const r = open(t);
  let e = await r.create(
    'event',
    { title: '시험 잔치', start: '2027-02-06', end: '2027-02-08', reward: '등불' },
    bot('event'),
  );
  await assert.rejects(r.check(e.id, 1, 'start', true, '', bot('event')), /스스로/);
  await assert.rejects(r.approve(e.id, 1, kim), /점검/);
  for (const c of ['start', 'reward', 'end']) e = await r.check(e.id, e.version, c, true, '', bot('lead'));
  e = await r.approve(e.id, e.version, kim);
  assert.ok(e.approved);
  e = await r.edit(e.id, e.version, { reward: '꽃' }, bot('event'));
  assert.deepEqual([e.checks, e.approved], [{}, null]);
  await assert.rejects(r.edit(e.id, e.version, { admin: 1 }, kim), /넣을 수 없는/);
});
test('개발 중에는 절차를 꺼도 기록은 남는다', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'rec-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  const r = openRecords(fileStore(d), { strict: false });
  let e = await r.create('event', { title: '시험 잔치' }, bot('event'));
  await r.edit(e.id, 1, { reward: '등불' }, bot('event'));
  e = await r.check(e.id, 1, 'start', true, '', bot('event'));
  assert.ok(e.checks.start.ok);
  e = await r.finish(e.id, 1, bot('event'));
  assert.equal(e.state, 'opened');
  assert.equal(e.log.length, 4);
});
test('넘기는 글에 원문과 연락처가 섞이면 막는다', () => {
  const b = ['저는 어제 저녁부터 배가 전혀 움직이지 않아요'];
  assert.equal(leaks('배를 눌러도 떠나지 않는다', b), null);
  assert.ok(leaks('이용자 말: 어제 저녁부터 배가 전혀 움직이지', b));
  assert.ok(leaks('a@b.co', []));
  assert.ok(leaks('010-1234-5678', []));
});
