// 에이전트 설정: 어느 엔진을 쓰는지, 그 홈 폴더, 로그인, 팀의 구성. 사람만 고친다
import { TOOLS } from '/agents.mjs';
import { $, api, btn, field, h, modal, options, say } from './dom.js';
import { ENGINE, face, hue, teamPast } from './flow.js';
import { badge, icon } from './icons.js';
import { S } from './store.js';
import { drawTeam } from './team.js';

let now = null, // 고치는 중인 설정
  own = {}, // 따로 쓸 때의 처음 폴더
  shown = 'lead',
  busy = {};
let turn = 0; // 창을 열 때마다 새로 센다
export const agentDraft = {
  key: () => String(turn),
  get: () => now,
  put: (x) => {
    now = x;
    draw();
  },
};
/** 적용한 설정을 통째로 다시 적는다 */
const apply = async (x) => {
  const { settings } = await api('/api/agents', x);
  S.team.team = settings.team;
  drawTeam();
};
const GET = {
  claude: 'irm https://claude.ai/install.ps1 | iex',
  codex: 'irm https://chatgpt.com/codex/install.ps1 | iex',
};
const draw = () => {
  const at = document.activeElement?.id, // 글을 쓰던 칸을 잃지 않는다
    p = document.activeElement?.selectionStart;
  $('agentbox')?.replaceChildren(...body());
  if (!at || !$('agentbox').contains($(at))) return;
  $(at).focus();
  if (p !== undefined && p !== null) $(at).setSelectionRange?.(p, p);
};
async function look(k) {
  busy[k] = true;
  draw();
  try {
    const x = await api('/api/agents/look', { engine: k });
    S.team.engines = { ...S.team.engines, [k]: x };
  } catch (e) {
    say(e.message);
  }
  busy[k] = false;
  draw();
}
async function save() {
  const { settings } = await api('/api/agents', now);
  now = structuredClone(settings);
  S.team.team = settings.team;
}
const tried = (f) => async () => {
  try {
    await f();
  } catch (e) {
    say(e.message);
  }
};
function engineCard(k) {
  const e = S.team.engines?.[k] ?? {},
    c = now[k],
    login = tried(async () => {
      await save(); // 고른 폴더에 로그인하도록 먼저 적는다
      const x = await api('/api/agents/login', { engine: k });
      say(x.type ? `터미널에 이렇게 친다: ${x.type}` : '로그인 창을 열었다. 끝나면 「다시 살피기」를 누른다');
    });
  const way = (v, name, why) =>
    h(
      'label',
      { class: 'way' },
      h('input', {
        type: 'radio',
        name: 'home-' + k,
        value: v,
        checked: c.home === v,
        onchange: () => {
          c.home = v;
          draw();
        },
      }),
      h('span', {}, h('b', {}, name), h('small', {}, why)),
    );
  return h(
    'section',
    { class: 'engine', 'data-engine': k },
    h('h3', {}, icon('bot'), ENGINE[k]),
    h(
      'p',
      { class: 'badges' },
      busy[k]
        ? badge('살피는 중', '', 'loader')
        : [
            e.version
              ? badge(`깔림 ${/[\d.]+/.exec(e.version)?.[0] ?? ''}`, 'good', 'check')
              : badge('깔리지 않음', 'bad', 'circle-x'),
            !e.version
              ? null
              : !e.login
                ? badge('로그인을 확인하지 못함', 'warn', 'triangle-alert')
                : e.login.ok
                  ? badge(`로그인됨${e.login.plan ? ` · ${e.login.plan}` : ''}`, 'good', 'user-check')
                  : badge('로그인해야 함', 'warn', 'log-in'),
          ],
    ),
    e.why ? h('p', { class: 'dim' }, e.why) : null,
    !busy[k] && !e.version
      ? h('p', { class: 'dim' }, 'PowerShell에 이것을 붙여 넣어 깐다', h('code', {}, GET[k]))
      : null,
    h('h4', {}, '홈 폴더 (로그인과 기록이 들어 있는 곳)'),
    way('desktop', '데스크톱과 같이 쓰기', '이미 로그인해 둔 것을 그대로 쓴다. 대화 기록도 그곳에 남는다'),
    way('own', '따로 쓰기', '이 도구만의 폴더를 둔다. 거기서 한 번 더 로그인한다. 다른 계정을 쓸 때 고른다'),
    c.home === 'own'
      ? field(
          '둘 폴더 (비우면 아래에 적힌 곳)',
          h('input', {
            value: c.dir,
            placeholder: own[k],
            spellcheck: false,
            'data-dir': k,
            oninput: (v) => (c.dir = v.target.value.trim()),
          }),
        )
      : null,
    h(
      'div',
      { class: 'row' },
      btn('로그인 창 열기', login, { icon: 'log-in', disabled: !e.version, 'data-login': k }),
      btn('다시 살피기', () => look(k), { icon: 'refresh-cw', disabled: busy[k] }),
    ),
  );
}
function agentForm(a) {
  const models = S.team.engines?.[a.engine]?.models ?? [],
    m = models.find((x) => x.id === a.model),
    efforts = (m ?? models[0])?.efforts ?? [],
    known = !a.model || m;
  const put = (k) => (e) => {
    a[k] = e.target.value;
    if (k !== 'engine' && k !== 'model') return;
    if (k === 'engine') a.model = '';
    a.effort = '';
    draw();
  };
  return h(
    'div',
    { class: 'aform' },
    field('이름', h('input', { value: a.name, maxLength: 20, id: 'aname', oninput: put('name') })),
    field('맡은 일', h('textarea', { rows: 2, maxLength: 500, id: 'ajob', value: a.job, oninput: put('job') })),
    h(
      'div',
      { class: 'three' },
      field('엔진', h('select', { id: 'aengine', onchange: put('engine') }, options(ENGINE, a.engine))),
      field(
        '모델',
        h(
          'select',
          { id: 'amodel', onchange: put('model') },
          options(
            {
              '': '엔진이 고른 것',
              ...(known ? {} : { [a.model]: a.model }),
              ...Object.fromEntries(models.map((x) => [x.id, x.name])),
            },
            a.model ?? '',
          ),
        ),
      ),
      field(
        '생각 깊이',
        h(
          'select',
          { id: 'aeffort', onchange: put('effort') },
          options({ '': '엔진이 고른 것', ...Object.fromEntries(efforts.map((x) => [x, x])) }, a.effort ?? ''),
        ),
      ),
    ),
    h('h4', {}, '쓸 수 있는 도구'),
    h(
      'div',
      { class: 'atools' },
      Object.entries(TOOLS).map(([k, t]) =>
        h(
          'label',
          { class: t.soon ? 'dim' : '' },
          h('input', {
            type: 'checkbox',
            value: k,
            disabled: !!t.soon,
            checked: a.tools.includes(k) && !t.soon,
            onchange: (e) => {
              a.tools = e.target.checked ? [...a.tools, k] : a.tools.filter((x) => x !== k);
            },
          }),
          t.name + (t.soon ? ' (아직 없다)' : ''),
        ),
      ),
    ),
    a.id === 'lead'
      ? null
      : btn(
          '이 담당 빼기',
          () => {
            now.team = now.team.filter((x) => x !== a);
            shown = 'lead';
            draw();
          },
          { class: 'warn', id: 'adrop', icon: 'trash-2' },
        ),
  );
}
function body() {
  const a = now.team.find((x) => x.id === shown) ?? now.team[0],
    all = (k) => () => {
      now.engine = k;
      for (const x of now.team) if (x.engine !== k) Object.assign(x, { engine: k, model: '', effort: '' });
      draw();
    };
  return [
    h(
      'p',
      { class: 'dim' },
      '이 컴퓨터에 깔린 프로그램을 그대로 켠다. 로그인은 그 프로그램의 창에서 하고, 운영툴은 로그인 정보를 읽거나 저장하지 않는다.',
    ),
    h('div', { class: 'engines' }, engineCard('claude'), engineCard('codex')),
    h(
      'div',
      { class: 'phead' },
      h('h3', {}, icon('users'), '팀의 구성'),
      btn('모두 Claude로', all('claude'), { icon: null, 'data-all': 'claude' }),
      btn('모두 Codex로', all('codex'), { icon: null, 'data-all': 'codex' }),
    ),
    h(
      'div',
      { class: 'teamset' },
      h(
        'div',
        { class: 'mates' },
        now.team.map((x) =>
          h(
            'button',
            {
              type: 'button',
              'data-mate': x.id,
              style: `--hue:${hue(x.id)}`,
              'aria-pressed': String(x === a),
              onclick: () => {
                shown = x.id;
                draw();
              },
            },
            icon(face(x.id)),
            x.name,
            h('small', {}, ENGINE[x.engine]),
          ),
        ),
        btn(
          '담당 더하기',
          () => {
            let n = 1;
            while (now.team.some((x) => x.id === 'mate-' + n)) n++;
            shown = 'mate-' + n;
            now.team.push({
              id: shown,
              name: `새 담당 ${n}`,
              job: '맡길 일을 적는다',
              engine: now.engine,
              tools: ['look'],
            });
            draw();
          },
          { id: 'aadd', icon: 'plus', disabled: now.team.length >= 8 },
        ),
      ),
      agentForm(a),
    ),
  ];
}
export async function setupAgents(id) {
  try {
    const x = await api('/api/agents');
    now = structuredClone(x.settings);
    own = x.own;
    S.team.engines = x.engines;
  } catch (e) {
    return say(e.message);
  }
  if (id) shown = id;
  turn++;
  const was = structuredClone(now);
  modal(
    'agentpop',
    '에이전트 설정',
    [
      h('div', { id: 'agentbox' }),
      h(
        'div',
        { class: 'acts' },
        btn(
          '적용하기',
          tried(async () => {
            await save();
            $('agentpop').close();
            const to = structuredClone(now);
            if (JSON.stringify(to) !== JSON.stringify(was))
              teamPast.did({ name: '에이전트 설정', undo: () => apply(was), redo: () => apply(to) });
            say('에이전트 설정을 적어 두었다');
          }),
          { class: 'main', id: 'agentsave', icon: 'check' },
        ),
      ),
    ],
    true,
  );
  draw();
  for (const k of ['claude', 'codex']) if (S.team.engines[k]?.version && !S.team.engines[k].login) look(k);
}
