import { TAG, forStudio } from '/protocol.mjs';
const $ = (id) => document.getElementById(id), SIZE = { wide: [1280, 800], tall: [390, 844] };
let st = null, size = 'wide', ready = false, seen = null;
const say = (t) => { $('say').textContent = t; };
async function api(path, data) {
  const r = await fetch(path, data === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }), x = await r.json();
  if (!r.ok) throw new Error(x.why); return x;
}
function fit() { const [w, h] = SIZE[size], b = $('bench'), k = Math.min(1, (b.clientWidth - 32) / w, (b.clientHeight - 32) / h); Object.assign($('game').style, { width: w + 'px', height: h + 'px', transform: `scale(${k})` }); Object.assign($('frame').style, { width: w * k + 'px', height: h * k + 'px' }); }
function reload() { ready = false; fit(); $('game').src = `${st.game}/?t=${Date.now()}`; } // 초안대로 다시 지은 게임을 띄운다
const tell = (id, value) => { if (ready) $('game').contentWindow.postMessage({ tag: TAG, type: 'set', id, value }, st.game); };
function setSize(k) { if (k === size) return; size = k; draw(); reload(); }
function draw() {
  $('where').textContent = `${st.ref} · ${st.commit.slice(0, 7)} · 바뀐 값 ${st.changed}`; $('undo').disabled = !st.canUndo; $('redo').disabled = !st.canRedo; $('send').disabled = !st.changed;
  document.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.size === size));
  if (!$('values').children.length) for (const v of st.values) {
    const l = document.createElement('label'), b = document.createElement('b'), o = document.createElement('output'), i = document.createElement('input'), s = document.createElement('small');
    b.textContent = v.name; s.textContent = `${v.hint} (${v.min}~${v.max}, ${v.from})`; Object.assign(i, { type: 'range', min: v.min, max: v.max, step: v.step }); i.dataset.id = v.id; l.append(b, o, i, s); $('values').append(l);
    i.addEventListener('input', () => { o.textContent = i.value; if (v.view && v.view !== size) setSize(v.view); if (v.live) tell(v.id, +i.value); });
    i.addEventListener('change', () => run({ type: 'set', id: v.id, value: +i.value }, v.live));
  }
  for (const v of st.values) { const i = document.querySelector(`[data-id="${v.id}"]`), l = i.parentNode; i.value = v.value; l.querySelector('output').textContent = v.value === v.base ? v.value : `${v.base} → ${v.value}`; l.classList.toggle('on', v.value !== v.base); }
  $('log').replaceChildren(...st.log.slice().reverse().map((x) => { const e = document.createElement('li'); e.textContent = `${x.who} · ${x.what}`; return e; }));
}
async function run(cmd, live) {
  try { st = await api('/api/command', cmd); draw(); if (!live) reload(); } catch (e) { say(e.message); draw(); reload(); }
}
addEventListener('message', (e) => {
  if (e.origin !== st?.game || e.source !== $('game').contentWindow || !forStudio(e.data)) return; const m = e.data;
  if (m.type === 'ready') { ready = true; say('게임이 떴다'); }
  else if (m.type === 'applied') {
    // 창이 넓으면 게임이 적은 값보다 큰 값을 쓴다. 고쳤는데 그대로인 까닭을 알려 준다
    const size = /\.(start|far|near)/.test(m.id), off = size && Math.abs(m.zoom - m.value) > 0.006;
    say(off ? `이 화면에서는 게임이 ${m.value} 대신 ${m.zoom.toFixed(2)}을(를) 쓴다` : `지금 화면의 크기 ${m.zoom.toFixed(2)}`);
  }
  else say(m.why);
});
document.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => setSize(b.dataset.size)));
$('undo').onclick = () => run({ type: 'undo' }); $('redo').onclick = () => run({ type: 'redo' });
$('send').onclick = async () => { try { seen = await api('/api/issue'); $('title').textContent = seen.title; $('body').textContent = seen.body; $('yes').disabled = false; $('ask').showModal(); } catch (e) { say(e.message); } };
$('no').onclick = () => $('ask').close();
$('yes').onclick = async () => { $('yes').disabled = true; try { st = await api('/api/issue', { seen: seen.body }); draw(); say(`이슈 #${st.sent.number}로 보냈다`); } catch (e) { say(e.message); } $('ask').close(); };
addEventListener('resize', fit);
api('/api/state').then((x) => { st = x; draw(); reload(); }, (e) => say(e.message));
