import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
/** 이번에 켠 운영툴의 이름. 지난번에 열어 둔 화면을 알아본다 */
export const RUN = randomBytes(6).toString('hex');
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const config = (env = process.env) => {
  const work = resolve(env.OPS_WORK ?? resolve(ROOT, 'workspace'));
  return {
    work,
    game: resolve(env.OPS_GAME_DIR ?? resolve(work, 'game')), // 받아 둔 게임 저장소. 읽기만 한다
    ref: env.OPS_GAME_REF ?? 'origin/main',
    claude: env.OPS_CLAUDE ?? 'claude', // 이 컴퓨터에 설치된 정식 Claude Code. 자리에 앉은 사람이 직접 로그인해 둔다
    codex: env.OPS_CODEX ?? 'codex', // 이 컴퓨터에 깔린 정식 Codex. 로그인은 사람이 직접 한다
    strict: env.OPS_STRICT === '1', // 서비스를 열 때 켜는 절차. 개발 중에는 끈다 (docs/before-service.md)
    repo: env.OPS_GAME_REPO ?? 'junyoyehee/clan-game',
    port: +(env.OPS_PORT ?? 5170),
    gamePort: +(env.OPS_GAME_PORT ?? 5171),
  };
};
