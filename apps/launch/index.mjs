// 두 번 눌러 켜기(start.cmd). 차례대로 살피고, 막힌 곳과 할 일을 말하고, 다시 해 볼 수 있게 한다.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config, ROOT } from '../server/config.mjs';
import { trustSystem } from '../server/certs.mjs';
import { start } from '../server/index.mjs';
import { takeKey } from '../../packages/service/index.mjs';
import { connect } from './connect.mjs';
import { openVault } from './vault.mjs';
import { askHidden, askLine } from './ask.mjs';
import { setup } from './setup.mjs';
import { again, update } from './update.mjs';
export class Stop extends Error {}
const say = (t) => console.log(t);
const json = async (f) => {
  try {
    return JSON.parse(await readFile(f, 'utf8'));
  } catch {
    return {};
  }
};
const keep = async (work, x) => {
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
    return typeof x.game === 'string' || x.setup === true;
  } catch {
    return false;
  }
};
const show = (url) => {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]]
      : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => say(`브라우저에서 ${url} 을 연다`))
    .unref();
};
// 바탕화면에 「부족의 신 운영툴」을 한 번 만들어 둔다. 지웠으면 다시 만들지 않는다
const shortcut = async (work) => {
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
async function main(env, renew = false, first = false) {
  const c = config();
  if (await running(c.port)) {
    say('이미 켜져 있다. 화면을 연다');
    show(`http://127.0.0.1:${c.port}`);
    return null;
  }
  if (spawnSync('git', ['--version'], { stdio: 'ignore' }).status !== 0)
    throw new Stop('Git이 없다. https://git-scm.com 에서 받아 깔고, 이 창을 닫았다가 다시 켠다');
  let fresh = false;
  if (first) {
    say('처음 설정을 연다. 브라우저의 화면에서 하나씩 정한다. 이 창은 닫지 않는다');
    const x = await setup(c, { ready: (url) => (say(`    화면이 뜨지 않으면 ${url} 을 연다`), show(url)) });
    await keep(c.work, { setup: true, later: !x.service, update: x.update });
    fresh = true;
  }
  say('1/3 새 게임을 받는다');
  if (!fresh && !fetchGame(c)) say('    새 게임을 받지 못했다. 받아 둔 게임으로 켠다');
  say('2/3 진짜 게임에 잇는다');
  const vault = openVault(),
    { url = '', later = false } = await json(join(c.work, 'launch.json')),
    skip = later && !renew && !env.key, // 「나중에」를 골랐으면 켤 때마다 묻지 않는다
    at = await connect({
      env,
      url: skip ? '' : url,
      renew,
      vault,
      ask: skip ? async () => '' : askLine,
      hidden: askHidden,
      say,
      tty: !!process.stdin.isTTY,
    });
  if (at.url) await keep(c.work, { url: at.url, later: false }); // 주소만 적어 둔다
  say('3/3 게임을 짓는다. 1분쯤 걸릴 수 있다');
  const { s, old } = await openBuilt(c, { service: at.service });
  if (old) say('    새 게임이 지어지지 않아 지난번에 잘 된 게임으로 켰다');
  await shortcut(c.work);
  say(`\n켜졌다: ${s.studio}\n이 창을 닫으면 운영툴도 꺼진다.`);
  if (!fresh) show(s.studio); // 설정을 하던 화면이 저절로 작업대로 바뀐다
  return { s, vault, saved: at.saved };
}
/** 켜진 동안 이 창에서 열쇠를 바꾸거나 지운다. 다시 켜야 하면 true */
export async function tend({ vault, saved }, { ask, say }) {
  for (;;) {
    const a = (
      await ask(
        saved
          ? '열쇠를 바꾸려면 1, 저장한 열쇠를 지우려면 2를 누르고 Enter: '
          : '열쇠를 새로 넣으려면 1을 누르고 Enter: ',
      )
    ).trim();
    if (a === '1') return true;
    if (a === '2' && saved)
      try {
        vault.drop();
        saved = false;
        say('    지웠다. 지금 켜 둔 동안에는 그대로 쓰고, 다음에 켤 때 다시 묻는다');
      } catch (e) {
        say(`    ${e.message}`);
      }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--check')) {
    console.log('ok'); // 새 판을 바꿔 끼우기 전에, 켜지는지만 본다
    process.exit(0);
  }
  trustSystem();
  {
    const c = config();
    if (!(await running(c.port)) && (await update({ root: ROOT, work: c.work, say })))
      process.exit(await again(ROOT, process.argv.slice(2)));
  }
  let env = takeKey(), // 뒤에 켜는 git 같은 프로그램에 열쇠가 넘어가지 않게 먼저 꺼낸다
    renew = false,
    first = await isNew(config().work);
  for (;;)
    try {
      const on = await main(env, renew, first);
      first = false;
      if (!on) process.exit(0);
      if (!process.stdin.isTTY) break;
      await tend(on, { ask: askLine, say });
      await on.s.close();
      env = {};
      renew = true;
    } catch (e) {
      say(`\n멈췄다: ${e instanceof Stop ? e.message : e.message.slice(0, 300)}`);
      if (!process.stdin.isTTY) process.exit(1);
      await askLine('Enter를 누르면 다시 해 본다. 그만두려면 창을 닫는다 ');
    }
}
