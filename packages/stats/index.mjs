// 게임 지표. 서버의 답을 읽고, 거르고, 화면과 담당에게 줄 모양으로 모으는 곳은 여기 하나다. 서버의 칸 이름이 바뀌면 이 파일만 고친다.
// 사람마다의 기록은 다루지 않는다. null은 「아직 모으지 않았다」이고 0이 아니다.
export class StatsError extends Error {}
const no = (t) => {
  throw new StatsError(t);
};
export const FEW = 20, // 이보다 적으면 비율 대신 「7명 가운데 3명」으로 보인다
  AGES = [1, 3, 7, 14, 30],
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
  key = (x) => (typeof x === 'string' && /^[a-z0-9]{1,10}\.[a-z0-9_-]{1,24}(:[a-z0-9_-]{1,16})?$/.test(x) ? x : null),
  half = (x) => n0(x?.p50),
  arr = (x) => (Array.isArray(x) ? x : []),
  // 칸마다의 수. { 칸: 수 }와 [[칸, 수]]를 모두 읽는다
  bins = (x) =>
    (Array.isArray(x) ? x : Object.entries(x && typeof x === 'object' ? x : {}))
      .map(([k, n]) => [String(k).slice(0, 24), n0(n)])
      .filter(([, n]) => n !== null),
  listOf = (x) => (Array.isArray(x) ? x : (x?.list ?? x?.rows ?? x?.days ?? []));
const READ = {
  now: (x) => ({
    online: n0(x.online),
    peak: n0(x.peak?.n) === null ? null : { n: x.peak.n, at: n0(x.peak.at) },
    dau: n0(x.dau),
    fresh: n0(x.fresh),
    err: n0(x.hour?.err),
    save: n0(x.hour?.save),
    line: arr(x.line)
      .filter((p) => n0(p?.[0]) !== null)
      .map(([at, n]) => [at, n0(n)]),
    // 지난주 같은 요일 이맘때. 아직 제안이다. 없으면 그날 하루의 수를 따로 보인다
    was:
      x.was && typeof x.was === 'object'
        ? { online: n0(x.was.online), dau: n0(x.was.dau), fresh: n0(x.was.fresh) }
        : null,
  }),
  days: (x, q) => {
    const by = new Map(listOf(x).map((d) => [d?.day, d]));
    return daysOf(q.from, q.to).map((day) => {
      const d = by.get(day) ?? {};
      return {
        day,
        ...Object.fromEntries(['dau', 'wau', 'mau', 'fresh', 'back', 'came', 'peak'].map((k) => [k, n0(d[k])])),
        on: half(d.on),
        play: half(d.play),
        hours: Array.isArray(d.hours) && d.hours.length === 24 ? d.hours.map(n0) : null,
        dev: bins(d.dev),
        lang: bins(d.lang),
        land: bins(d.land),
      };
    });
  },
  cohorts: (x) =>
    listOf(x)
      .filter((d) => n0(d?.size) !== null && n0(d.day) !== null)
      .map((d) => ({ day: d.day, size: d.size, kept: Object.fromEntries(AGES.map((a) => [a, n0(d.kept?.[a])])) }))
      .sort((a, b) => b.day - a.day),
  first: (x) =>
    listOf(x)
      .filter((d) => key(d?.key) && n0(d.users) !== null)
      .map((d) => ({ key: d.key, users: d.users })),
  play: (x) =>
    listOf(x)
      .filter((d) => key(d?.key) && n0(d.users) !== null)
      .map((d) => ({
        key: d.key,
        ...Object.fromEntries(['users', 'n', 'done', 'skip', 'sec', 'mid', 'again'].map((k) => [k, n0(d[k])])),
      })),
  village: (x) => ({ era: bins(x.era), land: bins(x.land), folk: bins(x.folk) }),
  health: (x) => ({
    ...Object.fromEntries(['load', 'slow', 'err', 'save', 'long', 'night'].map((k) => [k, n0(x[k])])),
    // 슬픈 장면 뒤에 나간 사람. 몇 명 가운데인지가 함께 와야 비율을 말할 수 있다
    sad: n0(x.sad?.n) === null || n0(x.sad.of) === null ? null : { n: x.sad.n, of: x.sad.of },
    sadRate: n0(x.sad),
  }),
};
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
/** 셀 수 있는 비율만 말로 낸다. 한 번에 끝나는 일에는 연 수가 없고, 열기만 하는 것에는 끝난 수가 없다 */
export const rateOf = (r, k) =>
  k === 'again'
    ? r.how === 'once'
      ? '세지 않음'
      : part(r.again, r.users)
    : r.how === 'both'
      ? part(r[k], r.n, '번')
      : '세지 않음';
export const timesOf = (r) => (r.how === 'once' ? r.done : r.n);
/** 한 번에 걸린 시간. 가운데 사람의 값이 없으면 평균을 내고 그렇게 적는다 */
export const eachOf = (r) =>
  r.how === 'both'
    ? r.mid !== null
      ? sayTime(r.mid)
      : r.n && r.sec !== null
        ? `평균 ${sayTime(r.sec / r.n)}`
        : '모름'
    : '세지 않음';
const total = (l) => l.reduce((a, [, n]) => a + n, 0);
/** 온 날들을 하나로 더한다. 하나라도 모은 날이 있을 때만 수를 낸다 */
const merge = (days, k) => {
  const m = new Map();
  for (const d of days) for (const [b, n] of d[k]) m.set(b, (m.get(b) ?? 0) + n);
  return [...m].sort((a, b) => b[1] - a[1]);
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
      return { data: READ[what](x, q), upto: n0(x.upto), share: n0(x.share), trial: x.trial === true };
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
      trial = false, // 시험 계정에만 켜 둔 때. 서버와의 약속은 아직 제안이다
      share = null;
    const closed = [];
    const read = async (what, q = {}) => {
      const r = fake
        ? ((x) => ({ data: READ[what](x, q), upto: n0(x.upto), share: n0(x.share) }))(
            practice(what, q, { now: at, names: names() }),
          )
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
      if (r.share !== null) share = share === null ? r.share : Math.min(share, r.share);
      return r.data;
    };
    return { at, read, end: () => ({ fake, why, upto: live ?? upto, share, trial, closed }) };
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
      const last = addDays(today, -1),
        [live, days, week, before] = await Promise.all([
          read('now'),
          read('days', { from: addDays(today, -14), to: last }),
          read('health', { from: addDays(today, -7), to: last }),
          read('health', { from: addDays(today, -14), to: addDays(today, -8) }),
        ]),
        of = (d) => days?.find((x) => x.day === d) ?? null,
        lone = { live, yesterday: of(last), same: of(addDays(today, -7)), before: of(addDays(today, -8)) };
      return { today, ...lone, week, prior: before };
    },
    async people({ read, today, span }) {
      const from = addDays(today, -span),
        to = addDays(today, -1),
        [days, cohorts, first] = await Promise.all([
          read('days', { from, to }),
          read('cohorts', { from: addDays(today, -Math.max(span, 45)), to }),
          read('first', { from, to }),
        ]);
      return {
        span,
        days,
        cohorts,
        kept: cohorts && pooled(cohorts),
        first,
        hours:
          days &&
          Array.from({ length: 24 }, (_, h) => {
            const l = days.map((d) => d.hours?.[h] ?? null).filter((n) => n !== null);
            return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
          }),
        dev: days && merge(days, 'dev'),
        lang: days && merge(days, 'lang'),
        marks: marks(from, to),
      };
    },
    async play({ read, today, span }) {
      const from = addDays(today, -span),
        to = addDays(today, -1),
        [list, days] = await Promise.all([read('play', { from, to }), read('days', { from: to, to })]),
        of = (span === 7 ? days?.[0]?.wau : days?.[0]?.mau) ?? null, // 그 기간에 온 사람
        kindOf = (r) => r.key.split('.')[0],
        // 첫걸음은 「사람」에서, 슬픈 장면은 「건강」에서 본다
        mine = (list ?? []).filter((r) => !['first', 'sad'].includes(kindOf(r))),
        rows = mine.filter((r) => !r.key.includes(':')).map((r) => ({ ...r, answers: [] })),
        count = (r, k) => rows.reduce((a, b) => a + (kindOf(b) === kindOf(r) ? (b[k] ?? 0) : 0), 0);
      // 무엇을 세는지는 종류마다 다르다. 이름을 적어 두지 않고 온 숫자로 가른다
      for (const r of rows) r.how = !count(r, 'n') && count(r, 'done') ? 'once' : count(r, 'done') ? 'both' : 'open';
      for (const a of mine) {
        const [base, answer] = a.key.split(':');
        if (answer) rows.find((r) => r.key === base)?.answers.push({ key: a.key, answer, users: a.users });
      }
      return { span, of, rows: list && rows.sort((a, b) => b.users - a.users) };
    },
    async village({ read, today }) {
      const day = addDays(today, -1),
        x = await read('village', { day });
      return { day, ...(x ?? { era: [], land: [], folk: [] }), all: x && total(x.era) };
    },
    async health({ read, today }) {
      const last = addDays(today, -1),
        [week, prior, days] = await Promise.all([
          read('health', { from: addDays(today, -7), to: last }),
          read('health', { from: addDays(today, -14), to: addDays(today, -8) }),
          read('days', { from: addDays(today, -14), to: last }),
        ]);
      return { week, prior, came: days?.at(-1).wau ?? null, cameBefore: days?.[6].wau ?? null };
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
    return { view: v, at: r.at, ...end, names: known, ...x };
  }
  return { view, forAgent: async (q) => brief(await view(q)) };
}
/** 처음 온 날이 다른 사람들을 한데 모은 잔존율. 아직 그날이 오지 않은 묶음은 빼고 센다 */
export const pooled = (cohorts) =>
  Object.fromEntries(
    AGES.map((a) => {
      const l = cohorts.filter((c) => c.kept[a] !== null);
      return [a, l.length ? { n: l.reduce((s, c) => s + c.kept[a], 0), of: l.reduce((s, c) => s + c.size, 0) } : null];
    }),
  );
/** 눈여겨볼 것. 숫자가 무엇인지만 말하고 까닭을 짐작하지 않는다. 바로 고칠 것, 사람의 건강, 사람 수의 차례 */
export function watch({ live, yesterday, before, week, prior, today, share, trial, at }) {
  const l = [],
    add = (tone, text, go) => l.push({ tone, text, go }),
    late = at - (start(today) - KST) > HOUR; // 밤사이 모으기는 0시 10분에 돈다
  if (live?.save) add('bad', `최근 한 시간에 저장 실패가 ${many(live.save)}번 있었다`, 'health');
  if (week?.err != null && live?.err && live.err > week.err / 168 && differs(live.err, week.err / 168))
    add('warn', `최근 한 시간의 화면 오류가 ${many(live.err)}번으로 여느 때보다 많다`, 'health');
  if (yesterday && yesterday.dau === null && late) add('warn', '어제의 숫자가 아직 모이지 않았다', 'people');
  if (share !== null && share < 0.7 && !trial)
    add('warn', `기록을 보낸 사람이 ${Math.round(share * 100)}%뿐이라 숫자가 실제보다 적다`, 'people');
  for (const [k, t] of [
    ['long', '하루 세 시간을 넘긴 사람'],
    ['night', '밤 0시부터 6시 사이에 한 사람'],
  ])
    if (week && prior && week[k] > prior[k] && differs(week[k], prior[k]))
      add('warn', `${t}이 지난 이레에 ${many(week[k])}명으로, 그 앞 이레의 ${many(prior[k])}명보다 늘었다`, 'health');
  const [a, b] = [week?.sad, prior?.sad];
  if (a?.of >= FEW && b?.of >= FEW && a.n / a.of - b.n / b.of > 0.1)
    add('warn', `슬픈 장면 바로 뒤에 나간 사람이 ${part(b.n, b.of)}에서 ${part(a.n, a.of)}로 늘었다`, 'health');
  for (const [k, t] of [
    ['dau', '온 사람'],
    ['fresh', '새로 온 사람'],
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
      '기록을 보낸 사람': v.share === null ? '모름' : `${Math.round(v.share * 100)}%`,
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
              '새로 온 사람': d.fresh,
              '돌아온 사람': d.back,
              '이레에 온 사람': d.wau,
              '서른 날에 온 사람': d.mau,
              '손을 댄 시간(가운데 사람)': sayTime(d.play),
              '켜 둔 시간(가운데 사람)': sayTime(d.on),
              '최고 동접': d.peak,
            }),
      },
    well = (h) =>
      h && {
        ...(h.load === null ? {} : { '여는 데 걸린 시간(1/1000초)': h.load }),
        '끊긴 장면': h.slow,
        '화면 오류': h.err,
        '저장 실패': h.save,
        '하루 세 시간을 넘긴 사람': h.long,
        '밤 0~6시에 한 사람': h.night,
        '슬픈 장면 바로 뒤에 나감': h.sad ? part(h.sad.n, h.sad.of) : '모름',
      },
    body = {
      today: () => ({
        지금: v.live && {
          '켜 둔 사람': v.live.online,
          '오늘 온 사람(지금까지)': v.live.dau,
          '오늘 새로 온 사람(지금까지)': v.live.fresh,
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
        잔존율:
          v.kept &&
          Object.fromEntries(AGES.map((a) => [`${a}일 뒤`, v.kept[a] ? part(v.kept[a].n, v.kept[a].of) : '모름'])),
        '처음 온 사람의 길': v.first?.map((s) => `${name(s.key)}: ${s.users}명`),
      }),
      play: () => ({
        '그 기간에 온 사람': v.of,
        '놀 거리': v.rows?.slice(0, 40).map((r) => ({
          이름: name(r.key),
          '연 사람': r.users,
          '그동안 온 사람 가운데 연 비율(늦게 열리는 놀이는 낮게 나온다)': part(r.users, v.of),
          '모두 한 횟수': timesOf(r),
          '끝까지 간 비율': rateOf(r, 'done'),
          '이레 안에 또 한 비율': rateOf(r, 'again'),
          '건너뛴 비율': rateOf(r, 'skip'),
          '한 번에 걸린 시간(가운데 사람)': eachOf(r),
        })),
      }),
      village: () => ({
        날: sayDay(v.day),
        시대: v.era.map(([k, n]) => `${binName(v, 'era', k)}: ${n}곳`),
        고장: v.land.map(([k, n]) => `${binName(v, 'land', k)}: ${n}곳`),
        '식구 수': v.folk.map(([k, n]) => `${binName(v, 'folk', k)}: ${n}곳`),
      }),
      health: () => ({ '지난 이레': well(v.week), '그 앞 이레': well(v.prior) }),
    };
  return { ...top, ...body[v.view]() };
}
export const binName = (v, kind, k) =>
  k === 'few' ? '다섯 곳보다 적은 칸들' : kind === 'folk' ? `${k}명` : (v.names[kind]?.[k] ?? k);
