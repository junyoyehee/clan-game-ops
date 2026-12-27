// 두 번 눌러 켜기(start.cmd). 차례대로 살피고, 막힌 곳과 할 일을 말하고, 다시 해 볼 수 있게 한다.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config, ROOT } from '../server/config.mjs';
import { trustSystem } from '../server/certs.mjs';
import { start } from '../server/index.mjs';
import { openService, takeKey } from '../../packages/service/index.mjs';
import { askHidden, askLine } from './ask.mjs';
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
    return { s: await once({ ...c, ref: good }), old: true };
  }
}
/** 이미 켜 둔 작업대가 있는가 */
export const running = async (port) => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(1500) });
    return r.ok && typeof (await r.json()).game === 'string';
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
  if (process.platform !== 'win32' || (await json(join(work, 'launch.json'))).shortcut) return;
  const r = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      "$s = New-Object -ComObject WScript.Shell; $l = $s.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) ($env:OPS_NAME + '.lnk'))); $l.TargetPath = $env:OPS_FILE; $l.WorkingDirectory = $env:OPS_DIR; $l.Save()",
    ],
    {
      env: { ...process.env, OPS_NAME: '부족의 신 운영툴', OPS_FILE: join(ROOT, 'start.cmd'), OPS_DIR: ROOT },
      stdio: 'ignore',
    },
  );
  if (r.status === 0) {
    await keep(work, { shortcut: true });
    say('바탕화면에 「부족의 신 운영툴」을 만들었다. 다음부터는 그것을 두 번 누른다');
  }
};
/** 진짜 게임의 주소와 열쇠. 주소만 이 컴퓨터에 적어 두고, 열쇠는 켤 때마다 묻고 어디에도 적지 않는다 */
async function askService(c, env) {
  if (env.key) return env;
  let url = env.url || (await json(join(c.work, 'launch.json'))).url || '';
  if (!url) {
    url = (await askLine('진짜 게임의 주소 (시험 마을만 쓰려면 그냥 Enter): ')).trim();
    if (!url) return { url: '', key: '' };
  }
  const key = (await askHidden('열쇠를 붙여 넣고 Enter (시험 마을만 쓰려면 그냥 Enter): ')).trim();
  return { url, key };
}
/** 읽기만 해서 이어졌는지 본다. 아무것도 보내지 않는다 */
export async function look(service) {
  const { why } = service.state();
  if (why) return { ok: false, text: why };
  try {
    const { named } = await service.open();
    return { ok: true, text: named ? '이어졌다. 선물을 보낼 수 있다' : '이어졌다. 이름 등록이 끝난 뒤에 보낼 수 있다' };
  } catch (e) {
    return { ok: false, text: e.message };
  }
}
async function main(env) {
  const c = config();
  if (await running(c.port)) {
    say('이미 켜져 있다. 화면을 연다');
    show(`http://127.0.0.1:${c.port}`);
    return null;
  }
  if (spawnSync('git', ['--version'], { stdio: 'ignore' }).status !== 0)
    throw new Stop('Git이 없다. https://git-scm.com 에서 받아 깔고, 이 창을 닫았다가 다시 켠다');
  say('1/3 새 게임을 받는다');
  if (!fetchGame(c)) say('    새 게임을 받지 못했다. 받아 둔 게임으로 켠다');
  say('2/3 진짜 게임에 잇는다');
  let service;
  for (;;) {
    const at = await askService(c, env);
    service = openService(at);
    if (!at.key) {
      say('    시험 마을만 쓴다');
      break;
    }
    const x = await look(service);
    say('    ' + x.text);
    if (x.ok) {
      await keep(c.work, { url: at.url });
      break;
    }
    const a = (await askLine('    Enter: 다시 넣기, 1: 주소부터 다시, 2: 시험 마을만 쓰기 ')).trim();
    env = { url: a === '1' ? '' : at.url, key: '' };
    if (a === '1') await keep(c.work, { url: '' });
    if (a === '2') {
      service = openService();
      break;
    }
  }
  say('3/3 게임을 짓는다. 1분쯤 걸릴 수 있다');
  const { s, old } = await openBuilt(c, { service });
  if (old) say('    새 게임이 지어지지 않아 지난번에 잘 된 게임으로 켰다');
  await shortcut(c.work);
  say(`\n켜졌다: ${s.studio}\n이 창을 닫으면 운영툴도 꺼진다.`);
  show(s.studio);
  return s;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  trustSystem();
  const env = takeKey(); // 뒤에 켜는 git 같은 프로그램에 열쇠가 넘어가지 않게 먼저 꺼낸다
  for (;;)
    try {
      if (!(await main(env))) process.exit(0);
      break;
    } catch (e) {
      say(`\n멈췄다: ${e instanceof Stop ? e.message : e.message.slice(0, 300)}`);
      if (!process.stdin.isTTY) process.exit(1);
      await askLine('Enter를 누르면 다시 해 본다. 그만두려면 창을 닫는다 ');
    }
}
