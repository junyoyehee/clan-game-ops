// 새 날씨, 낮과 밤, 손님, 물놀이, 행사와 공지 고치기를 진짜 게임에서 본다. data/sky.js와 setLive가 있는 게임이 필요하다: npm run test:live
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '../apps/server/config.mjs';
import { start } from '../apps/server/index.mjs';
import { toolsOf } from '../apps/server/team.mjs';
const need = createRequire(import.meta.url);
let pw;
try {
  pw = need('playwright');
} catch {
  pw = need(join(execSync('npm root -g').toString().trim(), 'playwright'));
}
const work = mkdtempSync(join(tmpdir(), 'ops-'));
if (existsSync(join(config().work, 'names.json')))
  copyFileSync(join(config().work, 'names.json'), join(work, 'names.json'));
let heard;
const engine = {
  installed: async () => '가짜 엔진',
  ask: async ({ url, key, onText, text }) => {
    const rpc = async (method, params) =>
      (
        await (
          await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
          })
        ).json()
      ).result;
    const tools = (await rpc('tools/list')).tools.map((t) => t.name),
      call = async (name, args) => rpc('tools/call', { name, arguments: args });
    heard = {
      tools,
      r: text.includes('공지')
        ? [
            await call('news_save', {
              id: 0,
              day: '2020-01-01',
              until: '',
              name: '담당의 공지',
              say: '말로 띄웠다',
              art: 'yard',
              list: [{ icon: 'wood', text: '한 줄', go: 'yard' }],
            }),
          ]
        : [
            await call('event_save', {
              id: 'moon',
              name: '달맞이',
              from: [9, 20],
              to: [9, 25],
              guest: 'none',
              gifts: 0,
              more: 0,
            }),
            await call('event_open', { id: 'moon' }),
          ],
    };
    onText('했다');
    return { session: 's' };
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
if (!s.gm.state().events[0]?.gifts) {
  console.log('이 게임에는 아직 새 하늘과 운영 자료가 없다. 건너뛴다');
  await s.close();
  process.exit(0);
}
let bad = 0;
const check = (n, ok, d = '') => {
  console.log(ok ? '합격  ' : '불합격', n, ok ? '' : JSON.stringify(d));
  if (!ok) bad++;
};
const b = await pw.chromium.launch(),
  p = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }),
  errs = [],
  out = [];
p.on('pageerror', (e) => errs.push(e.message));
const maperr = []; // 다리가 읽지 못하고 건너뛴 땅
p.on('console', (m) => /^맵/.test(m.text()) && maperr.push(m.text()));
p.on('request', (r) => {
  if (!r.url().startsWith('http://127.0.0.1') && !/^(data|blob):|fonts\.g/.test(r.url())) out.push(r.url());
});
await p.route(/fonts\./, (r) => r.abort());
p.setDefaultTimeout(8000);
const shot = async (k) => {
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, k + '.png') });
  },
  game = () => p.frames().find((f) => f.url().startsWith(s.play)),
  says = (t) =>
    p
      .waitForFunction((x) => document.getElementById('say').textContent.includes(x), t, { timeout: 9000 })
      .catch(async () => {
        throw new Error(`「${t}」을(를) 기다렸는데 「${await p.textContent('#say')}」이다`);
      }),
  look = () => s.gm.state().look,
  G = () => s.gm.state(),
  nap = (n) => p.waitForTimeout(n);
const sky = () =>
  game().evaluate(() => ({
    w: document.getElementById('sky').dataset.w,
    on: [...document.querySelectorAll('#sky .fall')].filter((e) => e.style.display !== 'none').length,
    turn: document.querySelector('#sky .fall.c').style.getPropertyValue('--turn'),
    art: document.querySelector('#sky .fall.c i').style.backgroundImage.length,
    mist: +document.querySelector('#sky .mist').style.opacity || 0,
  }));
const pull = async (id, v) => {
  await p.locator(`[data-id="${id}"]`).fill(String(v));
  await nap(350);
};
await p.goto(s.studio);
await says('게임이 떴다');
await s.gm.run({ type: 'date', day: '2027-05-05' });
await nap(600); // 손님이 오지 않는 날로 두고 본다
// ── 하늘 ──
check('새 날씨 단추가 있다', (await p.locator('[data-wx]').count()) === 16, await p.locator('[data-wx]').count());
for (const [k, of] of [
  ['drizzle', 'rain'],
  ['cloudy', 'clear'],
  ['petals', 'wind'],
  ['bigsnow', 'snow'],
]) {
  await p.click(`[data-wx=${k}]`);
  for (let i = 0; i < 20 && !((await sky()).w === k && look().wx === k); i++) await nap(150);
  check(`${k}: 고른 모습으로 온다`, (await sky()).w === k && look().wx === k && s.gm.world().wx.to === of, [
    await sky(),
    look().wx,
  ]);
}
await p.click('[data-wx=rain]');
await nap(300);
check('바탕 날씨를 고르면 바탕 그대로이다', (await sky()).w === 'rain');
await p.click('[data-panel=sky]');
await p.click('[data-sky=leaves]');
await says('철: 가을');
await nap(300);
const a = await sky();
check('가을에 낙엽이 진다', a.on >= 2 && look().season === 2, a);
await shot('l1-leaves');
await pull('SKY.leaves.way', -40);
await pull('SKY.leaves.n', 2.5);
const c = await sky();
check('방향과 밀도가 바로 바뀐다', c.turn !== a.turn && c.art > a.art * 1.5, [a, c]);
await shot('l2-leaves');
await p.click('[data-sky=fog]');
await says('날씨: 안개');
await nap(300);
const f = (await sky()).mist;
await shot('l3-fog');
await pull('SKY.fog.haze', 0.1);
check('안개의 뿌연 정도가 바뀐다', f > 0.3 && (await sky()).mist < 0.2, [f, await sky()]);
await p.click('[data-sky=blizzard]');
await says('날씨: 눈보라');
await nap(500);
await shot('l4-blizzard');
await p.click('#undo');
await nap(300);
await p.click('#reset');
await nap(300);
check('모두 원래대로', s.draft.state().changed === 0);
await p.click('[data-sky=drizzle]');
check('나올 몫도 고친다', (await p.locator('#values input').count()) >= 5);
// ── 낮과 밤, 물놀이, 손님 ──
const night = () => game().evaluate(() => +document.querySelector('#scene .night7 rect').getAttribute('opacity'));
await p.click('[data-sky=daylight]');
await p.click('[data-light=night]');
await says('때: 밤');
await nap(500);
const n0 = await night();
await shot('l5-night');
await pull('DAYLIGHT.dark', 0.8);
check('밤이 되고 짙기가 바뀐다', n0 > 0.3 && (await night()) > n0 + 0.1, [n0, await night()]);
await s.gm.run({ type: 'season', to: 1 });
await assert_no({ type: 'swim' }, '밤에는 물놀이를 하지 않는다', /밤에는/);
await p.click('[data-light=day]');
await says('때: 낮');
await nap(500);
const undo = G().canUndo;
await p.click('[data-sky=swim]');
await says('물놀이하러');
await nap(1500);
await shot('l6-swim');
check('보이기만 하는 것은 되돌리기에 쌓이지 않는다', G().canUndo === undo);
await p.click('#reset');
await nap(200);
await s.gm.run({ type: 'season', to: 3 });
await assert_no({ type: 'swim' }, '겨울에는 물놀이를 하지 않는다', /겨울/);
await p.click('[data-panel=gm]');
await p.click('[data-guest=santa]');
await says('산타가');
await nap(2500);
check('산타가 바로 온다', (await game().locator('#scene .santa, .santa').count()) > 0);
await shot('l7-santa');
await assert_no({ type: 'guest', who: 'lamb' }, '이미 와 있으면 까닭을 말한다', /지나는 중/);
await s.gm.run({ type: 'today' });
async function assert_no(cmd, name, why) {
  try {
    await s.gm.run(cmd);
    check(name, false, '했다');
  } catch (e) {
    check(name, why.test(e.message), e.message);
  }
}
// ── 행사 고치기 ──
await p.click('[data-panel=event]');
await p.click('[data-event=yule]');
await p.click('#evedit');
await p.fill('#ftd', '29');
await p.click('#evsave');
await says('넣었다');
check('성탄절의 끝을 바꾼다', G().events[0].end.endsWith('12-29') && G().live.rev === 1, G().events[0]);
await p.click('[data-step=after] button');
await says('끝난 다음 날');
check('게임이 바뀐 날짜를 따른다', G().event.checks.after.ok && !look().saw.tree, G().event);
await shot('l8-event');
await p.click('#evstop');
await says('멈추고');
await p.click('#evnew');
await p.fill('#fname', '봄맞이');
for (const [k, v] of [
  ['ffm', 3],
  ['ffd', 20],
  ['ftm', 3],
  ['ftd', 28],
])
  await p.fill('#' + k, String(v));
await p.selectOption('#fguest', 'lamb');
await p.fill('#fgifts', '99');
await p.click('#evsave');
await says('gifts');
check(
  '틀린 칸은 게임이 막고 행사 이름으로 까닭을 말한다',
  (await p.textContent('#say')).includes('봄맞이') && G().events.length === 2,
  await p.textContent('#say'),
);
check('막혀도 적던 것은 남는다', (await p.inputValue('#fname')) === '봄맞이');
await p.fill('#fgifts', '3');
await p.click('#evsave');
await says('넣었다');
await p.click('#evopen');
await says('봄맞이를 열었다');
await nap(300);
check(
  '새 행사가 열린다',
  G().event.checks.start.ok && look().saw.open.includes('event-1') && look().saw.guest === 'lamb',
  G().event,
);
check('달력이 그날로 간다', await p.locator('.bars .event-1').isVisible());
await shot('l9-new');
await p.click('#evstop');
await says('멈추고');
// ── 공지 ──
await p.click('[data-panel=news]');
await p.click('#nnew');
await p.fill('#nname', '새해 인사');
await p.fill('#nsay', '새해 복 많이 받으세요');
await p.locator('.ntext').fill('새해 양이 찾아온다');
await p.click('.pick summary');
await p.click('.icons [title=gift]');
await p.click('#nadd');
await p.locator('.ntext').nth(1).fill('마을에서 만나요');
await p.locator('.ngo').nth(1).selectOption('people');
await shot('l10-newsform');
await p.click('#nsave');
await says('띄웠다');
await game().waitForSelector('#fete .fsheet', { timeout: 6000 });
await nap(1800);
await shot('l11-fete');
check('플래카드가 뜬다', /새해 인사/.test(await game().locator('#fete .fsheet').getAttribute('aria-label')));
await game().locator('#fete .fgo [data-f=read]').click();
await nap(900);
await shot('l12-board');
check('새 소식판 맨 앞에 있다', (await game().locator('.ncard').first().textContent()).includes('새해 양이 찾아온다'));
await p.click('[data-size=tall]');
await says('게임이 떴다');
await nap(1800);
check(
  '게임을 다시 열어도 고친 것이 남고 다시 축하하지 않는다',
  G().live.news.length === 1 && G().events.length === 3 && !(await game().locator('#fete .fsheet').count()),
);
await shot('l13-phone');
await p.click('[data-size=wide]');
await says('게임이 떴다');
await nap(400);
const [d] = await Promise.all([p.waitForEvent('download'), p.click('#livesave')]),
  file = join(work, 'live.json');
await d.saveAs(file);
const doc = JSON.parse(readFileSync(file, 'utf8'));
check('파일로 받는다', doc.v === 1 && doc.rev === G().live.rev && doc.news[0].list[0][0] === 'gift', doc);
const tool = join(s.game.dir, 'tools/live.mjs');
if (existsSync(tool)) {
  let said = '';
  try {
    said = execSync(`"${process.execPath}" "${tool}" "${file}"`).toString();
  } catch (e) {
    said = String(e.stderr);
  }
  check('게임의 검사도 좋다고 한다', said.startsWith('좋다'), said);
}
await p.click('#liveclear');
await says('적힌 대로');
check('게임에 적힌 대로 돌아간다', !G().live && G().events.length === 2);
await p.setInputFiles('#livefile', file);
await says('열었다');
check('받은 파일을 다시 연다', G().events.length === 3 && G().live.rev > doc.rev);
writeFileSync(file, '{"v":1,"rev":1,"money":3}');
await p.setInputFiles('#livefile', file);
await says('모르는 칸');
check('모르는 칸이 있는 파일은 막는다', G().events.length === 3);
await p.click('#gundo');
await says('되돌렸다');
check('되돌리기가 행사에도 듣는다', !G().live);
// ── 선물 ──
{
  const save = () => s.gm.world().save,
    kinds = async () => p.$$eval('[data-gift]', (l) => l.map((x) => x.dataset.gift)),
    item = async (g, i) => {
      await p.click(`[data-gift=${g}]`);
      await p.click(`[data-item="${i}"]`);
    },
    post = (items, to = { all: true }) =>
      s.gm.run({ type: 'gift', gift: { to, from: '하늘 마을', note: '', items } }).then(
        () => 'ok',
        (e) => e.message,
      );
  await p.click('[data-tab=game]');
  await s.gm.run({ type: 'clear' });
  await p.click('[data-panel=gift]');
  check('게임이 보낼 것을 묶음으로 내놓고 보따리가 함께 있다', (await kinds()).length >= 11, await kinds());
  const f0 = save().food,
    c0 = (save().chest ?? []).length,
    tr = look().names;
  await p.click('[data-gift=goods]');
  await p.fill('#gp-n', '30');
  await p.click('[data-item=food]');
  await p.click('[data-gift=cloth]');
  await p.selectOption('#gp-lv', '3');
  await p.click('[data-item="5"]');
  // 게임이 지역 맵을 닫아 두었으면 까닭이 보이고 고를 수 없다. 그때는 꾸미기를 보낸다
  await p.click('[data-gift=land]');
  const closed = (await p.locator('#gshut').count()) > 0;
  if (closed) {
    check('닫아 둔 것은 까닭을 말하고 고르지 못한다', await p.locator('[data-item]').first().isDisabled());
    await p.click('[data-gift=shard]');
    await p.click('[data-item]:not([disabled])');
  } else await item('land', 'jeju');
  await p.click('[data-panel=gm]');
  await p.click('[data-fold="마을 이름"] summary');
  await p.fill('#vname', '솔바람골');
  await p.click('#vset');
  await says('이름을 지었다');
  await p.waitForFunction(() => document.getElementById('vnow').textContent.includes('솔바람골'));
  tr.village = '솔바람골';
  await p.click('[data-panel=gift]');
  check('판을 옮겨도 담은 것이 남는다', (await p.locator('#gbasket li').count()) === 3);
  await p.click('[data-to=name]');
  await p.fill('#gname', '없는이름');
  check('없는 이름으로는 보내지 못한다', await p.isDisabled('#gsend'));
  for (const k of ['village', 'god', 'tribe']) {
    await p.selectOption('#gby', k);
    await p.fill('#gname', tr[k].slice(0, 2));
    check(`${k}: 이름으로 찾는다`, !(await p.isDisabled('#gsend')));
  }
  await p.fill('#gnote', '새해 인사');
  await shot('l9-gift');
  await p.click('#gsend');
  await says('우편함에 왔다');
  const x = save(),
    m = x.mail.at(-1);
  check(
    '담은 것이 모두 들어가고 편지가 온다',
    x.food === f0 + 30 &&
      x.chest.at(-1).s === 5 &&
      x.chest.at(-1).n === 3 &&
      (closed || x.lands.box.at(-1).map === 'jeju') &&
      m.text.startsWith('새해 인사 (') &&
      m.tribe === '큰 하늘 신',
    [f0, x.food, m],
  );
  check('보낸 뒤에는 바구니가 빈다', await p.isDisabled('#gsend'));
  await s.gm.run({ type: 'undo' });
  check(
    '되돌리면 편지도 물건도 없다',
    save().food === f0 && !save().lands?.box?.length && (save().chest ?? []).length === c0,
  );
  const many = await post([
    { kind: 'goods', id: 'wood', n: 5 },
    { kind: 'cloth', id: '0', n: 10, el: 0, lv: 1, dye: 0 },
    { kind: 'goods', id: 'meds', n: 500 },
  ]);
  check(
    '하나라도 다 들어가지 않으면 모두 넣지 않는다',
    many.includes('까지 둔다') && (save().chest ?? []).length === c0 && save().food === f0,
    many,
  );
  check('없는 것은 보내지 못한다', (await post([{ kind: 'goods', id: 'gold', n: 1 }])).includes('게임에 없는'));
  check(
    '담당에게는 선물 도구가 없다',
    !toolsOf('lead', { gm: s.gm, customers: null }).some((t) => /gift/.test(t.name)),
  );
}
// ── 맵 ──
await p.click('[data-panel=map]');
{
  const game = () => p.frames().find((f) => f !== p.mainFrame()),
    skin = () => game().evaluate(() => document.getElementById('scene').innerHTML.includes('#7a4fb0')),
    drag = async (sel, dx, dy) => {
      const r = await p.locator(sel).boundingBox();
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width / 2 + dx / 2, r.y + r.height / 2 + dy / 2);
      await p.mouse.move(r.x + r.width / 2 + dx, r.y + r.height / 2 + dy);
      await p.mouse.up();
    };
  await p.click('[data-base]:nth-child(2)');
  await says('사본을 열었다');
  const base = G().map;
  await drag('[data-place=school]', -40, 40);
  await says('자리를 옮겼다');
  check('전체 그림에서 끌면 자리가 바뀐다', G().map.move.school?.[0] < 0.325, G().map.move);
  await p.focus('[data-place=school]');
  const x0 = G().map.move.school[0];
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  await says('조금 옮겼다');
  check('화살표를 여러 번 눌러도 다 옮겨진다', Math.abs(G().map.move.school[0] - x0 - 0.018) < 0.002, G().map.move);
  await p.click('[data-maptool=river]');
  await drag('[data-river="8"]', -40, 0);
  await says('물길을 굽혔다');
  check('물길의 점이 옮겨진다', G().map.river.course[8][0] < base.river.course[8][0]);
  await p.click('[data-fold="지붕"] summary');
  const was = await skin();
  await p.fill('#croof', '#7a4fb0');
  await p.dispatchEvent('#croof', 'change');
  await says('지붕을 칠했다');
  await nap(600);
  check('지붕 색이 게임에 보인다', !was && (await skin()));
  await p.click('#mapsave');
  await says('저장했다');
  check('모아 둔 맵에 남는다', G().maps.length === 1);
  await p.setViewportSize({ width: 1440, height: 900 });
  await nap(300);
  await shot('l10-map');
  const odd = await s.gm
    .run({ type: 'map_edit', map: { ...G().map, move: { ...G().map.move, nowhere: [0.5, 0.5] } } })
    .then(
      () => '',
      (e) => e.message,
    );
  check('없는 건물이 적힌 맵은 받지 않는다', odd.includes('없는 건물'), odd);
  await p.click('[data-maptool=item]');
  if (await p.locator('#bitno').count()) console.log('건너뜀: 이 판의 게임은 물건과 칠한 땅을 아직 그리지 않는다');
  else {
    const near = async (x, v) => {
        const [a, b] = await p.evaluate(
          ([x, v]) => {
            const q = new DOMPoint(x * 210, v * 125).matrixTransform(document.getElementById('mapsvg').getScreenCTM());
            return [q.x, q.y];
          },
          [x, v],
        );
        await p.mouse.click(a, b);
      },
      n = () => G().map.items.length,
      shown = (t) => game().evaluate((t) => document.getElementById('scene').innerHTML.includes(t), t);
    await p.click('[data-thing=tree-cherry]');
    await near(0.4, 0.45);
    await says('벚나무 놓기');
    check('누른 자리에 놓인다', Math.hypot(G().map.items[0].at[0] - 0.4, G().map.items[0].at[1] - 0.45) < 0.01);
    await drag('[data-item="0"]', 40, 0);
    await says('옮겼다');
    check('놓은 물건을 끌어 옮긴다', G().map.items[0].at[0] > 0.42, G().map.items);
    await p.click('#bitmany');
    await near(0.33, 0.1);
    await says('흩뿌렸다');
    check('여러 개를 흩뿌린다', n() === 7, n());
    await p.click('[data-thing=tree-pine]');
    await p.click('.chips.two button:text-is("하나씩")');
    const f = await p.locator('#frame').boundingBox();
    await p.mouse.click(f.x + f.width * 0.62, f.y + f.height * 0.75);
    await says('소나무 놓기');
    check('게임 화면을 눌러도 놓인다', n() === 8, n());
    await p.focus('[data-item="7"]');
    await p.keyboard.press('Delete');
    await says('치웠다');
    check('지우기 열쇠로 치운다', n() === 7, n());
    await p.click('[data-maptool=patch]');
    await p.click('[data-shape=pond]');
    await near(0.62, 0.85);
    await says('못 칠하기');
    for (let i = 0; i < 4; i++) {
      await p.fill(`#bitc${i}`, '#7a4fb1');
      await p.dispatchEvent(`#bitc${i}`, 'change');
      await nap(300);
    }
    await nap(500);
    check('칠한 땅이 게임에 보인다', await shown('#7a4fb1'));
    const no = await s.gm.run({ type: 'map_edit', map: { ...G().map, items: [{ k: 'dragon', at: [0.5, 0.2] }] } }).then(
      () => '',
      (e) => e.message,
    );
    check('게임에 없는 물건은 받지 않는다', no.includes('맞지 않는다'), no);
    const no2 = await s.gm.run({ type: 'map_edit', map: { ...G().map, trees: Array(7).fill('dragontree') } }).then(
      () => '',
      (e) => e.message,
    );
    check('게임에 없는 나무는 받지 않는다', no2.includes('없는 나무'), no2);
    await shot('l11-bits');
  }
  await p.click('#mapclose');
  await says('맵을 닫고');
  await nap(600);
  check('닫으면 처음 모습이다', !G().map && !(await skin()));
  check('마을의 저장에는 맵을 적지 않는다', !JSON.stringify(s.gm.world().save).includes('map-1'));
  // 게임에 있는 땅은 하나도 빠짐없이 열린다
  const ids = await p.locator('#mapbox [data-base]').evaluateAll((l) => l.map((x) => x.dataset.base)),
    odd9 = [];
  for (const base of ids) {
    const was9 = errs.length;
    await s.gm.run({ type: 'map_open', base }).catch((e) => odd9.push([base, e.message]));
    await nap(250);
    if (errs.length > was9 || G().map?.base !== base) odd9.push([base, errs.slice(was9)]);
    if (process.env.SHOTS && !['home'].includes(base)) await shot(`m-${base}`);
    await s.gm.run({ type: 'map_close' }).catch(() => {});
  }
  check('게임의 땅이 모두 맵으로 열린다', ids.length > 1 && !odd9.length && !maperr.length, [ids, odd9, maperr]);
}
// ── 대화 ──
for (const [to, text] of [
  ['news', '공지 하나 띄워 줘'],
  ['event', '달맞이 행사 만들어 줘'],
]) {
  heard = null;
  await p.selectOption('#to', to);
  await p.fill('#text', text);
  await p.click('#sendtext');
  await p.waitForFunction(() => document.getElementById('stop').hidden && document.getElementById('text').value === '');
  await nap(500);
  check(
    `${to}: 말하면 시험 마을에 들어간다`,
    heard?.r.every((r) => !r.isError) && !heard.tools.some((t) => /value|tuning/.test(t)),
    heard?.r.map((r) => r.content[0].text.slice(0, 200)),
  );
}
check('담당이 만든 것이 열렸다', G().event.id === 'moon' && G().live.news[0].name === '담당의 공지');
check('바깥으로 나간 요청이 없다', !out.length, out);
check('화면 오류가 없다', !errs.length, errs);
await b.close();
await s.close();
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
