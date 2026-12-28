// 급한 알림: 켜 둔 게임 위에 뜨는 창과, 저장한 뒤 새로 열기. 화면, 서버, 시험이 같은 규칙을 쓴다. 게임과의 약속은 clan-game #89
export const MODES = {
  force: { name: '저절로 새로 열기', say: '남은 시간을 보이고, 저장한 뒤 게임을 새로 연다' },
  ask: { name: '새로 열라고 권하기', say: '이용자가 「지금 열기」와 「조금 뒤에」 가운데 고른다' },
  tell: { name: '알리기만', say: '글만 보인다. 새로 열리지 않는다' },
};
export const FIT = { title: 14, text: 90, wait: [10, 600] };
/** 게임이 준 글자 수. 모르는 모양이면 약속에 적힌 수를 쓴다 */
export const fitOf = (kit) => ({
  ...FIT,
  ...Object.fromEntries(
    ['title', 'text'].filter((k) => Number.isInteger(kit?.fit?.[k]) && kit.fit[k] > 0).map((k) => [k, kit.fit[k]]),
  ),
});
// 게임이 「마을은 먼저 저장한다. 하던 데서 이어진다」를 스스로 붙이므로 틀의 글에는 되풀이하지 않는다
export const FORMS = {
  fix: {
    name: '고친 판이 나왔다',
    call: {
      mode: 'force',
      title: '고친 판이 나왔다',
      text: '불편하던 곳을 고쳤다. 곧 새 판으로 연다.',
      wait: 60,
      old: true,
    },
    stay: 120,
  },
  soft: {
    name: '새 판을 권한다',
    call: {
      mode: 'ask',
      title: '새 판이 나왔다',
      text: '새로 열면 새로 나온 것을 볼 수 있다.',
      wait: 60,
      old: true,
    },
    stay: 1440,
  },
  word: { name: '알리기', call: { mode: 'tell', title: '', text: '', wait: 60, old: false }, stay: 1440 },
};
/** 언제까지 띄우나 (분) */
export const STAYS = { 30: '30분 동안', 120: '두 시간 동안', 1440: '하루 동안', 4320: '사흘 동안' };
const words = (t, most, what) => {
  if (typeof t !== 'string' || !t.trim()) return `${what}을 적는다`;
  if ([...t.trim()].length > most) return `${what}은 ${most}자까지다. 띄어쓰기도 센다`;
  return /[\u0000-\u001f\u007f\u2028\u2029<>]/.test(t) ? `${what}에 <, >와 줄바꿈은 쓸 수 없다` : null;
};
/** 보낼 수 없는 까닭. 보낼 수 있으면 null */
export function refuseCall(c, kit) {
  const fit = fitOf(kit);
  if (!c || typeof c !== 'object' || !Object.hasOwn(MODES, c.mode ?? '')) return '무엇을 할지 고른다';
  const no = words(c.title, fit.title, '제목') ?? words(c.text, fit.text, '글');
  if (no) return no;
  if (typeof c.old !== 'boolean') return '누구에게 보일지 고른다';
  if (c.mode === 'force' && !(Number.isInteger(c.wait) && c.wait >= fit.wait[0] && c.wait <= fit.wait[1]))
    return `남은 시간은 ${fit.wait[0]}초에서 ${fit.wait[1]}초까지다`;
  return null;
}
/** 게임이 받는 한 장. 모르는 칸은 버리고, 남은 시간은 저절로 새로 열 때만 싣는다 */
export const callDoc = (c, id) => ({
  id,
  mode: c.mode,
  title: c.title.trim(),
  text: c.text.trim(),
  ...(c.mode === 'force' ? { wait: c.wait } : {}),
  old: c.old,
});
/** 시험 마을에서 본 것과 같은지 견준다 */
export const callKey = (c) => {
  const { id, ...x } = callDoc(c, '');
  return JSON.stringify(x);
};
/** 새 판이 아니어도 모두 새로 열리게 되는가 */
export const wild = (c) => c.mode === 'force' && !c.old;
export const saySeconds = (n) => (n < 60 ? `${n}초` : `${Math.floor(n / 60)}분${n % 60 ? ` ${n % 60}초` : ''}`);
/** 누르면 이용자에게 일어날 일을 차례로 */
export const story = (c) => [
  c.old
    ? '옛 판을 켜 둔 화면에만 뜬다. 새 판이 아직 나가지 않았으면 아무에게도 뜨지 않는다.'
    : '게임을 켜 둔 모두에게 뜬다.',
  '로그인판에만 간다. 공유판에는 뜨지 않는다.',
  '1분쯤 안에 뜬다. 화면을 꺼 둔 사람은 다시 켤 때 본다.',
  ...(c.mode === 'force'
    ? [
        `${saySeconds(c.wait)} 뒤 마을을 저장하고 새로 연다. 놀이나 싸움 중이면 3분까지 기다린다.`,
        '저장하지 못하면 새로 열지 않는다.',
      ]
    : c.mode === 'ask'
      ? ['「조금 뒤에」를 누르면 10분 뒤 다시 묻는다.']
      : []),
];
// ── 낮은 판 막기 ── 약속은 clan-game #90. 「땅 57 이하를 막는다」는 min 58이다
/** 막기를 알아듣는 첫 땅. 이보다 낮은 화면은 제 번호도 보내지 않고 막히지도 않는다 */
export const HEARS = 58;
const land = (n) => Number.isInteger(n) && n > 0 && n < 100000;
export const isLand = land;
/** 막아서 뜻이 있는 가장 낮은 min. 막기를 알아듣는 땅 가운데 하나는 막혀야 한다 */
export const LOWEST = HEARS + 1;
/** 고를 수 있는 min. 지금 배포된 땅보다 높으면 아무도 못 들어오므로 고를 수 없다 */
export const floors = (now) =>
  land(now) ? Array.from({ length: Math.max(0, Math.min(10, now - LOWEST + 1)) }, (_, i) => now - i) : [];
export function refuseFloor(min, now) {
  if (!land(now)) return '지금 배포된 땅을 읽지 못했다';
  if (!land(min) || min < LOWEST) return '막을 땅을 고른다';
  return min > now ? '지금 배포된 땅까지 막으면 아무도 들어올 수 없다' : null;
}
/** 지금 켜 둔 화면 가운데 막히는 것(hit), 옛 판이라 막히지 않는 것(deaf), 그대로인 것(rest) */
export function tally(lands, min) {
  const r = { hit: 0, deaf: 0, rest: 0 };
  for (const x of lands) r[x.land === null || x.land < HEARS ? 'deaf' : x.land < min ? 'hit' : 'rest'] += x.n;
  return r;
}
