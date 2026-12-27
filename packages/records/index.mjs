// 운영 기록: 이벤트, 공지, 제안서. 고객의 문의와 자료는 담지 않는다(고객센터의 일이다). 담는 자리(store)는 갈아 끼운다. 지금은 이 컴퓨터의 파일이다.
// 모든 바뀜에 누가 시켰고(person), 어느 담당과 엔진이 했는지(agent, engine) 남긴다.
import { randomUUID } from 'node:crypto';
export class Refused extends Error {}
export class Conflict extends Error {
  constructor(now) {
    super('다른 사람이 먼저 고쳤다. 지금 것을 다시 보고 고친다');
    this.now = now;
  }
}
const no = (why) => {
    throw new Refused(why);
  },
  text = (n) => (x) => typeof x === 'string' && x.length <= n,
  time = (x) => x === null || (typeof x === 'string' && Number.isFinite(Date.parse(x)));
// open: 초안일 때 고칠 수 있는 칸. first/last: 처음과 마지막 상태. 마지막으로 가려면 언제나 사람의 허락이 있어야 한다
export const KINDS = {
  event: {
    open: { title: text(40), start: time, end: time, map: text(40), reward: text(200) },
    last: 'opened',
    needs: ['title', 'start', 'end', 'reward'],
    checks: ['start', 'reward', 'end'],
  },
  notice: { open: { title: text(40), body: text(4000), at: time }, last: 'sent', needs: ['title', 'body', 'at'] },
  proposal: { open: { title: text(80), body: text(20000) }, last: 'handed', needs: ['title', 'body'] },
};
const actorOf = (a) => {
  if (!a || !text(40)(a.person) || !a.person.trim()) no('누가 하는 일인지 고른다');
  return { person: a.person, agent: a.agent ?? null, engine: a.agent ? (a.engine ?? null) : null };
};
const same = (a, b) => (a.agent ?? `person:${a.person}`) === (b.agent ?? `person:${b.person}`);
export function openRecords(store, { now = () => new Date().toISOString(), id = randomUUID, strict = true } = {}) {
  const get = async (key) => (await store.get(key)) ?? no('없는 기록');
  const fields = (kind, data) => {
    const ok = KINDS[kind].open;
    for (const [k, v] of Object.entries(data ?? {}))
      if (!Object.hasOwn(ok, k) || !ok[k](v)) no(`넣을 수 없는 값: ${k}`);
    return { ...data };
  };
  // strict를 끄면(개발 중) 판 견주기, 만든 담당의 점검 막기, 점검과 허락 단계를 건너뛴다. 기록은 그대로 남는다
  // version은 화면이 보고 있던 판. 그 사이에 바뀌었으면 덮어쓰지 않는다
  async function change(key, version, actor, what, edit) {
    const by = actorOf(actor),
      old = await get(key);
    if (!strict) version = old.version;
    if (old.version !== version) throw new Conflict(old);
    const next = structuredClone(old);
    edit(next, by, KINDS[old.kind]);
    next.version++;
    next.log.push({ at: now(), ...by, what });
    if (!(await store.put(next, version))) throw new Conflict(await get(key));
    return next;
  }
  const still = (r, K) => {
    if (r.state === K.last) no('이미 끝난 기록이다');
  };
  return {
    get,
    list: (kind) => store.list(kind),
    async create(kind, data, actor) {
      if (!Object.hasOwn(KINDS, kind)) no('모르는 기록');
      const by = actorOf(actor);
      const r = {
        id: `${kind}-${id()}`,
        kind,
        version: 1,
        state: 'new',
        data: fields(kind, data),
        by,
        checks: {},
        approved: null,
        log: [{ at: now(), ...by, what: '만들기' }],
      };
      if (!(await store.put(r, 0))) no('이미 있는 기록');
      return r;
    },
    // 고치면 앞서 받은 점검과 허락은 사라진다. 본 것과 다른 것이 나가지 않게 한다
    edit: (key, version, data, actor) =>
      change(key, version, actor, '고치기', (r, by, K) => {
        still(r, K);
        Object.assign(r.data, fields(r.kind, data));
        r.state = 'working';
        r.checks = {};
        r.approved = null;
        r.editedBy = by;
      }),
    check: (key, version, name, ok, note, actor) =>
      change(key, version, actor, `점검: ${name}`, (r, by, K) => {
        still(r, K);
        if (!K.checks?.includes(name) || typeof ok !== 'boolean' || !text(300)(note ?? '')) no('모르는 점검');
        if (strict && (same(by, r.by) || (r.editedBy && same(by, r.editedBy)))) no('만든 담당은 스스로 점검할 수 없다');
        r.checks[name] = { ok, note: note ?? '', by };
        r.approved = null;
      }),
    approve: (key, version, actor) =>
      change(key, version, actor, '허락', (r, by, K) => {
        still(r, K);
        if (strict && by.agent) no('허락은 사람만 한다');
        const empty = K.needs.find((k) => !r.data[k]);
        if (empty) no(`비어 있는 칸: ${empty}`);
        if (r.kind === 'event' && Date.parse(r.data.end) <= Date.parse(r.data.start)) no('끝나는 때가 시작보다 빠르다');
        const left = K.checks?.find((c) => !r.checks[c]?.ok);
        if (strict && left) no(`점검이 남았다: ${left}`);
        r.approved = { ...by, version: r.version };
      }),
    // 실제로 내보낸 뒤에 부른다. 내보내는 일 자체는 아직 만들지 않았다
    finish: (key, version, actor) =>
      change(key, version, actor, '끝', (r, by, K) => {
        still(r, K);
        if (strict && !r.approved) no('사람의 허락이 없다');
        r.state = K.last;
      }),
  };
}
// 개발팀에 넘기는 글에 문의 원문이나 이용자의 자료가 섞였으면 까닭을 돌려준다. 거르개일 뿐이므로 사람이 다시 읽는다
export function leaks(out, bodies) {
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(out)) return '전자우편 주소가 들어 있다';
  if (/01\d[-. ]?\d{3,4}[-. ]?\d{4}/.test(out)) return '전화번호가 들어 있다';
  const flat = (s) => s.replace(/\s+/g, ''),
    o = flat(out);
  for (const b of bodies) {
    const t = flat(b),
      n = Math.min(12, t.length);
    for (let i = 0; n >= 4 && i + n <= t.length; i++)
      if (o.includes(t.slice(i, i + n))) return '문의 원문이 그대로 들어 있다';
  }
  return null;
}
