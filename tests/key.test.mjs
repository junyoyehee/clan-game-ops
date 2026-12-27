// 열쇠 안내(docs/key.md)의 명령이 진짜 윈도우에서 되는지 본다. 다른 컴퓨터에서는 건너뛴다
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const blocks = [
    ...readFileSync(new URL('../docs/key.md', import.meta.url), 'utf8').matchAll(/```powershell\r?\n(.+?)\r?\n```/g),
  ].map((m) => m[1]),
  // 새 PowerShell(pwsh) 안에서 옛것을 부르면 모듈 경로가 섞인다. 사람이 여는 창과 같게 비운다
  env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath')),
  run = (t) =>
    execFileSync('powershell.exe', ['-NoProfile', '-Command', `$ErrorActionPreference = 'Stop'; ${t}`], {
      encoding: 'utf8',
      env,
    }).trim();
test('안내의 명령으로 열쇠를 만들고 넣는다', { skip: process.platform !== 'win32' && '윈도우가 아니다' }, () => {
  const copy = blocks.find((b) => b.includes('Set-Clipboard')),
    make = copy.replace(/ \| Set-Clipboard$/, '');
  assert.match(run(make), /^[0-9a-f]{64}$/);
  assert.notEqual(run(make), run(make));
  // 사람의 컴퓨터에서는 복사해 둔 것을 덮어쓰지 않는다
  if (process.env.CI) assert.match(run(`${copy}; Get-Clipboard`), /^[0-9a-f]{64}$/);
  const put = blocks.find((b) => b.includes('Read-Host')),
    ask = 'Read-Host "열쇠" -AsSecureString';
  assert.ok(put.includes(ask));
  assert.equal(
    run(`${put.replace(ask, "ConvertTo-SecureString 'abc-123' -AsPlainText -Force")}; $env:OPS_KEY`),
    'abc-123',
  );
});
