import { CAMERA_VALUES, cameraRule } from './camera.mjs';
// 고칠 수 있는 값의 목록 하나. 여기에 없는 값은 운영툴로 고칠 수 없다
export function catalog(values, rules) {
  const byId = new Map(values.map((v) => [v.id, v]));
  // 고쳐도 되는 값이면 null, 아니면 까닭
  const refuse = (id, value) => {
    const v = byId.get(id);
    if (!v) return '고칠 수 있는 값의 목록에 없다';
    if (typeof value !== 'number' || !Number.isFinite(value)) return '숫자가 아니다';
    if (value < v.min || value > v.max) return `${v.min}부터 ${v.max}까지만 된다`;
    if (Math.abs(value / v.step - Math.round(value / v.step)) > 1e-6) return `${v.step}씩만 바꿀 수 있다`;
    return null;
  };
  return { VALUES: values, RULES: rules, find: (id) => byId.get(id), refuse };
}
export const CAMERA = catalog(CAMERA_VALUES, [cameraRule]);
export const { VALUES, RULES, find, refuse } = CAMERA;
