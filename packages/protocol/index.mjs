// 작업대와 게임이 주고받는 말. 여기에 없는 말은 버린다. 화면과 다리가 이 파일 하나를 함께 쓴다.
export const TAG = 'clan-ops/2';
const num = (x) => typeof x === 'number' && Number.isFinite(x),
  text = (x) => typeof x === 'string' && x.length < 500,
  one = (x) => num(x) || text(x) || typeof x === 'boolean',
  obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
// 마을 한 벌: save는 저장본, off는 바꾼 날짜의 차이(밀리초), wx는 바꾼 날씨와 그 계절(skin은 날씨의 모습), live는 고친 행사와 공지(없으면 게임에 적힌 그대로), map은 입혀 둔 맵 파일
export const isWorld = (w) =>
  obj(w) &&
  obj(w.save) &&
  w.save.v === 2 &&
  Array.isArray(w.save.people) &&
  num(w.off) &&
  (w.wx === null || (obj(w.wx) && text(w.wx.to) && num(w.wx.turn) && (w.wx.skin == null || text(w.wx.skin)))) &&
  (w.live == null || obj(w.live)) &&
  (w.map == null || obj(w.map));
const TO_GAME = {
  set: (m) => /^[A-Z][A-Z0-9_]+(\.\w+)+$/.test(m.id) && one(m.value),
  gm: (m) => num(m.n) && obj(m.cmd) && text(m.cmd.type),
  mapping: (m) => typeof m.on === 'boolean' && ['place', 'river', 'item', 'patch'].includes(m.tool),
  load: (m) => num(m.n) && isWorld(m.world),
  read: (m) => num(m.n) && obj(m.save),
};
const TO_STUDIO = {
  ready: (m) =>
    obj(m.look) &&
    (m.kit == null || obj(m.kit)) &&
    (m.gifts == null || Array.isArray(m.gifts)) &&
    (m.notes == null || (obj(m.notes) && obj(m.notes.fit) && Array.isArray(m.notes.looks))) &&
    (m.calls == null || (obj(m.calls) && obj(m.calls.fit))) &&
    (m.homes == null || obj(m.homes)) &&
    (m.maps == null || obj(m.maps)),
  applied: (m) => text(m.id) && one(m.value) && num(m.zoom),
  failed: (m) => text(m.id) && text(m.why),
  error: (m) => text(m.why),
  key: (m) => typeof m.redo === 'boolean',
  did: (m) => num(m.n) && isWorld(m.before) && isWorld(m.after) && obj(m.look),
  mapspot: (m) => text(m.k) && (m.at === null || (Array.isArray(m.at) && m.at.length === 2 && m.at.every(num))),
  told: (m) => num(m.n) && (m.sheet === null || obj(m.sheet)),
  no: (m) => num(m.n) && text(m.why),
  kept: (m) => isWorld(m.world) && obj(m.look),
};
const ok = (table) => (m) =>
  !!m && typeof m === 'object' && m.tag === TAG && Object.hasOwn(table, m.type) && !!table[m.type](m);
export const forGame = ok(TO_GAME),
  forStudio = ok(TO_STUDIO);
