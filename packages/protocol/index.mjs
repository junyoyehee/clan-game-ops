// 작업대와 게임이 주고받는 말. 여기에 없는 말은 버린다. 화면과 다리가 이 파일 하나를 함께 쓴다.
export const TAG = 'clan-ops/1';
const num = (x) => typeof x === 'number' && Number.isFinite(x), text = (x) => typeof x === 'string' && x.length < 500;
const TO_GAME = { set: (m) => /^CAMERA(\.\w+)+$/.test(m.id) && num(m.value) };
const TO_STUDIO = { ready: () => true, applied: (m) => text(m.id) && num(m.value) && num(m.zoom), failed: (m) => text(m.id) && text(m.why), error: (m) => text(m.why) };
const ok = (table) => (m) => !!m && typeof m === 'object' && m.tag === TAG && Object.hasOwn(table, m.type) && !!table[m.type](m);
export const forGame = ok(TO_GAME), forStudio = ok(TO_STUDIO);
