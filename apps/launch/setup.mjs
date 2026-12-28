// 처음 켤 때의 설정. 이 컴퓨터에서만 열리는 화면으로 하나씩 묻고, 다 정하면 닫는다. 열쇠는 이 화면으로 받지 않는다
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { openClaude } from '../../packages/agents/claude.mjs';
import { openCodex } from '../../packages/agents/codex.mjs';
import { boxEnv, openLogin } from '../../packages/agents/run.mjs';
import { openSettings } from '../../packages/agents/settings.mjs';
import { ENGINES } from '../../packages/protocol/agents.mjs';
import { ROOT } from '../server/config.mjs';
const HOST = '127.0.0.1',
  js = 'text/javascript; charset=utf-8',
  PAGES = {
    '/': ['apps/launch/setup/index.html', 'text/html; charset=utf-8'],
    '/setup.js': ['apps/launch/setup/setup.js', js],
    '/setup.css': ['apps/launch/setup/setup.css', 'text/css; charset=utf-8'],
    '/icon.ico': ['installer/ops.ico', 'image/x-icon'],
    '/village.svg': ['apps/launch/setup/village.svg', 'image/svg+xml'],
    '/fonts/PretendardVariable.woff2': ['apps/studio/fonts/PretendardVariable.woff2', 'font/woff2'],
  };
/** 공식 설치 명령. 화면에 그대로 보여 주고, 사람이 누를 때만 새 창에서 돌린다 */
export const GET = {
  claude: 'irm https://claude.ai/install.ps1 | iex',
  codex: 'irm https://chatgpt.com/codex/install.ps1 | iex',
};
class No extends Error {}
/** git이 한 말에서 사람이 알아들을 까닭을 고른다 */
export const whyNot = (t) =>
  /not found|403|denied/i.test(t)
    ? 'GitHub에 로그인한 계정이 게임을 볼 수 없어요. 게임 저장소를 볼 수 있는 계정으로 다시 해 봐요'
    : /Authentication|could not read|cancel|terminal prompts/i.test(t)
      ? 'GitHub 로그인이 끝나지 않았어요. 다시 누르면 로그인 창이 떠요'
      : /resolve host|connect|timed out|network/i.test(t)
        ? '인터넷에 닿지 않아요. 연결을 보고 다시 해 봐요'
        : '게임을 받지 못했어요. 잠시 뒤에 다시 해 봐요';
export const fetching = (env) =>
  new Promise((ok) =>
    execFile(process.execPath, [join(ROOT, 'apps/server/fetch.mjs')], { env, maxBuffer: 1e7 }, (e, out, err) => {
      if (e) console.error(err);
      ok(e ? whyNot(err) : null);
    }),
  );
/** 다 정할 때까지 기다린다. 돌려주는 것: { service: 진짜 게임에 지금 잇는가, update: 새 판을 저절로 받는가 } */
export async function setup(
  c,
  {
    fetch = fetching,
    platform = process.platform,
    env = process.env,
    open = (k) => (k === 'claude' ? openClaude : openCodex)({ command: c[k], dir: join(c.work, 'agent') }),
    run = openLogin,
    app = false, // 검은 창 없이 켰는가
    ready = () => {},
  } = {},
) {
  const settings = await openSettings(join(c.work, 'agents.json'), { root: ROOT, work: c.work }),
    game = { state: existsSync(join(c.game, '.git')) ? 'done' : 'none', why: '' },
    live = new Set(),
    seen = {};
  let done, url;
  const over = new Promise((ok) => (done = ok));
  const look = async (k) => {
    const e = open(k); // 방금 깔았을 수 있으므로 볼 때마다 다시 찾는다
    live.add(e);
    try {
      const { version, login, why } = await e.look(settings.home(k));
      seen[k] = { version, login, why };
    } finally {
      live.delete(e);
      await e.close?.();
    }
  };
  const state = () => ({
    setup: true,
    app,
    installed: existsSync(join(ROOT, 'installed.txt')),
    game,
    engines: seen,
    settings: settings.get(),
    own: Object.fromEntries(ENGINES.map((k) => [k, join(c.work, 'home', k)])),
    get: GET,
    windows: platform === 'win32',
  });
  const act = {
    async game() {
      if (game.state === 'working') return;
      Object.assign(game, { state: 'working', why: '' });
      fetch(env).then((why) => Object.assign(game, why ? { state: 'failed', why } : { state: 'done' }));
    },
    look: ({ engine }) => look(engine),
    /** 고른 엔진을 온 팀에 쓰고, 그 홈 폴더를 정한다 */
    async use({ engine, home, dir }) {
      const x = structuredClone(settings.get());
      x[engine] = { home, dir };
      x.engine = engine;
      for (const a of x.team) if (a.engine !== engine) Object.assign(a, { engine, model: '', effort: '' });
      const no = await settings.set(x);
      if (no) throw new No(no);
      await look(engine);
    },
    async login({ engine }) {
      const e = open(engine);
      return e.login(settings.home(engine)).catch((x) => {
        throw new No(x.message);
      });
    },
    async get({ engine }) {
      if (platform !== 'win32') throw new No('윈도우에서만 바로 깔 수 있어요. 적힌 명령을 터미널에 붙여 넣어요');
      return run(['powershell.exe'], ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', GET[engine]], {
        env: boxEnv(env),
      });
    },
    async done({ service, update }) {
      if (game.state !== 'done') throw new No('게임을 먼저 받아요');
      setTimeout(() => done({ service: service === true, update: update !== false }), 50); // 답을 먼저 보낸다
    },
  };
  const json = (r, code, x) => {
    r.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    r.end(JSON.stringify(x));
  };
  const s = createServer(async (q, r) => {
    try {
      if ('http://' + q.headers.host !== url) return json(r, 403, { why: '이 주소로는 열 수 없다' });
      const path = new URL(q.url, url).pathname;
      if (q.method === 'GET') {
        if (path === '/api/state') return json(r, 200, state());
        if (!PAGES[path]) return json(r, 404, { why: '없다' });
        const [f, type] = PAGES[path];
        r.writeHead(200, {
          'content-type': type,
          'cache-control': 'no-store',
          'content-security-policy':
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
        });
        return r.end(await readFile(join(ROOT, f)));
      }
      if (q.method !== 'POST' || q.headers.origin !== url || !q.headers['content-type']?.startsWith('application/json'))
        return json(r, 403, { why: '이 화면에서 온 요청이 아니다' });
      let t = '';
      for await (const d of q.setEncoding('utf8')) if ((t += d).length > 1e4) throw new No('너무 길다');
      const m = JSON.parse(t || '{}'),
        k = path.slice(11);
      if (!path.startsWith('/api/setup/') || !Object.hasOwn(act, k)) return json(r, 404, { why: '없다' });
      if (['look', 'use', 'login', 'get'].includes(k) && !ENGINES.includes(m.engine)) throw new No('모르는 엔진');
      const x = await act[k](m);
      json(r, 200, { ...state(), ...x });
    } catch (e) {
      if (!(e instanceof No)) console.error(e);
      if (!r.headersSent) json(r, 400, { why: e instanceof No ? e.message : '잘못되었어요. 다시 해 봐요' });
    }
  });
  await new Promise((ok, no) => s.on('error', no).listen(c.port, HOST, ok));
  url = `http://${HOST}:${s.address().port}`;
  ready(url);
  const x = await over;
  for (const e of live) await e.close?.();
  await new Promise((ok) => (s.close(ok), s.closeAllConnections()));
  return x;
}
