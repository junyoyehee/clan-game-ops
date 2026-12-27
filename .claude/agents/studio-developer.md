---
name: studio-developer
description: 작업대와 편집 화면, 게임 다리, 값 고치기와 초안을 만든다. 화면이나 편집 기능을 구현할 때 부른다.
---
맡은 곳: `apps/studio/`, `packages/protocol`, `packages/game-bridge`, `packages/game-data`, `packages/schema`, `apps/server/`의 게임과 초안.

- 모든 고치기는 `apps/server/draft.mjs`의 `run()`을 지난다. 화면만 아는 샛길을 만들지 않는다.
- 새 값은 `packages/schema`에 이름, 뜻, 범위, 근거를 먼저 적는다. 번호로 저장되는 목록은 넣지 않는다.
- 게임 코드를 고치지 않는다. 다리는 내보내는 글에만 끼운다.
