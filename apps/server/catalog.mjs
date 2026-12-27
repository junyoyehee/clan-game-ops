// 고칠 수 있는 값의 목록을 모은다. 카메라 값은 이 저장소에 적혀 있고, 나머지는 게임의 설정 파일에서 저절로 뽑는다.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CAMERA } from '../../packages/schema/index.mjs';
import { FILE, NAMES } from '../../packages/schema/tuning.mjs';
import { FILE as SKY } from '../../packages/schema/sky.mjs';
import { makeCatalog } from '../../packages/schema/make.mjs';
// 이름표는 게임에 들어 있는 것이 먼저이고, 없으면 이 컴퓨터의 workspace/names.json
export async function openNames(game, work) { for (const f of [join(game.dir, NAMES), join(work, 'names.json')]) try { return JSON.parse(await readFile(f, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error(`이름표를 읽지 못했다: ${f}: ${e.message}`); } return null; }
export async function openCatalog(game, work) {
  const names = await openNames(game, work), tuning = await game.source(FILE), sky = await game.source(SKY).catch((e) => { if (e.code !== 'ENOENT') throw e; return null; }); return makeCatalog({ names, tuning, sky }, CAMERA);
}
