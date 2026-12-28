// Ctrl+Z가 어디서나 듣는지 진짜 브라우저로 본다. 게임을 받아 둔 뒤에: npm run test:undo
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
const work = mkdtempSync(join(tmpdir(), 'ops-undo-')),
  s = await start(
    { ...config(), work, port: 0, gamePort: 0 },
    {
      engine: { installed: async () => null, ask: async () => ({}) },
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
  p = await b.newPage({ viewport: { width: 1280, height: 800 } }),
  errs = [];
p.setDefaultTimeout(8000);
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\./, (r) => r.abort());
const said = (t) => p.waitForFunction((t) => document.getElementById('say').textContent.includes(t), t),
  hush = () => p.evaluate(() => (document.getElementById('say').textContent = '')),
  key = async (k) => {
    await hush();
    await p.keyboard.press(k);
    await p.waitForFunction(() => document.getElementById('say').textContent !== '');
    return p.textContent('#say');
  },
  undo = () => key('Control+z'),
  redo = () => key('Control+Shift+z'),
  val = (q) => p.inputValue(q),
  away = (q) => p.click(q); // 글 칸이 아닌 곳을 누른다
await p.goto(s.studio);
await said('떴다');
check('처음에는 되돌릴 것이 없다', (await p.isDisabled('#gundo')) && (await undo()).includes('되돌릴 것이 없다'));

// 게임: 시험 마을에 한 일
await p.click('[data-wx=snow]');
await said('날씨: 눈');
check('게임에서 한 일을 되돌린다', (await undo()).startsWith('되돌렸다'), await p.textContent('#say'));
check('다시 한다', (await redo()).startsWith('다시 했다'));
check(
  'Ctrl+Y로도 다시 한다',
  (await undo()).startsWith('되돌렸다') && (await key('Control+y')).startsWith('다시 했다'),
);
await p
  .frameLocator('#game')
  .locator('body')
  .click({ position: { x: 5, y: 400 } });
check('게임을 누른 뒤에도 듣는다', (await undo()).startsWith('되돌렸다'), await p.textContent('#say'));

for (const k of ['rain', 'fog', 'snow']) {
  await p.click(`[data-wx=${k}]`);
  await p.waitForFunction((k) => document.querySelector(`[data-wx=${k}]`).getAttribute('aria-pressed') === 'true', k);
}
await p.keyboard.press('Control+z');
await p.keyboard.press('Control+z');
check(
  '빨리 두 번 누르면 두 번 돌아온다',
  await p
    .waitForSelector('[data-wx=rain][aria-pressed=true]')
    .then(() => true)
    .catch(() => false),
);

// 글을 적는 칸에서는 글자를 되돌린다
await p.click('[data-wx=rain]');
await said('날씨: 비');
await p.click('#text');
await p.keyboard.type('안녕');
await p.keyboard.press('Control+z');
await p.waitForTimeout(200);
check(
  '글을 적던 칸에서는 글자만 돌아온다',
  (await val('#text')) !== '안녕' && !!s.gm.state().canUndo,
  await val('#text'),
);
await p.fill('#text', '');

// 설정: 담아 둔 값과 넣은 값
await p.click('[data-tab=tune]');
await p.waitForSelector('#tcards input[type=number]');
const cell = p.locator('#tcards input[type=number]').first(),
  first = await cell.inputValue(),
  id = await cell.getAttribute('data-tune'),
  box = `#tcards input[type=number][data-tune="${id}"]`,
  bag = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('tune-')).length),
  other = async () => String(await cell.evaluate((e) => +e.value + (+e.step || 1) * (+e.value >= +e.max ? -1 : 1)));
const one = await other();
await cell.fill(one);
await cell.press('Enter');
const kept = await val(box),
  two = await other();
await cell.fill(two);
await cell.press('Enter');
check(
  '설정: 하나씩 되돌린다',
  (await undo(), (await val(box)) === kept) && (await undo(), (await val(box)) === first),
  [first, kept, await val(box)],
);
check('설정: 담은 것이 비었다', (await bag()) === 0);
check('설정: 다시 한다', (await redo(), (await val(box)) === kept));
// 누르는 사이에 화면이 새로 그려져도 눌린다
const put = await p.locator('#tput').boundingBox();
await p.mouse.move(put.x + 24, put.y + put.height / 2);
await p.mouse.down();
await p.evaluate(async () => (await import('/ui/values.js')).tune.draw());
await p.mouse.up();
await p.waitForFunction(() => document.getElementById('tput').disabled);
await p.waitForTimeout(300);
check('설정: 게임에 넣은 값', s.draft.state().changed === 1);
await undo();
check(
  '설정: 넣은 뒤에는 넣은 것을 되돌린다',
  s.draft.state().changed === 0 && (await val(box)) === first,
  await val(box),
);
await p.click('#tredo');
for (let i = 0; i < 80 && s.draft.state().changed !== 1; i++) await p.waitForTimeout(100);
check('설정: 단추도 같은 일을 한다', s.draft.state().changed === 1);
await undo();
await p.keyboard.press('Escape');

// 선물
await p.click('[data-panel=gift]');
await p.waitForSelector('#gshelf [data-item]');
await p.locator('#gshelf [data-item]').nth(0).click();
await p.locator('#gshelf [data-item]').nth(1).click();
const n = () => p.locator('#gbasket li.row').count();
check('선물: 둘을 담았다', (await n()) === 2);
await p.click('#gnote');
await p.keyboard.type('복 많이');
check('선물: 적던 말', (await undo(), (await val('#gnote')) === ''), await val('#gnote'));
check(
  '선물: 담은 것이 하나씩 빠진다',
  (await undo(), (await n()) === 1) && (await undo(), (await n()) === 0),
  await n(),
);
check('선물: 다시 담는다', (await redo(), (await n()) === 1));
await p.click('[data-gift=bag]');
await p.waitForSelector('[data-bag]');
const bags = await p.locator('[data-bag]').count();
await p.locator('[data-bag]').first().getByText('보관', { exact: true }).click();
check('선물: 보관한 보따리도 돌아온다', (await undo(), (await p.locator('[data-bag]').count()) === bags));
await p.click('#dock .shut');

// 행사와 공지의 팝업
await p.click('[data-panel=event]');
await p.click('#evnew');
await p.fill('#fname', '새 잔치');
await p.selectOption('#fguest', { index: 1 });
check('행사: 고른 손님', (await undo(), (await val('#fguest')) === ''), await val('#fguest'));
check('행사: 적은 이름', (await undo(), (await val('#fname')) === ''));
check('행사: 다시', (await redo(), (await val('#fname')) === '새 잔치'));
await p.keyboard.press('Escape');
await p.click('[data-panel=news]');
await p.click('#nnew');
await p.click('#nadd');
await p.locator('.ntext').nth(1).fill('둘째 줄');
const lines = () => p.locator('.nline').count();
check('공지: 적은 줄', (await undo(), (await lines()) === 2 && (await p.locator('.ntext').nth(1).inputValue()) === ''));
check('공지: 더한 줄', (await undo(), (await lines()) === 1), await lines());
check('공지: 다시', (await redo(), await redo(), (await p.locator('.ntext').nth(1).inputValue()) === '둘째 줄'));
await p.keyboard.press('Escape');

// 운영팀: 옮긴 담당과 설정
await p.click('[data-tab=team]');
const node = p.locator('#world > :not(svg)').first(),
  spot = () => p.evaluate(() => localStorage.getItem('flow') ?? '{}'),
  at = await node.boundingBox();
await p.mouse.move(at.x + 20, at.y + 12);
await p.mouse.down();
await p.mouse.move(at.x + 80, at.y + 70, { steps: 4 });
await p.mouse.up();
await p.waitForTimeout(50);
check('운영팀: 담당을 옮겼다', (await spot()) !== '{}', await spot());
check('운영팀: 옮긴 것을 되돌린다', (await undo(), (await spot()) === '{}'), await spot());
await p.click('[data-flow=set]');
await p.click('#aadd');
await p.fill('#aname', '소식지기');
const mates = () => p.locator('[data-mate]').count(),
  was = await mates();
await undo();
check('에이전트 설정: 적은 이름', (await val('#aname')) === '새 담당 1', await val('#aname'));
check('에이전트 설정: 더한 담당', (await undo(), (await mates()) === was - 1), [
  was,
  await mates(),
  await p.textContent('#say'),
]);
await redo();
await p.click('#agentsave');
await said('적어 두었다');
const team = () => p.evaluate(async () => (await (await fetch('/api/agents')).json()).settings.team.length);
const full = await team();
check('에이전트 설정: 적용한 것도 되돌린다', (await undo(), (await team()) === full - 1), await p.textContent('#say'));

// 지식
await p.click('[data-tab=know]');
await p.click('[data-start=log]');
await p.waitForSelector('#kpage [contenteditable=true]');
const title = await val('#ktitle');
await p.fill('#ktitle', '바꾼 제목');
check('지식: 제목', (await undo(), (await val('#ktitle')) === title), await val('#ktitle'));
const text = () => p.textContent('#kpage');
await p.locator('#kpage [contenteditable=true] p').first().click();
await p.keyboard.press('End');
await p.keyboard.type('괴물 셋');
check('지식: 적었다', (await text()).includes('괴물 셋'));
await p.keyboard.press('Control+z');
await p.waitForTimeout(200);
check('지식: 글 안에서', !(await text()).includes('괴물 셋'));
await p.keyboard.press('Control+Shift+z');
await p.waitForTimeout(200);
await away('#kstate');
check('지식: 글 밖에서도', (await undo(), !(await text()).includes('괴물 셋')), await p.textContent('#say'));
await p.waitForTimeout(900);
await p.click('#kdrop');
await said('휴지통');
await p.waitForTimeout(200);
await undo();
await p.waitForSelector('#ktitle');
check('지식: 휴지통에 넣은 글이 돌아온다', (await val('#ktitle')) === title);

// 되돌릴 것이 없는 자리
await p.click('[data-tab=homes]');
check('이용자: 보기만 하는 곳에는 단추가 없다', !(await p.isVisible('#gundo')));
check('이용자: 뒤의 게임을 되돌리지 않는다', (await undo()).includes('되돌릴 것이 없다'));
check('화면 오류가 없다', !errs.length, errs);
await b.close();
await s.close();
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
