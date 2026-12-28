// 버전: 적힌 목록의 모양, 새 판 살피기, 새 게임으로 바꾸기. 게임은 지어낸 작은 것이고 바깥에 묻지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { config } from '../apps/server/config.mjs';
import { cleanNews } from '../apps/server/game-version.mjs';
import { start } from '../apps/server/index.mjs';
import { openVersion } from '../apps/server/version.mjs';
import { openService } from '../packages/service/index.mjs';
import { order, refuseList } from '../packages/versions/index.mjs';
const read = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const room = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'ops-ver-'));
  t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  return d;
};
const put = (dir, f, x) => {
  mkdirSync(dirname(join(dir, f)), { recursive: true });
  writeFileSync(join(dir, f), x);
};
test('적힌 버전이 모두 모양에 맞고, 맨 위가 지금 버전이다', () => {
  const l = read('packages/versions/list.json');
  assert.deepEqual(refuseList(l), l);
  assert.equal(l[0].v, read('package.json').version);
  assert.equal(new Set(l.map((x) => x.v)).size, l.length);
  assert.ok(order('0.10.0', '0.9.0') > 0);
  assert.deepEqual(
    refuseList([{ v: 'x' }, null, { ...l[0], items: [{ kind: 'constructor', text: 'x' }] }])[0].items,
    [],
  );
  assert.deepEqual(refuseList('x'), []);
});
test('운영툴의 새 판은 더 앞선 버전만 보이고, 저절로 받기를 적어 둔다', async (t) => {
  const root = room(t),
    work = join(root, 'workspace'),
    one = (v) => ({ v, day: '2026-01-01', title: 'x', items: [{ kind: 'new', text: 'y' }] }),
    B = 'b'.repeat(40),
    find = { newest: async () => B, notesOf: async () => [one('0.3.0'), one('0.2.0')] };
  put(root, 'packages/versions/list.json', JSON.stringify([one('0.2.0')]));
  await assert.rejects((await openVersion({ root, work, find })).look(), /폴더째/);
  put(root, 'installed.txt', 'a'.repeat(40));
  put(work, 'launch.json', '{"good":"x"}');
  const v = await openVersion({ root, work, find });
  assert.deepEqual([v.state().v, v.state().installed, v.state().auto, v.state().next], ['0.2.0', true, true, null]);
  assert.deepEqual(
    (await v.look()).next.list.map((x) => x.v),
    ['0.3.0'],
  );
  await v.auto(false);
  assert.deepEqual(JSON.parse(readFileSync(join(work, 'launch.json'), 'utf8')), { good: 'x', update: false });
  const cut = await openVersion({ root, work, find: { newest: async () => Promise.reject(new Error('x')) } });
  await assert.rejects(cut.look(), /인터넷/);
});
test('게임의 새 소식은 글만 남긴다', () => {
  const [a] = cleanNews([
    { id: 2, day: '2026.1.1', name: '가', say: 3, art: 'x', list: [['a', '나', 'go'], null] },
    { id: 'x' },
  ]);
  assert.deepEqual(a, { id: 2, day: '2026.1.1', name: '가', say: '', list: ['나'] });
  assert.deepEqual(cleanNews(null), []);
});
test('공개된 게임의 판을 물을 때 열쇠를 보내지 않는다', async () => {
  let seen;
  const f = async (u, o) => ((seen = { u, o }), Response.json({ version: 'a'.repeat(24) })),
    s = openService({ url: 'https://game.example', key: 'k'.repeat(40) }, { fetch: f });
  assert.equal(await s.version(), 'a'.repeat(24));
  assert.ok(!JSON.stringify(seen).includes('kkkk'));
  assert.equal(await openService({}, { fetch: f }).version(), null);
});
test('새 게임을 살피고 받는다. 지어지지 않으면 쓰던 게임이 남는다', { timeout: 120000 }, async (t) => {
  const d = room(t),
    from = join(d, 'from'),
    game = join(d, 'game'),
    git = (...a) =>
      execFileSync('git', ['-C', from, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], {
        encoding: 'utf8',
      }).trim();
  mkdirSync(from);
  git('init', '-q', '-b', 'main');
  git('config', 'core.autocrlf', 'false');
  put(from, 'tests/acceptance/save.mjs', 'export const makeSave = (n) => ({ food: n });\n');
  put(
    from,
    'data/camera.js',
    'export const CAMERA = { start: [0.5, 0.5], far: 0.3, near: 1, home: [0.5, 0.5], bend: [[1, 0], [1, 0]] };\n',
  );
  put(from, 'data/tuning.js', 'export const FOOD = 5; // 먹을거리\nexport const WOOD = 3; // 나무\n');
  const build =
    "import { readFileSync, writeFileSync } from 'node:fs';\nwriteFileSync('dist/index.html', '<!doctype html><html><head></head><body><script>\\n{\\n' + readFileSync('data/tuning.js', 'utf8').replace(/^export /gm, '') + '\\n}\\n</script></body></html>');\n";
  const make = (id, b = build) => {
    put(from, 'build.mjs', b);
    put(from, 'dist/index.html', `판 ${id}`);
    const l = Array.from({ length: id }, (_, i) => ({
      id: id - i,
      day: '2026.1.1',
      name: `소식 ${id - i}`,
      say: '',
      list: [['a', '일']],
    }));
    put(from, 'data/news.js', `export const NEWS = ${JSON.stringify(l)};\n`);
    git('add', '-A');
    git('commit', '-qm', `일 ${id}`);
    return git('rev-parse', 'HEAD');
  };
  const one = make(1);
  execFileSync('git', ['clone', '-q', '--no-checkout', from, game]);
  let version = createHash('sha256').update('판 1').digest('hex').slice(0, 24);
  const service = { state: () => ({}), version: async () => version },
    s = await start(
      { ...config({}), work: join(d, 'work'), game, port: 0, gamePort: 0 },
      {
        service,
        engine: { installed: async () => null, ask: async () => ({}) },
        send: async () => assert.fail('보내면 안 된다'),
      },
    );
  t.after(() => s.close());
  const home = s.studio,
    ask = async (path, data) => {
      const r = await fetch(home + path, {
        ...(data && {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: home },
          body: JSON.stringify(data),
        }),
      });
      return { ok: r.ok, x: await r.json() };
    },
    look = async () => (await ask('/api/version/game/look', {})).x.game,
    settle = async (to) => {
      for (let i = 0; i < 200; i++) {
        await new Promise((ok) => setTimeout(ok, 100));
        const r = await ask('/api/version').catch(() => null);
        if (r?.x.game.tried?.to === to) return r.x.game;
      }
      assert.fail('다시 열리지 않는다');
    };
  const g = (await ask('/api/version')).x.game;
  assert.deepEqual([g.commit, g.news.length, g.log.length, g.next], [one, 1, 1, null]);
  const same = await look();
  assert.deepEqual([same.next.to, same.open], [null, { commit: one, same: true }]);
  // 새 게임
  const two = make(2);
  assert.equal((await ask('/api/version/game/take', { to: two })).ok, false); // 살피기 전에는 바꾸지 않는다
  version = createHash('sha256').update('판 2').digest('hex').slice(0, 24);
  const seen = await look();
  assert.deepEqual(
    [seen.next.to, seen.next.news.map((x) => x.id), seen.next.log.map((x) => x.text), seen.open],
    [two, [2], ['일 2'], { commit: two, same: false }],
  );
  assert.equal((await ask('/api/version/game/take', { to: two })).ok, true);
  const now = await settle(two);
  assert.deepEqual([now.commit, now.tried.ok, s.game.commit, s.studio], [two, true, two, home]);
  assert.match(await (await fetch(s.play)).text(), /FOOD/);
  // 지어지지 않는 게임
  const three = make(3, 'throw new Error("x");\n');
  await look();
  const no = await ask('/api/version/game/take', { to: three });
  assert.match(no.x.why, /쓰던 게임을 그대로/);
  assert.equal((await ask('/api/version')).x.game.commit, two);
});
