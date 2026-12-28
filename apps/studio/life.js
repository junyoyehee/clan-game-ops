// 앱처럼 켠 운영툴의 켜고 끄기: 끄기, 진짜 게임에 잇기, 서버가 꺼졌을 때 알리기
import { $, api, btn, h, modal, say } from './dom.js';
import { icon } from './icons.js';
import { S } from './store.js';
let going = false; // 일부러 화면을 떠나는 중인가
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
const veil = (title, text, ...more) => {
  $('gone')?.remove();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  document.body.append(
    h('div', { id: 'gone', role: 'alert' }, h('div', {}, icon('moon'), h('h2', {}, title), h('p', {}, text), ...more)),
  );
};
const BACK = '바탕화면이나 시작 메뉴의 「부족의 신 운영툴」을 다시 누른다.';
async function end() {
  try {
    await api('/api/app/quit', {});
  } catch (e) {
    return say(e.message);
  }
  going = true;
  window.close();
  veil('운영툴을 껐다', `이 창을 닫아도 된다. 다시 쓰려면 ${BACK}`);
}
/** 끄기 전에 한 번 묻는다. 하던 일이 있으면 무엇이 멈추는지 말한다 */
export function quitApp() {
  const d = modal('quit', '운영툴 끄기', [
    h('p', { id: 'quitsay' }),
    h(
      'div',
      { class: 'row' },
      btn('그만두기', () => d.close()),
      btn('운영툴 끄기', end, { class: 'main', id: 'quityes', icon: 'power' }),
    ),
  ]);
  $('quitsay').textContent = busy()
    ? '운영팀이 일하는 중이거나 차례를 기다리는 말이 있다. 끄면 거기서 멈춘다.'
    : '초안과 설정, 시험 마을은 그대로 남는다.';
}
/** 진짜 게임에 잇거나 열쇠를 바꾼다. 켜는 화면으로 돌아가 거기서 묻는다 */
export async function linkGame() {
  try {
    await api('/api/app/link', {});
  } catch (e) {
    return say(e.message);
  }
  going = true;
  veil('묻는 화면을 여는 중', '잠시만 기다린다.');
  for (let i = 0; i < 60; i++) {
    await rest(400);
    const x = await fetch('/api/state')
      .then((r) => r.json())
      .catch(() => null);
    if (x?.door) return location.reload();
  }
  going = false;
  $('gone').remove();
  say('묻는 화면이 열리지 않았다');
}
/** 맨 위 오른쪽 끝의 끄기 */
export function drawBye() {
  const b = $('bye');
  b.hidden = !S.st?.app;
  if (!b.children.length) b.append(icon('log-out'));
  b.onclick = quitApp;
}
/** 앱처럼 켰을 때만 있는 단추 */
export const linkBtn = () =>
  S.st?.app
    ? btn(S.st.service?.on ? '열쇠 바꾸기' : '진짜 게임에 잇기', linkGame, { class: 'tolink', icon: 'link' })
    : null;
const busy = () => S.team.working || document.querySelector('#cwait li') !== null;
/** live: 서버의 소식. 끊기면 꺼진 것인지 다시 켜지는 중인지 살핀다 */
export function watch(live) {
  let looking = false;
  live.addEventListener('error', async () => {
    if (looking || going) return;
    looking = true;
    for (let miss = 0; live.readyState !== 1 && !going;) {
      await rest(1000);
      const x = await fetch('/api/state')
        .then((r) => r.json())
        .catch(() => null);
      miss = x ? 0 : miss + 1;
      if (miss === 15 && !S.hold) veil('운영툴이 꺼져 있다', BACK);
      if (!x) continue;
      if (x.door && x.run === S.st?.run) return location.reload(); // 켜다가 막혀 켜는 화면으로 돌아갔다
      if (S.st?.app && x.run !== S.st.run)
        return veil(
          '운영툴을 새로 켰다',
          '새로 뜬 창에서 쓴다. 이 창은 닫아도 된다.',
          btn('여기서 쓰기', () => location.reload(), { icon: 'refresh-cw' }),
        );
    }
    looking = false;
  });
  let page = '';
  live.addEventListener('whole', (e) => (page = JSON.parse(e.data).page));
  addEventListener('pagehide', () => {
    const x = new Blob([JSON.stringify({ page })], { type: 'application/json' });
    if (page) navigator.sendBeacon('/api/app/bye', x);
  });
  addEventListener('pageshow', (e) => e.persisted && location.reload());
  addEventListener('beforeunload', (e) => {
    if (S.st?.app && !going && busy()) e.preventDefault();
  });
}
