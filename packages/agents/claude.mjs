// Claude 엔진. 이 컴퓨터에 설치된, 고치지 않은 Claude Code를 그대로 켠다. 로그인은 자리에 앉은 사람이 그 프로그램에서 직접 한다.
// 운영툴은 로그인 정보나 토큰을 받거나 저장하거나 옮기지 않는다. 셸과 파일 같은 원래 도구는 모두 끄고 운영툴의 도구만 준다.
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, win32 } from 'node:path';
const PASS = [
  'PATH',
  'HOME',
  'USER',
  'LANG',
  'TMPDIR',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'SystemRoot',
  'TEMP',
  'TMP',
  'CLAUDE_CONFIG_DIR',
  'COMSPEC',
  'PATHEXT',
  'SystemDrive',
  'HOMEDRIVE',
  'HOMEPATH',
  'ProgramFiles',
  'ProgramData',
];
// 켤 프로그램을 찾는다. 윈도우의 npm은 .cmd만 PATH에 두는데 그것은 바로 켤 수 없으므로, 그 안에 적힌 진짜 프로그램을 켠다
export function findClaude(
  command,
  { platform = process.platform, env = process.env, has = existsSync, read = (f) => readFileSync(f, 'utf8') } = {},
) {
  if (Array.isArray(command)) return command;
  if (platform !== 'win32' || command !== 'claude') return [command];
  const home = env.USERPROFILE && win32.join(env.USERPROFILE, '.local', 'bin'),
    dirs = (env.PATH ?? env.Path ?? '').split(';').filter(Boolean);
  if (home) dirs.push(home);
  for (const d of dirs) {
    const exe = win32.join(d, 'claude.exe'),
      cmd = win32.join(d, 'claude.cmd');
    if (has(exe)) return [exe];
    if (!has(cmd)) continue;
    const to = /"(?:%~dp0|%dp0%)\\?([^"%]+\.(exe|[cm]?js))"\s+%\*/i.exec(read(cmd));
    if (to) {
      const f = win32.join(d, to[1]);
      return to[2].toLowerCase() === 'exe' ? [f] : [process.execPath, f];
    }
  }
  return [command];
}
// 로그인하지 않았을 때 할 일을 알려 준다
export const sayError = (t) =>
  /not logged in|\/login|authenticat|invalid api key|oauth/i.test(t)
    ? 'Claude Code에 로그인해야 한다. 터미널에서 claude 를 켜 로그인한 뒤 다시 말한다'
    : t;
export const claudeArgs = ({ mcp, system, tools, resume }) => [
  '-p',
  '--output-format',
  'stream-json',
  '--verbose',
  '--tools',
  '',
  '--strict-mcp-config',
  '--mcp-config',
  mcp,
  '--setting-sources',
  '',
  '--permission-mode',
  'dontAsk',
  '--allowedTools',
  tools.map((t) => 'mcp__ops__' + t).join(','),
  '--system-prompt',
  system,
  ...(resume ? ['--resume', resume] : []),
];
export function openClaude({ command, dir, env = process.env }) {
  const box = Object.fromEntries(PASS.filter((k) => env[k] !== undefined).map((k) => [k, env[k]])),
    live = new Set(),
    [bin, ...pre] = findClaude(command, { env });
  const run = (args, opts = {}) => {
    const p = spawn(bin, [...pre, ...args], { cwd: dir, env: box, stdio: ['pipe', 'pipe', 'pipe'], ...opts });
    live.add(p);
    p.on('close', () => live.delete(p));
    return p;
  };
  return {
    name: 'claude',
    // 설치되어 있는지만 본다. 로그인했는지는 말을 걸어 봐야 안다
    installed: async () => {
      await mkdir(dir, { recursive: true });
      return new Promise((ok) => {
        const p = run(['--version']);
        let t = '';
        p.stdout.on('data', (d) => {
          t += d;
        });
        p.on('error', () => ok(null));
        p.on('close', (c) => ok(c === 0 ? t.trim().slice(0, 60) : null));
        p.stdin.on('error', () => {}).end();
      });
    },
    // onText: 답 한 덩이. 끝나면 { session }을 돌려준다
    async ask({ text, system, tools, url, key, resume, signal, onText }) {
      await mkdir(dir, { recursive: true });
      const mcp = join(dir, `mcp-${key.slice(0, 8)}.json`);
      await writeFile(
        mcp,
        JSON.stringify({ mcpServers: { ops: { type: 'http', url, headers: { Authorization: `Bearer ${key}` } } } }),
        { mode: 0o600 },
      );
      try {
        return await new Promise((ok, no) => {
          const p = run(claudeArgs({ mcp, system, tools, resume })),
            stop = () => p.kill();
          let rest = '',
            err = '',
            end = null,
            session = null;
          if (signal?.aborted) stop();
          signal?.addEventListener('abort', stop, { once: true });
          const line = (l) => {
            let m;
            try {
              m = JSON.parse(l);
            } catch {
              return;
            }
            session = m.session_id ?? session;
            if (m.type === 'assistant')
              for (const c of m.message?.content ?? []) if (c.type === 'text' && c.text) onText(c.text);
            if (m.type === 'result') end = m;
          };
          p.stdout.setEncoding('utf8').on('data', (d) => {
            rest += d;
            const l = rest.split('\n');
            rest = l.pop();
            l.forEach(line);
          });
          p.stderr.setEncoding('utf8').on('data', (d) => {
            err = (err + d).slice(-400);
          });
          p.on('error', (e) => no(new Error(e.code === 'ENOENT' ? 'Claude Code를 찾지 못했다' : e.message)));
          p.on('close', () => {
            signal?.removeEventListener('abort', stop);
            if (rest) line(rest);
            if (signal?.aborted) no(new Error('멈췄다'));
            else if (!end || end.is_error)
              no(new Error(sayError(String(end?.result || err || 'Claude Code가 답 없이 끝났다')).slice(0, 300)));
            else ok({ session });
          });
          p.stdin.on('error', () => {}).end(text); // 말은 명령줄이 아니라 입력으로 준다
        });
      } finally {
        await rm(mcp, { force: true });
      }
    },
    close: () => live.forEach((p) => p.kill()),
  };
}
