// 행사와 공지의 자료를 받고 여는 줄
import { $, btn, h, say } from './dom.js';
import { run } from './game.js';
import { S } from './store.js';

export const liveBar = () =>
  h(
    'div',
    { id: 'livebar' },
    h(
      'p',
      { class: 'dim' },
      h('b', {}, '미리보기만 된다. '),
      '이용자에게 내보내는 서버가 아직 없다. 고친 것은 파일로 받아 두었다가 서버가 생기면 쓴다.',
    ),
    h(
      'div',
      { class: 'row' },
      btn(S.st.page ? '자료 복사' : '파일로 받기', takeLive, { id: 'livesave' }),
      btn('파일 열기', () => $('livefile').click(), { id: 'liveopen' }),
      btn('모두 게임에 적힌 대로', () => run({ type: 'live_clear' }, '행사와 공지를 게임에 적힌 대로 돌렸다'), {
        id: 'liveclear',
      }),
    ),
    h('input', {
      id: 'livefile',
      type: 'file',
      accept: '.json,application/json',
      hidden: true,
      onchange: async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        let doc;
        try {
          doc = JSON.parse(await f.text());
        } catch {
          return say('읽을 수 없는 파일이다');
        }
        await run({ type: 'live_open', doc }, `${f.name} 파일을 열었다`);
      },
    }),
  );
async function takeLive() {
  const t = JSON.stringify(S.gm.live, null, 2) + '\n';
  if (S.st.page) {
    try {
      await navigator.clipboard.writeText(t);
      say('자료를 복사했다');
    } catch {
      say('복사하지 못했다. 이 브라우저가 막았다');
    }
    return;
  }
  const a = h('a', {
    href: URL.createObjectURL(new Blob([t], { type: 'application/json' })),
    download: `live-${S.gm.live.rev}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say(`live-${S.gm.live.rev}.json 파일로 받았다`);
}
