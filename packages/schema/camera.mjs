// 값마다 이름, 뜻, 범위를 적는다. 여기에 없는 값은 운영툴로 고칠 수 없다.
// from: 범위의 근거. '게임' = 게임 코드가 스스로 자르는 범위, '제안' = 운영툴이 정한 안전한 범위(바꿀 수 있다)
// view: 그 값이 보이는 화면(wide 옆으로 넓은 화면, tall 세워 든 휴대폰). live: 다시 짓지 않고 바로 보여 줄 수 있는가
export const FILE = 'data/camera.js';
const v = (path, group, name, hint, min, max, step, more = {}) => ({
  id: `CAMERA.${path}`,
  file: FILE,
  group,
  name,
  hint,
  min,
  max,
  step,
  from: '제안',
  live: true,
  view: null,
  ...more,
});
export const CAMERA_VALUES = [
  v('start.0', '크기', '처음 크기 · 넓은 화면', '클수록 가까이에서 시작한다', 0.3, 1.2, 0.01, { view: 'wide' }),
  v('start.1', '크기', '처음 크기 · 휴대폰', '클수록 가까이에서 시작한다', 0.3, 1.2, 0.01, { view: 'tall' }),
  v('far', '크기', '가장 멀리', '이보다 작게 볼 수 없다. 화면이 넓으면 게임이 더 큰 값을 쓴다', 0.2, 1, 0.01),
  v('near', '크기', '가장 가까이', '이보다 크게 볼 수 없다. 크면 그림이 거칠어 보인다', 0.4, 2, 0.01),
  v('home.0', '자리', '처음 자리 · 넓은 화면', '클수록 모닥불이 화면 위로 간다', 0.2, 1.4, 0.01, {
    view: 'wide',
    live: false,
  }),
  v('home.1', '자리', '처음 자리 · 휴대폰', '클수록 모닥불이 화면 위로 간다', 0.2, 1.4, 0.01, {
    view: 'tall',
    live: false,
  }),
  v('bend.0.0', '땅 모양', '휘는 정도 · 넓은 화면', '클수록 땅이 둥글다', 0, 4, 0.1, { view: 'wide', from: '게임' }),
  v('bend.0.1', '땅 모양', '기우는 정도 · 넓은 화면', '0이면 양옆이 같다', -1.2, 1.2, 0.1, {
    view: 'wide',
    from: '게임',
  }),
  v('bend.1.0', '땅 모양', '휘는 정도 · 휴대폰', '클수록 땅이 둥글다', 0, 4, 0.1, { view: 'tall', from: '게임' }),
  v('bend.1.1', '땅 모양', '기우는 정도 · 휴대폰', '0이면 양옆이 같다', -1.2, 1.2, 0.1, { view: 'tall', from: '게임' }),
];
// 값끼리 지켜야 하는 것. get(id)로 지금 값을 읽는다. 어긋나면 까닭을 돌려준다
export function cameraRule(get) {
  const far = get('CAMERA.far'),
    near = get('CAMERA.near');
  if (far >= near) return '「가장 멀리」는 「가장 가까이」보다 작아야 한다';
  for (const i of [0, 1]) {
    const s = get(`CAMERA.start.${i}`);
    if (s < far || s > near) return '「처음 크기」는 「가장 멀리」와 「가장 가까이」 사이여야 한다';
  }
  return null;
}
