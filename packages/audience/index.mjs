// 조건으로 고른 마을들. 조건은 정해진 이름만 쓴다. 마을을 고르는 일은 진짜 게임의 서버가 하고, 여기서는 살피고 문장으로 읽는다.
// 전자우편, 실제 위치, 아픔과 죽음에 관한 것은 조건으로 두지 않는다.
export const FIELDS = {
  region: { name: '고장', kind: 'pick', from: 'lands' },
  era: { name: '시대', kind: 'pick', from: 'eras' },
  start: { name: '시작한 날', kind: 'span' },
  seen: { name: '마지막으로 들어온 때', kind: 'days' },
  years: { name: '마을의 나이', kind: 'range', unit: '년' },
  people: { name: '사람 수', kind: 'range', unit: '명' },
  food: { name: '먹을거리', kind: 'range', unit: '' },
  med: { name: '약', kind: 'range', unit: '' },
  friends: { name: '친구 수', kind: 'range', unit: '명' },
  giant: { name: '거인', kind: 'has' },
  beast: { name: '짐승', kind: 'has' },
  ally: { name: '동맹', kind: 'has' },
  gift: { name: '보낸 선물', kind: 'gift' },
  id: { name: '직접 고른 마을', kind: 'id' },
};
export const PARTS = { all: '모두 맞음', any: '하나라도 맞음', not: '이것은 빼기' };
export const GOT = { got: '받은 곳', left: '아직 받지 않은 곳', none: '보내지 않은 곳' };
export const MOSTIDS = 500,
  MOSTRULES = 12;
const PLAYER = /^[a-f0-9]{32}$/,
  GIFT = /^[\w-]{1,60}$/,
  int = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 1e6,
  only = (o, l) => Object.keys(o).every((k) => l.includes(k)),
  day = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && isDay(d),
  isDay = (d) => new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
/** 붙여 넣은 글에서 마을 번호만 뽑는다 */
export const idsIn = (t) => [
  ...new Set(
    String(t)
      .toLowerCase()
      .match(/\b[a-f0-9]{32}\b/g) ?? [],
  ),
];
function refuseOne(c, kit) {
  const f = c && typeof c === 'object' && Object.hasOwn(FIELDS, c.f) && FIELDS[c.f];
  if (!f) return '모르는 조건이다';
  const n = f.name;
  if (f.kind === 'pick') {
    if (!only(c, ['f', 'is']) || !Array.isArray(c.is) || !c.is.length || c.is.length > 40) return `${n}: 하나는 고른다`;
    return c.is.every((x) => kit?.[f.from]?.some((o) => o.id === x)) ? null : `${n}: 게임에 없는 것이다`;
  }
  if (f.kind === 'span') {
    if (!only(c, ['f', 'from', 'to']) || (c.from === undefined && c.to === undefined)) return `${n}: 날을 고른다`;
    if (![c.from, c.to].every((d) => d === undefined || day(d))) return `${n}: 날을 다시 고른다`;
    return c.from && c.to && c.from > c.to ? `${n}: 앞뒤 날이 바뀌었다` : null;
  }
  if (f.kind === 'days')
    return only(c, ['f', 'op', 'days']) && ['in', 'out'].includes(c.op) && int(c.days) && c.days >= 1 && c.days <= 999
      ? null
      : `${n}: 며칠인지 적는다 (1~999)`;
  if (f.kind === 'range') {
    if (!only(c, ['f', 'min', 'max']) || (c.min === undefined && c.max === undefined)) return `${n}: 수를 적는다`;
    if (![c.min, c.max].every((x) => x === undefined || int(x))) return `${n}: 0 이상의 수를 적는다`;
    return c.min !== undefined && c.max !== undefined && c.min > c.max ? `${n}: 앞뒤 수가 바뀌었다` : null;
  }
  if (f.kind === 'has')
    return only(c, ['f', 'is']) && typeof c.is === 'boolean' ? null : `${n}: 있음과 없음에서 고른다`;
  if (f.kind === 'gift')
    return only(c, ['f', 'id', 'is']) && GIFT.test(c.id ?? '') && Object.hasOwn(GOT, c.is)
      ? null
      : `${n}: 선물을 고른다`;
  return only(c, ['f', 'is']) &&
    Array.isArray(c.is) &&
    c.is.length > 0 &&
    c.is.length <= MOSTIDS &&
    c.is.every((x) => PLAYER.test(x))
    ? null
    : `${n}: 마을 번호를 넣는다 (${MOSTIDS}곳까지)`;
}
/** 고칠 것이 없으면 null, 아니면 까닭. kit은 게임이 준 고장과 시대의 목록 */
export function refuseRule(r, kit) {
  if (
    !r ||
    typeof r !== 'object' ||
    !only(r, Object.keys(PARTS)) ||
    !Object.keys(PARTS).every((k) => Array.isArray(r[k]))
  )
    return '조건의 모양이 다르다';
  const l = Object.keys(PARTS).flatMap((k) => r[k]);
  if (!l.length) return '조건을 하나는 고른다';
  if (l.length > MOSTRULES) return `조건은 ${MOSTRULES}개까지 쓴다`;
  for (const c of l) {
    const no = refuseOne(c, kit);
    if (no) return no;
  }
  return null;
}
const tail = (w, a, b) => {
    const c = w.charCodeAt(w.length - 1) - 44032;
    return w + (c >= 0 && c < 11172 && c % 28 ? a : b);
  },
  num = (n) => n.toLocaleString('ko-KR'),
  is = (t) => [`${t}이고`, `${t}이거나`, `${t}인`];
/** 조건 하나를 세 꼴로 읽는다: 이고, 이거나, 인 */
function forms(c, kit, giftName) {
  const f = FIELDS[c.f],
    n = tail(f.name, '이', '가');
  if (f.kind === 'pick')
    return is(`${n} ${c.is.map((x) => kit?.[f.from]?.find((o) => o.id === x)?.name ?? x).join(' 또는 ')}`);
  if (f.kind === 'span')
    return is(`${n} ${[c.from && `${c.from}부터`, c.to && `${c.to}까지`].filter(Boolean).join(' ')}`);
  if (f.kind === 'days')
    return c.op === 'in'
      ? ['왔고', '왔거나', '온'].map((x) => `${c.days}일 안에 들어${x}`)
      : ['않았고', '않았거나', '않은'].map((x) => `${c.days}일 넘게 들어오지 ${x}`);
  if (f.kind === 'range')
    return is(
      `${n} ${[c.min !== undefined && `${num(c.min)}${f.unit} 이상`, c.max !== undefined && `${num(c.max)}${f.unit} 이하`].filter(Boolean).join(' ')}`,
    );
  if (f.kind === 'has') return ['고', '거나', '는'].map((x) => `${n} ${c.is ? '있' : '없'}${x}`);
  if (f.kind === 'gift') {
    const g = `「${giftName?.(c.id) ?? c.id}」 선물을`;
    return c.is === 'got'
      ? ['받았고', '받았거나', '받은'].map((x) => `${g} ${x}`)
      : c.is === 'left'
        ? ['않았고', '않았거나', '않은'].map((x) => `${g} 아직 받지 ${x}`)
        : ['않았고', '않았거나', '않은'].map((x) => `${g} 보내지 ${x}`);
  }
  return is(`직접 고른 ${c.is.length}곳`);
}
/** 조건 전체를 한 문장으로 읽는다 */
export function sayRule(r, kit, giftName) {
  const read = (l, k) => l.map((c, i) => forms(c, kit, giftName)[i === l.length - 1 ? 2 : k]).join(' '),
    any = r.any.length ? read(r.any, 1) : '',
    main = r.all.length
      ? any
        ? `${r.all.map((c) => forms(c, kit, giftName)[0]).join(' ')}, (${any})`
        : read(r.all, 0)
      : any;
  return `${main || '모든'} 마을${r.not.length ? `, 단 ${read(r.not, 1)} 곳은 빼기` : ''}`;
}
/** 쉬다 온 이용자만 고르는가 */
export const onlyBack = (r) => [...r.all, ...r.any].some((c) => c.f === 'seen' && c.op === 'out');
// ── 잘못 보냈을 때 ── 이미 받은 것은 거두지 않는 것이 기본이다. 까닭을 찾기 전에 먼저 멈춘다
const KEEP = { do: 'keep', say: '그대로 둔다' },
  BACK = { do: 'back', say: '거둔다' },
  again = (say, note) => ({ do: 'again', say, note });
export const FIXES = {
  less: {
    name: '덜 보냈다',
    left: [BACK, again('맞는 양으로 새로 보낸다', '우리가 잘못해서 양이 모자랐다. 맞는 양으로 다시 보낸다')],
    got: [again('모자란 만큼만 더 보낸다', '우리가 잘못해서 덜 보냈다. 모자란 만큼 더 보낸다')],
  },
  more: { name: '더 보냈다', left: [BACK, again('맞는 양으로 새로 보낸다', '')], got: [KEEP] },
  wrongplace: { name: '받지 않을 마을에 보냈다', left: [BACK], got: [KEEP] },
  missed: { name: '받을 마을을 빠뜨렸다', left: [KEEP], got: [KEEP], none: [again('빠진 곳에만 보낸다', '')] },
  wrongitem: {
    name: '다른 물건을 보냈다',
    left: [BACK, again('맞는 것을 보낸다', '')],
    got: [again('받은 것은 두고 맞는 것도 보낸다', '우리가 다른 물건을 보냈다. 받은 것은 그대로 쓰면 된다')],
  },
  twice: { name: '두 번 보냈다', left: [BACK], got: [KEEP] },
  words: {
    name: '글이 틀렸다',
    left: [BACK, again('글을 고쳐 새로 보낸다', '')],
    got: [{ do: 'tell', say: '바로잡는 소식을 「공지」로 알린다' }],
  },
  broken: {
    name: '받으면 마을이 망가진다',
    left: [BACK],
    got: [{ do: 'tell', say: '개발팀에 바로 알린다. 마을을 잠그고 고치는 화면은 아직 없다' }],
  },
};
