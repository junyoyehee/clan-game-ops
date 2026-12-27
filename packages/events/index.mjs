// 행사와 공지. 게임의 행사 목록(data/events.js)과 시험 마을에서 고친 자료(게임의 design/live.md에 정한 한 장)를 읽어 달력과 점검을 만든다.
// 칸이 맞는지는 게임이 스스로 살핀다. 여기서는 자료를 고쳐 만드는 일만 한다.
export const STEPS = { before: '하루 전', start: '시작', middle: '한가운데', last: '마지막 날', after: '끝난 다음 날' };
export const GUEST = { santa: '산타', lamb: '새해 양' };
// 게임에 행사 목록 파일이 없던 때의 두 행사
export const OLD = [
  { id: 'yule', name: '성탄절', from: [12, 18], to: [12, 31], guest: 'santa' },
  { id: 'dawn', name: '새해 손님', from: [12, 26], to: [1, 10], guest: 'lamb' },
];
const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  at = (y, [m, d], more = 0) => new Date(y, m - 1, d + more, 12),
  no = ([m, d]) => m * 100 + d;
const holds = (e, d) => {
  const t = no([d.getMonth() + 1, d.getDate()]),
    a = no(e.from),
    b = no(e.to);
  return a <= b ? t >= a && t <= b : t >= a || t <= b;
};
// 그해에 시작하는 한 번의 [시작, 끝]. 해를 넘기면 끝은 다음 해이다
export const spanOf = (e, year) => [at(year, e.from), at(year + (no(e.from) > no(e.to) ? 1 : 0), e.to)];
// 그날 게임이 스스로 말해야 하는 것. tree 성탄 나무, guest 하늘로 오는 손님(겹치면 뒤에 적은 행사), open 이 행사가 열려 있다
const wantOf = (list, e, d) => ({
  tree: list.some((x) => x.id === 'yule' && holds(x, d)),
  guest: list.filter((x) => x.guest && holds(x, d)).at(-1)?.guest ?? null,
  open: holds(e, d),
});
/** 행사마다 지금이나 다음에 열리는 날짜와, 앞당겨 볼 때를 붙인다 */
export function planOf(list, now = new Date()) {
  const today = iso(now);
  return list.map((e) => {
    let y = now.getFullYear() - 1;
    while (iso(spanOf(e, y)[1]) < today) y++;
    const [a, b] = spanOf(e, y),
      mid = new Date(a);
    mid.setDate(a.getDate() + Math.floor((b - a) / 172800000));
    const day = {
      before: at(a.getFullYear(), [a.getMonth() + 1, a.getDate()], -1),
      start: a,
      middle: mid,
      last: b,
      after: at(b.getFullYear(), [b.getMonth() + 1, b.getDate()], 1),
    };
    return {
      ...e,
      start: iso(a),
      end: iso(b),
      place: '모든 땅',
      reward: '없음. 보이는 것만 바뀐다',
      steps: Object.entries(STEPS)
        .map(([id, name]) => ({ id, name, day: iso(day[id]), want: wantOf(list, e, day[id]) }))
        .filter((s, i, l) => !['middle', 'last'].includes(s.id) || !l.slice(0, i).some((x) => x.day === s.day)),
    };
  });
}
// 게임이 말한 것(saw)과 견준다. same: 날짜를 바꾸는 동안 저장이 그대로였는가(보상이 몰래 들어오지 않았는가)
export function judge(step, saw, same, id) {
  const rows = [
    { name: step.want.tree ? '성탄 나무가 서 있다' : '성탄 나무가 없다', ok: saw.tree === step.want.tree },
    {
      name: step.want.guest ? `하늘 손님은 ${GUEST[step.want.guest] ?? step.want.guest}이다` : '하늘 손님이 없다',
      ok: saw.guest === step.want.guest,
    },
    ...(saw.open
      ? [
          {
            name: step.want.open ? '게임에서 행사가 열려 있다' : '게임에서 행사가 닫혀 있다',
            ok: saw.open.includes(id) === step.want.open,
          },
        ]
      : []),
    { name: '저장이 바뀌지 않았다', ok: same },
  ];
  return { ok: rows.every((r) => r.ok), rows };
}
// ── 고친 자료 한 장 ──
export const LIVE = ['event_save', 'event_drop', 'news_save', 'news_drop', 'live_open', 'live_clear'];
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x),
  copy = (x) => JSON.parse(JSON.stringify(x)),
  stop = (why) => {
    throw new Error(why);
  };
const event = (x) => ({
  id: x.id,
  name: typeof x.name === 'string' ? x.name.trim() : x.name,
  from: x.from,
  to: x.to,
  ...(x.guest && x.guest !== 'none'
    ? { guest: x.guest, gifts: x.gifts ?? 5, more: x.more ?? 9, rest: x.rest ?? [48, 35] }
    : {}),
});
const line = (r) => {
  const [icon, text, go] = Array.isArray(r) ? r : [r?.icon, r?.text, r?.go];
  return [
    icon,
    typeof text === 'string' ? text.trim() : text,
    ...(go ? [String(go).startsWith('tab:') ? go : `tab:${go}`] : []),
  ];
};
const news = (x, id) => ({
  id,
  day: x.day,
  ...(x.until ? { until: x.until } : {}),
  name: typeof x.name === 'string' ? x.name.trim() : x.name,
  say: typeof x.say === 'string' ? x.say.trim() : x.say,
  art: x.art,
  list: Array.isArray(x.list) ? x.list.map(line) : x.list,
});
/** 명령 하나를 한 자료를 돌려준다. null은 게임에 적힌 그대로라는 뜻이다. own은 게임에 적힌 행사 목록 */
export function changeLive(doc, cmd, own) {
  if (cmd.type === 'live_clear') return null;
  if (cmd.type === 'live_open') {
    if (!obj(cmd.doc)) stop('운영 자료 파일이 아니다');
    if (JSON.stringify(cmd.doc).length > 40000) stop('자료가 너무 크다 (40KB까지)');
    return { ...copy(cmd.doc), rev: 0 };
  }
  const to = doc ? copy(doc) : { v: 1, rev: 0 },
    put = (l, x) => {
      const i = l.findIndex((y) => y.id === x.id);
      if (i < 0) l.push(x);
      else l[i] = x;
    },
    drop = (l, what) => {
      const i = l.findIndex((y) => y.id === cmd.id);
      if (i < 0) stop(`없는 ${what}이다`);
      l.splice(i, 1);
    };
  if (cmd.type.startsWith('event')) {
    to.events ??= copy(own);
    if (cmd.type === 'event_drop') drop(to.events, '행사');
    else {
      if (!obj(cmd.event)) stop('행사의 내용이 없다');
      put(to.events, event(cmd.event));
    }
  } else {
    to.news ??= [];
    if (cmd.type === 'news_drop') drop(to.news, '공지');
    else {
      if (!obj(cmd.news)) stop('공지의 내용이 없다');
      put(to.news, news(cmd.news, cmd.news.id || Math.max(0, ...to.news.map((n) => n.id)) + 1));
    }
  }
  if (JSON.stringify(to).length > 40000) stop('자료가 너무 크다 (40KB까지)');
  return to;
}
export const sayLive = (cmd, doc) =>
  ({
    event_save: `행사 고치기: ${cmd.event?.name}`,
    event_drop: `행사 빼기: ${cmd.id}`,
    news_save: `공지 고치기: ${cmd.news?.name}`,
    news_drop: `공지 빼기: ${doc?.news?.find((n) => n.id === cmd.id)?.name ?? cmd.id}`,
    live_open: '운영 자료 파일 열기',
    live_clear: '행사와 공지를 게임에 적힌 대로',
  })[cmd.type];
// 게임이 돌려준 까닭의 자리(events[0])를 이름으로 바꾼다
export const sayBad = (why, doc) =>
  String(why).replace(
    /\b(events|news)\[(\d+)\](?:\.list\[(\d+)\])?/g,
    (all, k, i, j) =>
      `${k === 'news' ? '공지' : '행사'}「${doc?.[k]?.[i]?.name || +i + 1}」${j ? ` ${+j + 1}째 줄` : ''}`,
  );
