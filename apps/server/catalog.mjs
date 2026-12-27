// 고칠 수 있는 값의 목록을 모은다. 카메라 값은 이 저장소에 적혀 있고, 나머지는 게임의 설정 파일에서 저절로 뽑는다.
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { CAMERA } from '../../packages/schema/index.mjs';
import { FILE, HELP, NAMES } from '../../packages/schema/tuning.mjs';
import { EVENTS_FILE, FILE as SKY } from '../../packages/schema/sky.mjs';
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
// 게임이 옛것이면 없는 파일이 있다. 그때는 그 판만 나오지 않는다
export async function openSources(game, work) {
  const may = (f) =>
    game.source(f).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
      return null;
    });
  return {
    names: await openWords(game, work, NAMES),
    help: await openWords(game, work, HELP),
    tuning: await game.source(FILE),
    sky: await may(SKY),
    events: await may(EVENTS_FILE),
  };
}
export const openCatalog = async (game, work) => {
  const s = await openSources(game, work);
  return { ...makeCatalog(s, CAMERA), help: s.help };
};
