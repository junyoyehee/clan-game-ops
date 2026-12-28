// 서버 없이 여는 GM 판을 workspace/page 에 짓는다. 비공개인 게임이 통째로 들어가므로 저장소에 올리거나 남에게 공개하지 않는다.
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config, ROOT } from '../server/config.mjs';
import { openGame } from '../server/game.mjs';
import { openGameVersion } from '../server/game-version.mjs';
import { openSources } from '../server/catalog.mjs';
import { makeCatalog } from '../../packages/schema/make.mjs';
import { CSS, FONTS, SHARED, UI } from '../studio/files.mjs';
import { inject } from '../../packages/game-bridge/inject.mjs';
const c = config(),
  out = join(c.work, 'page'),
  read = (f) => readFile(join(ROOT, f), 'utf8'),
  put = (f, t) => writeFile(join(out, f), t);
const swap = (t, ...pairs) =>
  pairs.reduce((s, [a, b]) => {
    if (!s.includes(a)) throw new Error(`바꿀 곳이 없다: ${a}`);
    return s.replaceAll(a, () => b);
  }, t);
const game = await openGame({ ...c, work: join(c.work, 'page-build') });
const files = await openSources(game, c.work),
  roots = [...new Set(makeCatalog(files, undefined, (v) => v.live).VALUES.map((v) => v.id.split('.')[0]))];
if (!files.names) console.log('이름표(names.json)가 없어 설정값이 영어 이름으로 보인다');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
// 게임은 따로 갇힌 칸(주소 없음)에서 돈다. 저장 칸이 없으므로 기억 속의 것을 끼우고, 주소 대신 창으로 상대를 알아본다
const memory = `<script>(()=>{const m=new Map(),s={getItem:(k)=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v))},removeItem:(k)=>{m.delete(k)},clear:()=>m.clear(),key:(i)=>[...m.keys()][i]??null,get length(){return m.size}};for(const k of['localStorage','sessionStorage'])Object.defineProperty(window,k,{value:s})})();</script>`;
await put(
  'game.html',
  swap(
    inject(await game.build({}), { studio: '*', world: { save: game.save }, roots: ['CAMERA', ...roots] }),
    ['<head>', '<head>' + memory],
    ['e.origin !== STUDIO || ', ''],
  ),
);
const { next, open, ...played } = (await openGameVersion({ c, game })).state();
await put(
  'seed.js',
  `export const SEED = ${JSON.stringify({ ref: game.ref, commit: game.commit, save: game.save, repo: c.repo, versions: JSON.parse(await read('packages/versions/list.json')), played, ...files })};\n`,
);
await put('refused.js', 'export class Refused extends Error {}\n');
await put('disk.js', await read('apps/page/disk.js'));
await put('server.js', await read('apps/page/server.js'));
await put(
  'village.js',
  swap(
    await read('apps/server/gm.mjs'),
    ['node:fs/promises', './disk.js'],
    ['node:path', './disk.js'],
    ['./draft.mjs', './refused.js'],
    ['../../packages/gm/index.mjs', './gm.js'],
    ['../../packages/events/index.mjs', './events.js'],
    ['../../packages/gifts/index.mjs', './gifts.js'],
    ['../../packages/notes/index.mjs', './notes.js'],
    ['../../packages/calls/index.mjs', './calls.js'],
    ['../../packages/protocol/index.mjs', './protocol.js'],
    ['../../packages/maps/index.mjs', './maps.js'],
  ),
);
await put(
  'draft.js',
  swap(
    await read('apps/server/draft.mjs'),
    ['node:fs/promises', './disk.js'],
    ['node:path', './disk.js'],
    ['../../packages/schema/index.mjs', './schema.js'],
    ['../../packages/schema/sheet.mjs', './sheet.js'],
    ['../../packages/game-data/index.mjs', './data.js'],
  ),
);
await put('schema.js', swap(await read('packages/schema/index.mjs'), ['./camera.mjs', './camera.js']));
await put('tuning.js', swap(await read('packages/schema/tuning.mjs'), ['../game-data/index.mjs', './data.js']));
await put('sky.js', swap(await read('packages/schema/sky.mjs'), ['../game-data/index.mjs', './data.js']));
await put(
  'make.js',
  swap(
    await read('packages/schema/make.mjs'),
    ['./index.mjs', './schema.js'],
    ['./tuning.mjs', './tuning.js'],
    ['./sky.mjs', './sky.js'],
    ['../game-data/index.mjs', './data.js'],
  ),
);
await put('data.js', swap(await read('packages/game-data/index.mjs'), ["'acorn'", "'./acorn.js'"]));
await put(
  'issue.js',
  swap(await read('packages/github/issue.mjs'), ["import { spawn } from 'node:child_process';\n", '']),
);
for (const [to, from] of [
  ['camera.js', 'packages/schema/camera.mjs'],
  ['acorn.js', 'node_modules/acorn/dist/acorn.mjs'],
  ['marks.js', 'packages/stats/marks.mjs'],
  ...Object.entries(SHARED).map(([k, f]) => [k + '.js', f]),
])
  await put(to, await read(from));
// 작업대의 화면은 그대로 옮기고 주소만 바꾼다
await mkdir(join(out, 'ui'));
await mkdir(join(out, 'css'));
await mkdir(join(out, 'fonts'));
for (const f of UI)
  await put('ui/' + f, (await read('apps/studio/' + f)).replace(/from '\/(\w+)\.mjs'/g, "from '../$1.js'"));
for (const f of CSS) await put('css/' + f, await read('apps/studio/css/' + f));
for (const f of FONTS) await copyFile(join(ROOT, 'apps/studio/fonts', f), join(out, 'fonts', f));
await put(
  'index.html',
  swap(
    await read('apps/studio/index.html'),
    [
      '<title>부족의 신 운영툴</title>',
      '<title>부족의 신 GM 판</title><meta name="claude:search" content="마을 게임을 하면서 날씨, 철, 낮과 밤, 괴물, 손님, 행사를 바로 일으키고, 하늘의 모습과 행사와 공지를 고쳐 미리 보는 GM 조작판. 왼쪽에 게임, 오른쪽에 단추, 아래에 행사 달력이 있다. game master panel, 시험 마을.">',
    ],
    ['<link rel="icon" href="/icon.ico">', ''],
    ['href="/css/', 'href="css/'],
    ['src="/ui/studio.js"', 'src="server.js"'],
    ['sandbox="allow-scripts allow-same-origin"', 'sandbox="allow-scripts"'],
    ['<body>', '<body class="alone">'],
    ['<button role="tab" data-tab="team">운영팀</button>', ''],
    ['<button data-panel="camera">카메라</button>', ''],
  ),
);
console.log(`${out}  (게임 ${game.ref} ${game.commit.slice(0, 7)})`);
