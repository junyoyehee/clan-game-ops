// 윈도우에서 start.cmd를 처음 상태로 켜 본다. CI에서만 돌린다: 바탕화면에 바로가기를 만들고 의존성을 새로 깐다.
// 게임은 지어낸 작은 것이고, 바깥의 저장소와 진짜 게임에는 닿지 않는다
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { createServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const win = process.platform === 'win32',
  root = fileURLToPath(new URL('..', import.meta.url)),
  d = mkdtempSync(join(tmpdir(), 'ops 처음 켜기-')),
  tool = join(d, '운영 툴'),
  from = join(d, 'from'),
  game = join(d, 'game'),
  git = (dir, ...a) =>
    execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
// 1. 이 컴퓨터만 믿는 인증서
const safe = mkdtempSync(join(tmpdir(), 'ops-cert-')), // openssl은 한글 폴더에 적지 못한다
  key = join(safe, 'k.pem'),
  cert = join(safe, 'c.pem');
execFileSync(
  'openssl',
  [
    ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost'],
    ...['-addext', 'subjectAltName=DNS:localhost', '-keyout', 'k.pem', '-out', 'c.pem'],
  ],
  { cwd: safe, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, MSYS_NO_PATHCONV: '1' } },
);
if (win)
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', 'Import-Certificate -FilePath $env:C -CertStoreLocation Cert:\\LocalMachine\\Root'],
    {
      env: {
        ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath')),
        C: cert,
      },
    },
  );
const s = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (q, r) => r.end('ok'));
await new Promise((y) => s.listen(0, y));
const ask = (trust) =>
  new Promise((ok) => {
    const p = spawn(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { trustSystem } from ${JSON.stringify(pathToFileURL(join(root, 'apps/server/certs.mjs')).href)}; if (${trust}) trustSystem(); fetch('https://localhost:${s.address().port}').then(() => console.log('닿음'), (e) => console.log(e.cause?.code));`,
      ],
      { env: { ...process.env, NODE_OPTIONS: '', ...(win ? {} : { SSL_CERT_FILE: cert }) } },
    );
    let t = '';
    p.stdout.on('data', (x) => (t += x));
    p.on('close', () => ok(t.trim()));
  });
assert.match(await ask(false), /SELF_SIGNED/);
assert.equal(await ask(true), '닿음');
s.close();
console.log('합격   이 컴퓨터가 믿는 인증서로 닿는다');
// 2. 지어낸 게임과, 의존성이 없는 운영툴
mkdirSync(join(from, 'tests/acceptance'), { recursive: true });
mkdirSync(join(from, 'data'), { recursive: true });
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
git(from, '-c', 'core.autocrlf=false', 'add', '-A');
git(from, 'commit', '-qm', 'x');
execFileSync('git', ['clone', '-q', '--no-checkout', from, game]);
git(game, 'config', 'core.autocrlf', 'true');
mkdirSync(tool);
for (const f of ['apps', 'packages', 'package.json', 'package-lock.json', 'start.cmd'])
  await cp(join(root, f), join(tool, f), { recursive: true }); // cpSync는 윈도우의 한글 폴더로 베끼지 못한다
// 3. 켠다
const env = { ...process.env, OPS_GAME_DIR: game, CI: '1', OPS_KEY: '', OPS_SERVICE_URL: '' },
  run = () =>
    win
      ? spawn('cmd.exe', ['/d', '/c', 'start.cmd'], { cwd: tool, env, stdio: ['ignore', 'pipe', 'pipe'] })
      : spawn(process.execPath, ['apps/launch/index.mjs'], { cwd: tool, env, stdio: ['ignore', 'pipe', 'pipe'] });
if (!win) execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit'], { cwd: tool, stdio: 'ignore' });
const wait = (p, re) =>
  new Promise((ok, no) => {
    let t = '';
    const on = (x) => ((t += x), re.test(t) && ok(t)),
      late = setTimeout(() => no(new Error('늦다:\n' + t)), 150000);
    p.stdout.on('data', on);
    p.stderr.on('data', on);
    p.on('close', (code) => (clearTimeout(late), re.test(t) ? ok(t) : no(new Error(`꺼졌다 (${code}):\n${t}`))));
  });
const p = run();
try {
  console.log(await wait(p, /켜졌다/));
  assert.equal((await fetch('http://127.0.0.1:5170/')).status, 200);
  assert.match(await (await fetch('http://127.0.0.1:5171/')).text(), /FOOD/);
  console.log('합격   처음 켜기: 의존성을 깔고, 게임을 받아 짓고, 화면을 연다');
  await wait(run(), /이미 켜져 있다/);
  console.log('합격   한 번 더 누르면 켜 둔 것을 연다');
  if (win) {
    const at = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $d = [Environment]::GetFolderPath('Desktop'); $i = (New-Object -ComObject Shell.Application).NameSpace($d).ParseName($env:N); $i.GetLink.Path; $i.GetLink.WorkingDirectory",
      ],
      { encoding: 'utf8', env: { ...process.env, N: '부족의 신 운영툴.lnk' } },
    )
      .trim()
      .split(/\r?\n/);
    assert.ok(at[0].endsWith('운영 툴\\start.cmd') && existsSync(at[0]), at.join(' | '));
    assert.ok(at[1].replace(/\\$/, '').endsWith('운영 툴'), at[1]);
    console.log('합격   바탕화면에 바로가기가 있다');
    // 검은 창 없이 켜는 바로가기로 바꾼다
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { relink } from ${JSON.stringify(pathToFileURL(join(tool, 'apps/launch/steps.mjs')).href)}; await relink(${JSON.stringify(join(tool, 'workspace'))});`,
      ],
      { cwd: tool, env, stdio: 'inherit' },
    );
    const to = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $d = [Environment]::GetFolderPath('Desktop'); $i = (New-Object -ComObject Shell.Application).NameSpace($d).ParseName($env:N); $i.GetLink.Path; $i.GetLink.Arguments",
      ],
      { encoding: 'utf8', env: { ...process.env, N: '부족의 신 운영툴.lnk' } },
    )
      .trim()
      .split(/\r?\n/);
    assert.match(to[0], /wscript\.exe$/i, to.join(' | '));
    assert.ok(to[1].endsWith('운영 툴\\apps\\launch\\open.wsf"'), to[1]);
    console.log('합격   바로가기를 검은 창 없이 켜게 바꾼다');
  }
} finally {
  if (win) spawnSync('taskkill', ['/pid', String(p.pid), '/t', '/f']);
  else p.kill();
}
// 4. 새 게임이 망가졌을 때
put('build.mjs', "throw new Error('망가진 게임');\n");
git(from, 'commit', '-qam', 'y');
await new Promise((y) => setTimeout(y, 1500));
const q = run();
try {
  assert.match(await wait(q, /켜졌다/), /지난번에 잘 된 게임/);
  console.log('합격   새 게임이 망가지면 지난번 게임으로 켠다');
} finally {
  if (win) spawnSync('taskkill', ['/pid', String(q.pid), '/t', '/f']);
  else q.kill();
}
process.exit(0);
