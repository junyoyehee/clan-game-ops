import { CAMERA_VALUES, cameraRule } from './camera.mjs';
export const VALUES = [...CAMERA_VALUES];
export const RULES = [cameraRule];
const byId = new Map(VALUES.map((v) => [v.id, v]));
export const find = (id) => byId.get(id);
// 고쳐도 되는 값이면 null, 아니면 까닭
export function refuse(id, value) {
  const v = byId.get(id);
  if (!v) return '고칠 수 있는 값의 목록에 없다';
  if (typeof value !== 'number' || !Number.isFinite(value)) return '숫자가 아니다';
  if (value < v.min || value > v.max) return `${v.min}부터 ${v.max}까지만 된다`;
  if (Math.abs(value / v.step - Math.round(value / v.step)) > 1e-6) return `${v.step}씩만 바꿀 수 있다`;
  return null;
}
