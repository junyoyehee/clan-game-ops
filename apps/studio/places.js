// Ctrl+Z가 듣는 자리들. 앞에 적은 자리가 먼저이다
import { agentDraft } from './agents-set.js';
import { calling } from './call.js';
import { eventDraft } from './event-panel.js';
import { teamPast } from './flow.js';
import { run } from './game.js';
import { knowPast, pagePast } from './know.js';
import { settle } from './map.js';
import { newsDraft } from './news-panel.js';
import { noted } from './note.js';
import { gift } from './panels.js';
import { S } from './store.js';
import { memory, place } from './undo.js';
import { draft, tune } from './values.js';

const last = (l) => Date.parse(l?.at(-1)?.at ?? 0) || 0;
// 시험 마을에 한 일. 서버가 기억하므로 껐다 켜도 되돌린다
const village = {
  can: (redo) => !!(redo ? S.gm?.canRedo : S.gm?.canUndo),
  at: () => last(S.gm?.log),
  what: (redo) => (redo ? S.gm.canRedo : S.gm.canUndo),
  go: async (redo) => {
    await settle();
    if (!(await run({ type: redo ? 'redo' : 'undo' }))) throw new Error(document.getElementById('say').textContent);
  },
};
// 게임에 넣은 값(설정, 하늘, 카메라)
const values = {
  can: (redo) => !!(redo ? S.st?.canRedo : S.st?.canUndo) && !(S.tab === 'tune' && tune.bagged()),
  at: () => last(S.st?.log),
  what: () => '게임에 넣은 값',
  go: async (redo) => {
    const why = await draft({ type: redo ? 'redo' : 'undo' });
    if (why) throw new Error(why);
  },
};
const game = (k) => S.tab === 'game' && S.panel === k;

place({
  dialog: 'agentpop',
  own: '#agentbox :is(input, textarea)',
  sources: [memory({ name: '설정', ...agentDraft })],
});
place({ dialog: 'eventpop', own: '#eventform input', sources: [memory({ name: '쓰던 행사', ...eventDraft })] });
place({ dialog: 'newspop', own: '#newsform input', sources: [memory({ name: '쓰던 공지', ...newsDraft })] });
place({
  on: () => S.tab === 'tune',
  sources: [tune.past, values],
  none: () => (tune.bagged() ? '담아 둔 값을 넣거나 비운 뒤에 되돌린다' : ''),
});
place({ on: () => S.tab === 'know', own: '#ktitle, #kgroup', sources: [knowPast, pagePast] });
place({
  on: () => game('gift'),
  own: '#gfrom, #gnote, #gname, #gcrowd :is(input:not(#cname), textarea)',
  sources: [memory({ name: '선물', key: () => String(gift.get().real), get: gift.get, put: gift.put })],
});
place({ on: () => game('note'), own: '#ntext', sources: [memory({ name: '적던 한마디', ...noted }), village] });
place({
  on: () => game('call') && !!document.getElementById('altitle'),
  own: '#altitle, #altext',
  sources: [memory({ name: '적던 알림', ...calling }), village],
});
place({ on: () => S.tab === 'team', sources: [teamPast, village, values] });
place({ on: () => S.tab === 'game', sources: [village, values] });
