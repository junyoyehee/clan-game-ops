// CI의 윈도우에서만: 설치 파일을 조용히 깔고, 처음 설정을 끝까지 하고, 켜진 것을 본 뒤 지운다. 게임은 지어낸 작은 것이다
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
if (process.platform !== 'win32' || !process.env.CI) throw new Error('CI의 윈도우에서만 돌린다');
process.on('uncaughtException', (e) => {
  tell(e.stack);
  process.exit(1);
});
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
// 어디까지 왔는지를 파일로도 남긴다. 검사가 통째로 끊기면 화면의 기록은 사라진다
const TOLD = resolve('dist/look/installed.txt'),
  tell = (...a) => {
    console.log(...a);
    mkdirSync(resolve('dist/look'), { recursive: true });
    appendFileSync(TOLD, `${new Date().toISOString()} ${a.join(' ')}\n`);
  },
  tail = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').slice(-25).join('\n') : '');
// 부른 프로그램이 멈추면 끝없이 기다리지 않고, 어디서 멈췄는지 말한다.
// 출력을 받지 않는다. 설치 파일은 속의 프로그램을 따로 띄우고, 그것이 출력을 쥐고 있으면 겉을 꺼도 기다림이 끝나지 않는다
const go = (what, file, args, ms = 180000, log = '') => {
  tell(`       ${what}`);
  const x = spawnSync(file, args, { timeout: ms, killSignal: 'SIGKILL', stdio: 'ignore' });
  if (!x.error) return x.status;
  const list = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      'Get-CimInstance Win32_Process | Where-Object { $_.Name -match \'Setup|unins|_iu|node|cmd|wscript|powershell|msedge|taskkill\' } | ForEach-Object { $c = [string]$_.CommandLine; "$($_.ProcessId) <- $($_.ParentProcessId) $($_.Name) $($c.Substring(0, [Math]::Min(160, $c.Length)))" }',
    ],
    { encoding: 'utf8', timeout: 60000 },
  ).stdout;
  tell(`${list}\n${log && tail(log)}`);
  throw new Error(`${what}: ${x.error.code === 'ETIMEDOUT' ? `${ms / 1000}초 안에 끝나지 않았다` : x.error.message}`);
};
// 1. 깐다
const exe = resolve(process.argv[2]),
  silent = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'];
assert.equal(go('깔기', exe, [...silent, `/DIR=${app}`, `/LOG=${join(d, 'log.txt')}`], 180000, join(d, 'log.txt')), 0);
for (const f of ['start.cmd', 'node/node.exe', 'node/npm.cmd', 'installed.txt', 'apps/launch/setup/village.svg'])
  assert.ok(existsSync(join(app, f)), f);
assert.ok(!existsSync(join(app, 'tests')) && !existsSync(join(app, 'workspace')));
const desk = execFileSync('powershell.exe', ['-NoProfile', '-Command', "[Environment]::GetFolderPath('Desktop')"], {
    encoding: 'utf8',
  }).trim(),
  link = join(desk, '부족의 신 운영툴.lnk');
assert.ok(existsSync(link), '바탕화면의 바로가기');
tell('합격   깔린다. 바탕화면에 바로가기가 있다');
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
  state = async () => (await fetch(url + '/api/state', { signal: AbortSignal.timeout(10000) })).json(),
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
  tell('합격   담긴 Node로 켜지고, 처음 설정이 끝나면 작업대가 열린다');
} finally {
  go('첫 화면 끄기', 'taskkill', ['/pid', String(p.pid), '/t', '/f'], 60000);
}
await new Promise((y) => setTimeout(y, 1500));
// 바로가기가 하는 그대로, 검은 창 없이 켠다
const ps = (t) =>
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `[Console]::OutputEncoding = [Text.Encoding]::UTF8; ${t}; exit 0`],
      {
        encoding: 'utf8',
        timeout: 60000,
        env: { ...process.env, SHOT: resolve('dist/look/app.png') },
      },
    ).trim(),
  up = async () => typeof (await state()).game === 'string' && (await state()).app === true,
  down = () =>
    state().then(
      () => false,
      () => true,
    ),
  window1 =
    "Get-Process msedge, chrome -ErrorAction SilentlyContinue | Where-Object MainWindowTitle -like '*부족의 신*'",
  icon = () =>
    spawn('wscript.exe', [join(app, 'apps/launch/open.wsf')], {
      cwd: d,
      env: { ...env, OPS_SETUP: '' },
      stdio: 'ignore',
      detached: true,
    }).unref();
go('Edge 끄기', 'taskkill', ['/im', 'msedge.exe', '/t', '/f'], 60000); // 앞에서 연 화면이 숨은 창으로 남아 새로 켠 것에 붙는 일이 있다
tell('       아이콘으로 켠다');
icon();
await until(up, '검은 창 없이 켜기');
await until(
  async () => ps(`(${window1}).Count`) !== '0' && ps(`(${window1} | Select-Object -First 1).MainWindowTitle`),
  '운영툴의 창',
);
await new Promise((y) => setTimeout(y, 8000));
ps(
  'Add-Type -AssemblyName System.Drawing, System.Windows.Forms; $s = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = New-Object Drawing.Bitmap $s.Width, $s.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen($s.Location, [Drawing.Point]::Empty, $s.Size); $b.Save($env:SHOT)',
);
const black = ps(
  "Get-Process cmd, node, conhost, WindowsTerminal -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match 'start\\.cmd|운영 툴' } | ForEach-Object MainWindowTitle",
);
assert.equal(black, '');
tell('합격   검은 창 없이 운영툴의 창만 뜬다');
// 붙어 있는 것과 뜬 창. 막혔을 때 무엇 때문인지 말한다
const who = () =>
  ps(
    `Add-Type -TypeDefinition 'using System; using System.Text; using System.Runtime.InteropServices; public class W { delegate bool F(IntPtr h, IntPtr l); [DllImport("user32.dll")] static extern bool EnumWindows(F f, IntPtr l); [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h); [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n); [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); public static void All() { EnumWindows((h, l) => { var s = new StringBuilder(200); GetWindowText(h, s, 200); uint p; GetWindowThreadProcessId(h, out p); var n = System.Diagnostics.Process.GetProcessById((int)p).ProcessName; if (n == "msedge") Console.WriteLine(n + " " + IsWindowVisible(h) + " " + s); return true; }, IntPtr.Zero); } }'; [W]::All()`,
  ) +
  '\n' +
  ps(
    'Get-NetTCPConnection -LocalPort 5170 -ErrorAction SilentlyContinue | ForEach-Object { "$($_.State) $($_.RemotePort)" }; Get-NetTCPConnection -RemotePort 5170 -ErrorAction SilentlyContinue | ForEach-Object { "$($_.State) $($_.LocalPort) $((Get-Process -Id $_.OwningProcess).ProcessName)" }; Get-Process | Where-Object MainWindowTitle | ForEach-Object { "$($_.ProcessName): $($_.MainWindowTitle)" }',
  );
tell(who(), (await state()).open);
let tries = 0;
try {
  await until(async () => {
    if (await down()) return true;
    if (tries++ % 20 === 0) ps(`${window1} | ForEach-Object { [void]$_.CloseMainWindow() }`); // 창마다 하나씩
    return false;
  }, '창을 닫으면 꺼지기');
} catch (e) {
  tell(who(), (await state().catch(() => ({}))).open);
  throw e;
}
tell('합격   창을 닫으면 운영툴도 꺼진다');
tell('       다시 켜고 덮어 깐다');
icon();
await until(up, '다시 켜기');
// 3. 켜 둔 채로 덮어 깔아도 설정이 남고, 지워도 쌓은 것은 남는다
assert.equal(
  go('덮어 깔기', exe, [...silent, `/DIR=${app}`, `/LOG=${join(d, 'log2.txt')}`], 180000, join(d, 'log2.txt')),
  0,
);
assert.ok(await down());
assert.ok(existsSync(join(app, 'workspace/agents.json')));
go('지우기', join(app, 'unins000.exe'), [...silent, `/LOG=${join(d, 'log3.txt')}`], 180000, join(d, 'log3.txt'));
await until(async () => !existsSync(join(app, 'start.cmd')) && !existsSync(link), '지우기');
assert.ok(existsSync(join(app, 'workspace/agents.json')));
tell('합격   덮어 깔아도, 지워도 초안과 설정은 남는다');
process.exit(0);
