// 게임 지표. 서버의 답을 읽고, 거르고, 화면과 담당에게 줄 모양으로 모으는 곳은 여기 하나다. 서버의 칸 이름이 바뀌면 이 파일만 고친다.
// 누구의 것인지 모르는, 날마다 합친 수만 온다. 사람은 기기로 센다: 두 기기를 쓰면 둘이다. null은 「아직 모으지 않았다」이고 0이 아니다.
export class StatsError extends Error {}
const no = (t) => {
  throw new StatsError(t);
};
export const FEW = 20, // 이보다 적으면 비율 대신 「7명 가운데 3명」으로 보인다
  VIEWS = { today: '오늘', people: '사람', play: '놀 거리', village: '마을', health: '건강' },
  SPANS = { people: [7, 30, 90], play: [7, 30] };
// ── 날과 때 ── 하루는 한국 시간 0시부터 24시까지이다. 이 컴퓨터의 시간대를 쓰지 않는다
const HOUR = 3600000,
  DAY = 24 * HOUR,
  KST = 9 * HOUR,
  WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const num8 = (d) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(),
  start = (day) => Date.UTC(Math.floor(day / 10000), (Math.floor(day / 100) % 100) - 1, day % 100);
export const dayAt = (ms) => num8(new Date(ms + KST)),
  addDays = (day, n) => num8(new Date(start(day) + n * DAY)),
  daysOf = (from, to) => Array.from({ length: (start(to) - start(from)) / DAY + 1 }, (_, i) => addDays(from, i)),
  weekday = (day) => WEEK[new Date(start(day)).getUTCDay()],
  sayDay = (day) => `${Math.floor(day / 100) % 100}월 ${day % 100}일`,
  clock = (ms) => new Date(ms + KST).toISOString().slice(11, 16);
// ── 말 ──
export const many = (n) => n.toLocaleString('ko-KR'),
  sayTime = (sec) => {
    if (sec === null) return '모름';
    if (sec < 60) return `${Math.round(sec)}초`;
    const m = Math.round(sec / 60);
    return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
  },
  /** 비율. 스무 명(번)보다 적으면 몇 가운데 몇인지로 말한다 */
  part = (n, of, unit = '명') =>
    n === null || of === null
      ? '모름'
      : of === 0
        ? '아직 없음'
        : of < FEW
          ? `${of}${unit} 가운데 ${n}${unit}`
          : `${Math.round((n / of) * 100)}%`;
/** 우연히 흔들린 것보다 크게 달라졌는가. 사람이 적을 때 한두 명으로 호들갑 떨지 않게 한다 */
export const differs = (a, b) => a !== null && b !== null && Math.abs(a - b) > 2 * Math.sqrt(a + b);
// ── 서버의 답을 거르기 ── 모르는 것, 음수, 글자는 null이다
const n0 = (x) => (Number.isFinite(x) && x >= 0 ? x : null),
  KEY = /^[a-z0-9]{1,10}\.[a-z0-9_-]{1,24}(:[a-z0-9_-]{1,16})?$/,
  arr = (x) => (Array.isArray(x) ? x : []),
  listOf = (x) => (Array.isArray(x) ? x : (x?.list ?? x?.rows ?? x?.days ?? [])),
  // 열쇠마다 [열림, 끝남, 건너뜀, 걸린 초]. 통째로 없으면 모으지 않은 것이다
  cells = (x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(
          Object.entries(x)
            .filter(([k, v]) => KEY.test(k) && Array.isArray(v))
            .map(([k, v]) => [k, [0, 1, 2, 3].map((i) => n0(v[i]) ?? 0)]),
        )
      : null,
  each = (x, q, f) => {
    const by = new Map(arr(listOf(x)).map((d) => [d?.day, d]));
    return daysOf(q.from, q.to).map((day) => ({ day, ...f(by.get(day) ?? {}) }));
  };
const READ = {
  now: (x) => ({
    online: n0(x.online),
    peak: n0(x.peak?.n) === null ? null : { n: x.peak.n, at: n0(x.peak.at) },
    line: arr(x.line)
      .filter((p) => n0(p?.[0]) !== null)
      .map(([at, n]) => [at, n0(n)]),
    add: cells(x.today),
    was: n0(x.was?.online), // 이레 전 같은 때의 동접
  }),
  sums: (x, q) => each(x, q, (d) => ({ add: cells(d.add) })),
  online: (x, q) => each(x, q, (d) => ({ peak: n0(d.peak), avg: n0(d.avg) })),
};
// ── 합친 수에서 뜻을 꺼내기 ──
const at = (add, k, i = 0) => add?.[k]?.[i] ?? 0,
  kindOf = (k) => k.split('.')[0],
  /** 놀 거리가 아닌 종류. 저마다 볼 곳이 따로 있다 */
  META = ['come', 'time', 'hour', 'dev', 'lang', 'town', 'bad', 'first', 'sad'],
  WELL = 'come,time,hour,bad,sad,first';
/** 하루. 모으지 않은 날은 모두 null이다 */
const dayOf = ({ day, add }) => {
  const dau = add && at(add, 'come.day'),
    mean = (k) => (dau ? at(add, k, 3) / dau : null);
  return {
    day,
    dau,
    fresh: add && at(add, 'first.enter'),
    came: add && at(add, 'come.in'),
    on: mean('time.on'),
    play: mean('time.play'),
  };
};
/** 여러 날을 하나로 더한다. 모은 날이 하나도 없으면 null이다 */
const pile = (days) => {
  const got = (days ?? []).filter((d) => d.add);
  if (!got.length) return null;
  const m = {};
  for (const { add } of got)
    for (const [k, v] of Object.entries(add)) v.forEach((n, i) => ((m[k] ??= [0, 0, 0, 0])[i] += n));
  return { days: got.length, add: m };
};
const HOURS = Array.from({ length: 24 }, (_, h) => `hour.h${String(h).padStart(2, '0')}`);
/** 이용자와 게임의 건강 */
const wellOf = (days) => {
  const p = pile(days);
  if (!p) return null;
  const come = at(p.add, 'come.day'),
    sec = HOURS.map((k) => at(p.add, k, 3)),
    all = sec.reduce((a, b) => a + b, 0);
  return {
    days: p.days,
    come,
    on: come ? at(p.add, 'time.on', 3) / come : null,
    night: all ? sec.slice(0, 6).reduce((a, b) => a + b, 0) / all : null, // 논 시간 가운데 밤 0시부터 6시
    sad: { n: at(p.add, 'sad.left'), of: at(p.add, 'sad.seen') },
    err: at(p.add, 'bad.err'),
    slow: at(p.add, 'bad.slow'),
    save: at(p.add, 'bad.save'),
  };
};
/** 한 종류의 칸마다의 수. 많은 차례 */
const binsOf = (add, kind) =>
  Object.entries(add)
    .filter(([k, v]) => kindOf(k) === kind && v[0])
    .map(([k, v]) => [k, v[0]])
    .sort((a, b) => b[1] - a[1]);
const pathOf = (what, q) => {
  const p = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
  return `stats/${what}${p ? `?${p}` : ''}`;
};
const cleanNames = (x) =>
  Object.fromEntries(
    arr(x)
      .filter((p) => typeof p?.key === 'string' && typeof p.name === 'string')
      .map((p) => [p.key, p.name.slice(0, 30)]),
  );
const words = (x) =>
  Object.fromEntries(
    Object.entries(x && typeof x === 'object' ? x : {})
      .filter(([, t]) => typeof t === 'string' && t)
      .map(([k, t]) => [k, t.slice(0, 30)]),
  );
/** 게임의 이름표 { kinds, list: [{ key, name, picks }], lands }를 열쇠 하나로 찾게 편다. 답은 `열쇠:답`으로 찾는다 */
export const playNames = (x) => ({
  ...words(x?.kinds),
  ...cleanNames(x?.list),
  ...Object.fromEntries(
    arr(x?.list).flatMap((p) => Object.entries(words(p?.picks)).map(([k, t]) => [`${p.key}:${k}`, t])),
  ),
});
/** 끝까지 간 비율. 아직 하고 있는 것이 섞이지 않게 닫힌 것(끝남과 건너뜀) 가운데로 센다. 셀 수 없는 종류에는 지어내지 않는다 */
export const doneOf = (r) => (r.how === 'both' ? part(r.done, r.done + r.skip, '번') : '세지 않음');
export const timesOf = (r) => (r.how === 'once' ? r.done : r.n);
export const eachOf = (r) =>
  r.how === 'both' ? (r.done + r.skip ? sayTime(r.sec / (r.done + r.skip)) : '모름') : '세지 않음';
/** 하루에 온 사람 100명마다 몇 번. 기간의 길이가 달라도 견줄 수 있다 */
export const per100 = (r, come) => (come ? (timesOf(r) / come) * 100 : null);
export const sayRate = (n) => (n === null ? '모름' : `${n < 10 ? Math.round(n * 10) / 10 : many(Math.round(n))}번`);
export const percent = (r) => (r === null || r === undefined ? '모름' : `${Math.round(r * 100)}%`);
/** 놀 거리마다의 줄 */
const rowsOf = (add) => {
  const rows = new Map(),
    row = (key) => {
      if (!rows.has(key)) rows.set(key, { key, n: 0, done: 0, skip: 0, sec: 0, answers: [], bare: true });
      return rows.get(key);
    };
  for (const [k, [n, done, skip, sec]] of Object.entries(add)) {
    if (META.includes(kindOf(k))) continue;
    const [base, answer] = k.split(':');
    if (answer) row(base).answers.push({ key: k, answer, n: done || n });
    else Object.assign(row(base), { n, done, skip, sec, bare: false });
  }
  const l = [...rows.values()];
  // 물음은 고른 답만 온다. 답을 모두 더하면 물음에 답한 횟수이다
  for (const r of l) {
    if (r.bare) r.done = r.answers.reduce((a, b) => a + b.n, 0);
    delete r.bare;
    r.answers.sort((a, b) => b.n - a.n);
  }
  // 무엇을 세는지는 종류마다 다르다. 이름을 적어 두지 않고 온 숫자로 가른다
  const count = (r, f) => l.some((b) => kindOf(b.key) === kindOf(r.key) && b[f]);
  for (const r of l) r.how = !count(r, 'n') ? 'once' : count(r, 'done') || count(r, 'skip') ? 'both' : 'open';
  return l.filter(timesOf).sort((a, b) => timesOf(b) - timesOf(a));
};
/**
 * ask(path): 진짜 게임에 묻는다 { code, x }. linked(): 이었는가 { on, why }
 * practice(what, q, { now, names }): 지어낸 숫자. 진짜 숫자가 하나라도 오면 다시는 섞지 않는다
 */
export function openStats({ ask, linked, practice, names = () => ({}), marks = () => [], now = () => Date.now() }) {
  const kept = new Map();
  /** 답 하나. 같은 것을 거듭 묻지 않게 잠깐 기억한다 */
  async function get(what, q = {}, fresh = false) {
    const path = pathOf(what, q),
      old = kept.get(path),
      life = what === 'now' ? 55000 : 10 * 60000;
    if (old && !fresh && now() - old.at < life) return old.value;
    const value = ask(path).then(({ code, x }) => {
      if (code === 404) return { closed: '진짜 게임이 지표를 아직 열지 않았다' };
      if (code === 200 && x?.off === true) return { closed: '진짜 게임에서 기록이 꺼져 있다' };
      if (code !== 200 || !x || typeof x !== 'object')
        no(
          code === 0
            ? '진짜 게임에 닿지 않는다. 인터넷과 주소를 본다'
            : code === 401 || code === 403
              ? '진짜 게임이 열쇠를 받아 주지 않았다'
              : `진짜 게임이 지표를 주지 못했다 (${code}). 잠시 뒤에 다시 읽는다`,
        );
      return { data: READ[what](x, q), upto: n0(x.upto), trial: x.trial === true };
    });
    kept.set(path, { at: now(), value });
    value.catch(() => kept.delete(path)); // 막힌 답은 기억하지 않는다
    if (kept.size > 60) kept.delete(kept.keys().next().value);
    return value;
  }
  /** 한 화면에 드는 답을 모두 같은 곳에서 읽는다. 연습용과 진짜를 한 화면에 섞지 않는다 */
  async function reader(fresh) {
    const at = now(),
      link = linked();
    let why = link.on ? '' : link.why,
      first = null;
    if (!why) {
      first = await get('now', {}, fresh);
      why = first.closed ?? '';
    }
    const fake = !!why;
    let live = null, // 「오늘」은 방금까지의 숫자이다
      upto = null,
      trial = false; // 시험 계정에만 켜 둔 때. 서버와의 약속은 아직 제안이다
    const closed = [];
    const read = async (what, q = {}) => {
      const r = fake
        ? ((x) => ({ data: READ[what](x, q), upto: n0(x.upto) }))(practice(what, q, { now: at, names: names() }))
        : what === 'now'
          ? first
          : await get(what, q, fresh);
      if (r.closed) {
        closed.push(what);
        return null;
      }
      if (what === 'now') live = r.upto;
      else if (r.upto !== null) upto = upto === null ? r.upto : Math.min(upto, r.upto);
      trial ||= r.trial === true;
      return r.data;
    };
    return { at, read, end: () => ({ fake, why, upto: live ?? upto, trial, closed }) };
  }
  const nameOf = () => {
    const x = names() ?? {},
      id = (l) => Object.fromEntries(arr(l).map((e) => [String(e.id), e.name]));
    return {
      play: playNames(x.plays),
      era: id(x.eras),
      land: { ...words(x.plays?.lands), ...id(x.lands), home: '처음의 땅' },
    };
  };
  const make = {
    async today({ read, today }) {
      const [now, days] = await Promise.all([
          read('now'),
          read('sums', { from: addDays(today, -14), to: addDays(today, -1), kind: WELL }),
        ]),
        of = (n) => (days ? dayOf(days.at(-n)) : null),
        { add, ...live } = now;
      return {
        today,
        live: {
          ...live,
          ...dayOf({ day: today, add }),
          err: add && at(add, 'bad.err'),
          save: add && at(add, 'bad.save'),
        },
        yesterday: of(1),
        same: of(7),
        before: of(8),
        week: wellOf(days?.slice(7)),
        prior: wellOf(days?.slice(0, 7)),
      };
    },
    async people({ read, today, span }) {
      const from = addDays(today, -span),
        to = addDays(today, -1),
        first = Math.floor(to / 100) * 100 + 1, // 어제가 든 달의 첫날
        before = Math.floor(addDays(first, -1) / 100) * 100 + 1,
        [sums, online, come] = await Promise.all([
          read('sums', { from, to, kind: 'come,time,hour,dev,lang,first' }),
          read('online', { from, to }),
          read('sums', { from: before, to, kind: 'come' }),
        ]),
        p = pile(sums);
      return {
        span,
        days:
          sums?.map((d, i) => ({ ...dayOf(d), peak: online?.[i].peak ?? null, avg: online?.[i].avg ?? null })) ?? null,
        month: come && { now: grow(come.filter((d) => d.day >= first)), was: grow(come.filter((d) => d.day < first)) },
        first: p && binsOf(p.add, 'first').map(([key, n]) => ({ key, n })),
        // 그 시간에 켜 둔 사람의 평균. 본 초를 모두 더해 한 시간으로 나눈다
        hours: p && HOURS.map((k) => at(p.add, k, 3) / 3600 / p.days),
        dev: p && binsOf(p.add, 'dev'),
        lang: p && binsOf(p.add, 'lang'),
        marks: marks(from, to),
      };
    },
    async play({ read, today, span }) {
      const p = pile(await read('sums', { from: addDays(today, -span), to: addDays(today, -1) }));
      return { span, days: p?.days ?? 0, come: p && at(p.add, 'come.day'), rows: p && rowsOf(p.add) };
    },
    async village({ read, today }) {
      const day = addDays(today, -1),
        p = pile(await read('sums', { from: day, to: day, kind: 'town' })),
        by = new Map();
      // town.무엇-칸. 다섯 곳보다 적은 칸은 누구인지 짐작할 수 있어 묶는다
      for (const [k, n] of p ? binsOf(p.add, 'town') : []) {
        const what = k.slice(5).split('-')[0],
          l = by.get(what) ?? by.set(what, []).get(what),
          few = l.find(([b]) => b === 'few');
        if (n >= 5) l.push([k, n]);
        else if (few) few[1] += n;
        else l.push(['few', n]);
      }
      return {
        day,
        groups: p && [...by].map(([what, l]) => ({ what, bins: l })),
        all: (by.get('era') ?? []).reduce((a, [, n]) => a + n, 0),
      };
    },
    async health({ read, today }) {
      const days = await read('sums', { from: addDays(today, -14), to: addDays(today, -1), kind: WELL });
      return { week: wellOf(days?.slice(7)), prior: wellOf(days?.slice(0, 7)) };
    },
  };
  async function view({ view: v = 'today', span, fresh = false } = {}) {
    if (!Object.hasOwn(VIEWS, v)) no('모르는 화면이다');
    const s = SPANS[v] ? (span ?? 30) : 0;
    if (s && !SPANS[v].includes(s)) no('고를 수 없는 기간이다');
    const r = await reader(fresh === true),
      x = await make[v]({ read: r.read, today: dayAt(r.at), span: s }),
      end = r.end();
    if (v === 'today') x.watch = watch({ ...x, ...end, at: r.at });
    const known = nameOf();
    if (end.fake) known.play = { ...playNames(practice('names')), ...known.play };
    // 이름표에 적힌 차례를 따른다. 고장만 많은 차례 그대로 둔다
    const order = new Map(Object.keys(known.play).map((k, i) => [k, i])),
      by = (a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9);
    x.first?.sort((a, b) => by(a.key, b.key));
    x.groups?.sort((a, b) => TOWN.indexOf(a.what) - TOWN.indexOf(b.what));
    for (const g of x.groups ?? [])
      if (g.what !== 'land') g.bins.sort((a, b) => by(a[0], b[0]) || a[0].localeCompare(b[0]));
    return { view: v, at: r.at, ...end, names: known, ...x };
  }
  return { view, forAgent: async (q) => brief(await view(q)) };
}
/** 그달 들어 온 사람을 날마다 쌓아 올린다. 모으지 못한 날이 있으면 그만큼 적게 나온다 */
const grow = (days) => {
  let sum = 0;
  const l = days.map((d) => ({ day: d.day, n: d.add ? (sum += at(d.add, 'come.month')) : null }));
  return { list: l, whole: l.every((d) => d.n !== null) };
};
/** 눈여겨볼 것. 숫자가 무엇인지만 말하고 까닭을 짐작하지 않는다. 바로 고칠 것, 사람의 건강, 사람 수의 차례 */
export function watch({ live, yesterday, before, week, prior, today, at: now }) {
  const l = [],
    add = (tone, text, go) => l.push({ tone, text, go }),
    late = now - (start(today) - KST) > HOUR,
    enough = week?.come >= FEW && prior?.come >= FEW;
  if (live?.save) add('bad', `오늘 저장 실패가 ${many(live.save)}번 있었다`, 'health');
  if (week && live?.err > week.err / week.days && differs(live.err, week.err / week.days))
    add('warn', `오늘 화면 오류가 벌써 ${many(live.err)}번으로 여느 날보다 많다`, 'health');
  if (yesterday && yesterday.dau === null && late) add('warn', '어제의 숫자가 모이지 않았다', 'people');
  if (enough && week.night !== null && prior.night !== null && week.night - prior.night >= 0.1)
    add(
      'warn',
      `밤 0시부터 6시 사이에 논 시간이 지난 이레에 ${percent(week.night)}로, 그 앞 이레의 ${percent(prior.night)}보다 늘었다`,
      'health',
    );
  if (enough && week.on > prior.on * 1.3)
    add(
      'warn',
      `한 사람이 하루에 켜 둔 시간이 ${sayTime(week.on)}으로, 그 앞 이레의 ${sayTime(prior.on)}보다 길어졌다`,
      'health',
    );
  const [a, b] = [week?.sad, prior?.sad];
  if (a?.of >= FEW && b?.of >= FEW && a.n / a.of - b.n / b.of > 0.1)
    add('warn', `슬픈 장면 바로 뒤에 나간 비율이 ${percent(b.n / b.of)}에서 ${percent(a.n / a.of)}로 늘었다`, 'health');
  for (const [k, t] of [
    ['dau', '온 사람'],
    ['fresh', '새로 시작한 사람'],
  ])
    if (yesterday && before && differs(yesterday[k], before[k]))
      add(
        yesterday[k] > before[k] ? 'good' : 'warn',
        `어제 ${t}이 ${many(yesterday[k])}명으로, 지난주 ${weekday(before.day)}요일의 ${many(before[k])}명보다 ${yesterday[k] > before[k] ? '많다' : '적다'}`,
        'people',
      );
  const rank = { bad: 0, warn: 1, good: 2 };
  return l.sort((x, y) => rank[x.tone] - rank[y.tone]).slice(0, 3);
}
/** 담당이 읽을 것. 어디서 온 숫자인지를 맨 앞에 적고, 작은 수의 비율은 이미 말로 바꾸어 준다 */
export function brief(v) {
  const top = {
      ...(v.fake
        ? { 연습용: `지어낸 숫자이다. ${v.why}. 진짜 게임에서 일어난 일처럼 말하지 않는다` }
        : v.trial
          ? { 자료: '시험 계정에서만 온 숫자이다. 모든 이용자의 일처럼 말하지 않는다' }
          : { 자료: '진짜 게임의 숫자' }),
      화면: VIEWS[v.view],
      언제까지: v.upto === null ? '모름' : `${sayDay(dayAt(v.upto))} ${clock(v.upto)}`,
      '세는 법':
        '사람은 기기로 센다. 두 기기를 쓰면 둘이다. 누가 다시 왔는지(잔존율)와 놀이마다 몇 사람이 했는지는 세지 않는다',
      ...(v.closed.length ? { '아직 열리지 않은 것': v.closed } : {}),
    },
    name = (k) => v.names.play[k] ?? k,
    day = (d) =>
      d && {
        날: `${sayDay(d.day)} (${weekday(d.day)})`,
        ...(d.dau === null
          ? { 숫자: '아직 모으지 않았다' }
          : {
              '온 사람': d.dau,
              '새로 시작한 사람': d.fresh,
              '들어온 횟수': d.came,
              '한 사람이 켜 둔 시간(평균)': sayTime(d.on),
              '한 사람이 손을 댄 시간(평균)': sayTime(d.play),
              ...(d.peak === undefined ? {} : { '최고 동접': d.peak }),
            }),
      },
    well = (h) =>
      h && {
        '모은 날': h.days,
        '한 사람이 하루에 켜 둔 시간(평균)': sayTime(h.on),
        '논 시간 가운데 밤 0~6시': percent(h.night),
        '슬픈 장면 바로 뒤에 나감': part(h.sad.n, h.sad.of, '번'),
        '끊긴 장면': h.slow,
        '화면 오류': h.err,
        '저장 실패': h.save,
      },
    body = {
      today: () => ({
        지금: {
          '켜 둔 사람': v.live.online,
          '오늘 온 사람(지금까지)': v.live.dau,
          '오늘 새로 시작한 사람(지금까지)': v.live.fresh,
          '오늘 최고 동접': v.live.peak?.n ?? null,
        },
        어제: day(v.yesterday),
        '어제의 지난주 같은 요일': day(v.before),
        '눈여겨볼 것': v.watch.map((w) => w.text),
        '지난 이레의 건강': well(v.week),
        '그 앞 이레의 건강': well(v.prior),
      }),
      people: () => ({
        날마다: v.days?.map(day),
        '이달 들어 온 사람': v.month?.now.list.findLast((d) => d.n !== null)?.n ?? null,
        '지난달에 온 사람': v.month?.was.list.findLast((d) => d.n !== null)?.n ?? null,
        ...(v.month && !(v.month.now.whole && v.month.was.whole)
          ? { '달마다의 수에 대해': '모으지 못한 날이 있어 실제보다 적다' }
          : {}),
        '첫걸음(그 기간에 마친 수. 같은 사람을 따라간 것이 아니다)': v.first?.map((s) => `${name(s.key)}: ${s.n}명`),
      }),
      play: () => ({
        '모은 날': v.days,
        '놀 거리': v.rows?.slice(0, 40).map((r) => ({
          이름: name(r.key),
          횟수: timesOf(r),
          '하루에 온 사람 100명마다(늦게 열리는 놀이는 낮게 나온다)': sayRate(per100(r, v.come)),
          '끝까지 간 비율': doneOf(r),
          '한 번에 걸린 시간(평균)': eachOf(r),
        })),
      }),
      village: () => ({
        날: sayDay(v.day),
        ...Object.fromEntries(
          (v.groups ?? []).map((g) => [groupName(v, g.what), g.bins.map(([k, n]) => `${binName(v, k)}: ${n}곳`)]),
        ),
      }),
      health: () => ({ '지난 이레': well(v.week), '그 앞 이레': well(v.prior) }),
    };
  return { ...top, ...body[v.view]() };
}
const TOWN = ['era', 'land', 'folk', 'food', 'pals'],
  TITLE = { era: '시대', land: '고장', folk: '식구', food: '식량', pals: '친구' };
export const groupName = (v, what) => TITLE[what] ?? what;
/** 칸의 이름. 게임의 이름표는 「식구: 30명대」처럼 묶음의 이름을 앞에 붙여 준다 */
export const binName = (v, k) => {
  if (k === 'few') return '다섯 곳보다 적은 칸들';
  const [, what, bin] = k.match(/^town\.([a-z0-9]+)-(.+)$/) ?? [],
    given = v.names.play[k];
  return given ? given.slice(given.indexOf(': ') + 1).trim() : (v.names[what]?.[bin] ?? bin ?? k);
};
