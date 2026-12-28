// 가는 한 줄을 진짜 브라우저로 끝까지 돈다. 이슈는 가짜로 보낸다(GitHub에 닿지 않는다). 게임을 받아 둔 뒤에: npm run test:ui
import { openHelp, sheet } from '../packages/schema/sheet.mjs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, copyFileSync } from 'node:fs';
import { config } from '../apps/server/config.mjs';
import { openCatalog } from '../apps/server/catalog.mjs';
import { openGame } from '../apps/server/game.mjs';
import { start } from '../apps/server/index.mjs';
import { readValue } from '../packages/game-data/index.mjs';
const need = createRequire(import.meta.url);
let pw;
try {
  pw = need('playwright');
} catch {
  pw = need(join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const work = mkdtempSync(join(tmpdir(), 'ops-')),
  sent = [],
  c = { ...config(), work, port: 0, gamePort: 0 };
// 엔진도 가짜로 바꾼다. 말을 알아듣는 일만 흉내 내고, 도구는 진짜 길(/mcp)로 부른다
const engine = {
  installed: async () => '가짜 엔진',
  ask: async ({ text, url, key, onText }) => {
    const call = async (name, args = {}) =>
      (
        await (
          await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
          })
        ).json()
      ).result;
    if (text.includes('성탄절'))
      onText((await call('event_open', { id: 'yule' })).isError ? '못 했다' : '성탄절을 열었다');
    else {
      await call('gm_weather', { to: 'snow' });
      const r = await call('gm_beast', { kind: 'wolf', n: 3 });
      onText(r.isError ? r.content[0].text : '눈이 오고 괴물 셋이 왔다');
    }
    return { session: 's' };
  },
};
const fake = {
  engine,
  send: async (i) => {
    sent.push(i);
    return { number: 999, url: 'x' };
  },
};
for (const f of ['names.json', 'help.json', 'extra.json'])
  if (existsSync(join(config().work, f))) copyFileSync(join(config().work, f), join(work, f));
let s = await start(c, fake),
  bad = 0;
const check = (n, ok, d = '') => {
  console.log(ok ? '합격  ' : '불합격', n, ok ? '' : JSON.stringify(d));
  if (!ok) bad++;
};
const b = await pw.chromium.launch(),
  p = await b.newPage({ viewport: { width: 1440, height: 900 } }),
  errs = [],
  out = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('request', (r) => {
  if (!r.url().startsWith('http://127.0.0.1') && !/^(data|blob):|fonts\.g/.test(r.url())) out.push(r.url());
});
await p.route(/fonts\./, (r) => r.abort());
const shot = async (k) => {
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, k + '.png') });
  },
  game = () => p.frames().find((f) => f.url().startsWith(s.play)),
  up = async () => {
    await p.waitForFunction(() => document.getElementById('say').textContent === '게임이 떴다', null, {
      timeout: 15000,
    });
    await game().waitForSelector('#scene .man');
    await p.waitForTimeout(600);
  };
const width = async () => {
    // 게임이 첫 그림을 그리기 전에 읽지 않는다
    await game().waitForFunction(() => document.getElementById('scene')?.getAttribute('viewBox'));
    return game().evaluate(() => +document.getElementById('scene').getAttribute('viewBox').split(' ')[2]);
  },
  state = () => p.evaluate(async () => (await fetch('/api/state')).json()),
  val = async (id) => (await state()).values.find((v) => v.id === id).value;
const drag = async (id, v) => {
  await p.locator(`[data-id="${id}"]`).fill(String(v));
  await p.waitForTimeout(500);
};
const rim = () =>
  game().evaluate(
    () =>
      [...document.querySelectorAll('#scene path')].map((e) => e.getAttribute('d')).join().length +
      ':' +
      [...document.querySelectorAll('#scene .sp')]
        .filter((e) => e.style.display !== 'none')
        .slice(0, 30)
        .map((e) => e.getAttribute('transform'))
        .join(),
  );
const cam = () => p.click('[data-panel=camera]');
await p.goto(s.studio);
await up();
await cam();
await shot('1-start');
check('작업대에 게임이 뜬다', (await game().locator('#scene .man').count()) > 5);
const w0 = await width(),
  said = () => p.locator('#say').textContent();
await p.evaluate(() => {
  const i = document.querySelector('[data-id="CAMERA.far"]');
  i.value = 0.3;
  i.dispatchEvent(new Event('input'));
});
await p.waitForTimeout(400);
check('화면에 막혀 먹지 않는 값을 알려 준다', /0\.3 대신 0\.\d+/.test(await said()), await said());
await p.reload();
await up();
await cam();
await drag('CAMERA.start.0', 0.75);
const w1 = await width();
await shot('2-start075');
check('막대를 옮기면 바로 보인다', w1 < w0 * 0.9 && (await said()) === '지금 화면의 크기 0.75', [w0, w1, await said()]);
check('초안에 남는다', (await val('CAMERA.start.0')) === 0.75);
await p.reload();
await up();
await cam();
check('다시 지은 게임도 같은 크기이다', Math.abs((await width()) - w1) < 2, [w1, await width()]);
check(
  '지은 게임의 파일에 값이 있다',
  readValue(readFileSync(join(s.game.dir, 'data/camera.js'), 'utf8'), 'CAMERA.start.0') === 0.75,
);
await p.click('#undo');
await up();
// 앞의 게임이 아직 보일 수 있다. 다시 뜰 때까지 기다린다
for (let i = 0; i < 40 && Math.abs((await width().catch(() => 0)) - w0) >= 2; i++) await p.waitForTimeout(250);
check('되돌리면 처음으로 온다', Math.abs((await width()) - w0) < 2 && (await val('CAMERA.start.0')) === 0.5, [
  w0,
  await width(),
]);
await p.click('#redo');
await up();
for (let i = 0; i < 40 && Math.abs((await width().catch(() => 0)) - w1) >= 2; i++) await p.waitForTimeout(250);
check('다시 하면 고친 값이 된다', Math.abs((await width()) - w1) < 2);
const r0 = await rim();
await drag('CAMERA.bend.0.0', 3.5);
check('땅이 바로 휜다', (await rim()) !== r0);
await shot('3-bend');
await drag('CAMERA.near', 0.6);
check('어긋나는 값은 막고 까닭을 말한다', (await val('CAMERA.near')) === 0.9);
await up();
await drag('CAMERA.home.0', 0.9);
await up();
check('다시 지어야 보이는 값도 된다', (await val('CAMERA.home.0')) === 0.9);
await p.click('[data-size=tall]');
await up();
await shot('4-phone');
check('휴대폰 크기로 바뀐다', (await game().evaluate(() => innerWidth)) === 390);
await p.click('#send');
await p.waitForSelector('#ask[open]');
await shot('5-issue');
await p.click('#yes');
await p.waitForFunction(() => document.getElementById('say').textContent.includes('#999'));
check(
  '이슈를 한 번 보낸다',
  sent.length === 1 && sent[0].body.includes('CAMERA.start.0') && sent[0].body.includes('+  start: [0.75, 0.6]'),
  sent[0]?.body,
);
const post = (origin, path, data) =>
  fetch(s.studio + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify(data),
  }).then((r) => r.status);
check(
  '같은 초안은 두 번 보내지 않는다',
  (await post(s.studio, '/api/issue', { seen: sent[0].body })) === 400 && sent.length === 1,
);
check(
  '다른 곳과 게임이 보낸 요청을 막는다',
  (await post('http://evil.test', '/api/command', { type: 'undo' })) === 403 &&
    (await post(s.play, '/api/command', { type: 'undo' })) === 403,
);
// ── 설정값 ──
{
  const gmsay = (t) =>
      p.waitForFunction((x) => document.getElementById('say').textContent.includes(x), t, { timeout: 9000 }),
    id = 'MONSTERS.0.power',
    turn = () => s.gm.world().save.turn;
  const odds = async () => {
    await s.gm.run({ type: 'beast', kind: 'boar', n: 1 });
    await p.waitForTimeout(400);
    const t = await game().locator('#veil').textContent();
    await shot('5c-beast');
    await s.gm.run({ type: 'clear' });
    return +t.match(/이길 가망 (\d+)%/)?.[1];
  };
  const box = (i) => p.locator(`#tcards [data-tune="${i}"]`),
    go = (g) => p.click(`[data-group="${g}"]`),
    pour = async (t) => {
      await p.click('#tput');
      await gmsay(t);
    },
    set = async (i, x) => {
      await p.fill('#tfind', i);
      await box(i).fill(x);
      await box(i).press('Enter');
    };
  await p.click('[data-size=wide]');
  await up();
  await s.gm.run({ type: 'season', to: 3 });
  const easy = await odds();
  await p.click('[data-tab=tune]');
  const src0 = await p.getAttribute('#game', 'src'),
    t0 = turn(),
    all = (await state()).values.filter((v) => !v.id.startsWith('CAMERA.') && v.file === 'data/tuning.js');
  check(
    '설정이 묶음으로 나온다',
    (await p.locator('[data-group]').count()) > 3 && all.length > 500 && (await p.locator('#tcards .card').count()) > 0,
  );
  {
    const l = sheet(all).flatMap((x) => x.cards.flatMap((c) => c.items.map((y) => y.v.id)));
    check('모든 값이 그래프에 꼭 한 번씩 나온다', l.length === all.length && new Set(l).size === l.length, [
      l.length,
      all.length,
    ]);
  }
  const cat = await openCatalog(await openGame(c), work),
    off = all.filter((v) => cat.refuse(v.id, v.value) || v.base !== v.value).map((v) => v.id);
  check('지금 값은 모두 정한 범위 안이다', !off.length, off);
  if (existsSync(join(work, 'help.json'))) {
    const hp = openHelp(cat.help),
      no = all.filter((v) => !hp.of(v.id)).map((v) => v.id);
    check('값마다 쉬운 설명이 있다', !no.length, no);
  }
  await go(all[0].group);
  const bar = p.locator('[data-col]').first(),
    pid = await bar.getAttribute('data-col'),
    old = all.find((v) => v.id === pid),
    r = await bar.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height * 0.5);
  await p.mouse.down();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height * 0.15, { steps: 5 });
  await p.mouse.up();
  await shot('5a-tune');
  check(
    '그래프를 끌면 값이 바뀌고 담아 두기만 한다',
    +(await box(pid).inputValue()) > old.value &&
      (await state()).values.find((v) => v.id === pid).value === old.value &&
      (await p.textContent('#tput')).includes('(1)'),
  );
  check('곁에 바뀐 값이 나온다', (await p.locator('#tinfo .num .moved').count()) === 1);
  await p.click('#tclear');
  check('담은 것을 비운다', +(await box(pid).inputValue()) === old.value && (await p.isDisabled('#tput')));
  await set(id, '9999');
  check(
    '범위 밖은 끝값으로 맞추고 까닭을 말한다',
    +(await box(id).inputValue()) === all.find((v) => v.id === id).max &&
      (await p.textContent('#tcount')).includes('까지만'),
  );
  await set(id, '7');
  await p.reload();
  await up();
  await p.click('[data-tab=tune]');
  check('다시 열어도 담은 것이 남는다', (await p.textContent('#tput')).includes('(1)') && (await val(id)) === 3);
  const src1 = await p.getAttribute('#game', 'src');
  await pour('이제 7');
  await shot('5b-tune');
  check(
    '놀던 마을 그대로 값이 들어간다',
    (await val(id)) === 7 && (await p.getAttribute('#game', 'src')) === src1 && turn() === t0,
  );
  const hard = await odds();
  check('괴물의 힘을 올리면 게임의 이길 가망이 준다', hard < easy, [easy, hard]);
  await p.click('#tundo');
  await p.waitForFunction((i) => document.querySelector(`#tcards [data-tune="${i}"]`)?.value === '3', id);
  await p.click('#tredo');
  await p.waitForFunction((i) => document.querySelector(`#tcards [data-tune="${i}"]`)?.value === '7', id);
  check('되돌리고 다시 해도 게임을 닫지 않는다', (await p.getAttribute('#game', 'src')) === src1);
  await set('TUNING.giantCry', '6');
  const many0 = (await state()).changed;
  await p.click('#tput');
  await p.waitForFunction(() => document.getElementById('tcount').classList.contains('no'));
  check(
    '어긋난 값은 까닭을 말하고 담은 채로 둔다',
    (await p.textContent('#tcount')).includes('작아야') &&
      (await p.textContent('#tput')).includes('(1)') &&
      (await state()).changed === many0,
  );
  await p.click('#tclear');
  await set('TUNING.medCap', '50');
  await set('TUNING.sickHeal', '0.5');
  await p.click('#tput');
  await up();
  check(
    '다시 지어야 하는 값은 게임을 새로 연다',
    (await p.getAttribute('#game', 'src')) !== src1 &&
      readValue(readFileSync(join(s.game.dir, 'data/tuning.js'), 'utf8'), 'MONSTERS.0.power') === 7 &&
      turn() === t0,
  );
  check(
    '여러 값이 한 번에 들어가고 되돌리기도 한 번이다',
    (await val('TUNING.sickHeal')) === 0.5 &&
      (await val('TUNING.medCap')) === 50 &&
      s.draft.state().log.at(-1).what.includes('2개를 한 번에'),
  );
  await go('바꾼 값');
  check('바꾼 것만 모아 본다', (await p.locator('#tlist tbody tr').count()) === 3);
  await shot('5d-changed');
  await p.fill('#tfind', '없는이름이다');
  check('없으면 없다고 말한다', (await p.textContent('#tcards')).includes('없다'));
  await p.fill('#tfind', '');
  const cam = (await state()).changed - 3;
  await p.click('#treset');
  await up();
  check('모두 게임의 값으로는 카메라 값을 건드리지 않는다', (await state()).changed === cam, (await state()).changed);
  await p.click('[data-tab=game]');
  await s.gm.run({ type: 'fresh' });
}
// ── 도구 막대 ──
{
  const at = () =>
      p.evaluate(() => [document.getElementById('tools').offsetLeft, document.getElementById('tools').offsetTop]),
    pull = async (dx, dy) => {
      const g = await p.locator('#grip').boundingBox(),
        x = g.x + g.width / 2,
        y = g.y + g.height / 2;
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx, y + dy, { steps: 8 });
      await p.mouse.up();
    },
    home = await at();
  check(
    '도구는 그림이고 저마다 이름이 있다',
    await p.evaluate(() =>
      [...document.querySelectorAll('#tools button:not(#grip)')].every(
        (b) => b.querySelector('svg')?.children.length > 0 && b.getAttribute('aria-label') && b.dataset.tip,
      ),
    ),
  );
  await pull(500, 60);
  const there = await at();
  check('끌면 게임 위로 옮겨 간다', there[0] === home[0] + 500 && there[1] === home[1] + 60, [home, there]);
  await p.click('[data-panel=event]');
  check('옮긴 뒤에도 눌린다', await p.locator('#eventbox').isVisible());
  await p.reload();
  await up();
  check('다시 열어도 그 자리이다', String(await at()) === String(there), await at());
  await pull(5000, 5000);
  check(
    '화면 밖으로 나가지 않는다',
    await p.evaluate(() => {
      const t = document.getElementById('tools').getBoundingClientRect(),
        b = document.getElementById('bench').getBoundingClientRect();
      return t.right <= b.right && t.bottom <= b.bottom;
    }),
  );
  await p.locator('#grip').dblclick();
  check('두 번 누르면 제자리로 온다', String(await at()) === String(home), await at());
}
// ── GM 모드 ──
const gmsay = (t) =>
    p.waitForFunction((x) => document.getElementById('say').textContent.includes(x), t, { timeout: 9000 }),
  G = () => s.gm.state(),
  look = () => G().look,
  food = () => s.gm.world().save.food;
await p.click('[data-size=wide]');
await up();
await p.click('[data-panel=gm]');
await p.click('[data-wx=snow]');
await gmsay('날씨: 눈');
check(
  '날씨가 바로 바뀐다',
  (await game().evaluate(() => document.getElementById('sky').dataset.w)) === 'snow' && look().wx === 'snow',
);
await shot('6-snow');
await p.click('[data-sn="3"]');
await gmsay('철: 겨울');
check('철이 바뀐다', look().season === 3);
await p.selectOption('#beast', 'tiger');
await p.fill('#beastn', '2');
await p.click('#callbeast');
await gmsay('괴물이 왔다');
check('괴물이 마을로 온다', look().cards.length === 2 && (await game().locator('#veil').isVisible()));
await shot('7-beast');
await p.click('#clear');
await gmsay('치웠다');
check('묻는 창을 치운다', !look().cards.length && !(await game().locator('#veil').isVisible()));
await p.click('#gundo');
await gmsay('되돌렸다');
for (const [width, height] of [
  [1366, 768],
  [1440, 900],
]) {
  await p.setViewportSize({ width, height });
  await p.waitForTimeout(200);
  const over = await p.evaluate(() => {
    const b = document.getElementById('panel').getBoundingClientRect().bottom;
    return [...document.querySelectorAll('[data-wx], #callbeast, #waiting button, #quick button')]
      .filter((x) => x.getBoundingClientRect().bottom > b)
      .map((x) => x.textContent);
  });
  check(`자주 쓰는 단추가 다 보인다 ${width}x${height}`, !over.length, over);
  await shot(`7-panel-${height}`);
}
await p.click('#clear');
await gmsay('치웠다');
const people = look().people;
await p.click('[data-fold="살림"] summary');
await p.click('[data-crowd="50"]');
await gmsay('50명');
check('사람이 는다', look().people === people + 50 && (await game().locator('#scene .who').count()) >= 50);
await shot('8-crowd');
await p.click('#gundo');
await gmsay('되돌렸다');
check('되돌리면 앞의 마을이다', look().people === people);
await p.click('#gredo');
await gmsay('다시 했다');
check('다시 하면 돌아온다', look().people === people + 50);
await p.click('#gundo');
await gmsay('되돌렸다');
const f0 = food();
await game().evaluate(() => {
  document.querySelector('[data-a=step]').click();
});
await p.waitForTimeout(1200);
check('사람이 놀아도 작업대가 안다', look().season === 0 && food() !== f0, [look().season, f0, food()]);
const at = look().turn;
await p.reload();
await up();
await p.waitForTimeout(300);
check('다시 열어도 놀던 마을이다', look().turn === at);
if (look().cards.length) {
  await p.click('#clear');
  await gmsay('치웠다');
}
await p.click('[data-ev=dawn]');
await gmsay('새해 손님을 열었다');
await p.click('#quickstop');
await gmsay('멈추고');
await p.click('.bars .yule');
await p.click('#evopen');
await gmsay('성탄절을 열었다');
check('행사를 연다', (await game().locator('#scene [data-a=xmas]').count()) === 1 && G().event.checks.start.ok);
for (const k of ['before', 'middle', 'last', 'after']) {
  await p.click(`[data-step=${k}] button`);
  await p.waitForFunction((x) => document.querySelector(`[data-step=${x}]`)?.classList.contains('now'), k);
  if (k === 'middle') await shot('9-yule');
}
check(
  '다섯 때의 점검이 모두 맞는다',
  G().events[0].steps.every((x) => G().event.checks[x.id]?.ok),
  G().event,
);
check('끝난 뒤에는 나무가 없다', (await game().locator('#scene [data-a=xmas]').count()) === 0);
await shot('10-after');
await p.click('#evstop');
await gmsay('멈추고');
check('멈추면 오늘로 온다', !look().dated && !G().event);
await p.click('#gundo');
await gmsay('되돌렸다');
check('멈춘 것도 되돌린다', G().event?.step === 'after' && look().dated);
await p.click('#evstop');
await gmsay('멈추고');
// ── 대화 ──
await p.fill('#text', '눈 오는 날에 괴물 셋 불러 줘');
await p.press('#text', 'Control+Enter');
await p.waitForFunction(() => document.getElementById('talk').textContent.includes('괴물 셋이 왔다'), null, {
  timeout: 9000,
});
check(
  '말하면 게임에서 바로 벌어진다',
  look().wx === 'snow' && look().cards.length === 3 && G().log.at(-1).who === '운영 팀장',
);
await shot('11-chat');
await p.click('#clear');
await gmsay('치웠다');
await p.click('[data-tab=team]');
await p.locator('[data-agent=lead] .s-done').waitFor({ timeout: 3000 });
check(
  '운영팀 탭에 한 일이 남는다',
  (await p.locator('.track .run').count()) === 1 &&
    (await p.locator('.node').count()) === 4 &&
    (await p.locator('[data-agent=lead] .s-done').count()) === 1,
);
await shot('12-team');
await p.click('[data-side=act]');
check(
  '부른 도구와 답이 차례로 보인다',
  /GM 명령|날씨/.test(await p.textContent('#sidebody')) && (await p.locator('#sidebody [data-call]').count()) === 2,
  await p.textContent('#sidebody'),
);
await p.click('#tprev');
await p.click('#tprev');
await p
  .locator('[data-agent=lead] .s-working')
  .waitFor({ timeout: 3000 })
  .catch(() => {});
check(
  '다시 보면 노드도 그때로 돌아간다',
  (await p.locator('[data-agent=lead] .s-working').count()) === 1 && (await p.isVisible('#tlive')),
);
await p.click('#tlive');
await p.locator('[data-agent=lead] .s-done').waitFor({ timeout: 3000 });
const zoomed = () => p.textContent('#flowfoot');
await p.mouse.move(500, 500);
const before = await zoomed();
await p.mouse.wheel(0, -300);
await p.waitForTimeout(100);
const near = await zoomed();
await p.keyboard.press('0');
check('휠로 키우고 0으로 전체를 본다', near !== before && (await zoomed()) === before, [before, near]);
await p.click('[data-flow=set]');
await p.click('[data-engine=codex] input[value=own]');
await p.fill('[data-dir=codex]', join(process.cwd(), 'docs'));
await p.click('#agentsave');
await p.waitForFunction(() => /운영툴 폴더 안/.test(document.querySelector('#agentpop .msg').textContent));
await p.fill('[data-dir=codex]', '');
await p.click('#aadd');
await p.fill('#aname', '행사 도우미');
await p.selectOption('#aengine', 'codex');
await shot('12b-agents');
await p.click('#agentsave');
await p.waitForFunction(() => document.querySelectorAll('.node').length === 5);
const kept = JSON.parse(readFileSync(join(work, 'agents.json'), 'utf8'));
check(
  '담당을 더하고 엔진과 홈 폴더를 고른 것이 남는다',
  kept.team.at(-1).engine === 'codex' && kept.team.at(-1).name === '행사 도우미' && kept.codex.home === 'own',
  kept,
);
// ── 지식 ──
await p.click('[data-tab=know]');
await p.click('[data-start=log]');
await p.locator('#kpage .bn-editor').waitFor({ timeout: 8000 });
await p.fill('#ktitle', '눈 오는 날의 일지');
await p.click('#kpage [data-content-type=bulletListItem] >> nth=0');
await p.keyboard.type('괴물 셋을 불렀다');
await p.waitForFunction(() => document.getElementById('kstate').textContent === '저장됨', null, { timeout: 5000 });
await shot('12c-know');
await p.click('#knew');
await p.fill('#kfind', '괴물 셋');
await p.click('#klist [data-know]');
await p.locator('#kpage .bn-editor').waitFor();
check(
  '지식: 틀로 시작해 적으면 저절로 남고, 찾아서 다시 연다',
  (await p.inputValue('#ktitle')) === '눈 오는 날의 일지' &&
    (await p.textContent('#kpage')).includes('괴물 셋을 불렀다') &&
    readdirSync(join(work, 'know')).length === 1,
);
await p.click('#kpage [data-content-type=bulletListItem] >> nth=0');
await p.keyboard.press('End');
await p.keyboard.press('Enter');
await p.keyboard.type('/');
await p.waitForTimeout(400);
check('빗금을 치면 넣을 것을 한국어로 고른다', /제목|목록/.test(await p.textContent('body')));
await shot('12d-slash');
await p.keyboard.press('Escape');
await p.keyboard.press('Backspace');
await p.click('#kdrop');
await p.fill('#kfind', '');
await p.click('#kbin');
await p.click('[data-gone] >> text=되살리기');
await p.click('#kbin');
await p.locator('#klist [data-know]').waitFor({ timeout: 3000 });
check('휴지통에서 되살린다', (await p.locator('#klist [data-know]').count()) === 1);
await s.gm.run({ type: 'event_step', id: 'dawn', step: 'middle' }, '행사·맵');
await p.click('[data-tab=game]');
await p.waitForFunction(() => document.querySelector('#eventbox h3')?.textContent === '새해 손님');
check('다른 행사로 바로 건너가고 판이 따라간다', look().dated && G().event.id === 'dawn');
await p.click('[data-tab=team]');
await p.click('[data-agent=event]');
await p.fill('#text', '성탄절 열어 줘');
await p.click('#sendtext');
await p.waitForFunction(() => document.getElementById('talk').textContent.includes('성탄절을 열었다'));
check('탭이 가려져 있어도 게임에서 돈다', G().event?.id === 'yule' && look().saw.tree);
await p.click('[data-tab=game]');
await p.waitForTimeout(400);
await p.click('#theme');
await shot('13-light');
// 한마디: 게임에 그 연출이 없으면 판이 없고, 있으면 켜진다. 연출은 가짜로 끼운다
{
  const has = (await p.isVisible('[data-panel=note]')) === true;
  if (!has) {
    check('게임에 없는 연출이면 한마디 단추가 없다', true);
    await p.route(
      (u) => u.href.startsWith(s.play),
      async (r) => {
        const a = await r.fetch(),
          t = await a.text(),
          at = 'const noteKit = () =>';
        if (!t.includes(at)) return r.fulfill({ response: a, body: t });
        await r.fulfill({
          response: a,
          body: t.replace(
            at,
            () =>
              `const NOTEFIT = { shout: 14, banner: 20 }, noteLooks = () => [{ id: 'giant', name: '거인이 메고 온다' }, { id: 'birds', name: '까치가 물고 온다' }], showNote = (n) => { globalThis.opsShown = n; return n.text.includes('안돼') ? { ok: false, bad: ['게임이 거절했다'] } : { ok: true, bad: [] }; };\n${at}`,
          ),
        });
      },
    );
    await p.reload();
    await up();
  }
  await p.click('[data-tab=game]');
  await p.click('[data-panel=note]');
  check('글이 비면 보낼 수 없다', await p.isDisabled('#nshow'));
  const before = JSON.stringify([s.gm.world().save.people.length, s.gm.state().canUndo]);
  await p.fill('#ntext', '새해 복 많이');
  await p.click('#nshow');
  await p.waitForFunction(() => document.getElementById('say').textContent.startsWith('게임에 넣었다'));
  await shot('n1-shout');
  await p.click('[data-note=banner]');
  await p.fill('#ntext', '솔방울 부족 만세');
  await p.selectOption('#nlook', 'birds');
  await shot('n2-banner');
  await p.click('#nshow');
  for (let i = 0; i < 50 && !s.gm.state().log.at(-1).what.startsWith('플래카드'); i++) await p.waitForTimeout(100);
  const log = s.gm.state().log.slice(-2);
  check(
    '외치기와 플래카드가 게임에 가고 마을은 그대로이다',
    log[0].what === '함께 외치기: 새해 복 많이' &&
      log[1].what === '플래카드: 솔방울 부족 만세' &&
      before === JSON.stringify([s.gm.world().save.people.length, s.gm.state().canUndo]),
    log,
  );
  if (!has) {
    check(
      '적은 그대로 간다',
      JSON.stringify(await game().evaluate(() => globalThis.opsShown)) ===
        JSON.stringify({ kind: 'banner', text: '솔방울 부족 만세', look: 'birds' }),
    );
    await p.fill('#ntext', '이건 안돼');
    await p.click('#nshow');
    await p.waitForFunction(() => document.getElementById('say').textContent.includes('게임이 거절했다'));
    check('게임이 거절하면 까닭을 보인다', true);
    await p.unrouteAll({ behavior: 'ignoreErrors' });
    await p.route(/fonts\./, (r) => r.abort());
    await p.reload();
    await up();
  }
}
// 버전: 지금 쓰는 판을 늘 보이고, 운영툴과 게임에서 달라진 것을 본다. 살피기는 누르지 않는다(바깥에 묻는다)
{
  const own = JSON.parse(readFileSync(new URL('../packages/versions/list.json', import.meta.url))),
    now = own[0].v;
  check('버전이 늘 보인다', (await p.textContent('#ver')).includes(`v${now}`));
  await p.click('#ver');
  check('누르면 달라진 것이 나온다', (await p.locator('.vone').count()) === own.length);
  check('지금 쓰는 버전을 알린다', (await p.locator('.vone.now').getAttribute('data-v')) === now);
  await shot('v1-ops');
  await p.click('[data-kind=fix]');
  check(
    '갈래로 고른다',
    (await p.locator('.vone li').count()) === own.flatMap((v) => v.items).filter((i) => i.kind === 'fix').length,
  );
  await p.click('[data-kind=""]');
  await p.fill('#vfind', '선물 보따리');
  check('말로 찾는다', (await p.locator('.vone').count()) === 1);
  await p.click('[data-which=game]');
  check('게임의 판이 보인다', (await p.textContent('#vside')).includes(s.game.commit.slice(0, 7)));
  await shot('v2-game');
  await p.click('[data-kind=log]');
  check('게임의 작업 기록이 보인다', (await p.locator('.vone li').count()) > 0);
  await p.keyboard.press('Escape');
  check('버전 창도 Esc로 닫는다', !(await p.isVisible('#vtab')));
}
// 큰 창과 팝업
{
  await p.click('[data-tab=game]');
  await p.click('[data-tab=tune]');
  check('설정은 게임 위에 창으로 뜬다', (await p.isVisible('#ttab')) && (await p.isVisible('#tools')));
  await p.keyboard.press('Escape');
  check('Esc로 닫으면 하던 게임이다', !(await p.isVisible('#ttab')) && (await p.isVisible('#frame')));
  await p.click('[data-tab=team]');
  await p.click('[data-tab=tune]');
  await p.click('#ttab .shut');
  check('닫으면 열기 전의 화면으로 돌아온다', await p.isVisible('#teamtab'));
  await p.click('[data-tab=game]');
  await p.click('[data-panel=event]');
  await p.click('[data-panel=gift]');
  const w = await p.evaluate(() => document.getElementById('dock').getBoundingClientRect().width);
  check('선물은 넓은 창이다', w > 1200, w);
  await shot('g1-window');
  await p.click('#dock .shut');
  check('선물을 닫으면 앞의 판이다', await p.isVisible('#eventbox'));
  if (await p.isVisible('#evnew')) {
    await p.click('#evnew');
    await p.fill('#fname', '적던 이름');
    await p.fill('#fgifts', '0').catch(() => {});
    await p.click('#eventpop .shut');
    await p.click('#evnew');
    check('팝업을 닫았다 열어도 적던 글이 남는다', (await p.inputValue('#fname')) === '적던 이름');
    await p.fill('#fname', '');
    await p.click('#evsave');
    await p.waitForFunction(() => document.querySelector('#eventpop .msg').textContent.length > 3);
    check('넣지 못한 까닭이 팝업 안에 보인다', await p.isVisible('#eventpop'));
    await p.click('#eventpop .shut');
  }
  await p.click('#calfold');
  const low = await p.evaluate(() => document.getElementById('below').clientHeight);
  await p.click('#calfold');
  check('달력을 접으면 자리가 준다', low < 80 && (await p.isVisible('.cal')), low);
  const names = await p.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => b.checkVisibility() && !b.textContent.trim() && !b.getAttribute('aria-label'))
      .map((b) => b.outerHTML.slice(0, 90)),
  );
  check('그림만 있는 단추에도 이름이 있다', !names.length, names);
  await p.click('[data-panel=gm]');
}
// 게임 끄기와 켜기
{
  await p.click('[data-tab=game]');
  check(
    '어느 서버의 누구 마을인지 위에 보인다',
    /시험 마을 \(이 컴퓨터\) · \S+/.test(await p.textContent('#place')),
    await p.textContent('#place'),
  );
  const save = () => JSON.stringify([s.gm.world().save.people, s.gm.world().off, s.gm.state().event]),
    had = save(),
    blank = () => p.waitForFunction(() => document.getElementById('game').src === 'about:blank');
  await p.click('#power');
  await blank();
  check('게임을 끄면 게임이 내려간다', (await p.isVisible('#wake')) && !(await p.isVisible('#frame')));
  await shot('o1-off');
  await p.click('[data-panel=gm]');
  await p.click('[data-wx=rain]');
  await p.waitForFunction(() => document.getElementById('say').textContent.includes('게임을 꺼 두었다'));
  check('꺼 둔 동안의 명령은 까닭을 말하고 마을을 두고 간다', save() === had);
  await p.click('[data-size=tall]');
  await p.waitForTimeout(300);
  check('크기를 바꾸어도 꺼진 채이다', await p.evaluate(() => document.getElementById('game').src === 'about:blank'));
  await p.click('[data-size=wide]');
  await p.click('[data-tab=tune]');
  check('다른 탭에서도 켤 수 있다', await p.isVisible('#power'));
  await p.click('[data-tab=game]');
  await p.click('#wake');
  await up();
  check('다시 켜면 그 마을이다', save() === had);
  await p.click('#power');
  await p.click('#power');
  await up();
  await p.waitForTimeout(800);
  check('껐다가 바로 켜도 켜진 채이다', await p.evaluate(() => document.getElementById('game').src !== 'about:blank'));
}
// 오른쪽 판의 폭
{
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.click('[data-tab=game]');
  const w = (id) => p.evaluate((i) => Math.round(document.getElementById(i).getBoundingClientRect().width), id),
    size = async () => [await w('dock'), await w('gametab')],
    [d0, g0] = await size(),
    at = await p.locator('.atdock').boundingBox(),
    x = at.x + at.width / 2,
    y = at.y + at.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - 90, y, { steps: 4 }); // 게임 위를 지난다
  await p.mouse.move(x - 180, y, { steps: 4 });
  await p.mouse.up();
  const [d1, g1] = await size();
  check('오른쪽 판을 끌어서 넓히면 게임 자리가 그만큼 준다', d1 - d0 === 180 && g0 - g1 === 180, [d0, d1, g0, g1]);
  await shot('w1-wide');
  await p.click('[data-tab=tune]');
  check('설정의 설명 판도 같은 폭이다', (await w('tinfo')) === d1, await w('tinfo'));
  await shot('w2-tune');
  await p.focus('.atinfo');
  await p.keyboard.press('ArrowRight');
  check('화살표로도 바꾼다', (await w('tinfo')) === d1 - 24);
  await p.reload();
  await up();
  check('다시 열어도 그 폭이다', (await w('dock')) === d1 - 24, await w('dock'));
  await p.setViewportSize({ width: 1000, height: 800 });
  const narrow = (n) =>
    p
      .waitForFunction((n) => document.getElementById('dock').getBoundingClientRect().width === n, n, { timeout: 5000 })
      .then(
        () => true,
        () => false,
      );
  const small = await narrow(360);
  await p.setViewportSize({ width: 1440, height: 900 });
  check('창이 좁으면 줄었다가 넓히면 고른 폭으로 돌아온다', small && (await narrow(d1 - 24)));
  await p.dblclick('.atdock');
  check('두 번 누르면 처음 폭이다', (await w('dock')) === d0);
}
check(
  'GM 길도 다른 곳의 요청을 막는다',
  (await post('http://evil.test', '/api/gm', { type: 'fresh' })) === 403 &&
    (await post(s.play, '/api/gm', { type: 'fresh' })) === 403 &&
    (await fetch(s.studio + '/mcp', { method: 'POST', body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' }))
      .status === 401 &&
    (await post(s.studio, '/api/gm', { type: 'balance' })) === 400,
);
await p.goto('about:blank');
await s.close();
s = await start(c, fake);
check('껐다 켜도 행사와 마을이 남는다', s.gm.state().event?.id === 'yule' && s.gm.world().off !== 0);
check('껐다 켜도 초안이 남는다', s.draft.state().changed === 3, s.draft.state().changed);
check('바깥으로 나간 요청이 없다', !out.length, out);
check('화면 오류가 없다', !errs.length, errs);
await b.close();
await s.close();
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
