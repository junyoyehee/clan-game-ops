import { TEAM } from '/agents.mjs';
// 화면이 함께 보는 지금의 상태. 여러 파일이 같은 것을 읽고 고친다
export const S = {
  st: null, // 값과 초안 (서버의 /api/state)
  gm: null, // 시험 마을과 GM 기록
  team: { team: TEAM, chat: [], events: [], engines: null, working: false },
  at: null, // 다시 보는 때. null이면 실시간
  live: {}, // 담당마다 지금 흘러나오는 말 { text, think }. 남기지 않는다
  cut: false, // 서버와 끊겼는가
  size: innerWidth < 760 ? 'tall' : 'wide',
  tab: 'game',
  base: 'game', // 큰 창 뒤에 있는 캔버스
  panel: 'gm',
  ready: false, // 게임이 떴는가
  off: false, // 게임을 꺼 두었는가. 끄면 게임이 아예 돌지 않는다
  home: null, // 「이용자」 탭에서 열어 본 마을의 이름과 번호
  asked: null, // 방금 사람이 고친 값. 게임이 받았다고 하면 그것만 알린다
  seen: null, // 미리 본 이슈
  to: 'lead', // 말을 거는 담당
  shownEvent: 'yule',
  shownNews: 0,
  editNews: 0, // 팝업에서 고치는 공지. 0이면 새 공지
  editEvent: '', // 팝업에서 고치는 행사. 비면 새 행사
  giftTo: null, // 한 마을에 선물 창을 여는 일
  kit: null, // 공지에 쓸 수 있는 그림과 가는 곳. 게임이 준다
  maps: null, // 맵을 만들 땅과 옮길 수 있는 건물. 게임이 준다
  homeKit: { lands: [], eras: [] }, // 받을 마을을 고르는 고장과 시대. 게임이 준다
  noteKit: null, // 외치기와 플래카드의 글자 수와 모습. 게임이 준다
  callKit: null, // 급한 알림의 글자 수. 게임이 준다
  giftKit: [], // 보낼 수 있는 선물. 게임이 준다
};
export const events = () => S.gm?.events ?? [],
  notices = () => S.gm?.live?.news ?? [];
