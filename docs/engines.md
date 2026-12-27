# 채팅 뒤의 두 엔진

2026-12-27에 확인한 것이다. **Claude는 설치된 Claude Code를 켜는 길로 붙였다.** Codex는 아직 붙이지 않았다.

## Claude Agent SDK
- 꾸러미 `@anthropic-ai/claude-agent-sdk`(확인한 날의 판 0.3.358), Node 18.14 이상. ([빠른 시작](https://code.claude.com/docs/en/agent-sdk/quickstart.md), [TypeScript](https://code.claude.com/docs/en/agent-sdk/typescript.md))
- `query({ prompt, options })`가 메시지를 차례로 돌려준다. 멈추기(`interrupt`)는 `prompt`를 흐르는 입력으로 줄 때만 된다. 이어 하기는 `resume`.
- 우리 명령은 `tool()`과 `createSdkMcpServer()`로 준다. ([맞춤 도구](https://code.claude.com/docs/en/agent-sdk/custom-tools.md))
- `allowedTools`는 막는 목록이 **아니다.** 셸과 파일 쓰기를 없애려면 `tools: []`를 쓰고 `permissionMode: 'dontAsk'`로 나머지를 거절한다. ([권한](https://code.claude.com/docs/en/agent-sdk/permissions.md))
- `settingSources: []`로 내 컴퓨터의 설정을 읽지 않게 하고, `maxTurns`와 `maxBudgetUsd`를 정한다.
- 붙일 때 볼 것: `tools: []`일 때 실제로 남는 도구 목록.

## Codex app-server
- 공식 꾸러미 `@openai/codex` 0.180.0을 받아 `codex app-server generate-ts`가 뽑은 타입으로 확인했다. 명령 도움말에 **실험 기능**이라고 적혀 있어 판을 고정해 쓴다.
- 기본은 `stdio://`이다. 차례: `initialize` → `thread/start`(이어 하기 `thread/resume`) → `turn/start`. 멈추기 `turn/interrupt`, 끼워 넣기 `turn/steer`(`expectedTurnId`가 꼭 필요).
- 흘러오는 것: `item/agentMessage/delta`, `item/started`, `item/completed`, `turn/completed`.
- 허락 묻기: `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`. 답은 `accept`, `acceptForSession`, `decline`, `cancel`.
- `sandbox: 'read-only'`, `approvalPolicy: 'never'`로 열 수 있다.
- 우리 명령을 주는 길은 MCP 서버를 먼저 해 본다. `item/tool/call`(dynamic tools)은 기본으로 뽑은 `ThreadStartParams`에 등록하는 칸이 없다.
- 확인하지 못한 것: 공식 문서 사이트(developers.openai.com)는 이 환경에서 열리지 않았다. 로그인 방식과 약관은 아직 읽지 못했다.

## 붙인 것: 설치된 Claude Code
`packages/agents/claude.mjs`. 자리에 앉은 사람이 자기 구독으로 로그인해 둔 정식 Claude Code를 `claude -p --output-format stream-json --verbose`로 켠다.
- 원래 도구(셸, 파일)는 `--tools ""`로 모두 끄고, `--strict-mcp-config`와 `--mcp-config`로 운영툴의 도구만 준다. `--permission-mode dontAsk`라 허락하지 않은 것은 거절된다.
- 도구는 서버의 `/mcp`에 있다. 부탁 하나마다 새 열쇠를 만들고, 끝나면 버린다. 담당마다 쓸 수 있는 도구를 서버가 거른다.
- 운영툴은 로그인 정보나 토큰을 받거나 저장하거나 옮기지 않는다. 환경 변수의 열쇠도 넘기지 않는다.
- 말은 명령줄이 아니라 입력으로 준다. 대화와 일한 기록은 메모리에만 둔다. 다만 Claude Code는 자기 대화 기록을 그 컴퓨터에 스스로 남긴다. 진짜 고객 자료를 잇기 전에 이것을 어떻게 할지 정해야 한다.
- 확인한 것: 판 2.1.358이 `/mcp`에 이어지고, 이 인자로 켜져 한국어로 한 번 답했다. **진짜 모델이 도구를 불러 게임을 움직이는 것은 아직 보지 않았다**(그 길은 가짜 엔진으로 시험했다). 윈도우에서는 npm으로 깐 것을 찾아 판 번호를 묻는 데까지 GitHub의 자동 검사로 보았다. 윈도우에서 작업대 화면을 열거나 로그인해서 이야기하는 것은 보지 않았다.

## 로그인과 약관 (Claude)
[약관 안내](https://code.claude.com/docs/en/legal-and-compliance.md)에서 확인한 것:
- 본인이 고치지 않은 Claude Code에 자기 구독으로 로그인하는 것은 막지 않는다. 구독의 한도는 한 사람의 보통 쓰임을 바탕으로 한다.
- 남에게 claude.ai 로그인을 제공하거나, 이용자를 대신해 구독으로 요청을 보내거나, 로그인 정보를 모으거나 옮기는 것은 허락하지 않는다.
- Agent SDK로 제품이나 서비스를 만드는 개발자에게는 API 열쇠를 쓰라고 한다.
- **적혀 있지 않은 것**: 자기 컴퓨터의 작은 도구가 자기 Claude Code를 켜는 경우. 금지한 것에는 들지 않아 보이지만 문서가 분명히 말하지는 않는다. 여러 사람에게 내주거나 사람 없이 돌리게 되면 API 열쇠로 바꾼다.

## 이음매
엔진 하나는 `installed()`와 `ask({ text, system, tools, url, key, resume, signal, onText })`만 갖추면 된다. Codex나 API 열쇠를 쓰는 엔진도 이 모양으로 갈아 끼운다. Codex 쪽 약관은 아직 읽지 못했다.
