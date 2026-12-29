// 「알림」 판: 켜 둔 게임 위에 뜨는 창과 저장한 뒤 새로 열기. 시험 마을에서 먼저 보고, 앉은 사람이 두 번 눌러야 나간다. 담당에게는 이 길이 없다
import { FORMS, MODES, STAYS, fitOf, refuseCall, saySeconds, story, wild } from '/calls.mjs';
import { $, api, btn, field, h, koOnly, modal, options, say } from './dom.js';
import { run } from './game.js';
import { drawFloor, floorRead, lookFloor, onFloor } from './floor.js';
import { badge, icon } from './icons.js';
import { linkBtn } from './life.js';
import { S } from './store.js';

const PIC = { force: 'refresh-cw', ask: 'message-square', tell: 'bell' },
  WAITS = [30, 60, 120, 300, 600];
const now = { ...FORMS.fix.call, stay: FORMS.fix.stay };
let part = 'call'; // 보고 있는 쪽: 급한 창이나 낮은 판 막기
let real = { live: null, list: [], why: '' }, // 진짜 게임에 나가 있는 것과 이력
  known = false,
  busy = false,
  paint = () => {},
  show = () => {};
export const calling = {
  get: () => now,
  put: (x) => {
    Object.assign(now, x);
    paint();
  },
};
const post = (what, x = {}) => api('/api/service/call-' + what, x),
  when = (t) =>
    new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
  kindBadge = (c) => badge(MODES[c.mode].name, c.mode === 'force' ? 'warn' : 'info', PIC[c.mode]);
// 나가 있는 동안에는 어느 화면에서도 보인다. 켜 둔 것을 잊지 않게 한다
function chip() {
  const b = $('oncall'),
    c = real.live;
  b.hidden = !c;
  if (c) {
    b.replaceChildren(icon('bell'), '알림 나가는 중');
    b.setAttribute('aria-label', `급한 알림 「${c.title}」이 나가는 중이다. 눌러서 보거나 거둔다`);
  }
}
export async function lookCalls() {
  if (!S.st?.service?.on) return;
  try {
    real = await post('list');
    known = true;
  } catch (e) {
    real = { ...real, why: e.message }; // 못 읽었다고 나가 있던 것이 사라진 것은 아니다
  }
  chip();
  drawRead();
  drawReal();
}
// 진짜 게임에서 읽히는지. 읽기만 하므로 이것만 보고도 이어졌는지 안다
function drawRead() {
  const e = $('alread');
  if (!e) return;
  const f = floorRead(),
    seen = known || !!real.why,
    one = (t, ok) => badge(`${t} ${ok ? '읽힘' : '못 읽음'}`, ok ? 'good' : 'bad', ok ? 'check' : 'x');
  e.hidden = !S.st.service?.on;
  if (e.hidden) return;
  e.replaceChildren(
    h('small', { class: 'dim' }, `진짜 게임 (${S.st.service.host})`),
    h(
      'div',
      { class: 'badges' },
      ...(seen ? [one('급한 창', known && !real.why)] : []),
      ...(f ? [one('막는 판', f.min), one('켜 둔 화면', f.lands)] : []),
      !seen && !f ? '읽는 중이다…' : '',
    ),
    f
      ? h(
          'small',
          { class: 'dim' },
          `${new Date(f.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}에 읽기만 했다. 누르기 전에는 아무것도 나가지 않는다.`,
        )
      : '',
  );
}
export function startCalls(open) {
  onFloor(drawRead);
  show = open;
  $('oncall').onclick = () => show();
  lookCalls();
  setInterval(() => {
    const here = S.panel === 'call' && S.tab === 'game';
    if (real.live || here) lookCalls();
    if (here) lookFloor();
  }, 60000);
}
async function hold(f) {
  if (busy) return;
  busy = true;
  drawReal();
  try {
    await f();
  } catch (e) {
    say(e.message);
  }
  busy = false;
  drawReal();
}
const revoke = (c) =>
  hold(async () => {
    try {
      await post('revoke', { id: c.id });
      say('거두었다. 떠 있던 창도 1분쯤 안에 닫힌다');
    } finally {
      await lookCalls();
    }
  });
const state = (c) =>
  c.id === real.live?.id
    ? badge('나가는 중', 'good', 'radio')
    : c.revoked
      ? badge('거두었다', 'dim')
      : badge('끝났다', 'dim');
const card = (c) =>
  h(
    'li',
    { class: 'box' },
    h(
      'div',
      { class: 'badges' },
      state(c),
      kindBadge(c),
      c.old ? null : badge('모두에게', 'dim'),
      c.ai ? badge('AI가 보냄', 'info', 'bot') : null,
    ),
    h('b', {}, c.title),
    h('p', {}, c.text),
    h(
      'small',
      { class: 'dim' },
      [c.at && when(c.at), c.by, c.revoked ? `${when(c.revoked)}에 거둠` : c.until && `${when(c.until)}까지`]
        .filter(Boolean)
        .join(' · '),
    ),
    c.id === real.live?.id ? btn('거두기', () => revoke(c), { id: 'alrevoke', class: 'main', disabled: busy }) : null,
  );
function drawReal() {
  const e = $('alreal');
  if (!e) return;
  $('allive').replaceChildren(...(real.live ? [card(real.live)] : [])); // 거두기가 늘 맨 위에 보인다
  const on = S.st.service?.on,
    old = real.list.filter((c) => c.id !== real.live?.id);
  e.replaceChildren(
    h('h3', {}, '진짜 게임'),
    ...(!on
      ? [
          h('p', { class: 'dim' }, S.st.page ? '여기서는 시험 마을에서 보기만 된다.' : `${S.st.service?.why ?? ''}.`),
          linkBtn() ?? '',
        ]
      : [
          real.why ? h('p', { role: 'alert', class: 'alwhy' }, real.why) : '',
          real.live
            ? h('p', { class: 'dim' }, `「${real.live.title}」이 나가 있다. 새로 보내면 앞의 것은 거두어진다.`)
            : known
              ? h('p', { class: 'dim' }, '지금 나가 있는 알림이 없다.')
              : real.why
                ? ''
                : h('p', { class: 'dim' }, '읽는 중이다…'),
          btn('보내기 전에 보기', () => hold(before), {
            id: 'already',
            class: 'main',
            disabled: busy || !known || !!refuseCall(now, S.callKit),
          }),
          old.length ? h('h3', {}, '지난 알림') : '',
          old.length ? h('ul', { id: 'alpast' }, old.slice(0, 10).map(card)) : '',
        ]),
  );
}
/** 굳힌 한 장을 보이고 사람이 누르기를 기다린다 */
async function before() {
  const { stay, ...call } = now,
    r = await post('ready', { call, stay }),
    risky = wild(r.doc);
  let sure = !risky;
  $('callpop')?.remove();
  const yes = btn(
    risky ? '모두 새로 열게 하기' : '이용자에게 보내기',
    async () => {
      if (!sure) {
        sure = true;
        yes.replaceChildren(icon('triangle-alert'), '정말 모두 새로 열게 한다');
        return;
      }
      yes.disabled = true;
      try {
        const x = await post('send', { id: r.id, sure: true });
        if (x.sent) {
          d.close();
          say('보냈다. 1분쯤 안에 뜬다');
        } else {
          say(x.why);
          yes.disabled = false;
        }
      } catch (e) {
        say(e.message);
      }
      lookCalls();
    },
    { id: 'alsend', class: `main${risky ? ' danger' : ''}`, icon: 'send' },
  );
  const line = (a, b) => [h('dt', {}, a), h('dd', {}, b)],
    d = modal(
      'callpop',
      '진짜 이용자에게 보낸다',
      h(
        'div',
        {},
        h('div', { class: 'box alcard' }, h('b', {}, r.doc.title), h('p', {}, r.doc.text)),
        h(
          'dl',
          { class: 'pairs' },
          ...line('보내는 곳', r.host),
          ...line('받는 화면', r.doc.old ? '옛 판을 켜 둔 화면만' : '켜 둔 모든 화면'),
          ...line('하는 일', MODES[r.doc.mode].name),
          ...(r.doc.wait ? line('남은 시간', saySeconds(r.doc.wait)) : []),
          ...line('끝나는 때', when(r.until)),
        ),
        h(
          'ul',
          { class: 'alstory' },
          story(r.doc).map((t) => h('li', {}, t)),
        ),
        risky
          ? h(
              'p',
              { class: 'aldanger', role: 'alert' },
              '새 판을 쓰는 사람까지 모두 게임이 새로 열린다. 새 판 때문이라면 「옛 판에만」을 켠다.',
            )
          : null,
        r.again
          ? h(
              'p',
              { class: 'aldanger', role: 'alert' },
              `${when(r.again)}에도 새로 열게 했다. 짧은 사이에 또 열리면 이용자가 놀란다.`,
            )
          : null,
        r.live
          ? h(
              'p',
              { class: 'alwhy' },
              `지금 나가 있는 「${r.live.title}」은 거두어지고 이것으로 바뀐다.${r.live.by ? ` 보낸 곳: ${r.live.by}` : ''}`,
            )
          : null,
        h(
          'div',
          { class: 'row' },
          btn('그만두기', () => d.close()),
          yes,
        ),
      ),
    );
}
export function callPanel() {
  const parts = () =>
    [
      ['call', '급한 창'],
      ['floor', '낮은 판 막기'],
    ].map(([k, t]) =>
      btn(
        t,
        () => {
          part = k;
          paint();
        },
        { 'data-part': k, 'aria-pressed': part === k },
      ),
    );
  const tabs = h('div', { class: 'chips', id: 'alparts' }),
    box = h('div', { id: 'albox' }),
    fit = fitOf(S.callKit);
  const check = () => {
    const no = refuseCall(now, S.callKit);
    $('alcount').textContent =
      `제목 ${[...now.title.trim()].length}/${fit.title}자 · 글 ${[...now.text.trim()].length}/${fit.text}자`;
    $('alwhy').textContent = no && (now.title || now.text) ? no : '';
    $('alshow').disabled = !!no || !S.callKit;
    if ($('already')) $('already').disabled = busy || !known || !!no;
  };
  const type = (k) => (e) => {
    now[k] = e.target.value;
    check();
  };
  paint = () => {
    if (!box.isConnected) return;
    tabs.replaceChildren(...parts());
    if (part === 'floor') {
      box.replaceChildren(h('div', { id: 'flbox' }));
      return drawFloor();
    }
    box.replaceChildren(
      h('ul', { id: 'allive' }),
      h(
        'div',
        { class: 'chips' },
        Object.entries(FORMS).map(([k, f]) =>
          btn(
            f.name,
            () => {
              Object.assign(now, f.call, { stay: f.stay });
              paint();
            },
            { 'data-form': k, icon: PIC[f.call.mode] },
          ),
        ),
      ),
      field(
        '제목',
        h('input', {
          id: 'altitle',
          value: now.title,
          maxLength: fit.title,
          placeholder: '점검을 마쳤다',
          oninput: type('title'),
        }),
      ),
      field(
        '글',
        h('textarea', {
          id: 'altext',
          value: now.text,
          maxLength: fit.text,
          rows: 3,
          placeholder: '무슨 일인지, 마을은 괜찮은지 먼저 적는다',
          oninput: type('text'),
        }),
      ),
      h('small', { id: 'alcount', class: 'dim' }),
      koOnly(' 그 언어로 된 안내문이 위에 먼저 나온다.'),
      h('small', { id: 'alwhy', role: 'status' }),
      field(
        '하는 일',
        h(
          'select',
          {
            id: 'almode',
            onchange: (e) => {
              now.mode = e.target.value;
              paint();
            },
          },
          options(Object.fromEntries(Object.entries(MODES).map(([k, m]) => [k, m.name])), now.mode),
        ),
      ),
      h('p', { class: 'dim' }, MODES[now.mode].say),
      now.mode === 'tell'
        ? ''
        : h('p', { class: 'dim' }, '창에는 「마을은 먼저 저장한다. 하던 데서 이어진다」가 저절로 붙는다.'),
      now.mode === 'force'
        ? field(
            '새로 열기까지',
            h(
              'select',
              { id: 'alwait', onchange: (e) => (now.wait = +e.target.value) },
              options(Object.fromEntries(WAITS.map((n) => [n, saySeconds(n)])), String(now.wait)),
            ),
          )
        : '',
      field(
        '띄워 두기',
        h('select', { id: 'alstay', onchange: (e) => (now.stay = +e.target.value) }, options(STAYS, String(now.stay))),
      ),
      h(
        'label',
        { class: 'alold' },
        h('input', {
          id: 'alold',
          type: 'checkbox',
          checked: now.old,
          onchange: (e) => {
            now.old = e.target.checked;
            paint();
          },
        }),
        h('span', {}, '옛 판에만', h('small', { class: 'dim' }, '새 판으로 이미 바꾼 사람에게는 뜨지 않는다')),
      ),
      wild(now) ? h('p', { class: 'aldanger', role: 'alert' }, '새 판을 쓰는 사람까지 모두 게임이 새로 열린다.') : '',
      btn(
        '시험 마을에서 보기',
        () => {
          const { stay, ...call } = now;
          run(
            { type: 'call', call },
            '시험 마을에 띄웠다. 하던 일이 있으면 끝난 뒤에 뜨고, 여기서는 새로 열리지 않는다',
          );
        },
        { id: 'alshow' },
      ),
      S.callKit ? '' : h('p', { class: 'dim' }, '이 판의 게임에는 이 창이 아직 없다. 새 게임을 받으면 볼 수 있다.'),
      h('div', { id: 'alreal' }),
    );
    check();
    drawReal();
  };
  queueMicrotask(() => {
    paint();
    drawRead();
    lookCalls();
    lookFloor();
  });
  return [
    h('h2', {}, '알림'),
    h('div', { id: 'fllive' }),
    h('div', { id: 'alread', class: 'box', hidden: true }),
    tabs,
    box,
  ];
}
