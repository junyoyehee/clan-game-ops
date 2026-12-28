// 「버전」: 지금 쓰는 운영툴과 게임의 판을 늘 보이고, 판마다 달라진 것을 보이고, 새 판을 받는다
import { GO, KINDS } from '/versions.mjs';
import { $, api, btn, h, kept, say } from './dom.js';
import { badge, icon } from './icons.js';
import { linkBtn, quitApp } from './life.js';
import { S } from './store.js';

const SEEN = 'version';
let x = null,
  which = 'ops', // 보고 있는 것: 운영툴 / 게임
  kind = '', // 운영툴: 새 기능, 좋아짐, 고침 / 게임: 새 소식('')과 작업 기록('log')
  find = '',
  busy = '',
  go = () => {};
const short = (sha) => sha.slice(0, 7),
  two = (n) => String(n).padStart(2, '0'),
  dayOf = (at) => {
    const d = new Date(at);
    return `${d.getFullYear()}. ${two(d.getMonth() + 1)}. ${two(d.getDate())}`;
  };
function mark() {
  const b = $('ver'),
    fresh = kept((l) => l.getItem(SEEN)) !== x.v,
    word = x.next?.to ? '새 버전 있음' : x.game.next?.to ? '새 게임 있음' : fresh ? '새로 바뀜' : '';
  b.hidden = false;
  b.replaceChildren(
    icon('tag'),
    h('span', {}, `v${x.v}`),
    ...(word ? [badge(word, word === '새로 바뀜' ? 'good' : 'warn')] : []),
  );
  b.classList.toggle('news', !!word);
  b.title = '운영툴과 게임의 판마다 달라진 것을 본다';
  b.setAttribute('aria-label', `지금 버전 ${x.v}${word ? `, ${word}` : ''}. 달라진 것 보기`);
}
const act = (name, f) => async () => {
  busy = name;
  draw();
  try {
    Object.assign(x, await f());
  } catch (e) {
    say(e.message);
  }
  busy = '';
  mark();
  draw();
};
const lookOps = act('ops', () => api('/api/version/look', {})),
  lookGame = act('game', () => api('/api/version/game/look', {}));
const row = (a, b) => h('div', {}, h('dt', {}, a), h('dd', {}, b));
const lookBtn = (k, f) =>
  btn(busy === k ? '살피는 중' : k === 'ops' ? '새 버전 살피기' : '새 게임 살피기', f, {
    id: k === 'ops' ? 'vlook' : 'glook',
    icon: 'refresh-cw',
    disabled: !!busy,
  });
function sideOps() {
  return [
    h('small', { class: 'dim' }, '지금 쓰는 운영툴'),
    h('strong', { class: 'vnow' }, `v${x.v}`),
    h('p', {}, x.list[0]?.title ?? ''),
    x.next?.to
      ? h(
          'div',
          { class: 'box', id: 'vnext' },
          badge('새 버전 있음', 'warn', 'arrow-up'),
          h(
            'p',
            {},
            x.auto
              ? '운영툴을 껐다 켜면 저절로 새 버전으로 바뀐다.'
              : '「켤 때 저절로 받기」를 켜고 운영툴을 다시 켜면 바뀐다.',
          ),
        )
      : x.next && h('p', {}, badge('가장 새 버전이다', 'good', 'check')),
    x.installed
      ? h(
          'div',
          { class: 'vacts' },
          lookBtn('ops', lookOps),
          h(
            'label',
            {},
            h('input', {
              type: 'checkbox',
              id: 'vauto',
              checked: x.auto,
              onchange: (e) => act('auto', () => api('/api/version/auto', { on: e.target.checked }))(),
            }),
            '켤 때 저절로 받기',
          ),
        )
      : h(
          'p',
          { class: 'dim' },
          x.page
            ? '이 페이지는 새로 지어 올릴 때 바뀐다.'
            : '폴더째 받아 켠 운영툴이다. 저절로 새로워지려면 설치 파일로 깐다.',
        ),
    h(
      'dl',
      { class: 'pairs' },
      x.commit ? row('판의 이름', short(x.commit)) : null,
      ...Object.entries(x.engines ?? {}).map(([k, v]) =>
        row(k === 'claude' ? 'Claude' : 'Codex', /\d[\d.]*/.exec(v ?? '')?.[0] ?? '깔리지 않음'),
      ),
      S.st?.app ? row('진짜 게임', S.st.service?.on ? S.st.service.host : '잇지 않음') : null,
    ),
    S.st?.app
      ? h('div', { class: 'vacts' }, linkBtn(), btn('운영툴 끄기', quitApp, { id: 'quitapp', icon: 'power' }))
      : null,
  ];
}
// 새 게임으로 바꾸면 서버가 같은 주소에서 다시 열린다. 열릴 때까지 묻고, 열리면 화면을 새로 읽는다
async function take(to) {
  busy = 'take';
  S.hold = true; // 다시 열리는 동안 꺼졌다고 알리지 않는다
  draw();
  try {
    await api('/api/version/game/take', { to });
    for (let i = 0; i < 240; i++) {
      await new Promise((ok) => setTimeout(ok, 500));
      const now = await api('/api/version').catch(() => null);
      if (now?.game.tried?.to !== to) continue;
      kept((l) => l.setItem('took', now.game.tried.ok ? '1' : '0'));
      return location.reload();
    }
    throw new Error('게임이 다시 열리지 않는다. 운영툴을 껐다 켠다');
  } catch (e) {
    say(e.message);
  }
  busy = '';
  S.hold = false;
  draw();
}
function sideGame() {
  const { news, next, open, at, commit } = x.game;
  return [
    h('small', { class: 'dim' }, '지금 쓰는 게임'),
    h('strong', { class: 'vnow' }, dayOf(at)),
    h('p', {}, news[0] ? `${news[0].id}번 소식 「${news[0].name}」까지 들어 있다` : ''),
    next?.to
      ? h(
          'div',
          { class: 'box', id: 'gnext' },
          badge('새 게임 있음', 'warn', 'arrow-up'),
          h('p', {}, `새 소식 ${next.news.length}개, 작업 ${next.log.length}개가 더 들어 있다.`),
          h('p', {}, '받으면 시험 마을과 값의 초안이 처음으로 돌아간다. 쓰던 것은 이 컴퓨터에 따로 남는다.'),
          btn(busy === 'take' ? '지어 보고 바꾸는 중' : '새 게임 받기', () => take(next.to), {
            id: 'gtake',
            class: 'main',
            icon: 'arrow-up',
            disabled: !!busy,
          }),
        )
      : next && h('p', {}, badge('가장 새 게임이다', 'good', 'check')),
    x.page
      ? h('p', { class: 'dim' }, '이 페이지의 게임은 새로 지어 올릴 때 바뀐다.')
      : h('div', { class: 'vacts' }, lookBtn('game', lookGame)),
    h(
      'dl',
      { class: 'pairs' },
      row('판의 이름', short(commit)),
      x.page
        ? null
        : row(
            '공개된 게임',
            !next
              ? '살피면 보인다'
              : !open
                ? '알 수 없음'
                : open.same
                  ? '이것과 같다'
                  : open.commit
                    ? short(open.commit)
                    : '이것과 다르다',
          ),
    ),
    h('p', { class: 'dim' }, '게임에는 버전 번호가 없어 날짜와 판의 이름으로 알아본다.'),
  ];
}
// 두 갈래를 한 모양으로: { key, name, mark, title, day, items: [{ kind, text, go }] }
const opsRows = () =>
  [...(x.next?.to ? x.next.list.map((v) => ({ ...v, later: true })) : []), ...x.list].map((v) => ({
    key: v.v,
    name: `v${v.v}`,
    now: v.v === x.v,
    later: v.later,
    title: v.title,
    day: v.day.replaceAll('-', '. '),
    items: v.items.filter((i) => !kind || i.kind === kind),
  }));
function gameRows() {
  const { news, log, next } = x.game,
    later = next?.to ? next : { news: [], log: [] };
  if (kind !== 'log')
    return [...later.news.map((n) => ({ ...n, later: true })), ...news].map((n) => ({
      key: String(n.id),
      name: n.name,
      now: n === news[0],
      later: n.later,
      title: n.say,
      day: n.day.replaceAll('.', '. '),
      items: n.list.map((text) => ({ text })),
    }));
  const days = new Map();
  for (const [l, late] of [
    [later.log, true],
    [log, false],
  ])
    for (const c of l) {
      const day = dayOf(c.at),
        key = `${day}${late}`;
      if (!days.has(key)) days.set(key, { key, name: day, later: late, title: '', day: '', items: [] });
      days.get(key).items.push({ sha: short(c.sha), text: c.text });
    }
  return [...days.values()];
}
function rows() {
  const q = find.trim().toLowerCase(),
    l = (which === 'ops' ? opsRows() : gameRows())
      .map((v) => ({
        ...v,
        items: v.items.filter((i) => !q || `${v.name} ${v.title} ${i.text}`.toLowerCase().includes(q)),
      }))
      .filter((v) => v.items.length);
  if (!l.length) return [h('div', { class: 'empty' }, icon('search'), '찾는 것이 없다')];
  return l.map((v) =>
    h(
      'article',
      { class: v.now ? 'vone now' : 'vone', 'data-v': v.key },
      h(
        'header',
        {},
        h('h3', {}, v.name),
        v.now
          ? badge(which === 'ops' ? '지금 쓰는 버전' : '가장 최근 소식', 'good', 'check')
          : v.later
            ? badge('아직 받지 않음', 'warn')
            : null,
        h('time', {}, v.day),
      ),
      v.title ? h('b', {}, v.title) : null,
      h(
        'ul',
        {},
        v.items.map((i) =>
          h(
            'li',
            { class: i.kind || i.sha ? '' : 'plain' },
            i.kind ? badge(...KINDS[i.kind]) : i.sha ? h('code', {}, i.sha) : null,
            h('span', {}, i.text),
            i.go && !v.later && !x.page ? btn(GO[i.go], () => go(i.go), { icon: 'arrow-right', class: 'vgo' }) : null,
          ),
        ),
      ),
    ),
  );
}
const list = () => {
  $('vlist').replaceChildren(...rows());
  document
    .querySelectorAll('[data-kind]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
};
const KIND = {
  ops: [['', ['모두', '', 'list-checks']], ...Object.entries(KINDS)],
  game: [
    ['', ['새 소식', '', 'sparkles']],
    ['log', ['작업 기록', '', 'wrench']],
  ],
};
function draw() {
  if ($('vtab').hidden || !x) return;
  $('vside').replaceChildren(
    h(
      'div',
      { class: 'chips two' },
      [
        ['ops', '운영툴', 'tag'],
        ['game', '게임', 'gamepad-2'],
      ].map(([k, name, pic]) =>
        btn(
          name,
          () => {
            which = k;
            kind = find = '';
            $('vmain').replaceChildren();
            draw();
          },
          { icon: pic, 'data-which': k, 'aria-pressed': String(k === which) },
        ),
      ),
    ),
    ...(which === 'ops' ? sideOps() : sideGame()).filter(Boolean),
  );
  if (!$('vlist'))
    $('vmain').replaceChildren(
      h(
        'div',
        { class: 'vtop' },
        h('h1', {}, which === 'ops' ? '운영툴에서 달라진 것' : '게임에서 달라진 것'),
        h('input', {
          type: 'search',
          id: 'vfind',
          placeholder: '기능 찾기',
          'aria-label': '달라진 것 찾기',
          oninput: (e) => ((find = e.target.value), list()),
        }),
        h(
          'div',
          { class: 'vkinds' },
          KIND[which].map(([k, [name, , pic]]) => btn(name, () => ((kind = k), list()), { icon: pic, 'data-kind': k })),
        ),
      ),
      h('div', { id: 'vlist' }),
    );
  list();
}
export function openVersion() {
  if (!x) return;
  kept((l) => l.setItem(SEEN, x.v));
  mark();
  draw();
}
export async function startVersion(open) {
  go = open;
  $('ver').onclick = () => open('version');
  try {
    x = await api('/api/version');
  } catch (e) {
    return say(e.message);
  }
  mark();
  draw();
  const took = kept((l) => l.getItem('took'));
  if (took) {
    kept((l) => l.removeItem('took'));
    which = 'game';
    open('version');
    say(took === '1' ? '새 게임으로 바꿨다' : '새 게임이 열리지 않아 쓰던 게임으로 돌아왔다');
  }
  // 켤 때 한 번만 새 버전이 있는지 본다. 막히면 조용히 넘어간다
  if (!x.installed || x.next) return;
  try {
    Object.assign(x, await api('/api/version/look', {}));
    mark();
    draw();
  } catch {
    /* 누르면 다시 살필 수 있다 */
  }
}
