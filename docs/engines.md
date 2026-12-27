# 채팅 뒤의 두 엔진

2026-12-27에 확인한 것이다. 만들기 직전에 다시 확인한다. 아직 둘 다 붙이지 않았다.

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

## 로그인과 약관 (Claude)
사용자는 여럿이 함께 쓰려 한다: 공용 컴퓨터 한 대, 그리고 각자의 컴퓨터(2026-12-27).

[약관 안내](https://code.claude.com/docs/en/legal-and-compliance.md)에서 확인한 것:
- 본인이 고치지 않은 Claude Code에 자기 구독으로 로그인하는 것은 막지 않는다.
- 남에게 claude.ai 로그인을 제공하거나, 이용자를 대신해 구독으로 요청을 보내는 것은 허락하지 않는다.
- Agent SDK로 제품이나 서비스를 만드는 개발자에게는 API 열쇠를 쓰라고 한다.

그래서 길을 둘로 둔다.
1. **각자의 컴퓨터**: 본인이 켠 정식 Claude Code나 Codex가 운영툴의 MCP 서버에 붙는다. 운영툴은 도구만 내주고 로그인 정보를 받거나 저장하거나 옮기지 않는다. 먼저 살펴볼 길이다. 이때 대화는 그 프로그램에서 이루어질 수 있어, 운영툴의 대화 칸과 어떻게 잇는지는 해 보고 정한다.
2. **사람 없이 도는 일**: API 열쇠를 바탕으로 본다.

**아직 정하지 않은 것**: 공용 컴퓨터의 방식(사용자에게 묻는 중), Codex 쪽 약관(읽지 못함). 정해지기 전에는 못 박지 않는다.

## 이음매
열기, 보내기, 흘러오는 답, 도구 쓰기, 허락 묻기, 멈추기, 이어 하기. 운영팀의 도구는 `packages/protocol/agents.mjs`의 목록이 전부이고, 기록은 `packages/records`를 지난다. 로그인 방식이 바뀌어도 이 둘은 그대로이다.
