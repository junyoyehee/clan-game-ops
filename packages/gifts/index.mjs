// 선물. 받을 곳(모두, 또는 마을·신·부족 이름)과 담은 것, 한마디를 적은 한 장을 만든다.
// 무엇을 보낼 수 있는지는 게임이 스스로 내놓는 목록(kit.gifts)을 쓴다. 게임에 물건이 늘면 선물도 는다. 값이 게임에 맞는지는 게임이 살핀다.
export const BY = { any: '모든 이름', village: '마을 이름', god: '신 이름', tribe: '부족 이름' };
export const MOST = 20; // 한 번에 담을 수 있는 가짓수
const HEAD = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',
  flat = (t) =>
    String(t ?? '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/\s+/g, ''),
  heads = (t) =>
    [...t]
      .map((c) => {
        const n = c.charCodeAt(0) - 44032;
        return n >= 0 && n < 11172 ? HEAD[Math.floor(n / 588)] : c;
      })
      .join('');
/** 이름의 일부나 첫소리(ㅁㄱㅂㅈ)로 찾는다. 빈 글로는 아무 데도 찾지 않는다 */
export function matches(place, by, text) {
  const q = flat(text);
  if (!q) return false;
  const one = (k) => {
    const n = flat(place[k]);
    return n.includes(q) || (/^[ㄱ-ㅎ]+$/.test(q) && heads(n).includes(q));
  };
  return by === 'any' ? ['village', 'god', 'tribe'].some(one) : one(by);
}
const text = (x, n) =>
    typeof x === 'string' && x.trim().length > 0 && x.trim().length <= n && !/[\u0000-\u001f<>]/.test(x),
  int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const only = (o, l) => Object.keys(o).every((k) => l.includes(k));
/** 고칠 것이 없으면 null, 아니면 까닭 */
export function refuseGift(g) {
  if (!g || typeof g !== 'object' || Array.isArray(g) || !only(g, ['to', 'from', 'note', 'items']))
    return '선물의 모양이 다르다';
  const { to, items } = g;
  if (!to || typeof to !== 'object' || !only(to, ['all', 'by', 'name'])) return '받을 곳을 고른다';
  if (to.all !== true && (!Object.hasOwn(BY, to.by) || !text(to.name, 20)))
    return '받을 곳의 이름을 적는다 (스무 자까지)';
  if (!text(g.from, 12)) return '보내는 이는 열두 자까지 적는다. < 와 > 는 쓸 수 없다';
  if (g.note !== '' && !text(g.note, 60)) return '한마디는 예순 자까지 적는다. < 와 > 는 쓸 수 없다';
  if (!Array.isArray(items) || !items.length) return '보낼 것을 하나는 담는다';
  if (items.length > MOST) return `한 번에 ${MOST}가지까지 담는다`;
  return items.every(
    (x) =>
      x &&
      typeof x === 'object' &&
      only(x, ['kind', 'id', 'n', 'el', 'lv', 'dye']) &&
      /^[a-z]{2,10}$/.test(x.kind) &&
      /^\w{1,20}$/.test(x.id) &&
      int(x.n, 1, 999) &&
      ['el', 'lv', 'dye'].every((k) => x[k] === undefined || int(x[k], 0, 20)),
  )
    ? null
    : '담은 것의 모양이 다르다';
}
/** 담은 것 하나를 읽는 말. groups는 게임이 준 목록 */
export function sayItem(x, groups) {
  const g = groups?.find((k) => k.kind === x.kind),
    name = g?.items.find((i) => i.id === x.id)?.name ?? x.id,
    of = (k) => (x[k] === undefined ? '' : (g?.pick?.[k]?.find((o) => o.id === x[k])?.name ?? ''));
  return [of('dye'), of('el'), name, of('lv')].filter(Boolean).join(' ') + (g?.most === 1 ? '' : ` × ${x.n}`);
}
export const sayTo = (to) => (to.all ? '모두에게' : `${BY[to.by]} 「${to.name.trim()}」`);
/** 서버가 생기면 그대로 보낼 한 장. 받을 이용자를 찾는 일과 한 번만 받게 하는 일은 서버가 한다 */
export const giftDoc = (g, id) => ({
  v: 1,
  id,
  to: g.to.all ? { all: true } : { by: g.to.by, name: g.to.name.trim() },
  from: g.from.trim(),
  note: g.note.trim(),
  items: g.items,
});
/** 게임이 준 목록에 있는 것인지, 수와 고른 것이 맞는지 본다. 고칠 것이 없으면 null */
export function refuseItems(items, groups) {
  if (!groups?.length) return '게임이 떠야 보낼 것을 살필 수 있다';
  for (const x of items) {
    const g = groups.find((k) => k.kind === x.kind),
      it = g?.items.find((i) => i.id === x.id);
    if (!it) return '게임에 없는 선물이다';
    if (x.n > g.most) return `${it.name}: 한 번에 ${g.most}까지 보낸다`;
    if (Object.keys(g.pick ?? {}).some((k) => !g.pick[k].some((o) => o.id === x[k])))
      return `${it.name}: 고르지 않은 것이 있다`;
  }
  return null;
}
/** 시험 마을에서 받아 본 것과 같은 선물인지 견줄 때 쓴다 */
export const giftKey = (g) =>
  JSON.stringify([
    g.from.trim(),
    g.note.trim(),
    g.items.map((x) => ['kind', 'id', 'n', 'el', 'lv', 'dye'].map((k) => x[k] ?? null)),
  ]);
/** 큰 선물인 까닭. 크지 않으면 빈 목록. 한 번에 보낼 수 있는 끝의 절반이 넘거나 열 가지가 넘으면 크다 */
export function bigGift(items, groups) {
  const l = items
    .filter((x) => {
      const most = groups?.find((k) => k.kind === x.kind)?.most ?? 1;
      return most > 1 && x.n > most / 2;
    })
    .map((x) => sayItem(x, groups));
  return items.length > 10 ? [...l, `${items.length}가지`] : l;
}
const KST = 9 * 3600000;
/** 한국 시간으로 며칠인가 (2026-12-27) */
export const dayOf = (t) => new Date(t + KST).toISOString().slice(0, 10);
/** 마지막 날. 비우면 끝이 없다. 그날 한국 시간 자정까지 받는다 */
export function refuseDay(day, now) {
  if (day === undefined || day === '') return null;
  const t = typeof day === 'string' && /^20\d\d-\d\d-\d\d$/.test(day) ? Date.parse(day + 'T00:00:00Z') : NaN;
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== day) return '마지막 날을 다시 고른다';
  return day < dayOf(now) ? '마지막 날이 이미 지났다' : null;
}
