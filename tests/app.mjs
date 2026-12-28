// 앱처럼 켜기를 진짜 브라우저로 끝까지 돈다. 게임을 받아 둔 뒤에: npm run test:app. 닿는 곳은 이 컴퓨터의 흉내 서버뿐이다
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config, ROOT } from '../apps/server/config.mjs';
import { KEY, openFake } from './fake-service.mjs';
const need = createRequire(import.meta.url);
let pw;
try {
  pw = need('playwright');
} catch {
  pw = need(join(execSync('npm root -g').toString().trim(), 'playwright'));
}
let bad = 0;
const check = (n, ok, d = '') => {
  console.log(ok ? '합격  ' : '불합격', n, ok ? '' : JSON.stringify(d));
  if (!ok) bad++;
};
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  free = () =>
    new Promise((ok) => {
      const s = createServer().listen(0, '127.0.0.1', () => {
        const { port } = s.address();
        s.close(() => ok(port));
      });
    });
const work = mkdtempSync(join(tmpdir(), 'ops-app-')),
  f = await openFake(),
  port = await free(),
  url = `http://127.0.0.1:${port}`,
  kept = () => JSON.parse(readFileSync(join(work, 'launch.json'), 'utf8'));
writeFileSync(join(work, 'launch.json'), JSON.stringify({ setup: true, good: 'a'.repeat(40) }));
let said = '';
const begin = () => {
  const p = spawn(process.execPath, ['apps/launch/index.mjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      ...{ CI: '1', OPS_APP: '1', OPS_WORK: work, OPS_PORT: port, OPS_GAME_PORT: await0, OPS_GAME_DIR: config().game },
      ...{ OPS_KEY: '', OPS_SERVICE_URL: '', OPS_SETUP: '' },
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (x) => (said += x));
  p.over = new Promise((ok) => p.on('close', ok));
  return p;
};
const await0 = await free();
const b = await pw.chromium.launch(),
  c = await b.newContext({ viewport: { width: 1366, height: 768 } }),
  errs = [];
let n = 0;
const page = async () => {
    const p = await c.newPage();
    p.setDefaultTimeout(40000);
    p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/fonts\./, (r) => r.abort());
    return p;
  },
  shot = (p, name) => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, `${++n}-${name}.png`) }),
  come = async (p) => {
    for (let i = 0; i < 100; i++) {
      if (
        await p.goto(url).then(
          () => true,
          () => false,
        )
      )
        return;
      await rest(100);
    }
  },
  title = (p, t) => p.waitForFunction((t) => document.querySelector('#card h1')?.textContent.includes(t), t);
try {
  let run = begin(),
    p = await page();
  await come(p);
  await title(p, '진짜 게임에 이어요');
  await shot(p, 'link');
  check('켜는 화면에서 주소와 열쇠를 묻는다', await p.isVisible('#key'));
  check('열쇠는 점으로만 보인다', (await p.$eval('#key', (e) => getComputedStyle(e).webkitTextSecurity)) === 'disc');
  await p.fill('#url', f.url);
  await p.fill('#key', 'x'.repeat(40));
  await p.keyboard.press('Enter');
  await p.waitForSelector('[role=alert]');
  check('틀린 열쇠는 까닭을 말하고 다시 묻는다', /받아 주지/.test(await p.textContent('[role=alert]')));
  await shot(p, 'wrong');
  await p.fill('#key', KEY);
  await p.keyboard.press('Enter');
  await p.waitForSelector('#ver:not([hidden])');
  check('이으면 저절로 작업대가 된다', (await p.title()) === '부족의 신 운영툴');
  check('주소만 적어 둔다', kept().url === f.url && !JSON.stringify(kept()).includes(KEY), kept());
  await p.click('#ver');
  await p.waitForSelector('#quitapp');
  check('버전 화면에 진짜 게임과 끄기가 있다', /열쇠 바꾸기/.test(await p.textContent('#vside')));
  await shot(p, 'version');
  await p.click('#vside .tolink');
  await title(p, '진짜 게임에 이어요');
  check('다시 이을 때 그대로 두기를 고를 수 있다', /그대로 두기/.test(await p.textContent('footer')));
  await p.click('footer .soft');
  await p.waitForSelector('#ver:not([hidden])');
  const st = await (await fetch(url + '/api/state')).json();
  check('그대로 두면 이어진 채이다', st.service.on === true, st.service);
  const no = await fetch(url + '/api/app/quit', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://evil.example' },
    body: '{}',
  });
  check('다른 화면은 끄지 못한다', no.status === 403);
  await p.reload();
  await p.waitForSelector('#ver:not([hidden])');
  await rest(4000);
  check('새로 고쳐도 꺼지지 않는다', run.exitCode === null);
  const past = await page(); // 다른 탭에도 열어 둔 채로 끈다
  await past.goto(url);
  await past.waitForSelector('#ver:not([hidden])');
  await p.click('#ver');
  await p.click('#quitapp');
  await p.waitForSelector('#quit[open]');
  await shot(p, 'quit');
  await p.click('#quityes');
  check('끄기를 누르면 꺼진다', (await run.over) === 0);
  if (!p.isClosed()) await shot(p, 'off');

  // 두 번째: 이용자가 창을 닫으면 저절로 꺼진다. 주소는 남아 있어 열쇠만 묻는다
  run = begin();
  if (!p.isClosed()) await p.close();
  p = await page();
  await come(p);
  await title(p, '진짜 게임에 이어요');
  check('다음에는 주소가 적혀 있다', (await p.inputValue('#url')) === f.url);
  const twin = begin(); // 한 번 더 누르면 켜 둔 화면을 열고 끝난다
  check('두 번 켜지지 않는다', (await twin.over) === 0 && run.exitCode === null);
  await p.click('footer .soft');
  await p.waitForSelector('#ver:not([hidden])');
  check('이번만 넘긴 것은 주소를 지우지 않는다', kept().url === f.url && !kept().later, kept());
  await past.waitForSelector('#gone button');
  check('지난번 탭은 새로 켠 것에 저절로 붙지 않는다', /새로 켰다/.test(await past.textContent('#gone')));
  await shot(past, 'past');
  await p.click('[data-panel=gift]');
  await p.waitForSelector('#gwhere .tolink');
  check('선물 판에서 이을 수 있다', true);
  await shot(p, 'gift');
  const t0 = Date.now();
  await p.close();
  check('창을 닫으면 저절로 꺼진다', (await run.over) === 0);
  console.log(`       닫고 ${Math.round((Date.now() - t0) / 1000)}초 뒤에 꺼졌다`);
  check('켜는 동안 적힌 말에 열쇠가 없다', !said.includes(KEY));
  check('화면의 오류가 없다', !errs.length, errs);
} catch (e) {
  check('끝까지 돈다', false, [e.message.slice(0, 500), said.slice(-800)]);
} finally {
  await b.close();
  await f.close?.();
  rmSync(work, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
