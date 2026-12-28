// 「지표」를 진짜 브라우저로 본다. 연습용 숫자, 흉내 서버의 진짜 숫자, 막힌 때를 차례로 돈다: npm run test:stats
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../apps/server/config.mjs';
import { start } from '../apps/server/index.mjs';
import { openService } from '../packages/service/index.mjs';
import { practice } from '../packages/stats/practice.mjs';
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
  work = mkdtempSync(join(tmpdir(), 'ops-stats-')),
  c = { ...config(), work, port: 0, gamePort: 0 },
  f = await openFake(),
  b = await pw.chromium.launch(),
  errs = [];
const open = async (s, size = { width: 1366, height: 900 }) => {
  const p = await b.newPage({ viewport: size });
  await p.route(/fonts\./, (r) => r.abort());
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(s.studio);
  await p.waitForFunction(() => document.getElementById('say').textContent.includes('떴다'), null, { timeout: 60000 });
  await p.click('[data-tab=stats]');
  await p.waitForSelector('#smain[data-view=today] .bigs, #smain .empty button');
  return p;
};
const shot = async (p, n) => {
  if (!process.env.SHOTS) return;
  await p.waitForTimeout(150);
  await p.screenshot({ path: join(process.env.SHOTS, n + '.png') });
};
const to = async (p, k) => {
  await p.click(`[data-stat=${k}]`);
  await p.waitForFunction(
    (k) => document.getElementById('smain').dataset.view === k && !document.getElementById('sagain').disabled,
    k,
  );
};
const wide = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('#stab, #smain, #shead, .scard')]
      .filter((e) => e.scrollWidth > e.clientWidth + 1)
      .map((e) => e.id || e.textContent.slice(0, 20)),
  );
const KEYS = ['today', 'people', 'play', 'village', 'health'];
// 1. 아직 잇지 않은 때: 연습용
{
  const s = await start(c, { engine, service: openService() }),
    p = await open(s);
  check('연습용일 때는 시험 계정 단추가 없다', (await p.locator('#sskip').count()) === 0);
  check('잇지 않으면 연습용이라고 적는다', /지어낸 숫자/.test(await p.textContent('.fakenote')));
  check(
    '큰 숫자 넷과 건강 숫자 셋이 있다',
    (await p.locator('[data-big]').count()) === 4 && (await p.locator('[data-well]').count()) === 3,
  );
  check('지난주 같은 요일과 견준다', /지난주 .요일/.test(await p.textContent('[data-big=dau]')));
  check('눈여겨볼 것이 있다', (await p.locator('#swatch li').count()) >= 1);
  check('언제까지와 세는 법이 보인다', /까지 · 기기로 센 수/.test(await p.textContent('#supto')));
  for (const k of KEYS) {
    await to(p, k);
    check(
      `${k}: 연습용 표시가 있고 옆으로 넘치지 않는다`,
      (await p.locator('.fakenote').count()) === 1 && !(await wide(p)).length,
      await wide(p),
    );
    check(`${k}: 글이 아닌 것이 글로 나오지 않는다`, !/\[object|undefined|NaN/.test(await p.textContent('#smain')));
    await shot(p, `s-${k}`);
    if (k === 'people') {
      check('소식의 세로줄이 있다', (await p.locator('.sfig .when').count()) > 0);
      check('모으지 못한 날은 비워 둔다', (await p.locator('.sfig .nothing').count()) > 0);
      check('이달과 지난달을 견준다', /\d+월 들어 .*\d+월에는 모두/.test(await p.textContent('#smain')));
      check('셀 수 없는 것은 화면에 없다', !/가운데 사람/.test(await p.textContent('#smain')));
      check('작은 묶음은 몇 명인지로 적는다', /\d+명 가운데 \d+명/.test(await p.textContent('#keeps')));
      check('이레와 서른 날에 온 사람이 있다', /서른 날에 온 사람의 \d+%/.test(await p.textContent('#smain')));
      await p.locator('.sfig').first().focus();
      await p.keyboard.press('ArrowLeft');
      const tip = await p.locator('.sfig .tip').first().textContent();
      check('화살표로 그날의 값을 짚는다', /월 .*온 사람/.test(tip), tip);
      await p.evaluate(() => (document.getElementById('smain').scrollTop = 300));
      await shot(p, 's-people2');
      await p.evaluate(() => (document.getElementById('smain').scrollTop = 5000));
      await shot(p, 's-people3');
      await p.click('[data-span="90"]');
      await p.waitForSelector('[data-span="90"][aria-pressed=true]');
      await p.waitForFunction(() => !document.getElementById('sagain').disabled);
      check('기간을 바꾼다', (await p.locator('#smain details tbody tr').count()) === 90);
    }
    if (k === 'play') {
      check('두 축의 그림이 있다', (await p.locator('.scatter circle').count()) > 8);
      check(
        '연 사람이 적은 것은 그림에서 뺀다',
        (await p.locator('[data-dot="trip.new"]').count()) === 0 &&
          (await p.locator('[data-play="trip.new"]').count()) === 1,
      );
      await p.locator('[data-dot="tale.a"]').scrollIntoViewIfNeeded();
      const d = await p.locator('[data-dot="tale.a"]').boundingBox();
      await p.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
      check('점을 누르면 자세히 나온다', /연습 이야기 가.*끝까지 갔다/.test(await p.textContent('#splay')));
      await shot(p, 's-play2');
      await p.click('[data-play="ask.a"]');
      check('물음은 고른 답이 나온다', /고른 답.*들어준다/.test(await p.textContent('#splay')));
      check(
        '한 번에 끝나는 것은 그림에 없고 표에 횟수만 있다',
        (await p.locator('[data-dot="see.a"]').count()) === 0 &&
          (await p.locator('tr:has([data-play="see.a"]) td.dim').count()) === 2,
      );
      await p.click('[data-kindof=trip]');
      check('종류로 거른다', (await p.locator('#plays tbody tr').count()) === 5);
    }
  }
  await p.click('#theme');
  await to(p, 'people');
  await shot(p, 's-light');
  await p.keyboard.press('Escape');
  check('Esc로 게임에 돌아온다', await p.isHidden('#stab'));
  await p.close();
  const m = await open(s, { width: 390, height: 844 });
  for (const k of KEYS) {
    await to(m, k);
    check(`휴대폰 너비 ${k}: 넘치지 않는다`, !(await wide(m)).length, await wide(m));
    if (['today', 'play', 'people'].includes(k)) await shot(m, `m-${k}`);
  }
  await m.close();
  await s.close();
}
// 2. 진짜(흉내) 서버가 열린 때, 일부만 열린 때, 막힌 때
{
  f.stats = (what, q) => ({ ...practice(what, q, {}), ...(what === 'now' ? { online: 777, was: null } : {}) });
  const s = await start(c, { engine, service: openService({ url: f.url, key: KEY }) }),
    p = await open(s);
  check(
    '진짜 숫자에는 연습용이라고 적지 않는다',
    (await p.locator('.fakenote').count()) === 0 && /777명/.test(await p.textContent('[data-big=online]')),
  );
  check('지난주의 같은 때를 모르면 하루 전체라고 밝힌다', /하루 전체/.test(await p.textContent('[data-big=dau]')));
  f.skip = new Set();
  await p.click('#sskip');
  await p.waitForSelector('#skipout :text("아직 없다")');
  await p.fill('#skip input', '지은 마을 7');
  await p.click('#skipfind');
  await p.click('#skipfound [data-skip]');
  await p.waitForSelector('#skipout [data-skip]');
  check('시험 계정을 빼고 이름이 보인다', f.skip.size === 1 && /지은 마을 7/.test(await p.textContent('#skipout')));
  await shot(p, 's-skip');
  await p.click('#skipout [data-skip]');
  await p.waitForSelector('#skipout :text("아직 없다")');
  check('다시 센다', f.skip.size === 0);
  await p.keyboard.press('Escape');
  check('Esc는 시험 계정 창만 닫는다', (await p.isHidden('#skip')) && (await p.isVisible('#stab')));
  await to(p, 'play');
  check('이름을 모르면 열쇠를 그대로 보인다', (await p.textContent('[data-play="trip.a"]')) === 'trip.a');
  f.stats = (what) => (what === 'now' ? { online: 5, today: { 'come.day': [3, 0, 0, 0] }, upto: Date.now() } : null);
  await p.click('#sagain');
  await p.waitForSelector('#smain .empty');
  check(
    '일부만 열렸으면 지어내지 않고 아직 없다고 말한다',
    /아직 열지 않았다/.test(await p.textContent('#smain')) && (await p.locator('.fakenote').count()) === 0,
  );
  for (const k of ['people', 'village', 'health', 'today']) {
    await to(p, k);
    await p.click('#sagain');
    await p.waitForFunction(() => !document.getElementById('sagain').disabled);
  }
  check(
    '일부만 열려도 「오늘」이 보인다',
    /5명/.test(await p.textContent('[data-big=online]')) && /모름/.test(await p.textContent('[data-big=play]')),
  );
  await shot(p, 's-part');
  f.stats = (what, q) => ({ ...practice(what, q, {}), trial: true });
  await p.click('#sagain');
  await p.waitForSelector('.fakenote');
  check('시험 계정에만 켠 때를 적는다', /시험 계정에서만/.test(await p.textContent('.fakenote')));
  f.stats = () => 500;
  await p.click('#sagain');
  await p.waitForSelector('#smain .empty button');
  check(
    '막히면 앞의 숫자를 지우고 까닭을 말한다',
    /500/.test(await p.textContent('#smain')) && (await p.locator('.big').count()) === 0,
  );
  check(
    '사람이 누른 시험 계정 말고는 읽기만 한다',
    f.calls.every((q) => q.method === 'GET' || q.path === 'stats/skip' || !q.path.startsWith('stats')),
  );
  await s.close();
}
check('화면 오류가 없다', !errs.length, errs);
await b.close();
await f.close();
rmSync(work, { recursive: true, force: true, maxRetries: 5 });
process.exit(bad ? 1 : 0);
