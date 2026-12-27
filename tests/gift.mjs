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
  check('까닭을 말한다', (await p.textContent('#gwhere')).includes('열쇠가 없다'));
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
      (await p.textContent('#place')) === '진짜 게임의 자료',
  );
  await p.fill('#hname', '솔방울');
  await p.press('#hname', 'Enter');
  await says('2곳을 찾았다');
  await p.click(`[data-home="${id(250)}"]`);
  await says('마을을 열었다');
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
await q.click('[data-tab=homes]');
await q.fill('#hname', id(1));
await q.press('#hname', 'Enter');
await q.waitForSelector('#hbody dl');
check('휴대폰에서도 찾는 칸이 보인다', (await q.locator('#hside').boundingBox()).height > 150);
await q.click('[data-part=folk]');
await shot(q, 'h6-small');
check('휴대폰에서 옆으로 넘치지 않는다', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
check('바깥으로 나간 요청이 없다', !out.length, out);
check('화면 오류가 없다', !errs.length, errs);
await b.close();
await s.close();
await f.close();
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
