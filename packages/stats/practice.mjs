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
    ['first.enter', '들어옴', 1],
    ['first.p1', '연습 첫걸음 가', 0.91],
    ['first.p2', '연습 첫걸음 나', 0.83],
    ['first.p3', '연습 첫걸음 다', 0.76],
    ['first.p4', '연습 첫걸음 라', 0.58],
    ['first.p5', '연습 첫걸음 마', 0.51],
  ],
  // [열쇠, 이름, 온 사람 한 명에 연 횟수, 끝까지, 한 번에 걸린 초]. 끝까지가 없으면 한 번에 끝나는 것이라 끝난 수만 온다
  THINGS = [
    ['trip.a', '연습 여행지 가', 0.46, 0.78, 340],
    ['trip.b', '연습 여행지 나', 0.38, 0.71, 410],
    ['trip.c', '연습 여행지 다', 0.12, 0.92, 380],
    ['trip.d', '연습 여행지 라', 0.29, 0.35, 520],
    ['arena.a', '연습 경기 가', 0.92, 0.88, 95],
    ['arena.b', '연습 경기 나', 0.33, 0.61, 140],
    ['arena.c', '연습 경기 다', 0.09, 0.84, 120],
    ['tale.a', '연습 이야기 가', 0.77, 0.42, 75],
    ['tale.b', '연습 이야기 나', 0.48, 0.81, 60],
    ['tale.c', '연습 이야기 다', 0.21, 0.54, 110],
    ['make.a', '연습 만들기', 1.18, 0.9, 45],
    ['deco.a', '연습 꾸미기', 0.64, 0.95, 160],
    ['visit.a', '연습 친구 방문', 0.17, 0.7, 85],
    ['see.a', '연습 볼거리 가', 0.36, null],
    ['see.b', '연습 볼거리 나', 0.11, null],
    ['trip.new', '연습 새 여행지', 0.004, 0.6, 300],
  ],
  // 처음 온 날에서 며칠 뒤에 다시 오는 몫과, 며칠 만에 오는 몫
  back = (n) => 0.42 / n ** 0.55,
  rest = (n) => (n === 1 ? 0.56 : 0.2 / n ** 1.5),
  KINDS = {
    trip: '여행지',
    arena: '경기',
    tale: '이야기',
    ask: '물음',
    make: '만들기',
    deco: '꾸미기',
    visit: '친구',
    see: '볼거리',
  },
  // 하루에 한 번 세는 칸: [열쇠, 이름, 몫]
  ONCE = [
    ['dev.m', '세운 휴대폰', 0.61],
    ['dev.l', '누운 휴대폰', 0.09],
    ['dev.w', '넓은 화면', 0.3],
    ['lang.ko', '한국어', 0.83],
    ['lang.en', '영어', 0.12],
    ['lang.ja', '일본어', 0.05],
    ['town.folk-0', '식구: 10명 아래', 0.17],
    ['town.folk-1', '식구: 10명대', 0.29],
    ['town.folk-2', '식구: 20명대', 0.33],
    ['town.folk-3', '식구: 30명대', 0.19],
    ['town.folk-4', '식구: 40명 넘게', 0.02],
    ['town.pals-0', '친구: 없음', 0.4],
    ['town.pals-1', '친구: 1~2명', 0.35],
    ['town.pals-2', '친구: 3~9명', 0.25],
  ];
const HOURS = [2, 1, 1, 0, 0, 1, 2, 5, 7, 5, 5, 6, 9, 7, 6, 7, 8, 10, 12, 15, 17, 16, 12, 6];
/** 그날 온 사람. 스무 날에 한 번쯤은 모으지 못한 날이 있다 */
function one(day, today) {
  const age = Math.round((ms(today) - ms(day)) / DAY),
    week = new Date(ms(day)).getUTCDay(),
    dau = Math.round((128 - age * 0.55) * (week === 0 || week === 6 ? 1.22 : 1) * (0.9 + dice(day, 'd') * 0.2));
  return { age, dau: Math.max(8, dau), fresh: Math.max(2, Math.round(dau * (0.12 + dice(day, 'f') * 0.08))) };
}
/** 하루를 모두 합친 수. gone은 그날이 얼마나 지났는지 (0에서 1) */
function sums(day, today, names, gone = 1) {
  const { age, dau: all, fresh } = one(day, today),
    dau = Math.round(all * gone),
    add = {},
    put = (k, i, n) => n > 0 && ((add[k] ??= [0, 0, 0, 0, 0])[i] += Math.round(n)),
    // 작은 수를 반올림하면 모두 0이 되므로 주사위로 올리거나 내린다
    drop = (k, n) => put(k, 0, Math.floor(n + dice(day, k))),
    on = dau * (1900 + dice(day, 'on') * 500),
    // 요즘 이레에 밤에 노는 사람이 늘었다고 지어낸다. 눈여겨볼 것이 나오는지 보려는 것이다
    hour = HOURS.map((n, h) => n * (h < 6 && age <= 7 ? 6 : 1) * (0.8 + dice(day, h) * 0.4)),
    sum = hour.reduce((a, b) => a + b);
  put('come.day', 0, dau);
  put('come.month', 0, dau * Math.max(0.12, 1 - (day % 100) * 0.09));
  put('come.in', 0, dau * 1.9);
  put('keep.d0', 0, fresh * gone);
  put('gap.none', 0, fresh * gone);
  let old = dau - fresh * gone;
  for (let n = 1; n <= 30; n++) {
    const came = one(num(ms(day) - n * DAY), today).fresh * gone * back(n);
    drop(`keep.d${n}`, came);
    old -= came;
    drop(`gap.d${n}`, dau * rest(n));
  }
  put('keep.old', 0, old);
  put('gap.more', 0, dau * 0.01);
  put('time.on', 3, on);
  put('time.play', 3, on * (0.62 + dice(day, 'pl') * 0.08));
  hour.forEach((n, h) => put(`hour.h${String(h).padStart(2, '0')}`, 3, (on * n) / sum));
  put('bad.err', 0, dau * 0.05);
  put('bad.slow', 0, dau * 0.4);
  put('bad.save', 0, age === 0 ? 2 : dice(day, 's') * 1.4);
  put('sad.seen', 0, dau * 0.2);
  put('sad.left', 0, dau * 0.025);
  for (const [k, , r] of STEPS) put(k, 0, fresh * gone * r);
  for (const [k, , r] of ONCE) put(k, 0, dau * r);
  const eras = names.eras?.length ? names.eras.map((e) => e.id) : [1, 2, 3, 4, 5],
    lands = names.lands?.length ? names.lands.slice(0, 8).map((e) => e.id) : ['a', 'b', 'c'];
  eras.slice(0, 5).forEach((k, i) => put(`town.era-${k}`, 0, dau * [0.21, 0.38, 0.2, 0.12, 0.09][i]));
  lands.forEach((k, i) => put(`town.land-${k}`, 0, (dau * 0.37) / (i + 1)));
  for (const [k, , r, done, sec] of THINGS) {
    const n = dau * r * (0.8 + dice(day, k) * 0.4);
    if (done === null) put(k, 1, n);
    else {
      put(k, 0, n);
      put(k, 1, n * 0.97 * done);
      put(k, 2, n * 0.97 * (1 - done));
      put(k, 3, n * 0.97 * sec);
    }
    put(k, 4, Math.min(n, dau * (1 - Math.exp(-n / dau / 1.3))));
  }
  for (const [k, r] of [
    ['ask.a:yes', 0.3],
    ['ask.a:no', 0.12],
  ]) {
    put(k, 1, dau * r);
    put(k, 4, dau * r * 0.9);
  }
  return add;
}
export function practice(what, q = {}, { now = Date.now(), names = {} } = {}) {
  if (what === 'names')
    return {
      kinds: KINDS,
      list: [
        ...[...STEPS, ...THINGS, ...ONCE].map(([key, name]) => ({ key, name })),
        { key: 'ask.a', name: '연습 물음 가', picks: { yes: '들어준다', no: '지켜본다' } },
      ],
    };
  const today = num(now + KST),
    midnight = ms(today) - KST,
    days = q.from ? range(q.from, q.to) : [];
  if (what === 'now') {
    const top = Math.max(...HOURS),
      line = [];
    for (let t = midnight; t <= now; t += 300000) {
      const h = (t - midnight) / 3600000,
        a = HOURS[Math.floor(h)],
        b = HOURS[(Math.floor(h) + 1) % 24];
      line.push([t, Math.round(((a + (b - a) * (h % 1)) / top) * 31 + dice(t, 'o') * 3)]);
    }
    const gone =
        HOURS.reduce((a, n, h) => a + n * Math.min(1, Math.max(0, (now - midnight) / 3600000 - h)), 0) /
        HOURS.reduce((a, b) => a + b),
      peak = line.reduce((a, b) => (b[1] > a[1] ? b : a));
    return {
      upto: now - (now % 300000),
      online: line.at(-1)[1],
      peak: { n: peak[1], at: peak[0] },
      line,
      today: sums(today, today, names, gone),
      was: { online: Math.round(line.at(-1)[1] * 0.85) },
    };
  }
  const kinds = q.kind && String(q.kind).split(',');
  return {
    upto: midnight,
    days: days.map((day) => {
      const { age, dau } = one(day, today),
        none = age % 20 === 17;
      if (what === 'online')
        return { day, peak: none ? null : Math.round(dau * 0.27), avg: none ? null : Math.round(dau * 0.09) };
      const add = none ? null : sums(day, today, names);
      return {
        day,
        add:
          add && kinds ? Object.fromEntries(Object.entries(add).filter(([k]) => kinds.includes(k.split('.')[0]))) : add,
      };
    }),
  };
}
