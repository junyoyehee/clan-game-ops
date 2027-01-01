// 고칠 수 있는 값의 목록을 모은다. 카메라 값은 이 저장소에 적혀 있고, 나머지는 게임의 설정 파일에서 저절로 뽑는다.
import { readFile, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { CAMERA } from '../../packages/schema/index.mjs';
import { FILE, HELP, NAMES, moreFiles } from '../../packages/schema/tuning.mjs';
import { EVENTS_FILE, FILE as SKY } from '../../packages/schema/sky.mjs';
import { listValues } from '../../packages/game-data/index.mjs';
import { makeCatalog } from '../../packages/schema/make.mjs';
// 이름표와 쉬운 설명은 게임에 들어 있는 것이 먼저이고, 없으면 이 컴퓨터의 workspace 폴더에 있는 것
async function openWords(game, work, file) {
  for (const f of [join(game.dir, file), join(work, basename(file))])
    try {
      return JSON.parse(await readFile(f, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') console.error(`글을 읽지 못했다: ${f}: ${e.message}`);
    }
  return null;
}
// 게임이 아직 가지지 않은 이름과 설명은 이 컴퓨터의 workspace/extra.json에 { names, help }로 둔다. 같은 칸은 게임의 것이 이긴다
export function under(game, extra) {
  if (Array.isArray(game) && Array.isArray(extra)) return [...new Set([...game, ...extra])];
  const box = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!box(game) || !box(extra)) return game ?? extra ?? null;
  return Object.fromEntries(
    [...new Set([...Object.keys(game), ...Object.keys(extra)])].map((k) => [k, under(game[k], extra[k])]),
  );
}
// 이름표의 묶음(roots)이 정해 둔 파일에 없으면 게임의 data 폴더에서 찾는다. 게임이 자료를 새 파일로 나누어도 설정에 그대로 나온다
// 게임이 운영 칸을 적어 두었으면(controls) 찾은 파일에서는 그 칸만 보인다. 값(돈)이나 자리 같은 것은 나오지 않는다
async function findFiles(game, names, controls) {
  const roots = new Set(Object.keys(names?.roots ?? {})),
    files = { ...(names?.files ?? {}) },
    lock = [],
    known = new Set([FILE, SKY, EVENTS_FILE, CAMERA.VALUES[0].file, ...Object.keys(files)]),
    rootsOf = (t) => [...t.matchAll(/^export const ([A-Z][A-Z0-9_]*)\b/gm)].map((m) => m[1]);
  const seen = new Set(Object.values(files).flat());
  for (const f of [FILE, SKY]) for (const r of rootsOf(await game.source(f).catch(() => ''))) seen.add(r);
  const l = await readdir(join(game.dir, 'data')).catch(() => []);
  for (const f of l.filter((x) => /^\w+\.js$/.test(x)).sort()) {
    if (known.has(`data/${f}`)) continue;
    const mine = rootsOf(await game.source(`data/${f}`)).filter((r) => roots.has(r) && !seen.has(r));
    mine.forEach((r) => seen.add(r));
    if (!mine.length) continue;
    files[`data/${f}`] = mine;
    if (controls.size)
      for (const { id } of listValues(await game.source(`data/${f}`)))
        if (mine.includes(id.split('.')[0]) && !controls.has(id)) lock.push(id);
  }
  return { files, lock };
}
// 게임이 적어 둔 운영 칸의 끝(ops/release.json). 웹 운영실과 같은 만큼 고치게 한다. 이름표의 끝이 있으면 그것이 이긴다
async function limits(game) {
  const t = await readFile(join(game.dir, 'ops/release.json'), 'utf8').catch(() => null),
    min = {},
    max = {},
    picks = {},
    controls = new Set();
  try {
    for (const f of JSON.parse(t)?.features ?? [])
      for (const c of f?.controls ?? [])
        if (/^[\w.]+$/.test(c?.key)) {
          controls.add(c.key);
          if (c.type === 'switch') picks[c.key] = { 0: '꺼짐', 1: '켜짐' };
          if (c.type !== 'number') continue;
          min[c.key] = c.min;
          max[c.key] = c.max;
        }
  } catch (e) {
    console.error(`운영 칸의 끝을 읽지 못했다: ${e.message}`);
  }
  return { ends: { min, max, picks }, controls };
}
// 게임이 옛것이면 없는 파일이 있다. 그때는 그 판만 나오지 않는다
export async function openSources(game, work) {
  const may = (f) =>
    game.source(f).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
      return null;
    });
  const extra = (await openWords({ dir: work }, work, 'extra.json')) ?? {},
    words = under(await openWords(game, work, NAMES), extra.names),
    { ends, controls } = await limits(game),
    found = await findFiles(game, words, controls),
    names = words && { ...under(under(words, ends), { lock: found.lock }), files: found.files },
    more = {};
  for (const [f] of moreFiles(names)) more[f] = await may(f);
  return {
    names,
    help: under(await openWords(game, work, HELP), extra.help),
    more,
    tuning: await game.source(FILE),
    sky: await may(SKY),
    events: await may(EVENTS_FILE),
  };
}
export const openCatalog = async (game, work) => {
  const s = await openSources(game, work);
  return { ...makeCatalog(s, CAMERA), help: s.help };
};
