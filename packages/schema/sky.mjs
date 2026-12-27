// 하늘과 마을의 모습(data/sky.js). 날씨마다 적힌 칸만 막대로 나온다. 게임에 이 파일이 없으면 판도 없다.
import { listNumbers, readList } from '../game-data/index.mjs';
export const FILE = 'data/sky.js',
  EVENTS_FILE = 'data/events.js';
// 칸의 이름, 가장 작은 값, 큰 값, 한 걸음, 뜻
export const KEYS = {
  n: ['밀도', 0, 3, 0.05, '클수록 많이 내린다. 0이면 없다'],
  way: ['방향', -80, 80, 1, '0은 곧게 아래, 크면 오른쪽으로 비낀다'],
  fast: ['빠르기', 0.2, 3, 0.05, '클수록 빨리 떨어진다'],
  size: ['크기', 0.3, 3, 0.05, '알갱이의 크기'],
  sway: ['흔들림', 0, 3, 0.05, '클수록 팔랑거린다'],
  haze: ['뿌연 정도', 0, 1, 0.01, '먼 산과 가장자리가 뿌옇다'],
  dark: ['하늘빛 짙기', 0, 1, 0.01, '클수록 어둡고 짙다'],
};
export const PLACES = { daylight: '낮과 밤', swim: '물놀이' };
// 날씨가 아닌 것들. id마다 [어느 판, 이름, 가장 작은 값, 큰 값, 한 걸음, 뜻]
const MORE = {
  'DAYLIGHT.day': ['daylight', '낮의 길이', 20, 900, 5, '초'],
  'DAYLIGHT.dusk': ['daylight', '노을의 길이', 2, 120, 1, '초. 해가 지고 뜨는 데 저마다 걸린다'],
  'DAYLIGHT.night': ['daylight', '밤의 길이', 10, 900, 5, '초'],
  'DAYLIGHT.dark': ['daylight', '밤의 짙기', 0, 0.8, 0.01, '클수록 어둡다'],
  'DAYLIGHT.glow': ['daylight', '등불의 밝기', 0, 2, 0.05, ''],
  'DAYLIGHT.star': ['daylight', '별의 수', 0, 2, 0.05, ''],
  'DAYLIGHT.home': ['daylight', '집에서 자는 사람', 0, 0.8, 0.01, '밤에 집에 들어가는 몫'],
  ...Object.fromEntries(
    ['봄', '여름', '가을', '겨울'].map((n, i) => [`SWIM.come.${i}`, ['swim', `${n}에 물가로 갈 가망`, 0, 1, 0.01, '']]),
  ),
  'SWIM.most': ['swim', '한꺼번에 노는 사람', 3, 40, 1, '가장 많을 때'],
  'SWIM.from': ['swim', '놀 수 있는 나이', 0, 20, 1, '살부터'],
};
export function skyValues(source, weather) {
  const skins = readList(source, 'SKYSKINS') ?? [],
    name = { leaves: '가을 낙엽', ...PLACES, ...Object.fromEntries(weather.map((w) => [w.id, w.name])) };
  return listNumbers(source).flatMap(({ id, value }) => {
    const [root, kind, key, ...rest] = id.split('.');
    let part, k;
    if (root === 'SKY' && !rest.length && Object.hasOwn(KEYS, key ?? '')) {
      part = kind;
      k = KEYS[key];
    } else if (Object.hasOwn(MORE, id)) [part, ...k] = MORE[id];
    else if (root === 'SKYSKINS' && key === 'share' && skins[kind]?.id) {
      part = skins[kind].id;
      k = ['나올 몫', 0, 1, 0.01, `「${name[skins[kind].of] ?? skins[kind].of}」 날에 이 모습일 몫`];
    } else return [];
    const [n, min, max, step, hint] = k;
    return [
      {
        id,
        file: FILE,
        group: '하늘',
        part,
        key: root === 'SKY' ? key : '',
        name: n,
        full: `${name[part] ?? part} · ${n}`,
        hint,
        min: Math.min(min, value),
        max: Math.max(max, value),
        step: Math.abs(value / step - Math.round(value / step)) < 1e-6 ? step : 0.001,
        from: '제안',
        view: null,
        live: true,
      },
    ];
  });
}
