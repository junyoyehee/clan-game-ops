// 소식 판: 공지 쓰기와 고치기
import { $, btn, day, eul, field, h, koOnly, iso, modal, once, options, say } from './dom.js';
import { stage } from './event-panel.js';
import { run } from './game.js';
import { drawGm } from './look.js';
import { S, notices } from './store.js';

const TABNAME = {
    '': '없음',
    people: '주민',
    temple: '사원',
    school: '학교',
    yard: '마당',
    craft: '만들기',
    land: '땅',
    mail: '편지',
    friend: '친구',
    hunt: '사냥',
  },
  ARTNAME = {
    giants: '거인들',
    eras: '여섯 시대',
    folk: '마을 사람들',
    lands: '고장들',
    yard: '마당의 집',
    beast: '괴물',
  };
// 게임의 그림은 그림으로만 띄운다. 글로 넣으면 화면의 코드가 될 수 있다
const pic = (k) =>
  h('img', {
    src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${S.kit.icons[k] ?? ''}</svg>`)}`,
    alt: k,
    width: 24,
    height: 24,
  });
function newsLine([k, text, go] = [Object.hasOwn(S.kit.icons, 'star') ? 'star' : Object.keys(S.kit.icons)[0], '']) {
  const face = h('summary', { 'aria-label': '그림 고르기' }, pic(k)),
    box = h('div', { class: 'icons' }),
    d = h('details', { class: 'pick' }, face, box),
    li = h(
      'div',
      { class: 'nline' },
      d,
      h('input', {
        class: 'ntext',
        value: text,
        maxLength: 46,
        placeholder: '내용 한 줄 (46자까지)',
        'aria-label': '내용 한 줄',
      }),
      h(
        'select',
        { class: 'ngo', 'aria-label': '누르면 가는 곳' },
        options(
          Object.fromEntries(['', ...S.kit.tabs].map((t) => [t, t ? (TABNAME[t] ?? t) : '가는 곳'])),
          go?.slice(4) ?? '',
        ),
      ),
      btn('빼기', () => li.remove(), { 'aria-label': '이 줄 빼기' }),
    );
  li.dataset.icon = k;
  d.ontoggle = () => {
    if (d.open && !box.children.length)
      box.append(
        ...Object.keys(S.kit.icons).map((x) =>
          h(
            'button',
            {
              type: 'button',
              title: x,
              'aria-label': x,
              onclick: () => {
                li.dataset.icon = x;
                face.replaceChildren(pic(x));
                d.open = false;
              },
            },
            pic(x),
          ),
        ),
      );
  };
  return li;
}
export function newsPanel() {
  const l = notices();
  return [
    h(
      'div',
      { class: 'row phead' },
      h('h2', {}, '공지'),
      S.kit ? btn('새 공지', () => openNews(0), { id: 'nnew', class: 'main' }) : null,
    ),
    ...(!S.kit
      ? [h('p', { class: 'dim' }, '이 판의 게임에는 공지를 띄우는 길이 아직 없다. 새 게임을 받으면 여기서 쓸 수 있다.')]
      : l.length
        ? l.map((n) =>
            h(
              'button',
              {
                type: 'button',
                class: 'box',
                'data-notice': n.id,
                'aria-pressed': String(n.id === S.shownNews),
                onclick: () => openNews(n.id),
              },
              h('b', {}, n.name),
              stage(n.day, n.until),
              h('span', {}, n.say),
              h('small', {}, `${day(n.day + 'T12:00')}부터${n.until ? ` ${day(n.until + 'T12:00')}까지` : ''}`),
            ),
          )
        : [h('p', { class: 'dim' }, '아직 없다. 「새 공지」로 첫 공지를 쓴다.')]),
  ];
}
// 쓰기와 고치기는 팝업에서 한다. 닫아도 적던 글은 남는다
export function openNews(id) {
  S.editNews = S.shownNews = id;
  modal('newspop', id ? '공지 고치기' : '새 공지', h('div', { id: 'newsform' }), true);
  fillNews();
  drawGm();
}
export function fillNews() {
  if (!$('newspop')?.open) return;
  once('newsform', JSON.stringify(notices().find((n) => n.id === S.editNews) ?? 'new'), newsForm);
}
const done = () => {
  $('newsform').dataset.key = '';
  $('newspop').close();
};
const CELLS = ['nname', 'nsay', 'nday', 'nuntil', 'nart'],
  linesNow = () =>
    [...($('nlines')?.children ?? [])].map((x) => ({
      icon: x.dataset.icon,
      text: x.querySelector('.ntext').value,
      go: x.querySelector('.ngo').value,
    }));
export const newsDraft = {
  key: () => $('newsform')?.dataset.key ?? '',
  get: () => ({ cells: CELLS.map((k) => $(k)?.value ?? ''), lines: linesNow() }),
  put: ({ cells, lines }) => {
    CELLS.forEach((k, i) => ($(k).value = cells[i]));
    if (JSON.stringify(lines) !== JSON.stringify(linesNow()))
      $('nlines').replaceChildren(...lines.map((x) => newsLine([x.icon, x.text, x.go && `tab:${x.go}`])));
  },
};
function newsForm() {
  const n = notices().find((x) => x.id === S.editNews),
    today = iso(S.gm?.look?.now ?? Date.now()),
    v = n ?? { day: today, name: '', say: '', art: 'folk', list: [undefined] },
    lines = h(
      'div',
      { id: 'nlines' },
      v.list.map((x) => newsLine(x)),
    );
  const save = async () => {
    const id = n?.id ?? Math.max(0, ...notices().map((x) => x.id)) + 1,
      list = linesNow(),
      from = $('nday').value;
    if (
      await run(
        {
          type: 'news_save',
          news: {
            id,
            day: from,
            until: $('nuntil').value,
            name: $('nname').value,
            say: $('nsay').value,
            art: $('nart').value,
            list,
          },
        },
        '게임에 띄웠다',
      )
    ) {
      S.shownNews = id;
      const now = iso(S.gm.look.now),
        to = $('nuntil').value;
      done();
      drawGm();
      if (from > now || (to && to < now))
        say(
          `이 공지는 ${day(from + 'T12:00')}부터${to ? ` ${day(to + 'T12:00')}까지` : ''} 보인다. 아래 달력에서 그날을 누르면 볼 수 있다`,
        );
    }
  };
  return [
    field('제목', h('input', { id: 'nname', value: v.name, maxLength: 12, placeholder: '열두 자까지' })),
    field('한 줄 소개', h('input', { id: 'nsay', value: v.say, maxLength: 46, placeholder: '마흔여섯 자까지' })),
    koOnly(),
    h(
      'div',
      { class: 'pair' },
      field('보이는 날', h('input', { id: 'nday', type: 'date', value: v.day })),
      field('마지막 날 (없어도 된다)', h('input', { id: 'nuntil', type: 'date', value: v.until ?? '' })),
    ),
    field(
      '맨 위의 그림',
      h('select', { id: 'nart' }, options(Object.fromEntries(S.kit.arts.map((k) => [k, ARTNAME[k] ?? k])), v.art)),
    ),
    h('h3', {}, '내용 (여섯 줄까지)'),
    lines,
    h(
      'div',
      { class: 'row', style: 'margin-top:6px' },
      btn(
        '한 줄',
        () => {
          if (lines.children.length < 6) lines.append(newsLine());
          else say('여섯 줄까지이다');
        },
        { id: 'nadd' },
      ),
    ),
    h(
      'div',
      { class: 'row', style: 'margin-top:10px' },
      btn('게임에 띄워 보기', save, { id: 'nsave', class: 'main' }),
      n
        ? btn(
            '이 공지 빼기',
            async () => {
              if (await run({ type: 'news_drop', id: n.id }, `${eul(n.name)} 뺐다`)) done();
            },
            { id: 'ndrop' },
          )
        : null,
    ),
  ];
}
