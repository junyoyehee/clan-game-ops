// 「낮은 판 막기」: 이 땅보다 낮은 화면은 저장한 뒤 새 판으로 열리게 한다. 앉은 사람만 누르고, 담당에게는 이 길이 없다
import { HEARS, LOWEST, floors, tally } from '/calls.mjs';
import { $, api, btn, field, h, modal, options, say } from './dom.js';
import { badge, icon } from './icons.js';
import { linkBtn } from './life.js';
import { S } from './store.js';

let real = null, // { now, min, lands, list, why }
  why = '',
  pick = 0,
  at = 0, // 마지막으로 읽은 때
  told = () => {},
  busy = false;
const post = (what, x = {}) => api('/api/service/floor' + what, x),
  when = (t) =>
    new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
  under = (min) => `땅 ${min - 1} 이하`;
/** 읽기가 되는지. null이면 아직 읽지 않았다 */
export const floorRead = () => (!real && !why ? null : { min: !why || !!real?.why, lands: !why, at });
export const onFloor = (f) => (told = f);
export async function lookFloor() {
  if (!S.st?.service?.on) return;
  try {
    const was = real?.min;
    real = await post('');
    if (real.min !== was) pick = 0;
    why = real.why;
  } catch (e) {
    why = e.message; // 못 읽었다고 막던 것이 풀린 것은 아니다
  }
  at = Date.now();
  told();
  drawFloor();
}
async function hold(f) {
  if (busy) return;
  busy = true;
  drawFloor();
  try {
    await f();
  } catch (e) {
    say(e.message);
  }
  busy = false;
  drawFloor();
}
const free = () =>
  hold(async () => {
    try {
      await post('-free');
      say('풀었다. 떠 있던 창도 1분쯤 안에 걷힌다');
    } finally {
      await lookFloor();
    }
  });
/** 막고 있는 동안 「알림」 판 맨 위에 늘 보인다 */
function drawLive() {
  $('fllive')?.replaceChildren(
    ...(real?.min
      ? [
          h(
            'div',
            { class: 'box flcard' },
            h('div', { class: 'badges' }, badge(`${under(real.min)} 막는 중`, 'warn', 'shield-ban')),
            real.now && real.min > real.now
              ? h('p', { class: 'aldanger', role: 'alert' }, `지금 배포된 땅 ${real.now}까지 막고 있다. 바로 푼다.`)
              : null,
            btn('풀기', free, { id: 'flfree', class: 'main', disabled: busy }),
          ),
        ]
      : []),
  );
}
const people = (n) => `화면 ${n}개`;
function table() {
  const most = Math.max(1, ...real.lands.map((x) => x.n));
  return h(
    'ul',
    { id: 'fllands' },
    real.lands.map((x) => {
      const deaf = x.land === null || x.land < HEARS,
        hit = !deaf && x.land < pick;
      return h(
        'li',
        {},
        h('b', {}, x.land === null ? `땅 ${HEARS - 1} 이하` : `땅 ${x.land}`),
        h(
          'span',
          { class: `flbar${hit ? ' hit' : ''}`, 'aria-hidden': 'true' },
          h('i', { style: `width:${(x.n / most) * 100}%` }),
        ),
        h('span', {}, `${x.n}개`),
        deaf
          ? badge('막을 수 없다', 'dim')
          : hit
            ? badge(pick === real.min ? '막는 중' : '막힌다', 'warn')
            : real.min && x.land < real.min
              ? badge('풀린다', 'info')
              : badge('그대로', 'good'),
      );
    }),
  );
}
export function drawFloor() {
  drawLive();
  const e = $('flbox');
  if (!e) return;
  if (!S.st.service?.on)
    return e.replaceChildren(
      h('p', { class: 'dim' }, S.st.page ? '여기서는 쓸 수 없다.' : `${S.st.service?.why ?? ''}.`),
      linkBtn() ?? '',
    );
  const can = floors(real?.now);
  if (!can.includes(pick)) pick = can.includes(real?.min) ? real.min : (can[0] ?? 0);
  const t = real?.lands && pick ? tally(real.lands, pick) : null;
  e.replaceChildren(
    why ? h('p', { role: 'alert', class: 'alwhy' }, why) : '',
    real?.now ? h('p', {}, '지금 배포된 판은 ', h('b', {}, `땅 ${real.now}`), '이다.') : '',
    !real && !why ? h('p', { class: 'dim' }, '읽는 중이다…') : '',
    can.length
      ? field(
          '막을 판',
          h(
            'select',
            {
              id: 'flpick',
              onchange: (x) => {
                pick = +x.target.value;
                drawFloor();
              },
            },
            options(Object.fromEntries(can.map((n) => [n, under(n)])), String(pick)),
          ),
        )
      : real?.now
        ? h('p', { class: 'dim' }, `땅 ${LOWEST}가 나온 뒤부터 막을 수 있다. 지금은 막아도 걸리는 화면이 없다.`)
        : '',
    real?.lands ? h('h3', {}, '지금 켜 둔 화면') : '',
    real?.lands
      ? real.lands.length
        ? table()
        : h('p', { class: 'dim' }, '지금 켜 둔 화면이 없다. 가려 둔 화면은 세지 않는다.')
      : '',
    t?.deaf
      ? h(
          'p',
          { class: 'dim' },
          `땅 ${HEARS - 1}까지의 옛 화면은 막기를 모른다. 땅 57은 「급한 창」의 「저절로 새로 열기」로 새로 열 수 있다.`,
        )
      : '',
    can.length
      ? btn('막기 전에 보기', () => hold(before), {
          id: 'flready',
          class: 'main',
          icon: 'eye',
          disabled: busy || !!why || pick === real.min,
        })
      : '',
    btn('다시 읽기', lookFloor, { id: 'flagain', disabled: busy }),
    real?.list?.length ? h('h3', {}, '지난 기록') : '',
    real?.list?.length
      ? h(
          'ul',
          { id: 'flpast' },
          real.list
            .slice(0, 10)
            .map((x) =>
              h(
                'li',
                {},
                x.min ? `${under(x.min)}를 막았다` : '풀었다',
                h('small', { class: 'dim' }, [x.at && when(x.at), x.by].filter(Boolean).join(' · ')),
              ),
            ),
        )
      : '',
  );
}
async function before() {
  const r = await post('-ready', { min: pick }),
    t = tally(r.lands, r.min),
    line = (a, b) => [h('dt', {}, a), h('dd', {}, b)];
  $('floorpop')?.remove();
  const yes = btn(
      `${under(r.min)} 막기`,
      async () => {
        yes.disabled = true;
        try {
          const x = await post('-send', { id: r.id, sure: true });
          if (x.sent) {
            d.close();
            say('막았다. 1분쯤 안에 닿는다');
          } else {
            say(x.why);
            yes.disabled = false;
          }
        } catch (e) {
          say(e.message);
        }
        lookFloor();
      },
      { id: 'flsend', class: 'main danger', icon: 'shield-ban' },
    ),
    d = modal(
      'floorpop',
      '진짜 이용자의 낮은 판을 막는다',
      h(
        'div',
        {},
        h(
          'dl',
          { class: 'pairs' },
          ...line('막는 곳', r.host),
          ...line('막을 판', under(r.min)),
          ...line('지금 배포', `땅 ${r.now}`),
          ...line('막히는 것', people(t.hit)),
          ...line('그대로', people(t.rest)),
          ...(t.deaf ? line('못 막는 것', `${people(t.deaf)} (땅 ${HEARS - 1}까지의 옛 판)`) : []),
          ...(r.was ? line('지금 막는 것', `${under(r.was)}. 이것으로 바뀐다`) : []),
        ),
        h(
          'ul',
          { class: 'alstory' },
          [
            '로그인판에만 닿는다. 공유판은 막지 않는다.',
            '막히는 화면에는 까닭과 남은 시간이 뜬다. 닫을 수 없다.',
            '15~35초 뒤 마을을 저장하고 새 판으로 연다. 놀이 중이면 3분까지 기다린다.',
            '저장하지 못하면 새로 열지 않는다.',
            '풀 때까지 계속 막는다.',
          ].map((x) => h('li', {}, x)),
        ),
        h(
          'div',
          { class: 'row' },
          btn('그만두기', () => d.close()),
          yes,
        ),
      ),
    );
}
