// 게임 저장소를 workspace/game에 받거나 새로 고친다. 손으로 고치는 폴더가 아니다.
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { config } from './config.mjs';
const c = config(),
  run = (...a) => execFileSync('git', a, { stdio: 'inherit' });
if (existsSync(c.game)) run('-C', c.game, 'fetch', '--prune', 'origin');
else {
  mkdirSync(c.work, { recursive: true });
  run('clone', '--no-checkout', `https://github.com/${c.repo}.git`, c.game);
}
