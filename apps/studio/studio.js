import { TAG, forStudio } from '/protocol.mjs';
import { TEAM, TOOLS, stateOf } from '/agents.mjs';
import { BEAST, ERA, GOODS, LIGHT, MISSING, SEASON, WEATHER, learnWeather } from '/gm.mjs';
import { GUEST, spanOf } from '/events.mjs';
const $ = (id) => document.getElementById(id), SIZE = { wide: [1280, 800], tall: [390, 844] };
// 글은 모두 글자로만 넣는다(textContent). 에이전트와 게임이 준 말이 화면의 코드가 되지 않게 한다
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v); e.append(...kids.flat().filter((x) => x != null)); return e; };
const kept = (f) => { try { return f(localStorage); } catch { return null; } }; // 이 브라우저에만 적어 두는 것
let st = null, gm = null, team = { chat: [], events: [], engine: null, working: false }, size = innerWidth < 760 ? 'tall' : 'wide', tab = 'game', panel = 'gm', ready = false, seen = null, to = 'lead', shownEvent = 'yule', shownNews = 0, kit = null;
const events = () => gm?.events ?? [], notices = () => gm?.live?.news ?? [];
const say = (t) => { $('say').textContent = t; }, eul = (w) => { const c = w.charCodeAt(w.length - 1) - 44032; return w + (c >= 0 && c < 11172 && c % 28 === 0 ? '를' : '을'); };
async function api(path, data) {
  const r = await fetch(path, data === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }), x = await r.json();
  if (!r.ok) throw new Error(x.why); return x;
}
// ── 게임 ──
function fit() { const [w, hh] = SIZE[size], b = $('gametab'), k = Math.min(1, b.clientWidth / w, b.clientHeight / hh); if (k <= 0) return; Object.assign($('game').style, { width: w + 'px', height: hh + 'px', transform: `scale(${k})` }); Object.assign($('frame').style, { width: w * k + 'px', height: hh * k + 'px' }); }
function reload() { ready = false; fit(); $('game').src = st.page ?? `${st.game}/?t=${Date.now()}`; }
const toGame = (m) => $('game').contentWindow.postMessage({ tag: TAG, ...m }, st.page ? '*' : st.game), of = (id) => st.values.find((v) => v.id === id);
let asked = null; // 방금 사람이 고친 값. 게임이 받았다고 하면 그것만 알린다
const put = (v, value) => { for (const id of [v.id, ...(v.also ?? [])]) toGame({ type: 'set', id, value }); }, tell = (id, value) => { if (ready) { asked = id; put(of(id), value); } };
function setSize(k) { if (k === size) return; size = k; draw(); reload(); }
// GM 명령. 사람의 단추도 에이전트와 같은 길로 서버를 거쳐 게임에 간다
async function run(cmd, done) { try { gm = await api('/api/gm', cmd); say(done ?? '했다'); drawGm(); return true; } catch (e) { say(e.message); return false; } }
const inGame = async (m) => { try { await api('/api/game', m); } catch (e) { say(e.message); } };
addEventListener('message', (e) => {
  if (e.origin !== st?.game || e.source !== $('game').contentWindow || !forStudio(e.data)) return; const m = e.data;
  if (m.type === 'ready') { ready = true; if (JSON.stringify(m.kit) !== JSON.stringify(kit)) { kit = m.kit; drawGm(); } say('게임이 떴다'); if (st.page) { asked = null; for (const v of st.values) if (v.value !== v.base) put(v, v.value); } inGame({ ...m, kit: m.kit && { arts: m.kit.arts, tabs: m.kit.tabs, icons: m.kit.icons } }); }
  else if (['did', 'no', 'kept'].includes(m.type)) inGame(m);
  else if (m.type === 'applied') {
    if (!m.id.startsWith('CAMERA.')) { if (m.id === asked) say(`${of(m.id).full}: 이제 ${m.value}`); return; }
    // 창이 넓으면 게임이 적은 값보다 큰 값을 쓴다. 고쳤는데 그대로인 까닭을 알려 준다
    const big = /\.(start|far|near)/.test(m.id), off = big && Math.abs(m.zoom - m.value) > 0.006;
    say(off ? `이 화면에서는 게임이 ${m.value} 대신 ${m.zoom.toFixed(2)}을(를) 쓴다` : `지금 화면의 크기 ${m.zoom.toFixed(2)}`);
  } else say(m.why);
});
const live = new EventSource('/api/live'), hear = (type, f) => live.addEventListener(type, (e) => f(JSON.parse(e.data)));
// 대화로 다른 행사를 열면 행사 판도 그것을 보여 준다
const takeGm = (x) => { if (x?.event && x.event.id !== gm?.event?.id) shownEvent = x.event.id; gm = x; };
hear('whole', (x) => { takeGm(x.gm); team = { ...team, ...x }; drawGm(); drawTeam(); });
hear('gm', (x) => { takeGm(x); drawGm(); });
hear('game', (m) => { if (ready) toGame(m); else inGame({ tag: TAG, type: 'no', n: m.n, why: '게임이 아직 뜨는 중이다. 잠시 뒤에 다시 한다' }); });
hear('chat', (m) => { if (!team.chat.some((x) => x.id === m.id)) team.chat.push(m); drawTeam(); }); hear('event', (e) => { team.events.push(e); team.working = !['finished', 'failed'].includes(e.type) && (team.working || e.type === 'started'); drawTeam(); }); hear('idle', () => { team.working = false; drawTeam(); });
live.onerror = () => say('서버와 끊겼다. 다시 잇는 중이다');
// ── 오른쪽 위 ──
const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일`; }, iso = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, btn = (text, f, more = {}) => h('button', { type: 'button', onclick: f, ...more }, text);
const pick = (id, names) => h('select', { id, 'aria-label': id }, Object.entries(names).map(([v, t]) => h('option', { value: v }, t))), count = (id, value, max, label) => h('input', { id, type: 'number', min: 1, max, value, 'aria-label': label });
// 자주 쓰는 것은 늘 보이고 나머지는 접어 둔다. 편 것은 판을 바꿔도 펴 있다
const opened = new Set(), fold = (name, ...kids) => { const d = h('details', { 'data-fold': name }, h('summary', {}, name), kids); d.open = opened.has(name); d.ontoggle = () => (d.open ? opened.add(name) : opened.delete(name)); return d; };
// 판은 한 번 그리고 눌린 표시와 기록만 바꾼다. 고르던 값이 지워지지 않게 한다
const lights = () => h('div', { class: 'chips' }, Object.entries(LIGHT).map(([k, n]) => btn(n, () => run({ type: 'light', to: k }, `때: ${n}`), { 'data-light': k })));
const PANEL = {
  gm: () => [h('h2', {}, 'GM 판'), h('p', { class: 'dim', id: 'now' }),
    h('h3', {}, '날씨 (이번 계절)'), h('div', { class: 'chips six' }, Object.entries(WEATHER).map(([k, n]) => btn(n, () => run({ type: 'weather', to: k }, `날씨: ${n}`), { 'data-wx': k }))),
    h('h3', {}, '부르기'), h('div', { class: 'row' }, pick('beast', BEAST), count('beastn', 1, 5, '마릿수'), btn('괴물 부르기', () => run({ type: 'beast', kind: $('beast').value, n: +$('beastn').value }, '괴물이 왔다'), { id: 'callbeast' })),
    h('div', { class: 'chips', style: 'margin-top:6px' }, btn('스승', () => run({ type: 'teacher' }, '손님 스승이 왔다')), btn('거인', () => run({ type: 'giant' }, '거인 손님이 왔다')), btn('혼례', () => run({ type: 'wedding' }, '혼례 날이다')), btn('별 조각', () => run({ type: 'stars' }, '별 조각이 떨어졌다')), ...Object.entries(GUEST).map(([k, n]) => btn(n, () => run({ type: 'guest', who: k }, `${n}${k === 'lamb' ? '이' : '가'} 하늘로 온다`), { 'data-guest': k })), btn('물놀이', () => run({ type: 'swim' }, '물놀이하러 간다'), { id: 'swim' })),
    h('h3', {}, '행사'), h('div', { class: 'chips', id: 'quick' }),
    h('h3', {}, '때 (바꾼 뒤에도 흐른다)'), lights(),
    h('h3', {}, '철'), h('div', { class: 'chips' }, SEASON.map((n, i) => btn(n, () => run({ type: 'season', to: i }, `철: ${n}`), { 'data-sn': i }))),
    fold('날짜와 때', h('div', { class: 'row', style: 'margin-top:6px' }, h('input', { type: 'date', id: 'day', 'aria-label': '게임이 읽을 날짜', min: '2026-01-01', max: '2099-12-31' }), btn('이 날로', () => run({ type: 'date', day: $('day').value }, `${day($('day').value + 'T12:00')}의 모습이다`)), btn('오늘로', () => run({ type: 'today' }, '진짜 오늘로 돌아왔다')), btn('한 계절 보내기', () => run({ type: 'step' }, '한 계절을 보냈다')))),
    fold('살림', h('div', { class: 'row' }, pick('goods', GOODS), count('goodsn', 50, 500, '넣을 양'), btn('넣기', () => run({ type: 'give', what: $('goods').value, n: +$('goodsn').value }, '넣었다'))),
    h('div', { class: 'row' }, pick('era', Object.fromEntries(ERA.map((n, i) => [i + 1, n]))), btn('이 시대로', () => run({ type: 'era', to: +$('era').value }, '시대를 건너뛰었다'))),
    h('div', { class: 'row' }, h('span', { class: 'dim' }, '사람'), ...[10, 50, 100].map((n) => btn(`+${n}`, () => run({ type: 'crowd', n }, `${n}명을 들였다`), { 'data-crowd': n })))),
    fold('찍어 둔 마을', h('div', { class: 'row' }, h('input', { id: 'snapname', placeholder: '이름', maxLength: 30, 'aria-label': '찍어 둘 이름', style: 'flex:1;min-width:0' }), btn('찍어 두기', () => run({ type: 'snap', name: $('snapname').value }, '찍어 두었다')), btn('처음 마을로', () => run({ type: 'fresh' }, '처음 마을로 왔다'))), h('ul', { id: 'snaps' })),
    fold('한 일', h('ul', { id: 'gmlog' })), fold('게임에 아직 없는 것', h('ul', {}, MISSING.map((m) => h('li', { class: 'dim' }, `${m.name}: ${m.why}`))))],
  event: () => [h('div', { id: 'eventbox' }), h('div', { id: 'eventform' }), liveBar()],
  news: () => [h('div', { id: 'newsbox' }), h('div', { id: 'newsform' }), liveBar()],
  tune: () => [h('h2', {}, '설정값'), h('p', { class: 'dim' }, '고치면 시험 마을에 바로 들어간다. 실제 게임의 값은 개발팀에 넘긴 뒤에 바뀐다.'),
    h('div', { class: 'row' }, h('input', { id: 'find', type: 'search', placeholder: '이름으로 찾기', 'aria-label': '설정값 찾기', value: hunt, style: 'flex:1;min-width:0', oninput: (e) => { hunt = e.target.value; drawTune(); } }), h('select', { id: 'group', 'aria-label': '묶음', onchange: (e) => { group = e.target.value; hunt = ''; $('find').value = ''; $('panel').scrollTop = 0; drawTune(); } })),
    h('div', { class: 'row' }, btn('되돌리기', () => draft({ type: 'undo' }), { id: 'undo' }), btn('다시 하기', () => draft({ type: 'redo' }), { id: 'redo' }), btn('모두 원래대로', () => draft({ type: 'reset', file: tunes()[0].file }), { id: 'reset' }), btn(st.page ? '넘길 글' : '넘기기', preview, { id: 'send', title: '바꾼 값을 개발팀에 넘긴다' })), h('div', { id: 'tunes' }), h('ul', { id: 'log', hidden: true })],
  sky: () => [h('h2', {}, '하늘'), h('p', { class: 'dim' }, '고르면 시험 마을의 날씨가 바뀐다. 막대를 끌면 바로 보인다.'), h('div', { class: 'chips six', id: 'skies' }, skies().map((k) => btn(SKYNAME[k] ?? WEATHER[k] ?? k, () => showSky(k), { 'data-sky': k }))), h('div', { id: 'skymore' }),
    h('div', { class: 'row', style: 'margin-top:8px' }, btn('되돌리기', () => draft({ type: 'undo' }), { id: 'undo' }), btn('다시 하기', () => draft({ type: 'redo' }), { id: 'redo' }), btn('모두 원래대로', () => draft({ type: 'reset', file: 'data/sky.js' }), { id: 'reset' }), btn(st.page ? '넘길 글' : '넘기기', preview, { id: 'send', title: '바꾼 값을 개발팀에 넘긴다' })), h('div', { id: 'values' }), h('ul', { id: 'log', hidden: true })],
  camera: () => [h('h2', {}, '카메라 값'), h('div', { class: 'row' }, btn('되돌리기', () => draft({ type: 'undo' }), { id: 'undo' }), btn('다시 하기', () => draft({ type: 'redo' }), { id: 'redo' }), btn('이슈로 보내기', preview, { id: 'send' })), h('div', { id: 'values' }), h('h3', {}, '기록'), h('ul', { id: 'log' })],
};
function setPanel(k) { panel = k; $('dock').classList.toggle('long', k !== 'camera' && tab === 'game'); $('panel').replaceChildren(...(tab === 'team' ? agentPanel() : PANEL[k]())); if (gm?.look) { const d = $('day'); if (d) d.value = iso(gm.look.now); } draw(); drawGm(); }
function agentPanel() {
  const a = TEAM.find((x) => x.id === to); return [h('h2', {}, a.name), h('p', {}, a.job), h('h3', {}, '쓸 수 있는 도구'), h('ul', {}, a.tools.filter((t) => !TOOLS[t].soon).map((t) => h('li', {}, TOOLS[t].name))), h('h3', {}, '아직 만들지 않은 도구'), h('ul', {}, a.tools.filter((t) => TOOLS[t].soon).map((t) => h('li', { class: 'dim' }, TOOLS[t].name + (TOOLS[t].ask ? ' (사람이 허락)' : ''))))];
}
function eventPanel() {
  const l = events(), e = l.find((x) => x.id === shownEvent) ?? null, on = !!e && gm?.event?.id === e.id, checks = on ? gm.event.checks : {};
  const tabs = h('div', { class: 'row' }, l.map((x) => btn(x.name, () => { shownEvent = x.id; drawGm(); }, { 'aria-pressed': String(x.id === e?.id), 'data-event': x.id })), kit ? btn('+ 새 행사', () => { shownEvent = ''; drawGm(); }, { 'aria-pressed': String(!e), id: 'evnew' }) : null);
  if (!e) return [tabs, h('h2', { style: 'margin-top:12px' }, '새 행사')];
  return [tabs, h('h2', { style: 'margin-top:12px' }, e.name), h('dl', { class: 'pairs' }, h('dt', {}, '기간'), h('dd', {}, `${day(e.start + 'T12:00')} ~ ${day(e.end + 'T12:00')}`), h('dt', {}, '맵'), h('dd', {}, e.place), h('dt', {}, '보상'), h('dd', {}, e.reward)),
    h('div', { class: 'row' }, on ? btn('행사 멈추기', () => run({ type: 'event_stop' }, '행사를 멈추고 오늘로 돌아왔다'), { id: 'evstop' }) : btn('시험 마을에서 열기', () => run({ type: 'event_open', id: e.id }, `${eul(e.name)} 열었다`), { id: 'evopen', class: 'main' })),
    h('h3', {}, '앞당겨 보기'), h('ul', { id: 'steps' }, e.steps.map((s) => { const c = checks[s.id], now = on && gm.event.step === s.id; return h('li', { class: 'step' + (now ? ' now' : ''), 'data-step': s.id }, h('span', {}, h('b', {}, s.name), h('small', {}, ` ${day(s.day + 'T12:00')}`)), btn(now ? '보는 중' : '그날로', () => run({ type: 'event_step', id: e.id, step: s.id }, `${s.name}의 모습이다`), { disabled: now }), h('div', {}, c ? c.rows.map((r) => h('div', { class: r.ok ? 'ok' : 'no' }, `${r.ok ? '✓' : '✗'} ${r.name}`)) : h('span', { class: 'wait' }, '아직 보지 않았다'))); })),
    h('p', { class: 'dim' }, '점검은 게임이 그날 스스로 내놓은 것을 견준다. 모습이 보기 좋은지는 사람이 본다.')];
}
// ── 행사와 공지 고치기 ──
// 적던 글이 지워지지 않게, 고르는 것이 바뀌었을 때만 칸을 새로 그린다
const once = (id, key, make) => { const e = $(id); if (!e || e.dataset.key === key) return; e.dataset.key = key; e.replaceChildren(...make().filter(Boolean)); };
const field = (label, ...kids) => h('label', { class: 'field' }, h('span', {}, label), ...kids), num = (id, value, min, max, label) => h('input', { id, type: 'number', value, min, max, 'aria-label': label }), options = (names, value) => Object.entries(names).map(([v, t]) => h('option', { value: v, selected: v === value }, t));
function eventForm() {
  const e = events().find((x) => x.id === shownEvent), now = new Date(gm?.look?.now ?? Date.now()), md = [now.getMonth() + 1, now.getDate()], v = e ?? { name: '', from: md, to: md, gifts: 5, more: 9 }, kids = [];
  const guest = h('select', { id: 'fguest', onchange: () => { gifts.hidden = !guest.value; } }, options({ '': '없음', ...GUEST }, v.guest ?? '')), gifts = h('div', { class: 'pair', hidden: !v.guest }, field('떨어뜨리는 선물', num('fgifts', v.gifts ?? 5, 0, 9, '올 때마다 떨어뜨리는 선물')), field('눌러서 더 받는 선물', num('fmore', v.more ?? 9, 0, 20, '눌러서 더 받는 선물')));
  const save = async () => { const id = e?.id ?? `event-${Math.max(0, ...events().map((x) => +/^event-(\d+)$/.exec(x.id)?.[1] || 0)) + 1}`, n = (k) => +$(k).value; if (await run({ type: 'event_save', event: { id, name: $('fname').value, from: [n('ffm'), n('ffd')], to: [n('ftm'), n('ftd')], guest: guest.value, gifts: n('fgifts'), more: n('fmore'), rest: e?.rest } }, '시험 마을에 넣었다')) { shownEvent = id; drawGm(); } };
  kids.push(field('이름', h('input', { id: 'fname', value: v.name, maxLength: 12, placeholder: '열두 자까지' })), h('div', { class: 'pair' }, field('시작 (달, 날)', h('span', { class: 'md' }, num('ffm', v.from[0], 1, 12, '시작하는 달'), num('ffd', v.from[1], 1, 31, '시작하는 날'))), field('끝 (달, 날)', h('span', { class: 'md' }, num('ftm', v.to[0], 1, 12, '끝나는 달'), num('ftd', v.to[1], 1, 31, '끝나는 날')))), field('하늘 손님', guest), gifts,
    e?.id === 'yule' || e?.id === 'dawn' ? h('p', { class: 'dim' }, e.id === 'yule' ? '이 기간에 성탄절 꾸밈이 함께 켜진다.' : '이 기간에 새해 꾸밈이 함께 켜진다.') : h('p', { class: 'dim' }, '매년 이 날짜에 열린다. 새 행사로 바꿀 수 있는 것은 날짜와 하늘 손님이다. 새 꾸밈이나 놀이는 게임에 만들어야 한다.'),
    h('div', { class: 'row' }, btn('시험 마을에 넣기', save, { id: 'evsave', class: 'main' }), e ? btn('이 행사 빼기', () => run({ type: 'event_drop', id: e.id }, `${eul(e.name)} 뺐다`), { id: 'evdrop' }) : null)); return e ? [fold('이 행사 고치기', ...kids)] : kids;
}
const TABNAME = { '': '없음', people: '주민', temple: '사원', school: '학교', yard: '마당', craft: '만들기', land: '땅', mail: '편지', friend: '친구', hunt: '사냥' }, ARTNAME = { giants: '거인들', eras: '여섯 시대', folk: '마을 사람들', lands: '고장들', yard: '마당의 집', beast: '괴물' };
// 게임의 그림은 그림으로만 띄운다. 글로 넣으면 화면의 코드가 될 수 있다
const pic = (k) => h('img', { src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${kit.icons[k] ?? ''}</svg>`)}`, alt: k, width: 24, height: 24 });
function newsLine([k, text, go] = [Object.hasOwn(kit.icons, 'star') ? 'star' : Object.keys(kit.icons)[0], '']) {
  const face = h('summary', { 'aria-label': '그림 고르기' }, pic(k)), box = h('div', { class: 'icons' }), d = h('details', { class: 'pick' }, face, box), li = h('div', { class: 'nline' }, d, h('input', { class: 'ntext', value: text, maxLength: 46, placeholder: '내용 한 줄 (46자까지)', 'aria-label': '내용 한 줄' }), h('select', { class: 'ngo', 'aria-label': '누르면 가는 곳' }, options(Object.fromEntries(['', ...kit.tabs].map((t) => [t, t ? TABNAME[t] ?? t : '가는 곳'])), go?.slice(4) ?? '')), btn('빼기', () => li.remove(), { 'aria-label': '이 줄 빼기' })); li.dataset.icon = k;
  d.ontoggle = () => { if (d.open && !box.children.length) box.append(...Object.keys(kit.icons).map((x) => h('button', { type: 'button', title: x, 'aria-label': x, onclick: () => { li.dataset.icon = x; face.replaceChildren(pic(x)); d.open = false; } }, pic(x)))); }; return li;
}
function newsPanel() { const l = notices(); return [h('h2', {}, '공지'), h('div', { class: 'row' }, l.map((n) => btn(n.name, () => { shownNews = n.id; drawGm(); }, { 'aria-pressed': String(n.id === shownNews), 'data-notice': n.id })), btn('+ 새 공지', () => { shownNews = 0; drawGm(); }, { 'aria-pressed': String(!l.some((n) => n.id === shownNews)), id: 'nnew' }))]; }
function newsForm() {
  if (!kit) return [h('p', { class: 'dim' }, '이 판의 게임에는 공지를 띄우는 길이 아직 없다. 새 게임을 받으면 여기서 쓸 수 있다.')];
  const n = notices().find((x) => x.id === shownNews), today = iso(gm?.look?.now ?? Date.now()), v = n ?? { day: today, name: '', say: '', art: 'folk', list: [undefined] }, lines = h('div', { id: 'nlines' }, v.list.map((x) => newsLine(x)));
  const save = async () => {
    const id = n?.id ?? Math.max(0, ...notices().map((x) => x.id)) + 1, list = [...lines.children].map((x) => ({ icon: x.dataset.icon, text: x.querySelector('.ntext').value, go: x.querySelector('.ngo').value })), from = $('nday').value;
    if (await run({ type: 'news_save', news: { id, day: from, until: $('nuntil').value, name: $('nname').value, say: $('nsay').value, art: $('nart').value, list } }, '게임에 띄웠다')) { shownNews = id; drawGm(); const now = iso(gm.look.now), to = $('nuntil')?.value; if (from > now || (to && to < now)) say(`이 공지는 ${day(from + 'T12:00')}부터${to ? ` ${day(to + 'T12:00')}까지` : ''} 보인다. 아래 달력에서 그날을 누르면 볼 수 있다`); }
  };
  return [field('제목', h('input', { id: 'nname', value: v.name, maxLength: 12, placeholder: '열두 자까지' })), field('한 줄 소개', h('input', { id: 'nsay', value: v.say, maxLength: 46, placeholder: '마흔여섯 자까지' })), h('div', { class: 'pair' }, field('보이는 날', h('input', { id: 'nday', type: 'date', value: v.day })), field('마지막 날 (없어도 된다)', h('input', { id: 'nuntil', type: 'date', value: v.until ?? '' }))), field('맨 위의 그림', h('select', { id: 'nart' }, options(Object.fromEntries(kit.arts.map((k) => [k, ARTNAME[k] ?? k])), v.art))),
    h('h3', {}, '내용 (여섯 줄까지)'), lines, h('div', { class: 'row', style: 'margin-top:6px' }, btn('+ 한 줄', () => { if (lines.children.length < 6) lines.append(newsLine()); else say('여섯 줄까지이다'); }, { id: 'nadd' })),
    h('div', { class: 'row', style: 'margin-top:10px' }, btn('게임에 띄워 보기', save, { id: 'nsave', class: 'main' }), n ? btn('이 공지 빼기', () => run({ type: 'news_drop', id: n.id }, `${eul(n.name)} 뺐다`), { id: 'ndrop' }) : null)];
}
const liveBar = () => h('div', { id: 'livebar' }, h('p', { class: 'dim' }, h('b', {}, '미리보기만 된다. '), '이용자에게 내보내는 서버가 아직 없다. 고친 것은 파일로 받아 두었다가 서버가 생기면 쓴다.'),
  h('div', { class: 'row' }, btn(st.page ? '자료 복사' : '파일로 받기', takeLive, { id: 'livesave' }), btn('파일 열기', () => $('livefile').click(), { id: 'liveopen' }), btn('모두 게임에 적힌 대로', () => run({ type: 'live_clear' }, '행사와 공지를 게임에 적힌 대로 돌렸다'), { id: 'liveclear' })),
  h('input', { id: 'livefile', type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let doc; try { doc = JSON.parse(await f.text()); } catch { return say('읽을 수 없는 파일이다'); } await run({ type: 'live_open', doc }, `${f.name} 파일을 열었다`); } }));
async function takeLive() {
  const t = JSON.stringify(gm.live, null, 2) + '\n'; if (st.page) { try { await navigator.clipboard.writeText(t); say('자료를 복사했다'); } catch { say('복사하지 못했다. 이 브라우저가 막았다'); } return; }
  const a = h('a', { href: URL.createObjectURL(new Blob([t], { type: 'application/json' })), download: `live-${gm.live.rev}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say(`live-${gm.live.rev}.json 파일로 받았다`);
}
function drawGm() {
  const l = gm?.look; $('gundo').disabled = !gm?.canUndo; $('gredo').disabled = !gm?.canRedo; $('gundo').title = gm?.canUndo ? `되돌릴 것: ${gm.canUndo}` : ''; $('place').textContent = l?.dated ? `시험 마을 · ${day(l.now)}로 보는 중` : '시험 마을'; $('place').classList.toggle('dated', !!l?.dated); $('frame').classList.toggle('dated', !!l?.dated);
  // 답하지 않은 카드는 마을을 가린다. 어느 판에서든 바로 치울 수 있게 맨 위에 둔다
  $('waiting')?.remove(); if (l?.cards.length && tab === 'game') $('panel').prepend(h('div', { id: 'waiting', class: 'row' }, h('span', {}, `게임이 답을 기다린다 (카드 ${l.cards.length})`), btn('묻는 창 치우기', () => run({ type: 'clear' }, '묻는 창을 치웠다'), { id: 'clear' })));
  if (l && $('day') && !$('day').value) $('day').value = iso(l.now);
  if (l && $('now')) { $('now').textContent = `${l.year}년째 ${SEASON[l.season]}, ${WEATHER[l.wx] ?? l.wx}. ${ERA[l.era - 1]}. 식구 ${l.people}명`; document.querySelectorAll('[data-wx]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.wx === l.wx)); document.querySelectorAll('[data-sn]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.sn === l.season)); }
  if (gm && $('quick')) { once('quick', events().map((e) => e.id + e.name).join(), () => [...events().map((e) => btn(e.name, () => run({ type: 'event_open', id: e.id }, `${eul(e.name)} 열었다`), { 'data-ev': e.id })), btn('멈추기', () => run({ type: 'event_stop' }, '행사를 멈추고 오늘로 돌아왔다'), { id: 'quickstop' })]); document.querySelectorAll('[data-ev]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ev === gm.event?.id)); $('quickstop').disabled = !gm.event; }
  if (gm && $('gmlog')) { $('gmlog').replaceChildren(...gm.log.slice(-15).reverse().map((x) => h('li', { class: x.ok ? '' : 'no' }, `${x.who} · ${x.what}`))); $('snaps')?.replaceChildren(...gm.snaps.map((s) => h('li', { class: 'row' }, h('span', { style: 'flex:1' }, s.name), btn('이 마을로', () => run({ type: 'back', id: s.id }, `${s.name}(으)로 왔다`))))); }
  if ($('eventbox') && gm) { if (shownEvent && !events().some((e) => e.id === shownEvent)) shownEvent = events()[0]?.id ?? ''; $('eventbox').replaceChildren(...eventPanel()); const e = events().find((x) => x.id === shownEvent); if (kit) once('eventform', JSON.stringify(e ? [e.id, e.name, e.from, e.to, e.guest, e.gifts, e.more] : 'new'), eventForm); }
  if ($('newsbox') && gm) { $('newsbox').replaceChildren(...newsPanel()); once('newsform', kit ? JSON.stringify(notices().find((n) => n.id === shownNews) ?? 'new') : 'none', newsForm); }
  if ($('livebar')) { $('livebar').hidden = !kit; $('livesave').disabled = $('liveclear').disabled = !gm?.live; }
  drawBelow();
}
// ── 아래 ──
let calFrom = null; const shift = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return iso(x); }, showDay = (d) => { if (d < calFrom || d > shift(calFrom, 27)) calFrom = shift(d, -4); };
function drawBelow() {
  if (tab === 'team') { const l = team.events.filter((e) => e.type === 'started').slice(-30).reverse(), end = (r) => team.events.find((e) => e.run === r && ['finished', 'failed'].includes(e.type)); return $('below').replaceChildren(h('h2', {}, '일한 기록'), h('small', {}, l.length ? '' : '아직 한 일이 없다'), h('div', { class: 'runs' }, l.map((e) => { const x = end(e.run); return h('div', {}, h('b', {}, TEAM.find((a) => a.id === e.agent).name), h('span', { class: !x ? 'working' : x.type === 'failed' ? 'failed' : 'done' }, !x ? '일하는 중' : x.type === 'failed' ? '못 함' : '끝'), h('span', {}, `${e.task}${x ? ` (${Math.round((x.at - e.at) / 1000)}초)` : ''}`)); }))); }
  const now = gm?.look ? iso(gm.look.now) : null, turn = (k) => { if (panel !== k) setPanel(k); else drawGm(); }; calFrom ??= shift(iso(Date.now()), -11);
  if (now && now !== drawBelow.now) { if (drawBelow.now) showDay(now); drawBelow.now = now; } // 게임의 날이 바뀌면 달력도 그날로 간다
  const days = Array.from({ length: 28 }, (_, i) => shift(calFrom, i)), end = days[27], bar = (name, a, b, c, f) => (b < calFrom || a > end ? [] : [btn(name, f, { class: c, style: `grid-column:${Math.max(0, days.indexOf(a)) + 1}/${(b > end ? 27 : days.indexOf(b)) + 2}` })]), y = +calFrom.slice(0, 4), roll = (n) => () => { calFrom = shift(calFrom, n); drawBelow(); };
  $('below').replaceChildren(h('h2', {}, '행사 달력'), h('small', {}, '날을 누르면 게임이 그날의 모습으로 바뀐다'), h('span', { class: 'roll' }, btn('◀', roll(-14), { 'aria-label': '두 주 앞으로' }), btn('▶', roll(14), { 'aria-label': '두 주 뒤로' })), h('div', { class: 'cal' }, h('div', { class: 'days' }, days.map((d, i) => btn(d.endsWith('-01') || !i ? `${+d.slice(5, 7)}.${+d.slice(8)}` : `${+d.slice(8)}`, () => run({ type: 'date', day: d }, `${day(d + 'T12:00')}의 모습이다`), { 'data-day': d, 'aria-label': day(d + 'T12:00'), 'aria-current': d === now ? 'date' : null }))),
    h('div', { class: 'bars' }, events().flatMap((e) => [y - 1, y, y + 1].flatMap((k) => bar(e.name, ...spanOf(e, k).map(iso), e.id, () => { shownEvent = e.id; turn('event'); }))), notices().flatMap((n) => bar(`공지 · ${n.name}`, n.day, n.until ?? end, 'notice', () => { shownNews = n.id; turn('news'); })))));
}
// ── 운영팀 ──
const SPOT = { lead: [0, 160], event: [400, 0], balance: [400, 160], news: [400, 320] }, STATE = { idle: '쉬는 중', working: '일하는 중', waiting: '허락 기다림', done: '끝', failed: '못 함' };
function drawTeam() {
  const s = stateOf(team.events), line = (id) => { const [x, y] = SPOT[id]; return `M260 215C330 215 330 ${y + 55} ${x} ${y + 55}`; };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const id of ['event', 'balance', 'news']) { const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', line(id)); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'var(--line)'); p.setAttribute('stroke-width', 2); svg.append(p); }
  $('teamtab').replaceChildren(h('div', { id: 'nodes' }, svg, TEAM.map((a) => { const x = s[a.id] ?? { state: 'idle' }; return btn('', () => { to = a.id; setPanel(panel); drawTeam(); }, { class: 'node', 'data-agent': a.id, 'aria-pressed': String(to === a.id), style: `left:${SPOT[a.id][0]}px;top:${SPOT[a.id][1]}px` }); })));
  for (const a of TEAM) { const x = s[a.id] ?? { state: 'idle' }; document.querySelector(`[data-agent=${a.id}]`).append(h('strong', { class: 'c-' + a.id }, a.name, h('small', {}, 'Claude')), h('span', {}, x.task ?? a.job), h('span', { class: x.state }, STATE[x.state] + (x.tool ? ` · ${TOOLS[x.tool].name}` : ''))); }
  const near = $('talk').scrollHeight - $('talk').scrollTop - $('talk').clientHeight < 60, note = team.engine ? null : h('p', { class: 'dim', id: 'noengine' }, '이 컴퓨터에서 Claude Code를 찾지 못했다. 설치하고 로그인한 뒤 작업대를 다시 켜면 여기서 이야기할 수 있다. GM 판은 그대로 쓸 수 있다.');
  const hint = !note && !team.chat.length ? h('p', { class: 'dim' }, '하고 싶은 일을 말하면 담당이 시험 마을에서 바로 보여 준다.') : null;
  $('talk').replaceChildren(...[note, hint, ...team.chat.map((m) => (m.from === 'person' ? h('p', { class: 'me' }, m.text) : h('p', { class: m.bad ? 'bad' : '' }, h('b', {}, TEAM.find((a) => a.id === m.from)?.name ?? ''), m.text)))].filter(Boolean)); if (near) $('talk').scrollTop = 1e6;
  $('to').value = to; $('stop').hidden = !team.working; $('sendtext').disabled = team.working || !team.engine; if (tab === 'team') drawBelow();
}
$('to').append(...TEAM.map((a) => h('option', { value: a.id }, a.name))); $('to').onchange = () => { to = $('to').value; if (tab === 'team') setPanel(panel); drawTeam(); };
$('form').onsubmit = async (e) => { e.preventDefault(); const t = $('text').value.trim(); if (!t || team.working) return; try { await api('/api/say', { to, text: t }); $('text').value = ''; } catch (x) { say(x.message); } };
$('text').onkeydown = (e) => { if (e.code === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) $('form').requestSubmit(); }; $('stop').onclick = () => api('/api/stop', {}).catch((e) => say(e.message));
// ── 설정값 ──
let hunt = '', group = null; const CHANGED = '바꾼 것', isSky = (v) => v.file === 'data/sky.js', tunes = () => st.values.filter((v) => !isSky(v) && !v.id.startsWith('CAMERA.')), flat = (t) => t.toLowerCase().replace(/[\s·]/g, '');
function drawTune() {
  const all = tunes(), many = {}, on = all.filter((v) => v.value !== v.base); for (const v of all) many[v.group] = (many[v.group] ?? 0) + 1; group ??= all[0]?.group;
  $('group').replaceChildren(...[[CHANGED, on.length], ...Object.entries(many)].map(([k, n]) => h('option', { value: k }, `${k} (${n})`))); $('reset').disabled = !on.length;
  const q = hunt.trim().split(/\s+/).filter(Boolean).map(flat), hits = q.length ? all.filter((v) => { const t = flat(`${v.group} ${v.full} ${v.id}`); return q.every((x) => t.includes(x)); }) : group === CHANGED ? on : all.filter((v) => v.group === group), shown = hits.slice(0, 250);
  if (q.length) $('group').prepend(h('option', { value: '' }, `찾은 것 (${hits.length})`)); $('group').value = q.length ? '' : group;
  let part = null; const rows = [];
  for (const v of shown) {
    const head = q.length || group === CHANGED ? [v.group, v.part].filter(Boolean).join(' · ') : v.part; if (head && head !== part) rows.push(h('h3', {}, head)); part = head;
    const set = (x) => { if (x === v.value) return; if (!Number.isFinite(x)) { say('숫자를 적는다'); return drawTune(); } draft({ type: 'set', id: v.id, value: x }); }, moved = v.value !== v.base;
    rows.push(h('div', { class: 'tune' + (moved ? ' on' : ''), 'data-tune': v.id, title: `${v.min}~${v.max}  ${v.id}` }, h('label', { for: 't-' + v.id }, v.name), h('input', { id: 't-' + v.id, type: 'number', min: v.min, max: v.max, step: v.step, value: v.value, onchange: (e) => set(e.target.value === '' ? NaN : +e.target.value) }), moved ? btn('원래대로', () => set(v.base), { 'aria-label': `${v.full} 원래대로` }) : null, moved ? h('small', {}, `게임의 값 ${v.base} (${v.min}~${v.max})`, v.hint ? `. ${v.hint}` : '') : null));
  }
  if (hits.length > shown.length) rows.push(h('p', { class: 'dim' }, `${hits.length - shown.length}개가 더 있다. 이름으로 좁혀 찾는다`)); if (!hits.length) rows.push(h('p', { class: 'dim' }, q.length ? '그런 이름의 값이 없다' : '아직 바꾼 값이 없다'));
  const held = document.activeElement?.id; $('tunes').replaceChildren(...rows); if (held?.startsWith('t-')) $(held)?.focus({ preventScroll: true });
}
// ── 하늘 ──
let sky = null; const SKYNAME = { leaves: '가을 낙엽', daylight: '낮과 밤', swim: '물놀이' }, skies = () => [...new Set(st.values.filter(isSky).map((v) => v.part))];
async function showSky(k) { sky = k; $('values').replaceChildren(); draw(); if (k === 'daylight') return; if (k === 'swim') { if (gm?.look?.season === 3 && !(await run({ type: 'season', to: 1 }))) return; await run({ type: 'swim' }, '물놀이하러 간다'); } else if (k === 'leaves') await run({ type: 'season', to: 2 }, '철: 가을'); else await run({ type: 'weather', to: k }, `날씨: ${WEATHER[k]}`); }
// ── 카메라 초안 ──
function draw() {
  if (!st) return; $('where').textContent = `게임 ${st.ref} · ${st.commit.slice(0, 7)}`; document.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.size === size)); document.querySelectorAll('[data-panel]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.panel === panel));
  if (!$('undo')) return; $('undo').disabled = !st.canUndo; $('redo').disabled = !st.canRedo; $('send').disabled = !st.changed; if ($('tunes')) return drawTune();
  if (panel === 'sky') { sky ??= skies().find((k) => k === gm?.look?.wx) ?? skies()[0]; document.querySelectorAll('[data-sky]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sky === sky)); $('reset').disabled = !st.values.some((v) => isSky(v) && v.value !== v.base); once('skymore', sky === 'daylight' ? 'on' : '', () => (sky === 'daylight' ? [lights()] : [])); }
  const cams = st.values.filter((v) => (panel === 'sky' ? isSky(v) && v.part === sky : v.id.startsWith('CAMERA.'))), arrow = (l, v, x) => { if (v.key === 'way') l.querySelector('.arrow').style.rotate = `${-x}deg`; };
  if (!$('values').children.length) for (const v of cams) {
    const o = h('output'), i = h('input', { type: 'range', min: v.min, max: v.max, step: v.step, 'data-id': v.id }); $('values').append(h('label', {}, ...[h('b', {}, v.name), v.key === 'way' ? h('span', { class: 'arrow', 'aria-hidden': 'true' }, '↓') : null, o, i, h('small', {}, isSky(v) ? v.hint : `${v.hint} (${v.min}~${v.max}, ${v.from})`)].filter(Boolean)));
    i.addEventListener('input', () => { o.textContent = i.value; arrow(i.parentNode, v, +i.value); if (v.view && v.view !== size) setSize(v.view); if (v.live) tell(v.id, +i.value); }); i.addEventListener('change', () => draft({ type: 'set', id: v.id, value: +i.value }, v.live));
  }
  for (const v of cams) { const i = document.querySelector(`[data-id="${v.id}"]`), l = i.parentNode; i.value = v.value; l.querySelector('output').textContent = v.value === v.base ? v.value : `${v.base} → ${v.value}`; l.classList.toggle('on', v.value !== v.base); arrow(l, v, v.value); }
  $('log').replaceChildren(...st.log.slice().reverse().map((x) => h('li', {}, `${x.who} · ${x.what}`)));
}
// 설정값은 놀던 마을을 닫지 않고 바로 넣는다. 다시 지어야 하는 값이 섞였을 때만 게임을 다시 연다
async function draft(cmd, isLive) {
  const was = new Map(st.values.map((v) => [v.id, v.value]));
  try { st = await api('/api/command', cmd); draw(); } catch (e) { say(e.message); draw(); if (!cmd.id || cmd.id.startsWith('CAMERA.')) reload(); return; }
  if (isLive) return; const moved = st.values.filter((v) => v.value !== was.get(v.id));
  if (moved.length && ready && moved.every((v) => v.live && !v.id.startsWith('CAMERA.'))) { for (const v of moved) put(v, v.value); asked = moved.length === 1 ? moved[0].id : null; if (moved.length > 1) say(`값 ${moved.length}개를 바꾸었다`); } else if (moved.length) reload();
}
async function preview() { try { seen = await api('/api/issue'); $('title').textContent = seen.title; $('body').textContent = seen.body; $('yes').disabled = false; if (st.page) { $('yes').textContent = '글 복사하기'; $('ask').querySelector('p').textContent = '아직 보내지 않았다. 이 글을 복사해 개발팀에 준다.'; } $('ask').showModal(); } catch (e) { say(e.message); } }
$('no').onclick = () => $('ask').close();
$('yes').onclick = async () => { if (st.page) { try { await navigator.clipboard.writeText(`${seen.title}\n\n${seen.body}`); say('글을 복사했다'); $('ask').close(); } catch { getSelection().selectAllChildren($('body')); $('ask').querySelector('p').textContent = '글을 모두 골라 두었다. Ctrl+C로 복사한다.'; } return; } $('yes').disabled = true; try { st = await api('/api/issue', { seen: seen.body }); draw(); say(`이슈 #${st.sent.number}로 보냈다`); } catch (e) { say(e.message); } $('ask').close(); };
// ── 도구 막대 ──
const ICON = {
  gm: 'M13 2 5 13.500h6L10 22l8-12h-6z', event: 'M4 6h16v14H4zM4 10.500h16M8 3v5M16 3v5M9 15.500l2 2 4-4', news: 'M4 10v5h3l9 4.500v-14L7 10zM7.500 15l1.500 5h2.500L10 16M19 10q1.500 2.500 0 5', tune: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h8M16 18h4M15 4v4M9 10v4M14 16v4', sky: 'M7 14a4 4 0 0 1 .5-7.900A5 5 0 0 1 17 7.500a3.300 3.300 0 0 1 0 6.500zM8 17.500 7 20M12.500 17.500l-1 2.500M17 17.500 16 20',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7', wide: 'M3 5h18v11H3zM9 20h6M12 16v4', tall: 'M7.500 2.500h9v19h-9zM11 18.500h2', hide: 'M2.500 12Q12 1.500 21.500 12 12 22.500 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M4 20 20 4', show: 'M2.500 12Q12 1.500 21.500 12 12 22.500 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
};
// 단추에 적힌 글은 이름이 되고 그림이 앞에 선다. 좁은 화면에서는 이름도 작게 보인다
function face(b, k, name) { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(svg.namespaceURI, 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[k]); svg.append(p); b.replaceChildren(svg, h('span', {}, name.replace(/ \(.*/, ''))); b.setAttribute('aria-label', name); b.dataset.tip = name; b.removeAttribute('title'); }
for (const b of $('tools').querySelectorAll('button:not(#grip)')) { const k = b.dataset.panel ?? b.dataset.size ?? b.id; face(b, k, b.textContent + (k === 'hide' ? ' (F)' : '')); }
// 손잡이를 끌어 옮긴다. spot이 없으면 제자리이고, 그때만 게임이 옆으로 비켜난다
const HOME = 12, small = () => innerWidth <= 760, spotKey = () => (small() ? 'tools-small' : 'tools'); let spot = null, spotOf = null;
function placeTools() {
  const t = $('tools'), box = $('bench'); if (spotOf !== spotKey()) { spotOf = spotKey(); try { const x = JSON.parse(kept((l) => l.getItem(spotOf))); spot = Array.isArray(x) && x.length === 2 && x.every(Number.isFinite) ? x : null; } catch { spot = null; } }
  const home = small() ? 8 : HOME, [x, y] = (spot ?? [home, home]).map((v, i) => Math.max(4, Math.min(v, (i ? box.clientHeight - t.offsetHeight : box.clientWidth - t.offsetWidth) - 4)));
  t.style.left = x + 'px'; t.style.top = y + 'px'; t.classList.toggle('left', x > box.clientWidth / 2); $('gametab').classList.toggle('full', !!spot || document.body.classList.contains('bare')); fit();
}
function moveTools(x, y, done) { const home = small() ? 8 : HOME; spot = done && Math.hypot(x - home, y - home) < 24 ? null : [x, y]; placeTools(); if (done) { if (spot) spot = [$('tools').offsetLeft, $('tools').offsetTop]; kept((l) => (spot ? l.setItem(spotKey(), JSON.stringify(spot)) : l.removeItem(spotKey()))); } }
{ const g = $('grip'), t = $('tools'); let from = null;
  g.onpointerdown = (e) => { if (e.button) return; g.setPointerCapture(e.pointerId); from = [e.clientX - t.offsetLeft, e.clientY - t.offsetTop]; t.classList.add('held'); }; // 붙잡아 두어 게임 위를 지나도 놓치지 않는다
  g.onpointermove = (e) => { if (from) moveTools(e.clientX - from[0], e.clientY - from[1]); };
  g.onpointerup = g.onpointercancel = () => { if (!from) return; from = null; t.classList.remove('held'); if (spot) moveTools(t.offsetLeft, t.offsetTop, true); };
  g.ondblclick = () => moveTools(0, 0, true);
  g.onkeydown = (e) => { const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (e.key === 'Home') moveTools(0, 0, true); else if (d) moveTools(t.offsetLeft + d[0], t.offsetTop + d[1], true); else return; e.preventDefault(); };
}
// ── 틀 ──
function setTab(k) { tab = k; $('teamtab').hidden = k !== 'team'; $('gametab').style.visibility = k === 'game' ? '' : 'hidden'; $('tools').hidden = k !== 'game'; document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === k)); setPanel(panel); drawTeam(); placeTools(); }
document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => setTab(b.dataset.tab); }); document.querySelectorAll('[data-panel]').forEach((b) => { b.onclick = () => setPanel(b.dataset.panel); }); document.querySelectorAll('[data-size]').forEach((b) => { b.onclick = () => setSize(b.dataset.size); });
$('gundo').onclick = () => run({ type: 'undo' }, '되돌렸다'); $('gredo').onclick = () => run({ type: 'redo' }, '다시 했다');
const hide = () => { const bare = document.body.classList.toggle('bare'); face($('hide'), bare ? 'show' : 'hide', bare ? '보이기 (F)' : '숨기기 (F)'); placeTools(); }; $('hide').onclick = hide;
addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey && !e.altKey && tab === 'game' && !e.target.closest('input,textarea,select,dialog')) hide(); });
const paper = (light) => { document.documentElement.classList.toggle('light', light); $('theme').textContent = light ? '어둡게' : '밝게'; }; paper(kept((l) => l.getItem('light')) === '1'); $('theme').onclick = () => { const l = !document.documentElement.classList.contains('light'); kept((s) => s.setItem('light', l ? '1' : '0')); paper(l); };
new ResizeObserver(placeTools).observe($('bench'));
api('/api/state').then((x) => { st = x; learnWeather(st.weather); document.querySelector('[data-panel=sky]').hidden = !skies().length; placeTools(); setTab('game'); reload(); }, (e) => say(e.message));
