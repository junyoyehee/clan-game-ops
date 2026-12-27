// 게임 안에서 GM 명령을 하는 손. bridge.js 안에 끼워지며 게임의 함수(S, render, save, advance ...)를 그대로 쓴다.
// 게임의 규칙에 이미 있는 길로만 일을 일으킨다. 새 규칙이나 그림을 만들지 않는다.
const clock = globalThis.opsClock,
  natural = weatherOf;
let wx = clock.wx;
weatherOf = (s) => (wx && s.turn === wx.turn ? wx.to : natural(s)); // 묶음 안의 함수라 바꿔 끼우면 그림과 살림이 함께 따른다
// 같은 날씨라도 오는 모습이 여럿이면(흐림, 이슬비) 고른 모습으로 온다. 셈은 바탕 날씨 그대로이다
const dress = typeof skinOf === 'function' ? skinOf : null,
  skins = dress ? SKYSKINS : [];
if (dress)
  skinOf = (k, turn, seed = 0) =>
    wx && turn === wx.turn && seed === S?.seed && k === wx.to ? (wx.skin ?? k) : dress(k, turn, seed);
// 고친 행사와 공지. 맞는지는 게임이 살핀다. 낮과 밤은 막대로 고친 값 위에 자료의 값을 얹는다
const canLive = typeof setLive === 'function',
  lightBase = canLive ? { ...DAYLIGHT } : {};
let live = clock.live;
function putLive(doc) {
  if (!canLive) {
    if (doc) deny('이 판의 게임에는 행사와 공지를 바꾸는 길이 아직 없다');
    return;
  }
  const r = setLive(doc);
  if (!r.ok) deny(r.bad.slice(0, 3).join(' / '));
  live = doc;
  Object.assign(DAYLIGHT, lightBase, doc?.daylight ?? {});
}
const hush = () => {
  newsSeen.rung = Math.max(newsSeen.rung, TOP9());
}; // 이미 본 공지를 다시 축하하지 않는다
const world = () => ({ save: JSON.parse(JSON.stringify(S)), off: clock.off, wx, live, map });
const look = () => ({
  tribe: S.tribe,
  names: {
    village:
      (typeof S.village === 'string' && S.village.trim().slice(0, 12)) ||
      (typeof mapOn === 'function' && mapInfo(mapOn(S))?.name) ||
      '처음의 땅',
    god: S.god,
    tribe: S.tribe,
  },
  turn: S.turn,
  year: year(S),
  season: season(S),
  era: eraOf(S),
  wx: dress ? skyOf(S) : weatherOf(S),
  people: here(S).length,
  now: Date.now(),
  dated: clock.off !== 0,
  ended: !!S.ended,
  cards: S.pending.map((c) => c.kind),
  goods: Object.fromEntries(
    ['food', 'meds', 'bone', 'wood', 'stone', 'iron', 'faith', 'bond'].map((k) => [k, Math.floor(S[k] ?? 0)]),
  ),
  saw: {
    tree: !!document.querySelector('#scene [data-a=xmas]'),
    guest: skyGuest(),
    ...(canLive ? { open: EVENTS.filter((e) => eventOn(e.id)).map((e) => e.id) } : {}),
  },
});
const adults = () => here(S).filter((p) => age(S, p) >= 16 && age(S, p) < 58 && !p.giant);
const deny = (why) => {
  throw new Error(why);
};
// 날짜로 생기는 나무와 손님은 배경을 새로 그려야 보인다. 다른 주인의 마을인 척 한 번 그려 모두 새로 그리게 한다
const redraw = () => {
  festive = 0;
  stage.show(viewOf(S), screenNow(), 'ops');
};
const setDay = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  clock.off = new clock.Real(y, m - 1, d, 12).getTime() - clock.Real.now();
};
const GM = {
  weather({ to }) {
    const x = skins.find((k) => k.id === to);
    if (x && S.turn === 0) deny('첫 계절은 늘 맑다. 한 계절 보낸 뒤에 한다');
    wx = { to: x?.of ?? to, turn: S.turn, ...(x ? { skin: x.id } : {}) };
    if (S.calm === S.turn) S.calm = null;
    if (S.wet === S.turn) delete S.wet;
  },
  light({ to }) {
    if (typeof dayTo !== 'function') deny('이 판의 게임에는 낮과 밤이 없다');
    prefs.light = 'flow';
    dayTo(to);
  },
  guest({ who }) {
    if (!stage.callGuest) deny('이 판의 게임은 하늘 손님을 바로 부르지 못한다');
    if (S.pending.length) deny('묻는 창을 먼저 치운다');
    if (!guestInfo(who)) deny('행사 목록에 이 손님이 오는 행사가 없다');
    if (sheet || tab) {
      sheet = null;
      tab = null;
      render();
    }
    if (!stage.callGuest(who)) deny('앞서 온 하늘 손님이 아직 지나는 중이다. 열 몇 초 뒤에 다시 부른다');
  },
  swim() {
    if (!stage.lookSouth || typeof SWIM !== 'object') deny('이 판의 게임에는 물놀이가 없다');
    if (season(S) === 3) deny('겨울에는 물에 들어가지 않는다');
    if (stage.dark) deny('밤에는 물놀이를 하지 않는다. 낮으로 바꾼 뒤에 한다');
    if (!stage.lookSouth()) deny('지금은 물가로 갈 사람이 없다');
  },
  live({ data, loud }) {
    if (loud) {
      fete?.end(false);
      newsSeen.first = false;
      newsSeen.rung = newsSeen.heard = 0;
    }
    putLive(data);
    if (!loud) hush();
    redraw();
  },
  season({ to }) {
    S.turn += (to - season(S) + 4) % 4;
    S.bornSeen = S.turn;
  },
  step() {
    if (S.pending.length) deny('답하지 않은 카드가 있다. 게임에서 답하거나 치운다');
    advance(S);
    starfall(S);
  },
  date({ day }) {
    setDay(day);
    if (live) putLive(live);
    redraw();
  },
  today() {
    clock.off = 0;
    if (live) putLive(live);
    redraw();
  },
  beast({ kind, n }) {
    if (S.pending.length + n > 8) deny('기다리는 카드가 너무 많다. 먼저 치운다');
    for (let i = 0; i < n; i++) S.pending.push({ kind: 'beast', m: kind });
  },
  teacher() {
    if (S.guest) deny('이미 손님 스승이 와 있다');
    const k = lacking(S)[0] ?? openKnow(S)[0].id;
    if (!hostMentor(S, { k, name: '시험 스승', sex: 'F', age: 44, tribe: '시험 이웃' }))
      deny('지금은 스승을 맞을 수 없다');
  },
  giant() {
    if (!hostGiant(S, { name: '시험 거인', sex: 'M', age: 30, gk: 1 + (S.turn % GIANTS.length), tribe: '시험 이웃' }))
      deny('이미 거인 손님이 와 있다');
  },
  wedding() {
    const l = singles(S);
    let pair = null;
    for (const a of l) {
      const b = l.find((q) => q.id !== a.id && canWed(S, a, q));
      if (b) {
        pair = [a, b];
        break;
      }
    }
    if (pair) wed(S, ...pair);
    else if (l[0]) welcome(S, { sex: l[0].sex === 'F' ? 'M' : 'F', born: l[0].born, from: '시험 이웃' }, l[0]);
    else deny('혼인할 수 있는 사람이 없다');
    S.pending.push({ kind: 'wedding' });
  },
  stars() {
    if ((S.drops ?? []).length >= 5) deny('별 조각이 이미 다섯이다. 게임에서 줍는다');
    starfall(S, true);
  },
  give({ what, n }) {
    const cap = { meds: TUNING.medCap, iron: TUNING.ironCap, faith: TUNING.faithCap, bond: 100 }[what] ?? 9999,
      was = S[what] ?? 0;
    if (was >= cap) deny('이미 가득 찼다');
    S[what] = Math.min(cap, was + n);
  },
  era({ to }) {
    S.era = to;
    const open = KNOW.filter((k) => !k.from || (k.era ?? 1) <= to).map((k) => k.id);
    S.found = KNOW.filter((k) => k.from && open.includes(k.id)).map((k) => k.id);
    S.spark = null;
    for (const p of here(S)) p.skills = p.skills.filter((k) => open.includes(k));
    const l = adults();
    if (l.length)
      S.found.forEach((k, i) => {
        for (let j = 0; j < 4; j++) {
          const p = l[(i * 3 + j) % l.length];
          if (!p.skills.includes(k)) p.skills.push(k);
        }
      });
    ['built', 'dug', 'forge', 'tower', 'ship'].forEach((k, i) => {
      if (to >= i + 2) S[k] ??= { turn: S.turn, q: 1 };
      else delete S[k];
    });
    S.signs = to >= 5 ? [0, 1, 2] : [];
    S.isles = to >= 6 ? (S.isles ?? []) : [];
    if (to >= 4) S.iron = Math.max(S.iron ?? 0, TUNING.ironStart);
    S.pending = S.pending.filter((c) => !['build', 'flood', 'doubt', 'pup'].includes(c.kind));
  },
  crowd({ n }) {
    if (here(S).length + n > 250) deny('모두 250명을 넘을 수 없다');
    for (let i = 0; i < n; i++)
      welcome(S, { sex: i % 2 ? 'M' : 'F', born: S.turn - (17 + ((i * 7) % 35)) * 4, from: '시험 이웃' });
  },
  village({ name }) {
    S.village = name.trim();
  },
  clear() {
    S.pending = [];
  },
};
const free = () => {
  if (!S || askLoad) deny('마을이 아직 열리지 않았다');
  if (busy || visit) deny('놀이나 마실을 마친 뒤에 한다');
  if (S.ended) deny('이 마을은 불이 꺼졌다. 되돌리거나 처음 마을로 연다');
};
function gm(cmd) {
  if (!Object.hasOwn(GM, cmd.type)) deny('다리가 모르는 명령');
  free();
  if (planet.on) shut();
  const before = world();
  try {
    GM[cmd.type](cmd);
  } catch (x) {
    put(before);
    throw x;
  }
  const after = world();
  if (sheet || tab) {
    sheet = null;
    tab = null;
  }
  save(false);
  render();
  return { before, after, look: look() };
}
// 찍어 둔 마을로 바꾼다. 게임이 저장본을 바꿀 때 쓰는 길(resumeSave)을 그대로 쓴다
function put(w) {
  clock.off = w.off;
  wx = w.wx;
  if (w.live || live) {
    putLive(w.live ?? null);
    hush();
  }
  putMap(w.map ?? null);
  resumeSave(JSON.parse(JSON.stringify(w.save)));
  redraw();
  render();
}
function load(w) {
  if (busy) deny('놀이를 마친 뒤에 한다');
  const before = world();
  put(w);
  return { before, after: world(), look: look() };
}
