// 운영팀과의 대화, 그리고 「운영팀」 화면을 한데 묶는다
import { setupAgents } from './agents-set.js';
import { drawBelow } from './calendar.js';
import { drawChat, startChat } from './chat.js';
import { $ } from './dom.js';
import { drawFlow, mate, openFlow, team } from './flow.js';
import { drawSide } from './flow-side.js';
import { onTime } from './flow-time.js';
import { S } from './store.js';

let waiting = false;
/** 소식이 몰려와도 한 화면에 한 번만 그린다 */
export function drawTeam() {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    drawNow();
  });
}
function drawNow() {
  if (!team().length) return; // 서버 없이 여는 GM 판에는 운영팀이 없다
  if (!mate(S.to)) S.to = team()[0].id;
  if (S.tab === 'team') {
    drawFlow();
    drawSide();
    drawBelow();
  } else $('flowfoot').hidden = true;
  drawChat();
}
const choose = (id) => {
  S.to = id;
  drawTeam();
};
export const startFlow = (hide) => {
  openFlow({ choose, setup: () => setupAgents(), hide });
  onTime(drawTeam);
};
startChat(choose);
// 일하는 동안에는 걸린 시간이 흐른다
setInterval(() => S.team.working && S.at === null && !document.hidden && drawTeam(), 1000);
