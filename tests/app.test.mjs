// 앱처럼 켜기: 켜는 화면은 이 화면의 말만 듣고, 열쇠를 도로 내보내지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { link, tidy } from '../apps/launch/app.mjs';
import { openDoor } from '../apps/launch/door.mjs';
import { running } from '../apps/launch/index.mjs';
import { browserOf, toApp } from '../apps/launch/steps.mjs';
const U = 'https://game.example',
  KEY = 'a1'.repeat(32);
const desk = (answers, { kept = {}, right = KEY } = {}) => {
  const asked = [],
    box = { ...kept };
  return {
    asked,
    box,
    opt: {
      vault: {
        on: true,
        read: (u) => box[u] ?? '',
        save: (u, k) => void (box[u] = k),
        drop: () => Object.keys(box).forEach((k) => delete box[k]),
      },
      door: {
        ask: async (x) => {
          asked.push(x);
          assert.ok(answers.length, '더 물었다');
          return answers.shift();
        },
      },
      open: ({ url, key } = {}) => ({
        url,
        key,
        state: () => ({ why: url ? '' : '없다' }),
        open: async () => {
          if (key !== right) throw new Error('열쇠를 받아 주지 않았다');
          return { named: true };
        },
      }),
    },
  };
};
test('저장한 열쇠로 되면 묻지 않고, 아니면 까닭을 말하며 다시 묻는다', async () => {
  let d = desk([], { kept: { [U]: KEY } });
  assert.equal((await link({ ...d.opt, url: U })).url, U);
  d = desk([], {}); // 나중에 하기로 했으면 켤 때마다 묻지 않는다
  assert.equal((await link({ ...d.opt, later: true })).url, '');
  d = desk([
    { do: 'link', url: 'game.example', key: 'x', save: true },
    { do: 'link', url: U, key: ` ${KEY} `, save: true },
  ]);
  assert.equal((await link(d.opt)).url, U);
  assert.match(d.asked[1].why, /받아 주지/);
  assert.deepEqual(d.box, { [U]: KEY });
  assert.ok(!JSON.stringify(d.asked).includes(KEY)); // 묻는 말에 열쇠를 싣지 않는다
  assert.equal(tidy(' game.example '), U);
  assert.equal(tidy('http://a.example'), 'http://a.example');
});
test('주소를 바꾸면 앞의 열쇠를 새 주소로 보내지 않는다', async () => {
  const d = desk([{ do: 'link', url: 'https://other.example', key: '' }, { do: 'skip' }], { kept: { [U]: KEY } }),
    sent = [],
    open = d.opt.open;
  d.opt.open = (x) => (x && sent.push(x), open(x));
  await link({ ...d.opt, url: U, renew: true });
  assert.deepEqual(sent, [{ url: 'https://other.example', key: '' }]);
});
test('다시 묻다가 그만두면 이어진 것을 그대로 쓰고, 지우면 저장한 것이 없다', async () => {
  const had = { service: 'x', url: U };
  let d = desk([{ do: 'skip' }], { kept: { [U]: KEY } });
  assert.equal(await link({ ...d.opt, url: U, renew: true, had }), had);
  assert.deepEqual(d.box, { [U]: KEY });
  d = desk([{ do: 'drop' }, { do: 'skip' }], { kept: { [U]: KEY } });
  await link({ ...d.opt, url: U, renew: true, had });
  assert.deepEqual([d.box, d.asked[1].stored], [{}, false]);
  d = desk([{ do: 'link', url: U, key: '', save: false }], { kept: { [U]: KEY } }); // 저장을 끄면 지운다
  await link({ ...d.opt, url: U, renew: true });
  assert.deepEqual(d.box, {});
  d = desk([{ do: 'skip' }]);
  assert.equal((await link(d.opt)).later, true); // 처음부터 시험 마을만 쓰기로 한 것은 기억한다
});
test('켜는 화면은 이 화면에서 온 말만 듣는다', async (t) => {
  let out = 0;
  const d = await openDoor(0, { version: '1', quit: () => out++ });
  t.after(() => d.close());
  const port = new URL(d.url).port,
    post = (path, x, more = {}) =>
      fetch(d.url + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: d.url, ...more },
        body: JSON.stringify(x),
      });
  assert.equal(await running(port), true);
  for (const p of ['/', '/door.js', '/setup.css', '/village.svg', '/icon.ico'])
    assert.equal((await fetch(d.url + p)).status, 200, p);
  const got = d.ask({ kind: 'link', url: U });
  const { ask } = await (await fetch(d.url + '/api/state')).json();
  assert.equal((await post('/api/answer', { id: ask.id }, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await post('/api/answer', { id: ask.id }, { 'content-type': 'text/plain' })).status, 403);
  assert.equal((await post('/api/quit', {}, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await post('/api/answer', { id: ask.id + 1 })).status, 409);
  const r = await post('/api/answer', { id: ask.id, key: KEY });
  assert.ok(!(await r.text()).includes(KEY));
  assert.equal((await got).key, KEY);
  assert.equal((await post('/api/answer', { id: ask.id })).status, 409);
  await post('/api/quit', {});
  await new Promise((y) => setTimeout(y, 200));
  assert.equal(out, 1);
});
test('두 번 눌러 켠 것만 앱으로 넘기고, 있는 브라우저를 고른다', () => {
  const x = { platform: 'win32', tty: true, argv: [], env: {} };
  assert.equal(toApp(x), true);
  for (const more of [{ platform: 'linux' }, { tty: false }, { argv: ['--window'] }, { env: { CI: '1' } }])
    assert.equal(toApp({ ...x, ...more }), false);
  const env = { ProgramFiles: 'C:\\P', LOCALAPPDATA: 'C:\\L' },
    chrome = 'C:\\L\\Google\\Chrome\\Application\\chrome.exe';
  assert.equal(
    browserOf(env, (f) => f === chrome),
    chrome,
  );
  assert.equal(
    browserOf(env, () => false),
    null,
  );
});
test('윈도우가 읽는 파일은 영어로만 적는다', () => {
  // 한글이 섞이면 창의 글자표에 따라 깨진다
  for (const f of ['start.cmd', 'apps/launch/open.wsf', 'apps/launch/relink.ps1'])
    assert.match(readFileSync(new URL('../' + f, import.meta.url), 'latin1'), /^[\x09\x0a\x0d\x20-\x7e]+$/, f);
});
