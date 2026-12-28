// 이 컴퓨터에 깔린 프로그램(Claude Code, Codex)을 찾고 켜는 일. 두 엔진이 함께 쓴다.
// 운영툴은 로그인 정보나 토큰을 받거나 읽거나 옮기지 않는다. 로그인은 사람이 그 프로그램의 창에서 직접 한다.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { win32 } from 'node:path';
// 넘기는 환경 변수. 열쇠(API 키, 게임 서비스, GitHub)는 여기에 없어 넘어가지 않는다
const PASS = [
  'PATH',
  'HOME',
  'USER',
  'LANG',
  'TMPDIR',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'SystemRoot',
  'TEMP',
  'TMP',
  'COMSPEC',
  'PATHEXT',
  'SystemDrive',
  'HOMEDRIVE',
  'HOMEPATH',
  'ProgramFiles',
  'ProgramData',
];
export const boxEnv = (env, more = []) =>
  Object.fromEntries([...PASS, ...more].filter((k) => env[k] !== undefined).map((k) => [k, env[k]]));
/**
 * 켤 프로그램을 찾는다. 윈도우의 npm은 .cmd만 PATH에 두는데 그것은 바로 켤 수 없으므로, 그 안에 적힌 진짜 프로그램을 켠다
 * places: PATH에 없을 때 더 볼 폴더 (환경 변수의 이름과 그 아래 길). 끝이 *이면 그 안의 폴더들
 */
// 까는 길마다 다른 자리. 창을 켠 뒤에 깔면 PATH에는 아직 없으므로 늘 함께 본다
/** 판마다 새 폴더에 푸는 것. 새로 푼 폴더가 먼저이다 */
const newestDirs = (d) => {
  try {
    return readdirSync(d)
      .map((x) => win32.join(d, x))
      .map((x) => [x, statSync(x)])
      .filter(([, s]) => s.isDirectory())
      .sort((a, b) => b[1].mtimeMs - a[1].mtimeMs)
      .map(([x]) => x);
  } catch {
    return [];
  }
};
const WAYS = [
  ['APPDATA', 'npm'],
  ['LOCALAPPDATA', 'Microsoft', 'WinGet', 'Links'],
  ['LOCALAPPDATA', 'pnpm'],
  ['LOCALAPPDATA', 'Volta', 'bin'],
  ['USERPROFILE', '.bun', 'bin'],
  ['USERPROFILE', 'scoop', 'shims'],
];
export function findProgram(
  name,
  command,
  places = [],
  {
    platform = process.platform,
    env = process.env,
    has = existsSync,
    read = (f) => readFileSync(f, 'utf8'),
    list = newestDirs,
  } = {},
) {
  if (Array.isArray(command)) return command;
  if (platform !== 'win32' || command !== name) return [command];
  const dirs = (env.PATH ?? env.Path ?? '').split(';').filter(Boolean);
  for (const [k, ...rest] of [...places, ...WAYS])
    if (env[k])
      dirs.push(
        ...(rest.at(-1) === '*' ? list(win32.join(env[k], ...rest.slice(0, -1))) : [win32.join(env[k], ...rest)]),
      );
  for (const d of dirs) {
    const exe = win32.join(d, name + '.exe'),
      cmd = win32.join(d, name + '.cmd');
    if (has(exe)) return [exe];
    if (!has(cmd)) continue;
    const to = /"(?:%~dp0|%dp0%)\\?([^"%]+\.(exe|[cm]?js))"\s+%\*/i.exec(read(cmd));
    if (to) {
      const f = win32.join(d, to[1]);
      return to[2].toLowerCase() === 'exe' ? [f] : [process.execPath, f];
    }
  }
  return [command];
}
/** 한 번 켜서 나온 글을 받는다. 못 켜면 null */
export function once([bin, ...pre], args, { env, cwd, ms = 20000 }) {
  return new Promise((ok) => {
    const p = spawn(bin, [...pre, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    let t = '';
    const late = setTimeout(() => p.kill(), ms);
    p.stdout.setEncoding('utf8').on('data', (d) => (t += d));
    p.on('error', () => (clearTimeout(late), ok(null)));
    p.on('close', (code) => (clearTimeout(late), ok({ code, text: t.trim() })));
  });
}
/**
 * 로그인하는 창을 연다. 윈도우에서는 새 창이 뜨고, 다른 곳에서는 터미널에 칠 말을 돌려준다
 * home: 따로 쓰는 홈 { name: 환경 변수, dir }
 */
export async function openLogin([bin, ...pre], args, { env, home }) {
  if (home) await mkdir(home.dir, { recursive: true, mode: 0o700 });
  const q = (s) => (/^[\w./:-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);
  if (process.platform !== 'win32')
    return { type: [...(home ? [`${home.name}=${q(home.dir)}`] : []), ...[bin, ...pre, ...args].map(q)].join(' ') };
  const p = spawn(bin, [...pre, ...args], {
    env: home ? { ...env, [home.name]: home.dir } : env,
    detached: true, // 윈도우에서는 새 창을 뜻한다
    stdio: 'ignore',
    windowsHide: false,
  });
  return new Promise((ok, no) => {
    p.on('error', () => no(new Error('로그인 창을 열지 못했다')));
    p.on('spawn', () => {
      p.unref();
      ok({ opened: true });
    });
  });
}
