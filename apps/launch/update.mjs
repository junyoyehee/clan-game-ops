// 운영툴 스스로 새로 받기. 설치 파일로 깐 것만, 켤 때, 자동 검사를 모두 통과한 판만 받는다.
// 옆에 다 마련해 살펴본 뒤에 바꿔 끼우고, 하나라도 막히면 쓰던 판으로 되돌린다. workspace(초안, 설정, 지식)는 건드리지 않는다
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { boxEnv } from '../../packages/agents/run.mjs';
import { refuseList } from '../../packages/versions/index.mjs';
import { unpack } from '../server/unpack.mjs';
export const REPO = 'junyoyehee/clan-game-ops';
const SHA = /^[0-9a-f]{40}$/,
  PARTS = ['apps', 'packages', 'installer', 'package.json', 'package-lock.json', 'README.md'],
  CRLF = /\.(cmd|ps1|iss)$/;
const json = async (f) => {
  try {
    return JSON.parse(await readFile(f, 'utf8'));
  } catch {
    return {};
  }
};
/** 이 컴퓨터에 깔린 판. 설치 파일로 깐 것이 아니면 null, 판을 모르면 '' */
export const installed = async (root) => {
  const t = await readFile(join(root, 'installed.txt'), 'utf8').catch(() => null);
  return t === null ? null : SHA.test(t.trim()) ? t.trim() : '';
};
/** 두 검사를 모두 통과한 가장 새 판. 지금 판보다 앞선 것이 아니면 null */
export async function newest(now, get = fetch) {
  const ask = async (path) => {
    const r = await get(`https://api.github.com/repos/${REPO}/${path}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`GitHub의 답 ${r.status}`);
    return r.json();
  };
  const passed = async (file) =>
    (await ask(`actions/workflows/${file}/runs?branch=main&event=push&status=success&per_page=20`)).workflow_runs.map(
      (x) => x.head_sha,
    );
  const [a, b] = await Promise.all([passed('installer.yml'), passed('test.yml')]),
    to = a.find((x) => SHA.test(x) && b.includes(x));
  if (!to || to === now) return null;
  if (now && (await ask(`compare/${now}...${to}`)).status !== 'ahead') return null;
  return to;
}
/** 그 판에 적힌 버전의 목록. 자료로만 읽는다 */
export async function notesOf(sha, get = fetch) {
  if (!SHA.test(sha)) throw new Error('판의 이름이 아니다');
  const r = await get(`https://raw.githubusercontent.com/${REPO}/${sha}/packages/versions/list.json`, {
    signal: AbortSignal.timeout(6000),
  });
  return r.ok ? refuseList(await r.json()) : [];
}
const run = (bin, args, { cwd, env, ms = 300000, shell = false }) =>
  new Promise((ok, no) =>
    execFile(bin, args, { cwd, env, timeout: ms, shell, windowsHide: true, maxBuffer: 1e8 }, (e, out, err) =>
      e ? no(new Error((err || e.message).trim().slice(-300))) : ok(out),
    ),
  );
/** 새 판을 옆에 마련한다. 부품이 바뀌었으면 부품도 새로 받고, 켜지는지 본다 */
async function prepare(root, box, to, { from, env, npm }) {
  const git = join(box, 'git'),
    dir = join(box, 'new');
  await rm(box, { recursive: true, force: true });
  await mkdir(git, { recursive: true });
  const quiet = { cwd: git, env: { ...env, GIT_TERMINAL_PROMPT: '0' } };
  await run('git', ['init', '-q'], quiet);
  await run('git', ['fetch', '-q', '--depth', '1', from, to], quiet);
  await unpack(git, to, dir);
  for (const f of ['start.cmd', 'installer/build.ps1', 'installer/look.ps1', 'installer/ops.iss'])
    if (CRLF.test(f) && existsSync(join(dir, f)))
      await writeFile(join(dir, f), (await readFile(join(dir, f), 'utf8')).replace(/\r?\n/g, '\r\n'));
  const lock = (d) => readFile(join(d, 'package-lock.json'), 'utf8').then((t) => t.replaceAll('\r', '')),
    same = (await lock(dir)) === (await lock(root));
  if (!same) await npm(dir, env);
  else await cp(join(root, 'node_modules'), join(dir, 'node_modules'), { recursive: true });
  const said = await run(process.execPath, [join(dir, 'apps/launch/index.mjs'), '--check'], {
    cwd: dir,
    env,
    ms: 60000,
  });
  if (!said.includes('ok')) throw new Error('새 판이 켜지지 않는다');
  return { dir, parts: [...PARTS, 'start.cmd', ...(same ? [] : ['node_modules'])] };
}
/** 바꿔 끼운다. 막히면 옮긴 것을 모두 제자리로 돌린다 */
async function swap(root, box, { dir, parts }, move) {
  const old = join(box, 'old'),
    done = [];
  await mkdir(old, { recursive: true });
  try {
    for (const p of parts) {
      const step = { p, out: false, in: false };
      done.push(step);
      if (existsSync(join(root, p))) {
        await move(join(root, p), join(old, p));
        step.out = true;
      }
      if (existsSync(join(dir, p))) {
        await move(join(dir, p), join(root, p));
        step.in = true;
      }
    }
  } catch (e) {
    for (const s of done.reverse()) {
      if (s.in) await rm(join(root, s.p), { recursive: true, force: true });
      if (s.out) await rename(join(old, s.p), join(root, s.p));
    }
    throw e;
  }
}
const npmCi = (cwd, env) =>
  run('npm', ['ci', '--ignore-scripts', '--omit=optional', '--no-audit', '--no-fund'], {
    cwd,
    env,
    shell: process.platform === 'win32', // 윈도우의 npm은 .cmd라 셸로만 켜진다. 넘기는 말은 모두 정해진 것이다
  });
/** 새 판으로 바꿨으면 그 이름을, 바꾸지 않았으면 null을 돌려준다. 막혀도 멈추지 않고 쓰던 판으로 켠다 */
export async function update({
  root,
  work,
  say,
  env = process.env,
  find = newest,
  from = `https://github.com/${REPO}.git`,
  npm = npmCi,
  move = rename,
}) {
  const now = await installed(root);
  if (now === null || env.CI || env.OPS_UPDATE === '0') return null;
  if ((await json(join(work, 'launch.json'))).update === false) return null;
  const box = join(work, 'update');
  let to;
  try {
    to = await find(now);
  } catch {
    return null; // 인터넷이 없으면 조용히 쓰던 판으로 켠다
  }
  if (!to) return null;
  try {
    say('운영툴의 새 판을 받는다. 1분쯤 걸릴 수 있다');
    const x = await prepare(root, box, to, { from, env: boxEnv(env, ['HTTPS_PROXY', 'SSL_CERT_FILE']), npm });
    await swap(root, box, x, move);
    await writeFile(join(root, 'installed.txt'), to + '\n');
    say('    새 판으로 바꿨다');
    return to;
  } catch (e) {
    say(`    새 판으로 바꾸지 못해 쓰던 판으로 켠다: ${e.message}`);
    return null;
  } finally {
    await rm(box, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
}
/** 바꾼 뒤에는 새 판의 파일로 다시 켠다. 같은 창을 쓴다 */
export const again = (root, args) =>
  new Promise((ok) => {
    const p = spawn(process.execPath, [join(root, 'apps/launch/index.mjs'), ...args], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, OPS_UPDATE: '0' }, // 한 번 켤 때 한 번만 받는다
    });
    p.on('error', () => ok(1));
    p.on('close', (code) => ok(code ?? 1));
  });
