// 내 컴퓨터에서만 도는 서버. 작업대와 게임을 서로 다른 주소(포트)로 내보내 저장 칸과 권한을 나눈다.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config, ROOT, RUN } from './config.mjs';
import { trustSystem } from './certs.mjs';
import { openGame } from './game.mjs';
import { openDraft, Refused } from './draft.mjs';
import { openCatalog } from './catalog.mjs';
import { learnWeather } from '../../packages/gm/index.mjs';
import { openGm } from './gm.mjs';
import { openKnow } from './know.mjs';
import { openVersion } from './version.mjs';
import { openGameVersion } from './game-version.mjs';
import { answer, openTeam } from './team.mjs';
import { openClaude } from '../../packages/agents/claude.mjs';
import { openCodex } from '../../packages/agents/codex.mjs';
import { openSettings } from '../../packages/agents/settings.mjs';
import { ENGINES } from '../../packages/protocol/agents.mjs';
import { openCustomers } from '../../packages/customers/index.mjs';
import { forStudio } from '../../packages/protocol/index.mjs';
import { inject } from '../../packages/game-bridge/inject.mjs';
import { PAGES } from '../studio/files.mjs';
import { openService, ServiceError, takeKey } from '../../packages/service/index.mjs';
import { openStats, StatsError } from '../../packages/stats/index.mjs';
import { practice } from '../../packages/stats/practice.mjs';
import { marksOf } from '../../packages/stats/marks.mjs';
import { draftIssue, sendIssue } from '../../packages/github/issue.mjs';
const HOST = '127.0.0.1';
/** 작업대를 연다. 새 게임을 받으면 같은 주소에서 다시 열고, 열리지 않으면 쓰던 게임으로 돌아온다 */
export async function start(c = config(), { service = openService(takeKey()), ...opt } = {}) {
  const want = c.want ?? c.ref;
  let cur,
    busy = false; // 새 게임으로 다시 여는 중인가
  const swap = async (to) => {
    busy = true;
    const at = { ...c, want, port: +new URL(cur.studio).port, gamePort: +new URL(cur.play).port },
      old = cur.game.commit;
    await cur.close();
    try {
      cur = await open({ ...at, ref: want }, { ...opt, service, swap, tried: { to, ok: true } });
      const r = await fetch(cur.play, { signal: AbortSignal.timeout(180000) });
      await r.arrayBuffer();
      if (!r.ok) {
        await cur.close();
        throw new Error('새 게임이 열리지 않는다');
      }
    } catch (e) {
      console.error(`새 게임을 열지 못해 쓰던 게임으로 돌아간다: ${e.message}`);
      cur = await open({ ...at, ref: old }, { ...opt, service, swap, tried: { to, ok: false } });
    } finally {
      busy = false;
    }
  };
  cur = await open(c, { ...opt, service, swap });
  return Object.defineProperties(
    {},
    {
      ...Object.fromEntries(Object.keys(cur).map((k) => [k, { enumerable: true, get: () => cur[k] }])),
      idle: { value: () => (busy ? 0 : cur.idle()) }, // 열린 화면이 하나도 없은 지 얼마나 되었나
    },
  );
}
async function open(
  c,
  {
    send = sendIssue,
    find,
    engine = null,
    engines = null,
    service,
    swap,
    tried = null,
    live = service.version,
    app = null,
  },
) {
  const game = await openGame(c),
    cat = await openCatalog(game, c.work),
    version = await openVersion({ root: ROOT, work: c.work, find }),
    plays = await openGameVersion({ c, game, live }),
    know = await openKnow(join(c.work, 'know')),
    draft = await openDraft(game, join(c.work, 'drafts', 'camera.json'), cat);
  learnWeather(cat.weather);
  let html = null,
    builtKey = null,
    sending = false,
    changing = false;
  const built = async () => {
    const key = draft.key();
    if (key !== builtKey) {
      html = await game.build(await draft.files());
      builtKey = key;
    }
    return html;
  };
  const servers = [];
  let studio, play;
  // 서버에서 화면으로 흐르는 소식(SSE). 시험 마을은 가장 나중에 연 화면 하나에만 시킨다
  const pages = [];
  let seen = Date.now() + 90000; // 처음에는 창이 뜰 때까지 넉넉히 기다린다
  const push = (r, type, x) => r.write(`event: ${type}\ndata: ${JSON.stringify(x)}\n\n`),
    tell = (type, x) => pages.forEach((r) => push(r, type, x));
  const gm = await openGm(
    () => ({ save: { ...game.save, savedAt: Date.now() }, off: 0, wx: null }),
    game.commit,
    join(c.work, 'village.json'),
    {
      events: cat.events,
      send: (m) => {
        const r = pages.at(-1);
        if (!r) return false;
        push(r, 'game', m);
        return true;
      },
    },
  );
  const stats = openStats({
    ask: (path) => service.stats(path),
    linked: () => service.state(),
    practice,
    names: () => gm.homes() ?? {},
    marks: (from, to) => marksOf(from, to, { news: plays.state().news, events: cat.events ?? [] }),
  });
  engines ??= engine
    ? { claude: engine, codex: engine }
    : {
        claude: openClaude({ command: c.claude, dir: join(c.work, 'agent') }),
        codex: openCodex({ command: c.codex, dir: join(c.work, 'agent') }),
      };
  const settings = await openSettings(join(c.work, 'agents.json'), { root: ROOT, work: c.work }),
    // 엔진마다 { version, login, models }. 켤 때는 깔렸는지만 보고, 로그인과 모델은 설정 화면에서 본다
    ready = Object.fromEntries(
      await Promise.all(ENGINES.map(async (k) => [k, { version: await engines[k].installed(), models: [] }])),
    ),
    look = async (k) => {
      ready[k] = engines[k].look ? await engines[k].look(settings.home(k)) : ready[k];
      tell('engines', ready);
    },
    team = openTeam({
      engines,
      settings: settings.get,
      homes: settings.home,
      gm,
      customers: openCustomers(undefined, { strict: c.strict }),
      stats,
      tell,
      url: () => studio + '/mcp',
    });
  const here = () => ({
    game: play,
    weather: cat.weather,
    service: service.state(),
    app: !!app,
    run: RUN,
    open: pages.length,
  });
  const whole = () => ({ gm: gm.state(), ...team.state(), engines: ready });
  const listen = (port, handler) =>
    new Promise((ok, no) => {
      const s = createServer((q, r) =>
        handler(q, r).catch((e) => {
          const soft = e instanceof Refused || e instanceof ServiceError || e instanceof StatsError;
          if (!soft) console.error(e);
          json(r, soft ? 400 : 500, { why: soft ? e.message : '운영툴에서 잘못되었다. 다시 해 본다' });
        }),
      );
      s.on('error', no);
      s.listen(port, HOST, () => {
        servers.push(s);
        ok(`http://${HOST}:${s.address().port}`);
      });
    });
  const json = (r, code, x) => {
    if (r.headersSent) return r.end();
    r.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    r.end(JSON.stringify(x));
  };
  const body = async (q, max = 1e5) => {
    let t = '';
    q.setEncoding('utf8');
    for await (const d of q) {
      t += d;
      if (t.length > max) throw new Refused('너무 길다');
    }
    try {
      return JSON.parse(t);
    } catch {
      throw new Refused('읽을 수 없는 요청');
    }
  };
  const mine = (q, origin) => 'http://' + q.headers.host === origin; // 다른 이름으로 돌려 들어오는 요청을 막는다
  const issue = async () => {
    const rows = draft.rows();
    if (!rows.length) throw new Refused('바뀐 값이 없다');
    return draftIssue({ repo: c.repo, ref: c.ref, commit: game.commit, rows, diff: await draft.diff() });
  };
  play = await listen(c.gamePort, async (q, r) => {
    if (!mine(q, play) || q.method !== 'GET' || new URL(q.url, play).pathname !== '/')
      return json(r, 404, { why: '없다' });
    const page = inject(await built(), { studio, world: gm.world(), roots: draft.roots });
    // 게임은 바깥과 이어지지 않는다. 실제 이용자의 자료에 닿을 길이 없다
    r.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data: blob:; media-src data: blob:; connect-src 'none'; frame-ancestors ${studio}`,
    });
    r.end(page);
  });
  studio = await listen(c.port, async (q, r) => {
    if (!mine(q, studio)) return json(r, 403, { why: '이 주소로는 열 수 없다' });
    const path = new URL(q.url, studio).pathname;
    if (q.method === 'GET') {
      if (PAGES[path]) {
        const [f, type] = PAGES[path];
        r.writeHead(200, {
          'content-type': type,
          'cache-control': 'no-store',
          'content-security-policy': `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-src ${play}; frame-ancestors 'none'`,
        });
        return r.end(await readFile(join(ROOT, f)));
      }
      if (path === '/api/state') return json(r, 200, { ...draft.state(), ...here() });
      if (path === '/api/agents')
        return json(r, 200, {
          settings: settings.get(),
          engines: ready,
          own: Object.fromEntries(ENGINES.map((k) => [k, join(c.work, 'home', k)])),
        });
      if (path === '/api/version')
        return json(r, 200, {
          ...version.state(),
          game: { ...plays.state(), tried },
          engines: Object.fromEntries(ENGINES.map((k) => [k, ready[k].version])),
        });
      if (path === '/api/help') return json(r, 200, cat.help ?? {});
      if (path === '/api/issue') return json(r, 200, await issue());
      if (path === '/api/live') {
        // 지난번에 켰을 때의 탭은 저절로 다시 붙지 못하게 한다. 붙어 있으면 창을 닫아도 꺼지지 않는다
        const was = q.headers['last-event-id'];
        if (app && was && was !== RUN) return r.writeHead(204).end();
        r.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' });
        pages.push(r);
        r.write(`id: ${RUN}\n`); // 다시 붙을 때 화면이 이 이름을 말한다
        r.name = randomUUID();
        push(r, 'whole', { ...whole(), page: r.name });
        const beat = setInterval(() => r.write(': \n\n'), 20000);
        r.on('close', () => {
          clearInterval(beat);
          if (pages.includes(r)) pages.splice(pages.indexOf(r), 1);
          seen = Date.now();
        });
        return;
      }
      return json(r, 404, { why: '없다' });
    }
    // 에이전트의 도구. 브라우저가 아니라 부탁 하나 동안만 사는 열쇠를 가진 엔진만 쓴다
    if (path === '/mcp') {
      if (q.method !== 'POST' || q.headers.origin) return json(r, 405, { why: '없다' });
      const x = await team.mcp(q.headers.authorization, await body(q));
      tell('gm', gm.state());
      return answer(r, x);
    }
    if (
      q.method !== 'POST' ||
      q.headers.origin !== studio ||
      !q.headers['content-type']?.startsWith('application/json')
    )
      return json(r, 403, { why: '작업대에서 온 요청이 아니다' });
    const m = await body(q, path === '/api/game' || path === '/api/know/save' ? 2e7 : 1e5);
    if (path === '/api/game') {
      if (!forStudio(m)) throw new Refused('모르는 말');
      gm.heard(m);
      if (m.type !== 'did' && m.type !== 'no') tell('gm', gm.state());
      return json(r, 200, {});
    }
    if (path === '/api/gm') {
      try {
        return json(r, 200, await gm.run(m));
      } finally {
        tell('gm', gm.state());
      }
    }
    // 진짜 게임. 화면에 앉은 사람만 부른다. 이용자의 이름은 이 답에만 싣고 기록과 소식(SSE)에 적지 않는다
    if (path.startsWith('/api/service/')) {
      const act = {
        find: () => service.find(m ?? {}),
        ready: () => service.ready(m ?? {}, gm.gifts(), gm.tried),
        open: () => service.open(),
        crowd: () => service.crowd(m ?? {}, gm.homes()),
        reach: () => service.reach(m ?? {}),
        hold: () => service.hold(m ?? {}),
        send: () => service.send(m ?? {}),
        history: () => service.history(m?.before),
        revoke: () => service.revoke(m ?? {}),
        village: () => service.village(m ?? {}),
        past: () => service.past(m ?? {}),
        skip: () => service.skip(m ?? {}),
        floor: () => service.floor(),
        'floor-ready': () => service.floorReady(m ?? {}),
        'floor-send': () => service.floorSend(m ?? {}),
        'floor-free': () => service.floorFree(),
        'call-list': () => service.calls(),
        'call-ready': () => service.callReady(m ?? {}, gm.called),
        'call-send': () => service.callSend(m ?? {}),
        'call-revoke': () => service.callRevoke(m ?? {}),
      }[path.slice(13)];
      return act ? json(r, 200, await act()) : json(r, 404, { why: '없다' });
    }
    if (path === '/api/stats') return json(r, 200, await stats.view(m ?? {}));
    if (path === '/api/version/look') return json(r, 200, await version.look());
    if (path === '/api/version/auto') return json(r, 200, await version.auto(m?.on === true));
    if (path === '/api/version/game/look') return json(r, 200, { game: { ...(await plays.look()), tried } });
    // 새 게임으로 바꾸기. 먼저 옆에서 지어 보고, 되면 답한 뒤에 다시 연다
    if (path === '/api/version/game/take') {
      const to = plays.state().next?.to;
      if (!to || m?.to !== to) throw new Refused('새 게임을 다시 살핀 뒤에 한다');
      if (team.working()) throw new Refused('운영팀이 일하는 중이다. 끝나거나 멈춘 뒤에 바꾼다');
      if (sending || changing) throw new Refused('다른 일이 끝난 뒤에 한다');
      changing = true;
      try {
        const x = await openGame({ ...c, ref: to });
        await openCatalog(x, c.work);
        await x.build({});
      } catch (e) {
        console.error(e);
        changing = false;
        throw new Refused('새 게임이 지어지지 않아 쓰던 게임을 그대로 쓴다');
      }
      json(r, 200, { to });
      setTimeout(() => swap(to).catch((e) => (console.error(e), process.exit(1))), 100);
      return;
    }
    // 지식. 앉은 사람이 쓴 글이고 에이전트에게는 주지 않는다
    if (path.startsWith('/api/know/')) {
      const k = path.slice(10);
      return Object.hasOwn(know, k) ? json(r, 200, await know[k](m ?? {})) : json(r, 404, { why: '없다' });
    }
    if (path === '/api/say') {
      const { run } = await team.say(m ?? {});
      return json(r, 200, { run });
    }
    if (path === '/api/fresh') return json(r, 200, team.fresh());
    // 운영팀의 설정. 화면에 앉은 사람만 고친다
    if (path === '/api/agents') {
      if (team.working()) throw new Refused('운영팀이 일하는 중이다. 끝나거나 멈춘 뒤에 고친다');
      const was = ENGINES.map(settings.home),
        no = await settings.set(m);
      if (no) throw new Refused(no);
      tell('team', { team: settings.get().team });
      ENGINES.forEach((k, i) => settings.home(k) !== was[i] && look(k).catch(console.error));
      return json(r, 200, { settings: settings.get() });
    }
    if (path === '/api/agents/look' || path === '/api/agents/login') {
      if (!ENGINES.includes(m?.engine)) throw new Refused('모르는 엔진');
      if (path.endsWith('look')) {
        await look(m.engine);
        return json(r, 200, ready[m.engine]);
      }
      const x = await engines[m.engine].login(settings.home(m.engine)).catch((e) => {
        throw new Refused(e.message);
      });
      return json(r, 200, x);
    }
    // 화면이 닫히며 남기는 말. 브라우저가 연결을 쥐고 있어도 닫힌 것으로 센다
    if (path === '/api/app/bye') {
      pages.find((x) => x.name === m?.page)?.destroy();
      return json(r, 200, {});
    }
    // 앱처럼 켰을 때만: 끄기, 진짜 게임에 다시 잇기. 앉은 사람만 누른다
    if (path === '/api/app/quit' || path === '/api/app/link') {
      if (!app) throw new Refused('검은 창으로 켰을 때는 그 창에서 한다');
      if (sending || changing) throw new Refused('다른 일이 끝난 뒤에 한다');
      if (path.endsWith('link') && team.working()) throw new Refused('운영팀이 일하는 중이다. 끝나거나 멈춘 뒤에 한다');
      json(r, 200, {});
      setTimeout(app[path.slice(9)], 100);
      return;
    }
    if (path === '/api/stop') return json(r, 200, { stopped: team.stop() });
    if (path === '/api/command') return json(r, 200, { ...(await draft.run(m)), ...here() });
    if (path === '/api/issue') {
      const key = draft.key(),
        st = draft.state();
      if (sending) throw new Refused('보내는 중이다');
      if (st.sent?.key === key) throw new Refused(`이미 이슈 #${st.sent.number}로 보냈다`);
      sending = true;
      try {
        const x = await issue();
        if (m?.seen !== x.body) throw new Refused('미리 본 글과 지금 초안이 다르다. 다시 본다');
        await built();
        const done = await send(x).catch((e) => {
          throw new Refused(e.message);
        });
        await draft.mark(done, key);
        return json(r, 200, { ...draft.state(), ...here() });
      } finally {
        sending = false;
      }
    }
    return json(r, 404, { why: '없다' });
  });
  return {
    studio,
    play,
    draft,
    game,
    gm,
    team,
    idle: () => (pages.length ? 0 : Date.now() - seen),
    close: () =>
      (ENGINES.forEach((k) => engines[k].close?.()), team.stop(), gm.idle()).then(() =>
        Promise.all(
          servers.map(
            (s) =>
              new Promise((ok) => {
                s.close(ok);
                s.closeAllConnections();
              }),
          ),
        ),
      ),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  trustSystem();
  start().then(
    (s) => console.log(`작업대: ${s.studio}  (게임 ${s.game.ref} ${s.game.commit.slice(0, 7)})`),
    (e) => {
      console.error(
        '열지 못했다:',
        e.code === 'EADDRINUSE' ? `포트 ${e.port}을 이미 쓰고 있다. 다른 창에 켜 둔 작업대가 있는지 본다` : e.message,
      );
      process.exit(1);
    },
  );
}
