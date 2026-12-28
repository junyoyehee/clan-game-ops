# 설치 파일
- `ops.iss`: 설치 창(Inno Setup). `build.ps1`: Node.js를 받아 합을 맞춰 보고 짓는다.
- `draw.py`: 마을 그림(`apps/launch/setup/village.svg`)을 새로 그린다. 게임의 그림은 쓰지 않는다. `side.png`, `small.png`, `ops.ico`는 그 그림을 잘라 만든 것이다.
- `look.ps1`: 짓는 곳(CI)에서 설치 창을 한 쪽씩 찍는다. 실행 기록의 `look`에서 본다.
- 담지 않는 것: 게임, 열쇠, Claude Code, Codex, npm 꾸러미(처음 켤 때 받는다).
