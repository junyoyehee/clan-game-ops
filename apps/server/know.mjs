// 지식: 운영하며 알게 된 것을 적은 글. 이 컴퓨터의 workspace/know에 글 하나가 파일 하나로 남는다. 저장소와 바깥으로 나가지 않는다
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Refused } from './draft.mjs';
const ID = /^k-[a-z0-9]{6,24}$/;
export const TITLE = 80,
  GROUP = 20;
const line = (t, max) => typeof t === 'string' && t.length <= max && !/[\0-\x1f]/.test(t);
export async function openKnow(dir, { now = Date.now, random = Math.random } = {}) {
  await mkdir(dir, { recursive: true });
  const all = new Map(),
    broken = [],
    file = (id) => join(dir, id + '.json');
  for (const f of await readdir(dir)) {
    const id = f.slice(0, -5);
    if (!f.endsWith('.json') || !ID.test(id)) continue;
    try {
      const x = JSON.parse(await readFile(join(dir, f), 'utf8'));
      if (x.id !== id || !Array.isArray(x.blocks)) throw new Error('글이 아니다');
      all.set(id, x);
    } catch {
      broken.push(f); // 지우지 않고 알린다
    }
  }
  let last = Promise.resolve();
  const put = (x) =>
    (last = last
      .catch(() => {})
      .then(async () => {
        await writeFile(file(x.id) + '.new', JSON.stringify(x));
        await rename(file(x.id) + '.new', file(x.id));
      }));
  const find = (id) => {
    const x = typeof id === 'string' && all.get(id);
    if (!x) throw new Refused('없는 글이다');
    return x;
  };
  const row = ({ blocks, ...x }) => x;
  const change = async (x, more) => {
    const y = { ...x, ...more };
    await put(y);
    all.set(y.id, y);
    return row(y);
  };
  return {
    list: () => ({ pages: [...all.values()].map(row).sort((a, b) => b.at - a.at), broken }),
    get: ({ id }) => find(id),
    /** 새 글이면 id 없이, 고칠 때는 열었을 때의 판(rev)을 함께 보낸다 */
    async save({ id, rev, title, group, pin, blocks, text }) {
      if (!line(title, TITLE)) throw new Refused(`제목은 ${TITLE}자까지`);
      if (!line(group, GROUP)) throw new Refused(`갈래는 ${GROUP}자까지`);
      if (!Array.isArray(blocks) || typeof text !== 'string') throw new Refused('글의 모양이 아니다');
      const x = id ? find(id) : null;
      if (x?.gone) throw new Refused('휴지통에 있는 글이다. 되살린 뒤에 고친다');
      if (x && x.rev !== rev) throw new Refused('다른 창에서 먼저 고쳤다. 글을 다시 연다');
      const t = now();
      return change(
        x ?? {
          id: `k-${t.toString(36)}${Math.floor(random() * 36 ** 4)
            .toString(36)
            .padStart(4, '0')}`,
          made: t,
          gone: 0,
        },
        { rev: (x?.rev ?? 0) + 1, title, group, pin: pin === true, blocks, text: text.slice(0, 2e5), at: t },
      );
    },
    /** 휴지통으로. 파일은 남는다 */
    drop: ({ id }) => change(find(id), { gone: now() }),
    back: ({ id }) => change(find(id), { gone: 0 }),
    /** 아주 지우기. 휴지통에 있는 것만 */
    async erase({ id }) {
      if (!find(id).gone) throw new Refused('휴지통에 넣은 글만 아주 지울 수 있다');
      await last.catch(() => {});
      await rm(file(id), { force: true });
      all.delete(id);
      return { id };
    },
  };
}
