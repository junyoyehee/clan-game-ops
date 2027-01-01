// 선물. 무엇을 보낼 수 있는지 게임의 자료에서 뽑고, 시험 마을의 살림과 우편함에 넣는다. gm.js 뒤에 끼워진다.
// 다 들어갈 자리가 없으면 조금도 넣지 않고 까닭을 말한다. 넘친 것이 조용히 사라지지 않게 하려는 것이다.
const PETS = () => [...MONSTERS, ...RARES, ...LOCALS],
  byId3 = (l, id) => l.find((x) => String(x.id) === String(id)),
  LV3 = [1, 2, 3].map((n) => ({ id: n, name: `${n}단계` })),
  ELS = () => ELEMS.map((e, i) => ({ id: i, name: e.name }));
const landName = (id) => mapInfo(id)?.name ?? '',
  CAPS = {
    meds: () => TUNING.medCap,
    iron: () => TUNING.ironCap,
    faith: () => TUNING.faithCap,
    bond: () => 100,
    tonic: () => CRAFT.tonics,
  };
const room = (name, have, n, cap) => {
  if (have + n > cap)
    deny(`${josa(name, '은', '는')} ${cap}까지 둔다. 지금 ${Math.floor(have)}이라 ${n}이 다 들어가지 않는다`);
};
const known = (k) =>
  openKnow(S).some((x) => x.id === k) ||
  deny(`이 마을은 아직 ${josa(kname(k), '을', '를')} 알 때가 아니다. 시대가 더 열린 뒤에 보낸다`);
const gear = (k) => ({
  items: () =>
    kindsOf(k).map((x) => ({
      id: x.id,
      name: x.name,
      note: [x.say, x.big ? '거인만 쓴다' : '', x.land ? landName(x.land) : ''].filter(Boolean).join('. '),
    })),
  put: (x, name) => {
    room('옷궤', chestOf(S).length, x.n, CRAFT.chest);
    for (let i = 0; i < x.n; i++) {
      S.gid = (S.gid | 0) + 1;
      S.chest = [...chestOf(S), { id: S.gid, k, e: x.el, n: x.lv, s: +x.id, ...(k === 'cloth' ? { c: x.dye } : {}) }];
    }
  },
});
const GIFTS = {
  goods: {
    name: '살림',
    most: 500,
    items: () => [
      ...Object.entries(YARD.goods).map(([id, [name]]) => ({ id, name })),
      { id: 'tonic', name: '탕약' },
      { id: 'faith', name: '믿음' },
      { id: 'bond', name: '결속' },
    ],
    put: (x, name) => {
      room(name, S[x.id] ?? 0, x.n, CAPS[x.id]?.() ?? 9999);
      S[x.id] = (S[x.id] ?? 0) + x.n;
    },
  },
  cloth: {
    name: '옷',
    most: 10,
    pick: () => ({ el: ELS(), lv: LV3, dye: CLOTHES.dyes.map(([name], id) => ({ id, name })) }),
    ...gear('cloth'),
  },
  arm: { name: '무기', most: 10, pick: () => ({ el: ELS(), lv: LV3 }), ...gear('arm') },
  land: {
    name: '지역 맵',
    most: 1,
    items: () => MAPS.list.map((m) => ({ id: m.id, name: m.name, note: m.say })),
    put: (x, name, g) => {
      const no = `${g.no}-${x.id}`;
      if (!takeMap(S, x.id, g.from, no)) deny(`풀지 않은 보자기는 ${MAPS.gift.box}개까지 둔다. 먼저 푼다`);
      post(S, {
        id: no,
        from: '',
        tribe: g.from,
        type: 'land',
        text: `${name} 맵을 보자기에 싸서 보냈다. 풀어서 펼쳐 보자.`,
        at: Date.now(),
      });
    },
  },
  deco: {
    name: '꾸미기',
    most: 5,
    items: () =>
      DECO.list.map((x) => ({ id: x.k, name: x.name, note: x.land ? `${landName(x.land)} 맵이 있어야 한다` : '' })),
    put: (x, name) => {
      const n = DECO.list.findIndex((q) => q.k === x.id),
        q = DECO.list[n];
      if (q.land && !ownsMap(S, q.land))
        deny(`${josa(name, '은', '는')} ${landName(q.land)} 맵이 있어야 놓는다. 맵을 보내고 보자기를 푼 뒤에 보낸다`);
      room('이 땅의 꾸미기', decoOf(S).length, x.n, decoCap(S));
      for (let i = 0; i < x.n; i++) {
        // 게임에 보관함이 없어 빈자리에 바로 놓는다. 다른 것에서 가장 먼 자리를 고른다
        const l = decoOf(S),
          spots = [140, 260, 380, 500, 620, 740, 860].flatMap((u) => [300, 420, 540, 660, 780].map((v) => [u, v])),
          far = ([u, v]) => Math.min(9999, ...l.map((d) => Math.hypot(d[1] - u, d[2] - v))),
          [u, v] = spots.reduce((a, b) => (far(b) > far(a) ? b : a));
        S.lands ??= { have: [], on: '', at: null, love: {} };
        S.lands.deco = { ...(S.lands.deco ?? {}), [decoLand(S)]: [...l, [n, u, v, 0]] };
      }
    },
  },
  pet: {
    name: '짐승',
    most: 1,
    pick: () => ({ lv: PEN.love.map((_, i) => ({ id: i + 1, name: `정 ${i + 1}단계` })) }),
    items: () => PETS().map((m) => ({ id: m.id, name: m.name, note: m.land ? landName(m.land) : '' })),
    put: (x, name) => {
      room('우리의 짐승', pensOf(S).length, 1, penCap(S));
      const b = tameBeast(S, x.id);
      if (!b) deny('지금은 짐승을 맞을 수 없다');
      b.n = PEN.love[x.lv - 1];
    },
  },
  shard: {
    name: '별 조각',
    most: 9,
    items: () => KNOW.map((k) => ({ id: k.id, name: k.name, note: k.use })),
    put: (x) => {
      known(x.id);
      S.shards = { ...(S.shards ?? {}), [x.id]: (S.shards?.[x.id] ?? 0) + x.n };
    },
  },
  book: {
    name: '뼈에 새긴 글',
    most: 1,
    items: () =>
      KNOW.filter((k) => k.id !== 'script').map((k) => ({
        id: k.id,
        name: k.name,
        note: '글을 아는 사람이 있으면 읽고 배운다',
      })),
    put: (x, name) => {
      known(x.id);
      if (books(S).includes(x.id)) deny(`${name}의 글은 이미 있다`);
      S.books = [...books(S), x.id];
    },
  },
  mentor: {
    name: '손님 스승',
    most: 1,
    items: () => KNOW.map((k) => ({ id: k.id, name: k.name, note: k.use })),
    put: (x, name, g) => {
      if (S.guest) deny('이미 손님 스승이 와 있다. 돌아간 뒤에 보낸다');
      if (!hostMentor(S, { k: x.id, name: '떠돌이 스승', sex: 'F', age: 44, tribe: g.from }))
        deny(`이 마을은 아직 ${josa(name, '을', '를')} 배울 시대가 아니다`);
    },
  },
  giant: {
    name: '거인 손님',
    most: 1,
    items: () => GIANTS.map((x, i) => ({ id: String(i + 1), name: x.name ?? `거인 ${i + 1}` })),
    put: (x, name, g) => {
      if (!hostGiant(S, { name: '큰손님', sex: 'M', age: 30, gk: +x.id, tribe: g.from }))
        deny('이미 거인 손님이 와 있다. 돌아간 뒤에 보낸다');
    },
  },
};
// 게임이 스스로 선물을 받는 판이면 게임의 목록과 규칙을 그대로 쓴다. 위의 것은 그보다 옛 게임에서만 쓴다
const OWN = typeof giftList === 'function' && typeof takeGift === 'function';
const giftKit = () =>
  OWN
    ? giftList().map((k) => ({
        ...k,
        items: k.items.map((x) => ({ note: '', ...x })),
        // 게임이 닫아 둔 묶음은 고르지 못하게 까닭을 붙인다. 하나라도 닫혀 있으면 게임이 선물을 통째로 받지 않는다
        ...(k.kind === 'land' && typeof OPENED !== 'undefined' && !OPENED.maps
          ? { shut: '게임이 지역 맵을 닫아 두어 지금은 받지 못한다' }
          : {}),
      }))
    : oldKit();
// 받을 마을을 조건으로 고를 때 쓰는 고장과 시대의 이름
const homeKit = () => {
  const l = (f) => {
    try {
      return f();
    } catch {
      return [];
    }
  };
  return {
    // 보자기의 색과 무늬. 고를 수 없는 게임이면 없다
    wraps: typeof giftWraps === 'function' ? l(giftWraps) : null,
    lands: l(() => MAPS.list.map((m) => ({ id: m.id, name: m.name }))),
    eras: l(() => ERAS.map((e, i) => ({ id: i + 1, name: e.name }))),
    // 놀 거리의 이름표 { kinds, list, lands }. 게임이 주기 전에는 없다
    plays: typeof statList === 'function' ? l(statList) : null,
  };
};
// 게임의 자료가 옛 모양이면 그 묶음만 뺀다
const oldKit = () =>
  Object.entries(GIFTS).flatMap(([kind, g]) => {
    try {
      const items = g.items().map((x) => ({ note: '', ...x, id: String(x.id) }));
      return items.length ? [{ kind, name: g.name, most: g.most, items, pick: g.pick?.() ?? null }] : [];
    } catch {
      return [];
    }
  });
GM.gift = ({ gift, no }) => {
  if (OWN) {
    const r = takeGift(S, { v: 1, id: no, ...gift }, Date.now());
    if (!r.ok) deny(r.why.join(' '));
    return;
  }
  const kit = giftKit(),
    said = [],
    from = gift.from;
  if (typeof post !== 'function') deny('이 판의 게임에는 우편함이 없다');
  for (const x of gift.items) {
    const g = byId3(
        kit.map((k) => ({ ...k, id: k.kind })),
        x.kind,
      ),
      it = g && byId3(g.items, x.id);
    if (!it) deny('게임에 없는 선물이다');
    if (x.n > g.most) deny(`${g.name}: 한 번에 ${g.most}까지 보낸다`);
    for (const k of Object.keys(g.pick ?? {})) if (!byId3(g.pick[k], x[k])) deny(`${it.name}: 고르지 않은 것이 있다`);
    GIFTS[x.kind].put(x, it.name, { from, no: `${no}-${said.length}` });
    said.push(g.most === 1 ? it.name : `${it.name} ${x.n}`);
  }
  const text = gift.note ? `${gift.note} (선물: ${said.join(', ')})` : `선물: ${said.join(', ')}`;
  post(S, { id: no, from: '', tribe: from, type: 'gift', text, at: Date.now() });
  say9(`${from}의 선물이 왔다. ${said.join(', ')}`);
};
const say9 = (t) => {
  S.log.push({ turn: S.turn, text: t });
  if (S.log.length > 160) S.log.shift();
};
