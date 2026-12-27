// 하늘의 모습(data/sky.js). 날씨마다 적힌 칸만 막대로 나온다. 게임에 이 파일이 없으면 판도 없다.
import { listNumbers } from '../game-data/index.mjs';
export const FILE = 'data/sky.js';
// 칸의 이름, 가장 작은 값, 큰 값, 한 걸음, 뜻
export const KEYS = { n: ['밀도', 0, 3, 0.05, '클수록 많이 내린다. 0이면 없다'], way: ['방향', -80, 80, 1, '0은 곧게 아래, 크면 오른쪽으로 비낀다'], fast: ['빠르기', 0.2, 3, 0.05, '클수록 빨리 떨어진다'], size: ['크기', 0.3, 3, 0.05, '알갱이의 크기'], sway: ['흔들림', 0, 3, 0.05, '클수록 팔랑거린다'], haze: ['뿌연 정도', 0, 1, 0.01, '크면 마을이 잘 보이지 않는다'], dark: ['하늘빛 짙기', 0, 1, 0.01, '클수록 어둡고 짙다'] };
export function skyValues(source, weather) {
  const name = { leaves: '가을 낙엽', ...Object.fromEntries(weather.map((w) => [w.id, w.name])) };
  return listNumbers(source).flatMap(({ id, value }) => {
    const [root, kind, key, ...rest] = id.split('.'), k = Object.hasOwn(KEYS, key ?? '') ? KEYS[key] : null; if (root !== 'SKY' || !k || rest.length) return [];
    const [n, min, max, step, hint] = k, whole = name[kind] ?? kind;
    return [{ id, file: FILE, group: '하늘', part: kind, key, name: n, full: `${whole} · ${n}`, hint, min: Math.min(min, value), max: Math.max(max, value), step: Math.abs(value / step - Math.round(value / step)) < 1e-6 ? step : 0.001, from: '제안', view: null, live: true }];
  });
}
