// 두 번 눌러 켜기(start.cmd). 차례대로 살피고, 막힌 곳과 할 일을 말하고, 다시 해 볼 수 있게 한다.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config, ROOT } from '../server/config.mjs';
import { trustSystem } from '../server/certs.mjs';
import { takeKey } from '../../packages/service/index.mjs';
import { connect } from './connect.mjs';
import { openVault } from './vault.mjs';
import { askHidden, askLine } from './ask.mjs';
import { setup } from './setup.mjs';
import { again, update } from './update.mjs';
import { runApp } from './app.mjs';
import {
  fetchGame,
  isNew,
  json,
  keep,
  openApp,
  openBuilt,
  other,
  quit,
  running,
  say,
  shortcut,
  show,
  Stop,
  toApp,
} from './steps.mjs';
export { fetchGame, isNew, openBuilt, other, quit, running, Stop };
async function main(env, renew = false, first = false) {
  const c = config();
  const { version } = await json(join(ROOT, 'package.json'));
  say(`부족의 신 운영툴 v${version}`);
  if (await running(c.port)) {
    const old = await other(c.port, version);
    if (old === null) {
      say('이미 켜져 있다. 화면을 연다');
      show(`http://127.0.0.1:${c.port}`);
      return null;
    }
    say(`다른 버전의 운영툴(${old ? `v${old}` : '버전 표시가 없는 옛것'})이 이미 켜져 있다.`);
    if (!process.stdin.isTTY) throw new Stop('그 운영툴을 끄고 다시 켠다');
    await askLine('Enter를 누르면 그것을 끄고 이것을 켠다. 그만두려면 이 창을 닫는다 ');
    if (!(await quit(c.port))) throw new Stop('옛 운영툴을 끄지 못했다. 그 검은 창을 직접 닫는다');
    say('    껐다. 열려 있던 옛 화면은 닫는다');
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
  say(
    `\n켜졌다: ${s.studio}\n이제 브라우저에서 쓴다. 이 창에서는 더 할 일이 없다.\n이 창은 그대로 둔다. 닫으면 운영툴도 꺼진다.\n`,
  );
  if (!fresh) show(s.studio); // 설정을 하던 화면이 저절로 작업대로 바뀐다
  return { s, vault, saved: at.saved };
}
/** 켜진 동안 이 창에서 열쇠를 바꾸거나 지운다. 다시 켜야 하면 true */
export async function tend({ vault, saved }, { ask, say }) {
  for (;;) {
    const a = (
      await ask(
        saved
          ? '(열쇠를 바꾸고 싶을 때만 1, 지우고 싶을 때만 2를 누르고 Enter) '
          : '(진짜 게임의 열쇠를 넣고 싶을 때만 1을 누르고 Enter) ',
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
  if (process.env.OPS_APP === '1') {
    const c = config();
    process.exit(await runApp({ c, env: takeKey(), first: await isNew(c.work), args: process.argv.slice(2) }));
  }
  if (toApp()) {
    say('운영툴을 연다. 이 창은 저절로 닫힌다');
    openApp(process.argv.slice(2));
    process.exit(0);
  }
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
