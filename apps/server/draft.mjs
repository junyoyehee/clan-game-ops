// 초안과 명령. 사람의 막대와 에이전트의 도구가 모두 run()으로 들어오므로 되돌리기와 기록이 하나이다.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CAMERA } from '../../packages/schema/index.mjs';
import { said } from '../../packages/schema/sheet.mjs';
import { listValues, writeValues } from '../../packages/game-data/index.mjs';
export class Refused extends Error {}
export async function openDraft(game, path, { VALUES, RULES, find, refuse } = CAMERA) {
  const base = {},
    known = {};
  for (const v of VALUES) {
    known[v.file] ??= new Map(listValues(await game.source(v.file)).map((x) => [x.id, x.value]));
    if (!known[v.file].has(v.id)) throw new Error(`${v.id}의 자리를 찾지 못했다`);
    base[v.id] = known[v.file].get(v.id);
  }
  let past = [],
    next = [],
    log = [],
    changes = {},
    sent = null;
  try {
    const d = JSON.parse(await readFile(path, 'utf8'));
    if (d.commit === game.commit)
      ({ past, next, log, changes, sent } = d); // 바탕이 바뀌면 옛 초안을 얹지 않는다
    else await rename(path, `${path}.${d.commit.slice(0, 12)}`);
    const only = (c) => Object.fromEntries(Object.entries(c).filter(([id]) => find(id)));
    changes = only(changes);
    past = past.map(only);
    next = next.map(only); // 목록에서 빠진 값은 버린다
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const now = (c) => (id) => c[id] ?? base[id];
  const keep = async () => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path + '.new', JSON.stringify({ commit: game.commit, past, next, log, changes, sent }, null, 1));
    await rename(path + '.new', path);
  };
  const state = () => ({
    ref: game.ref,
    commit: game.commit,
    values: VALUES.map((v) => ({ ...v, base: base[v.id], value: now(changes)(v.id) })),
    changed: Object.keys(changes).length,
    canUndo: past.length > 0,
    canRedo: next.length > 0,
    log: log.slice(-50),
    sent,
  });
  let turn = Promise.resolve();
  const run = (cmd, who = '사람') =>
    (turn = turn
      .catch(() => {})
      .then(async () => {
        let to;
        if (cmd?.type === 'set') {
          const no = refuse(cmd.id, cmd.value);
          if (no) throw new Refused(no);
          if (now(changes)(cmd.id) === cmd.value) return state();
          to = { ...changes, [cmd.id]: cmd.value };
          if (cmd.value === base[cmd.id]) delete to[cmd.id];
          for (const r of RULES) {
            const why = r(now(to));
            if (why) throw new Refused(why);
          }
          past.push(changes);
          next = [];
          log.push({
            at: new Date().toISOString(),
            who,
            what: `${find(cmd.id).full ?? find(cmd.id).name}: ${said(find(cmd.id), now(changes)(cmd.id))} → ${said(find(cmd.id), cmd.value)}`,
          });
        } else if (cmd?.type === 'many') {
          // 여러 값을 한 번에. 하나라도 안 되면 모두 넣지 않는다
          const l = Object.entries(cmd.set && typeof cmd.set === 'object' ? cmd.set : {}).filter(
            ([id, x]) => now(changes)(id) !== x,
          );
          if (!l.length) return state();
          to = { ...changes };
          for (const [id, x] of l) {
            const no = refuse(id, x);
            if (no) throw new Refused(`${find(id)?.full ?? find(id)?.name ?? '모르는 값'}: ${no}`);
            to[id] = x;
            if (x === base[id]) delete to[id];
          }
          for (const r of RULES) {
            const why = r(now(to));
            if (why) throw new Refused(why);
          }
          past.push(changes);
          next = [];
          log.push({
            at: new Date().toISOString(),
            who,
            what: `값 ${l.length}개를 한 번에: ${l
              .slice(0, 3)
              .map(
                ([id, x]) =>
                  `${find(id).full ?? find(id).name} ${said(find(id), now(changes)(id))} → ${said(find(id), x)}`,
              )
              .join(', ')}${l.length > 3 ? ' 등' : ''}`,
          });
        } else if (cmd?.type === 'undo') {
          if (!past.length) throw new Refused('되돌릴 것이 없다');
          next.push(changes);
          to = past.pop();
          log.push({ at: new Date().toISOString(), who, what: '되돌리기' });
        } else if (cmd?.type === 'redo') {
          if (!next.length) throw new Refused('다시 할 것이 없다');
          past.push(changes);
          to = next.pop();
          log.push({ at: new Date().toISOString(), who, what: '다시 하기' });
        } else if (cmd?.type === 'reset') {
          to = {};
          for (const [id, v] of Object.entries(changes)) if (find(id).file !== cmd.file) to[id] = v;
          if (Object.keys(to).length === Object.keys(changes).length) return state();
          past.push(changes);
          next = [];
          log.push({ at: new Date().toISOString(), who, what: '모두 게임의 값으로' });
        } else throw new Refused('모르는 명령');
        changes = to;
        await keep();
        return state();
      }));
  const files = async () => {
    const by = {};
    for (const id of Object.keys(changes)) (by[find(id).file] ??= {})[id] = changes[id];
    const out = {};
    for (const f of new Set(VALUES.map((v) => v.file))) out[f] = writeValues(await game.source(f), by[f] ?? {});
    return out;
  };
  const rows = () =>
    Object.keys(changes).map((id) => ({
      id,
      name: find(id).full ?? find(id).name,
      file: find(id).file,
      from: base[id],
      to: changes[id],
      show: [said(find(id), base[id]), said(find(id), changes[id])],
    }));
  // 값의 글자만 바꾸므로 줄 수가 늘 같다. 바뀐 줄만 짝지어 적는다
  const diff = async () => {
    const out = [];
    for (const [f, b] of Object.entries(await files())) {
      const a = (await game.source(f)).split('\n'),
        l = b.split('\n'),
        ch = l.flatMap((x, i) => (x === a[i] ? [] : [`@@ ${i + 1} @@`, '-' + a[i], '+' + x]));
      if (ch.length) out.push(`--- a/${f}`, `+++ b/${f}`, ...ch);
    }
    return out.join('\n');
  };
  const mark = async (issue, key) => {
    sent = { ...issue, key };
    log.push({ at: new Date().toISOString(), who: '사람', what: `이슈 #${issue.number}로 보냄` });
    await keep();
  };
  return {
    roots: [...new Set(VALUES.map((v) => v.id.split('.')[0]))],
    state,
    run,
    files,
    rows,
    diff,
    mark,
    key: () => JSON.stringify(Object.entries(changes).sort()),
  };
}
