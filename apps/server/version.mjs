// 지금 쓰는 판과 새 판. 여기서는 보기만 한다. 바꾸는 일은 다음에 켤 때 apps/launch/update.mjs가 한다
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { order, refuseList } from '../../packages/versions/index.mjs';
import { installed, newest, notesOf } from '../launch/update.mjs';
import { Refused } from './draft.mjs';
const json = async (f) => {
  try {
    return JSON.parse(await readFile(f, 'utf8'));
  } catch {
    return {};
  }
};
export async function openVersion({ root, work, find = { newest, notesOf } }) {
  const list = refuseList(await json(join(root, 'packages/versions/list.json'))),
    sha = await installed(root), // null이면 폴더째 받아 켠 것
    file = join(work, 'launch.json'),
    commit =
      sha ||
      (existsSync(join(root, '.git'))
        ? await new Promise((ok) =>
            execFile('git', ['-C', root, 'rev-parse', 'HEAD'], { windowsHide: true }, (e, t) => ok(e ? '' : t.trim())),
          )
        : '');
  let auto = (await json(file)).update !== false,
    next = null; // 새 판: { to, list }. 아직 살피지 않았으면 null, 새 판이 없으면 { to: null }
  const state = () => ({ v: list[0]?.v ?? '', commit, installed: sha !== null, auto, list, next });
  return {
    state,
    async look() {
      if (sha === null) throw new Refused('폴더째 받아 켠 운영툴은 새 판을 저절로 살피지 않는다');
      try {
        const to = await find.newest(sha),
          all = to ? await find.notesOf(to) : [];
        next = { to, list: all.filter((x) => !list[0] || order(x.v, list[0].v) > 0) };
      } catch {
        throw new Refused('새 판을 살피지 못했다. 인터넷을 보고 다시 해 본다');
      }
      return state();
    },
    async auto(on) {
      await mkdir(work, { recursive: true });
      await writeFile(file, JSON.stringify({ ...(await json(file)), update: on }, null, 1));
      auto = on;
      return state();
    },
  };
}
