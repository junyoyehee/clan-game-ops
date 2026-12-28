// 행사 판: 앞당겨 보기, 점검, 고치기
import { GUEST } from '/events.mjs';
import { $, btn, day, eul, field, h, iso, modal, num, once, options } from './dom.js';
import { run } from './game.js';
import { badge, icon } from './icons.js';
import { drawGm } from './look.js';
import { S, events } from './store.js';

/** 게임의 오늘로 보아 앞으로인지, 지금인지, 지났는지 */
export const stage = (from, to) => {
  const now = iso(S.gm?.look?.now ?? Date.now());
  return from > now
    ? badge('예정', 'info', 'clock')
    : to && to < now
      ? badge('끝남', '', 'check')
      : badge('보이는 중', 'good', 'eye');
};
export function eventPanel() {
  const l = events(),
    e = l.find((x) => x.id === S.shownEvent) ?? null,
    on = !!e && S.gm?.event?.id === e.id,
    checks = on ? S.gm.event.checks : {};
  const tabs = h(
    'div',
    { class: 'row' },
    l.map((x) =>
      btn(
        x.name,
        () => {
          S.shownEvent = x.id;
          drawGm();
        },
        { 'aria-pressed': String(x.id === e?.id), 'data-event': x.id },
      ),
    ),
  );
  const top = h(
    'div',
    { class: 'row phead' },
    h('h2', {}, '행사'),
    S.kit ? btn('새 행사', () => openEvent(''), { id: 'evnew' }) : null,
  );
  if (!e) return [top, h('p', { class: 'dim' }, '행사가 없다.')];
  return [
    top,
    tabs,
    h(
      'div',
      { class: 'row phead', style: 'margin-top:12px' },
      h('h3', {}, e.name),
      on ? badge('여는 중', 'good', 'play') : stage(e.start, e.end),
      S.kit ? btn('고치기', () => openEvent(e.id), { id: 'evedit' }) : null,
    ),
    h(
      'dl',
      { class: 'pairs' },
      h('dt', {}, '기간'),
      h('dd', {}, `${day(e.start + 'T12:00')} ~ ${day(e.end + 'T12:00')}`),
      h('dt', {}, '맵'),
      h('dd', {}, e.place),
      h('dt', {}, '보상'),
      h('dd', {}, e.reward),
    ),
    h(
      'div',
      { class: 'row' },
      on
        ? btn('행사 멈추기', () => run({ type: 'event_stop' }, '행사를 멈추고 오늘로 돌아왔다'), { id: 'evstop' })
        : btn('시험 마을에서 열기', () => run({ type: 'event_open', id: e.id }, `${eul(e.name)} 열었다`), {
            id: 'evopen',
            class: 'main',
          }),
    ),
    h('h3', {}, '앞당겨 보기'),
    h(
      'ul',
      { id: 'steps' },
      e.steps.map((s) => {
        const c = checks[s.id],
          now = on && S.gm.event.step === s.id;
        return h(
          'li',
          { class: 'step' + (now ? ' now' : ''), 'data-step': s.id },
          h('span', {}, h('b', {}, s.name), h('small', {}, ` ${day(s.day + 'T12:00')}`)),
          btn(
            now ? '보는 중' : '그날로',
            () => run({ type: 'event_step', id: e.id, step: s.id }, `${s.name}의 모습이다`),
            { disabled: now },
          ),
          h(
            'div',
            {},
            c
              ? c.rows.map((r) =>
                  h('div', { class: r.ok ? 'ok' : 'no' }, icon(r.ok ? 'circle-check' : 'circle-x'), r.name),
                )
              : badge('아직 보지 않았다', '', 'circle-dashed'),
          ),
        );
      }),
    ),
    h('p', { class: 'dim' }, '점검은 게임이 그날 스스로 내놓은 것을 견준다. 모습이 보기 좋은지는 사람이 본다.'),
  ];
}
// 고치기와 새로 만들기는 팝업에서 한다. 하던 판을 떠나지 않는다
export function openEvent(id) {
  S.editEvent = id;
  modal('eventpop', id ? '행사 고치기' : '새 행사', h('div', { id: 'eventform' }));
  fillEvent();
}
export function fillEvent() {
  if (!$('eventpop')?.open) return;
  const e = events().find((x) => x.id === S.editEvent);
  once('eventform', JSON.stringify(e ? [e.id, e.name, e.from, e.to, e.guest, e.gifts, e.more] : 'new'), eventForm);
}
const done = () => {
  $('eventform').dataset.key = '';
  $('eventpop').close();
};
const CELLS = ['fname', 'ffm', 'ffd', 'ftm', 'ftd', 'fguest', 'fgifts', 'fmore'];
export const eventDraft = {
  key: () => $('eventform')?.dataset.key ?? '',
  get: () => CELLS.map((k) => $(k)?.value ?? ''),
  put: (l) => {
    CELLS.forEach((k, i) => ($(k).value = l[i]));
    $('fgifts').closest('.pair').hidden = !$('fguest').value;
  },
};
function eventForm() {
  const e = events().find((x) => x.id === S.editEvent),
    now = new Date(S.gm?.look?.now ?? Date.now()),
    md = [now.getMonth() + 1, now.getDate()],
    v = e ?? { name: '', from: md, to: md, gifts: 5, more: 9 },
    kids = [];
  const guest = h(
      'select',
      {
        id: 'fguest',
        onchange: () => {
          gifts.hidden = !guest.value;
        },
      },
      options({ '': '없음', ...GUEST }, v.guest ?? ''),
    ),
    gifts = h(
      'div',
      { class: 'pair', hidden: !v.guest },
      field('떨어뜨리는 선물', num('fgifts', v.gifts ?? 5, 0, 9, '올 때마다 떨어뜨리는 선물')),
      field('눌러서 더 받는 선물', num('fmore', v.more ?? 9, 0, 20, '눌러서 더 받는 선물')),
    );
  const save = async () => {
    const id = e?.id ?? `event-${Math.max(0, ...events().map((x) => +/^event-(\d+)$/.exec(x.id)?.[1] || 0)) + 1}`,
      n = (k) => +$(k).value;
    if (
      await run(
        {
          type: 'event_save',
          event: {
            id,
            name: $('fname').value,
            from: [n('ffm'), n('ffd')],
            to: [n('ftm'), n('ftd')],
            guest: guest.value,
            gifts: n('fgifts'),
            more: n('fmore'),
            rest: e?.rest,
          },
        },
        '시험 마을에 넣었다',
      )
    ) {
      S.shownEvent = id;
      done();
      drawGm();
    }
  };
  kids.push(
    field('이름', h('input', { id: 'fname', value: v.name, maxLength: 12, placeholder: '열두 자까지' })),
    h(
      'div',
      { class: 'pair' },
      field(
        '시작 (달, 날)',
        h(
          'span',
          { class: 'md' },
          num('ffm', v.from[0], 1, 12, '시작하는 달'),
          num('ffd', v.from[1], 1, 31, '시작하는 날'),
        ),
      ),
      field(
        '끝 (달, 날)',
        h('span', { class: 'md' }, num('ftm', v.to[0], 1, 12, '끝나는 달'), num('ftd', v.to[1], 1, 31, '끝나는 날')),
      ),
    ),
    field('하늘 손님', guest),
    gifts,
    e?.id === 'yule' || e?.id === 'dawn'
      ? h(
          'p',
          { class: 'dim' },
          e.id === 'yule' ? '이 기간에 성탄절 꾸밈이 함께 켜진다.' : '이 기간에 새해 꾸밈이 함께 켜진다.',
        )
      : h(
          'p',
          { class: 'dim' },
          '매년 이 날짜에 열린다. 새 행사로 바꿀 수 있는 것은 날짜와 하늘 손님이다. 새 꾸밈이나 놀이는 게임에 만들어야 한다.',
        ),
    h(
      'div',
      { class: 'row' },
      btn('시험 마을에 넣기', save, { id: 'evsave', class: 'main' }),
      e
        ? btn(
            '이 행사 빼기',
            async () => {
              if (await run({ type: 'event_drop', id: e.id }, `${eul(e.name)} 뺐다`)) done();
            },
            { id: 'evdrop' },
          )
        : null,
    ),
  );
  return kids;
}
