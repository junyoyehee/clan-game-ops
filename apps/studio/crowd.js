// 조건으로 받을 마을 고르기. 고른 조건을 문장으로 보이고, 진짜 게임에 몇 곳인지 묻는다. 세어 본 조건만 보낼 수 있다
import { FIELDS, GOT, PARTS, idsIn, onlyBack, refuseRule, sayRule } from '/audience.mjs';
import { kept } from './dom.js';
const KEY = 'ops-crowds';
export function openCrowd({ h, btn, $, say, opts, post, kit, sent, giftName, changed }) {
  let rows = [],
    seen = null, // 세어 본 결과. 조건을 고치면 버린다
    busy = false,
    turn = 0;
  const rule = () =>
    Object.fromEntries(Object.keys(PARTS).map((k) => [k, rows.filter((r) => r.part === k).map((r) => r.c)]));
  const start = {
    pick: () => ({ is: [] }),
    span: () => ({}),
    days: () => ({ op: 'in', days: 7 }),
    range: () => ({}),
    has: () => ({ is: true }),
    gift: () => ({ id: sent()[0]?.id ?? '', is: 'got' }),
    id: () => ({ is: [] }),
  };
  const fresh = (f) => ({ f, ...start[FIELDS[f].kind]() });
  const saved = () => kept((s) => JSON.parse(s.getItem(KEY) ?? '[]')) ?? [],
    save = (l) => kept((s) => s.setItem(KEY, JSON.stringify(l)));
  function touch() {
    turn++;
    busy = false;
    seen = null;
    tell();
  }
  const set = (c, k, v) => {
    if (v === undefined) delete c[k];
    else c[k] = v;
    touch();
  };
  const input = (name, value, on, more) => {
    const e = h('input', { 'aria-label': name, value: value ?? '', oninput: () => on(e.value), ...more });
    return e;
  };
  const choose = (name, l, v, on, more = {}) => {
    const e = h('select', { 'aria-label': name, onchange: () => on(e.value), ...more }, opts(l, v));
    return e;
  };
  const number = (v) => (v.trim() === '' ? undefined : Number(v));
  function value(c) {
    const f = FIELDS[c.f];
    if (f.kind === 'pick')
      return [
        h(
          'div',
          { class: 'oneof' },
          (kit()?.[f.from] ?? []).map((o) => {
            const e = h('input', {
              type: 'checkbox',
              checked: c.is.includes(o.id),
              onchange: () => set(c, 'is', e.checked ? [...c.is, o.id] : c.is.filter((x) => x !== o.id)),
            });
            return h('label', {}, e, o.name);
          }),
        ),
      ];
    if (f.kind === 'span')
      return [
        input('이날부터', c.from, (v) => set(c, 'from', v || undefined), { type: 'date' }),
        input('이날까지', c.to, (v) => set(c, 'to', v || undefined), { type: 'date' }),
      ];
    if (f.kind === 'days')
      return [
        input('며칠', c.days, (v) => set(c, 'days', number(v)), { type: 'number', min: 1, max: 999 }),
        choose(
          '들어왔는가',
          [
            { id: 'in', name: '일 안에 들어옴' },
            { id: 'out', name: '일 넘게 쉬는 중' },
          ],
          c.op,
          (v) => set(c, 'op', v),
        ),
      ];
    if (f.kind === 'range')
      return [
        input(`${f.name} 이상`, c.min, (v) => set(c, 'min', number(v)), {
          type: 'number',
          min: 0,
          placeholder: '이상',
        }),
        input(`${f.name} 이하`, c.max, (v) => set(c, 'max', number(v)), {
          type: 'number',
          min: 0,
          placeholder: '이하',
        }),
      ];
    if (f.kind === 'has')
      return [
        choose(
          f.name,
          [
            { id: 'yes', name: '있음' },
            { id: 'no', name: '없음' },
          ],
          c.is ? 'yes' : 'no',
          (v) => set(c, 'is', v === 'yes'),
        ),
      ];
    if (f.kind === 'gift')
      return [
        choose(
          '어느 선물',
          c.id && !sent().some((x) => x.id === c.id) ? [{ id: c.id, name: giftName(c.id) }, ...sent()] : sent(),
          c.id,
          (v) => set(c, 'id', v),
        ),
        choose(
          '받았는가',
          Object.entries(GOT).map(([id, name]) => ({ id, name })),
          c.is,
          (v) => set(c, 'is', v),
        ),
      ];
    const e = h('textarea', {
      rows: 3,
      'aria-label': '마을 번호',
      placeholder: '마을 번호를 붙여 넣는다',
      value: c.is.join('\n'),
      oninput: () => set(c, 'is', idsIn(e.value)),
    });
    return [e];
  }
  const row = (r) =>
    h(
      'div',
      { class: 'cond' },
      choose(
        '묶는 법',
        Object.entries(PARTS).map(([id, name]) => ({ id, name })),
        r.part,
        (v) => {
          r.part = v;
          touch();
        },
      ),
      choose(
        '무엇으로',
        Object.entries(FIELDS).map(([id, f]) => ({ id, name: f.name })),
        r.c.f,
        (v) => {
          r.c = fresh(v);
          touch();
          draw();
        },
      ),
      btn(
        '빼기',
        () => {
          rows = rows.filter((x) => x !== r);
          touch();
          draw();
        },
        { 'aria-label': '이 조건 빼기' },
      ),
      h('div', { class: 'vals' }, value(r.c)),
    );
  async function count() {
    const no = refuseRule(rule(), kit());
    if (no) return say(no);
    const my = ++turn;
    busy = true;
    tell();
    try {
      const x = await post('crowd', { rule: rule() });
      if (my !== turn) return;
      seen = x;
      say(`${x.count.toLocaleString('ko-KR')}곳이 맞는다`);
    } catch (e) {
      if (my !== turn) return;
      say(e.message);
    }
    busy = false;
    tell();
  }
  function tell() {
    if (!$('csay')) return;
    const no = refuseRule(rule(), kit()),
      warn = [];
    $('csay').textContent = no ?? sayRule(rule(), kit(), giftName);
    $('csay').classList.toggle('dim', !!no);
    $('ccount').disabled = !!no || busy;
    $('ckeep').disabled = !!no;
    if (seen && !seen.count) warn.push('맞는 마을이 하나도 없다. 조건을 다시 본다');
    if (seen && seen.total && seen.count * 2 > seen.total)
      warn.push(`모든 마을 ${seen.total.toLocaleString('ko-KR')}곳의 절반이 넘는다. 조건이 맞는지 본다`);
    if (!no && onlyBack(rule())) warn.push('쉬다 온 이용자에게만 간다. 늘 놀던 이용자에게 줄 것도 함께 정한다');
    $('cfound').replaceChildren(
      ...(busy
        ? [h('p', { class: 'dim' }, '세는 중이다…')]
        : seen
          ? [
              h('p', {}, h('b', { class: 'big' }, `${seen.count.toLocaleString('ko-KR')}곳`), '이 맞는다'),
              ...(seen.sample.length ? [h('p', { class: 'dim' }, '이런 마을이다')] : []),
              ...seen.sample.map((p) =>
                h('p', { class: 'eg' }, h('b', {}, p.tribe || '이름 없는 부족'), ` 마을 ${p.village} · 신 ${p.god}`),
              ),
            ]
          : []),
      ...warn.map((t) => h('p', { class: 'warn' }, t)),
    );
    changed();
  }
  function draw() {
    if (!$('crows')) return;
    $('crows').replaceChildren(...rows.map(row));
    const l = saved();
    $('csaved').replaceChildren(
      h('option', { value: '' }, l.length ? '담아 둔 조건 열기' : '담아 둔 조건이 없다'),
      ...l.map((x, i) => h('option', { value: String(i) }, x.name)),
    );
    tell();
  }
  function keep() {
    // 마을 번호는 이용자의 것이라 이 브라우저에도 남기지 않는다
    if (rows.some((r) => FIELDS[r.c.f].kind === 'id')) return say('직접 고른 마을이 든 조건은 담아 두지 않는다');
    const name = $('cname').value.trim();
    if (!name) return say('담아 둘 이름을 적는다');
    save([...saved().filter((x) => x.name !== name), { name, rows }].slice(-20));
    draw();
    say(`담아 두었다: ${name}`);
  }
  const panel = () => [
    h('div', { id: 'crows' }),
    h(
      'div',
      { class: 'row' },
      btn(
        '조건 더하기',
        () => {
          rows.push({ part: 'all', c: fresh('region') });
          touch();
          draw();
        },
        { id: 'cadd' },
      ),
      h('select', {
        id: 'csaved',
        'aria-label': '담아 둔 조건',
        onchange: () => {
          const x = saved()[+$('csaved').value];
          if (!x) return;
          rows = x.rows;
          touch();
          draw();
        },
      }),
    ),
    h('p', { id: 'csay' }),
    h('div', { class: 'row' }, btn('몇 곳인지 보기', count, { id: 'ccount' })),
    h('div', { id: 'cfound', role: 'status' }),
    h(
      'div',
      { class: 'row' },
      h('input', { id: 'cname', maxLength: 20, placeholder: '이 조건의 이름', 'aria-label': '이 조건의 이름' }),
      btn('담아 두기', keep, { id: 'ckeep' }),
    ),
  ];
  return {
    panel,
    draw,
    rows: () => rows,
    seen: () => seen,
    say: () => sayRule(rule(), kit(), giftName),
    // 바로잡는 선물의 받을 곳을 채운다. 고르는 이가 더 고칠 수 있다
    put: (l) => {
      rows = l;
      touch();
      draw();
    },
    forget: () => touch(),
  };
}
