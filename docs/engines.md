# 두 엔진 조사 자료

2026-12-28에 확인했다. 확인한 길을 함께 적는다: **[문서]** 공식 문서, **[꾸러미]** 공식 npm 꾸러미가 스스로 뽑은 타입과 도움말, **[돌림]** 진짜 프로그램에 가짜 모델을 물려 직접 돌려 본 것(`tests/engines.mjs`).
OpenAI의 문서 사이트(developers.openai.com)는 이 환경에서 열리지 않아 읽지 못했다. Codex 쪽은 꾸러미, 돌려 본 것, 공개 저장소의 README로 확인했다.

## 한눈에
| | Claude | Codex |
| --- | --- | --- |
| 붙이는 길 | Agent SDK(`@anthropic-ai/claude-agent-sdk` 0.3.358)가 깔린 Claude Code를 켠다 | 깔린 Codex(0.180.0)의 `codex app-server`를 켜고 줄마다 JSON 하나로 이야기한다 |
| 로그인 | 사람이 그 프로그램에서 직접. 구독이나 회사 계정 | 사람이 그 프로그램에서 직접. ChatGPT 계정 |
| 홈 폴더 | `CLAUDE_CONFIG_DIR`, 처음은 `%USERPROFILE%\.claude` [문서] | `CODEX_HOME`, 처음은 `%USERPROFILE%\.codex` [설치 스크립트] |
| 윈도우에 깔리는 곳 | `%USERPROFILE%\.local\bin\claude.exe` [문서] | `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin` [설치 스크립트]. 데스크톱 앱은 `%LOCALAPPDATA%\OpenAI\Codex\bin\<판마다 다른 이름>`에 풀고 PATH에 넣지 않는다 [이용자들의 보고, openai/codex#40752] |
| 깔기 | `irm https://claude.ai/install.ps1 \| iex` 또는 `winget install Anthropic.ClaudeCode` [문서] | `irm https://chatgpt.com/codex/install.ps1 \| iex` [README] |
| 우리 도구를 주는 길 | `mcpServers`(HTTP) [돌림] | 대화를 열 때 `config.mcp_servers`(HTTP) [돌림] |
| 로그인했는지 보기 | `claude auth status --json` | `account/read` |
| 고를 수 있는 모델 | `supportedModels()`. 모델을 부르지 않는다 [돌림] | `model/list` [돌림] |

## 홈 폴더: 같이 쓸까, 따로 쓸까
홈에는 로그인, 설정, 대화 기록이 함께 들어 있다.
- **데스크톱과 같이 쓰기**(처음 값): 이미 로그인해 둔 것을 그대로 쓴다. 운영툴의 대화 기록도 그 폴더에 남는다. Claude 데스크톱 앱과 명령줄 도구는 설정을 함께 쓴다고 문서에 적혀 있다. 로그인까지 함께 쓰는지는 적혀 있지 않다.
- **따로 쓰기**: 폴더를 새로 두고 **거기서 한 번 더 로그인한다.** Claude 문서: "Each directory has its own settings, session history, and claude.ai login or API key." 다른 계정으로 운영하거나, 여럿이 쓰는 컴퓨터에서 내 기록과 섞고 싶지 않을 때 고른다.
- 어느 쪽이든 **개인 설정은 운영팀에 끼어들지 않는다.** Claude는 `settingSources: []`, Codex는 지시 파일을 읽지 않게 하고 개인 설정의 다른 도구 서버를 이름마다 끈다 [돌림].
- 따로 쓰는 폴더에는 로그인 정보가 들어간다. 공개된 이 저장소에 딸려 올라가지 않게, 운영툴 폴더 안에서는 `workspace/` 말고는 고를 수 없게 했다.

## 원래 도구 끄기
두 프로그램은 본디 코드를 짜는 도구라 셸과 파일 쓰기를 들고 온다. 운영팀에게는 **운영툴의 도구만** 준다.
- Claude: `tools: []`, `strictMcpConfig`, `permissionMode: 'dontAsk'`. `allowedTools`는 막는 목록이 **아니다.** 모델이 받은 도구의 목록이 우리 것뿐임을 보았다 [돌림].
- Codex: 기능을 하나씩 끈다(`shell_tool`, `unified_exec`, `view_image`, `multi_agent`, `plugins`, `apps` 등). 남는 것은 우리 도구와, 우리 도구 서버의 자료 목록을 보는 것, 사람에게 묻는 것뿐이다 [돌림]. 묻는 것은 운영툴이 거절한다. 여기에 `sandbox: 'read-only'`, `approvalPolicy: 'never'`를 더한다.
- **주의**: Codex는 새 판에서 새 기능이 저절로 켜질 수 있다. 판을 올리면 `node tests/engines.mjs`로 도구 목록을 다시 본다. 명령줄(`-c`)에 모르는 기능 이름을 주면 아예 켜지지 않으므로, 꼭 처음부터 꺼야 하는 둘만 명령줄로 주고 나머지는 대화의 설정으로 준다.

## 하는 일을 실시간으로 보기
| 보이는 것 | Claude Agent SDK | Codex app-server |
| --- | --- | --- |
| 흘러나오는 말 | `stream_event`의 `text_delta` (`includePartialMessages`) | `item/agentMessage/delta` |
| 생각의 요약 | `thinking_delta` (`thinking.display: 'summarized'`) | `item/reasoning/summaryTextDelta` |
| 다 된 말 | `assistant` | `item/completed`의 `agentMessage` |
| 쓴 양 | `result`의 `usage` | `thread/tokenUsage/updated` |
| 끝, 실패 | `result` | `turn/completed`, `error` |
| 부른 도구와 받은 답 | 운영툴의 도구 서버가 직접 적는다. 두 엔진이 똑같이 보인다 | 〃 |

멈추기는 켜 둔 프로그램을 끄는 것으로 한다. 이어 하기는 `resume`과 `thread/resume`이다.

## 로그인과 약관
Claude ([약관 안내](https://code.claude.com/docs/en/legal-and-compliance)) [문서]:
- 고치지 않은 Claude Code에 본인이 자기 구독으로 로그인하는 것은 막지 않는다.
- 남에게 claude.ai 로그인을 제공하거나, 이용자를 대신해 구독으로 요청을 보내거나, 로그인 정보를 모으거나 옮기는 것은 허락하지 않는다. Agent SDK로 제품을 만드는 개발자에게는 API 열쇠를 쓰라고 한다.
- **적혀 있지 않은 것**: 자기 컴퓨터의 작은 도구가 자기 Claude Code를 켜는 경우. 금지한 것에는 들지 않아 보이지만 문서가 분명히 말하지는 않는다.

Codex: ChatGPT로 로그인하거나 API 열쇠를 쓸 수 있다 [README]. 다른 도구가 app-server를 켜서 본인의 ChatGPT 로그인을 쓰는 것에 대한 약관은 **읽지 못했다.**

그래서 지키는 것:
- 운영툴은 로그인 정보나 토큰을 읽거나 저장하거나 옮기지 않는다. 로그인은 그 프로그램의 창에서 한다.
- 계정의 전자우편은 화면에도 보이지 않는다. 로그인했는지와 요금제의 이름만 본다.
- 환경 변수의 열쇠는 엔진에 넘기지 않는다.
- 여러 사람에게 나눠 주거나 사람 없이 돌리게 되면 API 열쇠로 바꾸는 것을 다시 정한다.

## 바깥으로 나가는 것
대화에 적은 말, 도구가 돌려준 글은 고른 엔진의 회사로 간다. 고객의 이름과 연락처는 가려서 주지만 글 속의 다른 이름까지 다 거르지는 못한다. 두 프로그램은 자기 대화 기록을 홈 폴더에 남긴다.

## 아직 보지 못한 것
- 진짜 모델이 우리 도구를 어떻게 쓰는지. 모델은 모두 가짜로 돌렸다.
- 진짜 윈도우 컴퓨터에서 로그인 창이 뜨고, 로그인한 뒤에 대화가 되는지.
