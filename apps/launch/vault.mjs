// 열쇠를 윈도우의 자격 증명 관리자에 둔다. 그 컴퓨터의 그 윈도우 계정만 꺼낼 수 있다.
// 주소와 짝지어 두어, 다른 주소로는 저장한 열쇠를 보내지 않는다. 파일, 명령 줄, 환경 변수, 기록에는 적지 않는다
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from '../server/config.mjs';
export const originOf = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};
export function openVault({ name = 'clan-game-ops', on = process.platform === 'win32' } = {}) {
  const run = (what, input = '') => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath')),
      r = spawnSync(
        'powershell.exe',
        [
          ...['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass'],
          ...['-File', join(ROOT, 'apps/launch/vault.ps1'), '-do', what, '-name', name],
        ],
        { input, encoding: 'utf8', env, windowsHide: true, timeout: 60000 },
      );
    // 오류 글에 열쇠가 섞이지 않게, 프로그램이 한 말은 옮기지 않는다
    if (r.status !== 0) throw new Error('윈도우 자격 증명 관리자를 쓰지 못했다');
    return r.stdout;
  };
  return {
    on,
    read(url) {
      if (!on) return '';
      const [at, key] = run('read').split('\n');
      return key && at === originOf(url) ? key.trim() : '';
    },
    save: (url, key) => void run('save', `${originOf(url)}\n${key}\n`),
    drop: () => void run('drop'),
  };
}
