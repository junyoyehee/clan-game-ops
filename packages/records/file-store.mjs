// 이 컴퓨터의 파일에 담는 자리. 공용 서버가 생기면 get, list, put이 같은 다른 것으로 바꾼다.
// put(기록, 앞 판): 담긴 판이 앞 판과 다르면 담지 않고 false. 한 서버 안에서만 차례를 지킨다
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
export function fileStore(dir) {
  let turn = Promise.resolve();
  const at = (id) => {
    if (!/^[a-z]+-[\w-]+$/.test(id)) throw new Error('이상한 이름표');
    return join(dir, id + '.json');
  };
  const get = async (id) => {
    try {
      return JSON.parse(await readFile(at(id), 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw e;
    }
  };
  return {
    get,
    async list(kind) {
      let l = [];
      try {
        l = await readdir(dir);
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
      return (
        await Promise.all(
          l.filter((f) => f.startsWith(kind + '-') && f.endsWith('.json')).map((f) => get(f.slice(0, -5))),
        )
      ).filter(Boolean);
    },
    put: (r, was) =>
      (turn = turn
        .catch(() => {})
        .then(async () => {
          if (((await get(r.id))?.version ?? 0) !== was) return false;
          await mkdir(dir, { recursive: true, mode: 0o700 });
          const f = at(r.id);
          await writeFile(f + '.new', JSON.stringify(r, null, 1), { mode: 0o600 });
          await rename(f + '.new', f);
          return true;
        })),
  };
}
