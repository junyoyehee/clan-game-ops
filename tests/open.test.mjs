// 지어낸 작은 게임으로 받기, 꺼내기, 짓기, 작업대 열기까지 돈다. 윈도우에서 막히는 곳을 찾는 시험이다
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openGame } from '../apps/server/game.mjs';
import { openClaude } from '../packages/agents/claude.mjs';
const room = (t) => {
  const d = realpathSync.native(mkdtempSync(join(tmpdir(), 'ops 시험-')));
  t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 }));
  return d;
};
test('게임을 꺼내 짓고, 받아 둔 저장소는 그대로 둔다', async (t) => {
  const d = room(t),
    game = join(d, 'game'),
    git = (...a) =>
      execFileSync(
        'git',
        ['-C', game, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...a],
        { encoding: 'utf8' },
      );
  mkdirSync(join(game, 'tests/acceptance'), { recursive: true });
  git('init', '-q');
  const put = (f, x) => writeFileSync(join(game, f), x);
  put('tests/acceptance/save.mjs', 'export const makeSave = (n) => ({ food: n });\n');
  put('한글 이름.js', '가\n나\n');
  put(
    'build.mjs',
    "import { readFileSync, writeFileSync } from 'node:fs'; writeFileSync('dist/index.html', readFileSync('한글 이름.js'));\n",
  );
  git('add', '-A');
  git('commit', '-qm', 'x');
  const before = git('status', '--porcelain');
  await assert.rejects(openGame({ game: join(d, 'none'), ref: 'HEAD', work: join(d, 'w') }), /game:fetch/);
  const g = await openGame({ game, ref: 'HEAD', work: join(d, 'w') });
  assert.deepEqual(g.save, { food: 5 });
  assert.equal(await g.build({}), '가\n나\n');
  assert.equal(await g.build({ '한글 이름.js': '다\n' }), '다\n');
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(readFileSync(join(game, '한글 이름.js'), 'utf8'), '가\n나\n');
});
test('엔진 프로그램에 말과 따옴표가 그대로 간다', async (t) => {
  const d = room(t),
    f = join(d, 'fake.mjs'),
    said = [];
  writeFileSync(
    f,
    "let t = ''; for await (const x of process.stdin) t += x; const a = process.argv; if (a.includes('--version')) console.log('9.9 가짜'); else { console.log(JSON.stringify({ type: 'assistant', session_id: 's1', message: { content: [{ type: 'text', text: t + '|' + a[a.indexOf('--system-prompt') + 1] + '|' + a[a.indexOf('--tools') + 1] + '|' }] } })); console.log(JSON.stringify({ type: 'result', is_error: false })); }",
  );
  const e = openClaude({ command: [process.execPath, f], dir: join(d, 'agent') });
  assert.equal(await e.installed(), '9.9 가짜');
  const r = await e.ask({
    text: '눈 "오는" 날',
    system: '첫 줄\n"둘째" 줄 %PATH%',
    tools: ['a'],
    url: 'http://127.0.0.1:1/mcp',
    key: 'k'.repeat(48),
    onText: (x) => said.push(x),
  });
  assert.equal(r.session, 's1');
  assert.deepEqual(said, ['눈 "오는" 날|첫 줄\n"둘째" 줄 %PATH%||']);
});
