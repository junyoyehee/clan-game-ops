// 처음 설정 화면. 하나씩 묻고, 까닭과 넘기면 안 되는 것을 함께 보인다
const $ = (id) => document.getElementById(id);
const h = (tag, at = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at ?? {}))
    if (v === null || v === undefined || v === false) continue;
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
};
const NAME = { claude: 'Claude', codex: 'Codex' };
let S = null, // 서버가 아는 것
  at = 0,
  busy = '', // 지금 하는 일
  no = '', // 막힌 까닭
  told = '', // 알릴 말
  pick = null, // claude | codex | later
  home = {},
  real = null, // 진짜 게임에 지금 잇는가
  fresh = true, // 운영툴의 새 판을 저절로 받는가
  sent = false;
async function api(k, m = {}) {
  const r = await fetch('/api/setup/' + k, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(m),
    }),
    x = await r.json();
  if (!r.ok) throw new Error(x.why);
  S = x;
  return x;
}
/** 하는 동안 단추를 잠그고, 막히면 까닭을 보인다 */
const work = (name, f) => async () => {
  busy = name;
  no = told = '';
  draw();
  try {
    await f();
  } catch (e) {
    no = e instanceof TypeError ? '운영툴이 꺼졌어요. 바로가기를 다시 눌러 켜요' : e.message;
  }
  busy = '';
  draw();
};
const btn = (text, onclick, cls = '', more = {}) =>
  h('button', { type: 'button', className: cls, onclick, disabled: !!busy, ...more }, text);
const why = (...rows) =>
  h(
    'div',
    { className: 'why' },
    rows.map(([a, b]) => h('div', {}, h('b', {}, a), b)),
  );
const go = (n) => () => {
  at = n;
  no = told = '';
  draw(true);
};
const ready = (k) => S.engines[k]?.version && S.engines[k].login?.ok;

function hello() {
  return {
    title: '어서 와요, 부족의 신님',
    body: [
      h('p', {}, '마을을 돌보는 작업실을 여는 중이에요. 세 가지만 정하면 돼요.'),
      why(
        ['1. 시험 마을', '마음껏 눌러 볼 연습용 마을을 받아요. 진짜 이용자에게는 닿지 않아요.'],
        ['2. 도우미', '「눈 내려 줘」라고 말하면 대신 해 주는 Claude나 Codex를 골라요.'],
        ['3. 진짜 게임', '선물 보내기처럼 진짜 이용자에게 닿는 일을 켤지 정해요.'],
      ),
      h('p', { className: 'dim' }, '2와 3은 나중에 정해도 돼요. 정한 것은 이 컴퓨터에만 남아요.'),
    ],
    next: btn('시작하기', go(1), 'go'),
  };
}
function village() {
  const { state, why: bad } = S.game;
  return {
    tag: '꼭 필요해요',
    title: '시험 마을을 받아요',
    body: [
      why(
        ['왜 필요한가요?', '운영툴은 이 컴퓨터에서 게임을 직접 띄워요. 행사와 날씨, 값을 여기서 먼저 해 봐요.'],
        ['넘기면?', '띄울 게임이 없어 운영툴을 열 수 없어요. 그래서 이것만은 넘길 수 없어요.'],
      ),
      state === 'done'
        ? h('p', {}, h('span', { className: 'tag good' }, '받았어요'), ' 모닥불이 켜졌어요.')
        : state === 'working'
          ? h(
              'p',
              { className: 'wait' },
              '받는 중이에요. GitHub 로그인 창이 뜨면 게임을 볼 수 있는 계정으로 로그인해요.',
            )
          : h(
              'p',
              { className: 'dim' },
              '게임 저장소를 볼 수 있는 GitHub 계정이 있어야 해요. 로그인은 GitHub의 창에서 해요.',
            ),
      state === 'failed' ? h('p', { className: 'bad', role: 'alert' }, bad) : null,
    ],
    next:
      state === 'done'
        ? btn('다음', go(2), 'go')
        : btn(
            state === 'failed' ? '다시 받기' : '게임 받기',
            work('game', () => api('game')),
            'go',
            {
              disabled: state === 'working',
            },
          ),
  };
}
function helper() {
  const k = pick === 'later' ? null : pick,
    e = k && S.engines[k],
    x = k && home[k];
  const card = (v, name, text) =>
    h(
      'label',
      { className: 'picker' },
      h('input', {
        type: 'radio',
        name: 'engine',
        value: v,
        checked: pick === v,
        onchange: () => {
          pick = v;
          no = told = '';
          if (v !== 'later' && !S.engines[v]) work('look', () => api('look', { engine: v }))();
          else draw();
        },
      }),
      h('b', {}, name),
      h('small', {}, text),
    );
  const way = (v, name, text) =>
    h(
      'label',
      { className: 'way' },
      h('input', {
        type: 'radio',
        name: 'home',
        value: v,
        checked: x.home === v,
        onchange: () => ((x.home = v), draw()),
      }),
      h('span', {}, name, h('small', {}, text)),
    );
  const use = () => api('use', { engine: k, home: x.home, dir: x.home === 'own' ? x.dir : '' });
  return {
    tag: '나중에 해도 돼요',
    title: '함께 일할 도우미를 골라요',
    body: [
      why(
        [
          '왜 필요한가요?',
          '말로 부탁하면 도우미들이 나누어 일하고, 그 모습을 실시간으로 볼 수 있어요. 본인 계정의 사용량을 써요.',
        ],
        ['나중에 하면?', '대화와 운영팀만 쉬어요. 단추로 하는 GM 판은 모두 쓸 수 있어요.'],
      ),
      h(
        'div',
        { className: 'pickers', role: 'radiogroup', 'aria-label': '도우미' },
        card('claude', 'Claude', '구독이나 회사 계정'),
        card('codex', 'Codex', 'ChatGPT 계정'),
      ),
      busy === 'look' ? h('p', { className: 'wait' }, '이 컴퓨터를 살피고 있어요') : null,
      e && !e.version && !busy
        ? h(
            'div',
            { className: 'box' },
            h(
              'p',
              {},
              h('span', { className: 'tag bad' }, '못 찾았어요'),
              ` 이 컴퓨터에서 ${NAME[k]} 명령줄 도구를 찾지 못했어요.`,
            ),
            h(
              'p',
              { className: 'dim' },
              `앱을 깔았다면 한 번 켰다가 「다시 살피기」를 눌러요. 그래도 없으면 아래 단추를 누르면 새 창에서 공식 설치 명령을 돌려요.`,
            ),
            h('code', {}, S.get[k]),
            h(
              'div',
              { className: 'row' },
              S.windows
                ? btn(
                    `${NAME[k]} 깔기`,
                    work('get', async () => {
                      await api('get', { engine: k });
                      told = '새 창이 끝나면 「다시 살피기」를 눌러요';
                    }),
                    'small',
                  )
                : null,
              btn(
                '다시 살피기',
                work('look', () => api('look', { engine: k })),
                'small',
              ),
            ),
          )
        : null,
      e?.version
        ? h(
            'div',
            { className: 'box' },
            h(
              'p',
              {},
              h('span', { className: 'tag good' }, '깔려 있어요'),
              h(
                'span',
                { className: `tag ${e.login?.ok ? 'good' : 'bad'}` },
                e.login?.ok ? '로그인했어요' : '로그인해야 해요',
              ),
            ),
            h('p', { className: 'dim' }, '로그인과 기록을 어디에 둘까요?'),
            way('desktop', '데스크톱과 같이 쓰기', '이미 한 로그인을 그대로 써요. 잘 모르겠으면 이것'),
            way('own', '따로 쓰기', '운영만의 계정을 쓸 때 골라요. 한 번 더 로그인해요'),
            x.home === 'own'
              ? h('input', {
                  type: 'text',
                  value: x.dir,
                  placeholder: S.own[k],
                  'aria-label': '둘 폴더. 비우면 처음 자리',
                  spellcheck: false,
                  oninput: (v) => (x.dir = v.target.value.trim()),
                })
              : null,
            h(
              'div',
              { className: 'row' },
              btn(
                '로그인 창 열기',
                work('login', async () => {
                  await use();
                  const r = await api('login', { engine: k });
                  told = r.type ? `터미널에 이렇게 쳐요: ${r.type}` : '창에서 로그인을 마치면 「다시 살피기」를 눌러요';
                }),
                'small',
              ),
              btn('다시 살피기', work('look', use), 'small'),
            ),
          )
        : null,
    ],
    later: btn('나중에 하기', () => ((pick = 'later'), go(3)()), 'soft'),
    next: btn(
      '다음',
      work('use', async () => {
        await use();
        go(3)();
      }),
      'go',
      { disabled: !!busy || !e?.version },
    ),
  };
}
function gate() {
  const way = (v, name, text) =>
    h(
      'label',
      { className: 'picker' },
      h('input', { type: 'radio', name: 'real', checked: real === v, onchange: () => ((real = v), draw()) }),
      h('b', {}, name),
      h('small', {}, text),
    );
  return {
    tag: '나중에 해도 돼요',
    title: '진짜 게임에 이을까요?',
    body: [
      why(
        [
          '왜 필요한가요?',
          '진짜 이용자에게 선물을 보내고, 이용자의 마을을 찾아보려면 게임의 주소와 열쇠가 있어야 해요.',
        ],
        ['나중에 하면?', '시험 마을만 써요. 선물 보내기와 이용자 찾기는 잠겨 있어요.'],
      ),
      h(
        'div',
        { className: 'pickers', role: 'radiogroup', 'aria-label': '진짜 게임' },
        way(true, '지금 잇기', '주소와 열쇠가 있어요'),
        way(false, '나중에', '시험 마을만 쓸래요'),
      ),
      real
        ? h(
            'p',
            { className: 'box' },
            S.app
              ? '마지막에 「마을 열기」를 누르면 주소와 열쇠를 물어요. 저장할지도 거기서 골라요.'
              : '열쇠는 이 화면에 적지 않아요. 마지막에 「마을 열기」를 누르면 함께 떠 있는 검은 창이 물어봐요. 저장할지도 거기서 골라요.',
          )
        : null,
    ],
    next: btn('다음', go(4), 'go', { disabled: real === null }),
  };
}
function last() {
  const k = pick === 'later' ? null : pick;
  return {
    title: sent ? '마을을 짓고 있어요' : '준비가 끝났어요',
    body: sent
      ? [
          real && !S.app
            ? h('p', { className: 'box' }, h('b', {}, '검은 창을 봐요. '), '진짜 게임의 주소와 열쇠를 물어보고 있어요.')
            : null,
          h('p', { className: 'wait' }, '1분쯤 걸려요. 다 되면 이 화면이 저절로 작업실로 바뀌어요.'),
        ]
      : [
          h(
            'dl',
            {},
            h('div', {}, h('dt', {}, '시험 마을'), h('dd', {}, '받았어요')),
            h(
              'div',
              {},
              h('dt', {}, '도우미'),
              h(
                'dd',
                {},
                k
                  ? `${NAME[k]}${ready(k) ? '' : ' (아직 로그인하지 않았어요)'}. 담당마다 다르게 고르는 것은 「운영팀」의 「에이전트 설정」에서 해요`
                  : '나중에 해요. 「운영팀」의 「에이전트 설정」에서 언제든 정해요',
              ),
            ),
            h(
              'div',
              {},
              h('dt', {}, '진짜 게임'),
              h(
                'dd',
                {},
                real
                  ? S.app
                    ? '다음 화면에서 이어요'
                    : '검은 창에서 이어요'
                  : S.app
                    ? '나중에 해요. 「선물」에서 언제든 이어요'
                    : '나중에 해요. 검은 창에서 1을 누르면 언제든 이어요',
              ),
            ),
          ),
          S.installed
            ? h(
                'label',
                { className: 'way' },
                h('input', { type: 'checkbox', checked: fresh, onchange: (e) => (fresh = e.target.checked) }),
                h(
                  'span',
                  {},
                  '켤 때 새 판을 저절로 받기',
                  h('small', {}, '고친 것과 새 기능이 바로 들어와요. 끄면 설치 파일을 다시 받아 깔아야 새로워져요'),
                ),
              )
            : null,
          h(
            'p',
            { className: 'dim' },
            S.app ? '창을 닫으면 운영툴도 꺼져요.' : '검은 창은 운영툴의 심장이에요. 닫으면 운영툴도 꺼져요.',
          ),
        ],
    next: sent
      ? null
      : btn(
          '마을 열기',
          work('done', async () => {
            await api('done', { service: real, update: fresh });
            sent = true;
          }),
          'go',
        ),
  };
}
const PAGES = [
  ['인사', hello],
  ['시험 마을', village],
  ['도우미', helper],
  ['진짜 게임', gate],
  ['마을 열기', last],
];
function draw(moved) {
  const p = PAGES[at][1](),
    id = document.activeElement?.closest('#card') && [document.activeElement.name, document.activeElement.value];
  $('steps').replaceChildren(
    ...PAGES.map(([name], i) =>
      h(
        'li',
        { className: i === at ? 'on' : i < at ? 'ok' : '', 'aria-current': i === at ? 'step' : null },
        h('b', {}, i < at ? '✓' : String(i + 1)),
        h('span', {}, name),
      ),
    ),
  );
  const top = moved ? 0 : $('card').scrollTop;
  $('card').replaceChildren(
    h('header', {}, p.tag ? h('span', { className: 'need' }, p.tag) : null, h('h1', { tabIndex: -1 }, p.title)),
    h(
      'section',
      {},
      p.body,
      told ? h('p', { className: 'box', role: 'status' }, told) : null,
      no ? h('p', { className: 'bad', role: 'alert' }, no) : null,
    ),
    h(
      'footer',
      {},
      at && !sent ? btn('이전', go(at - 1), 'soft') : h('span'),
      h('span', { className: 'row' }, p.later, p.next),
    ),
  );
  $('card').scrollTop = top;
  if (moved) $('card').querySelector('h1').focus();
  else if (id?.[0])
    [...$('card').querySelectorAll('input')].find((x) => x.name === id[0] && x.value === id[1])?.focus();
  const c = $('scene').classList;
  c.toggle('lit-fire', S.game.state === 'done');
  c.toggle('lit-folk', at > 2 ? pick !== 'later' : !!(pick && ready(pick)));
  c.toggle('lit-gate', real === true);
}
/** 받는 동안과 여는 동안에는 서버를 보고 있는다 */
setInterval(async () => {
  if (S?.game.state !== 'working' && !sent) return;
  try {
    const x = await (await fetch('/api/state')).json();
    if (typeof x.game === 'string' || x.door) return location.reload(); // 작업대나 켜는 화면이 떴다
    if (sent || !x.setup) return;
    S = x;
    if (S.game.state !== 'working') draw();
  } catch {
    /* 설정이 닫히고 작업대가 켜지는 사이이다 */
  }
}, 1000);
$('scene').innerHTML = await (await fetch('/village.svg')).text();
S = await (await fetch('/api/state')).json();
for (const k of ['claude', 'codex']) home[k] = { ...S.settings[k] };
draw(true);
