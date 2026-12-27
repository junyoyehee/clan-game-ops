// Claude 엔진. 이 컴퓨터에 설치된, 고치지 않은 Claude Code를 그대로 켠다. 로그인은 자리에 앉은 사람이 그 프로그램에서 직접 한다.
// 운영툴은 로그인 정보나 토큰을 받거나 저장하거나 옮기지 않는다. 셸과 파일 같은 원래 도구는 모두 끄고 운영툴의 도구만 준다.
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const PASS = ['PATH', 'HOME', 'USER', 'LANG', 'TMPDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SystemRoot', 'TEMP', 'TMP', 'CLAUDE_CONFIG_DIR'];
export const claudeArgs = ({ mcp, system, tools, resume }) => ['-p', '--output-format', 'stream-json', '--verbose', '--tools', '', '--strict-mcp-config', '--mcp-config', mcp, '--setting-sources', '', '--permission-mode', 'dontAsk', '--allowedTools', tools.map((t) => 'mcp__ops__' + t).join(','), '--system-prompt', system, ...(resume ? ['--resume', resume] : [])];
export function openClaude({ command, dir, env = process.env }) {
  const box = Object.fromEntries(PASS.filter((k) => env[k] !== undefined).map((k) => [k, env[k]])), live = new Set();
  const run = (args, opts = {}) => { const p = spawn(command, args, { cwd: dir, env: box, stdio: ['pipe', 'pipe', 'pipe'], ...opts }); live.add(p); p.on('close', () => live.delete(p)); return p; };
  return {
    name: 'claude',
    // 설치되어 있는지만 본다. 로그인했는지는 말을 걸어 봐야 안다
    installed: async () => { await mkdir(dir, { recursive: true }); return new Promise((ok) => { const p = run(['--version']); let t = ''; p.stdout.on('data', (d) => { t += d; }); p.on('error', () => ok(null)); p.on('close', (c) => ok(c === 0 ? t.trim().slice(0, 60) : null)); p.stdin.on('error', () => {}).end(); }); },
    // onText: 답 한 덩이. 끝나면 { session }을 돌려준다
    async ask({ text, system, tools, url, key, resume, signal, onText }) {
      await mkdir(dir, { recursive: true }); const mcp = join(dir, `mcp-${key.slice(0, 8)}.json`);
      await writeFile(mcp, JSON.stringify({ mcpServers: { ops: { type: 'http', url, headers: { Authorization: `Bearer ${key}` } } } }), { mode: 0o600 });
      try {
        return await new Promise((ok, no) => {
          const p = run(claudeArgs({ mcp, system, tools, resume })), stop = () => p.kill(); let rest = '', err = '', end = null, session = null;
          if (signal?.aborted) stop(); signal?.addEventListener('abort', stop, { once: true });
          const line = (l) => { let m; try { m = JSON.parse(l); } catch { return; } session = m.session_id ?? session; if (m.type === 'assistant') for (const c of m.message?.content ?? []) if (c.type === 'text' && c.text) onText(c.text); if (m.type === 'result') end = m; };
          p.stdout.setEncoding('utf8').on('data', (d) => { rest += d; const l = rest.split('\n'); rest = l.pop(); l.forEach(line); }); p.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-400); });
          p.on('error', (e) => no(new Error(e.code === 'ENOENT' ? 'Claude Code를 찾지 못했다' : e.message)));
          p.on('close', () => { signal?.removeEventListener('abort', stop); if (rest) line(rest); if (signal?.aborted) no(new Error('멈췄다')); else if (!end || end.is_error) no(new Error(String(end?.result || err || 'Claude Code가 답 없이 끝났다').slice(0, 300))); else ok({ session }); });
          p.stdin.on('error', () => {}).end(text); // 말은 명령줄이 아니라 입력으로 준다
        });
      } finally { await rm(mcp, { force: true }); }
    },
    close: () => live.forEach((p) => p.kill()),
  };
}
