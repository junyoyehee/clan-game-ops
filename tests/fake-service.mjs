// 흉내 서버. 게임 저장소의 운영 약속(찾기, 선물, 이력, 거두기)을 이 컴퓨터 안에서만 흉내 낸다. 이름은 모두 지어낸 것이다
import { createServer } from 'node:http';
export const KEY = 'fake-key-'.repeat(5);
export const id = (n) => n.toString(16).padStart(32, '0');
export async function openFake({ count = 250 } = {}) {
  const homes = Array.from({ length: count }, (_, i) => ({
      id: id(i + 1),
      tribe: i === 0 || i === count - 1 ? '솔방울 부족' : `지은 부족 ${i}`,
      village: `지은 마을 ${i}`,
      god: `지은 신 ${i}`,
      // 조건으로 고를 때 보는 것
      about: { people: i, food: i % 50, giant: i % 10 === 0, idle: i % 30, era: 1 + (i % 3) },
    })),
    gifts = [],
    calls = [],
    st = { homes, gifts, calls, down: '', off: false, rich: false, named: true };
  // 조건에 맞는 마을. rich일 때만 연다. 서버와의 약속은 아직 제안이다
  const fits = (h, c) => {
    const a = h.about;
    if (c.f === 'id') return c.is.includes(h.id);
    if (c.f === 'era') return c.is.includes(a.era);
    if (c.f === 'giant') return a.giant === c.is;
    if (c.f === 'seen') return c.op === 'in' ? a.idle <= c.days : a.idle > c.days;
    if (c.f === 'gift') {
      const g = gifts.find((x) => x.doc.id === c.id),
        on = !!g?.who.includes(h.id),
        got = !!g?.took.has(h.id);
      return c.is === 'got' ? got : c.is === 'left' ? on && !got : !on;
    }
    if (['people', 'food'].includes(c.f)) return a[c.f] >= (c.min ?? 0) && a[c.f] <= (c.max ?? 1e9);
    throw new Error('흉내 내지 않는 조건 ' + c.f);
  };
  const crowd = (r) =>
    homes.filter(
      (h) =>
        r.all.every((c) => fits(h, c)) &&
        (!r.any.length || r.any.some((c) => fits(h, c))) &&
        !r.not.some((c) => fits(h, c)),
    );
  // 한 마을이 받는다. 멈췄거나 거두었거나 아직 나가지 않았으면 받지 못한다
  st.take = (gift, who, at = Date.now()) => {
    const g = gifts.find((x) => x.doc.id === gift);
    if (g.revoked || g.paused || g.starts > at || !g.who.includes(who) || g.took.has(who)) return false;
    g.took.add(who);
    g.received++;
    return true;
  };
  const s = createServer(async (q, r) => {
    let t = '';
    for await (const d of q) t += d;
    const u = new URL(q.url, 'http://x'),
      path = u.pathname.replace('/play/api/admin/', ''),
      m = t ? JSON.parse(t) : null;
    calls.push({ method: q.method, path, m, headers: q.headers });
    const give = (code, x) => {
      r.writeHead(code, { 'content-type': 'application/json' });
      r.end(JSON.stringify(x));
    };
    if (q.method === 'POST' && q.headers.origin !== 'http://' + q.headers.host) return give(403, null);
    if (q.headers.authorization !== `Bearer ${KEY}`) return give(403, null);
    if (path === 'search') {
      const l = homes.filter((h) => h.id > m.after),
        now = l.slice(0, 100);
      return give(200, {
        results: now.filter((h) =>
          (m.by === 'any' ? ['tribe', 'village', 'god'] : [m.by]).some((k) => h[k].includes(m.name)),
        ),
        after: l.length > 100 ? now.at(-1).id : null,
      });
    }
    if (path === 'gifts' && q.method === 'GET') {
      const before = +(u.searchParams.get('before') ?? 1e9);
      return give(
        200,
        gifts
          .filter((g) => g.seq < before)
          .reverse()
          .slice(0, 20)
          .map(({ who, took, ...g }) => (st.rich ? { ...g, targets: who.length } : g)),
      );
    }
    if (path === 'gifts') {
      if (st.off) return give(503, null);
      if (st.down === 'before') return r.destroy();
      const { until, starts, ...doc } = m;
      if (!st.rich && (starts || doc.case || doc.to.audience)) return give(400, null);
      if (gifts.some((g) => g.doc.id === doc.id)) return give(409, null);
      const who = doc.to.all
        ? homes
        : doc.to.audience
          ? crowd(doc.to.audience)
          : homes.filter((h) => h.id === doc.to.id);
      if (doc.to.audience && who.length !== doc.to.expect) return give(409, null);
      if (doc.to.id && !homes.some((h) => h.id === doc.to.id)) return give(409, null);
      gifts.push({
        seq: gifts.length + 1,
        doc,
        actor: '지은 운영자',
        created: Date.now(),
        deadline: until ? Date.parse(until + 'T00:00:00Z') + 15 * 3600000 : null,
        revoked: null,
        revoked_by: null,
        received: 0,
        starts: starts ?? null,
        paused: null,
        // 같은 잘못을 채우는 선물은 한 마을에 하나만 간다
        who: who
          .map((h) => h.id)
          .filter((h) => !doc.case || !gifts.some((g) => g.doc.case === doc.case && !g.revoked && g.who.includes(h))),
        took: new Set(),
      });
      if (st.down === 'after') return r.destroy();
      return give(201, { id: doc.id });
    }
    if (path === 'gifts/revoke') {
      const g = gifts.find((x) => x.doc.id === m.id && !x.revoked);
      if (!g) return give(404, null);
      g.revoked = Date.now();
      return give(200, { id: m.id });
    }
    // 지표에서 뺀 시험 계정
    if (path === 'stats/skip' && st.skip) {
      if (m) m.skip ? st.skip.add(m.player) : st.skip.delete(m.player);
      return give(200, { players: [...st.skip] });
    }
    // 게임 지표. 열지 않았으면 404, stats가 있으면 그것이 답을 만든다
    if (path.startsWith('stats/') && q.method === 'GET') {
      const x = st.stats?.(path.slice(6), Object.fromEntries([...u.searchParams].map(([k, v]) => [k, +v || v])));
      return typeof x === 'number' ? give(x, null) : x ? give(200, x) : give(404, null);
    }
    // 급한 알림. urgent가 있으면 연 것이다. 이력 한 줄의 모양은 아직 제안이다
    if (st.urgent && path === 'call' && q.method === 'GET') {
      const on = st.urgent.find((x) => !x.revoked && x.until > Date.now());
      return give(200, { call: on?.call ?? null, list: st.urgent });
    }
    if (st.urgent && path === 'call') {
      if (st.down === 'before') return r.destroy();
      const { until, ...call } = m;
      if (st.urgent.some((x) => x.call.id === call.id)) return give(409, null);
      for (const x of st.urgent) x.revoked ??= Date.now();
      st.urgent.unshift({ call, until, actor: '지은 운영자', created: Date.now(), revoked: null, revoked_by: null });
      return st.down === 'after' ? r.destroy() : give(201, { id: call.id });
    }
    if (st.urgent && path === 'call/revoke') {
      const x = st.urgent.find((y) => y.call.id === m.id && !y.revoked);
      if (!x) return give(404, null);
      x.revoked = Date.now();
      return give(200, { id: m.id });
    }
    // 낮은 판 막기. wall이 있으면 연 것이다. 이력 한 줄의 모양은 아직 제안이다
    if (st.wall && path === 'lands')
      return st.wall.blind ? give(500, null) : give(200, { now: st.wall.now, list: st.wall.lands });
    if (st.wall && path === 'min' && q.method === 'GET') return give(200, { min: st.wall.min, list: st.wall.list });
    if (st.wall && path === 'min') {
      if (st.down === 'before') return r.destroy();
      if (m.min !== null && m.min > st.wall.now) return give(400, null);
      st.wall.min = m.min;
      st.wall.list.unshift({ min: m.min, actor: '지은 운영자', created: Date.now() });
      return st.down === 'after' ? r.destroy() : give(200, { min: m.min });
    }
    if (path === 'names' && q.method === 'GET') return st.named ? give(200, { ready: true }) : give(404, null);
    if (st.rich && path === 'audience') {
      const l = crowd(m);
      return give(200, { count: l.length, sample: l.slice(0, 5).map(({ about, ...h }) => h) });
    }
    if (st.rich && ['gifts/pause', 'gifts/resume'].includes(path)) {
      const g = gifts.find((x) => x.doc.id === m.id && !x.revoked);
      if (!g) return give(404, null);
      g.paused = path === 'gifts/pause' ? Date.now() : null;
      return give(200, { id: m.id });
    }
    const about = path.match(/^gifts\/([\w-]+)\/reach$/)?.[1];
    if (st.rich && about) {
      const g = gifts.find((x) => x.doc.id === about);
      return g ? give(200, { got: g.took.size, left: g.who.length - g.took.size }) : give(404, null);
    }
    // 마을 보기. 서버와의 약속은 아직 제안이다
    const [, who, what] = path.match(/^village\/([a-f0-9]{32})(?:\/(\w+))?$/) ?? [],
      home = homes.find((h) => h.id === who);
    if (!home || q.method !== 'GET' || !st.save) return give(404, null);
    if (!what)
      return give(200, {
        ...home,
        email: 'someone@example.com',
        rev: 7,
        saved: Date.now() - 60000,
        online: true,
        limits: [{ id: 'r1', level: 'warn', why: '지은 까닭', memo: '지은 메모', by: '지은 운영자', from: Date.now() }],
        save: { ...st.save, authToken: 'abc', memo9: 'someone@example.com' },
      });
    if (what === 'gifts')
      return give(
        200,
        gifts.filter((g) => g.doc.to.all || g.doc.to.id === who).map(({ who: _, ...g }) => ({ ...g, took: null })),
      );
    if (what === 'edits' && st.edits) return give(200, st.edits);
    give(404, null);
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return Object.assign(st, {
    url: `http://127.0.0.1:${s.address().port}`,
    close: () => (s.closeAllConnections(), new Promise((ok) => s.close(ok))),
  });
}
