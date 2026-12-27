// 저장소의 한 판을 글자 하나 바꾸지 않고 꺼낸다.
// git checkout-index는 그 컴퓨터의 설정(줄바꿈 바꾸기, 거르개)을 따라 파일을 바꾸거나 멈출 수 있어, 담긴 그대로를 읽어 직접 적는다.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
const read = (game, args, input = '', wait = 180000) =>
  new Promise((ok, no) => {
    const p = spawn('git', ['-C', game, ...args], { windowsHide: true, timeout: wait }),
      out = [];
    let err = '';
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.stdin.on('error', () => {});
    p.on('error', no);
    p.on('close', (code) =>
      code === 0
        ? ok(Buffer.concat(out))
        : no(new Error(`게임을 꺼내지 못했다 (git ${args[0]}): ${err.slice(0, 300)}`)),
    );
    p.stdin.end(input);
  });
export async function unpack(game, commit, dir) {
  const files = (await read(game, ['ls-tree', '-r', '-z', commit]))
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((x) => {
      const [, mode, id, path] = /^(\d+) \w+ ([0-9a-f]+)\t([\s\S]+)$/.exec(x);
      return { mode, id, path };
    })
    .filter((f) => f.mode.startsWith('100')); // 보통 파일만. 이어진 파일(링크)은 꺼내지 않는다
  const all = await read(game, ['cat-file', '--batch'], files.map((f) => f.id + '\n').join('')),
    root = resolve(dir) + sep;
  let at = 0;
  for (const f of files) {
    const end = all.indexOf(10, at),
      [id, type, size] = all.toString('utf8', at, end).split(' ');
    if (id !== f.id || type !== 'blob') throw new Error(`게임을 꺼내지 못했다: ${f.path}`);
    const to = resolve(dir, f.path);
    if (!to.startsWith(root)) throw new Error(`폴더 밖으로 나가는 파일이 있다: ${f.path}`);
    await mkdir(dirname(to), { recursive: true });
    await writeFile(to, all.subarray(end + 1, end + 1 + +size));
    at = end + 1 + +size + 1;
  }
}
