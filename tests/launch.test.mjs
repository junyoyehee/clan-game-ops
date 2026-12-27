// 두 번 눌러 켜기에서 막히던 곳: 줄바꿈이 바뀌는 컴퓨터, 이 컴퓨터만 믿는 인증서, 지어지지 않는 새 게임
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unpack } from '../apps/server/unpack.mjs';
import { fetchGame, look, openBuilt, running, Stop } from '../apps/launch/index.mjs';
import { typed } from '../apps/launch/ask.mjs';
import { openService } from '../packages/service/index.mjs';
const room = (t) => {
  const d = realpathSync.native(mkdtempSync(join(tmpdir(), 'ops 켜기-')));
  t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  return d;
};
test('줄바꿈을 바꾸는 컴퓨터에서도 담긴 그대로 꺼낸다', async (t) => {
  const d = room(t),
    game = join(d, 'game'),
    git = (...a) =>
      execFileSync('git', ['-C', game, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], {
        encoding: 'utf8',
      });
  mkdirSync(join(game, '깊은 곳'), { recursive: true });
  git('init', '-q');
  git('config', 'core.autocrlf', 'false');
  const bytes = Buffer.from([0, 10, 13, 10, 255, 10]);
  writeFileSync(join(game, 'a.js'), '가\n나\n');
  writeFileSync(join(game, '빈 것.txt'), '');
  writeFileSync(join(game, '깊은 곳/b.bin'), bytes);
  git('add', '-A');
  git('commit', '-qm', 'x');
  writeFileSync(join(d, 'attr'), '* text=auto eol=crlf\n');
  git('config', 'core.attributesFile', join(d, 'attr'));
  git('config', 'core.autocrlf', 'true');
  const to = join(d, 'out');
  await unpack(game, git('rev-parse', 'HEAD').trim(), to);
  assert.equal(readFileSync(join(to, 'a.js'), 'utf8'), '가\n나\n');
  assert.equal(readFileSync(join(to, '빈 것.txt'), 'utf8'), '');
  assert.deepEqual(readFileSync(join(to, '깊은 곳/b.bin')), bytes);
  await assert.rejects(unpack(game, 'f'.repeat(40), to), /꺼내지 못했다/);
});
test('새 게임이 지어지지 않으면 지난번에 잘 된 게임으로 켠다', async (t) => {
  const work = room(t),
    good = 'a'.repeat(40),
    seen = [];
  let ok = true;
  const begin = async (c) => {
    seen.push(c.ref);
    const s = createServer((q, r) => {
      r.writeHead(ok || c.ref === good ? 200 : 500);
      r.end('x');
    });
    await new Promise((y) => s.listen(0, '127.0.0.1', y));
    const close = () => new Promise((y) => (s.close(y), s.closeAllConnections()));
    t.after(() => s.listening && close());
    return { play: `http://127.0.0.1:${s.address().port}`, game: { commit: good }, close };
  };
  const c = { work, ref: 'origin/main' };
  ok = false;
  await assert.rejects(openBuilt(c, {}, begin), Stop);
  ok = true;
  assert.equal((await openBuilt(c, {}, begin)).old, false);
  ok = false;
  assert.equal((await openBuilt(c, {}, begin)).old, true);
  assert.deepEqual(seen, ['origin/main', 'origin/main', 'origin/main', good]);
  const busy = async () => {
    throw Object.assign(new Error('x'), { code: 'EADDRINUSE', port: 5170 });
  };
  await assert.rejects(openBuilt(c, {}, busy), /5170/);
});
test('게임을 받지 못해도 받아 둔 것이 있으면 켠다', (t) => {
  const d = room(t),
    bad = () => {
      throw new Error('x');
    };
  assert.throws(() => fetchGame({ game: join(d, 'game') }, bad), /받지 못했다/);
  mkdirSync(join(d, 'game/.git'), { recursive: true });
  assert.equal(fetchGame({ game: join(d, 'game') }, bad), false);
});
test('이어졌는지 읽기만 하고, 막힌 까닭을 나누어 말한다', async () => {
  const at = { url: 'https://game.example', key: 'k'.repeat(40) },
    by = (f) => look(openService(at, { fetch: f })),
    fail = (code) => async () => {
      throw Object.assign(new TypeError('fetch failed'), { cause: { code } });
    };
  assert.match((await by(fail('SELF_SIGNED_CERT_IN_CHAIN'))).text, /인증서/);
  assert.match((await by(fail('ENOTFOUND'))).text, /인터넷/);
  assert.match((await by(async () => new Response('null', { status: 403 }))).text, /열쇠/);
  const asked = [],
    x = await by(async (u, o) => {
      asked.push(new URL(u).pathname.split('/').pop() + ' ' + o.method);
      return u.endsWith('/names') ? Response.json({ ready: true }) : new Response('null', { status: 404 });
    });
  assert.deepEqual(x, { ok: true, text: '이어졌다. 선물을 보낼 수 있다' });
  assert.deepEqual(asked, ['audience POST', 'names GET']); // audience는 세기만 한다
  assert.equal((await look(openService())).ok, false);
  assert.equal(await running(1), false);
});
test('열쇠를 붙여 넣은 글자만 모은다', () => {
  assert.deepEqual(typed('', '\x1b[200~ab c\x1b[201~'), { text: 'ab c', done: false });
  assert.deepEqual(typed('ab', '\x7fx\r'), { text: 'ax', done: true });
  assert.equal(typed('ab', '\x03').done, null);
});
