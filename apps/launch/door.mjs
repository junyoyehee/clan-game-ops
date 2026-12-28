// 켜는 동안의 화면. 검은 창 대신 무엇을 하는지 보이고, 물을 것을 묻는다. 이 컴퓨터의 이 화면에서 온 말만 받는다.
// 열쇠는 받아서 부른 쪽에 넘기기만 한다. 답, 상태, 오류 글, 기록 어디에도 다시 내보내지 않는다
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { ROOT } from '../server/config.mjs';
const HOST = '127.0.0.1',
  html = 'text/html; charset=utf-8',
  js = 'text/javascript; charset=utf-8',
  FILES = {
    '/': ['apps/launch/door/index.html', html],
    '/door.js': ['apps/launch/door/door.js', js],
    '/setup.css': ['apps/launch/setup/setup.css', 'text/css; charset=utf-8'],
    '/village.svg': ['apps/launch/setup/village.svg', 'image/svg+xml'],
    '/icon.ico': ['installer/ops.ico', 'image/x-icon'],
    '/fonts/PretendardVariable.woff2': ['apps/studio/fonts/PretendardVariable.woff2', 'font/woff2'],
  };
export const STEPS = ['새 운영툴 살피기', '새 게임 받기', '진짜 게임에 잇기', '게임 짓기'];
/** quit: 화면에서 「끄기」를 눌렀을 때 */
export async function openDoor(port, { version = '', quit = () => {} } = {}) {
  // 새 판으로 바뀌는 사이에도 화면이 깨지지 않게 먼저 읽어 둔다
  const files = Object.fromEntries(
      await Promise.all(Object.entries(FILES).map(async ([k, [f, t]]) => [k, [await readFile(join(ROOT, f)), t]])),
    ),
    run = randomBytes(6).toString('hex');
  let at = 0,
    line = '',
    go = null,
    wait = null, // 묻고 있는 것 { id, ask, ok }
    n = 0,
    url;
  const state = () => ({
    door: true,
    run,
    version,
    steps: STEPS,
    at,
    line,
    go,
    ask: wait && { id: wait.id, ...wait.ask },
  });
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
        if (!Object.hasOwn(files, path)) return json(r, 404, { why: '없다' });
        r.writeHead(200, {
          'content-type': files[path][1],
          'cache-control': 'no-store',
          'content-security-policy':
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'",
        });
        return r.end(files[path][0]);
      }
      if (q.method !== 'POST' || q.headers.origin !== url || !q.headers['content-type']?.startsWith('application/json'))
        return json(r, 403, { why: '이 화면에서 온 요청이 아니다' });
      let t = '';
      for await (const d of q.setEncoding('utf8')) if ((t += d).length > 1e4) return json(r, 400, { why: '너무 길다' });
      const m = JSON.parse(t || '{}');
      if (path === '/api/quit') {
        json(r, 200, {});
        setTimeout(quit, 100);
        return;
      }
      if (path !== '/api/answer') return json(r, 404, { why: '없다' });
      if (!wait || m.id !== wait.id) return json(r, 409, { why: '이미 지나간 물음이다' });
      const { ok } = wait;
      wait = null;
      ok(m);
      return json(r, 200, state());
    } catch {
      if (!r.headersSent) json(r, 400, { why: '읽을 수 없는 말이다' });
    }
  });
  await new Promise((ok, no) => s.on('error', no).listen(port, HOST, ok));
  url = `http://${HOST}:${s.address().port}`;
  return {
    url,
    step: (i, t = '') => ((at = i), (line = t)),
    line: (t) => (line = t.trim()),
    /** 묻고 답을 기다린다 */
    ask: (ask) => new Promise((ok) => (wait = { id: ++n, ask, ok })),
    /** 이 화면을 다른 주소로 보낸다 */
    go: (to) => (go = to),
    close: () => new Promise((ok) => (s.close(ok), s.closeAllConnections())),
  };
}
