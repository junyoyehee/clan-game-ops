// 게임 칸과 말을 주고받고, GM 명령을 서버로 보낸다
import { TAG, forStudio } from '/protocol.mjs';
import { $, api, say } from './dom.js';
import { relabel } from './icons.js';
import { watch } from './life.js';
import { drawGm } from './look.js';
import { forgetMap, heardSpot } from './map.js';
import { setPanel } from './panels.js';
import { S } from './store.js';
import { told } from './homes.js';
import { nextSay } from './chat.js';
import { drawTeam } from './team.js';
import { step } from './undo.js';
import { draw } from './values.js';

const SIZE = { wide: [1280, 800], tall: [390, 844] };
export function fit() {
  const [w, hh] = SIZE[S.size],
    b = $('gametab'),
    k = Math.min(1, b.clientWidth / w, b.clientHeight / hh);
  if (k <= 0) return;
  Object.assign($('game').style, { width: w + 'px', height: hh + 'px', transform: `scale(${k})` });
  Object.assign($('frame').style, { width: w * k + 'px', height: hh * k + 'px' });
}
export function reload() {
  S.ready = false;
  fit();
  if (S.off) return; // 켤 때 새로 읽는다
  $('game').src = S.st.page ?? `${S.st.game}/?t=${Date.now()}`;
}
// 끄면 가리기만 하지 않고 게임을 내린다. 방금 논 것은 다리가 0.4초 뒤에 알려 오므로 그만큼 기다렸다 내린다
export function power(on) {
  S.off = !on;
  relabel($('power'), 'power', on ? '게임 끄기' : '게임 켜기');
  $('power').setAttribute('aria-pressed', String(!on));
  $('frame').style.visibility = on ? '' : 'hidden'; // 크기를 0으로 만들면 게임의 그림이 깨진다
  $('offnote').hidden = on;
  if (on) reload();
  else {
    S.ready = false;
    setTimeout(() => S.off && ($('game').src = 'about:blank'), 600);
  }
  drawGm();
  say(on ? '게임을 켜는 중이다' : '게임을 껐다');
}
export const toGame = (m) => $('game').contentWindow.postMessage({ tag: TAG, ...m }, S.st.page ? '*' : S.st.game),
  of = (id) => S.st.values.find((v) => v.id === id);
export const put = (v, value) => {
    for (const id of [v.id, ...(v.also ?? [])]) toGame({ type: 'set', id, value });
  },
  tell = (id, value) => {
    if (S.ready) {
      S.asked = id;
      put(of(id), value);
    }
  };
export function setSize(k) {
  if (k === S.size) return;
  S.size = k;
  draw();
  reload();
}
// GM 명령. 사람의 단추도 에이전트와 같은 길로 서버를 거쳐 게임에 간다
export async function run(cmd, done) {
  try {
    S.gm = await api('/api/gm', cmd);
    say(done ?? '했다');
    drawGm();
    return true;
  } catch (e) {
    say(e.message);
    return false;
  }
}
const slim = (k) =>
  k?.bits ? { ...k, bits: { ...k.bits, defs: {}, things: k.bits.things.map(({ pic: _, ...x }) => x) } } : (k ?? null);
const inGame = async (m) => {
  try {
    await api('/api/game', m);
  } catch (e) {
    say(e.message);
  }
};
addEventListener('message', (e) => {
  if (e.origin !== S.st?.game || e.source !== $('game').contentWindow || !forStudio(e.data)) return;
  const m = e.data;
  if (m.type === 'ready') {
    if (S.off) return;
    S.ready = true;
    S.maps = m.maps ?? null;
    forgetMap();
    S.homeKit = m.homes ?? S.homeKit;
    if (JSON.stringify(m.gifts) !== JSON.stringify(S.giftKit)) {
      S.giftKit = m.gifts ?? [];
      if (S.panel === 'gift') setPanel(S.panel);
    }
    if (JSON.stringify(m.notes ?? null) !== JSON.stringify(S.noteKit)) {
      S.noteKit = m.notes ?? null;
      document.querySelector('[data-panel=note]').hidden = !S.noteKit;
      if (S.panel === 'note') setPanel(S.noteKit ? 'note' : 'gm');
    }
    if (JSON.stringify(m.calls ?? null) !== JSON.stringify(S.callKit)) {
      S.callKit = m.calls ?? null;
      if (S.panel === 'call') setPanel('call');
    }
    if (JSON.stringify(m.kit) !== JSON.stringify(S.kit)) {
      S.kit = m.kit;
      drawGm();
    }
    drawGm();
    say('게임이 떴다');
    if (S.st.page) {
      S.asked = null;
      for (const v of S.st.values) if (v.value !== v.base) put(v, v.value);
    }
    // 놓을 그림은 화면에서만 쓰므로 서버에는 이름만 보낸다
    inGame({ ...m, maps: slim(m.maps), kit: m.kit && { arts: m.kit.arts, tabs: m.kit.tabs, icons: m.kit.icons } });
  } else if (m.type === 'told') told(m);
  else if (m.type === 'key') step(m.redo);
  else if (m.type === 'mapspot') heardSpot(m);
  else if (['did', 'no', 'kept'].includes(m.type)) inGame(m);
  else if (m.type === 'applied') {
    if (!m.id.startsWith('CAMERA.')) {
      if (m.id === S.asked) say(`${of(m.id).full}: 이제 ${m.value}`);
      return;
    }
    // 창이 넓으면 게임이 적은 값보다 큰 값을 쓴다. 고쳤는데 그대로인 까닭을 알려 준다
    const big = /\.(start|far|near)/.test(m.id),
      off = big && Math.abs(m.zoom - m.value) > 0.006;
    say(
      off
        ? `이 화면에서는 게임이 ${m.value} 대신 ${m.zoom.toFixed(2)}을(를) 쓴다`
        : `지금 화면의 크기 ${m.zoom.toFixed(2)}`,
    );
  } else say(m.why);
});
const live = new EventSource('/api/live'),
  hear = (type, f) => live.addEventListener(type, (e) => f(JSON.parse(e.data)));
watch(live);
// 대화로 다른 행사를 열면 행사 판도 그것을 보여 준다
const takeGm = (x) => {
  if (x?.event && x.event.id !== S.gm?.event?.id) S.shownEvent = x.event.id;
  S.gm = x;
};
hear('whole', (x) => {
  takeGm(x.gm);
  S.team = { ...S.team, ...x };
  drawGm();
  drawTeam();
});
hear('gm', (x) => {
  takeGm(x);
  drawGm();
});
hear('game', (m) => {
  if (S.ready) toGame(m);
  else
    inGame({
      tag: TAG,
      type: 'no',
      n: m.n,
      why: S.off
        ? '게임을 꺼 두었다. 위의 「게임 켜기」를 누른 뒤에 한다'
        : '게임이 아직 뜨는 중이다. 잠시 뒤에 다시 한다',
    });
});
hear('chat', (m) => {
  if (S.live[m.from]) S.live[m.from].text = '';
  if (!S.team.chat.some((x) => x.id === m.id)) S.team.chat.push(m);
  drawTeam();
});
hear('event', (e) => {
  S.team.events.push(e);
  if (e.type === 'finished' || e.type === 'failed') delete S.live[e.agent];
  if (e.type === 'started') S.team.working = true;
  drawTeam();
});
hear('live', (x) => {
  const l = (S.live[x.agent] ??= { text: '', think: '' });
  if (x.type === 'think') l.think = (l.think + x.text).slice(-2000);
  else l.text += x.text;
  drawTeam();
});
hear('team', (x) => {
  S.team.team = x.team;
  drawTeam();
});
hear('engines', (x) => {
  S.team.engines = x;
  drawTeam();
});
hear('idle', () => {
  S.live = {};
  S.team.working = false;
  drawTeam();
  nextSay();
});
live.onerror = () => {
  S.cut = true;
  say('서버와 끊겼다. 다시 잇는 중이다');
  drawTeam();
};
live.onopen = () => {
  if (S.cut) say('다시 이어졌다');
  S.cut = false;
  drawTeam();
};
