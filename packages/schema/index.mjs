import { CAMERA_VALUES, cameraRule } from './camera.mjs';
// 글에 쓸 수 없는 글자. 게임은 글을 화면의 코드에 그대로 끼우는 곳이 있다
export const BADTEXT = /[<>&"'`\\]|\p{Cc}|[\u2028\u2029]/u;
// 고칠 수 있는 값의 목록 하나. 여기에 없는 값은 운영툴로 고칠 수 없다
export function catalog(values, rules) {
  const byId = new Map(values.map((v) => [v.id, v]));
  // 고쳐도 되는 값이면 null, 아니면 까닭
  const refuse = (id, value) => {
    const v = byId.get(id);
    if (!v) return '고칠 수 있는 값의 목록에 없다';
    if (v.type === 'pick') return v.picks.some((p) => p.value === value) ? null : '고를 수 있는 것에 없다';
    if (v.type === 'bool') return typeof value === 'boolean' ? null : '켜거나 끄는 값이다';
    if (v.type === 'color') return /^#[0-9a-f]{6}$/i.test(value) ? null : '색이 아니다';
    if (v.type === 'text')
      return typeof value !== 'string' || !value.trim() || value.trim() !== value
        ? '빈 글이다'
        : [...value].length > v.max
          ? `${v.max}자까지만 된다`
          : BADTEXT.test(value)
            ? '따옴표와 꺾쇠 같은 글자는 쓸 수 없다'
            : null;
    if (typeof value !== 'number' || !Number.isFinite(value)) return '숫자가 아니다';
    if (value < v.min || value > v.max) return `${v.min}부터 ${v.max}까지만 된다`;
    if (Math.abs(value / v.step - Math.round(value / v.step)) > 1e-6) return `${v.step}씩만 바꿀 수 있다`;
    return null;
  };
  return { VALUES: values, RULES: rules, find: (id) => byId.get(id), refuse };
}
export const CAMERA = catalog(CAMERA_VALUES, [cameraRule]);
export const { VALUES, RULES, find, refuse } = CAMERA;
