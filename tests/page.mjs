// 서버 없이 여는 GM 판을 진짜 브라우저로 눌러 본다. 먼저 npm run page 로 짓는다
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { config } from '../apps/server/config.mjs';
let pw;
try {
  pw = createRequire(import.meta.url)('playwright');
} catch {
  pw = createRequire('/opt/node22/lib/node_modules/')('playwright');
}
const dir = join(config().work, 'page'),
  type = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
const s = createServer(async (q, r) => {
  const f = q.url === '/' ? 'index.html' : q.url.slice(1);
  try {
    const b = await readFile(join(dir, f));
    r.writeHead(200, { 'content-type': type[f.split('.').pop()] + '; charset=utf-8' });
    r.end(b);
  } catch {
    r.writeHead(404);
    r.end();
  }
});
await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${s.address().port}/`;
const b = await pw.chromium.launch(),
  errs = [],
  out = [];
let bad = 0;
const check = (n, ok, x) => {
  console.log(ok ? '합격  ' : '불합격', n, ok ? '' : (JSON.stringify(x) ?? ''));
  if (!ok) bad++;
};
const cx = await b.newContext({ viewport: { width: 1440, height: 900 } }),
  p = await cx.newPage();
p.on('pageerror', (e) => errs.push(e.message));
await cx.route(
  (u) => u.origin !== new URL(url).origin && u.protocol.startsWith('http'),
  (r) => {
    if (!/fonts\.g/.test(r.request().url())) out.push(r.request().url());
    r.abort();
  },
);
const says = (t) =>
    p.waitForFunction((x) => document.getElementById('say').textContent.includes(x), t, { timeout: 15000 }),
  game = () => p.frames().find((f) => f.url().endsWith('game.html')),
  now = () => p.textContent('#now'),
  shot = async (k) => {
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, k + '.png') });
  };
await p.goto(url);
await says('게임이 떴다');
await p.waitForTimeout(400);
check('게임과 GM 판이 뜬다', /년째/.test(await now()));
await p.click('[data-wx=snow]');
await says('날씨: 눈');
check('날씨가 바뀐다', (await game().evaluate(() => document.getElementById('sky').dataset.w)) === 'snow');
await p.click('#callbeast');
await says('괴물이 왔다');
check('괴물이 온다', await game().locator('#veil').isVisible());
await p.click('#clear');
await says('치웠다');
await p.click('[data-ev=yule]');
await says('성탄절을 열었다');
check('행사를 연다', (await game().locator('#scene [data-a=xmas]').count()) === 1);
await shot('p1-yule');
await p.click('#quickstop');
await says('멈추고');
await p.click('#gundo');
await says('되돌렸다');
check('되돌린다', (await p.textContent('#place')).includes('보는 중'));
await p.click('#quickstop');
await says('멈추고');
await p.click('[data-fold="살림"] summary');
await p.click('[data-crowd="50"]');
await says('50명');
const people = await now();
await p.click('[data-size=tall]');
await says('게임이 떴다');
await p
  .waitForFunction((x) => document.getElementById('now').textContent === x, people, { timeout: 6000 })
  .catch(() => {});
check('크기를 바꿔도 놀던 마을이다', (await now()) === people, [people, await now()]);
await p.reload();
await says('게임이 떴다');
await p.waitForTimeout(500);
check('다시 열어도 놀던 마을이다', (await now()) === people && !(await p.isDisabled('#gundo')), await now());
{
  const odds = async () => {
      await p.click('[data-panel=gm]');
      await p.selectOption('#beast', 'boar');
      await p.click('#callbeast');
      await says('괴물이 왔다');
      const t = await game().locator('#veil').textContent();
      await p.click('#clear');
      await says('치웠다');
      return +t.match(/이길 가망 (\d+)%/)?.[1];
    },
    easy = await odds();
  const id = 'MONSTERS.0.power',
    box = p.locator(`#tcards [data-tune="${id}"]`);
  await p.click('[data-tab=stats]');
  await p.waitForSelector('#smain .fakenote');
  check('지표는 연습용 숫자라고 적는다', (await p.locator('[data-big]').count()) === 4);
  await p.click('[data-tab=tune]');
  check('쉬운 설명이 나온다', (await p.textContent('#tinfo')).includes('올리면'));
  await p.fill('#tfind', id);
  await box.fill('7');
  await box.press('Enter');
  await p.click('#tput');
  await says('이제 7');
  await shot('p4-tune');
  // 고르는 값은 이름표에 picks가 있는 게임에서만 나온다
  const el = 'MONSTERS.0.el';
  await p.fill('#tfind', el);
  const other = p.locator(`#tcards [data-tune="${el}"] [aria-pressed=false]`).first();
  if (await other.count()) {
    await other.click();
    await p.click('#tput');
    await says('이제');
    check(
      '고르는 값을 바꾼다',
      (await p.textContent('#tinfo .num b.moved')) ===
        (await p.textContent(`#tcards [data-tune="${el}"] [aria-pressed=true]`)),
    );
    await p.click('#tundo');
    await p.waitForFunction(() => document.getElementById('tredo').disabled === false);
  }
  await p.click('#tsend');
  await p.waitForSelector('#ask[open]');
  check(
    '넘길 글이 나온다',
    (await p.textContent('#body')).includes('`MONSTERS.0.power` | 3 | 7') &&
      (await p.textContent('#yes')) === '글 복사하기',
  );
  await shot('p5-text');
  await p.click('#no');
  await p.reload();
  await says('게임이 떴다');
  await p.waitForTimeout(500);
  const hard = await odds();
  check('다시 열어도 고친 값으로 돈다', hard < easy, [easy, hard]);
  await p.click('[data-size=tall]');
  await says('게임이 떴다');
}
if (await p.isVisible('[data-panel=sky]')) {
  // 새 하늘과 운영 자료가 있는 게임일 때
  await p.click('[data-panel=sky]');
  await p.click('[data-sky=leaves]');
  await says('철: 가을');
  await p.waitForTimeout(400);
  await p.locator('[data-id="SKY.leaves.way"]').fill('-50');
  await p.waitForTimeout(400);
  check(
    '휴대폰 크기에서 낙엽의 방향이 바뀐다',
    (await game().evaluate(() => document.querySelector('#sky .fall.c').style.getPropertyValue('--turn'))).startsWith(
      '50',
    ),
  );
  await shot('p6-leaves');
  await p.click('[data-sky=fog]');
  await says('날씨: 안개');
  await p.waitForTimeout(400);
  await shot('p7-fog');
  await p.click('#reset');
  await p.click('[data-panel=news]');
  await p.click('#nnew');
  await p.fill('#nname', '새해 인사');
  await p.fill('#nsay', '반갑습니다');
  await p.locator('.ntext').fill('마을에서 만나요');
  await p.click('#nsave');
  await says('띄웠다');
  await game().waitForSelector('#fete .fsheet');
  await p.waitForTimeout(1500);
  await shot('p8-news');
  await p.reload();
  await says('게임이 떴다');
  await p.waitForTimeout(700);
  check('다시 열어도 고친 공지가 남는다', (await p.locator('.bars .notice').count()) === 1);
  await p.click('[data-panel=news]');
  await cx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.click('#livesave');
  await says('복사했다');
  check(
    '자료를 복사한다',
    JSON.parse(await p.evaluate(() => navigator.clipboard.readText())).news[0].name === '새해 인사',
  );
  await p.click('#liveclear');
  await says('적힌 대로');
  await p.click('[data-size=tall]');
  await says('게임이 떴다');
  await p.click('[data-panel=event]');
  await p.click('#evnew');
  await p.waitForTimeout(200);
  await p.click('#eventpop .shut');
}
await p.click('[data-panel=gm]');
await p.click('[data-fold="마을 이름"] summary');
await p.fill('#vname', '솔바람골');
await p.click('#vset');
await says('이름을 지었다');
await p.reload();
await says('게임이 떴다');
await p.click('[data-size=tall]');
await p.waitForTimeout(1500);
await p.click('[data-panel=gift]');
await p.click('[data-gift=arm]');
await p.click('#gshelf button >> nth=0');
await p.click('[data-to=name]');
await p.selectOption('#gby', 'village');
await p.fill('#gname', 'ㅅㅂㄹㄱ');
check('지은 마을 이름이 다시 열어도 남고 첫소리로 찾는다', !(await p.isDisabled('#gsend')));
await p.click('#gsend');
await says('우편함에 왔다');
check(
  '서버 없이도 선물이 간다',
  (await p.textContent('#gbasket')).includes('아직 없다') && (await p.textContent('#gtake')) === '자료 복사',
);
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(300);
check('좁은 화면에서 옆으로 넘치지 않는다', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await shot('p2-phone');
await p.click('#dock .shut');
await p.setViewportSize({ width: 720, height: 900 });
await p.click('[data-size=wide]');
await says('게임이 떴다');
await p.waitForTimeout(500);
await shot('p3-pane');
check('바깥으로 나간 요청이 없다', !out.length, out);
check('화면 오류가 없다', !errs.length, errs);
await b.close();
s.close();
process.exit(bad ? 1 : 0);
