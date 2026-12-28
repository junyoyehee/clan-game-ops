// 연습용 숫자. 서버가 아직 지표를 주지 않을 때 화면을 보려고 지어낸다. 이름도 숫자도 모두 지어낸 것이고, 같은 날을 물으면 늘 같은 답을 낸다.
// 답의 모양은 서버와의 약속과 같아야 한다. 거르고 읽는 일은 index.mjs가 똑같이 한다.
const DAY = 86400000,
  KST = 9 * 3600000;
const dice = (...k) => {
  let x = 2166136261;
  for (const c of k.join('/')) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  x = Math.imul(x ^ (x >>> 15), 2246822507);
  x = Math.imul(x ^ (x >>> 13), 3266489909);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
const ms = (day) => Date.UTC(Math.floor(day / 10000), (Math.floor(day / 100) % 100) - 1, day % 100),
  num = (t) => +new Date(t).toISOString().slice(0, 10).replaceAll('-', ''),
  range = (from, to) => Array.from({ length: (ms(to) - ms(from)) / DAY + 1 }, (_, i) => num(ms(from) + i * DAY));
const STEPS = [
    ['first.in', '들어옴', 1],
    ['first.name', '부족 이름', 0.91],
    ['first.baby', '아기 돌보기', 0.83],
    ['first.star', '별 조각', 0.76],
    ['first.season', '첫 계절', 0.58],
    ['first.hunt', '첫 사냥', 0.51],
    ['first.build', '첫 건물', 0.46],
    ['first.again', '이튿날 다시 옴', 0.34],
  ],
  // [열쇠, 이름, 닿음, 끝까지, 또 함, 건너뜀, 한 번에 걸린 초]
  THINGS = [
    ['trip.a', '연습 여행지 가', 0.46, 0.78, 0.31, 0, 340],
    ['trip.b', '연습 여행지 나', 0.38, 0.71, 0.27, 0, 410],
    ['trip.c', '연습 여행지 다', 0.12, 0.82, 0.58, 0, 380],
    ['trip.d', '연습 여행지 라', 0.29, 0.55, 0.14, 0, 520],
    ['arena.a', '연습 경기 가', 0.52, 0.88, 0.49, 0, 95],
    ['arena.b', '연습 경기 나', 0.33, 0.61, 0.22, 0, 140],
    ['arena.c', '연습 경기 다', 0.09, 0.84, 0.52, 0, 120],
    ['tale.a', '연습 이야기 가', 0.67, 0.72, 0.06, 0.28, 75],
    ['tale.b', '연습 이야기 나', 0.48, 0.81, 0.09, 0.19, 60],
    ['tale.c', '연습 이야기 다', 0.21, 0.64, 0.05, 0.36, 110],
    ['ask.a', '연습 물음 가', 0.41, 0.95, 0.12, 0, 20],
    ['make.a', '연습 만들기', 0.58, 0.9, 0.63, 0, 45],
    ['deco.a', '연습 꾸미기', 0.44, 0.93, 0.6, 0, 160],
    ['visit.a', '연습 친구 방문', 0.17, 0.9, 0.41, 0, 85],
    // 끝난 것만 세는 것. 연 수는 0으로 온다
    ['see.a', '연습 볼거리 가', 0.36, null, 0.2, 0, 0],
    ['trip.new', '연습 새 여행지', 0.035, 0.6, 0.3, 0, 300],
  ],
  KINDS = [
    ['trip', '여행지'],
    ['arena', '경기'],
    ['tale', '이야기'],
    ['ask', '물음'],
    ['make', '만들기'],
    ['deco', '꾸미기'],
    ['visit', '친구'],
    ['see', '볼거리'],
  ];
const HOURS = [2, 1, 1, 0, 0, 1, 2, 5, 7, 5, 5, 6, 9, 7, 6, 7, 8, 10, 12, 15, 17, 16, 12, 6];
/** 그날 온 사람. 스무 날에 한 번쯤은 모으지 못한 날이 있다 */
function one(day, today) {
  const age = Math.round((ms(today) - ms(day)) / DAY),
    week = new Date(ms(day)).getUTCDay(),
    dau = Math.round((128 - age * 0.55) * (week === 0 || week === 6 ? 1.22 : 1) * (0.9 + dice(day, 'd') * 0.2));
  return { age, dau: Math.max(8, dau), fresh: Math.max(2, Math.round(dau * (0.12 + dice(day, 'f') * 0.08))) };
}
export function practice(what, q = {}, { now = Date.now(), names = {} } = {}) {
  if (what === 'names')
    return {
      kinds: Object.fromEntries(KINDS),
      list: [...STEPS, ...THINGS].map(([key, name]) => ({
        key,
        name,
        ...(key === 'ask.a' ? { picks: { yes: '들어준다', no: '지켜본다' } } : {}),
      })),
    };
  const today = num(now + KST),
    midnight = ms(today) - KST,
    all = { upto: what === 'now' ? now - (now % 300000) : midnight, share: 0.88 },
    days = q.from ? range(q.from, q.to) : [],
    people = days.reduce((a, d) => a + one(d, today).dau, 0);
  if (what === 'now') {
    const { dau, fresh } = one(today, today),
      top = Math.max(...HOURS),
      line = [];
    for (let t = midnight; t <= now; t += 300000) {
      const h = (t - midnight) / 3600000,
        a = HOURS[Math.floor(h)],
        b = HOURS[(Math.floor(h) + 1) % 24];
      line.push([t, Math.round(((a + (b - a) * (h % 1)) / top) * 31 + dice(t, 'o') * 3)]);
    }
    const sum = HOURS.reduce((a, b) => a + b),
      gone = HOURS.reduce((a, n, h) => a + n * Math.min(1, Math.max(0, (now - midnight) / 3600000 - h)), 0) / sum,
      peak = line.reduce((a, b) => (b[1] > a[1] ? b : a)),
      was = one(num(ms(today) - 7 * DAY), today);
    return {
      ...all,
      online: line.at(-1)[1],
      peak: { n: peak[1], at: peak[0] },
      dau: Math.round(dau * gone),
      fresh: Math.round(fresh * gone),
      hour: { err: 3, save: 2 },
      line,
      was: {
        online: Math.round(line.at(-1)[1] * 0.85),
        dau: Math.round(was.dau * gone),
        fresh: Math.round(was.fresh * gone),
      },
    };
  }
  if (what === 'days')
    return {
      ...all,
      days: days.map((day) => {
        const { age, dau, fresh } = one(day, today);
        if (age % 20 === 17) return { day, dau: null };
        return {
          day,
          dau,
          fresh,
          wau: Math.round(dau * 2.3),
          mau: Math.round(430 - age * 1.6),
          back: Math.round(dau * 0.05),
          came: Math.round(dau * 1.9),
          on: { p50: Math.round(1900 + dice(day, 'on') * 500), p90: 7200 },
          play: { p50: Math.round(1250 + dice(day, 'pl') * 350), p90: 5100 },
          peak: Math.round(dau * 0.27),
          hours: HOURS.map((n, h) => Math.round((n / 60) * dau * (0.8 + dice(day, h) * 0.4))),
          dev: { m: Math.round(dau * 0.61), w: Math.round(dau * 0.09), d: Math.round(dau * 0.3) },
          lang: { ko: Math.round(dau * 0.83), en: Math.round(dau * 0.12), ja: Math.round(dau * 0.05) },
          land: {},
        };
      }),
    };
  if (what === 'cohorts')
    return {
      ...all,
      days: days.map((day) => {
        const { age, fresh } = one(day, today);
        return {
          day,
          size: fresh,
          kept: Object.fromEntries(
            [
              [1, 0.36],
              [3, 0.25],
              [7, 0.18],
              [14, 0.13],
              [30, 0.09],
            ].map(([a, r]) => [a, a >= age ? null : Math.round(fresh * r * (0.6 + dice(day, a) * 0.8))]),
          ),
        };
      }),
    };
  if (what === 'first') {
    const came = days.reduce((a, d) => a + one(d, today).fresh, 0);
    return { ...all, list: STEPS.map(([key, , r]) => ({ key, users: Math.round(came * r) })) };
  }
  if (what === 'play') {
    const last = one(q.to, today),
      came = days.length === 7 ? Math.round(last.dau * 2.3) : Math.round(430 - last.age * 1.6),
      list = THINGS.map(([key, , reach, done, again, skip, sec]) => {
        const users = Math.round(came * reach),
          n = Math.round(users * (1.2 + again * 3));
        return {
          key,
          users,
          n: done === null ? 0 : n,
          done: Math.round(n * (done ?? 1)),
          skip: Math.round(n * skip),
          sec: n * sec,
          mid: sec ? Math.round(sec * 0.9) : null,
          again: Math.round(users * again),
        };
      }),
      asked = list.find((x) => x.key === 'ask.a').users;
    for (const [k, r] of [
      ['yes', 0.71],
      ['no', 0.29],
    ])
      list.push({ key: 'ask.a:' + k, users: Math.round(asked * r), n: 0, done: 0, skip: 0, sec: 0, again: 0 });
    return { ...all, list };
  }
  if (what === 'village') {
    const eras = names.eras?.length ? names.eras.map((e) => e.id) : [1, 2, 3, 4, 5],
      lands = names.lands?.length ? names.lands.slice(0, 8).map((e) => e.id) : ['a', 'b', 'c'],
      share = [0.21, 0.38, 0.2, 0.12, 0.09];
    return {
      ...all,
      era: Object.fromEntries(eras.slice(0, 5).map((k, i) => [k, Math.round(430 * share[i])])),
      land: { ...Object.fromEntries(lands.map((k, i) => [k, Math.round(150 / (i + 1))])), few: 6 },
      folk: { '1-10': 74, '11-20': 121, '21-40': 142, '41-60': 66, '61-100': 21, few: 6 },
    };
  }
  const back = days.length ? one(q.to, today).age : 0,
    more = back > 6 ? 0.8 : 1;
  return {
    ...all,
    load: 2100,
    slow: Math.round(people * 0.4),
    err: Math.round(people * 0.05),
    save: 5,
    long: Math.round(people * 0.02 * more),
    night: Math.round(people * 0.07 * more * more * more),
    sad: { n: Math.round(people * 0.011), of: Math.round(people * 0.09) },
  };
}
