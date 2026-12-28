// 처음 켤 때의 설정: 이 화면에서 온 요청만 받고, 고른 것이 남고, 열쇠는 받지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GET, setup, whyNot } from '../apps/launch/setup.mjs';
import { isNew, running } from '../apps/launch/index.mjs';
const room = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'ops 설정-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
};
test('하나씩 정하고 닫는다', async (t) => {
  const work = room(t),
    ran = [],
    c = { work, game: join(work, 'game'), claude: 'claude', codex: 'codex', port: 0 };
  let got,
    say = '계정이 없다';
  const open = (k) => ({
    look: async (home) => ({ version: k === 'codex' ? '0.1' : null, login: { ok: !!home, plan: 'x' }, why: '' }),
    login: async (home) => ({ type: `login ${home}` }),
  });
  const over = setup(c, {
    fetch: async () => say,
    open,
    platform: 'win32',
    env: { PATH: 'x', OPS_KEY: '비밀' },
    run: async (...a) => (ran.push(a), { opened: true }),
    ready: (url) => (got = url),
  });
  while (!got) await new Promise((y) => setTimeout(y, 5));
  const post = async (k, m, more = {}) => {
    const r = await fetch(`${got}/api/setup/${k}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: got, ...more },
      body: JSON.stringify(m ?? {}),
    });
    return { code: r.status, ...(await r.json()) };
  };
  const soon = async (state) => {
    for (;;) {
      const x = await (await fetch(got + '/api/state')).json();
      if (x.game.state === state) return x;
      await new Promise((y) => setTimeout(y, 5));
    }
  };
  assert.equal(await running(new URL(got).port), true); // 한 번 더 켜면 열어 둔 화면을 연다
  for (const p of ['/', '/setup.js', '/setup.css', '/village.svg']) assert.equal((await fetch(got + p)).status, 200);
  assert.equal((await post('game', {}, { origin: 'http://evil.example' })).code, 403);
  assert.equal((await post('constructor')).code, 404);
  assert.match((await post('done', {})).why, /먼저 받아요/);
  await post('game');
  assert.equal((await soon('failed')).game.why, '계정이 없다');
  say = null;
  await post('game');
  await soon('done');
  assert.match((await post('look', { engine: '../x' })).why, /모르는/);
  assert.equal((await post('look', { engine: 'claude' })).engines.claude.version, null);
  await post('get', { engine: 'claude' });
  assert.ok(ran[0][1].includes(GET.claude) && !('OPS_KEY' in ran[0][2].env));
  assert.match((await post('use', { engine: 'codex', home: 'own', dir: 'x' })).why, /드라이브부터/);
  const x = await post('use', { engine: 'codex', home: 'own', dir: join(work, 'mine') });
  assert.equal(x.engines.codex.login.ok, true);
  const kept = JSON.parse(readFileSync(join(work, 'agents.json'), 'utf8'));
  assert.deepEqual([kept.engine, kept.codex.dir], ['codex', join(work, 'mine')]);
  assert.ok(kept.team.every((a) => a.engine === 'codex'));
  assert.match((await post('login', { engine: 'codex' })).type, /mine/);
  assert.equal((await post('done', { service: true })).code, 200);
  assert.deepEqual(await over, { service: true });
  await assert.rejects(fetch(got));
});
test('처음 켠 때에만 묻는다', async (t) => {
  const work = room(t),
    none = { argv: [], ci: undefined, force: undefined },
    put = (x) => writeFileSync(join(work, 'launch.json'), JSON.stringify(x));
  assert.equal(await isNew(work, none), true);
  assert.equal(await isNew(work, { ...none, ci: 'true' }), false);
  put({ setup: true });
  assert.equal(await isNew(work, none), false);
  put({ good: 'a' });
  assert.equal(await isNew(work, none), false);
  assert.equal(await isNew(work, { ...none, argv: ['--setup'] }), true);
  assert.match(whyNot('remote: Repository not found.'), /볼 수 없어요/);
  assert.match(whyNot('Could not resolve host: github.com'), /인터넷/);
});
