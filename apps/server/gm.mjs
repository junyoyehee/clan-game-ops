// 시험 마을의 명령. 사람의 단추와 에이전트의 도구가 모두 run(명령, 누가)로 들어온다. 일은 화면에 뜬 게임이 하고, 여기서는 차례, 기록, 되돌리기를 맡는다.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { COMMANDS, refuseGm, sayGm } from '../../packages/gm/index.mjs';
import { LIVE, OLD, changeLive, judge, planOf, sayBad, sayLive } from '../../packages/events/index.mjs';
import { refuseNote, sayNote } from '../../packages/notes/index.mjs';
import { MODES, callDoc, callKey, refuseCall } from '../../packages/calls/index.mjs';
import { giftKey, matches, refuseGift, sayItem, sayTo } from '../../packages/gifts/index.mjs';
import { MAPCMDS, OLDER, SHELF, refuseMap, sayMap, startMap } from '../../packages/maps/index.mjs';
import { isWorld } from '../../packages/protocol/index.mjs';
import { Refused } from './draft.mjs';
const KEEP = 20,
  LOG = 200,
  SNAPS = 12;
// 날짜만 바꿀 때 저장이 그대로인지 본다. 저장한 때와 화면이 스스로 적는 표시는 뺀다
const bare = (w) => {
  const { savedAt, medals, bornSeen, ...s } = w.save;
  return JSON.stringify(s);
};
export async function openGm(first, commit, path, { send, wait = 8000, events: own = null, now = () => new Date() }) {
  own ??= OLD;
  let kit = null,
    gifts = [],
    notes = null,
    calls = null,
    homes = null,
    maps = null;
  let d = { commit, world: first(), past: [], next: [], snaps: [], log: [], event: null, rev: 0 },
    look = null,
    seq = 0,
    turn = Promise.resolve(),
    busy = null;
  try {
    const old = JSON.parse(await readFile(path, 'utf8'));
    if (old.commit === commit && isWorld(old.world)) d = old;
    else await rename(path, `${path}.${String(old.commit).slice(0, 12)}`);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const tried = new Set(),
    called = new Set(); // 시험 마을에서 본 급한 알림
  d.rev ??= 0;
  d.maps ??= [];
  const list = () => planOf(d.world.live?.events ?? own, now()),
    findEvent = (id) => list().find((e) => e.id === id),
    mine = (w) => JSON.stringify(w.live ?? null);
  let writing = Promise.resolve();
  const keep = () =>
    (writing = writing
      .catch(() => {})
      .then(async () => {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path + '.new', JSON.stringify(d));
        await rename(path + '.new', path);
      }));
  const state = () => ({
    look,
    canUndo: d.past.at(-1)?.what ?? null,
    canRedo: d.next.at(-1)?.what ?? null,
    snaps: d.snaps.map(({ id, name, at }) => ({ id, name, at })),
    log: d.log.slice(-60),
    event: d.event && { id: d.event.id, step: d.event.step, checks: d.event.checks },
    events: list(),
    map: d.world.map ?? null,
    maps: d.maps.map(({ id, at, old, doc }) => ({ id, at, name: doc.name, base: doc.base, old: old.length })),
    live: d.world.live ? { ...d.world.live, rev: d.rev } : null,
  });
  const note = (who, what, ok = true) => {
    d.log.push({ at: new Date().toISOString(), who, what, ok });
    d.log = d.log.slice(-LOG);
  };
  // 게임에게 시키고 답을 기다린다
  const ask = (m) =>
    new Promise((ok, no) => {
      const n = ++seq,
        t = setTimeout(() => {
          busy = null;
          no(new Refused('게임이 답하지 않는다. 게임 화면을 다시 연다'));
        }, wait);
      busy = {
        n,
        ok: (x) => {
          clearTimeout(t);
          busy = null;
          ok(x);
        },
        no: (why) => {
          clearTimeout(t);
          busy = null;
          no(new Refused(why));
        },
      };
      if (!send({ ...m, n })) busy.no('시험 마을이 열려 있지 않다. 작업대의 「게임」 탭을 연다');
    });
  // 번호(rev)는 고칠 때도 되돌릴 때도 오른다. 게임이 번호가 바뀐 자료만 새로 읽기 때문이다
  const took = (r) => {
    if (mine(r.after) !== mine(d.world)) d.rev++;
    d.world = r.after;
    look = r.look;
  };
  const push = (what, r, event) => {
    d.past.push({ what, before: r.before, after: r.after, was: event });
    d.past = d.past.slice(-KEEP);
    d.next = [];
  };
  async function act(cmd, who) {
    const t = cmd?.type,
      event = d.event && structuredClone(d.event);
    if (t === 'undo' || t === 'redo') {
      const [from, to, key] = t === 'undo' ? [d.past, d.next, 'before'] : [d.next, d.past, 'after'],
        x = from.at(-1);
      if (!x) throw new Refused(t === 'undo' ? '되돌릴 것이 없다' : '다시 할 것이 없다');
      const r = await ask({ type: 'load', world: x[key] });
      took(r);
      from.pop();
      to.push({ ...x, [t === 'undo' ? 'after' : 'before']: r.before, was: event });
      d.event = x.was ?? null;
      note(who, `${t === 'undo' ? '되돌리기' : '다시 하기'}: ${x.what}`);
    } else if (t === 'snap') {
      const name =
        typeof cmd.name === 'string' && cmd.name.trim()
          ? cmd.name.trim().slice(0, 30)
          : `${look ? `${look.year}년째 마을` : '마을'}`;
      d.snaps.push({
        id: `s${Date.now().toString(36)}${d.log.length}`,
        name,
        at: new Date().toISOString(),
        world: d.world,
      });
      d.snaps = d.snaps.slice(-SNAPS);
      note(who, `찍어 두기: ${name}`);
    } else if (t === 'back' || t === 'fresh') {
      const hold = (w) => ({ ...w, live: d.world.live ?? null, map: d.world.map ?? null }),
        s = t === 'back' && d.snaps.find((x) => x.id === cmd.id);
      if (t === 'back' && !s) throw new Refused('없는 마을이다');
      const what = s ? `찍어 둔 마을로: ${s.name}` : '처음 마을로',
        r = await ask({ type: 'load', world: hold(s ? s.world : first()) });
      push(what, r, event);
      d.event = null;
      took(r);
      note(who, what);
    } else if (t === 'event_open' || t === 'event_step') {
      const e = findEvent(cmd.id ?? (t === 'event_step' ? d.event?.id : null));
      if (!e) throw new Refused(t === 'event_open' ? '게임에 없는 행사이다' : '어느 행사인지 고른다');
      const step = e.steps.find((s) => s.id === (t === 'event_open' ? 'start' : cmd.step));
      if (!step) throw new Refused('모르는 때이다');
      const r = await ask({ type: 'gm', cmd: { type: 'date', day: step.day } }),
        what = `${e.name}: ${step.name}`;
      push(what, r, event);
      took(r);
      d.event = { id: e.id, name: e.name, step: step.id, checks: { ...(event?.id === e.id ? event.checks : {}) } };
      d.event.checks[step.id] = judge(step, r.look.saw, bare(r.before) === bare(r.after), e.id);
      note(who, `${what} (${step.day})`, d.event.checks[step.id].ok);
    } else if (t === 'event_stop') {
      if (!d.event) throw new Refused('열린 행사가 없다');
      const r = await ask({ type: 'gm', cmd: { type: 'today' } }),
        what = `${d.event.name ?? findEvent(d.event.id)?.name} 멈추기`;
      push(what, r, event);
      d.event = null;
      took(r);
      note(who, what);
    } else if (LIVE.includes(t)) {
      const old = d.world.live ?? null;
      let to;
      try {
        to = changeLive(old, cmd, own);
      } catch (e) {
        throw new Refused(e.message);
      }
      const what = sayLive(cmd, old),
        r = await ask({ type: 'gm', cmd: { type: 'live', data: to, loud: t === 'news_save' } }).catch((e) => {
          throw new Refused(sayBad(e.message, to));
        });
      if (t === 'live_open') d.rev = Math.max(d.rev, cmd.doc.rev || 0);
      push(what, r, event);
      took(r);
      note(who, what);
    } else if (MAPCMDS.includes(t)) {
      const now7 = d.world.map ?? null,
        stamp = now().toISOString(),
        kept = d.maps.find((x) => x.id === cmd.id),
        wear = async (doc, what) => {
          const no = doc && refuseMap(doc);
          if (no) throw new Refused(no);
          const r = await ask({ type: 'gm', cmd: { type: 'map', map: doc } });
          push(what, r, event);
          took(r);
          note(who, what);
        };
      if (t === 'map_open') {
        const base = maps?.bases.find((b) => b.id === cmd.base);
        if (!base) throw new Refused('게임에 없는 땅이다');
        const doc = startMap(
          base,
          d.maps.map((x) => x.id),
        );
        await wear(doc, `맵 열기: ${doc.name}`);
      } else if (t === 'map_edit') {
        if (!now7) throw new Refused('열린 맵이 없다');
        const no = refuseMap(cmd.map);
        if (no) throw new Refused(no);
        if (cmd.map.id !== now7.id || cmd.map.base !== now7.base) throw new Refused('지금 열린 맵이 아니다');
        await wear(cmd.map, sayMap(now7, cmd.map, maps?.places));
      } else if (t === 'map_file')
        await wear(cmd.map ?? {}, `맵 파일 열기: ${String(cmd.map?.name ?? '').slice(0, 12)}`);
      else if (t === 'map_close') {
        if (!now7) throw new Refused('열린 맵이 없다');
        await wear(null, `맵 닫기: ${now7.name}`);
      } else if (t === 'map_save') {
        if (!now7) throw new Refused('열린 맵이 없다');
        const had = d.maps.find((x) => x.id === now7.id);
        if (!had && d.maps.length >= SHELF) throw new Refused(`맵은 ${SHELF}개까지 모아 둔다. 쓰지 않는 것을 지운다`);
        if (had && JSON.stringify(had.doc) !== JSON.stringify(now7))
          had.old = [{ at: had.at, doc: had.doc }, ...had.old].slice(0, OLDER);
        if (had) Object.assign(had, { at: stamp, doc: now7 });
        else d.maps.push({ id: now7.id, at: stamp, doc: now7, old: [] });
        note(who, `맵 저장: ${now7.name}`);
      } else {
        if (!kept) throw new Refused('없는 맵이다');
        if (t === 'map_load') {
          const v = cmd.old == null ? kept : kept.old[cmd.old];
          if (!v) throw new Refused('없는 판이다');
          await wear(v.doc, `맵 열기: ${v.doc.name}${cmd.old == null ? '' : ` (${cmd.old + 1}번 앞의 판)`}`);
        } else {
          d.maps = d.maps.filter((x) => x !== kept);
          note(who, `맵 지우기: ${kept.doc.name}`);
        }
      }
    } else if (t === 'gift') {
      const g = cmd.gift,
        no = refuseGift(g);
      if (no) throw new Refused(no);
      if (!g.to.all && !(look?.names && matches(look.names, g.to.by, g.to.name)))
        throw new Refused(`${sayTo(g.to)}: 시험 마을에 이런 이름이 없다`);
      const what = `선물 보내기 (${sayTo(g.to)}): ${sayItem(g.items[0], gifts)}${g.items.length > 1 ? ` 외 ${g.items.length - 1}가지` : ''}`,
        r = await ask({
          type: 'gm',
          cmd: {
            type: 'gift',
            no: `ops-${now().getTime().toString(36)}-${seq}`,
            gift: { from: g.from.trim(), note: g.note.trim(), items: g.items, ...(g.wrap ? { wrap: g.wrap } : {}) },
          },
        });
      push(what, r, event);
      took(r);
      tried.add(giftKey(g));
      note(who, what);
    } else if (t === 'note') {
      // 보이기만 하고 마을은 그대로라 되돌릴 것이 없다. 담당의 도구에는 없다
      const no = refuseNote(cmd.note, notes);
      if (no) throw new Refused(no);
      const { kind, text, look: way } = cmd.note;
      took(
        await ask({
          type: 'gm',
          cmd: { type: 'note', note: { kind, text: text.trim(), ...(way ? { look: way } : {}) } },
        }),
      );
      note(who, sayNote(cmd.note));
    } else if (t === 'call') {
      // 급한 알림도 보이기만 한다. 담당의 도구에는 없다
      if (!calls) throw new Refused('이 판의 게임에는 급한 알림이 아직 없다');
      const no = refuseCall(cmd.call, calls);
      if (no) throw new Refused(no);
      took(
        await ask({
          type: 'gm',
          cmd: { type: 'call', call: callDoc(cmd.call, `try-${now().getTime().toString(36)}-${seq}`) },
        }),
      );
      called.add(callKey(cmd.call));
      note(who, `급한 알림 보기 (${MODES[cmd.call.mode].name}): ${cmd.call.title.trim()}`);
    } else {
      const no = refuseGm(cmd);
      if (no) throw new Refused(no);
      const r = await ask({ type: 'gm', cmd });
      if (!COMMANDS[t].show) push(sayGm(cmd), r, event);
      took(r);
      if (t === 'date' || t === 'today') d.event = null;
      note(who, sayGm(cmd));
    }
    await keep();
    return state();
  }
  // 한 번에 하나씩 한다. 못 한 일도 기록에 남긴다
  const run = (cmd, who = '사람') =>
    (turn = turn
      .catch(() => {})
      .then(() =>
        act(cmd, who).catch((e) => {
          if (e instanceof Refused) note(who, `못 함: ${e.message}`, false);
          throw e;
        }),
      ));
  // 화면이 전해 주는 게임의 답
  function heard(m) {
    if (m.type === 'did' || m.type === 'no') {
      if (!busy || busy.n !== m.n) return;
      if (m.type === 'no') busy.no(m.why);
      else busy.ok(m);
    } else if (m.type === 'ready') {
      look = m.look;
      gifts = m.gifts ?? [];
      notes = m.notes ?? null;
      calls = m.calls ?? null;
      homes = m.homes ?? null;
      maps = m.maps ?? null;
      if (m.kit) kit = { arts: m.kit.arts, icons: Object.keys(m.kit.icons ?? {}), tabs: m.kit.tabs };
    } else if (m.type === 'kept' && !busy) {
      d.world = m.world;
      look = m.look;
      keep();
    }
  }
  return {
    run,
    state,
    heard,
    world: () => d.world,
    homes: () => homes, // 고장과 시대
    tried: (g) => tried.has(giftKey(g)), // 시험 마을에서 받아 본 선물인가
    called: (c) => called.has(callKey(c)), // 시험 마을에서 본 급한 알림인가
    gifts: () => gifts, // 게임이 내놓은 보낼 수 있는 것
    kit: () => kit,
    idle: () => Promise.all([turn.catch(() => {}), writing]),
  };
}
