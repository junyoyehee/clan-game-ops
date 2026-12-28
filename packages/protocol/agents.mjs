// 운영팀 에이전트의 정의와, 그들이 일할 때 나오는 이벤트. 「운영팀」 탭의 노드와 일한 기록은 이 이벤트로만 움직인다.
export const ENGINES = ['claude', 'codex'];
// 운영팀에게 줄 수 있는 도구 전부. 게임의 값을 고치는 도구, 셸, 파일 쓰기, 배포, 이용자에게 답하거나 보상하고 제재하는 도구는 아예 없다.
// ask: 사람이 허락해야 하는 것. soon: 아직 만들지 않아 에이전트에게 주지 않는 것
export const TOOLS = {
  look: { name: '시험 마을 보기' },
  gm: { name: 'GM 명령' },
  rehearse: { name: '행사 앞당겨 보기' },
  read_stats: { name: '게임 지표 읽기' },
  read_customers: { name: '고객 자료 읽기(가린 것)' },
  hand_over: { name: '다른 담당에게 맡기기' },
  capture: { name: '화면 찍기', soon: true },
  draft_event: { name: '행사 고치기(시험 마을)' },
  check_event: { name: '이벤트 점검하기', soon: true },
  draft_notice: { name: '공지 쓰기(시험 마을)' },
  read_values: { name: '값 읽기', soon: true },
  simulate: { name: '여러 판 돌리기', soon: true },
  draft_proposal: { name: '제안서 쓰기', soon: true },
  to_desk: { name: '고객센터로 넘기기', ask: true, soon: true },
  send_issue: { name: '이슈 내기', ask: true, soon: true },
  open_event: { name: '실제 게임에 이벤트 열기', ask: true, soon: true },
  send_notice: { name: '공지 내보내기', ask: true, soon: true },
};
// 사용자가 정한 운영팀 넷 (2026-12-27). 고객 응대는 독립된 고객센터가 한다
export const TEAM = [
  {
    id: 'lead',
    name: '운영 팀장',
    job: '사람의 말을 듣고 시험 마을에서 바로 보여 준다. 결과를 모아 알린다',
    engine: 'claude',
    tools: ['look', 'gm', 'rehearse', 'draft_event', 'draft_notice', 'read_stats', 'hand_over', 'send_issue'],
  },
  {
    id: 'event',
    name: '행사·맵',
    job: '이벤트의 날짜, 맵, 보상을 짜고 시험 마을에서 앞당겨 본다',
    engine: 'claude',
    tools: ['look', 'gm', 'rehearse', 'hand_over', 'capture', 'draft_event', 'check_event', 'open_event'],
  },
  {
    id: 'balance',
    name: '밸런스·분석',
    job: '자료를 읽고 여러 판을 돌려 개발팀에 줄 제안서를 쓴다. 읽기와 제안만 한다',
    engine: 'claude',
    tools: [
      'look',
      'read_stats',
      'read_customers',
      'hand_over',
      'read_values',
      'simulate',
      'draft_proposal',
      'to_desk',
    ],
  },
  {
    id: 'news',
    name: '소식',
    job: '공지의 초안을 쓰고 내보낼 시각을 잡는다',
    engine: 'claude',
    tools: ['look', 'hand_over', 'draft_notice', 'send_notice', 'capture'],
  },
];
export const canUse = (agent, tool) =>
  !!(typeof agent === 'string' ? TEAM.find((a) => a.id === agent) : agent)?.tools.includes(tool) && !TOOLS[tool].soon;
const str = (x, n) => typeof x === 'string' && x.trim().length > 0 && x.length <= n,
  id = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(x);
// 고칠 것이 없으면 null, 아니면 까닭
export function refuseAgent(a) {
  if (!a || typeof a !== 'object') return '정의가 아니다';
  if (!id(a.id)) return '이름표(id)는 영어 소문자, 숫자, - 로 적는다';
  if (!str(a.name, 20)) return '이름은 스무 자까지 적는다';
  if (!str(a.job, 500)) return '맡은 일을 적는다';
  if (!ENGINES.includes(a.engine)) return '엔진은 claude나 codex이다';
  if (
    !Array.isArray(a.tools) ||
    new Set(a.tools).size !== a.tools.length ||
    !a.tools.every((t) => typeof t === 'string' && Object.hasOwn(TOOLS, t))
  )
    return '모르는 도구이거나 같은 도구가 둘이다';
  // 비워 두면 엔진의 처음 값을 쓴다
  if (a.model !== undefined && !(typeof a.model === 'string' && /^[\w.:/[\]-]{0,80}$/.test(a.model)))
    return '모르는 모델 이름이다';
  if (a.effort !== undefined && !(typeof a.effort === 'string' && /^[a-z]{0,12}$/.test(a.effort)))
    return '모르는 생각 깊이이다';
  const extra = Object.keys(a).find((k) => !['id', 'name', 'job', 'engine', 'tools', 'model', 'effort'].includes(k));
  return extra ? `모르는 칸: ${extra}` : null;
}
// 팀의 구성. 팀장은 늘 있고, 많아야 여덟이다
export function refuseTeam(l) {
  if (!Array.isArray(l) || !l.length || l.length > 8) return '담당은 하나에서 여덟까지 둔다';
  for (const a of l) {
    const no = refuseAgent(a);
    if (no) return a?.name ? `${a.name}: ${no}` : no;
  }
  if (new Set(l.map((a) => a.id)).size !== l.length) return '같은 이름표(id)가 둘이다';
  if (new Set(l.map((a) => a.name.trim())).size !== l.length) return '같은 이름의 담당이 둘이다';
  return l[0].id === 'lead' ? null : '운영 팀장은 뺄 수 없다';
}
export const needsPerson = (tool) => !Object.hasOwn(TOOLS, tool) || !!TOOLS[tool].ask;
// 이벤트마다 꼭 있어야 하는 칸. 모두 { agent, run, at }을 함께 가진다
const EVENTS = {
  started: (e) => str(e.task, 500),
  tool: (e) => Object.hasOwn(TOOLS, e.tool),
  handed: (e) => id(e.to) && str(e.task, 500),
  result: (e) => ['event', 'notice', 'proposal', 'issue', 'image'].includes(e.kind) && str(e.ref, 300),
  asked: (e) => Object.hasOwn(TOOLS, e.tool) && str(e.ask, 100),
  answered: (e) => str(e.ask, 100) && typeof e.allow === 'boolean',
  // 하는 일을 그대로 보는 기록: 한 말, 부른 도구와 받은 답, 쓴 양
  said: (e) => str(e.text, 2000),
  call: (e) => str(e.call, 40) && Object.hasOwn(TOOLS, e.tool) && str(e.name, 60) && str(e.args, 700),
  back: (e) => str(e.call, 40) && typeof e.ok === 'boolean' && str(e.text, 700) && Number.isFinite(e.ms),
  used: (e) => Number.isInteger(e.in) && Number.isInteger(e.out),
  finished: () => true,
  failed: (e) => str(e.why, 500),
};
export const isEvent = (e) =>
  !!e &&
  Object.hasOwn(EVENTS, e.type) &&
  id(e.agent) &&
  str(e.run, 100) &&
  Number.isFinite(e.at) &&
  !!EVENTS[e.type](e);
// 이벤트를 차례로 읽어 담당마다 지금 상태를 낸다. 다시 보기도 이 함수로 그때까지의 이벤트만 읽는다
export function stateOf(events, until = Infinity) {
  const out = {};
  for (const e of events) {
    if (!isEvent(e) || e.at > until) continue;
    const s = (out[e.agent] ??= { state: 'idle', task: null, tool: null, ask: null, results: [] });
    if (e.type === 'started')
      Object.assign(s, {
        state: 'working',
        run: e.run,
        task: e.task,
        tool: null,
        ask: null,
        why: undefined,
        results: [],
        since: e.at,
        steps: 0,
        in: 0,
        out: 0,
      });
    else if (e.run !== s.run)
      continue; // 이미 지나간 일의 늦은 소식
    else if (e.type === 'tool') s.tool = e.tool;
    else if (e.type === 'call') Object.assign(s, { tool: e.tool, doing: e.name, steps: s.steps + 1 });
    else if (e.type === 'back') Object.assign(s, { tool: null, doing: null });
    else if (e.type === 'said') s.last = e.text;
    else if (e.type === 'used') Object.assign(s, { in: s.in + e.in, out: s.out + e.out });
    else if (e.type === 'result') s.results.push({ kind: e.kind, ref: e.ref });
    else if (e.type === 'asked') Object.assign(s, { state: 'waiting', ask: e.ask, tool: e.tool });
    else if (e.type === 'answered') {
      if (s.ask === e.ask) Object.assign(s, { state: 'working', ask: null });
    } else if (e.type === 'finished' || e.type === 'failed')
      Object.assign(s, {
        state: e.type === 'failed' ? 'failed' : 'done',
        tool: null,
        doing: null,
        ask: null,
        until: e.at,
        ...(e.why ? { why: e.why } : {}),
      });
  }
  return out;
}
