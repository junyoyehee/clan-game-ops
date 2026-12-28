// 「운영팀」의 오른쪽 판: 현황, 알림, 활동
import { TOOLS } from '/agents.mjs';
import { setupAgents } from './agents-set.js';
import { $, btn, fold, h } from './dom.js';
import { ENGINE, STATE, clock, face, hue, mate, span, states, team, thousand } from './flow.js';
import { nameOf } from './flow-time.js';
import { badge, icon } from './icons.js';
import { S } from './store.js';

let tab = 'now',
  only = false; // 고른 담당의 활동만
const until = () => S.team.events.filter((e) => e.at <= clock());
const time = (t) => new Date(t).toTimeString().slice(0, 8);
const no = (e) => e.type === 'failed' || (e.type === 'back' && !e.ok);
function sick() {
  // 엔진에 손볼 것이 있으면 알린다
  return [...new Set(team().map((a) => a.engine))].flatMap((k) => {
    const e = S.team.engines?.[k];
    if (!e) return [];
    if (!e.version) return [`${ENGINE[k]}를 이 컴퓨터에서 찾지 못했다`];
    return e.login && !e.login.ok ? [`${ENGINE[k]}에 로그인하지 않았다`] : [];
  });
}
const tile = (n, name, tone, pic) =>
  h('div', { class: `tile ${tone}` }, icon(pic), h('b', {}, String(n)), h('span', {}, name));
function now() {
  const st = Object.values(states()),
    l = until(),
    n = (f) => l.filter(f).length,
    a = mate(S.to) ?? team()[0],
    s = states()[a.id];
  const has = a.tools.filter((t) => !TOOLS[t].soon),
    soon = a.tools.filter((t) => TOOLS[t].soon);
  return [
    h(
      'div',
      { class: 'tiles' },
      tile(st.filter((s) => s.state === 'working').length, '일하는 중', 'good', 'loader'),
      tile(
        n((e) => e.type === 'finished'),
        '끝낸 일',
        'info',
        'circle-check',
      ),
      tile(
        n((e) => e.type === 'failed'),
        '못 한 일',
        'bad',
        'circle-x',
      ),
      tile(
        n((e) => e.type === 'call'),
        '부른 도구',
        '',
        'wrench',
      ),
      tile(
        n((e) => e.type === 'handed'),
        '맡긴 일',
        '',
        'arrow-right-left',
      ),
      tile(thousand(st.reduce((x, s) => x + s.in + s.out, 0)), '쓴 양(토큰)', '', 'gauge'),
    ),
    h(
      'div',
      { class: 'who', style: `--hue:${hue(a.id)}` },
      h('h2', {}, icon(face(a.id)), a.name),
      btn('고치기', () => setupAgents(a.id), { id: 'agentedit' }),
    ),
    h(
      'p',
      { class: 'badges' },
      badge(ENGINE[a.engine], 'info', 'bot'),
      a.model ? badge(a.model, '') : null,
      s
        ? badge(STATE[s.state][0], { working: 'good', failed: 'bad', done: 'info' }[s.state] ?? '', STATE[s.state][1])
        : null,
    ),
    h('p', {}, a.job),
    s?.task
      ? h(
          'div',
          { class: 'box' },
          h('b', {}, '맡은 일'),
          h('p', {}, s.task),
          s.why ? h('p', { class: 'bad' }, s.why) : null,
          h('small', { class: 'dim' }, span((s.until ?? clock()) - s.since)),
        )
      : null,
    h('h3', {}, '쓸 수 있는 도구'),
    h(
      'p',
      { class: 'badges' },
      has.map((t) => badge(TOOLS[t].name, 'good', 'check')),
    ),
    soon.length
      ? fold(
          '아직 만들지 않은 도구',
          h(
            'p',
            { class: 'badges' },
            soon.map((t) => badge(TOOLS[t].name, TOOLS[t].ask ? 'warn' : '', TOOLS[t].ask ? 'hand' : 'circle-dashed')),
          ),
        )
      : null,
  ];
}
function alerts() {
  const bad = until().filter(no).reverse(),
    s = sick();
  return [
    s.map((t) =>
      h(
        'div',
        { class: 'act bad' },
        icon('triangle-alert'),
        h('p', {}, t),
        btn('에이전트 설정', () => setupAgents()),
      ),
    ),
    bad.map((e) =>
      h(
        'div',
        { class: 'act bad', style: `--hue:${hue(e.agent)}` },
        icon('circle-x'),
        h('p', {}, h('b', {}, nameOf(e.agent)), e.why ?? e.text),
        h('time', {}, time(e.at)),
      ),
    ),
    s.length || bad.length ? null : h('div', { class: 'empty' }, icon('circle-check'), '살펴볼 것이 없다'),
  ].flat();
}
function acts() {
  const back = new Map(S.team.events.filter((e) => e.type === 'back').map((e) => [e.call, e])),
    l = until().filter(
      (e) =>
        (!only || e.agent === S.to) && ['started', 'said', 'call', 'handed', 'failed', 'finished'].includes(e.type),
    );
  const row = (e, pic, ...kids) =>
    h(
      'div',
      { class: `act${e.type === 'failed' ? ' bad' : ''}`, style: `--hue:${hue(e.agent)}` },
      icon(pic),
      h('div', {}, h('b', {}, nameOf(e.agent)), ...kids),
      h('time', {}, time(e.at)),
    );
  const show = {
    started: (e) => row(e, 'play', h('p', {}, e.task)),
    said: (e) => row(e, 'message-square', h('p', {}, e.text)),
    handed: (e) => row(e, 'arrow-right-left', h('p', {}, `${nameOf(e.to)}에게 맡겼다: ${e.task}`)),
    finished: (e) => row(e, 'circle-check', h('p', { class: 'dim' }, '끝냈다')),
    failed: (e) => row(e, 'circle-x', h('p', {}, e.why)),
    call: (e) => {
      const b = back.get(e.call),
        done = b && b.at <= clock();
      return row(
        e,
        'wrench',
        h(
          'details',
          { 'data-call': e.call },
          h(
            'summary',
            {},
            TOOLS[e.tool].name,
            ' ',
            done ? badge(b.ok ? `${b.ms}ms` : '거절', b.ok ? 'good' : 'bad') : badge('기다림', 'warn'),
          ),
          h('small', {}, `${e.name} ${e.args}`),
          done ? h('small', {}, `답: ${b.text}`) : null,
        ),
      );
    },
  };
  return [
    h(
      'label',
      { class: 'only' },
      h('input', { type: 'checkbox', checked: only, onchange: (e) => ((only = e.target.checked), drawSide()) }),
      `${mate(S.to)?.name ?? ''}의 활동만`,
    ),
    l.length
      ? null
      : h('div', { class: 'empty' }, icon('message-square'), '아래 대화로 부탁하면 하는 일이 여기에 차례로 쌓인다'),
    ...l.slice(-250).map((e) => show[e.type](e)),
    ...(S.at === null
      ? Object.entries(S.live).map(([id, x]) =>
          h(
            'div',
            { class: 'act live', style: `--hue:${hue(id)}` },
            icon('loader'),
            h(
              'div',
              {},
              h('b', {}, nameOf(id)),
              x.think ? h('p', { class: 'dim' }, x.think.slice(-400)) : null,
              x.text ? h('p', {}, x.text) : null,
            ),
          ),
        )
      : []),
  ];
}
export function sidePanel() {
  return [h('div', { class: 'subtabs', role: 'tablist', id: 'sidetabs' }), h('div', { id: 'sidebody' })];
}
export function drawSide() {
  const b = $('sidebody');
  if (!b) return;
  const bad = until().filter(no).length + sick().length,
    open = new Set([...b.querySelectorAll('details[data-call][open]')].map((d) => d.dataset.call)),
    p = $('panel'),
    near = p.scrollHeight - p.scrollTop - p.clientHeight < 60;
  $('sidetabs').replaceChildren(
    ...[
      ['now', '현황', 'gauge'],
      ['bad', '알림', 'bell'],
      ['act', '활동', 'activity'],
    ].map(([k, name, pic]) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          'data-side': k,
          'aria-selected': String(tab === k),
          onclick: () => {
            tab = k;
            drawSide();
            p.scrollTop = k === 'act' ? 1e6 : 0;
          },
        },
        icon(pic),
        name,
        k === 'bad' && bad ? h('span', { class: 'badge bad' }, String(bad)) : null,
      ),
    ),
  );
  b.replaceChildren(...{ now, bad: alerts, act: acts }[tab]().filter(Boolean));
  b.querySelectorAll('details[data-call]').forEach((d) => (d.open = open.has(d.dataset.call)));
  if (tab === 'act' && near) p.scrollTop = 1e6;
}
