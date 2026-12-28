// 「진짜 게임」에 닿는 화면(선물 보내기, 이용자의 마을 보기)을 진짜 브라우저로 끝까지 돈다. 닿는 곳은 이 컴퓨터의 흉내 서버뿐이다: npm run test:gift
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../apps/server/config.mjs';
import { start } from '../apps/server/index.mjs';
import { openService } from '../packages/service/index.mjs';
import { KEY, id, openFake } from './fake-service.mjs';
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
  work = mkdtempSync(join(tmpdir(), 'ops-gift-')),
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
const open = async (s, size) => {
  const p = await b.newPage({ viewport: size ?? { width: 1366, height: 768 } });
  await p.route(/fonts\./, (r) => r.abort());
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
  await p.waitForFunction(() => !document.querySelector('[data-panel=gift]').disabled);
  await p.click('[data-panel=gift]');
  await p.waitForSelector('[data-item=food]', { timeout: 30000 });
  return p;
};
const shot = async (p, n) => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, n + '.png') });
// 열쇠가 없을 때
{
  const s = await start(c, { engine, send: no, service: openService() }),
    p = await open(s);
  check('열쇠가 없으면 진짜 게임을 고를 수 없다', await p.isDisabled('[data-real=yes]'));
  check('까닭을 말한다', (await p.textContent('#gwhere')).includes('아직 진짜 게임에 잇지 않았다'));
  await p.close();
  await s.close();
}
const s = await start(c, { engine, send: no, service: openService({ url: f.url, key: KEY }) }),
  p = await open(s),
  says = (t) => p.waitForFunction((x) => document.getElementById('say').textContent.includes(x), t),
  dim = (q) => p.$eval(q, (e) => getComputedStyle(e).borderColor);
check(
  '처음에는 시험 마을이다',
  (await p.getAttribute('[data-real=no]', 'aria-pressed')) === 'true' && !!(await p.$('#gsend')),
);
const calm = await dim('#gwhere');
await p.click('[data-item=food]');
await p.click('[data-real=yes]');
check(
  '진짜 게임은 글과 색이 다르다',
  (await p.textContent('#gwhere')).includes('이용자에게 간다') &&
    (await p.textContent('#place')).includes('진짜 게임') &&
    (await dim('#gwhere')) !== calm &&
    !(await p.$('#gsend')),
);
check('담은 것이 남는다', (await p.locator('#gbasket li').count()) === 1);
check('받을 곳을 고르기 전에는 보낼 수 없다', await p.isDisabled('#rlook'));
await p.fill('#gname', '솔방울');
await p.press('#gname', 'Enter');
await says('2곳을 찾았다');
check('끝 묶음까지 찾는다', (await p.locator('#rfound .home').count()) === 2);
await p.check(`#rfound input[value="${id(250)}"]`);
await s.gm.run({ type: 'light', to: 'night' });
check('게임의 소식이 와도 고른 곳이 남는다', await p.isChecked(`#rfound input[value="${id(250)}"]`));
await p.fill('#gnote', '반가워요');
await p.fill('#runtil', '2099-12-31');
await shot(p, 'g1-pick');
await p.click('#rlook');
await p.waitForSelector('#rask');
const said = await p.textContent('#rask');
check(
  '받을 곳, 물건, 수, 마지막 날이 한 화면에 있다',
  ['솔방울 부족', '지은 마을 249', id(250).slice(0, 8), '× 50', '2099-12-31', '반가워요'].every((x) =>
    said.includes(x),
  ),
  said,
);
check('처음에는 「닫기」에 손이 가 있다', (await p.evaluate(() => document.activeElement.id)) === 'rno');
await shot(p, 'g2-ask');
await p.keyboard.press('Enter');
await p.waitForFunction(() => !document.getElementById('rask'));
check('닫으면 나가지 않는다', !f.gifts.length);
await p.click('#rlook');
await p.click('#ryes');
await says('이용자에게 보냈다');
check('고른 번호로 한 번 나간다', f.gifts.length === 1 && f.gifts[0].doc.to.id === id(250), f.gifts);
check('마지막 날이 함께 간다', f.gifts[0].deadline > 0);
await p.waitForSelector('.sent');
check('보낸 이력이 나온다', (await p.textContent('.sent')).includes('솔방울 부족'));
// 큰 선물은 한 마을에 보내도 한 번 더 묻는다
await p.fill('#gp-n', '400');
await p.click('[data-item=food]');
await p.check(`#rfound input[value="${id(250)}"]`);
await p.click('#rlook');
check('양의 합을 보인다', (await p.textContent('#rask')).includes('마을 1곳에 물건 400개'));
await p.click('#ryes');
check('큰 선물은 한 번 더 묻는다', f.gifts.length === 1 && (await p.textContent('#rnote')).includes('큰 선물이다'));
await shot(p, 'g6-big');
await p.click('#rno');
await p.waitForFunction(() => !document.getElementById('rask'));
await p.click('#gbasket button');
await p.fill('#gp-n', '50');
// 모두에게. 답이 끊겨도 두 번 가지 않는다
await p.click('[data-item=food]');
await p.click('[data-to=all]');
check('여러 마을에 보내려면 시험 마을에서 먼저 받아 본다', await p.isDisabled('#rlook'));
await p.click('#rtry');
await says('시험 마을의 우편함에 왔다');
await p.click('#rlook');
await p.dblclick('#ryes');
check(
  '모두에게는 한 번 더 묻는다',
  f.gifts.length === 1 && (await p.textContent('#rnote')).includes('정말 모두에게') && !!(await p.$('#rask')),
);
check('잇달아 두 번 눌러도 나가지 않는다', !f.gifts[1] && (await p.isDisabled('#ryes')));
await shot(p, 'g3-all');
f.down = 'after';
await p.click('#ryes');
await p.waitForFunction(() => document.getElementById('rnote').textContent.includes('답을 받지 못했다'));
f.down = '';
await p.click('#ryes');
await p.waitForFunction(() => !document.getElementById('rask'));
await p.waitForFunction(() => document.querySelectorAll('.sent').length === 2);
check('답이 끊겨 다시 눌러도 한 번만 나간다', f.gifts.length === 2);
await p.click('.sent button');
check('거두기도 한 번 더 묻는다', !f.gifts[1].revoked);
await p.click('.sent button');
await p.waitForFunction(() => document.querySelector('.sent').textContent.includes('거두었다'));
check('거둔다', !!f.gifts[1].revoked);
await shot(p, 'g4-past');
// ── 조건으로 고르기와 잘못 보낸 선물 ──
check('서버가 열지 않았으면 조건으로 고를 수 없다', await p.isDisabled('[data-to=crowd]'));
{
  f.rich = true;
  await p.click('[data-real=no]');
  await p.click('[data-real=yes]');
  await p.waitForFunction(() => document.querySelector('[data-to=crowd]')?.disabled === false);
  await p.click('[data-to=all]');
  check('모든 마을의 수를 보인다', (await p.textContent('#rfound')).includes('250곳'));
  await p.click('[data-to=crowd]');
  const pick = async (n, part, field) => {
    await p.click('#cadd');
    const c = p.locator('.cond').nth(n);
    await c.locator('select').nth(0).selectOption(part);
    await c.locator('select').nth(1).selectOption(field);
    return p.locator('.cond').nth(n);
  };
  let c = await pick(0, 'all', 'people');
  check('조건이 비면 셀 수 없다', await p.isDisabled('#ccount'));
  await c.locator('input').nth(0).fill('100');
  c = await pick(1, 'not', 'giant');
  c = await pick(2, 'all', 'era');
  check('시대의 이름은 게임의 것이다', (await c.locator('.oneof label').count()) > 2);
  await c.locator('.oneof input').nth(0).check();
  const line = await p.textContent('#csay');
  check(
    '고른 조건을 문장으로 보인다',
    /사람 수가 100명 이상이고 시대가 .+인 마을, 단 거인이 있는 곳은 빼기/.test(line),
    line,
  );
  await p.click('#ccount');
  await p.waitForSelector('#cfound .big');
  const want = f.homes.filter((h) => h.about.people >= 100 && h.about.era === 1 && !h.about.giant).length;
  check(
    '맞는 곳의 수와 본보기 다섯을 보인다',
    (await p.textContent('#cfound .big')) === `${want}곳` && (await p.locator('#cfound .eg').count()) === 5,
  );
  await p.fill('#cname', '큰 마을');
  await p.click('#ckeep');
  await says('담아 두었다');
  await p.click('[data-item=food]');
  check('시험 마을에서 받아 보기 전에는 넘어가지 않는다', await p.isDisabled('#rlook'));
  await p.click('#rtry');
  await says('시험 마을의 우편함에 왔다');
  await p.locator('#gcrowd').scrollIntoViewIfNeeded();
  await shot(p, 'c1-crowd');
  await p.click('#rlook');
  const ask = await p.textContent('#rask');
  check(
    '받는 수, 문장, 양의 합, 나가는 때가 보인다',
    [`${want}곳`, line, `${(want * 50).toLocaleString('ko-KR')}개`, '5분'].every((x) => ask.includes(x)),
    ask,
  );
  await p.click('#ryes');
  await shot(p, 'c2-ask');
  check('여러 마을이면 한 번 더 묻는다', f.gifts.length === 2);
  await p.waitForFunction(() => !document.getElementById('ryes').disabled);
  await p.click('#ryes');
  await says('5분 뒤에 나간다');
  const one = f.gifts[2];
  check('센 만큼의 마을에 5분 뒤에 나간다', one.who.length === want && one.starts > Date.now() + 280000);
  await p.waitForFunction(() => document.querySelector('.sent')?.textContent.includes('취소'));
  check('나가기 전에는 취소라고 보인다', true);
  // 나간 뒤 셋이 받았는데 잘못을 알았다
  one.starts = Date.now() - 1;
  for (const w of one.who.slice(0, 3)) f.take(one.doc.id, w);
  await p.locator('.sent').first().locator('[data-wrong]').click();
  await p.waitForSelector('#rfix');
  check('까닭을 고르기 전에 먼저 멈춘다', !!one.paused && !f.take(one.doc.id, one.who[5]));
  check('받은 곳과 안 받은 곳의 수', (await p.textContent('#rfix')).includes(`받은 곳 3 · 받지 않은 곳 ${want - 3}`));
  await p.click('[data-fix=more]');
  check('더 준 것은 그대로 두자고 한다', (await p.textContent('#fout')).includes('그대로 둔다'));
  await p.click('[data-fix=less]');
  await p.click('[data-again=left]');
  check('거두기 전에는 새로 보내지 않는다', (await p.textContent('#fnote')).includes('먼저 거둔다'));
  await p.click('#fback');
  await p.waitForFunction(() => !document.getElementById('fback'));
  await shot(p, 'c3-fix');
  await p.click('[data-again=got]');
  await p.waitForSelector('#rfixing');
  check(
    '받을 곳, 물건, 말이 채워진다',
    (await p.textContent('#csay')).includes('받은 마을') &&
      (await p.inputValue('#gnote')).includes('덜 보냈다') &&
      (await p.textContent('#gbasket')).includes('× 50'),
  );
  await p.click('#ccount');
  await p.waitForSelector('#cfound .big');
  check('이미 받은 곳만 센다', (await p.textContent('#cfound .big')) === '3곳');
  await shot(p, 'c4-refill');
  await p.click('#rtry');
  await says('시험 마을의 우편함에 왔다');
  await p.check('#rnow');
  await p.click('#rlook');
  await p.click('#ryes');
  await p.waitForFunction(() => !document.getElementById('ryes').disabled);
  await p.click('#ryes');
  await says('이용자에게 보냈다');
  check(
    '처음 선물과 한 묶음으로 남고 바로 나간다',
    f.gifts[3].doc.case === one.doc.id && f.gifts[3].who.length === 3 && f.gifts[3].starts <= Date.now(),
  );
  await p.locator('.sent').first().locator('[data-hold]').click();
  await p.waitForSelector('.sent .badge.bad');
  await p.click('[data-real=no]');
  await p.click('[data-real=yes]');
  await p.waitForSelector('#rheld');
  check('멈춰 둔 선물이 있으면 먼저 보인다', true);
  await p.locator('.sent').first().locator('[data-hold]').click();
  await p.waitForFunction(() => !document.querySelector('.sent .badge.bad'));
  check('이어서 준다', !f.gifts[3].paused);
  check(
    '이용자의 번호를 브라우저에 남기지 않는다',
    !/[a-f0-9]{32}/.test(await p.evaluate(() => JSON.stringify(localStorage))),
  );
  f.gifts.length = 2;
  f.rich = false;
}
await p.click('[data-panel=gm]');
check(
  '판을 떠나면 시험 마을로 돌아온다',
  !(await p.evaluate(() => document.body.classList.contains('realgame'))) &&
    (await p.textContent('#place')).startsWith('시험 마을'),
);
await p.click('[data-panel=gift]');
check('다시 와도 시험 마을이다', !!(await p.$('#gsend')));
const n = f.calls.length;
await p.click('[data-item=food]');
await p.click('#gsend');
await says('우편함에 왔다');
check('시험 마을에 보내면 진짜 게임에 닿지 않는다', f.calls.length === n);
// ── 보따리 ──
{
  const bag = (name) => p.locator('.bag', { hasText: name }),
    basket = () => p.textContent('#gbasket');
  await p.click('[data-gift=bag]');
  check('처음부터 다섯 보따리가 있다', (await p.locator('.bag').count()) === 5);
  await bag('첫걸음').getByRole('button', { name: '담기' }).click();
  await bag('미안한').getByRole('button', { name: '담기' }).click();
  check('보따리 여럿을 담으면 같은 것은 합친다', (await basket()).includes('먹을거리 × 200'), await basket());
  await shot(p, 'b1-bags');
  for (let i = 0; i < 3; i++) await bag('첫걸음').getByRole('button', { name: '담기' }).click();
  await bag('첫걸음').getByRole('button', { name: '담기' }).click();
  await says('한도를 넘는다');
  check('한도를 넘으면 조금도 담지 않는다', (await basket()).includes('먹을거리 × 500'), await basket());
  const head = await p.textContent('#gbasket li');
  await p.locator('#gbasket button', { hasText: '앞으로' }).first().click();
  check('차례를 바꾼다', (await p.textContent('#gbasket li')) !== head);
  while (await p.locator('#gbasket button', { hasText: '빼기' }).count())
    await p.locator('#gbasket button', { hasText: '빼기' }).first().click();
  await bag('첫걸음').getByRole('button', { name: '고치기' }).click();
  await p.fill('#bname', '새 첫걸음');
  await p.locator('#gbasket button', { hasText: '빼기' }).first().click();
  await p.click('#bsave');
  await says('적어 두었다');
  check(
    '고친 보따리가 남고 담은 것은 비워진다',
    !(await bag('새 첫걸음').textContent()).includes('먹을거리 ×') && (await basket()).includes('아직 없다'),
  );
  await bag('새 첫걸음').getByRole('button', { name: '복사' }).click();
  await bag('새 첫걸음 사본').getByRole('button', { name: '보관' }).click();
  check(
    '복사하고 보관한다',
    (await p.locator('.bag').count()) === 5 && (await p.textContent('#gshelf')).includes('보관한 보따리 1개'),
  );
  await bag('보살핌').getByRole('button', { name: '담기' }).click();
  await p.click('#gsend');
  await says('우편함에 왔다');
  check('보따리를 시험 마을에 보내 본다', (await basket()).includes('아직 없다'));
  await p.click('[data-gift=goods]');
}
// 이 화면에서 온 것이 아니면 보내지 못한다
const raw = (h) =>
  fetch(s.studio + '/api/service/history', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...h },
    body: '{}',
  }).then((r) => r.status);
check(
  '게임과 다른 프로그램은 이 길을 쓰지 못한다',
  (await raw({})) === 403 && (await raw({ origin: s.play })) === 403 && f.calls.length === n,
);
// ── 이용자의 마을 보기 ──
{
  const bare = () => JSON.stringify({ ...s.gm.world().save, savedAt: 0 }), // 저장한 때는 저절로 바뀐다
    mine = bare(),
    man = s.gm.world().save.people.find((x) => x.died == null && !x.left),
    part = (k) => p.click(`[data-part=${k}]`),
    text = () => p.textContent('#hbody');
  f.save = { ...structuredClone(s.gm.world().save), food: 4321, tribe: '<img src=x onerror=boom()>' };
  await p.click('[data-tab=homes]');
  check(
    '진짜 게임의 자료라고 말한다',
    (await p.textContent('#hside')).includes('진짜 게임의 자료다') &&
      /^진짜 게임 \(.+\)$/.test(await p.textContent('#place')),
  );
  await p.fill('#hname', '솔방울');
  await p.press('#hname', 'Enter');
  await says('2곳을 찾았다');
  await p.click(`[data-home="${id(250)}"]`);
  await says('마을을 열었다');
  const whose = await p.textContent('#place');
  check(
    '어느 서버의 누구 마을인지 위에 보인다',
    whose.startsWith('진짜 게임 (') && whose.includes(id(250).slice(0, 8)) && /접속/.test(whose),
    whose,
  );
  const sum = await text();
  check(
    '한눈에: 이름, 때, 사람 수, 접속, 제한',
    /솔방울 부족[\s\S]*년 [봄여름가을겨]+[\s\S]*명[\s\S]*접속해 있다[\s\S]*경고/.test(sum),
    sum,
  );
  await shot(p, 'h1-sum');
  await part('town');
  check(
    '살림과 건물: 게임의 이름으로 나온다',
    /먹을거리4321/.test(await text()) && /벌목터/.test(await text()),
    await text(),
  );
  await shot(p, 'h2-town');
  await part('folk');
  await p.fill('#hq', man.name);
  check('주민을 이름으로 찾는다', (await p.textContent('#hrows')).includes(man.name));
  await shot(p, 'h3-folk');
  await part('news');
  await p.waitForFunction(() => document.getElementById('hbody').textContent.includes('먹을거리 × 50'));
  check('보낸 선물과 기록이 나온다', (await p.locator('#hbody tbody tr').count()) > 20);
  await shot(p, 'h4-news');
  await part('raw');
  check('아직 열리지 않은 이력은 까닭을 말한다', (await text()).includes('아직 열지 않았다'));
  await p.fill('#hq', 'food');
  check('원본에서 칸을 찾는다', (await p.textContent('#hrows')).includes('4321'));
  await p.fill('#hq', 'token');
  check(
    '로그인 자료는 가린다',
    (await p.textContent('#hrows')).includes('가렸다') && !heard.join('').includes('someone@'),
  );
  await shot(p, 'h5-raw');
  check('시험 마을은 그대로이다', bare() === mine);
  check('보기만 한다', !f.calls.some((c) => c.path.startsWith('village') && c.method !== 'GET'));
  const seen = f.calls.filter((c) => c.path === `village/${id(250)}`).length;
  await p.click('[data-tab=game]');
  await p.click('[data-tab=homes]');
  check('돌아와도 누구 마을인지 보인다', (await p.textContent('#place')) === whose);
  await p.click('#hgift');
  await p.waitForSelector('[name=rhome]:checked');
  check(
    '보던 마을을 받을 곳으로 채워 선물 창을 연다',
    (await p.getAttribute('[name=rhome]:checked', 'value')) === id(250) && (await p.isDisabled('#rlook')),
  );
  await shot(p, 'h7-gift');
  await p.click('#dock .shut');
  check('닫으면 시험 마을로 돌아온다', (await p.textContent('#place')).startsWith('시험 마을'));
  await p.click('[data-tab=homes]');
  check('탭을 오가도 저절로 다시 읽지 않는다', f.calls.filter((c) => c.path === `village/${id(250)}`).length === seen);
}
const files = [],
  walk = (d) =>
    readdirSync(d).forEach((x) => (statSync(join(d, x)).isDirectory() ? walk(join(d, x)) : files.push(join(d, x))));
walk(work);
const wrote = files.map((x) => readFileSync(x, 'latin1')).join('');
check('열쇠가 화면과 파일에 없다', !heard.join('').includes(KEY) && !wrote.includes(KEY));
check(
  '이용자의 이름과 번호를 파일에 적지 않는다',
  !files.some((x) => x.endsWith('.json') && readFileSync(x, 'utf8').includes('솔방울 부족')) &&
    !wrote.includes(id(250)),
);
const q = await open(s, { width: 390, height: 844 });
await q.click('[data-real=yes]');
await shot(q, 'g5-small');
f.rich = true;
await q.click('[data-real=no]');
await q.click('[data-real=yes]');
await q.waitForFunction(() => document.querySelector('[data-to=crowd]')?.disabled === false);
await q.click('[data-to=crowd]');
await q.click('#cadd');
await q.locator('#gcrowd').scrollIntoViewIfNeeded();
await shot(q, 'c5-small');
await q.click('[data-tab=homes]');
await q.fill('#hname', id(1));
await q.press('#hname', 'Enter');
await q.waitForSelector('#hbody dl');
check('휴대폰에서도 찾는 칸이 보인다', (await q.locator('#hside').boundingBox()).height > 150);
await q.click('[data-part=folk]');
await shot(q, 'h6-small');
check('휴대폰에서 옆으로 넘치지 않는다', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
// 이름 등록이 끝나기 전에는 까닭을 보이고 보내지 못하게 한다
{
  const had = f.gifts.length;
  f.named = false;
  await p.click('[data-tab=game]');
  await p.click('[data-panel=gift]');
  await p.click('[data-real=yes]');
  await p.waitForSelector('#rnamed');
  await p.click('[data-to=name]');
  await p.fill('#gname', '솔방울');
  await p.press('#gname', 'Enter');
  await says('2곳을 찾았다');
  await p.check(`#rfound input[value="${id(250)}"]`);
  await p.click('[data-item=food]');
  check(
    '이름 등록 전에는 찾을 수만 있고 보낼 수 없다',
    (await p.isDisabled('#rlook')) && f.gifts.length === had && (await p.textContent('#rhint')).includes('이름 등록'),
  );
  await shot(p, 'n1-named');
  f.named = true;
  await p.click('[data-real=no]');
}
// ── 보자기: 게임이 목록을 내놓을 때만 고른다 ──
{
  const bare = !(await p.$('#gwrap')),
    w = await b.newPage({ viewport: { width: 1366, height: 768 } }),
    LIST = "{ c: [{ id: 'red', name: '다홍' }], p: [{ id: 'patch', name: '조각보' }, { id: 'cloud', name: '구름' }] }",
    sent = [];
  await w.route(/fonts\./, (r) => r.abort());
  await w.route(s.play + '/**', async (r) => {
    const x = await r.fetch(),
      t = await x.text();
    return r.fulfill({
      response: x,
      body: t.replace('const homeKit =', `const giftWraps = () => (${LIST});\nconst homeKit =`),
    });
  });
  w.on('request', (q) => q.url().endsWith('/api/gm') && sent.push(q.postDataJSON()));
  await w.goto(s.studio);
  await w.waitForFunction(() => !document.querySelector('[data-panel=gift]').disabled);
  await w.click('[data-panel=gift]');
  await w.waitForSelector('[data-item=food]', { timeout: 30000 });
  check('목록이 없으면 보이지 않고, 있으면 조각보에서 시작한다', bare && (await w.isDisabled('#gw-p')));
  await w.selectOption('#gw-c', 'red');
  await w.selectOption('#gw-p', 'cloud');
  await w.click('[data-item=food]');
  await shot(w, 'w1-wrap');
  await w.click('#gsend');
  await w.waitForFunction(() => document.getElementById('say').textContent.includes('우편함에 왔다'));
  check('고른 보자기로 싼다', JSON.stringify(sent.at(-1).gift.wrap) === '{"c":"red","p":"cloud"}', sent.at(-1));
  await w.close();
}
check('바깥으로 나간 요청이 없다', !out.length, out);
check('화면 오류가 없다', !errs.length, errs);
await b.close();
await s.close();
await f.close();
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
