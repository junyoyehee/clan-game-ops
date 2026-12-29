// 「알림」 판(급한 알림과 저장한 뒤 새로 열기)을 진짜 브라우저로 돈다. 닿는 곳은 이 컴퓨터의 흉내 서버뿐이다: npm run test:call
// 이 창이 없는 게임이면 창을 띄우는 함수만 흉내 낸다
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../apps/server/config.mjs';
import { start } from '../apps/server/index.mjs';
import { openService } from '../packages/service/index.mjs';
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
const engine = { installed: async () => '가짜 엔진', ask: async () => ({ session: 's' }) },
  work = mkdtempSync(join(tmpdir(), 'ops-call-')),
  f = await openFake(),
  c = { ...config(), work, port: 0, gamePort: 0 };
for (const x of ['names.json', 'help.json'])
  if (existsSync(join(config().work, x))) copyFileSync(join(config().work, x), join(work, x));
const no = async () => {
  throw new Error('보내면 안 된다');
};
const b = await pw.chromium.launch(),
  errs = [],
  out = [],
  heard = [];
const open = async (s, { size, kit = true } = {}) => {
  const p = await b.newPage({ viewport: size ?? { width: 1366, height: 900 } });
  await p.route(/fonts\./, (r) => r.abort());
  if (kit)
    await p.addInitScript(() => {
      window.CALLFIT = { title: 14, text: 90 };
      window.showCall = (c) => {
        (window.shown9 ??= []).push(c);
        return c.title === '안 된다' ? { ok: false, bad: ['까닭'] } : { ok: true, bad: [] };
      };
    });
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('request', (q) => {
    const u = new URL(q.url());
    if (u.protocol.startsWith('http') && !u.host.startsWith('fonts.') && u.origin !== s.studio && u.origin !== s.play)
      out.push(q.url());
    if (q.url().includes(KEY) || q.postData()?.includes(KEY)) out.push('열쇠가 보였다');
  });
  p.on('response', async (r) => {
    if (r.url().includes('/api/') && !r.url().endsWith('/live')) heard.push(await r.text().catch(() => ''));
  });
  await p.goto(s.studio);
  await p.waitForFunction(() => document.getElementById('say').textContent.includes('떴다'), null, { timeout: 30000 });
  await p.click('[data-panel=call]');
  await p.waitForSelector('#altitle');
  return p;
};
let real = false;
const shot = async (p, n) => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, n + '.png') }),
  says = (p, t) => p.waitForFunction((x) => document.getElementById('say').textContent.includes(x), t),
  inGame = (p) =>
    p
      .frames()
      .find((x) => x !== p.mainFrame())
      .evaluate(() => window.shown9 ?? []);
// 1. 잇지 않은 때, 이 창이 없는 게임
{
  const s = await start(c, { engine, send: no, service: openService() }),
    p = await open(s, { kit: false });
  if (await p.isDisabled('#alshow'))
    check('게임에 없으면 그렇다고 말한다', /아직 없다/.test(await p.textContent('#albox')));
  check(
    '잇지 않았으면 보내는 단추가 없고 까닭을 말한다',
    !(await p.$('#already')) && /잇지 않았다/.test(await p.textContent('#alreal')),
  );
  await p.close();
  await s.close();
}
// 2. 흉내 서버에 이은 때
const s = await start(c, { engine, send: no, service: openService({ url: f.url, key: KEY }) });
{
  const p = await open(s);
  await p.waitForSelector('#alreal [role=alert]');
  check(
    '서버가 열지 않았으면 보낼 수 없다',
    /아직 열지 않았다/.test(await p.textContent('#alreal')) && (await p.isDisabled('#already')),
  );
  f.urgent = [];
  await p.click('[data-panel=gm]');
  await p.click('[data-panel=call]');
  await p.waitForFunction(() => /나가 있는 알림이 없다/.test(document.getElementById('alreal')?.textContent));
  check('다른 언어로 보는 이용자에게 어떻게 보이는지 적혀 있다', /한국어 그대로/.test(await p.textContent('#albox')));
  await shot(p, 'c-panel');
  await p.click('#already');
  await says(p, '시험 마을에서 먼저 본다');
  check('시험 마을에서 보기 전에는 보낼 수 없다', !(await p.$('#callpop[open]')) && !f.urgent.length);
  await p.click('#alshow');
  await says(p, '시험 마을에 띄웠다');
  const frame = p.frames().find((x) => x !== p.mainFrame()),
    [x] = await inGame(p);
  real = !x; // 게임이 제 창을 가졌으면 흉내 낸 함수는 불리지 않는다
  if (real) {
    await frame.evaluate(() => (window.same9 = true));
    await frame.waitForSelector('dialog.call11[open] .cl-left:not(:empty)');
    const t = await frame.textContent('dialog.call11');
    check(
      '진짜 창이 뜨고 남은 시간이 보인다',
      /고친 판이 나왔다/.test(t) && /초 뒤에 저절로|1분 뒤에 저절로/.test(t),
      t,
    );
    await shot(p, 'c-game');
    await frame.click('dialog.call11 [data-c=go]');
    await frame.waitForSelector('dialog.call11', { state: 'detached' });
    await p.waitForTimeout(1500);
    check('눌러도 시험 마을은 새로 열리지 않는다', await frame.evaluate(() => window.same9 === true));
    await p.selectOption('#alwait', '30');
    await p.click('#alshow');
    await frame.waitForSelector('dialog.call11[open]');
    await frame.waitForSelector('dialog.call11', { state: 'detached', timeout: 40000 });
    await p.waitForTimeout(1500);
    check('시간이 다 되어도 시험 마을은 새로 열리지 않는다', await frame.evaluate(() => window.same9 === true));
    await p.selectOption('#alwait', '60');
  } else check('게임이 한 장을 받는다', x.mode === 'force' && x.wait === 60 && x.old === true && /^try-/.test(x.id), x);
  check('시험 마을에서 본 것은 진짜로 나가지 않는다', !f.urgent.length);
  await p.click('#already');
  await p.waitForSelector('#callpop[open]');
  const t = await p.textContent('#callpop');
  check(
    '누르기 전에 받는 화면, 하는 일, 남은 시간을 보인다',
    /옛 판을 켜 둔 화면만/.test(t) && /저절로 새로 열기/.test(t) && /1분/.test(t),
    t,
  );
  check('보기만 해서는 나가지 않는다', !f.urgent.length);
  await shot(p, 'c-ask');
  await p.click('#alsend');
  await p.waitForSelector('#alrevoke');
  check('한 장이 나간다', f.urgent.length === 1 && f.urgent[0].call.title === '고친 판이 나왔다', f.urgent);
  check('나가 있는 동안 맨 위에 늘 보인다', await p.isVisible('#oncall'));
  await shot(p, 'c-live');
  await p.click('[data-tab=stats]');
  await p.click('#oncall');
  await p.waitForSelector('#alrevoke');
  await p.click('#alrevoke');
  await says(p, '거두었다');
  await p.waitForFunction(() => document.getElementById('oncall').hidden);
  check(
    '거두면 맨 위에서 사라지고 이력에 남는다',
    !!f.urgent[0].revoked && /거두었다/.test(await p.textContent('#alpast')),
  );
  // 모두 새로 열게 하는 것
  await p.uncheck('#alold');
  check('모두 새로 열리면 붉게 알린다', /모두 게임이 새로 열린다/.test(await p.textContent('.aldanger')));
  await p.click('#already');
  await says(p, '시험 마을에서 먼저 본다');
  check('고치면 다시 보아야 한다', f.urgent.length === 1);
  await p.click('#alshow');
  await says(p, '시험 마을에 띄웠다');
  await p.click('#already');
  await p.waitForSelector('#callpop[open]');
  check('조금 전에도 새로 열게 했으면 알린다', /에도 새로 열게 했다/.test(await p.textContent('#callpop')));
  await shot(p, 'c-wild');
  await p.click('#alsend');
  check('모두 새로 열리면 한 번 더 묻는다', f.urgent.length === 1 && /정말/.test(await p.textContent('#alsend')));
  await p.click('#alsend');
  await p.waitForSelector('#alrevoke');
  check('두 번 눌러야 나간다', f.urgent.length === 2 && f.urgent[0].call.old === false);
  // 다른 곳에서 켠 알림
  f.urgent.unshift({
    ...f.urgent[0],
    call: { ...f.urgent[0].call, id: 'ai-1', title: '다른 데서 켰다' },
    actor: 'AI a1b2c3d4e5f6',
    created: Date.now() + 1,
  });
  f.urgent[1].revoked = Date.now();
  await p.click('[data-panel=gm]');
  await p.click('[data-panel=call]');
  await p.waitForFunction(() => /다른 데서 켰다/.test(document.getElementById('allive')?.textContent));
  const live9 = await p.textContent('#allive');
  check('AI 연결이 보낸 것을 알아본다', /AI가 보냄/.test(live9) && /AI 연결 a1b2c3d4e5f6/.test(live9), live9);
  await shot(p, 'c-ai');
  await p.click('#already');
  await p.waitForSelector('#callpop[open]');
  check(
    '다른 곳에서 켠 것을 덮기 전에 누가 켰는지 말한다',
    /다른 데서 켰다.*거두어지고.*AI 연결 a1b2c3d4e5f6/.test(await p.textContent('#callpop')),
  );
  await p.keyboard.press('Escape');
  // 글 쓰기
  await p.click('[data-form=word]');
  check('알리기는 남은 시간이 없고 글을 적어야 한다', !(await p.$('#alwait')) && (await p.isDisabled('#alshow')));
  await p.fill('#altitle', '점검을 마쳤다');
  await p.fill('#altext', '마을은 <모두> 그대로 있다');
  check('쓸 수 없는 글자를 알린다', /쓸 수 없다/.test(await p.textContent('#alwhy')));
  await p.keyboard.press('Control+z');
  check('Ctrl+Z로 적던 글이 돌아온다', (await p.inputValue('#altext')) === '');
  await p.fill('#altitle', '안 된다');
  await p.fill('#altext', '게임이 거절하는 글');
  await p.click('#alshow');
  if (real) {
    const f9 = p.frames().find((x) => x !== p.mainFrame());
    await f9.waitForSelector('dialog.call11.is-tell[open]', { timeout: 60000 });
    check('알리기만 하는 창도 뜨고, 새로 여는 단추가 없다', !(await f9.$('dialog.call11 [data-c=go]')));
    await shot(p, 'c-tell');
  } else {
    await says(p, '까닭');
    check('게임이 거절하면 까닭을 보인다', true);
  }
  await p.close();
}
// 3. 낮은 판 막기
{
  const p = await open(s);
  await p.click('[data-part=floor]');
  await p.waitForSelector('#flbox [role=alert]');
  check(
    '서버가 열지 않았으면 막을 수 없다',
    /아직 열지 않았다/.test(await p.textContent('#flbox')) && !(await p.$('#flready')),
  );
  check(
    '못 읽은 것도 보인다',
    /급한 창 읽힘/.test(await p.textContent('#alread')) && /막는 판 못 읽음/.test(await p.textContent('#alread')),
  );
  f.wall = {
    now: 60,
    min: null,
    list: [],
    lands: [
      { land: 60, n: 12 },
      { land: 59, n: 4 },
      { land: null, n: 3 },
    ],
  };
  await p.click('#flagain');
  await p.waitForSelector('#flpick');
  const opts = await p.$$eval('#flpick option', (l) => l.map((o) => o.textContent));
  check(
    '배포된 땅까지 막는 것은 고를 수 없다',
    opts.length === 2 && !opts.includes('땅 60 이하') && opts.includes('땅 59 이하'),
    opts,
  );
  check(
    '땅마다 막히는지 보인다',
    (await p.$$eval('#fllands li', (l) => l.map((x) => x.lastChild.textContent).join())) ===
      '그대로,막힌다,막을 수 없다',
  );
  check(
    '셋 다 읽히는지 보인다',
    (await p.$$eval('#alread .badge.good', (l) => l.length)) === 3,
    await p.textContent('#alread'),
  );
  await shot(p, 'f-panel');
  await p.click('#flready');
  await p.waitForSelector('#floorpop[open]');
  const t = await p.textContent('#floorpop');
  check('막기 전에 몇 화면이 걸리는지 보인다', /땅 59 이하/.test(t) && /화면 4개/.test(t) && /화면 3개/.test(t), t);
  check('보기만 해서는 막지 않는다', f.wall.min === null);
  await shot(p, 'f-ask');
  await p.click('#flsend');
  await p.waitForSelector('#flfree');
  check('막는다', f.wall.min === 60);
  await p.click('[data-part=call]');
  check('급한 창을 볼 때도 풀기가 보인다', await p.isVisible('#flfree'));
  await p.click('[data-part=floor]');
  check(
    '막는 중이면 표도 그렇게 말하고, 같은 것을 다시 막지 못한다',
    (await p.$$eval('#fllands li', (l) => l.map((x) => x.lastChild.textContent).join())) ===
      '그대로,막는 중,막을 수 없다' && (await p.isDisabled('#flready')),
  );
  await p.selectOption('#flpick', '59');
  check('덜 막으면 풀리는 판을 알린다', /풀린다/.test(await p.textContent('#fllands')));
  await p.selectOption('#flpick', '60');
  await shot(p, 'f-live');
  f.wall.now = 58;
  await p.click('#flagain');
  await p.waitForFunction(() => /땅 59가 나온 뒤부터/.test(document.getElementById('flbox').textContent));
  check('막아도 걸리는 화면이 없으면 고를 수 없고 까닭을 말한다', !(await p.$('#flready')));
  f.wall.now = 59;
  await p.click('#flagain');
  await p.waitForSelector('#fllive [role=alert]');
  check('배포를 되돌려 모두 막히게 되면 붉게 알린다', /바로 푼다/.test(await p.textContent('#fllive')));
  await p.click('#flfree');
  await p.waitForFunction(() => !document.getElementById('flfree'));
  check('풀고, 이력에 남는다', f.wall.min === null && /풀었다/.test(await p.textContent('#flpast')));
  f.wall.min = 59;
  f.wall.now = 60;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#flagain');
  await p.waitForSelector('#flfree');
  check(
    '휴대폰 너비에서 넘치지 않는다',
    await p.evaluate(() =>
      ['albox', 'fllands'].every(
        (i) => document.getElementById(i).scrollWidth <= document.getElementById(i).clientWidth + 1,
      ),
    ),
  );
  await shot(p, 'f-phone');
  await p.close();
}
{
  const p = await open(s, { size: { width: 390, height: 844 } });
  await p.waitForSelector('#alrevoke');
  const wide = await p.evaluate(
    () =>
      document.documentElement.scrollWidth > innerWidth ||
      document.getElementById('albox').scrollWidth > document.getElementById('albox').clientWidth + 1,
  );
  check('휴대폰 너비에서 넘치지 않는다', !wide);
  await shot(p, 'c-phone');
  await p.close();
}
check('바깥에 요청이 없고 열쇠가 보이지 않는다', !out.length && !heard.some((t) => t.includes(KEY)), out);
check('화면 오류가 없다', !errs.length, errs);
await s.close();
await f.close();
await b.close();
rmSync(work, { recursive: true, force: true });
console.log(bad ? `불합격 ${bad}` : '모두 합격');
process.exit(bad ? 1 : 0);
