// 진짜 게임의 운영 창구. 이 컴퓨터의 서버만 부른다. 열쇠는 이 묶음 밖으로 나가지 않는다: 화면, 기록, 오류 글에 넣지 않는다.
// 보내기는 두 걸음이다. ready가 보낼 한 장을 굳혀 보여 주고, 사람이 그것을 눌러야 send가 보낸다. 담당(에이전트)의 도구에는 없다.
import { randomBytes } from 'node:crypto';
import { refuseRule } from '../audience/index.mjs';
import { MODES, STAYS, callDoc, isLand, refuseCall, refuseFloor, wild } from '../calls/index.mjs';
import { bigGift, dayOf, giftDoc, refuseDay, refuseGift, refuseItems } from '../gifts/index.mjs';
export class ServiceError extends Error {}
const no = (t) => {
    throw new ServiceError(t);
  },
  PLAYER = /^[a-f0-9]{32}$/,
  ID = /^[\w-]{1,60}$/,
  PAGES = 300, // 한 번 찾을 때 넘겨 볼 묶음의 끝 (한 묶음에 100곳)
  LATER = 5 * 60000, // 보낸 뒤 이만큼은 흔적 없이 취소할 수 있다
  HOLD = 15 * 60000; // 보기만 하고 둔 것은 이만큼 지나면 다시 본다
// 저장본에 있으면 안 되는 것. 서버가 실수로 실어 보내도 화면에 나오지 않게 한다
const SECRET = /e-?mail|password|token|session|secret|cookie/i,
  MAILISH = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
export function hide(x, depth = 0) {
  if (typeof x === 'string') return x.replace(MAILISH, '(가렸다)');
  if (!x || typeof x !== 'object' || depth > 30) return x && typeof x === 'object' ? null : x;
  if (Array.isArray(x)) return x.map((v) => hide(v, depth + 1));
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, SECRET.test(k) ? '(가렸다)' : hide(v, depth + 1)]));
}
export const LIMIT = { warn: '경고', alone: '함께 놀기 막기', out: '접속 막기', ever: '계속 막기' };
const long = (x) => (typeof x === 'string' ? hide(x.slice(0, 500)) : '');
const str = (x) => (typeof x === 'string' ? x.slice(0, 60) : '');
// 기록에 남은 사람을 알아보게 바꾼다. 계정 번호는 앞 여섯 자리만 화면에 보낸다.
// AI 연결의 확인 번호는 웹 운영실에서 그 연결을 찾아 끊을 때 쓰므로 다 보인다
const byWhom = (x) => {
  const [, kind, no] = /^(web-admin-|AI )(.*)$/s.exec(str(x)) ?? [];
  if (kind) return (kind === 'AI ' ? `AI 연결 ${no}` : `웹 운영실 관리자 ${no.slice(0, 6)}`).trim();
  return x === 'web-owner' ? '웹 운영실' : str(x);
};
/** 환경 변수에서 주소와 열쇠를 꺼내고 지운다. 이 뒤에 켜는 다른 프로그램에는 넘어가지 않는다 */
export function takeKey(env = process.env) {
  const x = { url: env.OPS_SERVICE_URL ?? '', key: env.OPS_KEY ?? '' };
  delete env.OPS_KEY;
  return x;
}
function place({ url, key }) {
  if (!url && !key) return { why: '아직 진짜 게임에 잇지 않았다' };
  if (!url) return { why: '진짜 게임의 주소가 없다' };
  if (!key) return { why: '진짜 게임의 열쇠가 없다' };
  if (!/^[\x21-\x7e]{32,}$/.test(key)) return { why: '열쇠가 짧거나 모양이 다르다. 빈칸 없이 32글자가 넘어야 한다' };
  let u;
  try {
    u = new URL(url);
  } catch {
    return { why: '주소를 읽을 수 없다' };
  }
  const near = ['127.0.0.1', 'localhost'].includes(u.hostname); // 흉내 서버
  if (u.protocol !== 'https:' && !(near && u.protocol === 'http:')) return { why: '주소는 https로 시작해야 한다' };
  return { origin: u.origin, host: u.host, why: '' };
}
export function openService(
  { url = '', key = '' } = {},
  { fetch = globalThis.fetch, now = () => Date.now(), wait = 15000 } = {},
) {
  const { origin, host = '', why } = place({ url, key }),
    seen = new Map(), // 찾아서 본 곳의 이름. 기억에만 두고 파일에 적지 않는다
    crowds = new Map(), // 몇 곳인지 세어 본 조건
    held = new Map(), // 사람의 허락을 기다리는 선물
    waiting = new Map(), // 사람의 허락을 기다리는 급한 알림
    walls = new Map(); // 사람의 허락을 기다리는 막기
  let rich = false, // 진짜 게임이 조건 고르기와 멈추기를 열었는가
    total = null,
    cert = false, // 인증서를 믿지 못해 닿지 못했는가
    named = false; // 이름 등록이 끝나 이용자가 선물을 받을 수 있는가
  const call = async (path, data) => {
    if (why) no(why);
    let r;
    try {
      r = await fetch(origin + '/play/api/admin/' + path, {
        method: data ? 'POST' : 'GET',
        redirect: 'error', // 열쇠가 다른 곳으로 따라가지 않게 한다
        signal: AbortSignal.timeout(wait),
        headers: {
          authorization: `Bearer ${key}`,
          ...(data ? { 'content-type': 'application/json', origin } : {}),
        },
        ...(data ? { body: JSON.stringify(data) } : {}),
      });
      return { code: r.status, x: await r.json().catch(() => null) };
    } catch (e) {
      cert = !r && /CERT|SELF_SIGNED|ISSUER|SIGNATURE/.test(e?.cause?.code ?? '');
      return { code: r?.status ?? 0, x: null };
    }
  };
  const sorry = (code) =>
    no(
      code === 0
        ? cert
          ? '진짜 게임의 인증서를 믿을 수 없다. 백신이나 회사망이 끼어 있을 수 있다. Node를 22.19 이상으로 올리고 다시 켠다'
          : '진짜 게임에 닿지 않는다. 인터넷과 주소를 본다'
        : code === 401 || code === 403
          ? '진짜 게임이 열쇠를 받아 주지 않았다'
          : code === 503
            ? '진짜 게임에서 선물 보내기가 아직 꺼져 있다'
            : code === 404
              ? '진짜 게임이 이 기능을 아직 열지 않았다. 게임이 먼저 나가고 선물은 뒤에 나갈 수 있다'
              : `진짜 게임이 거절했다 (${code})`,
    );
  /** 공개된 게임이 스스로 알리는 판의 지문. 누구나 읽는 것이라 열쇠를 보내지 않는다 */
  async function version() {
    if (!origin) return null;
    try {
      const r = await fetch(origin + '/api/version', { redirect: 'error', signal: AbortSignal.timeout(wait) }),
        v = r.ok ? (await r.json())?.version : null;
      return /^[0-9a-f]{24}$/.test(v) ? v : null;
    } catch {
      return null;
    }
  }
  /** 이름으로 받을 곳을 끝까지 찾는다 */
  async function find({ by, name } = {}) {
    if (
      !['any', 'village', 'god', 'tribe'].includes(by) ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 20
    )
      no('찾을 이름을 적는다 (스무 자까지)');
    const list = [];
    let after = '',
      n = 0;
    for (; n < PAGES; n++) {
      const { code, x } = await call('search', { by, name: name.trim(), after });
      if (code !== 200 || !Array.isArray(x?.results)) sorry(code);
      for (const p of x.results)
        if (PLAYER.test(p?.id)) {
          const one = { id: p.id, tribe: str(p.tribe), village: str(p.village), god: str(p.god) };
          list.push(one);
          seen.delete(one.id);
          seen.set(one.id, one);
        }
      if (x.after === null) break;
      if (!PLAYER.test(x.after) || x.after <= after) no('찾다가 끊겼다. 다시 찾는다');
      after = x.after;
    }
    // 방금 찾은 것은 남기고 오래된 것부터 잊는다
    for (const id of seen.keys()) {
      if (seen.size <= Math.max(5000, list.length)) break;
      seen.delete(id);
    }
    return { list, whole: n < PAGES };
  }
  /** 보낼 한 장을 굳힌다. 아직 나가지 않는다 */
  function ready({ gift, until, fix, hurry } = {}, groups, tried = () => false) {
    if (why) no(why);
    const to = gift?.to,
      all = to?.all === true && Object.keys(to).length === 1,
      crowd = !all && to && Object.keys(to).length === 1 && crowds.get(to.crowd),
      home = !all && !crowd && to && Object.keys(to).length === 1 && seen.get(to.id);
    if (!all && !home && !crowd) no('받을 곳을 찾아서 고른다');
    if (crowd && now() - crowd.at > HOLD) no('센 지 오래되었다. 몇 곳인지 다시 본다');
    if (crowd && !crowd.count) no('조건에 맞는 마을이 없다');
    if (fix !== undefined && !(rich && ID.test(fix ?? ''))) no('바로잡을 선물을 다시 고른다');
    const bad =
      refuseGift({ ...gift, to: { all: true } }) ?? refuseItems(gift.items, groups) ?? refuseDay(until, now());
    if (bad) no(bad);
    if (!home && !tried(gift)) no('여러 마을에 보낼 때는 시험 마을에서 먼저 받아 본다');
    for (const [k, v] of held) if (!v.asked && now() - v.at > HOLD) held.delete(k);
    const id = `ops-${now().toString(36)}-${randomBytes(4).toString('hex')}`,
      doc = {
        ...giftDoc({ ...gift, to: { all: true } }, id),
        to: all ? { all: true } : crowd ? { audience: crowd.rule, expect: crowd.count } : { id: home.id },
        ...(until ? { until } : {}),
        ...(fix ? { case: fix } : {}),
      };
    // 보자기를 고르는 판은 조건 고르기와 함께 나간다. 그 전의 게임은 모르는 칸이 든 선물을 받지 않는다
    if (!rich) delete doc.wrap;
    const big = bigGift(gift.items, groups);
    held.set(id, {
      doc,
      many: !home,
      wait: hurry === true ? 0 : LATER,
      big: big.length > 0,
      at: now(),
      asked: false,
      busy: false,
    });
    return {
      id,
      doc,
      big,
      home: home || null,
      many: !home,
      count: home ? 1 : crowd ? crowd.count : total,
      wait: rich ? (hurry === true ? 0 : LATER) : null,
      host,
    };
  }
  /** 사람이 보고 누른 한 장을 보낸다. 답을 못 받으면 같은 번호로 다시 물으므로 두 번 가지 않는다 */
  async function send({ id, sure } = {}) {
    const t = held.get(id);
    if (!t || (!t.asked && now() - t.at > HOLD)) no('보낼 것을 다시 본다');
    if (t.busy) no('보내는 중이다');
    if (!named && !(await names())) no('아직 보낼 수 없다. 이름 등록이 끝난 뒤에 보낼 수 있다');
    if (t.busy) no('보내는 중이다');
    if ((t.many || t.big) && sure !== true) no('여러 마을에 보내거나 큰 선물이면 한 번 더 묻는다');
    // 나가는 때는 처음 누른 때부터 센다. 다시 눌러도 같은 한 장이다
    if (rich) t.doc.starts ??= now() + t.wait;
    t.busy = t.asked = true;
    try {
      const { code } = await call('gifts', t.doc);
      if (code === 201 || (code === 409 && (await has(id)))) {
        held.delete(id);
        return { id, sent: true };
      }
      // 보냈는지 알 수 없는 답. 굳힌 것을 그대로 두어 같은 번호로 다시 보내게 한다
      if (code === 0 || (code >= 500 && code !== 503))
        return { id, sent: false, why: '답을 받지 못했다. 다시 눌러도 두 번 가지 않는다' };
      held.delete(id);
      if (code === 409)
        no(t.doc.to.expect ? '그 사이에 받을 곳의 수가 달라졌다. 다시 센다' : '받을 곳이 없어졌다. 다시 찾는다');
      if (code === 400) no('진짜 게임이 이 선물을 받지 않는다. 진짜 게임의 판이 이 게임과 다를 수 있다');
      return sorry(code);
    } finally {
      t.busy = false;
    }
  }
  const rows = async (before) => {
    const { code, x } = await call('gifts' + (before ? `?before=${before}` : ''));
    if (code !== 200 || !Array.isArray(x)) sorry(code);
    return x;
  };
  const has = async (id) => {
    let before;
    for (let i = 0; i < 5; i++) {
      const l = await rows(before);
      if (l.some((g) => g.doc?.id === id)) return true;
      if (l.length < 20) return false;
      before = l.at(-1).seq;
    }
    return false;
  };
  // 읽기만 한다. 같은 주소의 POST는 등록을 시작하므로 부르지 않는다. 확인되지 않으면 아직 끝나지 않은 것으로 본다
  const names = async () => {
    const { code, x } = await call('names');
    if (code === 0 || code === 401 || code === 403) sorry(code);
    return (named = code === 200 && x?.ready === true);
  };
  /** 진짜 게임이 조건 고르기를 열었는지, 마을이 모두 몇 곳인지 본다 */
  async function open() {
    const { code, x } = await call('audience', { all: [], any: [], not: [] });
    rich = code === 200 && Number.isSafeInteger(x?.count);
    total = rich ? x.count : null;
    if (code === 0 || code === 401 || code === 403) sorry(code);
    return { rich, total, named: await names() };
  }
  /** 조건에 맞는 곳을 세고 본보기를 본다. 세어 본 조건만 보낼 수 있다 */
  async function crowd({ rule } = {}, kit) {
    const bad = refuseRule(rule, kit);
    if (bad) no(bad);
    const { code, x } = await call('audience', rule);
    if (code === 404) no('진짜 게임이 조건으로 고르기를 아직 열지 않았다');
    if (code !== 200 || !Number.isSafeInteger(x?.count) || x.count < 0) sorry(code);
    const id = randomBytes(6).toString('hex');
    crowds.set(id, { rule: structuredClone(rule), count: x.count, at: now() });
    while (crowds.size > 50) crowds.delete(crowds.keys().next().value);
    const sample = (Array.isArray(x.sample) ? x.sample : [])
      .filter((p) => PLAYER.test(p?.id))
      .slice(0, 5)
      .map((p) => ({ id: p.id, tribe: str(p.tribe), village: str(p.village), god: str(p.god) }));
    return { crowd: id, count: x.count, total, sample };
  }
  /** 받은 곳과 아직 받지 않은 곳의 수 */
  async function reach({ id } = {}) {
    if (!ID.test(id ?? '')) no('선물을 고른다');
    const { code, x } = await call(`gifts/${id}/reach`);
    if (code !== 200 || ![x?.got, x?.left].every(Number.isSafeInteger)) sorry(code);
    return { got: x.got, left: x.left };
  }
  /** 받기를 멈추거나 잇는다 */
  async function hold({ id, on } = {}) {
    if (!ID.test(id ?? '') || typeof on !== 'boolean') no('선물을 고른다');
    const { code } = await call(on ? 'gifts/pause' : 'gifts/resume', { id });
    if (code === 404) no(on ? '멈출 수 없는 선물이다' : '이을 수 없는 선물이다');
    if (code !== 200) sorry(code);
    return { id, on };
  }
  /** 보낸 이력 스무 건 */
  async function history(before) {
    if (before !== undefined && !(Number.isSafeInteger(before) && before > 0)) no('이력을 다시 연다');
    const l = await rows(before);
    return {
      list: l.map(row),
      next: l.length === 20 ? l.at(-1).seq : null,
    };
  }
  const row = (g) => ({
    id: str(g.doc?.id),
    crowd: g.doc?.to?.audience ? (Number.isSafeInteger(g.targets) ? g.targets : (g.doc.to.expect ?? 0)) : null,
    fix: str(g.doc?.case),
    starts: Number.isFinite(g.starts) ? g.starts : null,
    paused: Number.isFinite(g.paused) ? g.paused : null,
    to: g.doc?.to?.all === true || g.doc?.to?.audience ? null : { id: str(g.doc?.to?.id), ...seen.get(g.doc?.to?.id) },
    from: str(g.doc?.from),
    note: str(g.doc?.note),
    items: Array.isArray(g.doc?.items) ? g.doc.items : [],
    by: byWhom(g.actor),
    at: g.created,
    until: g.deadline ? dayOf(g.deadline - 1) : '',
    revoked: g.revoked ?? null,
    got: g.received ?? 0,
  });
  // ── 마을 보기 ── 서버와의 약속은 아직 제안이다. 정해지면 이 묶음만 고친다
  const none = '이 번호의 마을이 없거나, 진짜 게임이 마을 보기를 아직 열지 않았다';
  const player = (id) => (PLAYER.test(id ?? '') ? id : no('마을 번호가 다르다'));
  /** 마을 하나. 아는 칸만 골라 싣는다. 서버가 더 준 것(전자우편, 로그인 자료)은 여기서 버린다 */
  async function village({ id } = {}) {
    const { code, x } = await call('village/' + player(id));
    if (code === 404) no(none);
    if (code !== 200 || !x?.save || typeof x.save !== 'object' || x.id !== id) sorry(code);
    const home = { id, tribe: str(x.tribe), village: str(x.village), god: str(x.god) };
    seen.set(id, home);
    return {
      ...home,
      rev: Number.isSafeInteger(x.rev) ? x.rev : null,
      saved: Number.isFinite(x.saved) ? x.saved : null,
      online: x.online === true,
      limits: (Array.isArray(x.limits) ? x.limits : []).map(limit),
      save: hide(x.save),
    };
  }
  const limit = (l) => ({
    id: str(l?.id),
    level: Object.hasOwn(LIMIT, l?.level) ? l.level : '',
    why: long(l?.why),
    memo: long(l?.memo),
    by: str(l?.by),
    from: Number.isFinite(l?.from) ? l.from : null,
    until: Number.isFinite(l?.until) ? l.until : null,
    lifted: Number.isFinite(l?.lifted) ? l.lifted : null,
  });
  /** 그 마을에 보낸 선물과 고친 이력. 아직 열리지 않은 서버면 까닭을 싣는다 */
  async function past({ id } = {}) {
    player(id);
    const part = async (what, f) => {
      const { code, x } = await call(`village/${id}/${what}`);
      if (code === 404) return { list: [], why: '진짜 게임이 이 이력을 아직 열지 않았다' };
      if (code !== 200 || !Array.isArray(x)) sorry(code);
      return { list: x.map(f), why: '' };
    };
    const [gifts, edits] = await Promise.all([
      part('gifts', (g) => ({ ...row(g), took: Number.isFinite(g.took) ? g.took : null })),
      part('edits', (e) => ({
        id: str(e?.id),
        at: e?.at,
        by: str(e?.by),
        why: long(e?.why),
        memo: long(e?.memo),
        changes: (Array.isArray(e?.changes) ? e.changes : []).map((c) => ({
          path: (Array.isArray(c?.path) ? c.path : []).map(String),
          from: hide(c?.from ?? null),
          to: hide(c?.to ?? null),
        })),
        read: Number.isFinite(e?.read) ? e.read : null,
        answer: ['ok', 'odd'].includes(e?.answer) ? e.answer : '',
      })),
    ]);
    return { gifts, edits };
  }
  /** 게임 지표. 읽기만 한다. 답의 뜻은 packages/stats가 읽는다 */
  const stats = (path) => (/^stats\/[a-z]+(\?[\w=&%-]*)?$/.test(path) ? call(path) : no('모르는 지표이다'));
  /** 지표에서 뺀 시험 계정. 그냥 부르면 보기만 하고, id를 주면 빼거나 다시 센다. 찾아서 본 곳이나 이미 뺀 곳만 고를 수 있다 */
  async function skip({ id, skip: off } = {}) {
    const read = ({ code, x }) => {
      if (code === 404 || (code === 200 && x?.off === true)) no('진짜 게임이 지표를 아직 열지 않았다');
      if (code !== 200 || !Array.isArray(x?.players)) sorry(code);
      return x.players.filter((p) => PLAYER.test(p));
    };
    let l = read(await call('stats/skip'));
    if (id !== undefined) {
      if (typeof off !== 'boolean' || !PLAYER.test(id) || !(seen.has(id) || l.includes(id)))
        no('뺄 곳을 찾아서 고른다');
      if (l.includes(id) !== off) l = read(await call('stats/skip', { player: id, skip: off }));
      if (l.includes(id) !== off) no('진짜 게임에 적히지 않았다. 다시 해 본다');
    }
    return { list: l.map((p) => ({ id: p, home: seen.get(p) ?? null })) };
  }
  // ── 급한 알림 ── 약속은 clan-game #89. 이력 한 줄의 모양은 아직 제안이다
  const callSorry = (code) =>
      no(
        code === 404
          ? '진짜 게임이 급한 알림을 아직 열지 않았다'
          : code === 503
            ? '진짜 게임에서 급한 알림이 꺼져 있다'
            : code === 400
              ? '진짜 게임이 이 알림을 받지 않는다. 진짜 게임의 판이 이 게임과 다를 수 있다'
              : sorry(code),
      ),
    time = (x) => (Number.isFinite(x) ? x : null);
  /** 지금 나가 있는 것과 이력 */
  async function calls() {
    const { code, x } = await call('call');
    if (code !== 200 || !x || typeof x !== 'object') callSorry(code);
    const row = (r) => ({
        id: r.call.id,
        mode: r.call.mode,
        title: long(r.call.title),
        text: long(r.call.text),
        wait: time(r.call.wait),
        old: r.call.old === true,
        at: time(r.created),
        until: time(r.until),
        by: byWhom(r.actor),
        ai: r.call.id.startsWith('ai-') || /^AI /.test(str(r.actor)), // 사람이 아니라 AI 연결이 보냈다
        revoked: time(r.revoked),
      }),
      fine = (c) => ID.test(c?.id ?? '') && Object.hasOwn(MODES, c.mode ?? ''),
      list = (Array.isArray(x.list) ? x.list : [])
        .filter((r) => fine(r?.call))
        .map(row)
        .sort((a, b) => b.at - a.at);
    // 이력을 못 읽어도 나가 있는 것은 보인다. 그래야 거둘 수 있다. 모르는 모양이면 없다고 하지 않고 알린다
    if (x.call && !fine(x.call)) no('진짜 게임에 모르는 모양의 알림이 나가 있다. 운영툴을 새 버전으로 바꾼다');
    const live = x.call ? (list.find((c) => c.id === x.call.id) ?? row({ call: x.call })) : null;
    return { live, list: list.slice(0, 20), why: '' };
  }
  /** 보낼 한 장을 굳힌다. 시험 마을에서 본 것만 된다 */
  async function callReady({ call: c, stay } = {}, seen9 = () => false) {
    if (why) no(why);
    const bad = refuseCall(c);
    if (bad) no(bad);
    if (!Object.hasOwn(STAYS, String(stay))) no('언제까지 띄울지 고른다');
    if (!seen9(c)) no('시험 마을에서 먼저 본다. 글이나 시간을 고쳤으면 다시 본다');
    const { live, list } = await calls(),
      id = `call-${now().toString(36)}-${randomBytes(4).toString('hex')}`,
      doc = callDoc(c, id),
      again =
        c.mode === 'force' ? (list.find((x) => x.mode === 'force' && now() - x.at < 30 * 60000)?.at ?? null) : null;
    for (const [k, v] of waiting) if (!v.asked && now() - v.at > HOLD) waiting.delete(k);
    waiting.set(id, {
      doc,
      stay: +stay,
      until: now() + stay * 60000,
      at: now(),
      live: live?.id ?? null,
      asked: false,
      busy: false,
    });
    return { id, doc, until: now() + stay * 60000, live, again, host };
  }
  /** 사람이 보고 누른 한 장을 보낸다. 답이 끊기면 이력을 보고, 그래도 모르면 같은 번호로 다시 누르게 한다 */
  async function callSend({ id, sure } = {}) {
    const t = waiting.get(id);
    if (!t || (!t.asked && now() - t.at > HOLD)) no('보낼 것을 다시 본다');
    if (t.busy) no('보내는 중이다');
    if (wild(t.doc) && sure !== true) no('모두 새로 열리므로 한 번 더 묻는다');
    t.busy = t.asked = true;
    try {
      // 다른 화면에서 그사이 보낸 알림을 모르고 덮지 않는다
      const cur = (await calls()).live?.id ?? null;
      if (cur && cur !== t.live && cur !== id) {
        waiting.delete(id);
        no('보는 사이에 다른 알림이 나갔다. 다시 본다');
      }
      const { code } = await call('call', { ...t.doc, until: t.until }),
        lost = code === 0 || code === 409 || (code >= 500 && code !== 503);
      if ([200, 201].includes(code) || (lost && (await calls().catch(() => null))?.list.some((c) => c.id === id))) {
        waiting.delete(id);
        return { id, sent: true };
      }
      if (lost && code !== 409) return { id, sent: false, why: '답을 받지 못했다. 다시 눌러도 두 번 가지 않는다' };
      waiting.delete(id);
      if (code === 409) no('다른 알림과 겹쳤다. 다시 본다');
      return callSorry(code);
    } finally {
      t.busy = false;
    }
  }
  async function callRevoke({ id } = {}) {
    if (!ID.test(id ?? '')) no('거둘 알림을 고른다');
    const { code } = await call('call/revoke', { id });
    if (code === 404) no('이미 거두었거나 끝난 알림이다');
    if (code !== 200) callSorry(code);
    return { id };
  }
  // ── 낮은 판 막기 ── 약속은 clan-game #90. 이력 한 줄의 모양은 아직 제안이다
  const floorSorry = (code) =>
    no(
      code === 404
        ? '진짜 게임이 낮은 판 막기를 아직 열지 않았다'
        : code === 400
          ? '진짜 게임이 받지 않는다. 지금 배포된 땅보다 높은지 다시 본다'
          : sorry(code),
    );
  /** 지금 막고 있는 것, 배포된 땅, 켜 둔 화면의 땅별 수, 이력 */
  async function floor() {
    const [a, b] = await Promise.all([call('min'), call('lands')]);
    if (a.code !== 200) floorSorry(a.code);
    // 모르는 모양을 「막지 않는다」로 읽지 않는다
    if (!a.x || !(a.x.min === null || isLand(a.x.min))) no('진짜 게임의 답을 읽지 못했다. 운영툴을 새 버전으로 바꾼다');
    const fine =
      b.code === 200 &&
      isLand(b.x?.now) &&
      Array.isArray(b.x.list) &&
      b.x.list.every((r) => (r?.land === null || isLand(r?.land)) && Number.isInteger(r.n) && r.n >= 0);
    return {
      min: a.x.min,
      // 땅별 수를 못 읽어도 막고 있는 것은 보이고 풀 수 있다
      now: fine ? b.x.now : null,
      lands: fine ? b.x.list.map(({ land, n }) => ({ land, n })).sort((p, q) => (q.land ?? 0) - (p.land ?? 0)) : null,
      why: fine ? '' : '켜 둔 화면의 수를 읽지 못했다. 읽힐 때까지 새로 막을 수 없다',
      list: (Array.isArray(a.x.list) ? a.x.list : [])
        .filter((r) => r?.min === null || isLand(r?.min))
        .map((r) => ({ min: r.min, at: time(r.created), by: byWhom(r.actor) }))
        .sort((p, q) => q.at - p.at)
        .slice(0, 20),
    };
  }
  /** 막기 전에 보일 것을 굳힌다 */
  async function floorReady({ min } = {}) {
    if (why) no(why);
    const x = await floor(),
      bad = refuseFloor(min, x.now);
    if (bad) no(bad);
    if (min === x.min) no('이미 그렇게 막고 있다');
    const id = randomBytes(8).toString('hex');
    for (const [k, v] of walls) if (now() - v.at > HOLD) walls.delete(k);
    walls.set(id, { min, was: x.min, at: now() });
    return { id, min, was: x.min, now: x.now, lands: x.lands, host };
  }
  async function floorSend({ id, sure } = {}) {
    const t = walls.get(id);
    if (!t || now() - t.at > HOLD) no('막을 것을 다시 본다');
    if (sure !== true) no('막기 전에 한 번 더 묻는다');
    const x = await floor(),
      bad = refuseFloor(t.min, x.now);
    // 보는 사이에 배포나 막기가 바뀌었으면 다시 보게 한다. 앞서 누른 것이 이미 닿았으면 그것으로 된 것이다
    if (bad || (x.min !== t.was && x.min !== t.min)) {
      walls.delete(id);
      no(bad ?? '보는 사이에 막는 판이 바뀌었다. 다시 본다');
    }
    if (x.min !== t.min) {
      const { code } = await call('min', { min: t.min });
      if (code !== 200 && code !== 201) {
        const lost = code === 0 || code >= 500;
        if (!lost) floorSorry(code);
        if ((await floor().catch(() => null))?.min !== t.min)
          return { id, sent: false, why: '답을 받지 못했다. 다시 눌러도 된다' };
      }
    }
    walls.delete(id);
    return { id, sent: true };
  }
  /** 풀기는 묻지 않고 바로 한다. 답이 끊기면 정말 풀렸는지 읽어 본다 */
  async function floorFree() {
    const { code } = await call('min', { min: null });
    if (code === 200 || code === 201) return { min: null };
    if ((code === 0 || code >= 500) && (await floor().catch(() => null))?.min === null) return { min: null };
    return code === 0 ? no('답을 받지 못했다. 아직 막고 있을 수 있다. 다시 누른다') : floorSorry(code);
  }
  async function revoke({ id } = {}) {
    if (!ID.test(id ?? '')) no('거둘 선물을 고른다');
    const { code } = await call('gifts/revoke', { id });
    if (code === 404) no('이미 거두었거나 없는 선물이다');
    if (code !== 200) sorry(code);
    return { id };
  }
  return {
    state: () => ({ on: !why, why, host }),
    version,
    find,
    ready,
    send,
    history,
    revoke,
    village,
    past,
    stats,
    skip,
    calls,
    callReady,
    callSend,
    callRevoke,
    floor,
    floorReady,
    floorSend,
    floorFree,
    open,
    crowd,
    reach,
    hold,
  };
}
