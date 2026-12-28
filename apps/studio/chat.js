// 운영팀과의 대화. 말과 그 사이에 부른 도구를 차례대로 보이고, 일하는 중에 적은 말은 차례를 기다렸다가 나간다.
// 대화는 이 화면과 서버의 메모리에만 있다. 사람이 「자주 쓰는 부탁」으로 고른 말만 이 브라우저에 남긴다
import { TOOLS } from '/agents.mjs';
import { COMMANDS } from '/gm.mjs';
import { setupAgents } from './agents-set.js';
import { $, api, btn, h, kept, say } from './dom.js';
import { ENGINE, hue, mate, span, states, team } from './flow.js';
import { nameOf } from './flow-time.js';
import { icon, relabel } from './icons.js';
import { S } from './store.js';

const START = {
  lead: ['지금 마을이 어떤지 알려 줘', '눈 오는 날에 괴물 셋 불러 줘', '성탄절 행사를 미리 보여 줘'],
  event: ['다음 행사를 처음부터 끝까지 보여 줘', '주말에 여는 작은 행사를 하나 짜 줘'],
  balance: ['고객이 남긴 글을 묶어서 알려 줘', '지금 마을의 살림이 넉넉한지 봐 줘'],
  news: ['점검을 알리는 공지를 써 줘', '새 행사를 알리는 공지를 써 줘'],
};
const DOING = {
  look: '마을 보기',
  undo: '되돌리기',
  snap: '마을 찍어 두기',
  event_open: '행사 열기',
  event_step: '행사 앞당겨 보기',
  event_stop: '행사 멈추기',
  event_save: '행사 고치기',
  event_drop: '행사 빼기',
  news_save: '공지 쓰기',
  news_drop: '공지 빼기',
};
const doing = (e) => DOING[e.name] ?? COMMANDS[e.name?.replace(/^gm_/, '')]?.name ?? TOOLS[e.tool]?.name ?? e.name;
const time = (t) => new Date(t).toTimeString().slice(0, 5);

// ── 글을 읽기 좋게 ── 굵은 글, 목록, 코드만 알아본다. 주소는 누를 수 있게 만들지 않는다
function inline(t) {
  return t
    .split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)
    .filter(Boolean)
    .map((x) =>
      /^\*\*.+\*\*$/.test(x) ? h('strong', {}, x.slice(2, -2)) : /^`.+`$/.test(x) ? h('code', {}, x.slice(1, -1)) : x,
    );
}
export function rich(text) {
  const out = [];
  let list = null,
    code = null;
  for (const l of text.split('\n')) {
    if (/^\s*```/.test(l)) {
      if (code) code = null;
      else out.push((code = h('pre', {})));
      list = null;
      continue;
    }
    if (code) {
      code.append(l + '\n');
      continue;
    }
    const [, no, item] = /^\s*(?:[-*•]|(\d{1,3})[.)])\s+(.+)$/.exec(l) ?? [];
    if (item) {
      const tag = no ? 'OL' : 'UL';
      if (list?.tagName !== tag) out.push((list = h(tag.toLowerCase(), no ? { start: +no } : {})));
      list.append(h('li', {}, inline(item)));
      continue;
    }
    list = null;
    if (!l.trim()) continue;
    const head = /^#{1,4}\s+(.+)$/.exec(l);
    out.push(h('p', {}, head ? h('strong', {}, head[1]) : inline(l)));
  }
  return out;
}

// ── 자주 쓰는 부탁 ──
const FAV = 'asks';
const favs = () => {
  const l = kept((s) => JSON.parse(s.getItem(FAV)));
  return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : [];
};
const star = (t) => {
  const l = favs(),
    has = l.includes(t);
  kept((s) => s.setItem(FAV, JSON.stringify(has ? l.filter((x) => x !== t) : [t, ...l].slice(0, 30))));
  say(has ? '자주 쓰는 부탁에서 뺐다' : '자주 쓰는 부탁에 담았다');
  drawChat();
};

// ── 적는 칸 ──
const grow = () => {
  const e = $('text');
  e.style.height = 'auto';
  e.style.height = Math.min(e.scrollHeight + 2, 200) + 'px';
};
function write(t) {
  const e = $('text');
  e.value = t;
  grow();
  e.focus();
  e.setSelectionRange(t.length, t.length);
}
let waitings = [], // 차례를 기다리는 말 { to, text }
  sending = false,
  missed = false;
async function send(m) {
  sending = true;
  S.at = null; // 새 부탁은 실시간으로 본다
  try {
    await api('/api/say', m);
    return true;
  } catch (x) {
    say(x.message);
    return false;
  } finally {
    sending = false;
  }
}
/** 일이 끝났다. 기다리던 말이 있으면 하나 내보낸다. 앞의 일이 막혔으면 내보내지 않고 적는 칸으로 돌려준다 */
export async function nextSay() {
  if (sending) return void (missed = true);
  if (!waitings.length || S.team.working) return;
  if (S.team.chat.at(-1)?.bad) return giveBack('앞의 일이 막혀 기다리던 말을 적는 칸에 돌려놓았다');
  const m = waitings.shift();
  if (!(await send(m))) waitings.unshift(m);
  after();
}
function after() {
  drawChat();
  if (!missed) return;
  missed = false;
  nextSay();
}
function giveBack(why) {
  if (!waitings.length) return;
  const t = [...waitings.map((m) => m.text), $('text').value.trim()].filter(Boolean).join('\n');
  waitings = [];
  write(t);
  say(why);
  drawChat();
}
async function submit() {
  const t = $('text').value.trim(),
    m = { to: S.to, text: t };
  if (!t || $('sendtext').disabled) return;
  back = -1;
  if (S.team.working || sending) {
    waitings.push(m);
    write('');
    say('앞의 일이 끝나면 보낸다');
    glued = true;
    return drawChat();
  }
  glued = true;
  if (await send(m)) write('');
  after();
}

// ── 고르는 목록: @로 받는 이, /로 자주 쓰는 부탁 ──
let menu = [],
  spot = 0;
const shutMenu = () => {
  menu = [];
  $('cmenu').hidden = true;
  $('cfav').setAttribute('aria-expanded', 'false');
};
function showMenu(l) {
  menu = l;
  spot = 0;
  $('cmenu').hidden = !l.length;
  $('cfav').setAttribute('aria-expanded', String(l.some((x) => x.ask)));
  drawMenu();
}
function drawMenu() {
  $('cmenu').replaceChildren(
    ...menu.map((x, i) =>
      h(
        'div',
        { class: 'pickrow' },
        h(
          'button',
          { type: 'button', role: 'option', 'aria-selected': String(i === spot), onclick: () => choose(i) },
          icon(x.pic),
          h('span', {}, x.name),
          x.more ? h('small', {}, x.more) : null,
        ),
        x.mine
          ? h(
              'button',
              {
                type: 'button',
                class: 'bare',
                'aria-label': `「${x.name}」 빼기`,
                onclick: () => (star(x.name), asks('')),
              },
              icon('x'),
            )
          : null,
      ),
    ),
  );
  $('cmenu').querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}
function choose(i) {
  const x = menu[i];
  shutMenu();
  x.go();
}
const mates = (q) =>
  showMenu(
    team()
      .filter((a) => a.name.includes(q))
      .map((a) => ({
        pic: 'bot',
        name: a.name,
        more: a.job,
        go: () => {
          pickTo(a.id);
          write($('text').value.replace(/^@\S*\s?/, ''));
        },
      })),
  );
function asks(q) {
  const mine = favs(),
    l = [...mine, ...(START[S.to] ?? START.lead).filter((t) => !mine.includes(t))];
  showMenu(
    l
      .filter((t) => t.includes(q))
      .map((t) => ({
        ask: true,
        pic: mine.includes(t) ? 'star' : 'sparkles',
        name: t,
        mine: mine.includes(t),
        go: () => write(t),
      })),
  );
}
let pickTo = () => {},
  back = -1, // ↑로 되짚은 자리
  glued = true, // 맨 아래를 보고 있는가
  seen = 0,
  top = 0, // 마지막으로 본 자리
  hunt = '';

// ── 나눈 말 ──
const copy = async (t) => {
  try {
    await navigator.clipboard.writeText(t);
    say('베꼈다');
  } catch {
    say('베끼지 못했다. 글을 끌어서 고른 뒤 Ctrl+C를 누른다');
  }
};
async function keepKnow(m) {
  const line = m.text.split('\n').find((x) => x.trim()) ?? '',
    para = (t) => ({ type: 'paragraph', content: t });
  try {
    await api('/api/know/save', {
      title:
        line
          .replace(/[#*`]/g, '')
          .replace(/[\0-\x1f]/g, ' ')
          .trim()
          .slice(0, 40) || '대화에서 남긴 글',
      group: '대화',
      pin: false,
      blocks: m.text
        .split('\n')
        .filter((x) => x.trim())
        .map(para),
      text: m.text,
    });
    say('「지식」에 남겼다. 갈래는 「대화」이다');
  } catch (e) {
    say(e.message);
  }
}
const act = (pic, name, f, on) =>
  h(
    'button',
    {
      type: 'button',
      class: 'bare',
      title: name,
      'aria-label': name,
      ...(on === undefined ? {} : { 'aria-pressed': String(on) }),
      onclick: f,
    },
    icon(pic),
  );
function bubble(m, first) {
  if (m.cut) return h('p', { class: 'cut' }, h('span', {}, '여기부터 새 대화. 담당은 앞의 말을 모른다'));
  const mine = m.from === 'person';
  return h(
    'div',
    { class: `msg1 ${mine ? 'me' : m.to ? 'pass' : ''} ${m.bad ? 'bad' : ''}`, style: `--hue:${hue(m.from)}` },
    mine || !first
      ? null
      : h('b', {}, m.to ? `${nameOf(m.from)} → ${nameOf(m.to)}` : nameOf(m.from), h('time', {}, time(m.at))),
    h('div', { class: 'text' }, mine ? m.text : rich(m.text)),
    h(
      'div',
      { class: 'acts' },
      mine ? h('small', {}, `${nameOf(m.to)}에게 ${time(m.at)}`) : null,
      act('copy', '베끼기', () => copy(m.text)),
      mine
        ? [
            act('pencil', '고쳐서 다시 보내기', () => {
              if (mate(m.to)) pickTo(m.to);
              write(m.text);
            }),
            act('star', '자주 쓰는 부탁', () => star(m.text), favs().includes(m.text)),
          ]
        : m.bad || m.to
          ? null
          : act('book-open', '지식에 남기기', () => keepKnow(m)),
    ),
  );
}
/** 이어서 부른 도구는 한 줄로 묶고, 펴면 하나씩 본다 */
function steps(l, open) {
  const bad = l.filter((x) => x.back && !x.back.ok).length,
    wait = l.some((x) => !x.back);
  const d = h(
    'details',
    { class: `steps ${bad ? 'bad' : ''}` },
    h(
      'summary',
      {},
      icon(wait ? 'loader' : bad ? 'circle-x' : 'circle-check'),
      h(
        'span',
        {},
        [...new Set(l.map((x) => doing(x.call)))].join(', ') + (l.length > 1 ? ` (${l.length}번)` : ''),
        bad ? `. ${bad}번 못 했다` : '',
      ),
    ),
    l.map((x) =>
      h(
        'div',
        { class: 'step1' },
        h('b', {}, doing(x.call), x.back ? h('time', {}, span(x.back.ms)) : null),
        x.call.args && x.call.args !== '{}' ? h('code', {}, x.call.args) : null,
        x.back ? h('p', { class: x.back.ok ? '' : 'bad' }, x.back.text) : null,
      ),
    ),
  );
  d.open = !!open;
  return d;
}
/** 말과 도구를 때의 차례로 늘어놓는다. sig가 같으면 화면의 것을 그대로 둔다 */
function rows() {
  const l = [],
    backs = new Map(S.team.events.filter((e) => e.type === 'back').map((e) => [e.call, e])),
    all = [
      ...S.team.chat.map((m, i) => ({ at: m.at, i, m })),
      ...S.team.events
        .filter((e) => e.type === 'call' && e.tool !== 'hand_over')
        .map((call, i) => ({ at: call.at, i, call })),
    ].sort((a, b) => a.at - b.at || (a.m ? 0 : 1) - (b.m ? 0 : 1) || a.i - b.i);
  const since = S.team.chat[0]?.at ?? 0;
  let last = null;
  for (const { m, call } of all) {
    if (m) {
      const first = !(last && last.from === m.from && last.run === m.run && !m.to);
      l.push({
        key: `m${m.id}`,
        sig: `${first}|${favs().includes(m.text)}`,
        text: m.text,
        make: () => bubble(m, first),
      });
      last = m;
    } else if (call.at >= since) {
      const x = { call, back: backs.get(call.call) },
        p = l.at(-1);
      if (p?.run === call.run) p.steps.push(x);
      else l.push({ key: `c${call.call}`, run: call.run, steps: [x], text: '' });
    }
  }
  for (const r of l)
    if (r.steps) {
      r.sig = r.steps.map((x) => (x.back ? (x.back.ok ? 1 : 0) : 2)).join('');
      r.make = (was) => steps(r.steps, was?.open);
    }
  return l;
}
function live() {
  const st = states();
  return Object.entries(S.team.working ? st : {})
    .filter(([, s]) => s.state === 'working')
    .map(([id, s]) => {
      const x = S.live[id];
      return h(
        'div',
        { class: 'msg1 live', style: `--hue:${hue(id)}` },
        h('b', {}, nameOf(id), h('time', {}, span(Date.now() - s.since))),
        x?.text
          ? h('div', { class: 'text' }, rich(x.text))
          : h(
              'p',
              { class: 'busy' },
              icon('loader'),
              s.tool === 'hand_over'
                ? '다른 담당의 답을 기다린다'
                : s.doing
                  ? `${doing({ name: s.doing, tool: s.tool })} 하는 중`
                  : '생각하는 중',
            ),
      );
    });
}
const shown = new Map();
const down = () => {
  $('talk').scrollTop = 1e6;
  top = $('talk').scrollTop;
};
/** 사람이 위로 올렸는지 본다. 그 신호보다 새 말이 먼저 그려져도 맨 아래로 끌고 가지 않게, 그리기 전에도 부른다 */
function look() {
  const t = $('talk');
  if (t.scrollHeight - t.scrollTop - t.clientHeight < 40) glued = true;
  else if (t.scrollTop < top) glued = false;
  top = t.scrollTop;
}
export function drawChat() {
  look();
  const a = mate(S.to),
    e = a && S.team.engines?.[a.engine],
    sick = e && !e.version,
    talk = $('talk');
  if (!a) return;
  const l = rows(),
    find = hunt.trim().toLowerCase(),
    nodes = l.map((r) => {
      const was = shown.get(r.key);
      if (was?.sig === r.sig) return was.e;
      const x = { sig: r.sig, e: r.make(was?.e) };
      shown.set(r.key, x);
      return x.e;
    });
  l.forEach((r, i) => (nodes[i].hidden = !!find && !r.text.toLowerCase().includes(find)));
  for (const k of shown.keys()) if (!l.some((r) => r.key === k)) shown.delete(k);
  const more = [];
  if (sick)
    more.push(
      h(
        'div',
        { class: 'box', id: 'noengine' },
        h('p', {}, `이 컴퓨터에서 ${ENGINE[a.engine]}를 찾지 못했다. 깔고 로그인하면 이야기할 수 있다.`),
        btn('에이전트 설정', () => setupAgents()),
      ),
    );
  else if (!l.length)
    more.push(
      h(
        'div',
        { class: 'starts' },
        [...favs(), ...(START[S.to] ?? START.lead)]
          .slice(0, 5)
          .map((t) => h('button', { type: 'button', onclick: () => write(t) }, t)),
      ),
    );
  if (find && nodes.length && nodes.every((x) => x.hidden))
    more.push(h('p', { class: 'dim' }, '그 말이 든 대화가 없다'));
  // 그대로인 말은 건드리지 않는다. 고르던 글과 누르던 단추가 살아 있다
  const alive = new Set(nodes);
  for (const x of [...talk.children]) if (x.dataset.now === undefined && !alive.has(x)) x.remove();
  nodes.forEach((x, i) => talk.children[i] !== x && talk.insertBefore(x, talk.children[i] ?? null));
  const sig = JSON.stringify([sick, l.length, S.to, favs(), !!more.length, find]),
    now = live();
  for (const x of [...talk.children].slice(nodes.length))
    if (x.dataset.now === 'live' || x.dataset.now !== sig || x.dataset.now === undefined) x.remove();
  if (talk.children.length === nodes.length) {
    for (const x of more) x.dataset.now = sig;
    talk.append(...more);
  }
  for (const x of now) x.dataset.now = 'live';
  talk.append(...now);
  if (glued) {
    down();
    seen = l.length;
  }
  $('cdown').hidden = glued;
  relabel($('cdown'), 'arrow-down', l.length > seen ? `새 말 ${l.length - seen}` : '맨 아래로');
  const key = JSON.stringify(waitings);
  if ($('cwait').dataset.key !== key) {
    $('cwait').dataset.key = key;
    $('cwait').replaceChildren(
      ...waitings.map((m, i) =>
        h(
          'li',
          {},
          icon('clock'),
          h('span', {}, `${nameOf(m.to)}: ${m.text}`),
          act('pencil', '적는 칸으로 가져오기', () => {
            waitings.splice(i, 1);
            pickTo(m.to);
            write(m.text);
          }),
          act('x', '빼기', () => {
            waitings.splice(i, 1);
            drawChat();
          }),
        ),
      ),
    );
  }
  const names = JSON.stringify(team().map((a) => [a.id, a.name]));
  if ($('to').dataset.key !== names) {
    $('to').dataset.key = names;
    $('to').replaceChildren(...team().map((a) => h('option', { value: a.id }, a.name)));
  }
  $('to').value = S.to;
  $('stop').hidden = !S.team.working;
  $('cnew').disabled = S.team.working || !S.team.chat.length || !!S.team.chat.at(-1)?.cut;
  relabel($('sendtext'), S.team.working ? 'clock' : 'send', S.team.working ? '다음에' : '보내기');
  $('sendtext').title = S.team.working ? '앞의 일이 끝나면 보낸다 (Enter)' : 'Enter로 보내고 Shift+Enter로 줄을 바꾼다';
  $('sendtext').disabled = !!sick;
}

// ── 크기 ── 위 가장자리를 끌어 높이를 바꾸고, 「크게」는 판 전체를 대화에 쓴다
const TALL = 'talk';
let tall = +kept((l) => l.getItem(TALL)) || 0,
  big = kept((l) => l.getItem('talkbig')) === '1';
function size(keep) {
  const most = Math.max(180, $('dock').clientHeight - 120);
  $('chat').classList.toggle('set', !!tall);
  $('chat').style.setProperty('--talk', Math.max(180, Math.min(most, tall)) + 'px');
  document.body.classList.toggle('talkbig', big);
  relabel($('cbig'), big ? 'minimize-2' : 'maximize-2', big ? '위의 판과 나누어 보기' : '대화를 크게 보기', true);
  if (!keep) return;
  kept((l) => (tall ? l.setItem(TALL, Math.round(tall)) : l.removeItem(TALL)));
  kept((l) => (big ? l.setItem('talkbig', '1') : l.removeItem('talkbig')));
}
function bar() {
  let from = null;
  const now = () => $('chat').offsetHeight,
    to = (v, keep) => {
      tall = v && Math.max(180, Math.min($('dock').clientHeight - 120, v));
      size(keep);
      drawChat();
    },
    b = h('div', {
      class: 'ctall',
      role: 'separator',
      tabindex: '0',
      title: '끌어서 높이 바꾸기. 두 번 누르면 처음 높이',
      'aria-orientation': 'horizontal',
      'aria-label': '대화의 높이. 위와 아래 화살표로 바꾼다',
      onpointerdown: (e) => {
        if (e.button) return;
        b.setPointerCapture(e.pointerId);
        from = e.clientY + now();
        e.preventDefault();
        b.focus({ preventScroll: true });
      },
      onpointermove: (e) => from !== null && to(from - e.clientY),
      ondblclick: () => to(0, true),
      onkeydown: (e) => {
        const d = { ArrowUp: 24, ArrowDown: -24 }[e.key];
        if (e.key === 'Home') to(0, true);
        else if (d) to(now() + d, true);
        else return;
        e.preventDefault();
      },
    });
  for (const t of ['pointerup', 'pointercancel'])
    b.addEventListener(t, () => {
      if (from === null) return;
      from = null;
      size(true);
    });
  $('chat').prepend(b);
}

export function startChat(pick) {
  pickTo = pick;
  bar();
  size();
  addEventListener('resize', () => size());
  relabel($('stop'), 'square', '멈추기');
  relabel($('cseek'), 'search', '대화에서 찾기', true);
  relabel($('cnew'), 'plus', '새 대화', true);
  relabel($('cfav'), 'star', '자주 쓰는 부탁', true);
  $('text').placeholder = '시험 마을에서 볼 것을 말한다. @ 받는 이, / 자주 쓰는 부탁';
  $('to').onchange = () => pick($('to').value);
  $('form').onsubmit = (e) => {
    e.preventDefault();
    submit();
  };
  $('text').oninput = () => {
    grow();
    back = -1;
    const [, sign, q] = /^([@/])(\S*)$/.exec($('text').value) ?? [];
    if (sign === '@') mates(q);
    else if (sign) asks(q);
    else shutMenu();
  };
  $('text').onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return; // 한글을 짜 맞추는 중의 Enter
    if (menu.length) {
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (d) spot = (spot + d + menu.length) % menu.length;
      if (d) drawMenu();
      else if (e.key === 'Enter' || e.key === 'Tab') choose(spot);
      else if (e.key === 'Escape') shutMenu();
      else return;
      e.stopPropagation();
      return e.preventDefault();
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      return submit();
    }
    // 빈 칸이거나 되짚던 중이면 ↑↓로 앞서 한 말을 꺼낸다
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && (back >= 0 || !$('text').value)) {
      const l = S.team.chat.filter((m) => m.from === 'person' && !m.cut).reverse(),
        n = Math.max(-1, Math.min(l.length - 1, back + (e.key === 'ArrowUp' ? 1 : -1)));
      if (n === back) return;
      e.preventDefault();
      back = n;
      write(l[n]?.text ?? '');
    }
  };
  $('cfav').onclick = () => (menu.length ? shutMenu() : (asks(''), $('text').focus()));
  addEventListener('pointerdown', (e) => {
    if (menu.length && !e.target.closest('#form')) shutMenu();
  });
  $('stop').onclick = async () => {
    giveBack('멈추고, 기다리던 말은 적는 칸에 돌려놓았다');
    await api('/api/stop', {}).catch((e) => say(e.message));
  };
  $('cnew').onclick = () =>
    api('/api/fresh', {}).then(
      () => {
        glued = true;
        say('새 대화를 시작한다');
      },
      (e) => say(e.message),
    );
  $('cbig').onclick = () => {
    big = !big;
    size(true);
    drawChat();
  };
  const closeFind = () => {
    $('cfind').hidden = true;
    $('cfind').value = hunt = '';
    drawChat();
  };
  $('cseek').onclick = () => {
    if (!$('cfind').hidden) return closeFind();
    $('cfind').hidden = false;
    $('cfind').focus();
  };
  $('cfind').oninput = () => {
    hunt = $('cfind').value;
    drawChat();
  };
  $('cfind').onkeydown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    closeFind();
  };
  const t = $('talk');
  // 사람이 위로 올렸을 때만 따라 내려가기를 멈춘다. 칸의 크기가 바뀐 것은 세지 않는다
  new ResizeObserver(() => glued && down()).observe(t);
  t.onscroll = () => {
    const was = glued;
    look();
    if (was !== glued) drawChat();
  };
  $('cdown').onclick = () => {
    glued = true;
    drawChat();
  };
}
