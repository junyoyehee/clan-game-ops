// 하늘과 카메라 값의 초안, 넘길 글
import { WEATHER } from '/gm.mjs';
import { $, api, btn, h, kept, once, say } from './dom.js';
import { put, reload, run, setSize, tell } from './game.js';
import { lights } from './panels.js';
import { S } from './store.js';
import { openTune } from './tune.js';
import { refresh } from './undo.js';

const isSky = (v) => v.file === 'data/sky.js',
  tunes = () => S.st.values.filter((v) => !isSky(v) && !v.id.startsWith('CAMERA.'));
export const tune = openTune({ h, btn, $, kept, draft, preview, state: () => S.st, values: tunes });
let sky = null;
export const SKYNAME = { leaves: '가을 낙엽', daylight: '낮과 밤', swim: '물놀이' },
  skies = () => [...new Set(S.st.values.filter(isSky).map((v) => v.part))];
export async function showSky(k) {
  sky = k;
  $('values').replaceChildren();
  draw();
  if (k === 'daylight') return;
  if (k === 'swim') {
    if (S.gm?.look?.season === 3 && !(await run({ type: 'season', to: 1 }))) return;
    await run({ type: 'swim' }, '물놀이하러 간다');
  } else if (k === 'leaves') await run({ type: 'season', to: 2 }, '철: 가을');
  else await run({ type: 'weather', to: k }, `날씨: ${WEATHER[k]}`);
}
export function draw() {
  if (!S.st) return;
  if (S.tab === 'tune') tune.draw();
  refresh();
  $('where').textContent = `게임 ${S.st.ref} · ${S.st.commit.slice(0, 7)}`;
  document.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.size === S.size));
  document.querySelectorAll('[data-panel]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.panel === S.panel));
  if (!$('undo')) return;
  $('undo').disabled = !S.st.canUndo;
  $('redo').disabled = !S.st.canRedo;
  $('send').disabled = !S.st.changed;
  if (S.panel === 'sky') {
    sky ??= skies().find((k) => k === S.gm?.look?.wx) ?? skies()[0];
    document.querySelectorAll('[data-sky]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sky === sky));
    $('reset').disabled = !S.st.values.some((v) => isSky(v) && v.value !== v.base);
    once('skymore', sky === 'daylight' ? 'on' : '', () => (sky === 'daylight' ? [lights()] : []));
  }
  const cams = S.st.values.filter((v) => (S.panel === 'sky' ? isSky(v) && v.part === sky : v.id.startsWith('CAMERA.'))),
    arrow = (l, v, x) => {
      if (v.key === 'way') l.querySelector('.arrow').style.rotate = `${-x}deg`;
    };
  if (!$('values').children.length)
    for (const v of cams) {
      const o = h('output'),
        i = h('input', { type: 'range', min: v.min, max: v.max, step: v.step, 'data-id': v.id });
      $('values').append(
        h(
          'label',
          {},
          ...[
            h('b', {}, v.name),
            v.key === 'way' ? h('span', { class: 'arrow', 'aria-hidden': 'true' }, '↓') : null,
            o,
            i,
            h('small', {}, isSky(v) ? v.hint : `${v.hint} (${v.min}~${v.max}, ${v.from})`),
          ].filter(Boolean),
        ),
      );
      i.addEventListener('input', () => {
        o.textContent = i.value;
        arrow(i.parentNode, v, +i.value);
        if (v.view && v.view !== S.size) setSize(v.view);
        if (v.live) tell(v.id, +i.value);
      });
      i.addEventListener('change', () => draft({ type: 'set', id: v.id, value: +i.value }, v.live));
    }
  for (const v of cams) {
    const i = document.querySelector(`[data-id="${v.id}"]`),
      l = i.parentNode;
    i.value = v.value;
    l.querySelector('output').textContent = v.value === v.base ? v.value : `${v.base} → ${v.value}`;
    l.classList.toggle('on', v.value !== v.base);
    arrow(l, v, v.value);
  }
  $('log').replaceChildren(
    ...S.st.log
      .slice()
      .reverse()
      .map((x) => h('li', {}, `${x.who} · ${x.what}`)),
  );
}
// 설정값은 놀던 마을을 닫지 않고 바로 넣는다. 다시 지어야 하는 값이 섞였을 때만 게임을 다시 연다
export async function draft(cmd, isLive) {
  const was = new Map(S.st.values.map((v) => [v.id, v.value]));
  try {
    S.st = await api('/api/command', cmd);
    draw();
  } catch (e) {
    say(e.message);
    draw();
    if (cmd.type !== 'many' && (!cmd.id || cmd.id.startsWith('CAMERA.'))) reload();
    return e.message;
  }
  if (isLive) return;
  const moved = S.st.values.filter((v) => v.value !== was.get(v.id));
  if (moved.length && S.ready && moved.every((v) => v.live && !v.id.startsWith('CAMERA.'))) {
    for (const v of moved) put(v, v.value);
    S.asked = moved.length === 1 ? moved[0].id : null;
    if (moved.length > 1) say(`값 ${moved.length}개를 바꾸었다`);
  } else if (moved.length) reload();
}
export async function preview() {
  try {
    S.seen = await api('/api/issue');
    $('title').textContent = S.seen.title;
    $('body').textContent = S.seen.body;
    $('yes').disabled = false;
    if (S.st.page) {
      $('yes').textContent = '글 복사하기';
      $('ask').querySelector('p').textContent = '아직 보내지 않았다. 이 글을 복사해 개발팀에 준다.';
    }
    $('ask').showModal();
  } catch (e) {
    say(e.message);
  }
}
$('no').onclick = () => $('ask').close();
$('yes').onclick = async () => {
  if (S.st.page) {
    try {
      await navigator.clipboard.writeText(`${S.seen.title}\n\n${S.seen.body}`);
      say('글을 복사했다');
      $('ask').close();
    } catch {
      getSelection().selectAllChildren($('body'));
      $('ask').querySelector('p').textContent = '글을 모두 골라 두었다. Ctrl+C로 복사한다.';
    }
    return;
  }
  $('yes').disabled = true;
  try {
    S.st = await api('/api/issue', { seen: S.seen.body });
    draw();
    say(`이슈 #${S.st.sent.number}로 보냈다`);
  } catch (e) {
    say(e.message);
  }
  $('ask').close();
};
