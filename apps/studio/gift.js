// 선물 보내기 판. 받을 곳을 고르고, 보낼 것을 담고, 시험 마을에 보내 본다. 보낼 수 있는 것의 목록은 게임이 내놓는다
import { badge, icon } from './icons.js';
import { drawPlace } from './look.js';
import { openBags } from './bags.js';
import { openReal } from './gift-real.js';
import { BY, MOST, giftDoc, matches, sayItem } from '/gifts.mjs';
export function openGift({ h, btn, $, run, say, names, groups, homes, page, service, link, again }) {
  const g = { to: { all: true, by: 'any', name: '' }, from: '큰 하늘 신', note: '', items: [] };
  let kind = 'goods',
    find = '',
    real = false; // 진짜 게임에 보내는 중인가. 판을 떠나면 시험 마을로 돌아온다
  const label = (text, ...kids) => h('label', { class: 'field' }, h('span', {}, text), ...kids),
    opts = (l, v) => l.map((o) => h('option', { value: o.id, selected: String(o.id) === String(v) }, o.name)),
    group = () => groups().find((x) => x.kind === kind) ?? groups()[0];
  const same = (a, b) => ['kind', 'id', 'el', 'lv', 'dye'].every((k) => a[k] === b[k]),
    ready = () => g.items.length > 0 && (g.to.all || (names() && matches(names(), g.to.by, g.to.name)));
  const send = () => ({
    to: g.to.all ? { all: true } : { by: g.to.by, name: g.to.name },
    from: g.from,
    note: g.note,
    items: g.items,
    ...(wraps() && g.wrap ? { wrap: g.wrap } : {}),
  });
  const wraps = () => (homes()?.wraps?.c?.length && homes().wraps.p?.length ? homes().wraps : null);
  function cover() {
    const w = wraps(),
      box = $('gwrap');
    if (!w || !box) return;
    const c = h(
        'select',
        {
          id: 'gw-c',
          'aria-label': '보자기의 색',
          onchange: () => {
            g.wrap = c.value ? { c: c.value, p: p.value || w.p[0].id } : undefined;
            cover();
            place();
          },
        },
        opts([{ id: '', name: '늘 쓰던 조각보' }, ...w.c], g.wrap?.c ?? ''),
      ),
      p = h(
        'select',
        {
          id: 'gw-p',
          'aria-label': '보자기의 무늬',
          disabled: !g.wrap,
          onchange: () => {
            g.wrap = { ...g.wrap, p: p.value };
            place();
          },
        },
        opts(w.p, g.wrap?.p),
      );
    box.replaceChildren(c, p);
  }
  const live = openReal({
    h,
    btn,
    $,
    run,
    say,
    g,
    wrap: () => (wraps() && g.wrap ? { wrap: g.wrap } : {}),
    groups,
    homes,
    label,
    opts,
    changed: () => basket(),
    again: () => again(),
  });
  const bags = openBags({
    h,
    btn,
    $,
    say,
    g,
    groups,
    redraw: () => {
      if ($('gnote')) $('gnote').value = g.note;
      cover();
      if (kind === 'bag') shelf();
      $('gbag')?.replaceChildren(...bags.foot());
      basket();
    },
  });
  function put(x, n) {
    const top = groups().find((k) => k.kind === x.kind).most,
      had = g.items.find((y) => same(x, y));
    if (!had && g.items.length >= MOST) return say(`한 번에 ${MOST}가지까지 담는다`);
    if (had && had.n >= top) return say(top === 1 ? '이미 담았다' : `한 번에 ${top}까지 담는다`);
    if (had) had.n = Math.min(top, had.n + n);
    else g.items.push({ ...x, n: Math.min(top, n) });
    basket();
    say(`담았다: ${sayItem(had ?? g.items.at(-1), groups())}`);
  }
  // 받을 곳. 시험 마을에서는 지금 노는 마을 하나에서만 찾는다
  function place() {
    if (real) return live.place();
    const v = names(),
      all = g.to.all,
      hit = v && !all && matches(v, g.to.by, g.to.name),
      asked = g.to.name.trim();
    if (!$('gfound')) return;
    $('gwho').hidden = all;
    document
      .querySelectorAll('[data-to]')
      .forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.to === 'all') === all)));
    $('gfound').replaceChildren(
      ...(all || hit
        ? [
            h(
              'div',
              { class: 'home' },
              h('b', {}, v?.tribe ?? '시험 마을'),
              h('span', {}, v ? `마을 ${v.village} · 신 ${v.god}` : ''),
            ),
          ]
        : [
            h(
              'p',
              { class: 'dim' },
              asked ? '이 이름은 시험 마을에 없다' : '이름의 일부나 첫소리를 적는다 (예: ㅁㄱㅂㅈ)',
            ),
          ]),
    );
    $('gsend').disabled = !ready();
    $('gtake').disabled = !g.items.length || (!all && !asked);
  }
  function basket() {
    if (!$('gbasket')) return;
    $('gcount').replaceChildren(
      icon('shopping-basket'),
      '담은 것',
      badge(`${g.items.length}가지`, g.items.length ? 'info' : ''),
    );
    $('gbasket').replaceChildren(
      ...(g.items.length
        ? g.items.map((x, i) =>
            h(
              'li',
              { class: 'row' },
              h('span', { style: 'flex:1' }, sayItem(x, groups())),
              i
                ? btn(
                    '앞으로',
                    () => {
                      g.items = [...g.items];
                      [g.items[i - 1], g.items[i]] = [g.items[i], g.items[i - 1]];
                      basket();
                    },
                    { 'aria-label': `${sayItem(x, groups())} 앞으로` },
                  )
                : null,
              btn(
                '빼기',
                () => {
                  g.items = g.items.filter((y) => y !== x);
                  basket();
                },
                { 'aria-label': `${sayItem(x, groups())} 빼기` },
              ),
            ),
          )
        : [h('li', { class: 'dim' }, '아직 없다. 위에서 골라 담는다')]),
    );
    place();
  }
  function shelf() {
    $('gshelf').classList.toggle('bags', kind === 'bag');
    if (kind === 'bag') {
      document
        .querySelectorAll('[data-gift]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gift === 'bag')));
      $('gpick').replaceChildren();
      return $('gshelf').replaceChildren(...bags.shelf(find.replace(/\s+/g, '')));
    }
    const k = group(),
      q = find.replace(/\s+/g, ''),
      l = k.items.filter((x) => (x.name + x.note).replace(/\s+/g, '').includes(q)),
      chosen = () => Object.fromEntries(Object.keys(k.pick ?? {}).map((f) => [f, +$('gp-' + f).value]));
    document
      .querySelectorAll('[data-gift]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gift === k.kind)));
    const keep = Object.fromEntries(['el', 'lv', 'dye', 'n'].map((f) => [f, $('gp-' + f)?.value])),
      TITLE = { el: '속성', lv: '단계', dye: '빛깔' };
    $('gpick').replaceChildren(
      ...Object.entries(k.pick ?? {}).map(([f, o]) =>
        label(TITLE[f] ?? f, h('select', { id: 'gp-' + f }, opts(o, keep[f]))),
      ),
      ...(k.most > 1
        ? [
            label(
              `수 (${k.most}까지)`,
              h('input', {
                id: 'gp-n',
                type: 'number',
                min: 1,
                max: k.most,
                value: Math.min(k.most, +keep.n || (k.most > 100 ? 50 : 1)),
              }),
            ),
          ]
        : []),
    );
    $('gshelf').replaceChildren(
      ...(k.shut ? [h('p', { class: 'dim', id: 'gshut', role: 'status' }, k.shut)] : []),
      ...l.map((x) =>
        h(
          'button',
          {
            type: 'button',
            'data-item': x.id,
            title: k.shut ?? x.note,
            disabled: !!k.shut,
            onclick: () => {
              const n = k.most > 1 ? Math.floor(+$('gp-n').value) : 1;
              if (!(n >= 1)) return say('수를 적는다');
              put({ kind: k.kind, id: x.id, ...chosen() }, n);
            },
          },
          h('b', {}, x.name),
          x.note ? h('small', {}, x.note) : null,
        ),
      ),
      ...(l.length ? [] : [h('p', { class: 'dim' }, '찾는 것이 없다')]),
    );
  }
  async function take() {
    const t = JSON.stringify(giftDoc(send(), `gift-${Date.now().toString(36)}`), null, 2) + '\n';
    if (page()) {
      try {
        await navigator.clipboard.writeText(t);
        say('자료를 복사했다');
      } catch {
        say('복사하지 못했다. 이 브라우저가 막았다');
      }
      return;
    }
    const a = h('a', { href: URL.createObjectURL(new Blob([t], { type: 'application/json' })), download: 'gift.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say('gift.json 파일로 받았다');
  }
  // 어디로 가는지 늘 글로 보인다
  function whereto() {
    const s = service();
    return h(
      'div',
      { id: 'gwhere', class: real ? 'real' : '' },
      h(
        'div',
        { class: 'chips two' },
        btn('시험 마을', () => turn(false), { 'data-real': 'no', 'aria-pressed': String(!real) }),
        btn('진짜 게임', () => turn(true), { 'data-real': 'yes', 'aria-pressed': String(real), disabled: !s?.on }),
      ),
      real
        ? h('p', { role: 'status' }, h('b', {}, '진짜 게임이다. 이용자에게 간다. '), s.host)
        : h('p', { class: 'dim' }, s?.on ? '시험 마을에만 간다.' : `시험 마을에만 간다. ${s?.why ?? ''}`),
      s?.on ? null : link(),
    );
  }
  function turn(to) {
    real = to;
    again();
    if (real) live.open();
  }
  const panel = () => [
    h('h2', {}, '선물 보내기'),
    ...(page() ? [] : [whereto()]),
    ...(groups().length
      ? [
          h(
            'section',
            { class: 'gcol' },
            h('h3', {}, '1. 받을 곳'),
            ...(real
              ? live.to()
              : [
                  h(
                    'div',
                    { class: 'chips two' },
                    btn(
                      '모두에게',
                      () => {
                        g.to.all = true;
                        place();
                      },
                      { 'data-to': 'all' },
                    ),
                    btn(
                      '이름으로 찾기',
                      () => {
                        g.to.all = false;
                        place();
                        $('gname').focus();
                      },
                      { 'data-to': 'name' },
                    ),
                  ),
                  h(
                    'div',
                    { id: 'gwho', class: 'row' },
                    h(
                      'select',
                      {
                        id: 'gby',
                        'aria-label': '어느 이름',
                        onchange: () => {
                          g.to.by = $('gby').value;
                          place();
                        },
                      },
                      opts(
                        Object.entries(BY).map(([id, name]) => ({ id, name })),
                        g.to.by,
                      ),
                    ),
                    h('input', {
                      id: 'gname',
                      type: 'search',
                      maxLength: 20,
                      value: g.to.name,
                      placeholder: '이름 찾기',
                      'aria-label': '받을 곳의 이름',
                      oninput: () => {
                        g.to.name = $('gname').value;
                        place();
                      },
                    }),
                  ),
                  h('div', { id: 'gfound', role: 'status' }),
                ]),
          ),
          h(
            'section',
            { class: 'gcol' },
            h('h3', {}, '2. 보낼 것'),
            h(
              'div',
              { class: 'chips' },
              [{ kind: 'bag', name: '보따리' }, ...groups()].map((k) =>
                btn(
                  k.name,
                  () => {
                    kind = k.kind;
                    find = '';
                    $('gfind').value = '';
                    if ($('gp-n')) $('gp-n').value = '';
                    shelf();
                  },
                  { 'data-gift': k.kind },
                ),
              ),
            ),
            h('div', { id: 'gpick' }),
            h('input', {
              id: 'gfind',
              type: 'search',
              placeholder: '이 묶음에서 찾기',
              'aria-label': '보낼 것 찾기',
              value: find,
              oninput: () => {
                find = $('gfind').value;
                shelf();
              },
            }),
            h('div', { id: 'gshelf' }),
          ),
          h(
            'section',
            { class: 'gcol' },
            h('h3', { id: 'gcount' }),
            h('ul', { id: 'gbasket' }),
            h('div', { id: 'gbag' }, bags.foot()),
            h('h3', {}, '3. 전하는 말'),
            label(
              '보내는 이',
              h('input', {
                id: 'gfrom',
                maxLength: 12,
                value: g.from,
                oninput: () => {
                  g.from = $('gfrom').value;
                },
              }),
            ),
            label(
              '한마디 (없어도 된다)',
              h('input', {
                id: 'gnote',
                maxLength: 60,
                value: g.note,
                placeholder: '새해 복 많이 받으세요',
                oninput: () => {
                  g.note = $('gnote').value;
                },
              }),
            ),
            ...(wraps() ? [label('보자기', h('div', { id: 'gwrap', class: 'row' }))] : []),
            ...(real
              ? live.end()
              : [
                  h(
                    'div',
                    { class: 'row', style: 'margin-top:12px' },
                    btn(
                      '시험 마을에 보내기',
                      async () => {
                        if (await run({ type: 'gift', gift: send() }, '선물이 우편함에 왔다')) {
                          g.items = [];
                          basket();
                        }
                      },
                      { id: 'gsend', class: 'main' },
                    ),
                    btn(page() ? '자료 복사' : '파일로 받기', take, { id: 'gtake' }),
                  ),
                  h(
                    'p',
                    { class: 'dim' },
                    h('b', {}, '시험 마을에만 간다. '),
                    page() ? '이 화면에서는 진짜 게임에 보낼 수 없다.' : '이용자에게는 가지 않는다.',
                  ),
                ]),
          ),
          ...(real ? [live.past()] : []),
        ]
      : [h('p', { class: 'dim' }, '게임이 뜨면 보낼 수 있는 것이 나온다.')]),
  ];
  return {
    panel,
    // 되돌리기가 기억할 모습. 이미 보낸 선물은 들어 있지 않다
    get: () => ({ ...g, real, live: live.get(), bags: bags.get() }),
    put: ({ to, from, note, items, wrap, live: l, bags: b }) => {
      Object.assign(g, { to, from, note, items, wrap });
      live.set(l);
      bags.set(b);
      again();
    },
    // 「이용자」 탭에서 보던 마을을 받을 곳으로 채워 연다. 보내기는 여느 선물과 같은 차례를 밟는다
    sendTo: (home) => {
      real = true;
      live.aim(home);
      again();
      live.open();
    },
    leave: () => {
      real = false;
    },
    draw: () => {
      document.body.classList.toggle('realgame', real);
      drawPlace();
      if (!$('gshelf')) return;
      shelf();
      cover();
      basket();
    },
    place,
  };
}
