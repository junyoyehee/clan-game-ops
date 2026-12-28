// 지어낸 작은 게임으로 받기, 꺼내기, 짓기, 작업대 열기까지 돈다. 윈도우에서 막히는 곳을 찾는 시험이다
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openGame } from '../apps/server/game.mjs';
import { openClaude } from '../packages/agents/claude.mjs';
import { once } from '../packages/agents/run.mjs';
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
    f = join(d, 'fake.mjs');
  writeFileSync(f, 'console.log(JSON.stringify(process.argv.slice(2)))');
  const say = ['눈 "오는" 날', '첫 줄\n"둘째" 줄 %PATH%', ''],
    r = await once([process.execPath, f], say, { env: process.env, cwd: d });
  assert.deepEqual(JSON.parse(r.text), say);
  writeFileSync(f, "console.log('9.9 가짜')");
  assert.equal(await openClaude({ command: [process.execPath, f], dir: join(d, 'agent') }).installed(), '9.9 가짜');
});
