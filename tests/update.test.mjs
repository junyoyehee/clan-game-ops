// 운영툴 스스로 새로 받기: 검사를 통과한 앞선 판만 받고, 막히면 쓰던 판이 그대로 남는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { newest, update } from '../apps/launch/update.mjs';
const A = 'a'.repeat(40),
  B = 'b'.repeat(40),
  C = 'c'.repeat(40);
test('두 검사를 모두 통과한 앞선 판만 고른다', async () => {
  const get =
    (one, two, status = 'ahead') =>
    async (u) => ({
      ok: true,
      json: async () =>
        u.includes('/compare/')
          ? { status }
          : { workflow_runs: (u.includes('installer.yml') ? one : two).map((head_sha) => ({ head_sha })) },
    });
  assert.equal(await newest(A, get([C, B], [B, A])), B); // C는 아직 한쪽만 통과했다
  assert.equal(await newest(B, get([B], [B])), null);
  assert.equal(await newest(A, get([B], [B], 'behind')), null); // 뒤로 가지 않는다
  assert.equal(await newest(A, get([C], [B])), null);
  assert.equal(await newest('', get([B], [B])), B);
  await assert.rejects(
    newest(A, async () => ({ ok: false, status: 403 })),
    /403/,
  );
});
test('바꿔 끼우고, 막히면 되돌린다', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'ops 새 판-'));
  t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  const from = join(d, 'from'),
    root = join(d, '운영 툴'),
    work = join(root, 'workspace'),
    put = (dir, f, x) => {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), x);
    },
    git = (...a) =>
      execFileSync('git', ['-C', from, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], {
        encoding: 'utf8',
        stdio: 'pipe',
      }).trim(),
    see = (f) => readFileSync(join(root, f), 'utf8');
  const make = (dir, v, { lock = '1', ok = true } = {}) => {
    put(dir, 'apps/launch/index.mjs', ok ? `console.log('ok'); // ${v}\n` : 'throw 1;\n');
    put(dir, 'packages/a.mjs', v);
    put(dir, 'package.json', '{"type":"module"}');
    put(dir, 'package-lock.json', lock);
    put(dir, 'start.cmd', `@echo off\nrem ${v}\n`);
  };
  mkdirSync(from);
  git('init', '-q', '-b', 'main');
  git('config', 'uploadpack.allowAnySHA1InWant', 'true');
  const next = (...a) => {
    make(from, ...a);
    git('add', '-A');
    git('commit', '-qm', 'x');
    return git('rev-parse', 'HEAD');
  };
  make(root, '처음');
  put(root, 'apps/old.mjs', '지난 판에만 있던 것');
  put(root, 'node_modules/x/i.js', '부품');
  put(root, 'workspace/know/k-1.json', '글');
  const said = [],
    { CI, ...env } = process.env,
    got = [],
    go = (to, more = {}) =>
      update({
        root,
        work,
        say: (x) => said.push(x),
        env: { ...env, OPS_KEY: '비밀' },
        find: async () => to,
        from,
        npm: async (dir, e) => (got.push(e), put(dir, 'node_modules/y/i.js', '새 부품')),
        ...more,
      });
  const one = next('하나');
  assert.equal(await go(one), null); // 설치 파일로 깐 것이 아니면 건드리지 않는다
  put(root, 'installed.txt', A);
  assert.equal(await go(one), one, said.join('\n'));
  assert.deepEqual(
    [see('packages/a.mjs'), see('installed.txt').trim(), see('workspace/know/k-1.json')],
    ['하나', one, '글'],
  );
  assert.ok(!existsSync(join(root, 'apps/old.mjs')) && existsSync(join(root, 'node_modules/x/i.js')));
  assert.equal(see('start.cmd'), '@echo off\r\nrem 하나\r\n');
  assert.equal(got.length, 0); // 부품이 그대로면 다시 받지 않는다
  assert.ok(!existsSync(join(work, 'update')));
  // 켜지지 않는 판
  assert.equal(await go(next('둘', { ok: false })), null);
  assert.equal(see('packages/a.mjs'), '하나');
  // 바꾸다가 막힌 때
  const three = next('셋', { lock: '2' });
  let n = 0;
  const jam = async (a, b) => {
    if (++n === 6) throw new Error('다른 프로그램이 쓰고 있다');
    await rename(a, b);
  };
  assert.equal(await go(three, { move: jam }), null);
  assert.match(said.at(-1), /쓰던 판으로 켠다/);
  for (const [f, x] of [
    ['packages/a.mjs', '하나'],
    ['package-lock.json', '1'],
    ['node_modules/x/i.js', '부품'],
    ['installed.txt', one + '\n'],
  ])
    assert.equal(see(f), x);
  // 부품이 바뀐 판
  assert.equal(await go(three), three, said.at(-1));
  assert.ok(existsSync(join(root, 'node_modules/y/i.js')) && !existsSync(join(root, 'node_modules/x/i.js')));
  assert.ok(got.every((e) => !('OPS_KEY' in e)));
  // 끄기, 인터넷이 없을 때
  put(root, 'workspace/launch.json', '{"update":false}');
  assert.equal(await go(one), null);
  put(root, 'workspace/launch.json', '{}');
  assert.equal(
    await go(one, {
      find: async () => {
        throw new Error('끊김');
      },
    }),
    null,
  );
  assert.equal(see('packages/a.mjs'), '셋');
});
