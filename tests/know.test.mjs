// 지식: 글은 이 컴퓨터에만 남고, 지운 것은 되살릴 수 있고, 두 창에서 고쳐도 덮어쓰지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openKnow } from '../apps/server/know.mjs';
test('적고, 고치고, 휴지통에 넣고, 되살린다', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'ops 지식-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  let at = 1000;
  const k = await openKnow(d, { now: () => ++at }),
    page = { title: '눈 오는 날', group: '행사', pin: false, blocks: [{ type: 'paragraph' }], text: '괴물' },
    a = await k.save(page),
    b = await k.save({ ...page, title: '둘째' });
  assert.ok(!('blocks' in a) && a.rev === 1 && a.id !== b.id);
  const a2 = await k.save({ ...page, id: a.id, rev: 1, title: '눈 오는 밤' });
  assert.deepEqual([a2.id, a2.rev, a2.made], [a.id, 2, a.made]);
  await assert.rejects(k.save({ ...page, id: a.id, rev: 1 }), /다른 창/);
  await assert.rejects(k.save({ ...page, title: 'x'.repeat(81) }), /80자/);
  await assert.rejects(k.save({ ...page, id: '../agents' }), /없는 글/);
  await assert.rejects(k.erase({ id: a.id }), /휴지통/);
  await k.drop({ id: a.id });
  await assert.rejects(k.save({ ...page, id: a.id, rev: 2 }), /되살린/);
  await k.back({ id: a.id });
  await k.drop({ id: b.id });
  await k.erase({ id: b.id });
  writeFileSync(join(d, 'k-broken1.json'), '{');
  const again = await openKnow(d);
  assert.deepEqual([again.list().pages.map((x) => x.title), again.list().broken], [['눈 오는 밤'], ['k-broken1.json']]);
  assert.deepEqual(again.get({ id: a.id }).blocks, page.blocks);
  assert.deepEqual(readdirSync(d).sort(), [a.id + '.json', 'k-broken1.json'].sort()); // 읽지 못한 것도 지우지 않는다
});
