// 대화창을 진짜 브라우저로 돈다. 엔진은 가짜라 바깥에 묻지 않는다: npm run test:chat
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../apps/server/config.mjs';
import { start } from '../apps/server/index.mjs';
const need = createRequire(import.meta.url);
let pw;
try {
  pw = need('playwright');
} catch {
  pw = need(join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const work = mkdtempSync(join(tmpdir(), 'ops-chat-')),
  asked = [];
let let_go = () => {},
  hold = false;
const engine = {
  installed: async () => '가짜',
  ask: async ({ url, key, text, resume, onText, onLive, signal }) => {
    asked.push({ text, resume });
    const call = (name, args) =>
      fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
      });
    if (text.includes('눈')) await call('gm_weather', { to: 'snow' });
    if (text.includes('틀린')) await call('gm_weather', { to: '없는 날씨' });
    onLive({ type: 'text', text: '적는 중인 말' });
    if (hold)
      await new Promise((ok, no) => {
        let_go = ok;
        signal.addEventListener('abort', () => no(new Error('멈췄다')));
      });
    onText(
      text.includes('길게')
        ? Array.from({ length: 60 }, (_, i) => `줄 ${i}`).join('\n\n')
        : `**${text.split('\n')[0]}** 했다\n\n- 하나\n- 둘\n\n<img src=x onerror=alert(1)> \`값\``,
    );
    return { session: 's1' };
  },
};
const s = await start(
  { ...config(), work, port: 0, gamePort: 0 },
  {
    engine,
    send: async () => {
      throw new Error('보내면 안 된다');
    },
  },
);
let bad = 0;
const check = (n, ok, d = '') => {
  console.log(ok ? '합격  ' : '불합격', n, ok ? '' : JSON.stringify(d));
  if (!ok) bad++;
};
const b = await pw.chromium.launch(),
  p = await b.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 }),
  errs = [];
p.setDefaultTimeout(8000);
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(s.studio);
await p.waitForFunction(() => document.getElementById('say').textContent.includes('떴다'));
const shot = (n) => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, n + '.png') }),
  until = async (f, n = 60) => {
    for (; n && !(await f()); n--) await p.waitForTimeout(100);
    return !!n;
  },
  count = (q) => p.locator(q).count(),
  type = async (t) => {
    await p.click('#text');
    await p.keyboard.type(t);
  },
  idle = () => until(async () => !s.team.working() && (await p.isHidden('#stop'))),
  tall = () => p.evaluate(() => document.getElementById('chat').offsetHeight);

// 폭과 높이
const wide = () => p.evaluate(() => document.getElementById('chat').offsetWidth),
  w0 = await wide(),
  edge = await p.locator('.atdock').boundingBox();
await p.mouse.move(edge.x + 6, edge.y + 200);
await p.mouse.down();
await p.mouse.move(edge.x - 94, edge.y + 200, { steps: 3 });
await p.mouse.up();
check('폭을 끌어서 넓힌다', Math.abs((await wide()) - w0 - 100) < 4, [w0, await wide()]);
const t0 = await tall(),
  top = await p.locator('.ctall').boundingBox();
await p.mouse.move(top.x + 100, top.y + 5);
await p.mouse.down();
await p.mouse.move(top.x + 100, top.y - 145, { steps: 3 });
await p.mouse.up();
check('높이를 끌어서 바꾼다', Math.abs((await tall()) - t0 - 150) < 4, [t0, await tall()]);
await p.click('#cbig');
check('크게 보면 판을 통째로 쓴다', (await tall()) > 700 && (await p.isHidden('#panel')), await tall());
await p.reload();
await p.waitForFunction(() => document.getElementById('say').textContent.includes('떴다'));
check('고른 크기를 기억한다', (await tall()) > 700);
await p.click('#cbig');

// 보내기
await p.locator('.starts button').first().click();
check('고른 말은 적는 칸에 들어가고 바로 나가지 않는다', (await p.inputValue('#text')) !== '' && !asked.length);
await p.fill('#text', '');
await type('첫 줄');
await p.keyboard.press('Shift+Enter');
await p.keyboard.type('눈 오게 해 줘');
check('Shift+Enter는 줄을 바꾼다', (await p.inputValue('#text')).includes('\n') && !asked.length);
await p.keyboard.press('Enter');
await until(() => asked.length === 1);
await idle();
check('Enter로 보낸다', asked[0]?.text === '첫 줄\n눈 오게 해 줘' && (await p.inputValue('#text')) === '', asked);
check('부른 도구가 말 사이에 보인다', (await p.textContent('.steps summary')).includes('날씨 바꾸기'));
check('굵은 글과 목록으로 읽기 좋게 나온다', (await count('#talk strong')) === 1 && (await count('#talk li')) === 2);
check('담당의 글이 화면의 코드가 되지 않는다', !(await count('#talk img')));
await shot('c1-talk');

// 기다렸다가 보내기
hold = true;
await type('하나째');
await p.keyboard.press('Enter');
await until(() => asked.length === 2);
check('흘러나오는 말이 보인다', await until(async () => (await p.textContent('#talk')).includes('적는 중인 말')));
await type('둘째');
await p.keyboard.press('Enter');
await type('셋째');
await p.keyboard.press('Enter');
check('맨 아래를 따라간다', await p.isHidden('#cdown'));
check('일하는 중에 적은 말은 기다린다', (await count('#cwait li')) === 2 && asked.length === 2);
await shot('c2-wait');
hold = false;
let_go();
check(
  '차례대로 나간다',
  await until(() =>
    asked
      .map((x) => x.text)
      .join()
      .endsWith('하나째,둘째,셋째'),
  ),
  asked,
);
await idle();
check('기다리는 말이 비었다', !(await count('#cwait li')));
hold = true;
await type('오래 걸리는 일');
await p.keyboard.press('Enter');
await until(() => asked.length === 5);
await type('다음 일');
await p.keyboard.press('Enter');
await p.click('#stop');
await idle();
await p.waitForTimeout(300);
check('멈추면 기다리던 말을 돌려준다', (await p.inputValue('#text')) === '다음 일' && asked.length === 5);
hold = false;
await p.fill('#text', '');

// 그대로인 말은 다시 그리지 않는다
await p.evaluate(() => (document.querySelector('.msg1').dataset.same = '1'));
await type('틀린 것');
await p.keyboard.press('Enter');
await until(() => asked.length === 6);
await idle();
check('앞의 말을 다시 그리지 않는다', (await count('.msg1[data-same]')) === 1);
check(
  '도구가 못 한 것을 알린다',
  await until(async () => (await p.locator('.steps').last().textContent()).includes('못 했다')),
);

// 꺼내기와 담기
await p.click('#text');
await p.keyboard.press('ArrowUp');
await p.keyboard.press('ArrowUp');
check('↑로 앞의 말을 꺼낸다', (await p.inputValue('#text')) === '오래 걸리는 일', await p.inputValue('#text'));
await p.fill('#text', '');
await p.locator('.me [aria-label="자주 쓰는 부탁"]').first().click();
await type('/');
check('/로 담아 둔 부탁이 나온다', (await p.textContent('#cmenu .pickrow')).includes('첫 줄'));
await shot('c3-menu');
await p.keyboard.press('Enter');
check('고르면 적는 칸에 들어간다', (await p.inputValue('#text')).startsWith('첫 줄') && asked.length === 6);
await p.fill('#text', '');
await type('@소식');
await p.keyboard.press('Enter');
check(
  '@로 받는 이를 고른다',
  (await until(async () => (await p.inputValue('#to')) === 'news')) && (await p.inputValue('#text')) === '',
);

// 지식, 찾기, 새 대화
await p.locator('[aria-label="지식에 남기기"]').first().click();
check(
  '지식에 남긴다',
  (await until(async () => (await p.textContent('#say')).includes('지식'))) &&
    (await p.evaluate(
      async () =>
        (
          await (
            await fetch('/api/know/list', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: '{}',
            })
          ).json()
        ).pages[0]?.group,
    )) === '대화',
  await p.textContent('#say'),
);
await p.click('#cseek');
await p.fill('#cfind', '셋째');
check('찾으면 그 말만 남는다', (await p.locator('.msg1:visible').count()) === 2);
await p.keyboard.press('Escape');
check('Esc로 찾기를 닫는다', (await p.isHidden('#cfind')) && (await p.locator('.msg1:visible').count()) > 5);
await p.selectOption('#to', 'lead');
await p.click('#cnew');
await p.waitForSelector('.cut');
await type('길게 말해 줘');
await p.keyboard.press('Enter');
await until(() => asked.length === 7);
await idle();
check('새 대화는 앞의 말을 잇지 않는다', asked[5].resume === 's1' && asked[6].resume === undefined, asked);
await type('길게 또');
await p.keyboard.press('Enter');
await until(() => asked.length === 8);
await idle();
check('그다음부터는 이어진다', asked[7].resume === 's1', asked[7]);
await p.evaluate(() => (document.getElementById('talk').scrollTop = 0));
await p.waitForSelector('#cdown:not([hidden])');
await shot('c4-up');
await p.click('#cdown');
check(
  '맨 아래로 간다',
  await p.evaluate(() => {
    const t = document.getElementById('talk');
    return t.scrollHeight - t.scrollTop - t.clientHeight < 40;
  }),
);
await p.click('[data-tab=team]');
await p.waitForTimeout(400);
await shot('c5-team');
await p.setViewportSize({ width: 390, height: 800 });
await p.waitForTimeout(300);
check('휴대폰 폭에서 옆으로 넘치지 않는다', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
check('화면 오류가 없다', !errs.length, errs);
await b.close();
await s.close();
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
