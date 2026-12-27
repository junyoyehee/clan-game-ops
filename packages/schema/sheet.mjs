// 설정 판의 짜임. 값의 목록을 그래프 한 장씩으로 묶고, 숫자를 쉬운 말로 읽는다. 화면이 없는 순한 셈이라 따로 시험한다.
// 쉬운 설명(help)은 게임의 내용이라 이 저장소에 두지 않는다. 게임의 data/help.json이나 이 컴퓨터의 workspace/help.json에서 읽는다
const glob = (k) =>
  new RegExp(
    '^' +
      k
        .split('*')
        .map((x) => x.replace(/[.$^+?()[\]{}|\\]/g, '\\$&'))
        .join('.*') +
      '$',
  );
export function openHelp(help) {
  const o = help && typeof help === 'object' ? help : {},
    l = Object.entries(o.say ?? {})
      .map(([k, x]) => [glob(k), k.replaceAll('*', '').length, x])
      .sort((a, b) => b[1] - a[1]),
    known = new Map();
  return {
    of: (id) => {
      if (!known.has(id)) known.set(id, l.find(([r]) => r.test(id))?.[2] ?? null);
      return known.get(id);
    },
    group: (g) => o.groups?.[g] ?? '',
    first: Array.isArray(o.first) ? o.first : [],
  };
}
// 값을 사람이 읽는 말로. 고르는 값은 이름으로, 켜고 끄는 값은 켬과 끔으로
export const said = (v, x) =>
  v?.type === 'pick'
    ? (v.picks.find((p) => p.value === x)?.name ?? String(x))
    : v?.type === 'bool'
      ? x
        ? '켬'
        : '끔'
      : x;
// 값에 맞게 다듬는다. 쓸 수 없으면 undefined
export function fit(v, x) {
  if (!v.type) return Number.isFinite(x) ? snap(v, x) : undefined;
  if (v.type === 'pick') return v.picks.some((p) => p.value === x) ? x : undefined;
  if (v.type === 'bool') return typeof x === 'boolean' ? x : undefined;
  if (typeof x !== 'string') return undefined;
  if (v.type === 'color') return /^#[0-9a-f]{6}$/i.test(x) ? x : undefined;
  const t = [...x.replace(/[<>&"'`\\\p{Cc}\u2028\u2029]/gu, '')].slice(0, v.max).join('').trim();
  return t || undefined;
}
// 합이 1인 묶음에서 하나를 바꾸면 나머지를 견주어 맞춘다. l은 값들, get은 지금 값. { id: 새 값 }을 준다
export function level(l, get, id, x) {
  const step = l[0].step,
    all = Math.round(1 / step),
    mine = l.find((v) => v.id === id),
    rest = l.filter((v) => v !== mine),
    low = rest.map((v) => Math.round(v.min / step)),
    n = Math.max(Math.round(mine.min / step), Math.min(all - low.reduce((a, b) => a + b, 0), Math.round(x / step))),
    sum = rest.reduce((t, v) => t + get(v), 0),
    want = rest.map((v) => (sum > 0 ? get(v) / sum : 1 / rest.length) * (all - n)),
    out = want.map((w, i) => Math.max(low[i], Math.floor(w + 1e-9)));
  // 끝수는 덜 받은 것부터 하나씩 채우고, 넘치면 큰 것에서 하나씩 뺀다
  for (let left = all - n - out.reduce((a, b) => a + b, 0); left; left -= Math.sign(left)) {
    const gap = out.map((o, i) => (left > 0 ? want[i] - o : o > low[i] ? o - want[i] : -Infinity));
    out[gap.indexOf(Math.max(...gap))] += Math.sign(left);
  }
  return Object.fromEntries(
    [[id, n], ...rest.map((v, i) => [v.id, out[i]])].map(([k, a]) => [k, +(a * step).toFixed(6)]),
  );
}
// 숫자의 갈래: 가망(chance), 몫(share), 배수(times), 그 밖(count)
export function kindOf(v) {
  const name = v.name;
  return /배수/.test(v.full)
    ? 'times'
    : v.max <= 1 && /가망/.test(name)
      ? 'chance'
      : v.max <= 1 && /몫|가망/.test(v.full)
        ? 'share'
        : 'count';
}
const tidy = (x) => String(+x.toFixed(2));
export function readOut(v, x) {
  const k = kindOf(v);
  if (k === 'chance' || k === 'share') {
    const n = x * 100;
    return k === 'chance' ? (n && n < 1 ? `1000번에 ${tidy(x * 1000)}번꼴` : `100번에 ${tidy(n)}번꼴`) : `${tidy(n)}%`;
  }
  if (k === 'times')
    return Math.abs(x - 1) < 1e-9
      ? '그대로'
      : x > 1
        ? `${tidy((x - 1) * 100)}% 늘린다`
        : `${tidy((1 - x) * 100)}% 줄인다`;
  return '';
}
// n번 가리는 동안 한 번은 일어날 가망
export const within = (p, n) => 1 - (1 - Math.min(1, Math.max(0, p))) ** n;
const STEP = /^(봄|여름|가을|겨울|.+의 시대|정 \d단계|\d+단계(로)?|별 (하나|둘|셋)|집 없음)$/,
  cut = (t) => t.split(' · ');
// 한 묶음의 값을 갈래(section)와 그래프(card)로 나눈다. 차례가 있는 것은 선(line), 견줄 것은 막대(bars), 홀로인 것은 one
export function sheet(values) {
  const parts = new Map(),
    out = new Map(),
    put = (sec, card) => {
      if (!out.has(sec)) out.set(sec, []);
      out.get(sec).push(card);
    };
  for (let v of values) {
    if (v.part === v.name) v = { ...v, part: '' };
    if (!parts.has(v.part)) parts.set(v.part, []);
    parts.get(v.part).push(v);
  }
  const gather = (l, key) => {
    const m = new Map();
    for (const v of l) {
      const k = key(v);
      if (k == null) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(v);
    }
    return m;
  };
  const cross = new Map(),
    rows = new Map();
  for (const [part, all] of parts) {
    const sec = part || '바탕';
    let rest = all.filter((v) => !v.type);
    // 고르기, 켜고 끄기, 글, 색은 같은 것끼리 한 장에 줄로 모은다
    const plain = all.filter((v) => v.type),
      up = cut(part);
    for (const v of plain) {
      const many = up.length > 1,
        t = cut(v.name),
        k = `${many ? up.slice(0, -1).join(' · ') : sec}\n${many ? v.name : t.length > 1 ? t[0] : ''}\n${v.type}`;
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push({ v, label: many ? up.at(-1) : t.length > 1 ? t.slice(1).join(' · ') : v.name });
    }
    const take = (l) => {
      rest = rest.filter((v) => !l.includes(v));
    };
    for (const [k, l] of gather(rest, (v) => {
      const t = cut(v.name),
        i = t.findLastIndex((x) => STEP.test(x));
      return i < 0 ? null : t.filter((_, j) => j !== i).join(' · ') + '\n';
    }))
      if (l.length > 1) {
        put(sec, {
          title: k.trim() || cut(sec).at(-1),
          kind: 'line',
          items: l.map((v) => ({ v, label: cut(v.name).findLast((x) => STEP.test(x)) })),
        });
        take(l);
      }
    const t = cut(part);
    if (t.length > 1 && rest.length && rest.length <= 4) {
      const head = t.slice(0, -1).join(' · ');
      if (!cross.has(head)) cross.set(head, []);
      cross.get(head).push(...rest.map((v) => ({ v, label: t.at(-1) })));
      continue;
    }
    for (const at of [
      (v) => (cut(v.name).length > 1 ? cut(v.name).slice(0, -1).join(' · ') : null),
      (v) => (cut(v.name).length > 1 ? cut(v.name).slice(1).join(' · ') : null),
    ])
      for (const [k, l] of gather(rest, at))
        if (l.length > 1) {
          const last = l.every((v) => v.name.startsWith(k + ' · '));
          put(sec, {
            title: k,
            kind: 'bars',
            items: l.map((v) => ({ v, label: last ? v.name.slice(k.length + 3) : cut(v.name)[0] })),
          });
          take(l);
        }
    for (const v of rest) put(sec, { title: v.name, kind: 'one', items: [{ v, label: v.name }] });
  }
  for (const [head, l] of cross)
    for (const [k, same] of gather(l, (x) => x.v.name))
      put(
        head,
        same.length > 1
          ? { title: k, kind: 'bars', items: same }
          : { title: `${same[0].label} · ${k}`, kind: 'one', items: same },
      );
  for (const [k, items] of rows) {
    const [sec, title] = k.split('\n');
    put(sec, { title: title || cut(sec).at(-1), kind: 'rows', items });
  }
  return [...out].map(([name, cards]) => ({
    name,
    cards: cards.sort((a, b) => (a.kind === 'one') - (b.kind === 'one') || (a.kind === 'rows') - (b.kind === 'rows')),
  }));
}
// 그래프의 꼭대기. 끄는 동안 바뀌지 않게 부르는 쪽이 들고 있는다
export function topOf(items, get) {
  const m = Math.max(...items.flatMap(({ v }) => [v.base, v.value, get(v)])),
    most = Math.max(...items.map((x) => x.v.max)),
    want = Math.min(most, m * 1.5) || 1,
    p = 10 ** Math.floor(Math.log10(want));
  return +([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((k) => k * p >= want - 1e-9) * p).toFixed(6);
}
export const snap = (v, x) => +Math.min(v.max, Math.max(v.min, Math.round(x / v.step) * v.step)).toFixed(6);
