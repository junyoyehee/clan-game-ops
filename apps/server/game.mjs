// 게임을 가지에서 꺼내 짓는다. 받아 둔 저장소의 작업 폴더와 가지는 건드리지 않는다.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
const exec = promisify(execFile),
  big = { maxBuffer: 64e6 };
// 게임 코드를 돌릴 때는 그 폴더만 읽고 dist에만 쓰게 하고, 이 컴퓨터의 환경 변수(열쇠)를 넘기지 않는다
const caged = (dir, args) =>
  exec(process.execPath, ['--permission', `--allow-fs-read=${dir}`, `--allow-fs-write=${join(dir, 'dist')}`, ...args], {
    cwd: dir,
    env: { SystemRoot: process.env.SystemRoot ?? '' },
    timeout: 120000,
    ...big,
  });
export async function openGame({ game, ref, work }) {
  if (!existsSync(game)) throw new Error('게임이 아직 없다. npm run game:fetch 를 먼저 한다');
  const commit = (
    await exec('git', ['-C', game, 'rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`])
  ).stdout.trim();
  const dir = join(work, 'builds', commit.slice(0, 12)),
    index = dir + '.index';
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, 'dist'), { recursive: true });
  // 목록을 따로 두어 받아 둔 저장소의 것은 그대로 둔다. 윈도우에서도 줄바꿈을 바꾸지 않는다
  const git = (...a) =>
    exec('git', ['-c', 'core.autocrlf=false', '-c', 'core.longpaths=true', '-C', game, ...a], {
      env: { ...process.env, GIT_INDEX_FILE: index },
      ...big,
    });
  await rm(index, { force: true });
  await git('read-tree', commit);
  await git('checkout-index', '-a', '-f', `--prefix=${dir.replaceAll('\\', '/')}/`);
  await rm(index, { force: true });
  const original = new Map(),
    source = async (file) => {
      if (!original.has(file)) original.set(file, await readFile(join(dir, file), 'utf8'));
      return original.get(file);
    };
  const url = JSON.stringify(pathToFileURL(join(dir, 'tests/acceptance/save.mjs')).href);
  const save = JSON.parse(
    (
      await caged(dir, [
        '--input-type=module',
        '-e',
        `import { makeSave } from ${url}; process.stdout.write(JSON.stringify(makeSave(5)))`,
      ])
    ).stdout,
  );
  let last = Promise.resolve(); // 짓기는 한 번에 하나씩 한다
  const build = (files) =>
    (last = last
      .catch(() => {})
      .then(async () => {
        for (const [f, text] of Object.entries(files)) {
          await source(f);
          await writeFile(join(dir, f), text);
        }
        await caged(dir, ['build.mjs']);
        return readFile(join(dir, 'dist/index.html'), 'utf8');
      }));
  return { ref, commit, dir, source, build, save };
}
