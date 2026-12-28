// 켜는 데 쓰는 일들. 검은 창으로 켜기(index.mjs)와 앱처럼 켜기(app.mjs)가 함께 쓴다
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, win32 } from 'node:path';
import { ROOT } from '../server/config.mjs';
import { start } from '../server/index.mjs';
export class Stop extends Error {}
export const say = (t) => console.log(t);
export const json = async (f) => {
  try {
    return JSON.parse(await readFile(f, 'utf8'));
  } catch {
    return {};
  }
};
export const keep = async (work, x) => {
  await mkdir(work, { recursive: true });
  const f = join(work, 'launch.json');
  await writeFile(f, JSON.stringify({ ...(await json(f)), ...x }, null, 1));
};
/** 새 게임을 받는다. 못 받으면 받아 둔 게임으로 켠다 */
export function fetchGame(c, run = execFileSync) {
  try {
    run(process.execPath, [join(ROOT, 'apps/server/fetch.mjs')], { stdio: 'inherit' });
    return true;
  } catch {
    if (!existsSync(join(c.game, '.git')))
      throw new Stop('게임을 받지 못했다. 인터넷과, GitHub에 로그인한 계정이 게임을 볼 수 있는지 본다');
    return false;
  }
}
/** 켜고 게임을 끝까지 지어 본다. 새 게임이 지어지지 않으면 지난번에 잘 된 게임으로 켠다 */
export async function openBuilt(c, opt, begin = start) {
  const once = async (c) => {
    const s = await begin(c, opt);
    try {
      const r = await fetch(s.play, { signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error('게임이 지어지지 않았다');
      await r.arrayBuffer();
    } catch (e) {
      await s.close();
      throw e;
    }
    return s;
  };
  const { good } = await json(join(c.work, 'launch.json'));
  try {
    const s = await once(c);
    await keep(c.work, { good: s.game.commit });
    return { s, old: false };
  } catch (e) {
    if (e.code === 'EADDRINUSE')
      throw new Stop(`포트 ${e.port}을 다른 프로그램이 쓰고 있다. 그 프로그램을 끄고 다시 해 본다`);
    if (!/^[0-9a-f]{40}$/.test(good ?? '')) throw new Stop(`게임을 열지 못했다: ${e.message.slice(0, 300)}`);
    return { s: await once({ ...c, ref: good, want: c.ref }), old: true };
  }
}
/** 이미 켜 둔 작업대가 있는가 */
export const running = async (port) => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(1500) });
    const x = r.ok && (await r.json());
    return typeof x.game === 'string' || x.setup === true || x.door === true;
  } catch {
    return false;
  }
};
/** 켜져 있는 것이 이 폴더의 버전과 다르면 그 버전. 버전을 말할 줄 모르는 옛것은 '' */
export const other = async (port, mine) => {
  const ask = (path) => fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(1500) });
  try {
    const x = await (await ask('/api/state')).json();
    if (x.setup === true || x.door === true) return null; // 처음 설정을 하거나 켜는 중이다
    const r = await ask('/api/version'),
      v = r.ok ? ((await r.json()).v ?? '') : '';
    return v === mine ? null : /^[\d.]{1,12}$/.test(v) ? v : '';
  } catch {
    return '';
  }
};
/** 그 자리를 쓰는 옛 운영툴을 끈다. node로 켠 것만 끄고, 꺼졌는지 본다 */
export async function quit(port, run = spawnSync) {
  if (process.platform === 'win32')
    run(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Get-NetTCPConnection -LocalPort ${+port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Get-Process -Id $_.OwningProcess } | Where-Object ProcessName -eq 'node' | Stop-Process -Force`,
      ],
      { stdio: 'ignore', windowsHide: true },
    );
  else {
    const l = run('lsof', ['-a', '-c', 'node', '-t', `-iTCP:${+port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
    for (const id of (l.stdout ?? '').split('\n').filter((x) => /^\d+$/.test(x))) process.kill(+id);
  }
  for (let i = 0; i < 10; i++) {
    if (!(await running(port))) return true;
    await new Promise((ok) => setTimeout(ok, 300));
  }
  return false;
}
// 바탕화면에 「부족의 신 운영툴」을 한 번 만들어 둔다. 지웠으면 다시 만들지 않는다
export const shortcut = async (work) => {
  if (process.platform !== 'win32' || existsSync(join(ROOT, 'installed.txt'))) return; // 설치 파일이 이미 만들었다
  if ((await json(join(work, 'launch.json'))).shortcut) return;
  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(ROOT, 'apps/launch/shortcut.ps1')],
    {
      env: { ...process.env, OPS_NAME: '부족의 신 운영툴', OPS_FILE: join(ROOT, 'start.cmd'), OPS_DIR: ROOT },
      encoding: 'utf8',
    },
  );
  if (r.status !== 0) say('    바탕화면에 바로가기를 만들지 못했다. 이 폴더의 start.cmd로 켠다');
  if (process.env.CI && r.status !== 0) say(r.stderr);
  if (r.status === 0) {
    await keep(work, { shortcut: true });
    say('바탕화면에 「부족의 신 운영툴」을 만들었다. 다음부터는 그것을 두 번 누른다');
  }
};
/** 처음 켰는가. 전에 잘 켠 적이 있으면 묻지 않는다. --setup을 주면 다시 묻는다 */
export const isNew = async (work, { argv = process.argv, ci = process.env.CI, force = process.env.OPS_SETUP } = {}) => {
  if (argv.includes('--setup') || force === '1') return true;
  const { setup, good } = await json(join(work, 'launch.json'));
  return !ci && !setup && !good;
};
/** 화면을 연다. 앱처럼 켰으면 주소창이 없는 창으로 연다 */
export function show(url, { app = false, platform = process.platform, env = process.env, has = existsSync } = {}) {
  const own = app && platform === 'win32' ? browserOf(env, has) : null,
    [cmd, args] = own
      ? [own, [`--app=${url}`, '--no-first-run', '--window-size=1500,950']]
      : platform === 'win32'
        ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]]
        : [platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => (own ? show(url) : say(`브라우저에서 ${url} 을 연다`)))
    .unref();
}
/** 주소창 없는 창을 띄울 수 있는 브라우저. 윈도우에는 Edge가 늘 있다 */
export const browserOf = (env, has = existsSync) =>
  ['Microsoft\\Edge\\Application\\msedge.exe', 'Google\\Chrome\\Application\\chrome.exe']
    .flatMap((f) =>
      ['ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA'].filter((k) => env[k]).map((k) => win32.join(env[k], f)),
    )
    .find((f) => has(f)) ?? null;
/** 두 번 눌러 켠 것이면 앱으로 넘긴다. 검은 창으로 보고 싶으면 --window를 준다 */
export const toApp = ({
  platform = process.platform,
  tty = process.stdin.isTTY,
  argv = process.argv,
  env = process.env,
} = {}) => platform === 'win32' && !!tty && !env.CI && !argv.includes('--window');
/** 검은 창 없이 켠다 */
export const openApp = (args = []) =>
  spawn('wscript.exe', [join(ROOT, 'apps/launch/open.wsf'), ...args], {
    cwd: ROOT,
    stdio: 'ignore',
    detached: true,
  }).unref();
/** 바로가기가 검은 창 없이 켜게 바꾼다. 한 번만 하고, 못 해도 켜는 데는 상관없다 */
export const relink = async (work) => {
  if (process.platform !== 'win32' || (await json(join(work, 'launch.json'))).links === 1) return;
  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(ROOT, 'apps/launch/relink.ps1')],
    {
      env: { ...process.env, OPS_NAME: '부족의 신 운영툴', OPS_PLAIN: '검은 창으로 켜기', OPS_DIR: ROOT },
      encoding: 'utf8',
      windowsHide: true,
    },
  );
  if (process.env.CI && r.status !== 0) say(r.stderr);
  if (r.status === 0) await keep(work, { links: 1 });
};
