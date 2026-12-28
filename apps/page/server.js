// 서버 없이 여는 GM 판. 서버가 하던 일 가운데 시험 마을의 것만 이 화면 안에서 한다. 대화와 이슈 보내기는 없고, 넘길 글을 복사한다.
// 작업대(studio.js)는 그대로 쓰고, 그것이 부르는 /api 만 여기서 받는다.
import { openGm } from './village.js';
import { Refused } from './refused.js';
import { openDraft } from './draft.js';
import { makeCatalog } from './make.js';
import { learnWeather } from './gm.js';
import { draftIssue } from './issue.js';
import { TAG } from './protocol.js';
import { openStats, StatsError } from './stats.js';
import { practice } from './practice.js';
import { marksOf } from './marks.js';
import { SEED } from './seed.js';
const ears = new Set(),
  tell = (type, x) => ears.forEach((e) => e.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(x) })));
globalThis.EventSource = class extends EventTarget {
  constructor() {
    super();
    ears.add(this);
    setTimeout(() =>
      this.dispatchEvent(
        new MessageEvent('whole', {
          data: JSON.stringify({ gm: gm.state(), team: [], chat: [], events: [], engine: null, working: false }),
        }),
      ),
    );
  }
};
// 이 화면은 게임을 다시 지을 수 없으므로, 켜져 있는 게임에 바로 넣을 수 있는 값만 보여 준다
const cat = makeCatalog(SEED, undefined, (v) => v.live),
  text = { ...SEED.more, 'data/tuning.js': SEED.tuning, 'data/sky.js': SEED.sky },
  draft = await openDraft({ ref: SEED.ref, commit: SEED.commit, source: async (f) => text[f] }, 'ops-draft', cat);
learnWeather(cat.weather);
const gm = await openGm(
  () => ({ save: { ...structuredClone(SEED.save), savedAt: Date.now() }, off: 0, wx: null }),
  SEED.commit,
  'ops-village',
  {
    events: cat.events,
    send: (m) => {
      tell('game', m);
      return true;
    },
  },
);
// 이 페이지는 진짜 게임에 닿지 않으므로 지표는 늘 연습용이다
const stats = openStats({
  linked: () => ({ on: false, why: '이 페이지는 진짜 게임에 잇지 않는다' }),
  practice,
  names: () => gm.homes() ?? {},
  marks: (from, to) => marksOf(from, to, { news: SEED.played.news, events: cat.events ?? [] }),
});
const BACK = -1; // 게임이 다시 뜰 때 놀던 마을을 돌려주는 말의 번호
const HERE = { game: 'null', page: 'game.html', weather: cat.weather };
async function serve(path, m) {
  if (path === '/api/state') return { ...draft.state(), ...HERE };
  if (path === '/api/version')
    return { v: SEED.versions[0].v, list: SEED.versions, page: true, game: { ...SEED.played, next: null, open: null } };
  if (path === '/api/stats') return stats.view(m ?? {});
  if (path === '/api/help') return SEED.help ?? {};
  if (path === '/api/command') return { ...(await draft.run(m)), ...HERE };
  if (path === '/api/issue' && !m) {
    const rows = draft.rows();
    if (!rows.length) throw new Refused('바뀐 값이 없다');
    return draftIssue({
      repo: SEED.repo,
      ref: SEED.ref,
      commit: SEED.commit,
      rows,
      diff: await draft.diff(),
      built: false,
    });
  }
  if (path === '/api/gm') {
    try {
      return await gm.run(m);
    } finally {
      tell('gm', gm.state());
    }
  }
  if (path === '/api/game') {
    if (m.n === BACK) {
      if (m.type === 'did') gm.heard({ type: 'kept', world: m.after, look: m.look });
      tell('gm', gm.state());
      return {};
    }
    gm.heard(m);
    if (m.type === 'ready') tell('game', { tag: TAG, type: 'load', n: BACK, world: gm.world() });
    if (m.type !== 'did' && m.type !== 'no') tell('gm', gm.state());
    return {};
  }
  throw new Refused('이 화면에서는 할 수 없다');
}
const net = globalThis.fetch;
globalThis.fetch = async (path, o) => {
  if (typeof path !== 'string' || !path.startsWith('/api/')) return net(path, o);
  try {
    return Response.json(await serve(path, o?.body ? JSON.parse(o.body) : undefined));
  } catch (e) {
    const soft = e instanceof Refused || e instanceof StatsError;
    if (!soft) console.error(e);
    return Response.json({ why: soft ? e.message : '화면에서 잘못되었다' }, { status: 400 });
  }
};
await import('./ui/studio.js');
