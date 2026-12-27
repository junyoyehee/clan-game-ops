// 선물 판의 「진짜 게임」 쪽: 받을 곳 찾기, 보내기 전에 보기, 보낸 이력과 거두기.
// 열쇠와 주소는 서버에만 있다. 여기서는 서버가 굳혀 준 한 장을 보여 주고, 사람이 누르면 그 번호만 보낸다
import { BY, refuseDay, sayItem } from '/gifts.mjs';
import { api } from './dom.js';
const post = (what, x = {}) => api('/api/service/' + what, x),
  SHOW = 100; // 한 번에 보이는 곳의 수
const when = (t) =>
  new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export function openReal({ h, btn, $, say, g, groups, label, opts, changed }) {
  const to = { all: false, by: 'any', name: '', id: '', found: null, whole: true, busy: false };
  let until = '',
    past = null,
    turn = 0;
  const home = (p) => [h('b', {}, p.tribe || '이름 없는 부족'), h('span', {}, `마을 ${p.village} · 신 ${p.god}`)],
    number = (id) => h('span', { class: 'num', title: id }, `번호 ${id.slice(0, 8)}`),
    picked = () => to.found?.find((p) => p.id === to.id);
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
      .forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.to === 'all') === to.all)));
    $('gwho').hidden = to.all;
    const l = to.found ?? [];
    $('rfound').replaceChildren(
      ...(to.all
        ? [h('p', {}, h('b', {}, '이 게임의 모든 마을'), '이 받는다. 보내기 전에 한 번 더 묻는다.')]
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
    if ($('rlook')) $('rlook').disabled = !g.items.length || !(to.all || picked());
  };
  const toPart = () => [
    h(
      'div',
      { class: 'chips two' },
      btn(
        '이름으로 찾기',
        () => {
          to.all = false;
          place();
          $('gname').focus();
        },
        { 'data-to': 'name' },
      ),
      btn(
        '모두에게',
        () => {
          to.all = true;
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
        gift: { to: to.all ? { all: true } : { id: to.id }, from: g.from, note: g.note, items: g.items },
        ...(until ? { until } : {}),
      });
    } catch (e) {
      return say(e.message);
    }
    const all = !!t.doc.to.all,
      twice = all || t.big.length > 0;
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
        ...line('받을 곳', ...(all ? [h('b', {}, '모든 마을')] : [...home(t.home), number(t.home.id)])),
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
          all
            ? '위의 양을 마을마다 하나씩. 마을이 몇 곳인지는 진짜 게임이 아직 알려 주지 않는다'
            : `마을 1곳에 물건 ${t.doc.items.reduce((n, x) => n + x.n, 0)}개`,
        ),
        ...line('마지막 날', t.doc.until ? `${t.doc.until} 자정까지 받는다` : '없다. 거둘 때까지 받는다'),
        ...line('보내는 이', t.doc.from),
        ...line('한마디', t.doc.note || '없다'),
      ),
      note,
      h('div', { class: 'row' }, close, go),
    );
    async function send() {
      if (twice && !sure) {
        sure = true;
        note.textContent = all
          ? '정말 모두에게 보내는가? 모든 이용자가 받고, 이미 받은 것은 거둘 수 없다.'
          : `큰 선물이다: ${t.big.join(', ')}. 정말 보내는가? 이미 받은 것은 거둘 수 없다.`;
        go.textContent = all ? '모두에게 보낸다' : '큰 선물을 보낸다';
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
          place();
          changed();
          say('이용자에게 보냈다');
          return story();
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
      ...(!past
        ? [btn('이력 보기', () => story(), { id: 'ropen' })]
        : [
            past.list.length ? null : h('p', { class: 'dim' }, '보낸 것이 없다'),
            ...past.list.map((x) =>
              h(
                'div',
                { class: 'sent', 'data-gift-id': x.id },
                h('b', {}, x.to ? (x.to.tribe ?? '한 마을') : '모두에게'),
                x.to ? number(x.to.id) : null,
                h('span', {}, x.items.map((i) => sayItem(i, groups())).join(', ')),
                x.note ? h('span', {}, `「${x.note}」`) : null,
                h(
                  'span',
                  { class: 'dim' },
                  `${when(x.at)} · ${x.by} · ${x.got}곳이 받음 · ${x.until ? `${x.until}까지` : '끝없음'}`,
                ),
                x.revoked ? h('span', {}, `거두었다 (${when(x.revoked)})`) : take(x),
              ),
            ),
            past.next ? btn('더 보기', () => story(true)) : null,
          ].filter(Boolean)),
    );
  }
  const take = (x) => {
    let sure = false;
    const b = btn('거두기', async () => {
      if (!sure) {
        sure = true;
        b.textContent = '정말 거둔다';
        b.classList.add('danger');
        return say('아직 받지 않은 것만 거둔다. 이미 받은 것은 그대로 남는다');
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
    h(
      'div',
      { class: 'row', style: 'margin-top:12px' },
      btn('보내기 전에 보기', check, { id: 'rlook', class: 'danger' }),
    ),
    h('h3', {}, '보낸 선물'),
    h('div', { id: 'rpast' }),
  ];
  return {
    to: toPart,
    end,
    // 마을의 소식이 올 때마다 불린다. 고르던 목록은 다시 그리지 않는다
    place: () => {
      if ($('rfound')?.children.length) ends();
      else place();
      if ($('rpast') && !$('rpast').children.length) tell();
    },
  };
}
