// 보따리 선반: 담기, 고치기, 복사, 보관. 만들고 고치는 일은 「담은 것」에서 한다. 이 브라우저에만 적어 둔다
import { BAGS, isBag, pour, sayItem, startBags } from '/gifts.mjs';
import { kept } from './dom.js';
const KEY = 'ops-bags';
export function openBags({ h, btn, $, say, g, groups, redraw }) {
  let edit = null, // 고치는 중인 보따리
    away = false; // 보관한 것을 보는 중인가
  const read = () => {
      const l = kept((s) => JSON.parse(s.getItem(KEY)));
      return Array.isArray(l) ? l.filter(isBag) : startBags(groups());
    },
    write = (l) => {
      const ok = kept((s) => (s.setItem(KEY, JSON.stringify(l)), true));
      if (!ok) say('적어 두지 못했다. 이 브라우저가 막았다');
      return ok;
    },
    change = (id, f) => write(read().flatMap((b) => (b.id === id ? f(b) : [b]))) && redraw(),
    fresh = () => `b${Date.now().toString(36)}`;
  function add(b) {
    const r = pour(g.items, b, groups());
    if (r.why) return say(r.why);
    g.items = r.items;
    if (!g.note && b.note) g.note = b.note;
    g.wrap ??= b.wrap;
    redraw();
    say(`담았다: ${b.name}`);
  }
  function open(b) {
    if (g.items.length) return say('담은 것을 먼저 비운다');
    const l = b.items.filter((x) => groups().some((k) => k.kind === x.kind && k.items.some((i) => i.id === x.id)));
    g.items = structuredClone(l);
    g.note = b.note;
    g.wrap = b.wrap;
    edit = { id: b.id, name: b.name };
    redraw();
    say(l.length < b.items.length ? '지금 게임에 없는 것은 뺐다' : `고친다: ${b.name}`);
  }
  function save() {
    const name = $('bname').value.trim(),
      l = read();
    if (!name) return say('보따리의 이름을 적는다');
    if (!g.items.length) return say('담은 것이 없다');
    if (l.some((b) => b.name === name && b.id !== edit?.id)) return say('같은 이름의 보따리가 있다');
    if (!edit && l.length >= BAGS) return say(`보따리는 ${BAGS}개까지 모아 둔다`);
    const b = { id: edit?.id ?? fresh(), name, note: g.note.trim(), items: structuredClone(g.items), wrap: g.wrap };
    if (!write(edit ? l.map((x) => (x.id === edit.id ? { ...x, ...b } : x)) : [...l, b])) return;
    if (edit) g.items = [];
    edit = null;
    redraw();
    say(`보따리를 적어 두었다: ${name}`);
  }
  const card = (b) =>
    h(
      'div',
      { class: 'bag', 'data-bag': b.id },
      h('b', {}, b.name),
      b.use ? h('small', {}, b.use) : null,
      h('span', {}, b.items.map((x) => sayItem(x, groups())).join(', ')),
      h(
        'div',
        { class: 'row' },
        ...(b.away
          ? [btn('꺼내기', () => change(b.id, (x) => [{ ...x, away: false }]))]
          : [
              btn('담기', () => add(b), { class: 'main' }),
              btn('고치기', () => open(b)),
              btn('복사', () => {
                const l = read();
                if (l.length >= BAGS) return say(`보따리는 ${BAGS}개까지 모아 둔다`);
                let name = `${b.name} 사본`;
                for (let i = 2; l.some((x) => x.name === name); i++) name = `${b.name} 사본 ${i}`;
                change(b.id, (x) => [x, { ...structuredClone(x), id: fresh(), name }]);
              }),
              btn('보관', () => change(b.id, (x) => [{ ...x, away: true }])),
            ]),
      ),
    );
  return {
    get: () => ({ edit, l: kept((s) => s.getItem(KEY)) }),
    set: ({ edit: e, l }) => {
      edit = e;
      kept((s) => (l === null ? s.removeItem(KEY) : s.setItem(KEY, l)));
    },
    shelf: (q) => {
      const all = read(),
        l = all.filter((b) => !!b.away === away && b.name.replace(/\s+/g, '').includes(q)),
        n = all.filter((b) => b.away).length;
      return [
        ...l.map(card),
        l.length ? null : h('p', { class: 'dim' }, '보따리가 없다'),
        n || away
          ? btn(away ? '쓰는 보따리 보기' : `보관한 보따리 ${n}개`, () => {
              away = !away;
              redraw();
            })
          : null,
      ].filter(Boolean);
    },
    // 담은 것 아래: 이대로 보따리로 적어 두거나, 고치던 보따리를 저장한다
    foot: () => [
      ...(edit ? [h('p', { id: 'bedit' }, h('b', {}, `보따리 고치는 중: ${edit.name}`))] : []),
      h(
        'div',
        { class: 'row' },
        h('input', {
          id: 'bname',
          maxLength: 20,
          value: edit?.name ?? '',
          placeholder: '보따리 이름',
          'aria-label': '보따리 이름',
        }),
        btn(edit ? '저장' : '보따리로 적어 두기', save, { id: 'bsave' }),
        edit
          ? btn('그만두기', () => {
              edit = null;
              g.items = [];
              redraw();
            })
          : null,
      ),
    ],
  };
}
