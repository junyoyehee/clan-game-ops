import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const config = (env = process.env) => {
  const work = resolve(env.OPS_WORK ?? resolve(ROOT, 'workspace'));
  return {
    work,
    game: resolve(env.OPS_GAME_DIR ?? resolve(work, 'game')), // 받아 둔 게임 저장소. 읽기만 한다
    // data/camera.js가 main에 들어가면 origin/main으로 바꾼다
    ref: env.OPS_GAME_REF ?? 'origin/claude/52-view',
    repo: env.OPS_GAME_REPO ?? 'junyoyehee/clan-game',
    port: +(env.OPS_PORT ?? 5170), gamePort: +(env.OPS_GAME_PORT ?? 5171),
  };
};
