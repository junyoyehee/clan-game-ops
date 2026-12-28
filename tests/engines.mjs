// 이 컴퓨터에 깔린 진짜 Claude Code와 Codex를 켜서 팀이 끝까지 도는지 본다. 모델만 가짜(이 파일의 작은 서버)라서 바깥에 묻지 않고 돈도 들지 않는다.
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openClaude } from '../packages/agents/claude.mjs';
import { openCodex } from '../packages/agents/codex.mjs';
import { first } from '../packages/agents/settings.mjs';
import { openCustomers } from '../packages/customers/index.mjs';
import { answer, openTeam } from '../apps/server/team.mjs';
const SLOW = +(process.env.SLOW ?? 0), // 맡은 담당이 이만큼 늦게 답한다(ms)
  work = mkdtempSync(join(tmpdir(), 'ops-')),
  asked = []; // 모델이 받은 것
let bad = 0,
  n = 0;
const check = (name, ok, d = '') => {
  console.log(ok ? '합격  ' : '불합격', name, ok ? '' : JSON.stringify(d).slice(0, 1500));
  if (!ok) bad++;
};
const read = async (q) => {
  let t = '';
  for await (const d of q) t += d;
  return t ? JSON.parse(t) : null;
};
const serve = (f) =>
  new Promise((ok) => {
    const s = createServer((q, r) =>
      f(q, r).catch((e) => {
        console.error(e);
        r.end();
      }),
    ).listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${s.address().port}`));
  });
// 가짜 모델. 팀장은 행사 담당에게 맡기고, 행사 담당은 마을을 본다
const model = await serve(async (q, r) => {
  const b = await read(q),
    ev = (t, x) => r.write(`event: ${t}\ndata: ${JSON.stringify({ type: t, ...x })}\n\n`),
    id = ++n;
  if (q.url.startsWith('/v1/messages') && !q.url.includes('count_tokens')) {
    const names = (b.tools ?? []).map((t) => t.name),
      did = JSON.stringify(b.messages.at(-1)).includes('tool_result');
    asked.push({ who: 'claude', names, body: b, head: q.headers });
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    ev('message_start', {
      message: {
        id: 'm' + id,
        type: 'message',
        role: 'assistant',
        model: b.model,
        content: [],
        stop_reason: null,
        usage: { input_tokens: 10, output_tokens: 1 },
      },
    });
    const put = (i, start, ...d) => {
      ev('content_block_start', { index: i, content_block: start });
      d.forEach((delta) => ev('content_block_delta', { index: i, delta }));
      ev('content_block_stop', { index: i });
    };
    put(
      0,
      { type: 'text', text: '' },
      { type: 'text_delta', text: did ? '행사 담당이 ' : '맡겨 ' },
      { type: 'text_delta', text: did ? '보고 왔다' : '본다' },
    );
    if (!did)
      put(
        1,
        { type: 'tool_use', id: 'tu' + id, name: 'mcp__ops__hand_over', input: {} },
        { type: 'input_json_delta', partial_json: JSON.stringify({ to: 'event', task: '마을을 본다' }) },
      );
    ev('message_delta', { delta: { stop_reason: did ? 'end_turn' : 'tool_use' }, usage: { output_tokens: 20 } });
    ev('message_stop', {});
    return r.end();
  }
  if (q.url.startsWith('/v1/responses')) {
    const did = JSON.stringify(b.input).includes('function_call_output'),
      flat = (b.tools ?? []).flatMap((t) =>
        t.type === 'namespace' ? t.tools.map((x) => ({ ...x, ns: t.name })) : [t],
      );
    asked.push({ who: 'codex', names: flat.map((t) => t.name ?? t.type), body: b });
    if (SLOW && !did && asked.filter((a) => a.who === 'codex').length === 1)
      await new Promise((ok) => setTimeout(ok, SLOW));
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    ev('response.created', { response: { id: 'r' + id } });
    const look = flat.find((t) => t.name === 'look');
    if (!did && look) {
      const item = {
        type: 'function_call',
        id: 'fc' + id,
        call_id: 'c' + id,
        name: 'look',
        namespace: look.ns,
        arguments: '{}',
      };
      ev('response.output_item.added', { output_index: 0, item });
      ev('response.output_item.done', { output_index: 0, item });
    } else {
      const item = { type: 'message', id: 'ms' + id, role: 'assistant', content: [] };
      ev('response.output_item.added', { output_index: 0, item });
      ev('response.output_text.delta', { item_id: item.id, output_index: 0, content_index: 0, delta: '눈이 온다' });
      ev('response.output_item.done', {
        output_index: 0,
        item: { ...item, content: [{ type: 'output_text', text: '눈이 온다' }] },
      });
    }
    ev('response.completed', {
      response: {
        id: 'r' + id,
        usage: {
          input_tokens: 10,
          output_tokens: 5,
          total_tokens: 15,
          input_tokens_details: { cached_tokens: 0 },
          output_tokens_details: { reasoning_tokens: 0 },
        },
      },
    });
    return r.end();
  }
  r.writeHead(404, { 'content-type': 'application/json' });
  r.end('{}');
});
const homes = { claude: join(work, 'claude'), codex: join(work, 'codex') };
mkdirSync(homes.codex);
// 개인 설정에 다른 도구 서버가 있어도 이 대화에는 끼어들지 못해야 한다
writeFileSync(
  join(homes.codex, 'config.toml'),
  `model="gpt-fake"\nmodel_provider="fake"\n[model_providers.fake]\nname="fake"\nbase_url="${model}/v1"\nwire_api="responses"\n[mcp_servers.mine]\ncommand="no-such-program"\n`,
);
const quiet = { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' },
  engines = {
    claude: openClaude({
      command: process.env.OPS_CLAUDE ?? 'claude',
      dir: join(work, 'run'),
      more: { ANTHROPIC_BASE_URL: model, ANTHROPIC_API_KEY: 'fake', ...quiet },
    }),
    codex: openCodex({ command: process.env.OPS_CODEX ?? 'codex', dir: join(work, 'run') }),
  };
const [c, x] = await Promise.all([engines.claude.look(homes.claude), engines.codex.look(homes.codex)]);
check('깔린 Claude Code의 판과 모델을 안다', !!c.version && c.models.length > 1 && !!c.models[0].name, c);
check('깔린 Codex의 판, 모델, 홈을 안다', !!x.version && x.models.length > 1 && !!x.home, x);
check('계정의 전자우편은 돌려주지 않는다', !JSON.stringify([c, x]).includes('@'));
const settings = first();
settings.team.find((a) => a.id === 'event').engine = 'codex';
const told = [],
  gm = {
    kit: () => null,
    state: () => ({ events: [], log: [], wx: 'snow' }),
    run: async () => ({}),
  };
let url;
const team = openTeam({
  engines,
  settings: () => settings,
  homes: (k) => homes[k],
  gm,
  customers: openCustomers(),
  tell: (k, v) => told.push([k, v]),
  url: () => url,
});
url = await serve(async (q, r) => {
  if (q.method !== 'POST') return r.writeHead(405).end();
  await answer(r, await team.mcp(q.headers.authorization, await read(q)));
});
const from = Date.now(),
  one = await team.say({ to: 'lead', text: '마을 어때?' });
await one.done;
const st = team.state(),
  types = st.events.map((e) => `${e.agent}:${e.type}`);
check(
  '팀장(Claude)이 맡기고 행사 담당(Codex)이 보고 온다',
  st.chat.at(-1).text === '행사 담당이 보고 왔다' && types.includes('event:finished'),
  [st.chat, types],
);
check(
  '맡긴 일, 부른 도구, 받은 답이 차례대로 남는다',
  [
    'lead:started',
    'lead:call',
    'lead:handed',
    'event:started',
    'event:call',
    'event:back',
    'event:finished',
    'lead:back',
    'lead:finished',
  ].every((t, i, l) => types.indexOf(t) >= 0 && (!i || types.indexOf(t) > types.indexOf(l[i - 1]))),
  types,
);
check('말이 흘러나오는 대로 보인다', told.filter(([k, v]) => k === 'live' && v.type === 'delta').length >= 3);
check(
  '쓴 양이 남는다',
  st.events.some((e) => e.type === 'used' && e.agent === 'lead' && e.in > 0) &&
    st.events.some((e) => e.type === 'used' && e.agent === 'event'),
);
const claude = asked.find((a) => a.who === 'claude'),
  codex = asked.find((a) => a.who === 'codex');
check(
  'Claude에게는 운영툴의 도구만 있다',
  claude.names.length > 3 && claude.names.every((t) => t.startsWith('mcp__ops__')),
  claude.names,
);
const extra = codex.names.filter((t) => !team.toolNames('event').includes(t));
check(
  'Codex에게는 운영툴의 도구와 해 없는 것만 있다',
  codex.names.includes('look') && extra.every((t) => /mcp_resource|^message_user$|^request_user_input$/.test(t)),
  extra,
);
check(
  '우리가 준 말만 지시로 들어간다',
  JSON.stringify(claude.body.system).includes('운영 팀장') &&
    !/CLAUDE\.md|AGENTS\.md/.test(JSON.stringify([claude.body, codex.body])),
);
const two = await team.say({ to: 'lead', text: '다시 봐 줘' });
await two.done;
check(
  '앞의 대화를 잇는다',
  asked.filter((a) => a.who === 'claude').at(-1).body.messages.length > 3 &&
    team.state().chat.at(-1).text === '행사 담당이 보고 왔다',
  team.state().chat.at(-1),
);
// 부탁 하나 동안만 사는 열쇠가 두 프로그램의 기록에 남지 않는다
const files = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? files(join(d, f.name)) : f.isFile() ? [join(d, f.name)] : [],
  );
const left = files(work).filter((f) => statSync(f).size < 5e6 && /Bearer [0-9a-f]{48}/.test(readFileSync(f, 'latin1')));
check('열쇠가 파일에 남지 않는다', !left.length, left);
if (SLOW) console.log(`맡긴 일이 ${Math.round((Date.now() - from) / 1000)}초 걸려도 답을 받았다`);
Object.values(engines).forEach((e) => e.close());
process.exit(bad ? 1 : 0);
