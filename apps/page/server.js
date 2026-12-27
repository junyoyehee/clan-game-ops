// 서버 없이 여는 GM 판. 서버가 하던 일 가운데 시험 마을의 것만 이 화면 안에서 한다. 대화와 이슈 보내기는 없다.
// 작업대(studio.js)는 그대로 쓰고, 그것이 부르는 /api 만 여기서 받는다.
import { openGm } from './village.js';
import { Refused } from './refused.js';
import { TAG } from './protocol.js';
import { SEED } from './seed.js';
const ears = new Set(), tell = (type, x) => ears.forEach((e) => e.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(x) })));
const gm = await openGm(() => ({ save: { ...structuredClone(SEED.save), savedAt: Date.now() }, off: 0, wx: null }), SEED.commit, 'ops-village', { send: (m) => { tell('game', m); return true; } });
globalThis.EventSource = class extends EventTarget { constructor() { super(); ears.add(this); setTimeout(() => this.dispatchEvent(new MessageEvent('whole', { data: JSON.stringify({ gm: gm.state(), team: [], chat: [], events: [], engine: null, working: false }) }))); } };
const BACK = -1; // 게임이 다시 뜰 때 놀던 마을을 돌려주는 말의 번호
async function serve(path, m) {
  if (path === '/api/state') return { ref: SEED.ref, commit: SEED.commit, game: 'null', page: 'game.html', values: [], log: [] };
  if (path === '/api/gm') { try { return await gm.run(m); } finally { tell('gm', gm.state()); } }
  if (path === '/api/game') {
    if (m.n === BACK) { if (m.type === 'did') gm.heard({ type: 'kept', world: m.after, look: m.look }); tell('gm', gm.state()); return {}; }
    gm.heard(m); if (m.type === 'ready') tell('game', { tag: TAG, type: 'load', n: BACK, world: gm.world() }); if (m.type !== 'did' && m.type !== 'no') tell('gm', gm.state()); return {};
  }
  throw new Refused('이 화면에서는 할 수 없다');
}
const net = globalThis.fetch;
globalThis.fetch = async (path, o) => {
  if (typeof path !== 'string' || !path.startsWith('/api/')) return net(path, o);
  try { return Response.json(await serve(path, o?.body ? JSON.parse(o.body) : undefined)); } catch (e) { if (!(e instanceof Refused)) console.error(e); return Response.json({ why: e instanceof Refused ? e.message : '화면에서 잘못되었다' }, { status: 400 }); }
};
await import('./studio.js');
