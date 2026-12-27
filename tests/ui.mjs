// 가는 한 줄을 진짜 브라우저로 끝까지 돈다. 이슈는 가짜로 보낸다(GitHub에 닿지 않는다). 게임을 받아 둔 뒤에: npm run test:ui
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { mkdtempSync, rmSync, readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { config } from '../apps/server/config.mjs'; import { start } from '../apps/server/index.mjs'; import { readValue } from '../packages/game-data/index.mjs';
const need = createRequire(import.meta.url); let pw; try { pw = need('playwright'); } catch { pw = need(join(execSync('npm root -g').toString().trim(), 'playwright')); }
const work = mkdtempSync(join(tmpdir(), 'ops-')), sent = [], c = { ...config(), work, port: 0, gamePort: 0 }, fake = { send: async (i) => { sent.push(i); return { number: 999, url: 'x' }; } };
let s = await start(c, fake), bad = 0; const check = (n, ok, d = '') => { console.log(ok ? '합격  ' : '불합격', n, ok ? '' : JSON.stringify(d)); if (!ok) bad++; };
const b = await pw.chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [], out = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1') && !/^(data|blob):|fonts\.g/.test(r.url())) out.push(r.url()); }); await p.route(/fonts\./, (r) => r.abort());
const shot = async (k) => { if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, k + '.png') }); }, game = () => p.frames().find((f) => f.url().startsWith(s.play)), up = async () => { await p.waitForFunction(() => document.getElementById('say').textContent === '게임이 떴다', null, { timeout: 15000 }); await game().waitForSelector('#scene .man'); await p.waitForTimeout(600); };
const width = () => game().evaluate(() => +document.getElementById('scene').getAttribute('viewBox').split(' ')[2]), state = () => p.evaluate(async () => (await fetch('/api/state')).json()), val = async (id) => (await state()).values.find((v) => v.id === id).value;
const drag = async (id, v) => { await p.locator(`[data-id="${id}"]`).fill(String(v)); await p.waitForTimeout(500); };
const rim = () => game().evaluate(() => [...document.querySelectorAll('#scene path')].map((e) => e.getAttribute('d')).join().length + ':' + [...document.querySelectorAll('#scene .sp')].filter((e) => e.style.display !== 'none').slice(0, 30).map((e) => e.getAttribute('transform')).join());
await p.goto(s.studio); await up(); await shot('1-start'); check('작업대에 게임이 뜬다', (await game().locator('#scene .man').count()) > 5);
const w0 = await width(), said = () => p.locator('#say').textContent();
await p.evaluate(() => { const i = document.querySelector('[data-id="CAMERA.far"]'); i.value = 0.3; i.dispatchEvent(new Event('input')); }); await p.waitForTimeout(400); check('화면에 막혀 먹지 않는 값을 알려 준다', /0\.3 대신 0\.\d+/.test(await said()), await said()); await p.reload(); await up();
await drag('CAMERA.start.0', 0.75); const w1 = await width(); await shot('2-start075'); check('막대를 옮기면 바로 보인다', w1 < w0 * 0.9 && (await said()) === '지금 화면의 크기 0.75', [w0, w1, await said()]); check('초안에 남는다', (await val('CAMERA.start.0')) === 0.75);
await p.reload(); await up(); check('다시 지은 게임도 같은 크기이다', Math.abs((await width()) - w1) < 2, [w1, await width()]); check('지은 게임의 파일에 값이 있다', readValue(readFileSync(join(s.game.dir, 'data/camera.js'), 'utf8'), 'CAMERA.start.0') === 0.75);
await p.click('#undo'); await up(); check('되돌리면 처음으로 온다', Math.abs((await width()) - w0) < 2 && (await val('CAMERA.start.0')) === 0.5, [w0, await width()]);
await p.click('#redo'); await up(); check('다시 하면 고친 값이 된다', Math.abs((await width()) - w1) < 2);
const r0 = await rim(); await drag('CAMERA.bend.0.0', 3.5); check('땅이 바로 휜다', (await rim()) !== r0); await shot('3-bend');
await drag('CAMERA.near', 0.6); check('어긋나는 값은 막고 까닭을 말한다', (await val('CAMERA.near')) === 0.9);  await up();
await drag('CAMERA.home.0', 0.9); await up(); check('다시 지어야 보이는 값도 된다', (await val('CAMERA.home.0')) === 0.9);
await p.click('[data-size=tall]'); await up(); await shot('4-phone'); check('휴대폰 크기로 바뀐다', (await game().evaluate(() => innerWidth)) === 390);
await p.click('#send'); await p.waitForSelector('#ask[open]'); await shot('5-issue'); await p.click('#yes'); await p.waitForFunction(() => document.getElementById('say').textContent.includes('#999')); check('이슈를 한 번 보낸다', sent.length === 1 && sent[0].body.includes('CAMERA.start.0') && sent[0].body.includes('+  start: [0.75, 0.6]'), sent[0]?.body);
const post = (origin, path, data) => fetch(s.studio + path, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(data) }).then((r) => r.status);
check('같은 초안은 두 번 보내지 않는다', (await post(s.studio, '/api/issue', { seen: sent[0].body })) === 400 && sent.length === 1); check('다른 곳과 게임이 보낸 요청을 막는다', (await post('http://evil.test', '/api/command', { type: 'undo' })) === 403 && (await post(s.play, '/api/command', { type: 'undo' })) === 403);
await s.close(); s = await start(c, fake); check('껐다 켜도 초안이 남는다', s.draft.state().changed === 3, s.draft.state().changed);
check('바깥으로 나간 요청이 없다', !out.length, out); check('화면 오류가 없다', !errs.length, errs);
await b.close(); await s.close(); rmSync(work, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
