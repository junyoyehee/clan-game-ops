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
  const cross = new Map();
  for (const [part, all] of parts) {
    const sec = part || '바탕';
    let rest = all;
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
  return [...out].map(([name, cards]) => ({
    name,
    cards: cards.sort((a, b) => (a.kind === 'one') - (b.kind === 'one')),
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
