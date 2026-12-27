// 게임의 data/*.js에서 숫자 하나의 자리를 찾아 그 글자만 바꾼다. 주석, 줄 모양, 계산식은 그대로 남는다.
import { parse } from 'acorn';

function locate(source, id) {
  const [root, ...path] = id.split('.'), tree = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let node = null;
  for (const s of tree.body) for (const d of (s.declaration ?? s).declarations ?? []) if (d.id.name === root) node = d.init;
  if (!node) throw new Error(`${root}을(를) 찾지 못했다`);
  for (const key of path) {
    if (node?.type === 'ObjectExpression') {
      const hits = node.properties.filter((p) => p.type === 'Property' && !p.computed && String(p.key.name ?? p.key.value) === key);
      if (hits.length > 1) throw new Error(`${id}: 같은 이름이 둘이다`);
      node = hits[0]?.value;
    } else if (node?.type === 'ArrayExpression' && /^\d+$/.test(key) && !node.elements.some((e) => e?.type === 'SpreadElement')) node = node.elements[+key];
    else node = null;
    if (!node) throw new Error(`${id}의 자리를 찾지 못했다`);
  }
  const minus = node.type === 'UnaryExpression' && node.operator === '-', num = minus ? node.argument : node;
  if (num.type !== 'Literal' || typeof num.value !== 'number') throw new Error(`${id}은(는) 숫자 하나가 아니라 식이다. 여기서 고치지 않는다`);
  return { start: node.start, end: node.end, value: minus ? -num.value : num.value };
}
export const readValue = (source, id) => locate(source, id).value;
// changes: { id: 숫자 }
export function writeValues(source, changes) {
  const spots = Object.entries(changes).map(([id, value]) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${id}: 숫자가 아니다`);
    return { ...locate(source, id), next: String(+value.toFixed(6)) };
  }).sort((a, b) => b.start - a.start);
  let out = source;
  for (const s of spots) out = out.slice(0, s.start) + s.next + out.slice(s.end);
  for (const [id, value] of Object.entries(changes)) if (readValue(out, id) !== +value.toFixed(6)) throw new Error(`${id}: 쓴 값이 다르게 읽힌다`);
  return out;
}
