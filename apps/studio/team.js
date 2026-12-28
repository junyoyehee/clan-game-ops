// 운영팀 탭과 대화
import { TEAM, TOOLS, stateOf } from '/agents.mjs';
import { drawBelow } from './calendar.js';
import { $, api, btn, h, say } from './dom.js';
import { AGENT, icon } from './icons.js';
import { setPanel } from './panels.js';
import { S } from './store.js';

const SPOT = { lead: [0, 160], event: [400, 0], balance: [400, 160], news: [400, 320] },
  STATE = { idle: '쉬는 중', working: '일하는 중', waiting: '허락 기다림', done: '끝', failed: '못 함' };
const STATEPIC = { idle: 'moon', working: 'loader', waiting: 'hand', done: 'circle-check', failed: 'circle-x' };
export function drawTeam() {
  const s = stateOf(S.team.events),
    line = (id) => {
      const [x, y] = SPOT[id];
      return `M260 215C330 215 330 ${y + 55} ${x} ${y + 55}`;
    };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const id of ['event', 'balance', 'news']) {
    const p = document.createElementNS(svg.namespaceURI, 'path');
    p.setAttribute('d', line(id));
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'var(--edge)');
    p.setAttribute('stroke-width', 2);
    svg.append(p);
  }
  $('teamtab').replaceChildren(
    h(
      'div',
      { id: 'nodes' },
      svg,
      TEAM.map((a) => {
        const x = s[a.id] ?? { state: 'idle' };
        return btn(
          '',
          () => {
            S.to = a.id;
            setPanel(S.panel);
            drawTeam();
          },
          {
            class: 'node',
            'data-agent': a.id,
            'aria-pressed': String(S.to === a.id),
            style: `left:${SPOT[a.id][0]}px;top:${SPOT[a.id][1]}px`,
          },
        );
      }),
    ),
  );
  for (const a of TEAM) {
    const x = s[a.id] ?? { state: 'idle' };
    document
      .querySelector(`[data-agent=${a.id}]`)
      .append(
        h('strong', { class: 'c-' + a.id }, icon(AGENT[a.id]), a.name, h('small', {}, 'Claude')),
        h('span', {}, x.task ?? a.job),
        h(
          'span',
          { class: x.state },
          icon(STATEPIC[x.state]),
          STATE[x.state] + (x.tool ? ` · ${TOOLS[x.tool].name}` : ''),
        ),
      );
  }
  const near = $('talk').scrollHeight - $('talk').scrollTop - $('talk').clientHeight < 60,
    note = S.team.engine
      ? null
      : h(
          'p',
          { class: 'dim', id: 'noengine' },
          '이 컴퓨터에서 Claude Code를 찾지 못했다. 설치하고 로그인한 뒤 작업대를 다시 켜면 여기서 이야기할 수 있다. GM 판은 그대로 쓸 수 있다.',
        );
  const hint =
    !note && !S.team.chat.length
      ? h('p', { class: 'dim' }, '하고 싶은 일을 말하면 담당이 시험 마을에서 바로 보여 준다.')
      : null;
  $('talk').replaceChildren(
    ...[
      note,
      hint,
      ...S.team.chat.map((m) =>
        m.from === 'person'
          ? h('p', { class: 'me' }, m.text)
          : h('p', { class: m.bad ? 'bad' : '' }, h('b', {}, TEAM.find((a) => a.id === m.from)?.name ?? ''), m.text),
      ),
    ].filter(Boolean),
  );
  if (near) $('talk').scrollTop = 1e6;
  $('to').value = S.to;
  $('stop').hidden = !S.team.working;
  $('sendtext').disabled = S.team.working || !S.team.engine;
  if (S.tab === 'team') drawBelow();
}
$('to').append(...TEAM.map((a) => h('option', { value: a.id }, a.name)));
$('to').onchange = () => {
  S.to = $('to').value;
  if (S.tab === 'team') setPanel(S.panel);
  drawTeam();
};
$('form').onsubmit = async (e) => {
  e.preventDefault();
  const t = $('text').value.trim();
  if (!t || S.team.working) return;
  try {
    await api('/api/say', { to: S.to, text: t });
    $('text').value = '';
  } catch (x) {
    say(x.message);
  }
};
$('text').onkeydown = (e) => {
  if (e.code === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) $('form').requestSubmit();
};
$('stop').onclick = () => api('/api/stop', {}).catch((e) => say(e.message));
