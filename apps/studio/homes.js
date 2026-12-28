// 「이용자」 탭: 진짜 게임의 마을을 찾아 본다. 보기만 한다. 고치고 막는 것은 아직 없다.
// 저장본은 이 화면의 기억에만 두고, 이름과 셈은 켜져 있는 게임이 풀어 준다(다리의 read). 서버와 파일에는 남기지 않는다.
import { BY, sayItem } from '/gifts.mjs';
import { $, api, btn, h, say } from './dom.js';
import { toGame } from './game.js';
import { badge, guess, icon } from './icons.js';
import { linkBtn } from './life.js';
import { drawPlace } from './look.js';
import { S } from './store.js';
const TABS = { sum: '한눈에', town: '살림과 건물', folk: '주민', news: '선물과 소식', raw: '원본과 이력' },
  LIMIT = { warn: '경고', alone: '함께 놀기 막기', out: '접속 막기', ever: '계속 막기' },
  SHOW = 200; // 한 번에 그리는 줄의 수
const st = {
  by: 'any',
  name: '',
  found: null,
  whole: true,
  busy: false,
  home: null,
  sheet: null,
  past: null,
  tab: 'sum',
  q: '',
  all: false,
};
let no = 0,
  wait = null,
  turn = 0;
const when = (t) =>
    t == null ? '모른다' : new Date(t).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }),
  num = (x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : x),
  dim = (t) => h('p', { class: 'dim' }, t),
  full = (x) => /^[a-f0-9]{32}$/.test(x.trim());
/** 게임이 풀어 준 답 */
export function told(m) {
  if (wait?.n === m.n) wait.ok(m.sheet);
}
const ask = (save) =>
  new Promise((ok) => {
    const n = ++no;
    if (!S.ready) return ok(null);
    const t = setTimeout(() => ok(null), 6000);
    wait = {
      n,
      ok: (x) => {
        clearTimeout(t);
        ok(x);
      },
    };
    toGame({ type: 'read', n, save });
  });
async function find() {
  if (st.busy) return;
  const name = st.name.trim();
  if (!name) return say('찾을 이름이나 번호를 적는다');
  if (full(name)) return open(name);
  st.busy = true;
  st.found = null;
  side();
  try {
    const x = await api('/api/service/find', { by: st.by, name });
    st.found = x.list;
    st.whole = x.whole;
    say(`${x.list.length}곳을 찾았다`);
  } catch (e) {
    say(e.message);
  }
  st.busy = false;
  side();
}
// 열 때마다 서버에 본 기록이 남으므로 저절로 다시 읽지 않는다
async function open(id) {
  const my = ++turn;
  Object.assign(st, { home: null, sheet: null, past: null, q: '', all: false });
  S.home = null;
  drawPlace();
  $('hmain').replaceChildren(dim('여는 중이다…'));
  try {
    const home = await api('/api/service/village', { id });
    const sheet = await ask(home.save);
    if (my !== turn) return;
    Object.assign(st, { home, sheet });
    S.home = { id: home.id, tribe: home.tribe, god: home.god, online: home.online };
    drawPlace();
    say('마을을 열었다');
  } catch (e) {
    if (my === turn) $('hmain').replaceChildren(dim(e.message));
    return say(e.message);
  }
  side();
  main();
  const past = await api('/api/service/past', { id }).catch((e) => ({
    gifts: { list: [], why: e.message },
    edits: { list: [], why: e.message },
  }));
  if (my !== turn) return;
  st.past = past;
  if (st.tab === 'news' || st.tab === 'raw') body();
}
function side() {
  if (!$('hlist')) return;
  const l = st.found ?? [];
  $('hlist').replaceChildren(
    ...(st.busy
      ? [dim('찾는 중이다…')]
      : !st.found
        ? [dim('이름의 일부나 첫소리(ㅁㄱㅂㅈ), 또는 마을 번호로 찾는다')]
        : [
            dim(
              !l.length
                ? '이 이름은 없다'
                : l.length > SHOW
                  ? `${l.length}곳 가운데 ${SHOW}곳만 보인다`
                  : `${l.length}곳`,
            ),
            ...(st.whole ? [] : [dim('너무 많아 끝까지 찾지 못했다. 이름을 더 적는다')]),
            ...l.slice(0, SHOW).map((p) =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'hit',
                  'data-home': p.id,
                  'aria-pressed': String(p.id === st.home?.id),
                  onclick: () => open(p.id),
                },
                h('b', {}, p.tribe || '이름 없는 부족'),
                h('small', {}, `마을 ${p.village} · 신 ${p.god}`),
                h('small', {}, `번호 ${p.id.slice(0, 8)}`),
              ),
            ),
          ]),
  );
}
const table = (heads, rows) =>
    h(
      'table',
      {},
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          heads.map((t) => h('th', { scope: 'col' }, t)),
        ),
      ),
      h(
        'tbody',
        {},
        rows.map((r) =>
          h(
            'tr',
            {},
            r.map((c) => h('td', {}, c ?? '')),
          ),
        ),
      ),
    ),
  line = (a, b) => h('div', { class: 'fact' }, h('dt', {}, icon(guess(a)), a), h('dd', {}, b));
// 저장본을 한 줄에 값 하나로 편다
function leaves(x, path = [], out = []) {
  if (x && typeof x === 'object' && Object.keys(x).length)
    for (const [k, v] of Object.entries(x)) leaves(v, [...path, k], out);
  else out.push([path.join('.'), JSON.stringify(x)]);
  return out;
}
const limitSay = (l) => {
  const end = l.level === 'warn' ? '' : l.until == null ? '부터 풀 때까지' : `부터 ${when(l.until)}까지`;
  return `${when(l.from)}${end}${l.lifted ? ` · ${when(l.lifted)}에 풀었다` : ''}`;
};
const PART = {
  sum: ({ home, sheet }) => [
    h(
      'dl',
      {},
      line('부족', home.tribe),
      line('마을', home.village),
      line('신', home.god),
      line('마을 번호', home.id),
      line('해와 철', sheet?.when || '모른다'),
      line('사람 수', sheet?.count == null ? '모른다' : `${sheet.count}명`),
      line('마지막 저장', when(home.saved)),
      line('지금', home.online ? badge('접속해 있다', 'good', 'radio') : badge('접속하지 않았다', '', 'moon')),
      line('저장한 횟수', home.rev ?? '모른다'),
    ),
    h('h3', {}, '이용 제한'),
    ...(home.limits.length
      ? home.limits.map((l) =>
          h(
            'div',
            { class: 'sent' },
            h(
              'b',
              {},
              badge(LIMIT[l.level] ?? '제한', l.lifted ? '' : l.level === 'warn' ? 'warn' : 'bad', 'shield-ban'),
              limitSay(l),
            ),
            l.why ? h('span', {}, `이용자에게 보인 까닭: ${l.why}`) : null,
            l.memo ? h('span', {}, `메모: ${l.memo}`) : null,
          ),
        )
      : [dim('걸린 것이 없다')]),
  ],
  town: ({ sheet }) => [
    h('h3', {}, '살림'),
    table(
      ['이름', '지금', '끝'],
      sheet.stock.map((x) => [x.name, String(num(x.value)), x.most == null ? '없음' : String(x.most)]),
    ),
    h('h3', {}, '건물'),
    table(
      ['이름', '단계'],
      sheet.town.map((x) => [x.name, x.level ? `${x.level} / ${x.most}` : '짓지 않았다']),
    ),
    h('h3', {}, '깨친 지식'),
    h('p', {}, sheet.found.map((k) => `${k.name}(${k.count}명)`).join(', ') || '없다'),
  ],
  folk: ({ sheet }) => {
    const q = st.q.trim(),
      l = sheet.folk.filter((p) => (st.all || !p.state) && (!q || p.name.includes(q)));
    return [
      h(
        'div',
        { class: 'row' },
        search('주민 이름으로 찾기'),
        h(
          'label',
          { class: 'tick' },
          h('input', {
            type: 'checkbox',
            id: 'hall',
            checked: st.all,
            onchange: () => {
              st.all = $('hall').checked;
              list();
            },
          }),
          '죽거나 떠난 사람도',
        ),
      ),
      h(
        'div',
        { id: 'hrows' },
        dim(`${l.length}명`),
        table(
          ['이름', '나이', '몸', '가족', '아는 것'],
          l
            .slice(0, SHOW)
            .map((p) => [
              `${p.name} (${p.sex})`,
              `${p.age}살`,
              [...p.ill, p.state].filter(Boolean).join(', ') || '좋음',
              p.kin.map(([k, n]) => `${k} ${n}`).join(', '),
              p.lore.join(', '),
            ]),
        ),
        l.length > SHOW ? dim(`${SHOW}명까지 보인다. 이름으로 찾는다`) : null,
      ),
    ];
  },
  news: ({ sheet, past }) => [
    h('h3', {}, '보낸 선물'),
    ...(!past
      ? [dim('읽는 중이다…')]
      : past.gifts.why
        ? [dim(past.gifts.why)]
        : past.gifts.list.length
          ? past.gifts.list.map((g) =>
              h(
                'div',
                { class: 'sent' },
                h('b', {}, g.items.map((i) => sayItem(i, S.giftKit)).join(', ')),
                g.note ? h('span', {}, `「${g.note}」`) : null,
                h('span', { class: 'dim' }, `${when(g.at)} · ${g.by}`),
                g.took
                  ? badge(`${when(g.took)}에 받음`, 'good', 'circle-check')
                  : g.revoked
                    ? badge('거두었다', '', 'undo-2')
                    : badge('아직 받지 않음', 'warn', 'clock'),
              ),
            )
          : [dim('보낸 것이 없다')]),
    h('h3', {}, '마을의 기록'),
    sheet
      ? table(
          ['때', '일'],
          [...sheet.log].reverse().map((l) => [l.when, l.text]),
        )
      : null,
  ],
  raw: ({ home, past }) => {
    const q = st.q.trim().toLowerCase(),
      l = leaves(home.save).filter(([k, v]) => !q || k.toLowerCase().includes(q) || v.toLowerCase().includes(q));
    return [
      h('h3', {}, '고친 이력'),
      ...(!past
        ? [dim('읽는 중이다…')]
        : past.edits.why
          ? [dim(past.edits.why)]
          : past.edits.list.length
            ? past.edits.list.map((e) =>
                h(
                  'div',
                  { class: 'sent' },
                  h('b', {}, e.why || '까닭을 적지 않았다'),
                  ...e.changes.map((c) =>
                    h('span', {}, `${c.path.join('.')}: ${JSON.stringify(c.from)} → ${JSON.stringify(c.to)}`),
                  ),
                  e.memo ? h('span', {}, `메모: ${e.memo}`) : null,
                  h(
                    'span',
                    { class: 'dim' },
                    `${when(e.at)} · ${e.by} · ${e.answer === 'odd' ? '이용자가 이상하다고 함' : e.read ? `${when(e.read)}에 봄` : '이용자가 아직 못 봄'}`,
                  ),
                ),
              )
            : [dim('고친 것이 없다')]),
      h('h3', {}, '저장본'),
      h('div', { class: 'row' }, search('칸 이름이나 값으로 찾기')),
      h(
        'div',
        { id: 'hrows' },
        dim(l.length > SHOW ? `${l.length}칸 가운데 ${SHOW}칸만 보인다. 찾아서 좁힌다` : `${l.length}칸`),
        table(['칸', '값'], l.slice(0, SHOW)),
      ),
    ];
  },
};
const search = (hint) =>
  h('input', {
    id: 'hq',
    type: 'search',
    placeholder: hint,
    'aria-label': hint,
    value: st.q,
    oninput: () => {
      st.q = $('hq').value;
      list();
    },
  });
// 찾는 칸은 그대로 두고 아래 줄만 바꾼다
function list() {
  const box = h('div', {}, PART[st.tab](st));
  $('hrows').replaceWith(box.querySelector('#hrows'));
}
function body() {
  document
    .querySelectorAll('[data-part]')
    .forEach((b) => b.setAttribute('aria-selected', String(b.dataset.part === st.tab)));
  const need = ['town', 'folk'].includes(st.tab) && !st.sheet;
  $('hbody').replaceChildren(
    ...(st.sheet?.missed.length ? [dim(`이 게임이 풀지 못한 것: ${st.sheet.missed.join(', ')}`)] : []),
    ...(need
      ? [
          dim(
            '게임이 이 저장본을 풀지 못했다. 위의 단추로 게임을 껐으면 켜고 다시 연다. 「원본과 이력」에서는 볼 수 있다',
          ),
        ]
      : PART[st.tab](st).filter(Boolean)),
  );
}
function main() {
  const { home } = st;
  $('hmain').replaceChildren(
    h(
      'div',
      { class: 'row head' },
      h('h1', {}, home.tribe || '이름 없는 부족'),
      home.online ? badge('접속 중', 'good', 'radio') : badge('접속하지 않음', '', 'moon'),
      home.limits.some((l) => !l.lifted) ? badge('제한 있음', 'bad', 'shield-ban') : null,
      h('span', { class: 'dim' }, `마을 ${home.village} · 신 ${home.god}`),
      btn('이 마을에 선물', () => S.giftTo(home), { id: 'hgift', class: 'main' }),
      btn('다시 읽기', () => open(home.id), { id: 'hagain' }),
    ),
    h(
      'div',
      { role: 'tablist', 'aria-label': '마을 자료' },
      Object.entries(TABS).map(([k, n]) =>
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            'data-part': k,
            onclick: () => {
              st.tab = k;
              st.q = '';
              body();
            },
          },
          icon(guess(n)),
          n,
        ),
      ),
    ),
    h('div', { id: 'hbody', role: 'tabpanel' }),
  );
  body();
}
/** 탭을 열 때. 처음 한 번만 짠다. 윗줄의 「시험 마을」은 탭을 떠날 때 판이 되돌린다 */
export function openHomes() {
  if (S.st.service?.on) {
    document.body.classList.add('realgame');
    drawPlace();
  }
  if ($('hside').children.length) return;
  const s = S.st.service;
  $('hside').replaceChildren(
    h('h2', {}, '이용자의 마을'),
    h(
      'p',
      { class: s?.on ? 'realnote' : 'dim' },
      s?.on ? `진짜 게임의 자료다. 보기만 한다. ${s.host}` : `${s?.why ?? ''}. 이으면 볼 수 있다`,
    ),
    ...(s?.on ? [] : [linkBtn()].filter(Boolean)),
    h(
      'form',
      {
        id: 'hform',
        onsubmit: (e) => {
          e.preventDefault();
          find();
        },
      },
      h(
        'select',
        { id: 'hby', 'aria-label': '어느 이름', disabled: !s?.on, onchange: () => (st.by = $('hby').value) },
        Object.entries(BY).map(([v, t]) => h('option', { value: v }, t)),
      ),
      h('input', {
        id: 'hname',
        type: 'search',
        maxLength: 32,
        disabled: !s?.on,
        placeholder: '이름이나 마을 번호',
        'aria-label': '찾을 이름이나 마을 번호',
        oninput: () => (st.name = $('hname').value),
      }),
      h('button', { id: 'hfind', class: 'main', disabled: !s?.on }, icon('search'), '찾기'),
    ),
    h('div', { id: 'hlist', role: 'status' }),
  );
  $('hmain').replaceChildren(
    h(
      'div',
      { class: 'empty' },
      icon('user-search'),
      s?.on
        ? '왼쪽에서 마을을 찾아 연다. 열어 본 것은 진짜 게임의 서버에 기록된다'
        : '진짜 게임의 열쇠를 넣으면 볼 수 있다',
    ),
  );
  side();
}
