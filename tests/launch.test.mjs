// 두 번 눌러 켜기에서 막히던 곳: 줄바꿈이 바뀌는 컴퓨터, 이 컴퓨터만 믿는 인증서, 지어지지 않는 새 게임
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unpack } from '../apps/server/unpack.mjs';
import { connect, look } from '../apps/launch/connect.mjs';
import { openVault } from '../apps/launch/vault.mjs';
import { fetchGame, openBuilt, other, quit, running, Stop, tend } from '../apps/launch/index.mjs';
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
test('다른 버전이 켜져 있으면 알아차린다', async (t) => {
  let v = '0.9.0';
  const s = createServer((q, r) => {
    r.writeHead(v ? 200 : 404, { 'content-type': 'application/json' });
    r.end(JSON.stringify(v ? { v } : { why: '없다' }));
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  t.after(() => s.close());
  const at = () => other(s.address().port, '0.12.0');
  assert.equal(await at(), '0.9.0');
  v = ''; // 버전을 말할 줄 모르는 옛것
  assert.equal(await at(), '');
  v = '0.12.0';
  assert.equal(await at(), null);
});
test('옛 운영툴을 끈다', { skip: process.platform !== 'win32' && spawnSync('lsof', ['-v']).error }, async (t) => {
  const code =
      "const s=require('http').createServer((q,r)=>r.end(JSON.stringify({game:'옛것'})));s.listen(0,'127.0.0.1',()=>console.log(s.address().port))",
    p = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => p.kill());
  const port = await new Promise((ok) => p.stdout.once('data', (d) => ok(+d)));
  assert.equal(await running(port), true);
  assert.equal(await quit(port), true);
  assert.equal(await running(port), false);
});
test('열쇠를 붙여 넣은 글자만 모은다', () => {
  assert.deepEqual(typed('', '\x1b[200~ab c\x1b[201~'), { text: 'ab c', done: false });
  assert.deepEqual(typed('ab', '\x7fx\r'), { text: 'ax', done: true });
  assert.equal(typed('ab', '\x03').done, null);
});

// 묻는 말에 차례로 답하고, 열쇠가 맞을 때만 이어지는 가짜
const desk = (answers, { kept = {}, on = true, right = 'good' } = {}) => {
  const said = [],
    box = { ...kept },
    vault = {
      on,
      read: (u) => box[u] ?? '',
      save: (u, k) => void (box[u] = k),
      drop: () => Object.keys(box).forEach((k) => delete box[k]),
    },
    next = async (q) => {
      said.push(q);
      assert.ok(answers.length, '더 물었다: ' + q);
      return answers.shift();
    },
    open = ({ url, key } = {}) => ({
      key,
      state: () => ({ why: url ? '' : '없다' }),
      open: async () => {
        if (key !== right) throw new Error('진짜 게임이 열쇠를 받아 주지 않았다');
        return { named: true };
      },
    });
  return { said, box, answers, opt: { vault, ask: next, hidden: next, say: (t) => said.push(t), open } };
};
const U = 'https://game.example';
test('열쇠를 저장할지 이번만 쓸지 고른다', async () => {
  let d = desk([U, 'good', '', '1']);
  let x = await connect(d.opt);
  assert.deepEqual([x.saved, x.service.key, d.box], [true, 'good', { [U]: 'good' }]);
  assert.ok(!d.said.join().includes('good'));
  d = desk([], { kept: { [U]: 'good' } }); // 다음에는 묻지 않는다
  x = await connect({ ...d.opt, url: U });
  assert.deepEqual([x.saved, x.service.key], [true, 'good']);
  d = desk(['good', '2']);
  x = await connect({ ...d.opt, url: U });
  assert.deepEqual([x.saved, d.box], [false, {}]);
  d = desk(['good'], { on: false }); // 윈도우가 아니면 고르는 것도 없다
  assert.equal((await connect({ ...d.opt, url: U })).saved, false);
});
test('틀린 열쇠는 저장하지 않고, 저장한 것은 바꾸거나 지울 수 있다', async () => {
  let d = desk(['bad', '1', 'good', '1']);
  await connect({ ...d.opt, url: U });
  assert.deepEqual(d.box, { [U]: 'good' });
  d = desk(['1', 'good', '1'], { kept: { [U]: 'old' } }); // 저장한 것이 더는 맞지 않을 때
  await connect({ ...d.opt, url: U });
  assert.deepEqual(d.box, { [U]: 'good' });
  d = desk(['bad', '3'], { kept: { [U]: 'good' } }); // 바꾸다 그만두면 옛것이 남는다
  assert.equal((await connect({ ...d.opt, url: U, renew: true })).url, '');
  assert.deepEqual(d.box, { [U]: 'good' });
  d = desk(['good', '2'], { kept: { [U]: 'good' } });
  await connect({ ...d.opt, url: U, renew: true });
  assert.deepEqual(d.box, {});
  d = desk(['x', '2', '1'], { kept: { [U]: 'good' } });
  assert.equal(await tend({ vault: d.opt.vault, saved: true }, d.opt), true);
  assert.deepEqual(d.box, {});
  d = desk([''], {});
  assert.equal((await connect(d.opt)).url, '');
});
test(
  '윈도우 자격 증명 관리자에 넣고 꺼내고 지운다',
  { skip: process.platform !== 'win32' && '윈도우가 아니다' },
  (t) => {
    const v = openVault({ name: 'clan-game-ops-test-' + process.pid }),
      key = 'a1'.repeat(32);
    t.after(() => v.drop());
    assert.equal(v.read(U), '');
    v.save(U + '/play', key);
    assert.equal(v.read(U), key);
    assert.equal(v.read('https://other.example'), ''); // 다른 주소로는 꺼내지 않는다
    v.save(U, 'b2'.repeat(32));
    assert.equal(v.read(U), 'b2'.repeat(32));
    v.drop();
    assert.equal(v.read(U), '');
  },
);
