// 선물 판의 「진짜 게임」 쪽: 받을 곳 찾기, 보내기 전에 보기, 보낸 이력과 거두기.
// 열쇠와 주소는 서버에만 있다. 여기서는 서버가 굳혀 준 한 장을 보여 주고, 사람이 누르면 그 번호만 보낸다
import { BY, giftKey, refuseDay, sayItem } from '/gifts.mjs';
import { openCrowd } from './crowd.js';
import { api } from './dom.js';
import { badge } from './icons.js';
import { openFix } from './gift-fix.js';
const post = (what, x = {}) => api('/api/service/' + what, x),
  SHOW = 100; // 한 번에 보이는 곳의 수
const when = (t) =>
  new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export function openReal({ wrap, h, btn, $, run, say, g, groups, homes, label, opts, changed, again }) {
  const to = { mode: 'name', by: 'any', name: '', id: '', found: null, whole: true, busy: false };
  let until = '',
    past = null,
    turn = 0,
    rich = false, // 진짜 게임이 조건 고르기와 멈추기를 열었는가
    total = null,
    named = null, // 이름 등록이 끝났는가. 모르면 null
    tried = '', // 시험 마을에서 받아 본 선물
    hurry = false,
    fixing = null; // 바로잡는 중인 선물
  const home = (p) => [h('b', {}, p.tribe || '이름 없는 부족'), h('span', {}, `마을 ${p.village} · 신 ${p.god}`)],
    number = (id) => h('span', { class: 'num', title: id }, `번호 ${id.slice(0, 8)}`),
    picked = () => to.found?.find((p) => p.id === to.id);
  const title = (x) => `${when(x.at)} · ${x.items.map((i) => sayItem(i, groups())).join(', ')}`,
    giftName = (id) => {
      const x = past?.list.find((y) => y.id === id);
      return x ? title(x) : id;
    },
    many = () => to.mode !== 'name',
    chosen = () => (to.mode === 'all' ? true : to.mode === 'crowd' ? crowd.seen()?.count > 0 : !!picked()),
    trial = () => giftKey({ from: g.from, note: g.note, items: g.items, ...wrap() });
  const crowd = openCrowd({
    h,
    btn,
    $,
    say,
    opts,
    post,
    kit: homes,
    sent: () => (past?.list ?? []).map((x) => ({ id: x.id, name: title(x) })),
    giftName,
    changed: () => ends(),
  });
  // 무엇을 할 수 있는 서버인지 보고, 멈춰 둔 선물이 있으면 먼저 보인다
  async function open() {
    try {
      const x = await post('open');
      rich = x.rich;
      total = x.total;
      named = x.named;
    } catch (e) {
      return say(e.message);
    }
    if (rich) await story();
    again();
  }
  const fix = openFix({
    h,
    btn,
    say,
    post,
    name: title,
    done: () => story(),
    // 받을 곳, 물건, 한마디를 채워 둔다. 보내는 것은 여느 선물과 같은 차례를 밟는다
    refill: (x, who, note) => {
      fixing = { id: x.id, name: title(x) };
      g.items.splice(0, Infinity, ...structuredClone(x.items));
      g.from = x.from || g.from;
      g.note = note || x.note;
      to.mode = 'crowd';
      again();
      crowd.put([{ part: 'all', c: { f: 'gift', id: x.id, is: who } }]);
      say('받을 곳과 물건을 채웠다. 맞게 고친 뒤 보낸다');
    },
  });
  async function look() {
    if (to.busy) return;
    if (!to.name.trim()) return say('찾을 이름을 적는다');
    const my = ++turn;
    Object.assign(to, { busy: true, id: '', found: null });
    place();
    try {
      const x = await post('find', { by: to.by, name: to.name });
      if (my === turn) Object.assign(to, { found: x.list, whole: x.whole });
      say(`${x.list.length}곳을 찾았다`);
    } catch (e) {
      say(e.message);
    }
    to.busy = false;
    place();
  }
  function place() {
    if (!$('rfound')) return;
    document
      .querySelectorAll('[data-to]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.to === to.mode)));
    $('gwho').hidden = to.mode !== 'name';
    $('gcrowd').hidden = to.mode !== 'crowd';
    $('rfound').hidden = to.mode === 'crowd';
    const l = to.found ?? [];
    $('rfound').replaceChildren(
      ...(many()
        ? [
            h(
              'p',
              {},
              h('b', {}, `이 게임의 모든 마을${total === null ? '' : ` ${total.toLocaleString('ko-KR')}곳`}`),
              '이 받는다. 보내기 전에 한 번 더 묻는다.',
            ),
          ]
        : to.busy
          ? [h('p', { class: 'dim' }, '찾는 중이다…')]
          : !to.found
            ? [h('p', { class: 'dim' }, '이름의 일부나 첫소리로 찾는다 (예: ㅁㄱㅂㅈ)')]
            : [
                h(
                  'p',
                  { class: 'dim' },
                  !l.length
                    ? '이 이름은 없다'
                    : l.length > SHOW
                      ? `${l.length}곳 가운데 ${SHOW}곳만 보인다. 이름을 더 적는다`
                      : `${l.length}곳. 이름이 같으면 번호를 견준다`,
                ),
                to.whole ? null : h('p', {}, '너무 많아 끝까지 찾지 못했다. 이름을 더 적는다'),
                ...l.slice(0, SHOW).map((p) =>
                  h(
                    'label',
                    { class: 'home' },
                    h('input', {
                      type: 'radio',
                      name: 'rhome',
                      value: p.id,
                      checked: p.id === to.id,
                      onchange: () => {
                        to.id = p.id;
                        ends();
                      },
                    }),
                    ...home(p),
                    number(p.id),
                  ),
                ),
              ].filter(Boolean)),
    );
    ends();
  }
  const ends = () => {
    if (!$('rlook')) return;
    const need = many() && tried !== trial();
    $('rlook').disabled = !g.items.length || !chosen() || need || named === false;
    $('rtry').hidden = !many();
    $('rtry').disabled = !g.items.length;
    $('rhint').textContent =
      named === false
        ? '아직 보낼 수 없다. 이름 등록이 끝난 뒤에 보낼 수 있다.'
        : !many()
          ? ''
          : need
            ? '여러 마을에 보낼 때는 시험 마을에서 먼저 받아 본다.'
            : '시험 마을에서 받아 보았다.';
  };
  const get = () => ({ mode: to.mode, by: to.by, name: to.name, id: to.id, rows: crowd.rows(), fixing, until }),
    set = ({ rows, id, fixing: f, until: u, ...x }) => {
      Object.assign(to, x, { id: to.found?.some((p) => p.id === id) ? id : '' });
      fixing = f;
      until = u;
      // 조건이 달라졌으면 몇 곳인지 다시 세어야 보낼 수 있다
      if (JSON.stringify(rows) !== JSON.stringify(crowd.rows())) crowd.put(rows);
    };
  const waiting = () => (past?.list ?? []).filter((x) => x.paused && !x.revoked);
  const toPart = () => [
    ...(named === false
      ? [
          h(
            'p',
            { id: 'rnamed', class: 'warn' },
            '아직 보낼 수 없다. 이름 등록이 끝난 뒤에 보낼 수 있다. 찾기와 이력 보기는 된다',
          ),
        ]
      : []),
    ...(waiting().length
      ? [
          h(
            'p',
            { id: 'rheld', class: 'warn' },
            `멈춰 둔 선물이 ${waiting().length}개 있다. 아래 「보낸 선물」에서 잇거나 거둔다`,
          ),
        ]
      : []),
    ...(fixing
      ? [
          h(
            'div',
            { id: 'rfixing', class: 'row' },
            h('span', { style: 'flex:1' }, `바로잡는 선물: ${fixing.name}`),
            btn('그만두기', () => {
              fixing = null;
              again();
            }),
          ),
        ]
      : []),
    h(
      'div',
      { class: 'chips three' },
      btn(
        '이름으로 찾기',
        () => {
          to.mode = 'name';
          place();
          $('gname').focus();
        },
        { 'data-to': 'name' },
      ),
      btn(
        '조건으로 고르기',
        () => {
          to.mode = 'crowd';
          place();
          crowd.draw();
        },
        {
          'data-to': 'crowd',
          disabled: !rich,
          title: rich ? '' : '진짜 게임이 아직 열지 않았다',
        },
      ),
      btn(
        '모두에게',
        () => {
          to.mode = 'all';
          place();
        },
        { 'data-to': 'all' },
      ),
    ),
    h(
      'form',
      {
        id: 'gwho',
        class: 'row',
        onsubmit: (e) => {
          e.preventDefault();
          look();
        },
      },
      h(
        'select',
        { id: 'gby', 'aria-label': '어느 이름', onchange: () => (to.by = $('gby').value) },
        opts(
          Object.entries(BY).map(([id, name]) => ({ id, name })),
          to.by,
        ),
      ),
      h('input', {
        id: 'gname',
        type: 'search',
        maxLength: 20,
        value: to.name,
        placeholder: '이름 찾기',
        'aria-label': '받을 곳의 이름',
        oninput: () => (to.name = $('gname').value),
      }),
      h('button', { id: 'rfind' }, '찾기'),
    ),
    h('div', { id: 'gcrowd' }, crowd.panel()),
    h('div', { id: 'rfound', role: 'status' }),
  ];
  const line = (a, ...b) => [h('dt', {}, a), h('dd', {}, ...b)];
  // 받을 곳, 물건, 수, 마지막 날을 한 화면에 보인다. 처음에는 「닫기」에 손이 가 있다
  async function check() {
    const bad = refuseDay(until, Date.now());
    if (bad) return say(bad);
    let t;
    try {
      t = await post('ready', {
        gift: {
          to: to.mode === 'all' ? { all: true } : to.mode === 'crowd' ? { crowd: crowd.seen()?.crowd } : { id: to.id },
          from: g.from,
          note: g.note,
          items: g.items,
          ...wrap(),
        },
        ...(until ? { until } : {}),
        ...(fixing ? { fix: fixing.id } : {}),
        ...(hurry ? { hurry } : {}),
      });
    } catch (e) {
      return say(e.message);
    }
    const all = !!t.doc.to.all,
      twice = t.many || t.big.length > 0,
      said = t.many && !all ? crowd.say() : '',
      places = (n) => `${n.toLocaleString('ko-KR')}곳`;
    let sure = false;
    const note = h('p', { id: 'rnote', role: 'alert' }),
      close = btn('닫기', () => box.close(), { id: 'rno' }),
      go = btn('이용자에게 보내기', send, { id: 'ryes', class: 'danger' });
    const box = h(
      'dialog',
      { id: 'rask', 'aria-labelledby': 'rtitle', onclose: () => box.remove() },
      h('h2', { id: 'rtitle' }, '진짜 게임에 보낸다'),
      h(
        'dl',
        {},
        ...line(
          '받을 곳',
          ...(all
            ? [h('b', {}, `모든 마을${t.count === null ? '' : ` ${places(t.count)}`}`)]
            : t.many
              ? [h('b', {}, places(t.count)), h('span', {}, said)]
              : [...home(t.home), number(t.home.id)]),
        ),
        ...line(
          `물건 ${t.doc.items.length}가지`,
          h(
            'ul',
            {},
            t.doc.items.map((x) => h('li', {}, sayItem(x, groups()))),
          ),
        ),
        ...line(
          '모두 합쳐',
          t.count === null
            ? '위의 양을 마을마다 하나씩. 마을이 몇 곳인지는 진짜 게임이 아직 알려 주지 않는다'
            : t.many
              ? h(
                  'ul',
                  {},
                  t.doc.items.map((x) =>
                    h(
                      'li',
                      {},
                      sayItem({ ...x, n: 1 }, groups()).replace(/ × 1$/, ''),
                      ` ${(x.n * t.count).toLocaleString('ko-KR')}개`,
                    ),
                  ),
                )
              : `마을 1곳에 물건 ${t.doc.items.reduce((n, x) => n + x.n, 0)}개`,
        ),
        ...(t.wait === null
          ? []
          : line('나가는 때', t.wait ? `보낸 뒤 ${t.wait / 60000}분. 그 전에는 취소할 수 있다` : '바로 나간다')),
        ...(fixing ? line('바로잡음', fixing.name) : []),
        ...line('마지막 날', t.doc.until ? `${t.doc.until} 자정까지 받는다` : '없다. 거둘 때까지 받는다'),
        ...line('보내는 이', t.doc.from),
        ...line('한마디', t.doc.note || '없다'),
        ...(homes()?.wraps
          ? line(
              '보자기',
              t.doc.wrap
                ? ['c', 'p'].map((k) => homes().wraps[k].find((o) => o.id === t.doc.wrap[k])?.name).join(' ')
                : '늘 쓰던 조각보',
            )
          : []),
      ),
      note,
      h('div', { class: 'row' }, close, go),
    );
    async function send() {
      if (twice && !sure) {
        sure = true;
        note.textContent = all
          ? '정말 모두에게 보내는가? 모든 이용자가 받고, 이미 받은 것은 거둘 수 없다.'
          : t.many
            ? `정말 ${places(t.count)}에 보내는가? 이미 받은 것은 거둘 수 없다.`
            : `큰 선물이다: ${t.big.join(', ')}. 정말 보내는가? 이미 받은 것은 거둘 수 없다.`;
        go.textContent = all ? '모두에게 보낸다' : t.many ? `${places(t.count)}에 보낸다` : '큰 선물을 보낸다';
        // 두 번 잇달아 누른 것이 허락이 되지 않게 잠깐 잠근다
        go.disabled = true;
        setTimeout(() => (go.disabled = false), 1500);
        return close.focus();
      }
      go.disabled = close.disabled = true;
      note.textContent = '보내는 중이다…';
      try {
        const r = await post('send', { id: t.id, ...(sure ? { sure: true } : {}) });
        if (r.sent) {
          box.close();
          g.items.length = 0;
          to.id = '';
          tried = '';
          fixing = null;
          hurry = false;
          crowd.forget();
          say(t.wait ? `보냈다. ${t.wait / 60000}분 뒤에 나간다` : '이용자에게 보냈다');
          await story();
          return again();
        }
        note.textContent = r.why;
        go.textContent = '같은 선물을 다시 보내기';
      } catch (e) {
        note.textContent = e.message;
      }
      go.disabled = close.disabled = false;
    }
    box.addEventListener('cancel', (e) => close.disabled && e.preventDefault());
    document.body.append(box);
    box.showModal();
    close.focus();
  }
  // 보낸 이력
  async function story(more) {
    try {
      const x = await post('history', more ? { before: past.next } : {});
      past = { list: more ? [...past.list, ...x.list] : x.list, next: x.next };
    } catch (e) {
      say(e.message);
    }
    tell();
  }
  function tell() {
    const e = $('rpast');
    if (!e) return;
    e.replaceChildren(
      h('p', { class: 'dim' }, '이용자가 날마다 받는 선물은 웹 운영실의 「선물 → 날마다 선물 받은 기록」에서 찾는다'),
      ...(!past
        ? [btn('이력 보기', () => story(), { id: 'ropen' })]
        : [
            past.list.length ? null : h('p', { class: 'dim' }, '보낸 것이 없다'),
            ...past.list.map((x) =>
              h(
                'div',
                { class: 'sent', 'data-gift-id': x.id },
                h(
                  'b',
                  {},
                  x.crowd !== null ? `조건에 맞는 ${x.crowd}곳` : x.to ? (x.to.tribe ?? '한 마을') : '모두에게',
                ),
                x.to ? number(x.to.id) : null,
                h('span', {}, x.items.map((i) => sayItem(i, groups())).join(', ')),
                x.note ? h('span', {}, `「${x.note}」`) : null,
                x.fix ? h('span', {}, `바로잡음: ${giftName(x.fix)}`) : null,
                h('span', { class: 'dim' }, `${when(x.at)} · ${x.by} · ${x.until ? `${x.until}까지` : '끝없음'}`),
                h(
                  'span',
                  { class: 'badges' },
                  x.revoked
                    ? badge(`거두었다 (${when(x.revoked)})`, '', 'undo-2')
                    : x.paused
                      ? badge('멈춰 있다', 'bad', 'pause')
                      : x.starts > Date.now()
                        ? badge(`${when(x.starts)}에 나간다`, 'warn', 'clock')
                        : badge('나갔다', 'good', 'send'),
                  badge(`${x.got}곳이 받음`, x.got ? 'good' : '', 'circle-check'),
                ),
                h('div', { class: 'row' }, ...tools(x)),
              ),
            ),
            past.next ? btn('더 보기', () => story(true)) : null,
          ].filter(Boolean)),
    );
  }
  const tools = (x) => [
    ...(x.revoked ? [] : [take(x)]),
    ...(rich && !x.revoked
      ? [
          btn(
            x.paused ? '이어서 주기' : '멈추기',
            async () => {
              try {
                await post('hold', { id: x.id, on: !x.paused });
                say(x.paused ? '이어서 준다' : '멈췄다. 아직 받지 않은 마을은 받을 수 없다');
              } catch (e) {
                say(e.message);
              }
              await story();
            },
            { 'data-hold': '' },
          ),
        ]
      : []),
    ...(rich ? [btn('잘못 보냈다', () => fix(x), { 'data-wrong': '' })] : []),
  ];
  const take = (x) => {
    let sure = false;
    const early = x.starts > Date.now(),
      b = btn(early ? '취소' : '거두기', async () => {
        if (!sure) {
          sure = true;
          b.textContent = early ? '정말 취소한다' : '정말 거둔다';
          b.classList.add('danger');
          return say(
            early ? '아직 나가지 않았다. 이용자는 모른다' : '아직 받지 않은 것만 거둔다. 이미 받은 것은 그대로 남는다',
          );
        }
        b.disabled = true;
        try {
          await post('revoke', { id: x.id });
          say('거두었다');
        } catch (e) {
          say(e.message);
        }
        story();
      });
    return b;
  };
  const end = () => [
    label(
      '마지막 날 (없어도 된다. 한국 시간 그날 자정까지)',
      h('input', { id: 'runtil', type: 'date', value: until, oninput: () => (until = $('runtil').value) }),
    ),
    ...(rich
      ? [
          h(
            'label',
            { class: 'tick' },
            h('input', { id: 'rnow', type: 'checkbox', checked: hurry, onchange: () => (hurry = $('rnow').checked) }),
            '급하다. 5분을 기다리지 않고 바로 보낸다',
          ),
        ]
      : []),
    h(
      'div',
      { class: 'row', style: 'margin-top:12px' },
      btn(
        '시험 마을에서 받아 보기',
        async () => {
          const mine = trial();
          if (
            await run(
              { type: 'gift', gift: { to: { all: true }, from: g.from, note: g.note, items: g.items, ...wrap() } },
              '시험 마을의 우편함에 왔다. 열어 본다',
            )
          )
            tried = mine;
          ends();
        },
        { id: 'rtry' },
      ),
      btn('보내기 전에 보기', check, { id: 'rlook', class: 'danger' }),
    ),
    h('p', { id: 'rhint', class: 'dim' }),
  ];
  const pastPart = () => h('section', { class: 'gcol past' }, h('h3', {}, '보낸 선물'), h('div', { id: 'rpast' }));
  return {
    get,
    set,
    to: toPart,
    end,
    past: pastPart,
    open,
    aim: (p) =>
      Object.assign(to, { mode: 'name', by: 'any', name: p.tribe, id: p.id, found: [p], whole: true, busy: false }),
    // 마을의 소식이 올 때마다 불린다. 고르던 목록은 다시 그리지 않는다
    place: () => {
      if ($('rfound')?.children.length) ends();
      else {
        place();
        crowd.draw();
      }
      if ($('rpast') && !$('rpast').children.length) tell();
    },
  };
}
