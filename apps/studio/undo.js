// Ctrl+Z 하나로 어디서나 되돌린다. 자리(place)마다 되돌릴 거리(source)를 적어 두면, 지금 보는 자리에서 가장 나중에 한 일을 되돌린다.
// 진짜 이용자에게 보낸 것은 여기서 되돌리지 않는다. 그것은 「거두기」처럼 따로 묻는 길로만 한다
import { $, say } from './dom.js';

const places = [];
/** { on: 지금 이 자리인가, dialog: 팝업의 이름, sources, own: 글자까지 우리가 되돌리는 칸 } */
export const place = (p) => places.push(p);
const here = () => {
  const top = [...document.querySelectorAll('dialog[open]')].at(-1)?.id;
  return places.find((p) => (top ? p.dialog === top : !p.dialog && p.on())) ?? null;
};
/**
 * 화면에만 있는 것(담은 선물, 쓰던 공지, 옮긴 노드)의 지난 모습을 기억한다.
 * get은 지금 모습, put은 그 모습으로 돌리기, key가 바뀌면 다른 것을 고치는 것이라 새로 센다
 */
export function memory({ name, get, put, key = () => '' }) {
  let past = [],
    next = [],
    now = null,
    was = null,
    at = 0,
    typing = null,
    going = false; // 돌리는 동안의 바뀜은 새로 한 일이 아니다
  const read = () => JSON.stringify(get()) ?? 'null';
  return {
    note(e) {
      if (going) return;
      const k = key(),
        v = read();
      if (k !== was || now === null) {
        [was, now, typing] = [k, v, null];
        past = past.filter((x) => x.undo);
        next = [];
        return;
      }
      if (v === now) return;
      const el = e?.type === 'input' ? e.target : null;
      // 이어서 적거나 끄는 동안은 한 번으로 센다
      if (!(el && el === typing && Date.now() - at < 900 && past.length)) past.push({ v: now });
      [now, next, at, typing] = [v, [], Date.now(), el];
      if (past.length > 100) past.shift();
    },
    /** 서버에 적힌 일처럼 모습만으로는 못 돌리는 것 */
    did(x) {
      this.note();
      past.push(x);
      next = [];
      at = Date.now();
      typing = null;
      refresh();
    },
    forget() {
      [past, next, now, typing] = [[], [], null, null];
      refresh();
    },
    can: (redo) => (redo ? next : past).length > 0,
    at: () => at,
    what: (redo) => (redo ? next : past).at(-1)?.name ?? name,
    async go(redo) {
      const [from, to] = redo ? [next, past] : [past, next],
        x = from.at(-1);
      going = true;
      try {
        if (x.undo)
          await x[redo ? 'redo' : 'undo'](); // 막히면 그대로 남아 다시 할 수 있다
        else put(JSON.parse(x.v));
      } finally {
        going = false;
      }
      from.pop();
      to.push(x.undo ? x : { v: now });
      [was, now] = [key(), read()];
      at = Date.now();
      typing = null;
    },
  };
}
const best = (p, redo) => (p?.sources ?? []).filter((s) => s.can(redo)).sort((a, b) => b.at() - a.at());
// 빨리 여러 번 눌러도 누른 만큼 차례로 되돌린다
let turn = Promise.resolve(),
  busy = 0;
export function step(redo = false) {
  busy++;
  return (turn = turn.then(() => one(redo)).finally(() => busy--));
}
async function one(redo) {
  const p = here();
  try {
    p?.sources.forEach((s) => s.note?.());
    let done = false;
    for (const s of best(p, redo)) {
      const what = s.what?.(redo);
      if ((await s.go(redo)) === false) continue; // 막상 돌릴 것이 없으면 그다음 것
      say(`${redo ? '다시 했다' : '되돌렸다'}${what ? `: ${what}` : ''}`);
      done = true;
      break;
    }
    if (!done) say(p?.none?.() || (redo ? '여기에는 다시 할 것이 없다' : '여기에는 되돌릴 것이 없다'));
  } catch (e) {
    say(e.message);
  }
  refresh();
}
/** 되돌리기 단추들을 지금 자리에 맞춘다 */
export function refresh() {
  const p = here() ?? places.find((x) => !x.dialog && x.on()); // 팝업 뒤의 단추는 그 뒤의 자리를 따른다
  for (const [ids, redo, t] of [
    [['gundo', 'tundo'], false, '되돌리기 (Ctrl+Z)'],
    [['gredo', 'tredo'], true, '다시 하기 (Ctrl+Shift+Z)'],
  ]) {
    const s = best(p, redo)[0];
    for (const id of ids) {
      $(id).disabled = !s;
      $(id).title = s?.what?.(redo) ? `${t}: ${s.what(redo)}` : t;
    }
  }
  $('gundo').hidden = $('gredo').hidden = !p;
}
// 글을 적던 칸에서는 브라우저가 글자를 되돌린다. 적은 적이 없는 칸이면 화면의 것을 되돌린다
const wrote = new WeakMap(),
  isText = (e) => e.matches?.('textarea, input:not([type]), input:is([type=text], [type=search], [type=number])'),
  native = (e) => {
    if (e.isContentEditable) return true;
    if (!isText(e)) return false;
    const own = here()?.own;
    return !(own && e.matches(own)) && wrote.has(e) && wrote.get(e) === e.value;
  };
export function startUndo() {
  const note = (e) => {
      here()?.sources.forEach((s) => s.note?.(e));
      refresh();
    },
    later = (e) => setTimeout(() => note({ type: e.type, target: e.target }), 0);
  addEventListener(
    'input',
    (e) => {
      if (isText(e.target)) wrote.set(e.target, e.target.value);
    },
    true,
  );
  // 수는 적고 나가면 담긴다. 그 뒤로는 글자가 아니라 담긴 값을 되돌린다
  addEventListener('change', (e) => e.target.type === 'number' && wrote.delete(e.target), true);
  for (const t of ['pointerdown', 'focusin', 'keydown']) addEventListener(t, () => note(), true); // 바뀌기 전의 모습
  addEventListener('input', note); // 칸이 스스로 적은 바로 뒤. 빨리 이어 적어도 한 번으로 센다
  for (const t of ['input', 'change', 'click', 'pointerup']) addEventListener(t, later, true);
  addEventListener(
    'keydown',
    (e) => {
      const z = e.code === 'KeyZ',
        y = e.code === 'KeyY' && !e.shiftKey;
      if (!(e.ctrlKey || e.metaKey) || e.altKey || !(z || y) || e.isComposing || !e.isTrusted) return;
      if (native(e.target)) return;
      e.preventDefault();
      if (e.repeat && busy) return; // 누르고 있을 때는 앞의 것이 끝난 뒤에
      step(y || e.shiftKey);
    },
    true,
  );
  for (const id of ['gundo', 'tundo']) $(id).onclick = () => step();
  for (const id of ['gredo', 'tredo']) $(id).onclick = () => step(true);
  refresh();
}
