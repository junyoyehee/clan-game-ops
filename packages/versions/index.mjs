// 버전마다 달라진 것(list.json)의 모양과 차례. 서버와 화면이 함께 쓴다
export const KINDS = {
  new: ['새 기능', 'good', 'sparkles'],
  better: ['좋아짐', 'info', 'arrow-up'],
  fix: ['고침', 'warn', 'wrench'],
};
export const GO = { team: '운영팀', game: '게임', tune: '설정', homes: '이용자', stats: '지표', know: '지식' };
/** 0.10.0이 0.9.0보다 뒤이다 */
export const order = (a, b) => {
  const x = a.split('.').map(Number),
    y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};
const line = (t, max) => typeof t === 'string' && t.length > 0 && t.length <= max;
/** 받아 온 목록에서 모양이 맞는 것만 남긴다 */
export const refuseList = (l) =>
  (Array.isArray(l) ? l.slice(0, 300) : [])
    .filter(
      (x) =>
        /^\d+\.\d+\.\d+$/.test(x?.v) && /^\d{4}-\d\d-\d\d$/.test(x.day) && line(x.title, 60) && Array.isArray(x.items),
    )
    .map(({ v, day, title, items }) => ({
      v,
      day,
      title,
      items: items
        .filter((i) => Object.hasOwn(KINDS, i?.kind) && line(i.text, 200))
        .map(({ kind, text, go }) => ({ kind, text, ...(Object.hasOwn(GO, go ?? '') ? { go } : {}) })),
    }))
    .sort((a, b) => order(b.v, a.v));
