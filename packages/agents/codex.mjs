// Codex 엔진. 이 컴퓨터에 깔린 Codex의 app-server를 켜고 줄마다 JSON 하나로 이야기한다(stdio). 로그인은 사람이 Codex에서 직접 한다.
// 말의 모양은 `codex app-server generate-ts`가 뽑은 타입(0.180.0)으로 확인했다. 실험 기능이라 판이 바뀌면 다시 본다.
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { boxEnv, findProgram, once, openLogin } from './run.mjs';
export const HOME = 'CODEX_HOME';
export const findCodex = (command, look) =>
  findProgram(
    'codex',
    command,
    [
      ['CODEX_INSTALL_DIR'],
      ['LOCALAPPDATA', 'Programs', 'OpenAI', 'Codex', 'bin'],
      ['CODEX_HOME', 'packages', 'standalone', 'current', 'bin'],
      ['USERPROFILE', '.codex', 'packages', 'standalone', 'current', 'bin'],
      ['LOCALAPPDATA', 'OpenAI', 'Codex', 'bin', '*'], // 데스크톱 앱이 푸는 곳. 앱의 판이 바뀌면 폴더도 바뀐다
    ],
    look,
  );
export const sayError = (t) =>
  /not logged in|codex login|unauthori[sz]ed|401|sign in|authenticat/i.test(t)
    ? 'Codex에 로그인해야 한다. 「에이전트 설정」에서 로그인 창을 연다'
    : t;
// Codex가 스스로 들고 오는 것을 모두 끈다: 셸, 그림 보기, 하위 에이전트, 앱, 꾸러미, 훅, 브라우저, 컴퓨터 쓰기, 기억
const OFF = [
  'shell_tool',
  'unified_exec',
  'view_image',
  'multi_agent',
  'multi_agent_v2',
  'goals',
  'apps',
  'plugins',
  'remote_plugin',
  'hooks',
  'image_generation',
  'browser_use',
  'browser_use_external',
  'computer_use',
  'in_app_browser',
  'code_mode_host',
  'sleep_tool',
  'tool_suggest',
  'skill_mcp_dependency_install',
  'memories',
  'model_catalog_lookup',
  'model_catalog_in_context',
  'workspace_dependencies',
  'external_agent_memory_import',
];
// 켤 때부터 꺼야 하는 것(꾸러미를 받아 온다). 명령줄의 모르는 이름은 Codex가 거절하므로 나머지는 대화의 설정으로 끈다
let flags = ['plugins', 'apps'].flatMap((f) => ['-c', `features.${f}=false`]);
/** others: 이 컴퓨터의 개인 설정에 있는 다른 도구 서버. 이 대화에서는 모두 끈다 */
export const codexThread = ({ system, url, key, tools, others = [], model, cwd }) => ({
  cwd,
  sandbox: 'read-only',
  approvalPolicy: 'never',
  baseInstructions: system,
  ...(model ? { model } : {}),
  config: {
    web_search: 'disabled',
    ...Object.fromEntries(OFF.map((f) => ['features.' + f, false])),
    project_doc_max_bytes: 0,
    include_permissions_instructions: false,
    include_apps_instructions: false,
    include_environment_context: false,
    'skills.include_instructions': false,
    mcp_servers: {
      ...Object.fromEntries(others.filter((n) => n !== 'ops').map((n) => [n, { enabled: false }])),
      ops: {
        url,
        http_headers: { Authorization: `Bearer ${key}` },
        enabled_tools: tools,
        default_tools_approval_mode: 'approve',
        tool_timeout_sec: 1800,
      },
    },
  },
});
/** app-server 하나와 이야기한다. hear: 흘러오는 소식 */
export function talk(p, hear) {
  const wait = new Map();
  let id = 0,
    rest = '',
    gone = null;
  const send = (x) => p.stdin.write(JSON.stringify(x) + '\n');
  p.stdin.on('error', () => {});
  p.stdout.setEncoding('utf8').on('data', (d) => {
    rest += d;
    const l = rest.split('\n');
    rest = l.pop();
    for (const x of l) {
      let m;
      try {
        m = JSON.parse(x);
      } catch {
        continue;
      }
      if (m.method && m.id !== undefined) {
        // Codex가 허락을 묻는다. 운영툴의 도구 말고는 아무것도 허락하지 않는다
        if (/requestApproval$/.test(m.method)) send({ id: m.id, result: { decision: 'decline' } });
        else if (m.method === 'mcpServer/elicitation/request')
          send({ id: m.id, result: { action: 'decline', content: null, _meta: null } });
        else send({ id: m.id, error: { code: -32601, message: '운영툴은 이것을 하지 않는다' } });
      } else if (m.method) hear(m.method, m.params ?? {});
      else {
        const w = wait.get(m.id);
        wait.delete(m.id);
        if (m.error) w?.no(new Error(m.error.message ?? 'Codex가 거절했다'));
        else w?.ok(m.result);
      }
    }
  });
  return {
    call: (method, params) =>
      new Promise((ok, no) => {
        if (gone) return no(gone);
        wait.set(++id, { ok, no });
        send({ id, method, params });
      }),
    note: (method) => send({ method }),
    end: (e) => {
      gone = e;
      wait.forEach((w) => w.no(e));
      wait.clear();
    },
  };
}
export function openCodex({ command, dir, env = process.env, more = {} }) {
  let bin = findCodex(command, { env });
  const box = { ...boxEnv(env, [HOME]), ...more },
    live = new Set(),
    at = (home) => (home ? { ...box, [HOME]: home } : box);
  const installed = async () => {
    await mkdir(dir, { recursive: true });
    bin = findCodex(command, { env }); // 켠 뒤에 깔았거나 자리가 바뀌었을 수 있다
    const r = await once(bin, ['--version'], { env: box, cwd: dir });
    return r?.code === 0 ? r.text.split('\n').at(-1).slice(0, 60) : null;
  };
  // 판이 바뀌어 켤 때 끄는 이름을 모르면 그것 없이 한 번 더 켠다
  const open = async (...a) => {
    try {
      return await begin(...a);
    } catch (e) {
      if (!flags.length || !/unknown configuration field/.test(e.message)) throw e;
      flags = [];
      return begin(...a);
    }
  };
  /** 켜고 인사까지 한 뒤 f에 넘긴다. 끝나면 끈다 */
  async function begin(home, hear, f, signal) {
    await mkdir(dir, { recursive: true });
    if (home) await mkdir(home, { recursive: true, mode: 0o700 }); // 없는 폴더를 가리키면 Codex가 켜지지 않는다
    const p = spawn(bin[0], [...bin.slice(1), 'app-server', ...flags], {
      cwd: dir,
      env: at(home),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    live.add(p);
    let err = '';
    const t = talk(p, hear),
      stop = () => {
        p.stdin.end(); // npm으로 깐 것은 한 겹 더 싸여 있어, 입력을 닫아야 안쪽까지 끝난다
        p.kill();
      },
      over = new Promise((_, no) => {
        const bye = (e) => (t.end(e), no(e));
        p.on('error', (e) => bye(new Error(e.code === 'ENOENT' ? 'Codex를 찾지 못했다' : e.message)));
        p.on('close', () =>
          bye(
            new Error(
              signal?.aborted
                ? '멈췄다'
                : sayError(
                    err
                      .trim()
                      .split('\n')
                      .findLast((l) => /error/i.test(l)) ?? 'Codex가 답 없이 끝났다',
                  ).slice(0, 300),
            ),
          ),
        );
      });
    over.catch(() => {});
    p.stderr.setEncoding('utf8').on('data', (d) => {
      err = (err + d).slice(-400);
    });
    if (signal?.aborted) stop();
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const go = async () => {
        const hello = await t.call('initialize', {
          clientInfo: { name: 'clan_game_ops', title: '부족의 신 운영툴', version: '1' },
          capabilities: null,
        });
        t.note('initialized');
        return f(t.call, hello);
      };
      return await Promise.race([go(), over]);
    } finally {
      signal?.removeEventListener('abort', stop);
      live.delete(p);
      stop();
    }
  }
  return {
    name: 'codex',
    installed,
    // 깔렸는지, 로그인했는지, 고를 수 있는 모델. 모델을 부르지 않는다. 전자우편 같은 계정 정보는 돌려주지 않는다
    async look(home) {
      const version = await installed();
      if (!version) return { version: null, login: null, models: [] };
      const late = AbortSignal.timeout(20000);
      try {
        return await open(
          home,
          () => {},
          async (call, hello) => {
            const a = await call('account/read', { refreshToken: false }),
              { data = [] } = await call('model/list', {}).catch(() => ({}));
            return {
              version,
              home: hello.codexHome,
              login: { ok: !!a.account || !a.requiresOpenaiAuth, plan: a.account?.planType ?? a.account?.type ?? '' },
              models: data
                .filter((m) => !m.hidden)
                .map((m) => ({
                  id: m.model,
                  name: m.displayName,
                  efforts: m.supportedReasoningEfforts.map((x) => x.reasoningEffort),
                })),
            };
          },
          late,
        );
      } catch (e) {
        return { version, login: null, models: [], why: late.aborted ? 'Codex가 답하지 않는다' : e.message };
      }
    },
    login: (home) => openLogin(bin, ['login'], { env: box, home: home && { name: HOME, dir: home } }),
    async ask({ text, signal, onText, onLive = () => {}, home, resume, effort, ...o }) {
      if (signal?.aborted) throw new Error('멈췄다');
      let finish, fail, why;
      const done = new Promise((ok, no) => ([finish, fail] = [ok, no]));
      done.catch(() => {});
      const hear = (k, x) => {
        if (k === 'item/agentMessage/delta') onLive({ type: 'delta', text: x.delta });
        else if (k === 'item/reasoning/summaryTextDelta') onLive({ type: 'think', text: x.delta });
        else if (k === 'thread/tokenUsage/updated') {
          const u = x.tokenUsage.last;
          onLive({ type: 'usage', in: u.inputTokens, out: u.outputTokens, more: true });
        } else if (k === 'item/completed' && x.item.type === 'agentMessage' && x.item.text) onText(x.item.text);
        else if (k === 'error' && !x.willRetry) why = x.error?.message;
        else if (k === 'mcpServer/startupStatus/updated' && x.name === 'ops' && x.status === 'failed')
          fail(new Error('운영툴의 도구에 이어지지 않았다'));
        else if (k === 'turn/completed')
          x.turn.status === 'completed'
            ? finish()
            : fail(new Error(sayError(x.turn.error?.message || why || 'Codex가 끝내지 못했다').slice(0, 300)));
      };
      return open(
        home,
        hear,
        async (call) => {
          const a = await call('account/read', { refreshToken: false });
          if (a.requiresOpenaiAuth && !a.account) throw new Error(sayError('not logged in'));
          const { config } = await call('config/read', { includeLayers: false }),
            set = codexThread({ ...o, cwd: dir, others: Object.keys(config?.mcp_servers ?? {}) }),
            r = resume
              ? await call('thread/resume', { threadId: resume, excludeTurns: true, ...set })
              : await call('thread/start', set);
          await call('turn/start', {
            threadId: r.thread.id,
            input: [{ type: 'text', text, text_elements: [] }],
            summary: 'auto',
            ...(effort ? { effort } : {}),
          });
          await done;
          return { session: r.thread.id };
        },
        signal,
      );
    },
    close: () => live.forEach((p) => p.kill()),
  };
}
