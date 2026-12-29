// 화면의 칸을 만들고 찾는 작은 도구들. 글은 모두 글자로만 넣는다(textContent)
import { icon, iconOf } from './icons.js';

export const $ = (id) => document.getElementById(id);
// 에이전트와 게임이 준 말이 화면의 코드가 되지 않게 한다
export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props))
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  const l = kids.flat().filter((x) => x != null);
  // 제목은 아는 말이면 그림을, 「1. 」로 시작하면 차례 뱃지를 앞에 단다
  if (/^h[23]$/.test(tag) && typeof l[0] === 'string') {
    const [, no, t] = /^(?:(\d)\. )?(.*)$/s.exec(l[0]),
      pic = iconOf(t);
    if (no) l.splice(0, 1, h('span', { class: 'nth' }, no), t);
    if (pic) l.splice(no ? 1 : 0, 0, icon(pic));
  }
  e.append(...l);
  return e;
};
export const kept = (f) => {
  try {
    return f(localStorage);
  } catch {
    return null;
  }
}; // 이 브라우저에만 적어 두는 것
export const say = (t) => {
    $('say').textContent = t;
    // 팝업이 떠 있으면 아래 줄이 가려지므로 그 안에도 적는다
    const m = document.querySelector('dialog[open] .msg');
    if (m) m.textContent = t;
  },
  eul = (w) => {
    const c = w.charCodeAt(w.length - 1) - 44032;
    return w + (c >= 0 && c < 11172 && c % 28 === 0 ? '를' : '을');
  };
export async function api(path, data) {
  const r = await fetch(
      path,
      data === undefined
        ? {}
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) },
    ),
    x = await r.json();
  if (!r.ok) throw new Error(x.why);
  return x;
}
export const day = (t) => {
    const d = new Date(t);
    return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  },
  iso = (t) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },
  btn = (text, f, { icon: pic = iconOf(text), ...more } = {}) =>
    h('button', { type: 'button', onclick: f, ...more }, pic ? icon(pic) : null, text);
/** 팝업. 닫아도 지우지 않아 적던 글이 남는다. 한 번 만든 것은 다시 연다 */
export function modal(id, title, body, wide) {
  let d = $(id);
  if (!d) {
    d = h(
      'dialog',
      { id, class: `pop${wide ? ' wide' : ''}`, 'aria-labelledby': id + 'T' },
      h(
        'header',
        {},
        h('h2', { id: id + 'T' }),
        h('button', { type: 'button', class: 'shut', 'aria-label': '닫기', onclick: () => d.close() }, icon('x')),
      ),
      h('div', { class: 'body' }, body),
      h('p', { class: 'msg', role: 'status' }),
    );
    document.body.append(d);
  }
  $(id + 'T').replaceChildren(...h('h2', {}, title).childNodes);
  d.querySelector('.msg').textContent = '';
  if (!d.open) d.showModal();
  return d;
}
export const pick = (id, names) =>
    h(
      'select',
      { id, 'aria-label': id },
      Object.entries(names).map(([v, t]) => h('option', { value: v }, t)),
    ),
  count = (id, value, max, label) => h('input', { id, type: 'number', min: 1, max, value, 'aria-label': label });
// 자주 쓰는 것은 늘 보이고 나머지는 접어 둔다. 편 것은 판을 바꿔도 펴 있다
export const opened = new Set(),
  fold = (name, ...kids) => {
    const d = h(
      'details',
      { 'data-fold': name },
      h('summary', {}, icon('chevron-right'), iconOf(name) ? icon(iconOf(name)) : null, name),
      kids,
    );
    d.open = opened.has(name);
    d.ontoggle = () => (d.open ? opened.add(name) : opened.delete(name));
    return d;
  };
// 적던 글이 지워지지 않게, 고르는 것이 바뀌었을 때만 칸을 새로 그린다
export const once = (id, key, make) => {
  const e = $(id);
  if (!e || e.dataset.key === key) return;
  e.dataset.key = key;
  e.replaceChildren(...make().filter(Boolean));
};
/** 이용자에게 나가는 글을 적는 자리에 붙인다. 게임은 운영자의 글을 번역하지 않는다 */
export const koOnly = (more = '') =>
  h('small', { class: 'dim koonly' }, `다른 언어로 보는 이용자에게도 한국어 그대로 보인다.${more}`);
export const field = (label, ...kids) => h('label', { class: 'field' }, h('span', {}, label), ...kids),
  num = (id, value, min, max, label) => h('input', { id, type: 'number', value, min, max, 'aria-label': label }),
  options = (names, value) =>
    Object.entries(names).map(([v, t]) => h('option', { value: v, selected: v === value }, t));
