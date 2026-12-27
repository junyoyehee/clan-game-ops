// 게임의 js 파일에서 값(숫자, 글, 켜고 끄기) 하나의 자리를 찾아 그 글자만 바꾼다. 주석, 줄 모양, 계산식은 그대로 남는다.
import { parse } from 'acorn';

const read = (source) => parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const numberOf = (node) => {
  const minus = node?.type === 'UnaryExpression' && node.operator === '-',
    num = minus ? node.argument : node;
  return num?.type === 'Literal' && typeof num.value === 'number' ? (minus ? -num.value : num.value) : null;
};
// 적힌 그대로의 값 하나. 식이면 null
const plainOf = (node) =>
  numberOf(node) ?? (node?.type === 'Literal' && ['string', 'boolean'].includes(typeof node.value) ? node.value : null);
const write = (x) =>
  typeof x === 'number'
    ? String(+x.toFixed(6))
    : typeof x === 'string'
      ? `'${x.replace(/[\\']/g, '\\$&')}'`
      : String(x);
function locate(tree, id) {
  const [root, ...path] = id.split('.');
  let node = null;
  for (const s of tree.body)
    for (const d of (s.declaration ?? s).declarations ?? []) if (d.id.name === root) node = d.init;
  if (!node) throw new Error(`${root}을(를) 찾지 못했다`);
  for (const key of path) {
    if (node?.type === 'ObjectExpression') {
      const hits = node.properties.filter(
        (p) => p.type === 'Property' && !p.computed && String(p.key.name ?? p.key.value) === key,
      );
      if (hits.length > 1) throw new Error(`${id}: 같은 이름이 둘이다`);
      node = hits[0]?.value;
    } else if (
      node?.type === 'ArrayExpression' &&
      /^\d+$/.test(key) &&
      !node.elements.some((e) => e?.type === 'SpreadElement')
    )
      node = node.elements[+key];
    else node = null;
    if (!node) throw new Error(`${id}의 자리를 찾지 못했다`);
  }
  const value = plainOf(node);
  if (value === null) throw new Error(`${id}은(는) 값 하나가 아니라 식이다. 여기서 고치지 않는다`);
  return { start: node.start, end: node.end, value };
}
export const readValue = (source, id) => locate(read(source), id).value;
// changes: { id: 값 }. 숫자 자리에는 숫자만, 글 자리에는 글만 쓴다
export function writeValues(source, changes) {
  const tree = read(source),
    spots = Object.entries(changes)
      .map(([id, value]) => {
        const spot = locate(tree, id);
        if (typeof value !== typeof spot.value || (typeof value === 'number' && !Number.isFinite(value)))
          throw new Error(`${id}: ${typeof spot.value === 'number' ? '숫자가 아니다' : '값의 갈래가 다르다'}`);
        if (typeof value === 'string' && /[\p{Cc}\u2028\u2029]/u.test(value)) throw new Error(`${id}: 쓸 수 없는 글자`);
        return { ...spot, next: write(value) };
      })
      .sort((a, b) => b.start - a.start);
  let out = source;
  for (const s of spots) out = out.slice(0, s.start) + s.next + out.slice(s.end);
  const after = spots.length ? read(out) : tree;
  for (const [id, value] of Object.entries(changes))
    if (locate(after, id).value !== (typeof value === 'number' ? +value.toFixed(6) : value))
      throw new Error(`${id}: 쓴 값이 다르게 읽힌다`);
  return out;
}
// 파일 안의 값을 모두 찾는다. names는 길의 칸마다 곁에 적힌 이름(name)이고 없으면 null, notes는 가장 가까운 묶음의 글이다
// also는 다른 자리에서 이 값을 그대로 가져다 쓰는 곳(예: B.max: A.max)이다
// words를 주면 ['이름', 0.4]처럼 이름이 앞에 적힌 짝도 그 이름을 읽는다
export const listNumbers = (source) => listValues(source).filter((x) => typeof x.value === 'number');
export function listValues(source, pairs = false) {
  const out = [],
    same = [],
    word = (o, k) => {
      const p = o.properties.find((x) => x.type === 'Property' && !x.computed && (x.key.name ?? x.key.value) === k);
      return typeof p?.value.value === 'string' ? p.value.value : null;
    };
  const walk = (node, path, names, notes) => {
    const value = plainOf(node);
    if (value !== null) return out.push({ id: path.join('.'), value, names, notes, also: [] });
    if (node?.type === 'ObjectExpression') {
      const own = node.properties.filter((p) => typeof p.value?.value === 'string').map((p) => p.value.value);
      for (const p of node.properties)
        if (p.type === 'Property' && !p.computed) {
          const key = String(p.key.name ?? p.key.value);
          if (/^\w+$/.test(key)) walk(p.value, [...path, key], [...names, null], own.length ? own : notes);
        }
    } else if (node?.type === 'ArrayExpression' && !node.elements.some((e) => e?.type === 'SpreadElement'))
      node.elements.forEach((e, i) =>
        walk(
          e,
          [...path, i],
          [
            ...names,
            e?.type === 'ObjectExpression'
              ? word(e, 'name')
              : pairs && e?.type === 'ArrayExpression' && typeof e.elements[0]?.value === 'string'
                ? e.elements[0].value
                : null,
          ],
          notes,
        ),
      );
    else if (node?.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier')
      same.push([`${node.object.name}.${node.property.name}`, path.join('.')]);
  };
  for (const s of read(source).body)
    for (const d of (s.declaration ?? s).declarations ?? [])
      if (d.id.type === 'Identifier' && d.init) walk(d.init, [d.id.name], [null], []);
  for (const [of, id] of same) out.find((x) => x.id === of)?.also.push(id);
  return out;
}
// { id, name }이 적힌 목록 하나를 읽는다. 없으면 빈 목록
export function listNamed(source, root) {
  for (const s of read(source).body)
    for (const d of (s.declaration ?? s).declarations ?? [])
      if (d.id.name === root && d.init?.type === 'ArrayExpression')
        return d.init.elements
          .map((e) =>
            Object.fromEntries(
              (e?.properties ?? [])
                .filter((p) => typeof p.value?.value === 'string')
                .map((p) => [p.key?.name, p.value.value]),
            ),
          )
          .filter((x) => /^\w+$/.test(x.id ?? '') && x.name)
          .map(({ id, name }) => ({ id, name }));
  return [];
}
// 글자, 숫자, 목록, 묶음만으로 적힌 목록 하나를 그대로 읽는다. 식이 섞였거나 없으면 null
export function readList(source, root) {
  const value = (n) => {
    const x = numberOf(n);
    if (x !== null) return x;
    if (n?.type === 'Literal') return n.value;
    if (n?.type === 'ArrayExpression') return n.elements.map(value);
    if (n?.type === 'ObjectExpression')
      return Object.fromEntries(
        n.properties.map((p) => {
          if (p.type !== 'Property' || p.computed) throw new Error('식이다');
          return [String(p.key.name ?? p.key.value), value(p.value)];
        }),
      );
    throw new Error('식이다');
  };
  for (const s of read(source).body)
    for (const d of (s.declaration ?? s).declarations ?? [])
      if (d.id.name === root && d.init?.type === 'ArrayExpression')
        try {
          return value(d.init);
        } catch {
          return null;
        }
  return null;
}
