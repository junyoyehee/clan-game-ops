// 운영팀과의 대화, 그리고 「운영팀」 화면을 한데 묶는다
import { setupAgents } from './agents-set.js';
import { drawBelow } from './calendar.js';
import { $, api, btn, h, say } from './dom.js';
import { ENGINE, drawFlow, hue, mate, openFlow, team } from './flow.js';
import { drawSide } from './flow-side.js';
import { nameOf, onTime } from './flow-time.js';
import { S } from './store.js';

let waiting = false;
/** 소식이 몰려와도 한 화면에 한 번만 그린다 */
export function drawTeam() {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    drawNow();
  });
}
function drawNow() {
  if (!team().length) return; // 서버 없이 여는 GM 판에는 운영팀이 없다
  if (!mate(S.to)) S.to = team()[0].id;
  if (S.tab === 'team') {
    drawFlow();
    drawSide();
    drawBelow();
  } else $('flowfoot').hidden = true;
  drawTalk();
}
function drawTalk() {
  const a = mate(S.to),
    e = S.team.engines?.[a.engine],
    sick = e && !e.version,
    talk = $('talk'),
    near = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60;
  talk.replaceChildren(
    ...[
      sick
        ? h(
            'div',
            { class: 'box', id: 'noengine' },
            h(
              'p',
              {},
              `이 컴퓨터에서 ${ENGINE[a.engine]}를 찾지 못했다. 깔고 로그인하면 여기서 이야기할 수 있다. GM 판은 그대로 쓸 수 있다.`,
            ),
            btn('에이전트 설정', () => setupAgents()),
          )
        : null,
      !sick && !S.team.chat.length
        ? h('p', { class: 'dim' }, '하고 싶은 일을 말하면 담당이 시험 마을에서 바로 보여 준다.')
        : null,
      ...S.team.chat.map((m) =>
        m.from === 'person'
          ? h('p', { class: 'me' }, m.text)
          : h(
              'p',
              { class: (m.to ? 'pass ' : '') + (m.bad ? 'bad' : ''), style: `--hue:${hue(m.from)}` },
              h('b', {}, m.to ? `${nameOf(m.from)} → ${nameOf(m.to)}` : nameOf(m.from)),
              m.text,
            ),
      ),
      ...Object.entries(S.live)
        .filter(([, x]) => x.text)
        .map(([id, x]) => h('p', { class: 'live', style: `--hue:${hue(id)}` }, h('b', {}, nameOf(id)), x.text)),
    ].filter(Boolean),
  );
  if (near) talk.scrollTop = 1e6;
  const names = JSON.stringify(team().map((a) => [a.id, a.name]));
  if ($('to').dataset.key !== names) {
    $('to').dataset.key = names;
    $('to').replaceChildren(...team().map((a) => h('option', { value: a.id }, a.name)));
  }
  $('to').value = S.to;
  $('stop').hidden = !S.team.working;
  $('sendtext').disabled = S.team.working || !!sick;
}
const choose = (id) => {
  S.to = id;
  drawTeam();
};
export const startFlow = (hide) => {
  openFlow({ choose, setup: () => setupAgents(), hide });
  onTime(drawTeam);
};
$('to').onchange = () => choose($('to').value);
$('form').onsubmit = async (e) => {
  e.preventDefault();
  const t = $('text').value.trim();
  if (!t || S.team.working) return;
  S.at = null; // 새 부탁은 실시간으로 본다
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
// 일하는 동안에는 걸린 시간이 흐른다
setInterval(() => S.team.working && S.at === null && !document.hidden && drawTeam(), 1000);
