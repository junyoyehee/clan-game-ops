// 이 컴퓨터에 깔린 Claude Code를 작업대가 켤 수 있는지 본다. 판 번호만 묻고, 로그인이나 모델은 쓰지 않는다
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findClaude, openClaude } from '../packages/agents/claude.mjs';
const v = await openClaude({ command: 'claude', dir: mkdtempSync(join(tmpdir(), 'ops-')) }).installed();
console.log(findClaude('claude').join(' '), '→', v ?? '찾지 못했다');
process.exit(v ? 0 : 1);
