// 화면의 칸을 만들고 찾는 작은 도구들. 글은 모두 글자로만 넣는다(textContent)

export const $ = (id) => document.getElementById(id);
// 에이전트와 게임이 준 말이 화면의 코드가 되지 않게 한다
export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props))
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  e.append(...kids.flat().filter((x) => x != null));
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
  btn = (text, f, more = {}) => h('button', { type: 'button', onclick: f, ...more }, text);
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
    const d = h('details', { 'data-fold': name }, h('summary', {}, name), kids);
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
export const field = (label, ...kids) => h('label', { class: 'field' }, h('span', {}, label), ...kids),
  num = (id, value, min, max, label) => h('input', { id, type: 'number', value, min, max, 'aria-label': label }),
  options = (names, value) =>
    Object.entries(names).map(([v, t]) => h('option', { value: v, selected: v === value }, t));
