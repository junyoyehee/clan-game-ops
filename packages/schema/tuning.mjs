// 게임의 설정 파일에서 고칠 수 있는 값의 목록을 저절로 만든다. 게임에 값이 늘면 목록도 는다.
// 한국어 이름은 게임의 내용이라 이 저장소에 두지 않는다. 게임 폴더의 data/names.json에서 읽고, 없으면 파일에 적힌 이름을 그대로 보여 준다.
import { listValues } from '../game-data/index.mjs';
export const FILE = 'data/tuning.js',
  NAMES = 'data/names.json',
  HELP = 'data/help.json';
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}),
  text = (x) => (typeof x === 'string' ? x : null);
// 이름표의 files에 적힌 다른 파일의 묶음: { 'src/…/x.js': ['이름'] }
export const moreFiles = (names) =>
  Object.entries(obj(obj(names).files)).filter(
    ([f, l]) => /^(src|data)(\/\w+)+\.js$/.test(f) && f !== FILE && Array.isArray(l),
  );
const trim = (x) => +x.toFixed(6),
  own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
// 범위는 지금 값에서 어림한다. 가망과 몫은 0~1, 그 밖은 지금의 네 배까지. 0이 되면 나눗셈이 깨질 수 있는 값은 0을 막는다
// part: 곁의 값에 소수가 있어 정수로 적힌 것도 비율로 본다
export function range(value, name, id, part = false) {
  const places = (String(value).split('.')[1] ?? '').length,
    whole = Number.isInteger(value) && !part && !/배수|빠르기/.test(name),
    size = Math.abs(value);
  const step = whole ? 1 : trim(10 ** -Math.min(6, Math.max(2, places))),
    free = value === 0 || /가망|몫|드는|얻는 것/.test(name) || /\.(cost|takes|gain)\./.test(id);
  const max = whole
    ? Math.max(10, size * 4)
    : /가망|몫/.test(name) && size <= 1
      ? 1
      : size < 0.1
        ? trim(Math.max(step * 10, size * 4))
        : Math.ceil(Math.max(2, size * 4));
  return { step, min: value < 0 ? -max : free ? 0 : step, max: value < 0 ? 0 : max };
}
// 숫자는 모두 나온다. 글, 켜고 끄기, 색은 이름표의 open에 적힌 것만, 정해진 것 가운데 고르는 값은 picks에 적힌 것만 나온다
export function tuningValues(source, names, file = FILE, only = null) {
  const N = obj(names),
    words = obj(N.words),
    lists = obj(N.lists),
    roots = obj(N.roots),
    title = {},
    glob = (l) =>
      new RegExp(
        '^' +
          l
            .split('*')
            .map((x) => x.replace(/[.$^+?()[\]{}|\\]/g, '\\$&'))
            .join('.*') +
          '$',
      );
  for (const [g, l] of Object.entries(obj(N.groups))) for (const [k, n] of Object.entries(obj(l))) title[k] = [g, n];
  const lock = (Array.isArray(N.lock) ? N.lock : []).filter(text).map(glob),
    again = new Set(Array.isArray(N.reload) ? N.reload : []);
  // 이름표의 max와 min: 어림한 끝 대신 쓸 값
  const ends = (o) =>
      Object.entries(obj(o))
        .filter(([, m]) => Number.isFinite(m))
        .map(([k, m]) => [glob(k), m]),
    tops = ends(N.max),
    lows = ends(N.min),
    all = listValues(source, !!only).filter((x) => !only || only.includes(x.id.split('.')[0])),
    up = (id) => id.slice(0, id.lastIndexOf('.')),
    near = {};
  const opens = (Array.isArray(N.open) ? N.open : []).filter(text).map(glob),
    sums = (Array.isArray(N.sums) ? N.sums : []).filter(text),
    picks = Object.entries(obj(N.picks)).map(([k, o]) => [glob(k), Object.entries(obj(o))]);
  // 숫자가 아닌 값의 갈래. 보이지 않을 것은 null, 여느 숫자는 빈 묶음
  const typed = ({ id, value }) => {
    const o = picks.find(([g]) => g.test(id))?.[1];
    if (o && typeof value !== 'boolean') {
      const l = o
        .map(([k, n]) => ({ value: typeof value === 'number' ? +k : k, name: String(n) }))
        .filter((p) => p.value === p.value);
      return l.some((p) => p.value === value) ? { type: 'pick', picks: l } : null;
    }
    if (typeof value === 'number') return lock.some((r) => r.test(id)) ? null : {};
    if (!opens.some((r) => r.test(id))) return null;
    if (typeof value === 'boolean') return { type: 'bool' };
    if (/^#[0-9a-f]{6}$/i.test(value)) return { type: 'color' };
    const n = [...value].length;
    return { type: 'text', max: Math.min(200, n > 14 ? n * 2 : 14) };
  };
  for (const x of all) if (typeof x.value === 'number') (near[up(x.id)] ??= []).push(!Number.isInteger(x.value));
  const mixed = (id) => {
    const l = near[up(id)];
    return id.split('.').length > 2 && l.filter(Boolean).length > (l.length * 2) / 3;
  };
  const list = all
    .map((x) => [x, typed(x)])
    .filter(([, t]) => t)
    .map(([x, type]) => {
      const path = x.id.split('.'),
        root = path[0],
        sure = /^TUNING$/.test(root),
        at = (i) =>
          path
            .slice(0, i + 1)
            .map((k, j) => (j && /^\d+$/.test(k) ? '#' : k))
            .join('.');
      const label = (i) => {
        const w = text(own(words, at(i)));
        if (w !== null) return w;
        if (/^\d+$/.test(path[i]))
          return (
            (only && x.names[i] !== null ? text(own(words, x.names[i])) : null) ??
            x.names[i] ??
            text(own(lists, at(i - 1))?.[path[i]]) ??
            `${+path[i] + 1}번째`
          );
        return text(own(words, path[i])) ?? path[i];
      };
      const head = sure ? own(title, path[1]) : own(roots, root),
        rest = (from) =>
          path
            .map((_, i) => i)
            .slice(from)
            .map(label)
            .filter(Boolean);
      let group = text(head?.[0]) ?? '그 밖',
        part,
        name;
      if (sure) {
        part = '';
        name = [text(head?.[1]) ?? path[1], ...rest(2)].join(' · ');
      } else {
        const cut = x.names.findLastIndex(Boolean),
          base = text(head?.[1]) ?? root;
        part = [
          base,
          ...(cut > 0
            ? path
                .map((_, i) => i)
                .slice(1, cut + 1)
                .map(label)
                .filter(Boolean)
            : []),
        ].join(' · ');
        name = rest(cut > 0 ? cut + 1 : 1).join(' · ') || base;
      }
      // 이름표에 자리 하나의 이름이 통째로 적혀 있으면 그것을 쓴다. 이름을 모르는 마디가 있을 때만이다
      const whole = path.length > 2 ? text(own(words, x.id)) : null;
      if (whole && path.slice(1, -1).some((k, i) => /^\d+$/.test(k) || label(i + 1) === k)) {
        part = text(head?.[1]) ?? root;
        name = whole.startsWith(part + ' · ') ? whole.slice(part.length + 3) : whole;
      }
      const said = x.value > 0 && x.notes.some((t) => (t.match(/\d+(\.\d+)?/g) ?? []).includes(String(x.value)));
      const r = type.type ? type : range(x.value, name, x.id, mixed(x.id)),
        top = !type.type && tops.find(([g]) => g.test(x.id)),
        low = !type.type && lows.find(([g]) => g.test(x.id)),
        sum = sums.find((k) => x.id.startsWith(k + '.'));
      if (sum && !type.type) r.sum = sum;
      if (top) r.max = Math.max(x.value, top[1]);
      if (low) r.min = Math.min(x.value, low[1]);
      return {
        id: x.id,
        file,
        group,
        part,
        name,
        full: !part || part === name ? name : part.startsWith(name + ' · ') ? part : `${part} · ${name}`,
        hint: said ? '게임 속 설명 글에도 이 숫자가 적혀 있다. 글은 함께 바뀌지 않는다' : '',
        from: '제안',
        view: null,
        also: x.also,
        live: path.length > 1 && !again.has(x.id),
        ...r,
      };
    });
  return list;
}
// 이름표에 적힌 묶음의 차례로 보여 준다
export function inOrder(list, names) {
  const N = obj(names),
    roots = obj(N.roots);
  const order = [
    ...new Set([
      ...Object.keys(obj(N.groups)),
      ...Object.values(roots).map((r) => r?.[0]),
      ...list.map((v) => v.group),
    ]),
  ];
  return list.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}
// 앞의 것이 뒤의 것보다 작아야 하는 값들
export const tuningRules = (values, names) => [
  ...(Array.isArray(obj(names).order) ? names.order : [])
    .map((l) => l.map((id) => values.find((v) => v.id === id)))
    .filter((l) => l.every(Boolean))
    .map((l) => (get) => {
      for (let i = 1; i < l.length; i++)
        if (get(l[i - 1].id) >= get(l[i].id)) return `「${l[i - 1].full}」은(는) 「${l[i].full}」보다 작아야 한다`;
      return null;
    }),
  // 가망의 합이 1이어야 하는 묶음
  ...[...new Set(values.map((v) => v.sum).filter(Boolean))].map((k) => {
    const l = values.filter((v) => v.sum === k);
    return (get) =>
      Math.abs(l.reduce((t, v) => t + get(v.id), 0) - 1) > 0.0005 ? `「${l[0].part}」의 합은 100%여야 한다` : null;
  }),
];
