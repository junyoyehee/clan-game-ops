// 게임의 판. 게임에는 버전 번호가 없다. 그래서 받아 둔 저장소의 커밋, 게임 안의 「새 소식」(data/news.js),
// 공개된 게임이 스스로 알리는 지문(/api/version, 지은 파일의 sha256 앞 24자)으로 알아본다
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Refused } from './draft.mjs';
import { caged } from './game.mjs';
const LINES = 60,
  line = (t, n) => (typeof t === 'string' ? t.slice(0, n) : '');
/** 게임의 「새 소식」에서 쓸 것만. 모양이 다른 칸은 뺀다 */
export const cleanNews = (l) =>
  (Array.isArray(l) ? l.slice(0, 500) : [])
    .filter((x) => Number.isInteger(x?.id) && typeof x.name === 'string' && Array.isArray(x.list))
    .map((x) => ({
      id: x.id,
      day: line(x.day, 20),
      name: line(x.name, 60),
      say: line(x.say, 200),
      list: x.list.map((r) => line(r?.[1], 200)).filter(Boolean),
    }))
    .sort((a, b) => b.id - a.id);
export async function openGameVersion({ c, game, live = async () => null }) {
  const git = (args, more = {}) =>
    new Promise((ok, no) =>
      execFile(
        'git',
        ['-C', c.game, ...args],
        {
          windowsHide: true,
          timeout: 120000,
          maxBuffer: 64e6,
          env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }, // 로그인을 물으며 멈추지 않는다
          ...more,
        },
        (e, out) => (e ? no(e) : ok(out)),
      ),
    );
  const newsAt = async (sha) => {
    const dir = join(c.work, 'builds', `news-${sha.slice(0, 12)}`);
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'news.mjs'), await git(['show', `${sha}:data/news.js`]));
      const url = JSON.stringify(pathToFileURL(join(dir, 'news.mjs')).href),
        code = `import { NEWS } from ${url}; process.stdout.write(JSON.stringify(NEWS))`;
      return cleanNews(JSON.parse((await caged(dir, ['--input-type=module', '-e', code])).stdout));
    } catch {
      return []; // 옛 게임에는 새 소식이 없다
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  };
  const logOf = async (range) =>
    (await git(['log', '--no-merges', `-${LINES}`, '--format=%H%x1f%cI%x1f%s', '--end-of-options', range]))
      .split('\n')
      .filter(Boolean)
      .map((x) => x.split('\x1f'))
      .map(([sha, at, text]) => ({ sha, at, text: line(text, 200) }));
  const print = async (sha) =>
    createHash('sha256')
      .update(await git(['show', `${sha}:dist/index.html`], { encoding: 'buffer' }))
      .digest('hex')
      .slice(0, 24);
  /** 공개된 게임이 어느 커밋인지 지문으로 찾는다. 모르는 지문이면 commit이 없다 */
  const findLive = async (top) => {
    const v = await live();
    if (!v) return null;
    const l = (await git(['log', `-${LINES}`, '--format=%H', '--end-of-options', top, '--', 'dist/index.html']))
      .split('\n')
      .filter(Boolean);
    for (const sha of l) if ((await print(sha).catch(() => '')) === v) return { commit: sha, same: v === mine };
    return { commit: null, same: v === mine };
  };
  const mine = await print(game.commit).catch(() => ''),
    [news, log] = await Promise.all([newsAt(game.commit), logOf(game.commit).catch(() => [])]),
    at = (await git(['log', '-1', '--format=%cI', '--end-of-options', game.commit])).trim(),
    want = c.want ?? c.ref;
  let next = null, // 아직 살피지 않았으면 null, 새 게임이 없으면 { to: null }
    open = null; // 공개된 게임
  const state = () => ({ commit: game.commit, at, news, log, next, open });
  return {
    state,
    async look() {
      try {
        await git(['fetch', '--quiet', '--prune', 'origin']);
      } catch {
        throw new Refused('새 게임을 살피지 못했다. 인터넷과 GitHub 로그인을 본다');
      }
      const to = (await git(['rev-parse', '--verify', '--end-of-options', `${want}^{commit}`])).trim();
      next =
        to === game.commit
          ? { to: null, news: [], log: [] }
          : {
              to,
              news: (await newsAt(to)).filter((x) => x.id > (news[0]?.id ?? 0)),
              log: await logOf(`${game.commit}..${to}`),
            };
      open = await findLive(to).catch(() => null);
      return state();
    },
  };
}
