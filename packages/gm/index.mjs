// GM 명령의 목록. 화면의 단추, 에이전트의 도구, 게임 안의 다리가 이 목록 하나를 함께 쓴다.
// 시험 마을에만 쓴다. 밸런스 값을 바꾸는 명령은 여기에 없다. show: 보이기만 하고 마을은 그대로인 것(되돌릴 것이 없다)
export const SEASON = ['봄', '여름', '가을', '겨울'];
export const WEATHER = {
  clear: '맑음',
  rain: '비',
  storm: '폭풍',
  drought: '가뭄',
  fog: '안개',
  wind: '바람',
  snow: '눈',
  blizzard: '눈보라',
};
export const BEAST = {
  boar: '큰뿔멧돼지',
  wolf: '안개늑대 떼',
  imugi: '늪이무기',
  tiger: '흰 산군',
  bulga: '쇠 먹는 불가사리',
};
export const ERA = ['불의 시대', '흙의 시대', '물의 시대', '쇠의 시대', '별의 시대', '바다의 시대'];
export const GOODS = {
  food: '먹을거리',
  meds: '약',
  bone: '뼈',
  wood: '나무',
  stone: '돌',
  iron: '쇠',
  faith: '믿음',
  bond: '결속',
};
export const LIGHT = { day: '낮', dusk: '해 질 녘', night: '밤', dawn: '해 뜰 녘' };
const whole = (a, b) => ({ type: 'integer', minimum: a, maximum: b }),
  one = (names) => ({ type: 'string', enum: Object.keys(names) });
const day = { type: 'string', pattern: '^20\\d\\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$', description: '연-월-일' };
export const COMMANDS = {
  weather: {
    name: '날씨 바꾸기',
    hint: '이번 계절에만 듣는다. 다음 계절은 게임이 정한다',
    args: { to: one(WEATHER) },
    say: (c) => `날씨를 ${WEATHER[c.to]}(으)로`,
  },
  light: {
    name: '낮과 밤',
    hint: '마을의 때를 바로 옮긴다. 그 뒤로는 게임의 빠르기로 흐른다',
    show: true,
    args: { to: one(LIGHT) },
    say: (c) => `${LIGHT[c.to]}(으)로`,
  },
  season: {
    name: '철 바꾸기',
    hint: '때만 건너뛴다. 그 사이의 살림은 돌지 않는다. 0 봄, 1 여름, 2 가을, 3 겨울',
    args: { to: whole(0, 3) },
    say: (c) => `철을 ${SEASON[c.to]}(으)로`,
  },
  step: { name: '한 계절 보내기', hint: '게임의 규칙대로 한 계절을 산다', args: {}, say: () => '한 계절 보내기' },
  date: {
    name: '날짜 바꾸기',
    hint: '게임이 읽는 오늘을 바꾼다. 성탄절처럼 날짜로 열리는 행사를 미리 본다',
    args: { day },
    say: (c) => `오늘을 ${c.day}로`,
  },
  today: { name: '오늘로 돌아오기', hint: '바꾼 날짜를 푼다', args: {}, say: () => '진짜 오늘로' },
  beast: {
    name: '괴물 부르기',
    hint: '괴물이 마을로 내려온다. 여럿이면 하나씩 차례로 온다',
    args: { kind: one(BEAST), n: whole(1, 5) },
    say: (c) => `${BEAST[c.kind]} ${c.n}마리`,
  },
  teacher: { name: '손님 스승 부르기', hint: '모자란 지식을 가르칠 스승이 온다', args: {}, say: () => '손님 스승' },
  giant: { name: '거인 손님 부르기', hint: '이웃의 거인이 두 계절 놀러 온다', args: {}, say: () => '거인 손님' },
  guest: {
    name: '하늘 손님 부르기',
    hint: 'santa 산타, lamb 새해 양. 행사 날이 아니어도 하늘을 지나며 선물을 떨어뜨린다',
    show: true,
    args: { who: one({ santa: 1, lamb: 1 }) },
    say: (c) => ({ santa: '산타', lamb: '새해 양' })[c.who],
  },
  swim: {
    name: '물놀이 열기',
    hint: '사람들을 물가로 불러 논다. 겨울과 밤에는 안 된다',
    show: true,
    args: {},
    say: () => '물놀이',
  },
  wedding: { name: '혼례 열기', hint: '짝이 될 두 사람을 맺어 주고 잔치를 묻는다', args: {}, say: () => '혼례' },
  stars: { name: '별 조각 떨어뜨리기', hint: '땅에 별 조각이 떨어진다. 모두 다섯까지', args: {}, say: () => '별 조각' },
  give: {
    name: '자원 넣기',
    hint: '살림에 더한다. 게임의 한도를 넘지 않는다',
    args: { what: one(GOODS), n: whole(1, 500) },
    say: (c) => `${GOODS[c.what]} ${c.n}`,
  },
  era: {
    name: '시대 건너뛰기',
    hint: '그 시대까지의 지식과 건물을 갖춘다. 1 불 ~ 6 바다',
    args: { to: whole(1, 6) },
    say: (c) => `${ERA[c.to - 1]}로`,
  },
  crowd: {
    name: '사람 늘리기',
    hint: '어른을 들인다. 북적일 때의 모습과 느려짐을 본다. 모두 250명까지',
    args: { n: whole(1, 150) },
    say: (c) => `사람 ${c.n}명`,
  },
  village: {
    name: '마을 이름 짓기',
    hint: '시험 마을에 이름을 붙인다. 열두 자까지. 선물을 보낼 곳을 이 이름으로 찾는다',
    args: { name: { type: 'string', minLength: 1, maxLength: 12, description: '마을 이름' } },
    say: (c) => `마을 이름을 「${c.name.trim()}」(으)로`,
  },
  clear: {
    name: '묻는 창 치우기',
    hint: '아직 답하지 않은 카드를 모두 치운다. 불러 놓은 괴물도 돌아간다',
    args: {},
    say: () => '묻는 창 치우기',
  },
};
// 아직 없어서 할 수 없는 것. 화면에 까닭과 함께 보이고 담당에게도 알린다
export const MISSING = [
  {
    name: '이용자에게 선물 보내기',
    why: '받을 이용자를 찾고 한 번만 받게 할 서버가 아직 없다. 시험 마을에서만 보내 본다',
  },
  {
    name: '행사와 공지를 이용자에게 내보내기',
    why: '자료를 나누어 줄 서버가 아직 없다. 시험 마을에서 미리보기만 된다',
  },
];
const fits = (r, v) =>
  r.type === 'integer'
    ? Number.isInteger(v) && v >= r.minimum && v <= r.maximum
    : typeof v === 'string' &&
      (r.maxLength
        ? v.trim().length > 0 && v.trim().length <= r.maxLength && !/[\u0000-\u001f<>]/.test(v)
        : r.enum
          ? r.enum.includes(v)
          : new RegExp(r.pattern).test(v) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v);
// 고칠 것이 없으면 null, 아니면 까닭
export function refuseGm(c) {
  if (!c || typeof c !== 'object' || !Object.hasOwn(COMMANDS, c.type)) return '모르는 GM 명령이다';
  const { args, name } = COMMANDS[c.type],
    odd = Object.keys(c).find((k) => k !== 'type' && !Object.hasOwn(args, k));
  if (odd) return `${name}: 모르는 칸 ${odd}`;
  try {
    const bad = Object.keys(args).find((k) => !fits(args[k], c[k]));
    return bad ? `${name}: ${bad} 값이 맞지 않는다` : null;
  } catch {
    return `${name}: 값이 맞지 않는다`;
  }
}
// 게임이 가진 날씨로 목록을 바꾼다. 게임에 날씨가 늘면 단추와 담당의 도구도 는다
export function learnWeather(list) {
  if (!list?.length) return;
  for (const k of Object.keys(WEATHER)) delete WEATHER[k];
  for (const w of list) WEATHER[w.id] = w.name;
  COMMANDS.weather.args.to.enum = Object.keys(WEATHER);
}
export const sayGm = (c) => COMMANDS[c.type].say(c);
