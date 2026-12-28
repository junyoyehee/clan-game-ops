// 큰 설정 판. 값을 그래프로 끌어 고쳐 담아 두고, 한 번에 시험 마을에 넣는다. 담아 둔 것은 이 브라우저에만 있다.
import { guess, icon, relabel } from './icons.js';
import { memory, refresh } from './undo.js';
import { fit, kindOf, level, openHelp, readOut, said, sheet, topOf, within } from '/sheet.mjs';
const FIRST = '많이 쓰는 값',
  CHANGED = '바꾼 값',
  NS = 'http://www.w3.org/2000/svg';
export function openTune({ h, btn, $, kept, draft, preview, state, values }) {
  let help = openHelp(null),
    bag = {},
    group = null,
    sec = 0,
    hunt = '',
    open = null,
    mine = null,
    why = '';
  const all = () => values(),
    at = (id) => all().find((v) => v.id === id),
    get = (v) => bag[v.id] ?? v.value,
    moved = (v) => get(v) !== v.base,
    name = () => `tune-${state().commit}`,
    bagged = () => Object.keys(bag).length;
  const svg = (tag, props, ...kids) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, x] of Object.entries(props)) e.setAttribute(k, x);
    e.append(...kids);
    return e;
  };
  const keep = () => kept((l) => (bagged() ? l.setItem(name(), JSON.stringify(bag)) : l.removeItem(name())));
  function load() {
    mine = name();
    bag = {};
    try {
      for (const [id, x] of Object.entries(JSON.parse(kept((l) => l.getItem(mine))) ?? {})) {
        const v = at(id);
        if (v && fit(v, x) === x && x !== v.value) bag[id] = x;
      }
    } catch {
      /* 깨진 것은 버린다 */
    }
  }
  // 담아 둔 것도 하나씩 되돌린다. 게임에 넣은 뒤에는 넣은 것을 되돌린다
  const past = memory({
    name: '담아 둔 값',
    key: () => mine,
    get: () => bag,
    put: (x) => {
      bag = x;
      why = '';
      keep();
      draw();
    },
  });
  const redraws = new Map(); // 값마다 그 값을 보여 주는 곳들
  const watch = (id, f) => {
    if (!redraws.has(id)) redraws.set(id, []);
    redraws.get(id).push(f);
    f();
  };
  // 고친 값은 담아 두기만 한다. 게임에는 「시험 마을에 넣기」를 눌러야 들어간다
  function put(v, x) {
    x = fit(v, x);
    if (x === undefined) return;
    putAll(
      v.sum
        ? level(
            all().filter((o) => o.sum === v.sum),
            get,
            v.id,
            x,
          )
        : { [v.id]: x },
    );
  }
  function putAll(set) {
    for (const [id, x] of Object.entries(set))
      if (x === at(id).value) delete bag[id];
      else bag[id] = x;
    why = '';
    keep();
    for (const id of Object.keys(set)) for (const f of redraws.get(id) ?? []) f();
    foot();
    if (open in set) info();
  }
  // 합이 정해진 묶음은 함께 돌아간다
  const back = (v) =>
    putAll(
      Object.fromEntries(
        all()
          .filter((o) => (v.sum ? o.sum === v.sum : o.id === v.id))
          .map((o) => [o.id, o.base]),
      ),
    );
  // 한 장의 값을 모두 같은 만큼 올리고 내린다. 작은 정수도 한 걸음은 움직인다
  const scale = (items, k) =>
    putAll(
      Object.fromEntries(
        items.map(({ v }) => {
          const was = get(v),
            x = fit(v, was * k);
          return [v.id, x === was && was ? fit(v, was + Math.sign((k - 1) * was) * v.step) : x];
        }),
      ),
    );
  const pick = (v, card) => {
    if (open !== v.id || !$('tinfo').dataset.id) {
      open = v.id;
      info();
    }
    document.querySelectorAll('#tcards .card').forEach((c) => c.classList.toggle('on', c === card));
    if (innerWidth <= 1000 && card && card.nextSibling !== $('tinfo')) card.after($('tinfo'));
  };
  // 숫자가 아닌 값의 손잡이: 단추 줄, 고르는 칸, 켜고 끄기, 글, 색
  function control(v, label) {
    if (!v.type) return input(v, label);
    const props = { 'aria-label': label, 'data-tune': v.id },
      touch = (e) => pick(v, e.closest('.card'));
    let e, paint;
    if (v.type === 'pick' && v.picks.length < 7) {
      const l = v.picks.map((p) =>
        h(
          'button',
          {
            type: 'button',
            'data-pick': p.value,
            onclick: () => {
              put(v, p.value);
              touch(e);
            },
          },
          p.name,
        ),
      );
      e = h('div', { class: 'picks', role: 'group', ...props }, l);
      paint = () => l.forEach((b, i) => b.setAttribute('aria-pressed', String(v.picks[i].value === get(v))));
    } else if (v.type === 'pick') {
      e = h(
        'select',
        { ...props, onchange: () => put(v, v.picks[e.selectedIndex].value) },
        v.picks.map((p) => h('option', {}, p.name)),
      );
      paint = () => (e.selectedIndex = v.picks.findIndex((p) => p.value === get(v)));
    } else if (v.type === 'bool') {
      e = h('input', { type: 'checkbox', role: 'switch', ...props, onchange: () => put(v, e.checked) });
      paint = () => (e.checked = get(v));
    } else {
      e = h(v.type === 'text' && v.max > 40 ? 'textarea' : 'input', {
        ...(v.type === 'color' ? { type: 'color' } : { maxlength: v.max }),
        ...(v.max > 40 ? { rows: 2 } : {}),
        ...props,
        onchange: () => {
          put(v, e.value);
          e.value = get(v);
        },
      });
      paint = () => (e.value = get(v));
    }
    if (!e.matches('.picks')) e.addEventListener('focus', () => touch(e));
    watch(v.id, () => {
      paint();
      e.classList.toggle('moved', moved(v));
    });
    return e;
  }
  const input = (v, label) => {
    const i = h('input', {
      type: 'number',
      min: v.min,
      max: v.max,
      step: v.step,
      'aria-label': label,
      'data-tune': v.id,
      onchange: () => {
        if (i.value === '') return (i.value = get(v));
        const x = +i.value;
        put(v, x);
        i.value = get(v);
        if (x < v.min || x > v.max) {
          why = `${v.min}부터 ${v.max}까지만 된다. 가장 가까운 값으로 맞추었다`;
          foot();
        }
      },
    });
    i.addEventListener('focus', () => pick(v, i.closest('.card')));
    watch(v.id, () => {
      i.value = get(v);
      i.classList.toggle('moved', moved(v));
    });
    return i;
  };
  // ── 그래프 한 장 ──
  function plot({ kind, items }, card) {
    let top = topOf(items, get);
    const n = items.length,
      area = h('div', { class: 'plot', style: `--n:${n}` }),
      ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' }),
      y = (x) => (x / top) * 100;
    const mark =
        help.of(items[0].v.id)?.mark ??
        (items.every((x) => kindOf(x.v) === 'times') ? { at: 1, name: '1이면 그대로' } : null),
      line = mark && h('i', { class: 'mark' });
    const now = svg('polyline', { class: 'now' }),
      was = svg('polyline', { class: 'was' }),
      pts = (f) => items.map((x, i) => `${((i + 0.5) / n) * 100},${100 - y(f(x.v))}`).join(' ');
    if (kind === 'line')
      area.append(svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, was, now));
    if (line) area.append(line);
    const draw = () => {
      ticks.replaceChildren(...[1, 0.5, 0].map((k) => h('span', {}, +(top * k).toFixed(4))));
      if (line) {
        line.style.bottom = y(mark.at) + '%';
        line.hidden = mark.at > top;
      }
      now.setAttribute('points', pts(get));
      was.setAttribute(
        'points',
        pts((v) => v.base),
      );
    };
    const cols = items.map(({ v }) => {
        const bar = h('i', { class: kind === 'line' ? 'dot' : 'bar' }),
          old = h('i', { class: 'old' }),
          num = h('b', {}),
          col = h('div', { class: 'col', 'data-col': v.id }, bar, old, num);
        const paint = () => {
          const p = y(Math.min(top, get(v))),
            m = moved(v);
          bar.style[kind === 'line' ? 'bottom' : 'height'] = p + '%';
          old.style.bottom = y(v.base) + '%';
          old.hidden = kind === 'line' || !m;
          num.style.bottom = `calc(${p}% + ${kind === 'line' ? 12 : 4}px)`;
          num.textContent = get(v);
          col.classList.toggle('moved', m);
        };
        watch(v.id, () => {
          paint();
          draw();
        });
        const drag = (e) => {
          const r = col.getBoundingClientRect();
          put(v, ((r.bottom - e.clientY) / r.height) * top);
        };
        col.onpointerdown = (e) => {
          if (e.button) return;
          e.preventDefault();
          col.setPointerCapture(e.pointerId);
          col.classList.add('held');
          pick(v, card);
          drag(e);
        };
        col.onpointermove = (e) => {
          if (col.classList.contains('held')) drag(e);
        };
        col.onpointerup = col.onpointercancel = () => {
          if (!col.classList.contains('held')) return;
          col.classList.remove('held');
          top = topOf(items, get);
          again.forEach((f) => f());
          draw();
        };
        return [col, paint];
      }),
      again = cols.map((x) => x[1]);
    area.append(...cols.map((x) => x[0]));
    card.refit = () => {
      top = topOf(items, get);
      again.forEach((f) => f());
      draw();
    };
    return h(
      'div',
      { class: 'graph' },
      mark ? h('small', { class: 'markname' }, mark.name) : null,
      ticks,
      area,
      h(
        'div',
        { class: 'under', style: `--n:${n}` },
        items.map(({ v, label }) => h('label', {}, h('span', {}, label), input(v, `${v.full}`))),
      ),
    );
  }
  function cardOf(c) {
    const el = h('article', { class: 'card k-' + c.kind }),
      says = new Set(c.items.map((x) => help.of(x.v.id)?.say)),
      same = says.size === 1 ? [...says][0] : null;
    if (c.kind === 'one') {
      const [{ v }] = c.items,
        r = h('input', {
          type: 'range',
          min: v.min,
          max: v.max,
          step: v.step,
          'aria-label': v.full,
          'data-slide': v.id,
          oninput: () => put(v, +r.value),
        }),
        out = h('span', { class: 'read' });
      watch(v.id, () => {
        r.value = get(v);
        out.textContent = readOut(v, get(v));
        el.classList.toggle('moved', moved(v));
      });
      r.addEventListener('focus', () => pick(v, el));
      el.onclick = () => pick(v, el);
      el.append(
        h('div', { class: 'head' }, h('h3', {}, c.title), out, input(v, v.full)),
        same ? h('p', {}, same) : '',
        h('div', { class: 'slide' }, r),
      );
      return el;
    }
    if (c.kind === 'rows') {
      const long = c.items.some((x) => x.v.type === 'text' && x.v.max > 40);
      el.append(
        h('h3', {}, c.title),
        same ? h('p', {}, same) : '',
        h(
          'div',
          { class: 'rows' + (long ? ' long' : '') },
          c.items.map(({ v, label }) => h('div', { class: 'row' }, h('span', {}, label), control(v, v.full))),
        ),
      );
      return el;
    }
    const sum = c.items[0].v.sum;
    el.append(
      h(
        'div',
        { class: 'head' },
        h('h3', {}, c.title),
        ...(sum
          ? [h('span', { class: 'read' }, '합은 늘 100%. 하나를 바꾸면 나머지가 맞춰진다')]
          : [
              [0.9, '모두 10% 낮추기', '−10%'],
              [1.1, '모두 10% 높이기', '+10%'],
            ].map(([k, t, s]) =>
              btn(s, () => scale(c.items, k), { class: 'all', title: t, 'aria-label': `${c.title}: ${t}` }),
            )),
      ),
      same ? h('p', {}, same) : '',
    );
    for (let i = 0, size = c.kind === 'bars' && c.items.length > 9 ? 7 : c.items.length; i < c.items.length; i += size)
      el.append(plot({ ...c, items: c.items.slice(i, i + size) }, el));
    return el;
  }
  // ── 곁의 설명. 글은 짧게, 나머지는 그림으로 ──
  function dots(v) {
    const p = get(v),
      many = Math.max(p, v.base) < 0.01 && p + v.base > 0 ? 1000 : 100,
      on = Math.round(p * many),
      was = Math.round(v.base * many);
    return h(
      'div',
      {
        class: 'dots' + (many === 1000 ? ' tiny' : ''),
        role: 'img',
        'aria-label': `${many}칸 가운데 ${on}칸. 게임의 값은 ${was}칸`,
      },
      Array.from({ length: many }, (_, i) =>
        h('i', { class: i < Math.min(on, was) ? 'on' : i < on ? 'more' : i < was ? 'less' : '' }),
      ),
    );
  }
  function pair(v) {
    const times = kindOf(v) === 'times',
      rows = [
        ...(times ? [['그대로', 1, 'plain']] : []),
        ['게임의 값', v.base, 'on'],
        ['바꾼 값', get(v), 'more'],
      ].filter(([, x], i, l) => i < l.length - 1 || moved(v)),
      top = Math.max(...rows.map((r) => r[1])) || 1;
    return h(
      'div',
      { class: 'pairbars' },
      rows.map(([t, x, k]) =>
        h(
          'div',
          {},
          h('span', {}, t),
          h('i', {}, h('u', { class: k, style: `width:${(x / top) * 100}%` })),
          h('b', {}, times ? `${+(x * 10).toFixed(2)}` : x),
        ),
      ),
      times ? h('small', {}, '열이던 것이 이만큼 된다') : null,
    );
  }
  function curve(v, every) {
    // 한 번은 일어날 가망이 계절이 지나며 차오르는 모습
    const N = every === 4 ? 25 : 40,
      unit = every === 4 ? '해' : '계절',
      line = (p) => Array.from({ length: N + 1 }, (_, i) => `${(i / N) * 100},${100 - within(p, i) * 100}`).join(' '),
      half = (p) => (p > 0 ? Math.max(1, Math.ceil(Math.log(0.5) / Math.log(1 - Math.min(p, 0.999999)))) : 0),
      n = half(get(v));
    const tip = h('span', { class: 'tip', hidden: true }),
      hair = h('i', { class: 'hair', hidden: true }),
      box = h(
        'div',
        { class: 'curve' },
        svg(
          'svg',
          { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
          ...(moved(v) ? [svg('polyline', { class: 'was', points: line(v.base) })] : []),
          svg('polyline', { class: 'now' + (moved(v) ? ' moved' : ''), points: line(get(v)) }),
        ),
        hair,
        tip,
      );
    box.onpointermove = (e) => {
      const r = box.getBoundingClientRect(),
        i = Math.max(0, Math.min(N, Math.round(((e.clientX - r.left) / r.width) * N)));
      tip.hidden = hair.hidden = false;
      hair.style.left = (i / N) * 100 + '%';
      tip.textContent = `${i}${unit} 안에 ${Math.round(within(get(v), i) * 100)}%`;
    };
    box.onpointerleave = () => {
      tip.hidden = hair.hidden = true;
    };
    return h(
      'div',
      {},
      h('h4', {}, '기다리다 보면 한 번은 올 가망'),
      box,
      h('div', { class: 'ends' }, h('span', {}, '지금'), h('span', {}, `${N}${unit} 뒤`)),
      h('p', { class: 'big' }, n ? `${n}${unit}이면 절반은 겪는다` : '영영 오지 않는다'),
    );
  }
  function info() {
    const v = at(open),
      box = $('tinfo');
    if (!v) {
      box.dataset.id = '';
      return box.replaceChildren(h('p', { class: 'dim' }, '값에 손을 대면 여기에 쉬운 설명과 그림이 나온다.'));
    }
    const x = help.of(v.id),
      k = kindOf(v),
      folded = box.dataset.id === v.id && box.querySelector('details')?.open;
    box.dataset.id = v.id;
    box.replaceChildren(
      ...[
        h('small', {}, [...new Set([v.group, ...v.part.split(' · ')])].filter(Boolean).join(' · ')),
        h('h2', {}, v.name),
        x ? h('p', { class: 'say' }, x.say) : null,
        h(
          'p',
          { class: 'num' + (v.type === 'text' && v.max > 40 ? ' words' : '') },
          h('b', {}, said(v, v.base)),
          ...(moved(v) ? [' → ', h('b', { class: 'moved' }, said(v, get(v)))] : []),
          v.type ? null : h('span', {}, readOut(v, get(v))),
        ),
        v.type ? null : k === 'chance' || k === 'share' ? dots(v) : k === 'times' || moved(v) ? pair(v) : null,
        x?.every ? curve(v, x.every) : null,
        x?.up && !v.type
          ? h(
              'div',
              { class: 'ways' },
              h('div', {}, h('b', {}, '▲ 올리면'), h('p', {}, x.up)),
              h('div', {}, h('b', {}, '▼ 내리면'), h('p', {}, x.down)),
            )
          : null,
        moved(v) ? btn('이 값만 원래대로', () => back(v), { id: 'tback' }) : null,
        h(
          'details',
          { open: !!folded },
          h('summary', {}, '더 보기'),
          x?.more ? h('p', {}, x.more) : null,
          v.hint ? h('p', {}, v.hint + '.') : null,
          h(
            'p',
            {},
            v.type === 'text'
              ? `${v.max}자까지. 따옴표와 꺾쇠는 쓸 수 없다.`
              : v.type
                ? '적힌 것 가운데 고른다.'
                : `${v.min}부터 ${v.max}까지, ${v.step}씩 바꾼다.`,
          ),
          h('p', { class: 'dim' }, `파일 속 이름 ${v.id}`),
        ),
      ].filter(Boolean),
    );
  }
  // ── 바꾼 것 모아 보기 ──
  const list = (l) =>
    l.length
      ? h(
          'table',
          { id: 'tlist' },
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              ['이름', '게임의 값', '바꾼 값', ''].map((t) => h('th', {}, t)),
            ),
          ),
          h(
            'tbody',
            {},
            l.map((v) =>
              h(
                'tr',
                {
                  onclick: () => {
                    open = v.id;
                    info();
                  },
                },
                h('td', {}, v.full, h('small', {}, v.id in bag ? '아직 넣지 않음' : '시험 마을에 들어 있음')),
                h('td', {}, said(v, v.base)),
                h('td', {}, control(v, v.full)),
                h(
                  'td',
                  {},
                  btn(
                    '원래대로',
                    () => {
                      back(v);
                      draw();
                    },
                    { 'aria-label': `${v.full} 원래대로` },
                  ),
                ),
              ),
            ),
          ),
        )
      : h('p', { class: 'dim' }, '아직 바꾼 값이 없다.');
  function foot() {
    const n = bagged(),
      s = state(),
      on = all().filter(moved).length;
    $('tcount').textContent =
      why ||
      (n
        ? `${n}개를 고쳐 담았다. 아직 게임에 들어가지 않았다`
        : s.changed
          ? '고친 값이 시험 마을에 들어 있다'
          : '그래프를 끌거나 숫자를 적어 고친다');
    $('tcount').classList.toggle('no', !!why);
    relabel($('tput'), 'check', n ? `시험 마을에 넣기 (${n})` : '시험 마을에 넣기');
    $('tput').disabled = !n;
    $('tclear').disabled = !n;
    refresh();
    $('treset').disabled = !on;
    $('tsend').disabled = !s.changed || n > 0;
    const b = document.querySelector('[data-group="' + CHANGED + '"] small');
    if (b) b.textContent = on;
    const o = $('tpick')?.querySelector(`option[value="${CHANGED}"]`);
    if (o) o.textContent = `${CHANGED} (${on})`;
  }
  function draw() {
    if (!$('tcards') || !state()) return;
    if (mine !== name()) load();
    const l = all(),
      has = {};
    for (const v of l) has[v.group] = (has[v.group] ?? 0) + 1;
    const first = help.first.map(at).filter(Boolean),
      names = [
        ...(first.length ? [[FIRST, first.length]] : []),
        [CHANGED, l.filter(moved).length],
        ...Object.entries(has),
      ];
    group ??= names[0][0] === CHANGED ? names[1]?.[0] : names[0][0];
    const go = (g) => {
      group = g;
      sec = 0;
      hunt = $('tfind').value = '';
      draw();
      $('tmain').scrollTop = 0;
    };
    $('tnav').replaceChildren(
      ...names.map(([g, n]) =>
        h(
          'button',
          { 'data-group': g, 'aria-pressed': String(!hunt && g === group), onclick: () => go(g) },
          icon(guess(g)),
          h('span', {}, g),
          h('small', {}, n),
        ),
      ),
    );
    $('tpick').replaceChildren(...names.map(([g, n]) => h('option', { value: g }, `${g} (${n})`)));
    $('tpick').value = group;
    $('tpick').onchange = () => go($('tpick').value);
    const q = hunt.trim().split(/\s+/).filter(Boolean).map(flat),
      hits = q.length
        ? l.filter((v) => {
            const t = flat(`${v.group} ${v.full} ${v.id} ${help.of(v.id)?.say ?? ''} ${v.type ? said(v, get(v)) : ''}`);
            return q.every((x) => t.includes(x));
          })
        : null;
    redraws.clear();
    $('tmain').append($('tinfo'));
    const some = hits ?? (group === FIRST ? first : group === CHANGED ? [] : l.filter((v) => v.group === group)),
      secs =
        group === FIRST && !hits
          ? [
              {
                name: '',
                cards: sheet(some.map((v) => ({ ...v, part: v.part }))).flatMap((x) =>
                  x.cards.map((c) => (x.name === '바탕' ? c : { ...c, title: `${x.name} · ${c.title}` })),
                ),
              },
            ]
          : hits
            ? [
                {
                  name: '',
                  cards: hits.slice(0, 30).map((v) => ({
                    title: v.type ? v.part || v.name : v.full,
                    kind: v.type ? 'rows' : 'one',
                    items: [{ v, label: v.name }],
                  })),
                },
              ]
            : sheet(some);
    // sheet가 돌려준 값은 지금 상태의 것 그대로 쓴다
    for (const s of secs) for (const c of s.cards) for (const x of c.items) x.v = at(x.v.id);
    sec = Math.min(sec, Math.max(0, secs.length - 1));
    $('ttitle').textContent = hits ? `찾은 값 ${hits.length}개` : group;
    $('tabout').textContent = hits
      ? hits.length > 30
        ? '앞의 30개만 보인다. 이름을 더 적어 좁힌다'
        : ''
      : group === FIRST
        ? '처음이라면 여기서부터 고쳐 본다'
        : group === CHANGED
          ? '게임의 값과 달라진 것만 모았다'
          : help.group(group);
    $('tsecs').hidden = secs.length < 2;
    $('tsecs').replaceChildren(
      ...secs.map((s, i) =>
        btn(
          short(s.name, secs),
          () => {
            sec = i;
            draw();
            $('tmain').scrollTop = 0;
          },
          { 'aria-pressed': String(i === sec) },
        ),
      ),
    );
    $('tcards').replaceChildren(
      ...(group === CHANGED && !hits ? [list(l.filter(moved))] : (secs[sec]?.cards ?? []).map(cardOf)),
    );
    if (hits && !hits.length) $('tcards').append(h('p', { class: 'dim' }, '그런 이름의 값이 없다.'));
    $('ttab').append($('tinfo'));
    const here = (secs[sec]?.cards ?? []).flatMap((c) => c.items.map((x) => x.v.id));
    if (group === CHANGED && !hits) here.push(...l.filter(moved).map((v) => v.id));
    if (!here.includes(open)) open = here[0] ?? null;
    const i = (secs[sec]?.cards ?? []).findIndex((c) => c.items.some((x) => x.v.id === open));
    $('tcards').children[i]?.classList.toggle('on', group !== CHANGED || !!hits);
    if (innerWidth <= 1000 && here.length) $('tcards').children[i]?.after($('tinfo'));
    info();
    foot();
  }
  // 갈래의 이름이 모두 같은 말로 시작하면 그 말을 뗀다
  const short = (t, l) => {
    const head = l.length > 2 && l[0].name.split(' · ')[0];
    return head && l.every((s) => s.name.split(' · ')[0] === head) ? t.slice(head.length + 3) || '바탕' : t;
  };
  const flat = (t) => t.toLowerCase().replace(/[\s·]/g, '');
  matchMedia('(max-width:1000px)').addEventListener('change', () => {
    if (!$('ttab').hidden) draw();
  });
  $('tfind').oninput = (e) => {
    hunt = e.target.value;
    draw();
  };
  $('tclear').onclick = () => {
    bag = {};
    why = '';
    keep();
    draw();
  };
  $('tsend').onclick = preview;
  $('treset').onclick = async () => {
    bag = {};
    keep();
    await draft({ type: 'reset', file: all()[0].file });
    past.forget();
    draw();
  };
  $('tput').onclick = async () => {
    $('tput').disabled = true;
    why = (await draft({ type: 'many', set: bag })) || '';
    if (!why) {
      bag = {};
      keep();
      past.forget();
      draw();
    } else foot();
  };
  return {
    draw,
    past,
    bagged,
    learn: (x) => {
      help = openHelp(x);
      draw();
    },
  };
}
