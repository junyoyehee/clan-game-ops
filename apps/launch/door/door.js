// 켜는 동안의 화면: 하는 일을 차례로 보이고, 물을 것이 있으면 묻는다. 작업대가 열리면 저절로 그 화면이 된다
const $ = (id) => document.getElementById(id);
const h = (tag, at = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at))
    if (v === null || v === undefined || v === false) continue;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
};
let S = null,
  drawn = '',
  misses = 0,
  off = false,
  sent = 0; // 답한 물음. 다음 상태가 올 때까지 두 번 보내지 않는다
const post = (path, x = {}) =>
  fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) });
const answer = async (x) => {
  if (sent === S.ask.id) return;
  sent = S.ask.id;
  drawn = '';
  draw();
  await post('/api/answer', { id: sent, ...x }).catch(() => {});
  look();
};
const btn = (text, onclick, cls = '', type = 'button') => h('button', { type, className: cls, onclick }, text);
const why = (...rows) =>
  h(
    'div',
    { className: 'why' },
    rows.map(([a, b]) => h('div', {}, h('b', {}, a), b)),
  );
async function quit() {
  off = true;
  await post('/api/quit').catch(() => {});
  window.close();
  bye('운영툴을 껐어요', '이 창을 닫아도 돼요. 다시 쓰려면 「부족의 신 운영툴」을 눌러요.');
}
const bye = (title, text) =>
  $('card').replaceChildren(h('header', {}, h('h1', {}, title)), h('section', {}, h('p', {}, text)));
const ASK = {
  link(a) {
    const url = h('input', {
        type: 'text',
        id: 'url',
        value: a.url,
        placeholder: 'https://',
        spellcheck: false,
        autocomplete: 'off',
      }),
      // 브라우저가 비밀번호로 저장하겠다고 묻지 않게, 글자 칸을 가려서 쓴다
      key = h('input', {
        type: 'text',
        id: 'key',
        className: 'veil',
        placeholder: a.keyed ? '비워 두면 앞에 넣은 열쇠로 다시 해 봐요' : '',
        spellcheck: false,
        autocomplete: 'off',
      }),
      save = h('input', { type: 'checkbox', id: 'save', checked: a.stored });
    return {
      title: '진짜 게임에 이어요',
      body: [
        a.why ? h('p', { className: 'bad', role: 'alert' }, a.why) : null,
        why(
          [
            '무엇이 되나요?',
            '진짜 이용자에게 선물을 보내고, 이용자의 마을을 찾아볼 수 있어요. 잇기만 해서는 아무것도 나가지 않아요.',
          ],
          ['넘기면?', '시험 마을만 써요. 나중에 「선물」이나 위의 버전 단추에서 이을 수 있어요.'],
        ),
        h(
          'label',
          { className: 'field' },
          h('b', {}, '게임의 주소'),
          url,
          h('small', {}, '이용자가 로그인해서 게임하는 곳이에요'),
        ),
        h(
          'label',
          { className: 'field' },
          h('b', {}, '열쇠'),
          key,
          h('small', {}, '게임 서버에 OPS_KEY로 넣은 것과 같은 글자예요. 화면에는 점으로만 보여요'),
        ),
        a.vault
          ? h(
              'label',
              { className: 'way' },
              save,
              h(
                'span',
                {},
                '이 컴퓨터에 열쇠 저장하기',
                h(
                  'small',
                  {},
                  '다음부터 묻지 않아요. 이 윈도우 계정에 앉은 사람은 누구나 진짜 게임에 선물을 보낼 수 있어요',
                ),
              ),
            )
          : null,
        a.stored ? btn('저장한 열쇠 지우기', () => answer({ do: 'drop' }), 'soft') : null,
      ],
      submit: () => answer({ do: 'link', url: url.value, key: key.value, save: save.checked }),
      left: btn(a.had ? '그대로 두기' : '시험 마을만 쓰기', () => answer({ do: 'skip' }), 'soft'),
      next: btn('잇기', null, 'go', 'submit'),
      focus: a.url ? key : url,
    };
  },
  old: (a) => ({
    title: '다른 운영툴이 켜져 있어요',
    body: [
      S.line ? h('p', { className: 'bad', role: 'alert' }, S.line) : null,
      h('p', {}, `${a.old ? `v${a.old}` : '예전 운영툴'}이 이미 켜져 있어요. 그것을 끄고 v${S.version}을 켤까요?`),
      h('p', { className: 'dim' }, '초안과 설정, 시험 마을은 그대로 남아요.'),
    ],
    left: btn('그만두기', quit, 'soft'),
    next: btn('끄고 새것 켜기', () => answer({}), 'go'),
  }),
  stop: (a) => ({
    title: '여기서 막혔어요',
    body: [
      h('p', { className: 'bad', role: 'alert' }, a.why),
      h(
        'p',
        { className: 'dim' },
        '고친 뒤에 다시 해 봐요. 더 자세한 까닭은 시작 메뉴의 「검은 창으로 켜기」에서 볼 수 있어요.',
      ),
    ],
    left: btn('운영툴 끄기', quit, 'soft'),
    next: btn('다시 해 보기', () => answer({}), 'go'),
  }),
};
const wait = () => ({
  title: '마을을 여는 중이에요',
  body: [
    h(
      'ol',
      { className: 'doing' },
      S.steps.map((name, i) =>
        h(
          'li',
          { className: i < S.at ? 'ok' : i === S.at ? 'on' : '', 'aria-current': i === S.at ? 'step' : null },
          h('b', {}, i < S.at ? '✓' : String(i + 1)),
          h('span', {}, name),
        ),
      ),
    ),
    h('p', { className: 'wait' }, S.line || '잠시만 기다려요'),
    h('p', { className: 'dim' }, '다 되면 이 화면이 저절로 작업실로 바뀌어요.'),
  ],
  left: btn('운영툴 끄기', quit, 'soft'),
});
function draw() {
  const asking = S.ask && S.ask.id !== sent,
    key = JSON.stringify([asking && S.ask, S.at, S.line]);
  if (key === drawn) return;
  drawn = key;
  const p = asking ? ASK[S.ask.kind](S.ask) : wait();
  $('card').replaceChildren(
    h('header', {}, h('span', { className: 'need' }, `v${S.version}`), h('h1', {}, p.title)),
    h(
      'form',
      { onsubmit: (e) => (e.preventDefault(), p.submit?.()) },
      h('section', {}, p.body),
      h('footer', {}, p.left ?? h('span'), p.next),
    ),
  );
  p.focus?.focus();
  const c = $('scene').classList;
  c.toggle('lit-fire', S.at > 1);
  c.toggle('lit-gate', S.at > 2);
}
async function look() {
  if (off) return;
  try {
    const x = await (await fetch('/api/state')).json();
    misses = 0;
    if (!x.door || (S && x.run !== S.run)) return location.reload(); // 작업대나 처음 설정, 새 판의 화면이 되었다
    if (x.go) return location.replace(x.go);
    S = x;
    draw();
  } catch {
    // 화면을 넘겨주는 사이에는 잠깐 닫힌다. 오래 닫혀 있으면 꺼진 것이다
    if (S && ++misses === 120) bye('운영툴이 꺼졌어요', '「부족의 신 운영툴」을 다시 눌러요.');
  }
}
$('scene').innerHTML = await (await fetch('/village.svg')).text();
await look();
setInterval(look, 700);
