// 오른쪽 판을 고르고 그린다. GM, 하늘, 카메라의 짜임이 여기 있다
import { TEAM, TOOLS } from '/agents.mjs';
import { GUEST } from '/events.mjs';
import { BEAST, ERA, GOODS, LIGHT, MISSING, SEASON, WEATHER } from '/gm.mjs';
import { $, btn, count, day, fold, h, iso, pick, say } from './dom.js';
import { run } from './game.js';
import { openGift } from './gift.js';
import { liveBar } from './live-bar.js';
import { AGENT, badge, icon } from './icons.js';
import { drawGm } from './look.js';
import { mapPanel } from './map.js';
import { notePanel } from './note.js';
import { S } from './store.js';
import { SKYNAME, draft, draw, preview, showSky, skies } from './values.js';

// 판은 한 번 그리고 눌린 표시와 기록만 바꾼다. 고르던 값이 지워지지 않게 한다
export const lights = () =>
  h(
    'div',
    { class: 'chips' },
    Object.entries(LIGHT).map(([k, n]) => btn(n, () => run({ type: 'light', to: k }, `때: ${n}`), { 'data-light': k })),
  );
const PANEL = {
  gm: () => [
    h('h2', {}, 'GM 판'),
    h('p', { class: 'badges', id: 'now' }),
    h('h3', {}, '날씨 (이번 계절)'),
    h(
      'div',
      { class: 'chips six' },
      Object.entries(WEATHER).map(([k, n]) =>
        btn(n, () => run({ type: 'weather', to: k }, `날씨: ${n}`), { 'data-wx': k }),
      ),
    ),
    h('h3', {}, '행사'),
    h('div', { class: 'chips', id: 'quick' }),
    h('h3', {}, '부르기'),
    h(
      'div',
      { class: 'row' },
      pick('beast', BEAST),
      count('beastn', 1, 5, '마릿수'),
      btn('괴물 부르기', () => run({ type: 'beast', kind: $('beast').value, n: +$('beastn').value }, '괴물이 왔다'), {
        id: 'callbeast',
      }),
    ),
    h(
      'div',
      { class: 'chips', style: 'margin-top:6px' },
      btn('스승', () => run({ type: 'teacher' }, '손님 스승이 왔다')),
      btn('거인', () => run({ type: 'giant' }, '거인 손님이 왔다')),
      btn('혼례', () => run({ type: 'wedding' }, '혼례 날이다')),
      btn('별 조각', () => run({ type: 'stars' }, '별 조각이 떨어졌다')),
      ...Object.entries(GUEST).map(([k, n]) =>
        btn(n, () => run({ type: 'guest', who: k }, `${n}${k === 'lamb' ? '이' : '가'} 하늘로 온다`), {
          'data-guest': k,
        }),
      ),
      btn('물놀이', () => run({ type: 'swim' }, '물놀이하러 간다'), { id: 'swim' }),
    ),
    h('h3', {}, '때 (바꾼 뒤에도 흐른다)'),
    lights(),
    h('h3', {}, '철'),
    h(
      'div',
      { class: 'chips' },
      SEASON.map((n, i) => btn(n, () => run({ type: 'season', to: i }, `철: ${n}`), { 'data-sn': i })),
    ),
    fold(
      '날짜와 때',
      h(
        'div',
        { class: 'row', style: 'margin-top:6px' },
        h('input', { type: 'date', id: 'day', 'aria-label': '게임이 읽을 날짜', min: '2026-01-01', max: '2099-12-31' }),
        btn('이 날로', () =>
          run({ type: 'date', day: $('day').value }, `${day($('day').value + 'T12:00')}의 모습이다`),
        ),
        btn('오늘로', () => run({ type: 'today' }, '진짜 오늘로 돌아왔다')),
        btn('한 계절 보내기', () => run({ type: 'step' }, '한 계절을 보냈다')),
      ),
    ),
    fold(
      '살림',
      h(
        'div',
        { class: 'row' },
        pick('goods', GOODS),
        count('goodsn', 50, 500, '넣을 양'),
        btn('넣기', () => run({ type: 'give', what: $('goods').value, n: +$('goodsn').value }, '넣었다')),
      ),
      h(
        'div',
        { class: 'row' },
        pick('era', Object.fromEntries(ERA.map((n, i) => [i + 1, n]))),
        btn('이 시대로', () => run({ type: 'era', to: +$('era').value }, '시대를 건너뛰었다')),
      ),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'dim' }, '사람'),
        ...[10, 50, 100].map((n) =>
          btn(`+${n}`, () => run({ type: 'crowd', n }, `${n}명을 들였다`), { 'data-crowd': n }),
        ),
      ),
    ),
    fold(
      '마을 이름',
      h(
        'div',
        { class: 'row' },
        h('input', {
          id: 'vname',
          placeholder: '열두 자까지',
          maxLength: 12,
          'aria-label': '마을 이름',
          style: 'flex:1;min-width:0',
        }),
        btn('이름 짓기', () => run({ type: 'village', name: $('vname').value }, '마을 이름을 지었다'), { id: 'vset' }),
      ),
      h('p', { class: 'dim', id: 'vnow' }),
    ),
    fold(
      '찍어 둔 마을',
      h(
        'div',
        { class: 'row' },
        h('input', {
          id: 'snapname',
          placeholder: '이름',
          maxLength: 30,
          'aria-label': '찍어 둘 이름',
          style: 'flex:1;min-width:0',
        }),
        btn('찍어 두기', () => run({ type: 'snap', name: $('snapname').value }, '찍어 두었다')),
        btn('처음 마을로', () => run({ type: 'fresh' }, '처음 마을로 왔다')),
      ),
      h('ul', { id: 'snaps' }),
    ),
    fold('한 일', h('ul', { id: 'gmlog' })),
    fold(
      '게임에 아직 없는 것',
      h(
        'ul',
        {},
        MISSING.map((m) => h('li', { class: 'dim' }, `${m.name}: ${m.why}`)),
      ),
    ),
  ],
  event: () => [h('div', { id: 'eventbox' }), liveBar()],
  news: () => [h('div', { id: 'newsbox' }), liveBar()],
  gift: () => [
    h('button', { type: 'button', class: 'shut', 'aria-label': '닫기', onclick: closeSheet }, icon('x')),
    ...gift.panel(),
  ],
  note: notePanel,
  map: mapPanel,
  sky: () => [
    h('h2', {}, '하늘'),
    h('p', { class: 'dim' }, '고르면 시험 마을의 날씨가 바뀐다. 막대를 끌면 바로 보인다.'),
    h(
      'div',
      { class: 'chips six', id: 'skies' },
      skies().map((k) => btn(SKYNAME[k] ?? WEATHER[k] ?? k, () => showSky(k), { 'data-sky': k })),
    ),
    h('div', { id: 'skymore' }),
    h(
      'div',
      { class: 'row', style: 'margin-top:8px' },
      btn('되돌리기', () => draft({ type: 'undo' }), { id: 'undo' }),
      btn('다시 하기', () => draft({ type: 'redo' }), { id: 'redo' }),
      btn('모두 원래대로', () => draft({ type: 'reset', file: 'data/sky.js' }), { id: 'reset' }),
      btn(S.st.page ? '넘길 글' : '넘기기', preview, { id: 'send', title: '바꾼 값을 개발팀에 넘긴다' }),
    ),
    h('div', { id: 'values' }),
    h('ul', { id: 'log', hidden: true }),
  ],
  camera: () => [
    h('h2', {}, '카메라 값'),
    h(
      'div',
      { class: 'row' },
      btn('되돌리기', () => draft({ type: 'undo' }), { id: 'undo' }),
      btn('다시 하기', () => draft({ type: 'redo' }), { id: 'redo' }),
      btn('이슈로 보내기', preview, { id: 'send' }),
    ),
    h('div', { id: 'values' }),
    h('h3', {}, '기록'),
    h('ul', { id: 'log' }),
  ],
};
let before = 'gm';
// 큰 창으로 뜨는 판(선물)을 닫고 앞의 판으로
export const closeSheet = () => setPanel(before);
export function setPanel(k) {
  if (k !== 'gift') before = k;
  const sheet = k === 'gift' && S.tab === 'game';
  $('dock').classList.toggle('sheet', sheet);
  document.body.classList.toggle('sheeted', sheet);
  if (k !== 'gift' || S.tab !== 'game') gift.leave();
  S.panel = k;
  $('dock').classList.toggle('long', k !== 'camera' && S.tab === 'game');
  $('panel').replaceChildren(...(S.tab === 'team' ? agentPanel() : PANEL[k]()));
  if (S.gm?.look) {
    const d = $('day');
    if (d) d.value = iso(S.gm.look.now);
  }
  gift.draw();
  draw();
  drawGm();
}
function agentPanel() {
  const a = TEAM.find((x) => x.id === S.to);
  return [
    h('h2', {}, icon(AGENT[a.id]), a.name),
    h('p', {}, a.job),
    h('h3', {}, '쓸 수 있는 도구'),
    h(
      'ul',
      {},
      a.tools.filter((t) => !TOOLS[t].soon).map((t) => h('li', {}, icon('circle-check'), TOOLS[t].name)),
    ),
    h('h3', {}, '아직 만들지 않은 도구'),
    h(
      'ul',
      {},
      a.tools
        .filter((t) => TOOLS[t].soon)
        .map((t) =>
          h(
            'li',
            { class: 'dim' },
            icon('circle-dashed'),
            TOOLS[t].name,
            TOOLS[t].ask ? badge('사람이 허락', 'warn', 'hand') : null,
          ),
        ),
    ),
  ];
}
export const gift = openGift({
  h,
  btn,
  $,
  run,
  say,
  names: () => S.gm?.look?.names,
  groups: () => S.giftKit,
  homes: () => S.homeKit,
  page: () => !!S.st.page,
  service: () => S.st.service,
  again: () => setPanel('gift'),
});
