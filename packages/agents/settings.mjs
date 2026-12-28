// 운영팀의 설정: 어느 엔진을 쓰는지, 그 엔진의 홈 폴더, 팀의 구성. 이 컴퓨터의 workspace/agents.json에만 둔다. 열쇠나 토큰은 여기에 없다
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { ENGINES, TEAM, TOOLS, refuseTeam } from '../protocol/agents.mjs';
export const first = () => ({
  engine: 'claude', // 새 담당이 처음에 쓰는 엔진
  claude: { home: 'desktop', dir: '' },
  codex: { home: 'desktop', dir: '' },
  team: structuredClone(TEAM),
});
// 저장할 때 있던 도구를 함께 적어 둔다. 운영툴이 새 도구를 들이면 원래 팀의 담당에게 한 번만 더해 주고, 사람이 뺀 것은 다시 넣지 않는다
const BEFORE = Object.keys(TOOLS).filter((t) => t !== 'read_stats');
const grow = ({ knew = BEFORE, ...x }) => ({
  ...x,
  team: x.team.map((a) => {
    const more = TEAM.find((b) => b.id === a.id)?.tools.filter((t) => !knew.includes(t) && !a.tools.includes(t)) ?? [];
    return more.length ? { ...a, tools: [...a.tools, ...more] } : a;
  }),
});
const inside = (dir, box) => {
  const r = relative(box, dir);
  return !r || (!r.startsWith('..') && !isAbsolute(r));
};
/** 고칠 것이 없으면 null, 아니면 까닭. root: 운영툴의 폴더, work: 그 안의 git에 올라가지 않는 폴더 */
export function refuseSettings(x, { root, work }) {
  if (!x || typeof x !== 'object') return '설정이 아니다';
  const extra = Object.keys(x).find((k) => !['engine', 'claude', 'codex', 'team'].includes(k));
  if (extra) return `모르는 칸: ${extra}`;
  if (!ENGINES.includes(x.engine)) return '엔진은 claude나 codex이다';
  for (const k of ENGINES) {
    const e = x[k];
    if (!e || !['desktop', 'own'].includes(e.home) || typeof e.dir !== 'string' || Object.keys(e).length !== 2)
      return '홈 폴더의 설정이 아니다';
    if (e.home === 'desktop' || !e.dir) continue;
    if (e.dir.length > 300 || /[\0\r\n"%]/.test(e.dir) || !isAbsolute(e.dir))
      return '폴더는 드라이브부터 끝까지 적는다. 예: D:\\ops\\claude-home';
    // 로그인 정보가 들어갈 폴더이다. 공개된 저장소에 딸려 올라가지 않게 한다
    if (inside(resolve(e.dir), root) && !inside(resolve(e.dir), work))
      return '운영툴 폴더 안에는 둘 수 없다. 다른 곳을 고른다';
  }
  if (homeOf(x, 'claude', work) && homeOf(x, 'claude', work) === homeOf(x, 'codex', work))
    return 'Claude와 Codex의 폴더를 따로 고른다';
  return refuseTeam(x.team);
}
/** 따로 쓰는 홈의 폴더. 데스크톱과 같이 쓰면 null */
export const homeOf = (s, k, work) => (s[k].home === 'own' ? resolve(s[k].dir || join(work, 'home', k)) : null);
export async function openSettings(file, where) {
  let now = first();
  try {
    const x = grow({ ...first(), knew: undefined, ...JSON.parse(await readFile(file, 'utf8')) });
    if (!refuseSettings(x, where)) now = x;
  } catch {
    /* 처음이거나 읽을 수 없으면 처음 값으로 켠다 */
  }
  return {
    get: () => now,
    home: (k) => homeOf(now, k, where.work),
    async set(x) {
      const no = refuseSettings(x, where);
      if (no) return no;
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file + '.new', JSON.stringify({ ...x, knew: Object.keys(TOOLS) }, null, 1));
      await rename(file + '.new', file);
      now = structuredClone(x);
      return null;
    },
  };
}
