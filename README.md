# 부족의 신 운영툴

「부족의 신」을 보면서 고치고, 균형을 맞추고, 이야기하며 운영하는 작업실이다.
게임 저장소는 [clan-game](https://github.com/junyoyehee/clan-game)이고, 이 저장소에는 운영툴만 둔다.

- 무엇을 만드는가: [docs/vision.md](docs/vision.md)
- 폴더와 구조: [docs/architecture.md](docs/architecture.md)

## 열어 보기
**미리 갖출 것**: [Node](https://nodejs.org) 22.13 이상, [Git](https://git-scm.com). 게임 저장소는 비공개라 볼 수 있는 GitHub 계정이 있어야 한다.

```sh
git clone https://github.com/junyoyehee/clan-game-ops.git
cd clan-game-ops
npm install
npm run game:fetch
npm start
```
`game:fetch`에서 GitHub 로그인을 물으면 게임 저장소를 볼 수 있는 계정으로 로그인한다. 다 되면 http://127.0.0.1:5170 을 연다. 끄려면 그 창에서 Ctrl+C.

게임 화면 옆의 GM 판에서 날씨, 괴물, 행사를 바로 일으킨다. 모두 이 컴퓨터 안의 시험 마을에서만 벌어진다. 「설정」 탭에서는 밸런스 숫자를 그래프로 끌고, 속성과 이름과 글을 골라 여러 개 고친 뒤 한 번에 시험 마을에 넣어 보고, 마음에 들면 개발팀에 넘긴다. 「선물」 판에서는 마을, 신, 부족 이름으로 받을 곳을 골라 시험 마을에 선물을 보내 본다. 「맵」 판에서는 있는 땅의 사본을 열어 건물, 물길, 색감을 고쳐 본다. 「하늘」 판에서는 낙엽과 날씨의 밀도와 방향을 막대로 바꾼다. 「행사」와 「소식」 판에서는 행사와 공지를 고쳐 바로 본다. 아직 이용자에게 나가지는 않고 파일로 받아 둔다.
아직 합쳐지지 않은 게임의 가지로 보려면 `OPS_GAME_REF`에 가지를 적는다(예: `origin/가지-이름`).
게임이 새로 바뀌면 `npm run game:fetch` 뒤에 다시 켠다. 시험 마을은 새 게임에 맞춰 처음부터 시작한다.

## 진짜 게임에 선물 보내기
**게임 쪽에서 열었다고 알린 뒤에** 쓴다. 열쇠가 없으면 「선물」 판은 시험 마을로만 보낸다.

작업대를 켜는 PowerShell 창에서 주소와 열쇠를 넣고 켠다. 열쇠는 물을 때 붙여 넣는다. 명령에 바로 적으면 그 컴퓨터의 명령 기록에 남는다.

```powershell
$env:OPS_SERVICE_URL = "https://진짜-게임의-주소"
$env:OPS_KEY = Read-Host "열쇠"
npm.cmd start
```
1. 「선물」 판에서 「진짜 게임」을 누른다. 판이 붉은 테두리로 바뀐다.
2. 이름으로 찾아 받을 곳을 고르고 물건을 담는다. 이름이 같으면 번호를 견준다.
3. 「보내기 전에 보기」에서 받을 곳, 물건, 수, 마지막 날을 보고 누른다. 「모두에게」와 큰 선물(한 번에 보낼 수 있는 양의 절반이 넘거나 열 가지가 넘는 것)은 한 번 더 묻는다.
4. 여러 마을에 보낼 때는 「시험 마을에서 받아 보기」를 먼저 눌러야 한다.
5. 「보낸 선물」에서 이력을 보고 거둔다. 이미 받은 것은 거둘 수 없다.

진짜 게임이 연 뒤에 켜지는 것: **조건으로 고르기**(고장, 시대, 들어온 때, 사람 수 등), **5분 뒤에 나가기와 취소**, **멈추기와 이어서 주기**, **잘못 보냈다**(먼저 멈추고 처리를 제안한다). 그 전에는 고를 수 없다.

창을 닫으면 열쇠도 사라진다. 열쇠를 파일, 이슈, 대화에 적지 않는다.

## 운영팀과 이야기하기
이 컴퓨터에 [Claude Code](https://code.claude.com/docs/en/setup)를 설치하고 본인이 직접 로그인한다. 없어도 GM 판은 쓸 수 있다.

1. 설치: 윈도우 PowerShell은 `irm https://claude.ai/install.ps1 | iex`, 맥과 리눅스는 `curl -fsSL https://claude.ai/install.sh | bash`
2. 새 창에서 `claude`를 켜 브라우저로 로그인한다. 유료 구독이나 Console 계정이 필요하다.
3. 작업대를 껐다 켠다. 대화 칸에 「눈 오는 날에 괴물 셋 불러 줘」라고 말한다. 본인 구독의 사용량이 쓰인다.

## 서버 없이 GM 판만 열기
`npm run page`가 `workspace/page`에 게임과 GM 판을 한 벌로 짓는다. 본인만 보는 비공개 아티팩트로 올려 쓴다. 비공개인 게임이 통째로 들어 있으므로 이 저장소에 올리거나 남에게 공개하지 않는다. 대화, 카메라 값, 이슈 보내기는 여기에 없다. 고친 뒤에는 `node tests/page.mjs`로 눌러 본다.

## 막힐 때
| 보이는 말 | 할 일 |
|---|---|
| `게임이 아직 없다` | `npm run game:fetch` |
| `Repository not found` | 게임 저장소를 볼 수 있는 GitHub 계정인지 본다 |
| `포트 5170을 이미 쓰고 있다` | 다른 창에 켜 둔 작업대를 끈다 |
| PowerShell이 `npm.ps1`을 막는다 | `npm` 대신 `npm.cmd`로 친다 |
| Claude Code를 찾지 못했다 | `node tests/find-claude.mjs`로 찾는지 본다. 새 창에서 `claude --version`이 되는지 보고 작업대를 다시 켠다. 그래도 안 되면 환경 변수 `OPS_CLAUDE`에 프로그램의 전체 경로를 넣는다 |
| Claude Code에 로그인해야 한다 | 터미널에서 `claude`를 켜 로그인한다 |

고친 값을 이슈로 보낼 때만 [GitHub CLI](https://cli.github.com)의 `gh auth login`이 필요하다.
