# 부족의 신 운영툴

「부족의 신」을 보면서 고치고, 균형을 맞추고, 이야기하며 운영하는 작업실이다.
게임 저장소는 [clan-game](https://github.com/junyoyehee/clan-game)이고, 이 저장소에는 운영툴만 둔다.

- 무엇을 만드는가: [docs/vision.md](docs/vision.md)
- 폴더와 구조: [docs/architecture.md](docs/architecture.md)

## 열어 보기
Node 22.13 이상, `git`, 이슈를 보내려면 `gh` 로그인이 필요하다.
```sh
npm install
npm run game:fetch
npm start        # http://127.0.0.1:5170
```

게임 화면 옆의 GM 판에서 날씨, 괴물, 행사를 바로 일으킨다. 모두 이 컴퓨터 안의 시험 마을에서만 벌어진다.
운영팀과 이야기하려면 이 컴퓨터에 Claude Code를 설치하고 본인이 직접 로그인해 둔다. 없어도 GM 판은 쓸 수 있다.
