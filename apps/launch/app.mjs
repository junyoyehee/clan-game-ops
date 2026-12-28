// 앱처럼 켜기. 검은 창 없이 켜고, 하는 일과 물음은 모두 화면으로 보인다. 화면을 닫으면 운영툴도 끈다
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as rest } from 'node:timers/promises';
import { openService } from '../../packages/service/index.mjs';
import { ROOT } from '../server/config.mjs';
import { look } from './connect.mjs';
import { openDoor } from './door.mjs';
import { fetching, setup } from './setup.mjs';
import { json, keep, openBuilt, other, quit, relink, running, shortcut, show, Stop } from './steps.mjs';
import { again, update } from './update.mjs';
import { openVault } from './vault.mjs';
const QUIET = 20000; // 열린 화면이 하나도 없이 이만큼 지나면 끈다. 새로 고치는 사이는 넘긴다
/** 손으로 적은 주소를 다듬는다. https를 빼고 적어도 알아듣는다 */
export const tidy = (t) => {
  const x = String(t ?? '').trim();
  return x && !/^[a-z]+:\/\//i.test(x) ? 'https://' + x : x;
};
/**
 * 진짜 게임에 잇는다. 저장한 열쇠로 되면 묻지 않는다.
 * had: 지금 이어져 있는 것. 다시 묻다가 그만두면 그대로 쓴다
 */
export async function link({
  env = {},
  url = '',
  later = false,
  renew = false,
  had = null,
  vault,
  door,
  open = openService,
}) {
  let at = env.url || url,
    key = env.key || '',
    stored = false,
    why = '';
  if (at && vault.on)
    try {
      const k = vault.read(at);
      stored = !!k;
      key ||= k;
    } catch (e) {
      why = e.message;
    }
  const none = { service: open(), url: '', later: false };
  if (!renew) {
    if (at && key) {
      const service = open({ url: at, key }),
        x = await look(service);
      if (x.ok) return { service, url: at };
      why = x.text;
    } else if (!at && later) return none;
  }
  for (;;) {
    const a = await door.ask({ kind: 'link', url: at, why, stored, had: !!had, vault: vault.on, keyed: !!key });
    why = '';
    if (a.do === 'skip') return had ?? { ...none, later: !url }; // 전에 이은 적이 있으면 이번만 넘긴다
    if (a.do === 'drop') {
      try {
        vault.drop();
        stored = false;
        key = '';
        why = '저장한 열쇠를 지웠다';
      } catch (e) {
        why = e.message;
      }
      continue;
    }
    const to = tidy(a.url);
    if (to !== at) key = ''; // 다른 주소로는 앞의 열쇠를 보내지 않는다
    at = to;
    key = String(a.key ?? '').trim() || key;
    const service = open({ url: at, key }),
      x = await look(service);
    if (!x.ok) {
      why = x.text;
      continue;
    }
    if (vault.on)
      try {
        if (a.save === true) vault.save(at, key);
        else if (stored) vault.drop();
      } catch {
        /* 저장하지 못해도 이번에는 쓴다. 다음에 다시 묻는다 */
      }
    return { service, url: at };
  }
}
/** 화면을 모두 닫을 때까지, 또는 화면에서 시킬 때까지 기다린다 */
const until = async (s, asked) => {
  for (;;) {
    const x = await Promise.race([asked, rest(3000)]);
    if (x) return x;
    if (s.idle() > QUIET) return 'quit';
  }
};
/** 돌려주는 것은 끝낼 때의 번호. 0이면 잘 끝났다 */
export async function runApp({ c, env, first, args }) {
  const { version } = await json(join(ROOT, 'package.json')),
    vault = openVault(),
    here = `http://127.0.0.1:${c.port}`,
    see = (url) => show(url, { app: true });
  let door = null,
    seen = false, // 창을 이미 띄웠는가
    had = null,
    renew = false,
    looked = false;
  process.env.GIT_TERMINAL_PROMPT = '0'; // 보이지 않는 창에서 묻고 기다리지 않게 한다
  const enter = async (port = c.port) => {
    door ??= await openDoor(port, { version, quit: () => process.exit(0) });
    if (!seen) see(door.url);
    seen = true;
  };
  const leave = async () => {
    await door?.close();
    door = null;
  };
  for (;;)
    try {
      if (!door && (await running(c.port))) {
        const old = await other(c.port, version);
        if (old === null) {
          see(here);
          return 0;
        }
        await enter(0);
        for (let ok = false; !ok;) {
          await door.ask({ kind: 'old', old });
          door.line('옛 운영툴을 끄는 중');
          if (!(ok = await quit(c.port))) door.line('옛 운영툴이 꺼지지 않았다');
        }
        const was = door;
        door = null;
        await enter();
        was.go(here);
        setTimeout(() => was.close(), 10000).unref();
      }
      await enter();
      if (!looked) {
        door.step(0);
        looked = true;
        if (await update({ root: ROOT, work: c.work, say: door.line })) {
          await leave();
          return again(ROOT, args);
        }
      }
      if (spawnSync('git', ['--version'], { stdio: 'ignore', windowsHide: true }).status !== 0)
        throw new Stop('Git이 없다. https://git-scm.com 에서 받아 깔고 다시 해 본다');
      let fresh = false;
      if (first) {
        await leave();
        const x = await setup(c, { app: true });
        await keep(c.work, { setup: true, later: !x.service, update: x.update });
        first = false;
        fresh = true;
        await enter();
      }
      if (!fresh && !renew) {
        door.step(1, 'GitHub 로그인 창이 뜨면 게임을 볼 수 있는 계정으로 로그인한다');
        const why = await fetching({ ...process.env, OPS_KEY: '' });
        if (why && !(await json(join(c.work, 'launch.json'))).good) throw new Stop(why);
      }
      door.step(2);
      const { url = '', later = false } = await json(join(c.work, 'launch.json')),
        at = await link({ env, url, later, renew, had, vault, door });
      env = {};
      if (at.url) await keep(c.work, { url: at.url, later: false });
      else if (at.later) await keep(c.work, { later: true });
      had = at.url ? at : null;
      door.step(3, '1분쯤 걸릴 수 있다');
      let tell;
      const asked = new Promise((ok) => (tell = ok));
      await rest(renew || fresh ? 1200 : 0); // 화면이 다음 할 일을 볼 틈
      await leave();
      const { s } = await openBuilt(c, {
        service: at.service,
        app: { quit: () => tell('quit'), link: () => tell('link') },
      });
      await shortcut(c.work);
      await relink(c.work);
      const what = await until(s, asked);
      await s.close();
      if (what === 'quit') return 0;
      renew = true;
    } catch (e) {
      if (e.code === 'EADDRINUSE') await enter(0);
      else await enter().catch(() => enter(0));
      await door.ask({
        kind: 'stop',
        why:
          e.code === 'EADDRINUSE'
            ? `포트 ${e.port}을 다른 프로그램이 쓰고 있다. 그 프로그램을 끄고 다시 해 본다`
            : e instanceof Stop
              ? e.message
              : e.message.slice(0, 300),
      });
      if (door.url !== here) {
        const was = door;
        door = null;
        try {
          await enter();
          was.go(here);
          setTimeout(() => was.close(), 10000).unref();
        } catch {
          door = was;
        }
      }
    }
}
