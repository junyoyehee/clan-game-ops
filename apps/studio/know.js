// 「지식」: 운영하며 알게 된 것을 노션처럼 적는다. 글은 이 컴퓨터에만 남는다
import { $, api, btn, h, modal, say } from './dom.js';
import { badge, icon } from './icons.js';
import { memory } from './undo.js';

let rows = [],
  broken = [],
  now = null, // 연 글. 새 글은 처음 적을 때 생긴다
  ed = null, // 편집기
  dirty = false,
  timer = 0,
  saving = null,
  stuck = '', // 저장하지 못한 까닭
  find = '',
  bin = false,
  started = false,
  turn = 0,
  edited = 0; // 글을 마지막으로 고친 때
const page = () => $('kpage')?.querySelector('[contenteditable=true]');
export const knowPast = memory({
  name: '제목과 갈래',
  key: () => String(turn),
  get: () => now && { title: now.title, group: now.group, pin: !!now.pin },
  put: (x) => {
    Object.assign(now, x);
    $('ktitle').value = now.title;
    $('kgroup').value = now.group;
    $('kpin').setAttribute('aria-pressed', String(now.pin));
    touch();
  },
});
// 글 밖을 누른 뒤에도 글을 되돌린다. 편집기가 스스로 기억하는 것을 쓰므로 그 단축키를 대신 눌러 준다
export const pagePast = {
  can: () => edited > 0 && !!page(),
  at: () => edited,
  what: () => '글',
  go: (redo) => {
    const was = edited,
      mac = /Mac|iP/.test(navigator.platform);
    edited = -1;
    page().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: redo ? 'Z' : 'z',
        code: 'KeyZ',
        keyCode: 90,
        ctrlKey: !mac,
        metaKey: mac,
        shiftKey: redo,
        bubbles: true,
        cancelable: true,
      }),
    );
    if (edited > 0) return true;
    edited = was;
    return false;
  },
};
const light = () => (document.documentElement.classList.contains('light') ? 'light' : 'dark');
const p = (text) => ({ type: 'paragraph', content: text }),
  h2 = (text) => ({ type: 'heading', props: { level: 2 }, content: text }),
  li = (text = '') => ({ type: 'bulletListItem', content: text }),
  todo = (text = '') => ({ type: 'checkListItem', content: text }),
  day = () => new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
const START = {
  empty: ['빈 글', 'file-text', '처음부터 적는다', () => ({ title: '', group: '', blocks: [] })],
  log: [
    '운영 일지',
    'notebook-pen',
    '오늘 한 일과 내일 볼 것',
    () => ({
      title: `${day()} 운영 일지`,
      group: '일지',
      blocks: [h2('한 일'), li(), h2('이용자의 반응'), li(), h2('내일 볼 것'), todo()],
    }),
  ],
  event: [
    '행사 돌아보기',
    'party-popper',
    '잘된 것과 다음에 바꿀 것',
    () => ({
      title: '행사 돌아보기',
      group: '행사',
      blocks: [h2('어떤 행사였나'), p(''), h2('잘된 것'), li(), h2('아쉬운 것'), li(), h2('다음에 바꿀 것'), todo()],
    }),
  ],
  how: [
    '하는 법',
    'list-checks',
    '처음 보는 사람도 따라 하게',
    () => ({
      title: '하는 법',
      group: '하는 법',
      blocks: [h2('언제 하나'), p(''), h2('차례'), { type: 'numberedListItem', content: '' }, h2('조심할 것'), li()],
    }),
  ],
};
/** 찾을 때 쓰는 글자만 뽑는다 */
const words = (b) =>
  b
    .flatMap((x) => [
      typeof x.content === 'string'
        ? x.content
        : Array.isArray(x.content)
          ? x.content.map((c) => c.text ?? c.content?.map((d) => d.text).join('') ?? '').join('')
          : (x.content?.rows ?? [])
              .flatMap((r) => r.cells.map((c) => (c.content ?? c).map?.((d) => d.text ?? '').join('')))
              .join(' '),
      words(x.children ?? []),
    ])
    .filter(Boolean)
    .join('\n');
const status = () => {
  const e = $('kstate');
  if (!e) return;
  e.replaceChildren(
    stuck
      ? badge('저장하지 못했다', 'bad', 'circle-x')
      : dirty || saving
        ? badge('적는 중', '', 'loader')
        : now?.id
          ? badge('저장됨', 'good', 'check')
          : badge('아직 빈 글', ''),
  );
  if (stuck) say(stuck);
};
const touch = () => {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(() => save(), 700);
  status();
};
/** 저절로 저장한다. 저장하는 동안 더 적으면 끝난 뒤에 한 번 더 한다 */
async function save() {
  clearTimeout(timer);
  if (saving) await saving;
  if (!dirty || !now) return;
  const x = now;
  dirty = false;
  saving = api('/api/know/save', {
    id: x.id,
    rev: x.rev,
    title: x.title.trim(),
    group: x.group.trim(),
    pin: !!x.pin,
    blocks: x.blocks,
    text: words(x.blocks),
  }).then(
    (r) => {
      x.id = r.id;
      x.rev = r.rev;
      stuck = '';
      rows = [r, ...rows.filter((y) => y.id !== r.id)];
      drawSide();
    },
    (e) => {
      stuck = e.message;
      dirty = true;
    },
  );
  await saving;
  saving = null;
  status();
  if (dirty && !stuck) await save();
}
/** 다른 글로 옮기기 전에 적던 것을 저장한다. 저장하지 못했으면 옮기지 않는다 */
async function leave() {
  await save();
  if (!stuck) return true;
  say(`${stuck}. 글을 「글로 복사」해 둔 뒤에 옮긴다`);
  return false;
}
async function show(x) {
  const mine = ++turn;
  edited = 0;
  ed?.close();
  ed = null;
  now = x;
  dirty = false;
  stuck = '';
  drawSide();
  const m = $('kmain');
  if (!x) {
    m.replaceChildren(
      h('h1', {}, '지식'),
      h('p', { class: 'dim' }, '운영하며 알게 된 것을 적어 두면 다음 사람이 처음부터 헤매지 않는다. 무엇을 적을까?'),
      h(
        'div',
        { class: 'kstarts' },
        Object.entries(START).map(([k, [name, pic, about, make]]) =>
          h(
            'button',
            { type: 'button', 'data-start': k, onclick: () => start(make()) },
            icon(pic),
            h('b', {}, name),
            h('small', {}, about),
          ),
        ),
      ),
    );
    return;
  }
  const title = h('input', {
      id: 'ktitle',
      value: x.title,
      maxLength: 80,
      placeholder: '제목',
      'aria-label': '제목',
      oninput: (e) => ((x.title = e.target.value), touch()),
    }),
    page = h('div', { id: 'kpage' });
  title.onkeydown = (e) => {
    if (e.code !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    ed?.focus();
  };
  m.replaceChildren(
    h(
      'div',
      { class: 'ktop' },
      h('span', { id: 'kstate' }),
      h('input', {
        id: 'kgroup',
        value: x.group,
        maxLength: 20,
        placeholder: '갈래',
        list: 'kgroups',
        'aria-label': '갈래. 같은 갈래끼리 모인다',
        oninput: (e) => ((x.group = e.target.value), touch()),
      }),
      h(
        'datalist',
        { id: 'kgroups' },
        groups().map((g) => h('option', { value: g })),
      ),
      btn(
        '맨 위에 두기',
        (e) => {
          x.pin = !x.pin;
          e.currentTarget.setAttribute('aria-pressed', String(x.pin));
          touch();
        },
        { icon: 'pin', id: 'kpin', 'aria-pressed': String(!!x.pin) },
      ),
      btn('글로 복사', copy, { icon: 'copy', id: 'kcopy' }),
      btn('휴지통으로', () => drop(x), { icon: 'trash-2', id: 'kdrop' }),
    ),
    title,
    page,
  );
  status();
  try {
    if (!$('kcss')) document.head.append(h('link', { id: 'kcss', rel: 'stylesheet', href: '/vendor/blocknote.css' }));
    const { openEditor } = await import('/vendor/blocknote.js');
    if (mine !== turn) return;
    ed = openEditor(page, {
      blocks: x.blocks,
      theme: light(),
      change: (b) => {
        const was = JSON.stringify(x.blocks);
        x.blocks = structuredClone(b);
        if (JSON.stringify(x.blocks) === was) return;
        edited = Date.now();
        touch();
      },
    });
  } catch (e) {
    page.replaceChildren(h('p', { class: 'bad' }, `편집기를 열지 못했다: ${e.message}`));
  }
}
async function start(x) {
  if (!(await leave())) return;
  bin = false;
  await show({ ...x, pin: false });
  if (x.blocks.length) touch(); // 고른 틀은 바로 남긴다
  $('ktitle').focus();
}
async function open(id) {
  if (!(await leave())) return;
  try {
    const x = await api('/api/know/get', { id });
    await show(structuredClone(x));
  } catch (e) {
    say(e.message);
  }
}
async function copy() {
  const t = `# ${now.title}\n\n${ed?.markdown() ?? words(now.blocks)}`;
  try {
    await navigator.clipboard.writeText(t);
    say('글을 복사했다');
  } catch {
    say('복사하지 못했다. 글을 직접 골라 복사한다');
  }
}
async function drop(x) {
  if (!(await leave())) return;
  if (x.id) {
    try {
      await bring('drop', x.id);
    } catch (e) {
      return say(e.message);
    }
    say('휴지통에 넣었다. 언제든 되살릴 수 있다');
    knowPast.did({
      name: `「${x.title || '제목 없음'}」을 휴지통에 넣은 것`,
      undo: () => bring('back', x.id),
      redo: () => bring('drop', x.id),
    });
  } else show(null);
}
/** 휴지통에 넣거나(drop) 꺼내고(back) 화면을 맞춘다 */
async function bring(what, id) {
  await api('/api/know/' + what, { id });
  await load();
  if (what === 'drop') await show(null);
  else await show(structuredClone(await api('/api/know/get', { id })));
}
function ask(x) {
  modal('kask', '아주 지우기', [
    h('p', { id: 'kaskt' }),
    h(
      'div',
      { class: 'row' },
      btn('그만두기', () => $('kask').close(), { icon: null }),
      btn('아주 지우기', () => $('kask').go(), { class: 'warn', id: 'kerase' }),
    ),
  ]);
  $('kaskt').textContent = `「${x.title || '제목 없음'}」을 이 컴퓨터에서 지운다. 되살릴 수 없다.`;
  $('kask').go = async () => {
    await api('/api/know/erase', { id: x.id }).catch((e) => say(e.message));
    $('kask').close();
    load();
  };
}
const groups = () => [...new Set(rows.filter((x) => !x.gone && x.group).map((x) => x.group))].sort();
function drawSide() {
  if (!$('klist')) return;
  const q = find.trim().toLowerCase(),
    gone = rows.filter((x) => x.gone).length,
    l = rows
      .filter((x) => !!x.gone === bin && (!q || `${x.title}\n${x.group}\n${x.text}`.toLowerCase().includes(q)))
      .sort((a, b) => b.pin - a.pin || b.at - a.at);
  const item = (x) => {
    const at = q ? x.text.toLowerCase().indexOf(q) : -1,
      bit = at > 0 ? '…' + x.text.slice(Math.max(0, at - 12), at + 40) : x.text.slice(0, 50);
    if (bin)
      return h(
        'div',
        { class: 'kitem', 'data-gone': x.id },
        h('b', {}, x.title || '제목 없음'),
        h(
          'span',
          { class: 'row' },
          btn('되살리기', () => api('/api/know/back', { id: x.id }).then(load, (e) => say(e.message)), {
            icon: 'undo-2',
          }),
          btn('아주 지우기', () => ask(x), { icon: 'trash-2' }),
        ),
      );
    return h(
      'button',
      {
        type: 'button',
        class: 'kitem',
        'data-know': x.id,
        'aria-pressed': String(now?.id === x.id),
        onclick: () => open(x.id),
      },
      h('b', {}, x.pin ? icon('pin') : null, x.title || '제목 없음'),
      h('small', {}, bit.replaceAll('\n', ' ')),
    );
  };
  const by = new Map();
  for (const x of l) {
    const g = bin ? '' : x.pin ? '맨 위' : x.group;
    by.set(g, [...(by.get(g) ?? []), x]);
  }
  const names = [...by.keys()].sort((a, b) => (b === '맨 위') - (a === '맨 위') || !a - !b || a.localeCompare(b, 'ko'));
  $('klist').replaceChildren(
    ...names.flatMap((g) => [
      h('h4', {}, bin ? '휴지통' : g || '갈래 없음', h('small', {}, String(by.get(g).length))),
      ...by.get(g).map(item),
    ]),
    ...(l.length ? [] : [h('p', { class: 'dim' }, q ? '찾는 글이 없다' : bin ? '휴지통이 비었다' : '아직 글이 없다')]),
    ...(broken.length ? [h('p', { class: 'bad' }, `읽지 못한 파일 ${broken.length}개: ${broken.join(', ')}`)] : []),
  );
  $('kbin').setAttribute('aria-pressed', String(bin));
  $('kbin').lastChild.textContent = `휴지통 ${gone || ''}`;
}
async function load() {
  try {
    ({ pages: rows, broken } = await api('/api/know/list', {}));
  } catch (e) {
    say(e.message);
  }
  drawSide();
}
export async function openKnow() {
  if (started) return load();
  started = true;
  $('kside').replaceChildren(
    btn('새 글', async () => (await leave()) && show(null), { class: 'main', id: 'knew', icon: 'plus' }),
    h('input', {
      type: 'search',
      id: 'kfind',
      placeholder: '제목과 글에서 찾기',
      'aria-label': '지식 찾기',
      oninput: (e) => ((find = e.target.value), drawSide()),
    }),
    h('div', { id: 'klist' }),
    btn('휴지통', () => ((bin = !bin), drawSide()), { id: 'kbin', icon: 'trash-2' }),
    h('p', { class: 'knote' }, icon('shield'), '이 컴퓨터에만 남는다. 이용자의 이름, 연락처, 문의 원문은 적지 않는다.'),
  );
  await load();
  show(null);
}
export const themeKnow = () => ed?.theme(light());
// 창을 닫을 때 적던 것이 남아 있으면 묻는다
addEventListener('beforeunload', (e) => dirty && e.preventDefault());
