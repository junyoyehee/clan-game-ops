// 작업대의 틀: 탭, 단추, 밝기. 모든 것이 여기서 시작한다
import { learnWeather } from '/gm.mjs';
import { $, api, kept, say } from './dom.js';
import { power, reload, setSize } from './game.js';
import { startCalls } from './call.js';
import { closeSheet, gift, setPanel } from './panels.js';
import { icon, iconOf, relabel } from './icons.js';
import './side.js';
import { S } from './store.js';
import { drawTeam, startFlow } from './team.js';
import { face, placeTools } from './tools.js';
import { refresh, startUndo } from './undo.js';
import './places.js';
import { openHomes } from './homes.js';
import { openVersion, startVersion } from './version.js';
import { openKnow, themeKnow } from './know.js';
import { openStats } from './stats.js';
import { drawBye } from './life.js';
import { skies, tune } from './values.js';

function setTab(k) {
  S.tab = k;
  if (k === 'team' || k === 'game') S.base = k; // 큰 창을 닫으면 돌아올 곳
  $('teamtab').hidden = k !== 'team';
  $('ttab').hidden = k !== 'tune';
  $('htab').hidden = k !== 'homes';
  $('ktab').hidden = k !== 'know';
  $('stab').hidden = k !== 'stats';
  $('vtab').hidden = k !== 'version';
  const over = ['tune', 'homes', 'stats', 'know', 'version'].includes(k); // 게임을 덮는 큰 판
  for (const e of ['gametab', 'teamtab', 'dock', 'below']) $(e).inert = over;
  document.body.classList.toggle('over', over);
  $('gametab').style.visibility = k === 'game' ? '' : 'hidden';
  $('tools').hidden = S.base !== 'game';
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === k));
  document.querySelector(`[data-tab=${k}]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // 좁으면 탭 줄이 밀린다
  setPanel(S.panel);
  drawTeam();
  placeTools();
  $('where').hidden = k === 'team';
  if (k === 'homes') openHomes();
  if (k === 'know') openKnow();
  if (k === 'stats') openStats();
  if (k === 'version') openVersion();
  refresh();
}
document.querySelectorAll('[data-tab]').forEach((b) => {
  b.onclick = () => setTab(b.dataset.tab);
});
document.querySelectorAll('[data-panel]').forEach((b) => {
  b.onclick = () => {
    if (b.dataset.panel === 'tune') return setTab(S.tab === 'tune' ? 'game' : 'tune');
    S.panel = b.dataset.panel;
    if (S.tab === 'game') setPanel(S.panel);
    else setTab('game');
  };
});
document.querySelectorAll('[data-size]').forEach((b) => {
  b.onclick = () => setSize(b.dataset.size);
});
$('power').onclick = () => power(S.off);
$('wake').onclick = () => power(true);
// 큰 창은 ✕, Esc, 바깥 누르기로 닫는다. 적던 칸에서 누른 Esc는 그 칸의 것이다
const shut = () => (document.body.classList.contains('over') ? setTab(S.base) : closeSheet());
document.querySelectorAll('.window > .shut').forEach((b) => {
  b.append(icon('x'));
  b.onclick = shut;
});
document.querySelector('main').addEventListener('pointerdown', (e) => {
  if (e.target === e.currentTarget && document.body.matches('.over, .sheeted')) shut();
});
addEventListener('keydown', (e) => {
  if (
    e.code === 'Escape' &&
    document.body.matches('.over, .sheeted') &&
    !document.querySelector('dialog[open]') && // 위에 뜬 창이 있으면 그 창만 닫힌다
    !(e.target.matches('input, textarea, select') && e.target.value)
  )
    shut();
});
S.giftTo = ({ id, tribe, village, god }) => {
  S.panel = 'gift';
  setTab('game');
  gift.sendTo({ id, tribe, village, god });
};
relabel($('gundo'), 'undo-2', '되돌리기', true);
relabel($('gredo'), 'redo-2', '다시 하기', true);
relabel($('power'), 'power', '게임 끄기');
document
  .querySelectorAll('#tbar button')
  .forEach((b) => iconOf(b.textContent) && b.prepend(icon(iconOf(b.textContent))));
$('chat').querySelector('h2').prepend(icon('message-square'));
for (const [k, pic] of [
  ['team', 'bot'],
  ['game', 'gamepad-2'],
  ['tune', 'sliders-horizontal'],
  ['stats', 'activity'],
  ['homes', 'users'],
  ['know', 'book-open'],
])
  document.querySelector(`[data-tab=${k}]`)?.prepend(icon(pic));
startUndo();
const hide = () => {
  const bare = document.body.classList.toggle('bare');
  face($('hide'), bare ? 'show' : 'hide', bare ? '보이기 (F)' : '숨기기 (F)');
  placeTools();
};
$('hide').onclick = hide;
startFlow(hide);
addEventListener('keydown', (e) => {
  if (
    e.code === 'KeyF' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    S.tab === 'game' &&
    !e.target.closest('input,textarea,select,dialog')
  )
    hide();
});
const paper = (light) => {
  document.documentElement.classList.toggle('light', light);
  relabel($('theme'), light ? 'moon' : 'sun', light ? '어둡게' : '밝게', true);
};
paper(kept((l) => l.getItem('light')) === '1');
$('theme').onclick = () => {
  const l = !document.documentElement.classList.contains('light');
  kept((s) => s.setItem('light', l ? '1' : '0'));
  paper(l);
  themeKnow();
};
new ResizeObserver(placeTools).observe($('bench'));
api('/api/state').then(
  (x) => {
    S.st = x;
    drawBye();
    learnWeather(S.st.weather);
    for (const k of ['homes', 'know']) document.querySelector(`[data-tab=${k}]`).hidden = !!S.st.page;
    document.querySelector('[data-panel=sky]').hidden = !skies().length;
    placeTools();
    startVersion(setTab);
    setTab('game');
    reload();
    startCalls(() => {
      S.panel = 'call';
      setTab('game');
    });
    api('/api/help').then(tune.learn, (e) => say(e.message));
  },
  (e) => say(e.message),
);
