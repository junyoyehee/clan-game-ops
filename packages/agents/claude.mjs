// Claude 엔진. Claude Agent SDK로 이 컴퓨터에 깔린, 고치지 않은 Claude Code를 켠다. 로그인은 자리에 앉은 사람이 그 프로그램에서 직접 한다.
// 셸과 파일 같은 원래 도구는 모두 끄고 운영툴의 도구만 준다.
import { mkdir } from 'node:fs/promises';
import { boxEnv, findProgram, once, openLogin } from './run.mjs';
export const HOME = 'CLAUDE_CONFIG_DIR';
export const findClaude = (command, look) => findProgram('claude', command, [['USERPROFILE', '.local', 'bin']], look);
// 로그인하지 않았을 때 할 일을 알려 준다
export const sayError = (t) =>
  /not logged in|\/login|authenticat|invalid api key|oauth/i.test(t)
    ? 'Claude에 로그인해야 한다. 「에이전트 설정」에서 로그인 창을 연다'
    : t;
const TOOL = 'mcp__ops__';
export const claudeOptions = ({ system, tools, url, resume, model, effort, steps = 40 }) => ({
  tools: [], // 셸, 파일, 웹, 하위 에이전트까지 원래 도구를 모두 뺀다
  strictMcpConfig: true,
  mcpServers: { ops: { type: 'http', url, headers: { Authorization: 'Bearer ${OPS_RUN_KEY}' } } }, // 열쇠는 명령줄에 남지 않게 환경 변수로 준다
  allowedTools: tools.map((t) => TOOL + t),
  permissionMode: 'dontAsk',
  settingSources: [], // 이 컴퓨터의 개인 설정, 기억, 훅을 읽지 않는다
  systemPrompt: system,
  includePartialMessages: true,
  thinking: { type: 'adaptive', display: 'summarized' },
  maxTurns: steps,
  ...(resume ? { resume } : {}),
  ...(model ? { model } : {}),
  ...(effort ? { effort } : {}),
});
export function openClaude({
  command,
  dir,
  env = process.env,
  more = {},
  sdk = () => import('@anthropic-ai/claude-agent-sdk'),
}) {
  let bin = findClaude(command, { env });
  const box = { ...boxEnv(env, [HOME]), ...more },
    live = new Set(),
    at = (home) => (home ? { ...box, [HOME]: home } : box);
  const base = async (home, stop) => {
    await mkdir(dir, { recursive: true });
    if (home) await mkdir(home, { recursive: true, mode: 0o700 });
    live.add(stop);
    return {
      cwd: dir,
      abortController: stop,
      pathToClaudeCodeExecutable: bin.at(-1),
      ...(bin.length > 1 ? { executable: 'node' } : {}),
    };
  };
  const installed = async () => {
    await mkdir(dir, { recursive: true });
    bin = findClaude(command, { env }); // 켠 뒤에 깔았거나 자리가 바뀌었을 수 있다
    const r = await once(bin, ['--version'], { env: box, cwd: dir });
    return r?.code === 0 ? r.text.slice(0, 60) : null;
  };
  return {
    name: 'claude',
    installed,
    // 깔렸는지, 로그인했는지, 고를 수 있는 모델. 모델을 부르지 않는다. 전자우편 같은 계정 정보는 돌려주지 않는다
    async look(home) {
      const version = await installed();
      if (!version) return { version: null, login: null, models: [] };
      const r = await once(bin, ['auth', 'status', '--json'], { env: at(home), cwd: dir });
      let who = {};
      try {
        who = JSON.parse(r.text);
      } catch {
        /* 옛 판은 이 말을 모른다 */
      }
      const login = who.loggedIn === undefined ? null : { ok: !!who.loggedIn, plan: who.subscriptionType ?? '' };
      const stop = new AbortController(),
        late = setTimeout(() => stop.abort(), 20000);
      let models = [];
      try {
        const { query } = await sdk(),
          q = query({
            // 말을 보내지 않고 목록만 받는다
            prompt: (async function* () {
              await new Promise((ok) => stop.signal.addEventListener('abort', ok, { once: true }));
            })(),
            options: {
              ...(await base(home, stop)),
              env: at(home),
              tools: [],
              settingSources: [],
              strictMcpConfig: true,
              persistSession: false,
            },
          });
        models = (await q.supportedModels()).map((m) => ({
          id: m.value,
          name: m.displayName,
          efforts: m.supportedEffortLevels ?? [],
        }));
      } catch {
        /* 목록이 없어도 처음 값으로 쓸 수 있다 */
      } finally {
        clearTimeout(late);
        live.delete(stop);
        stop.abort();
      }
      return { version, login, models };
    },
    login: (home) => openLogin(bin, ['auth', 'login'], { env: box, home: home && { name: HOME, dir: home } }),
    /**
     * 부탁 하나. onText: 다 된 말 한 덩이, onLive: 흘러나오는 것 { type: 'delta' | 'think' | 'usage' }
     * 끝나면 { session }을 돌려준다
     */
    async ask({ text, key, signal, onText, onLive = () => {}, home, ...o }) {
      const { query } = await sdk(),
        stop = new AbortController(),
        halt = () => stop.abort();
      if (signal?.aborted) throw new Error('멈췄다');
      signal?.addEventListener('abort', halt, { once: true });
      let session = null,
        end = null,
        err = '';
      try {
        const q = query({
          prompt: text,
          options: {
            ...claudeOptions(o),
            ...(await base(home, stop)),
            env: { ...at(home), OPS_RUN_KEY: key, MCP_TOOL_TIMEOUT: '1800000', ENABLE_TOOL_SEARCH: '0' },
            stderr: (d) => {
              err = (err + d).slice(-400);
            },
          },
        });
        for await (const m of q) {
          session = m.session_id ?? session;
          const d = m.type === 'stream_event' && m.event.type === 'content_block_delta' && m.event.delta;
          if (d?.type === 'text_delta') onLive({ type: 'delta', text: d.text });
          if (d?.type === 'thinking_delta' && d.thinking) onLive({ type: 'think', text: d.thinking });
          if (m.type === 'assistant')
            for (const c of m.message?.content ?? []) if (c.type === 'text' && c.text) onText(c.text);
          if (m.type === 'result') {
            end = m;
            const u = m.usage ?? {};
            onLive({
              type: 'usage',
              in: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
              out: u.output_tokens ?? 0,
            });
          }
        }
      } catch (e) {
        if (signal?.aborted) throw new Error('멈췄다');
        if (!end)
          throw new Error(
            /ENOENT|not found at|native binary/i.test(e.message)
              ? 'Claude Code를 찾지 못했다'
              : sayError(err || e.message).slice(0, 300),
          );
      } finally {
        signal?.removeEventListener('abort', halt);
        live.delete(stop);
      }
      if (signal?.aborted) throw new Error('멈췄다');
      if (!end || end.is_error)
        throw new Error(
          (end?.subtype === 'error_max_turns'
            ? '한 부탁에서 할 수 있는 만큼 했다. 이어서 하라고 말하면 더 한다'
            : sayError(String(end?.result || err || 'Claude Code가 답 없이 끝났다'))
          ).slice(0, 300),
        );
      return { session };
    },
    close: () => live.forEach((s) => s.abort()),
  };
}
