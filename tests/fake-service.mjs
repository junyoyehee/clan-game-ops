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
    })),
    gifts = [],
    calls = [],
    st = { homes, gifts, calls, down: '', off: false };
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
          .slice(0, 20),
      );
    }
    if (path === 'gifts') {
      if (st.off) return give(503, null);
      if (st.down === 'before') return r.destroy();
      const { until, ...doc } = m;
      if (gifts.some((g) => g.doc.id === doc.id)) return give(409, null);
      if (!doc.to.all && !homes.some((h) => h.id === doc.to.id)) return give(409, null);
      gifts.push({
        seq: gifts.length + 1,
        doc,
        actor: '지은 운영자',
        created: Date.now(),
        deadline: until ? Date.parse(until + 'T00:00:00Z') + 15 * 3600000 : null,
        revoked: null,
        revoked_by: null,
        received: 0,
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
        gifts.filter((g) => g.doc.to.all || g.doc.to.id === who).map((g) => ({ ...g, took: null })),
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
