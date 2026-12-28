// CI의 윈도우에서만: 설치 파일을 조용히 깔고, 처음 설정을 끝까지 하고, 켜진 것을 본 뒤 지운다. 게임은 지어낸 작은 것이다
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
if (process.platform !== 'win32' || !process.env.CI) throw new Error('CI의 윈도우에서만 돌린다');
const d = mkdtempSync(join(tmpdir(), 'ops 설치-')),
  app = join(d, '운영 툴'),
  from = join(d, 'from'),
  game = join(d, 'game'),
  git = (dir, ...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a]);
mkdirSync(join(from, 'tests/acceptance'), { recursive: true });
mkdirSync(join(from, 'data'));
const put = (f, x) => writeFileSync(join(from, f), x);
put('tests/acceptance/save.mjs', 'export const makeSave = (n) => ({ food: n });\n');
put(
  'data/camera.js',
  'export const CAMERA = { start: [0.5, 0.5], far: 0.3, near: 1, home: [0.5, 0.5], bend: [[1, 0], [1, 0]] };\n',
);
put('data/tuning.js', 'export const FOOD = 5; // 먹을거리\nexport const WOOD = 3; // 나무\n');
put(
  'build.mjs',
  "import { readFileSync, writeFileSync } from 'node:fs';\nconst t = readFileSync('data/tuning.js', 'utf8');\nif (t.includes('\\r')) throw new Error('줄바꿈이 바뀌었다');\nwriteFileSync('dist/index.html', '<!doctype html><html><head></head><body><script>\\n{\\n' + t.replace(/^export /gm, '') + '\\n}\\n</script></body></html>');\n",
);
git(from, 'init', '-q', '-b', 'main');
git(from, 'add', '-A');
git(from, 'commit', '-qm', 'x');
execFileSync('git', ['clone', '-q', '--no-checkout', from, game]);
// 1. 깐다
const exe = resolve(process.argv[2]),
  silent = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'];
assert.equal(spawnSync(exe, [...silent, `/DIR=${app}`, `/LOG=${join(d, 'log.txt')}`]).status, 0);
for (const f of ['start.cmd', 'node/node.exe', 'node/npm.cmd', 'installed.txt', 'apps/launch/setup/village.svg'])
  assert.ok(existsSync(join(app, f)), f);
assert.ok(!existsSync(join(app, 'tests')) && !existsSync(join(app, 'workspace')));
const desk = execFileSync('powershell.exe', ['-NoProfile', '-Command', "[Environment]::GetFolderPath('Desktop')"], {
    encoding: 'utf8',
  }).trim(),
  link = join(desk, '부족의 신 운영툴.lnk');
assert.ok(existsSync(link), '바탕화면의 바로가기');
console.log('합격   깔린다. 바탕화면에 바로가기가 있다');
// 2. 이 컴퓨터의 node 없이 켜고, 처음 설정을 끝까지 한다
const PATH = process.env.PATH.split(';')
    .filter((x) => !existsSync(join(x, 'node.exe')))
    .join(';'),
  env = { ...process.env, PATH, Path: PATH, OPS_GAME_DIR: game, OPS_SETUP: '1', OPS_KEY: '', OPS_SERVICE_URL: '' },
  p = spawn('cmd.exe', ['/d', '/c', 'start.cmd'], { cwd: app, env, stdio: ['ignore', 'pipe', 'pipe'] });
let said = '';
for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (x) => (said += x));
const url = 'http://127.0.0.1:5170',
  until = async (f, what) => {
    for (const end = Date.now() + 180000; Date.now() < end;) {
      const x = await f().catch(() => null);
      if (x) return x;
      await new Promise((y) => setTimeout(y, 500));
    }
    throw new Error(`늦다: ${what}\n${said}`);
  },
  state = async () => (await fetch(url + '/api/state')).json(),
  post = async (k, m) =>
    (
      await fetch(`${url}/api/setup/${k}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: url },
        body: JSON.stringify(m),
      })
    ).json();
try {
  const first = await until(async () => {
    const x = await state();
    return x.setup && x;
  }, '처음 설정');
  assert.equal(first.game.state, 'done');
  assert.equal((await fetch(url + '/village.svg')).status, 200);
  assert.equal((await post('use', { engine: 'codex', home: 'own', dir: '' })).settings.engine, 'codex');
  await post('done', { service: false });
  await until(async () => typeof (await state()).game === 'string', '작업대');
  assert.match(await (await fetch(url + '/')).text(), /운영툴/);
  assert.equal((await (await fetch(url + '/api/agents')).json()).settings.engine, 'codex');
  console.log('합격   담긴 Node로 켜지고, 처음 설정이 끝나면 작업대가 열린다');
} finally {
  spawnSync('taskkill', ['/pid', String(p.pid), '/t', '/f']);
}
await new Promise((y) => setTimeout(y, 1500));
// 3. 덮어 깔아도 설정이 남고, 지워도 쌓은 것은 남는다
assert.equal(spawnSync(exe, [...silent, `/DIR=${app}`]).status, 0);
assert.ok(existsSync(join(app, 'workspace/agents.json')));
spawnSync(join(app, 'unins000.exe'), silent);
await until(async () => !existsSync(join(app, 'start.cmd')) && !existsSync(link), '지우기');
assert.ok(existsSync(join(app, 'workspace/agents.json')));
console.log('합격   덮어 깔아도, 지워도 초안과 설정은 남는다');
process.exit(0);
