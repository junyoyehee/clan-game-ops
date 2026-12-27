// 게임에 이미 들어 있는 행사와, 앞당겨 보며 확인할 것. 게임의 날짜 규칙(xmas.js, saehae.js)을 옮겨 적은 것이므로 게임이 바뀌면 점검이 어긋나 알려 준다.
// want: 그날 게임이 스스로 말해야 하는 것. tree 성탄 나무가 서 있다, guest 하늘로 오는 손님
export const EVENTS = [
  { id: 'yule', name: '성탄절', start: '2026-12-18', end: '2026-12-31', place: '모든 땅', reward: '없음. 보이는 것만 바뀐다', steps: [
    { id: 'before', name: '하루 전', day: '2026-12-17', want: { tree: false, guest: null } },
    { id: 'start', name: '시작', day: '2026-12-18', want: { tree: true, guest: 'santa' } },
    { id: 'middle', name: '한가운데', day: '2026-12-24', want: { tree: true, guest: 'santa' } },
    { id: 'last', name: '마지막 날', day: '2026-12-31', want: { tree: true, guest: 'lamb' } },
    { id: 'after', name: '끝난 다음 날', day: '2027-01-01', want: { tree: false, guest: 'lamb' } }] },
  { id: 'dawn', name: '새해 손님', start: '2026-12-26', end: '2027-01-10', place: '모든 땅', reward: '없음. 보이는 것만 바뀐다', steps: [
    { id: 'before', name: '하루 전', day: '2026-12-25', want: { tree: true, guest: 'santa' } },
    { id: 'start', name: '시작', day: '2026-12-26', want: { tree: true, guest: 'lamb' } },
    { id: 'middle', name: '한가운데', day: '2027-01-01', want: { tree: false, guest: 'lamb' } },
    { id: 'last', name: '마지막 날', day: '2027-01-10', want: { tree: false, guest: 'lamb' } },
    { id: 'after', name: '끝난 다음 날', day: '2027-01-11', want: { tree: false, guest: null } }] },
];
export const findEvent = (id) => EVENTS.find((e) => e.id === id) ?? null;
const GUEST = { santa: '산타', lamb: '새해 양' };
// 게임이 말한 것(saw)과 견준다. same: 날짜를 바꾸는 동안 저장이 그대로였는가(보상이 몰래 들어오지 않았는가)
export function judge(step, saw, same) {
  const rows = [
    { name: step.want.tree ? '성탄 나무가 서 있다' : '성탄 나무가 없다', ok: saw.tree === step.want.tree },
    { name: step.want.guest ? `하늘 손님은 ${GUEST[step.want.guest]}이다` : '하늘 손님이 없다', ok: saw.guest === step.want.guest },
    { name: '저장이 바뀌지 않았다', ok: same },
  ];
  return { ok: rows.every((r) => r.ok), rows };
}
