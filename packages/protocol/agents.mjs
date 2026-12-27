// 운영팀 에이전트의 정의와, 그들이 일할 때 나오는 이벤트. 「운영팀」 탭의 노드와 일한 기록은 이 이벤트로만 움직인다.
export const ENGINES = ['claude', 'codex'];
// 에이전트에게 줄 수 있는 도구 전부. 셸, 파일 쓰기, 이용자 자료는 없다. ask: 사람이 단추로 허락해야 하는 것
export const TOOLS = {
  read_values: { name: '값 읽기' }, set_value: { name: '초안 고치기' }, undo: { name: '되돌리기' }, capture: { name: '화면 찍기' },
  simulate: { name: '여러 판 돌리기' }, preview_issue: { name: '이슈 글 만들기' }, send_issue: { name: '이슈 내기' },
  hand_over: { name: '다른 담당에게 넘기기' }, request_release: { name: '공개 부탁하기', ask: true },
};
const str = (x, n) => typeof x === 'string' && x.trim().length > 0 && x.length <= n, id = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(x);
// 고칠 것이 없으면 null, 아니면 까닭
export function refuseAgent(a) {
  if (!a || typeof a !== 'object') return '정의가 아니다';
  if (!id(a.id)) return '이름표(id)는 영어 소문자, 숫자, - 로 적는다';
  if (!str(a.name, 20)) return '이름은 스무 자까지 적는다';
  if (!str(a.job, 500)) return '맡은 일을 적는다';
  if (!ENGINES.includes(a.engine)) return '엔진은 claude나 codex이다';
  if (!Array.isArray(a.tools) || new Set(a.tools).size !== a.tools.length || !a.tools.every((t) => typeof t === 'string' && Object.hasOwn(TOOLS, t))) return '모르는 도구이거나 같은 도구가 둘이다';
  const extra = Object.keys(a).find((k) => !['id', 'name', 'job', 'engine', 'tools'].includes(k)); return extra ? `모르는 칸: ${extra}` : null;
}
export const needsPerson = (tool) => !Object.hasOwn(TOOLS, tool) || !!TOOLS[tool].ask;
// 이벤트마다 꼭 있어야 하는 칸. 모두 { agent, run, at }을 함께 가진다
const EVENTS = {
  started: (e) => str(e.task, 500), tool: (e) => Object.hasOwn(TOOLS, e.tool), handed: (e) => id(e.to) && str(e.task, 500),
  result: (e) => ['draft', 'issue', 'image', 'report', 'text'].includes(e.kind) && str(e.ref, 300), asked: (e) => Object.hasOwn(TOOLS, e.tool) && str(e.ask, 100),
  answered: (e) => str(e.ask, 100) && typeof e.allow === 'boolean', finished: () => true, failed: (e) => str(e.why, 500),
};
export const isEvent = (e) => !!e && Object.hasOwn(EVENTS, e.type) && id(e.agent) && str(e.run, 100) && Number.isFinite(e.at) && !!EVENTS[e.type](e);
// 이벤트를 차례로 읽어 담당마다 지금 상태를 낸다. 다시 보기도 이 함수로 그때까지의 이벤트만 읽는다
export function stateOf(events, until = Infinity) {
  const out = {};
  for (const e of events) {
    if (!isEvent(e) || e.at > until) continue;
    const s = (out[e.agent] ??= { state: 'idle', task: null, tool: null, ask: null, results: [] });
    if (e.type === 'started') Object.assign(s, { state: 'working', run: e.run, task: e.task, tool: null, ask: null, results: [] });
    else if (e.run !== s.run) continue; // 이미 지나간 일의 늦은 소식
    else if (e.type === 'tool') s.tool = e.tool;
    else if (e.type === 'result') s.results.push({ kind: e.kind, ref: e.ref });
    else if (e.type === 'asked') Object.assign(s, { state: 'waiting', ask: e.ask, tool: e.tool });
    else if (e.type === 'answered') { if (s.ask === e.ask) Object.assign(s, { state: 'working', ask: null }); }
    else if (e.type === 'finished' || e.type === 'failed') Object.assign(s, { state: e.type === 'failed' ? 'failed' : 'done', tool: null, ask: null, ...(e.why ? { why: e.why } : {}) });
  }
  return out;
}
