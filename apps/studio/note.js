// 「한마디」 판: 함께 외치기와 플래카드를 적어 시험 마을에서 본다. 진짜 이용자에게는 아직 보내지 않는다
import { KINDS, refuseNote } from '/notes.mjs';
import { $, btn, field, h, koOnly, options } from './dom.js';
import { run } from './game.js';
import { S } from './store.js';

const now = { kind: 'shout', shout: '', banner: '', look: null };
const note = () => ({
  kind: now.kind,
  text: now[now.kind].trim(),
  ...(now.kind === 'banner' ? { look: now.look } : {}),
});
const check = () => {
  const no = refuseNote(note(), S.noteKit),
    n = now[now.kind].trim().length,
    most = S.noteKit.fit[now.kind];
  $('ncount').textContent = `${n} / ${most}자`;
  $('nwhy').textContent = n ? (no ?? '') : '';
  $('nshow').disabled = !!no;
};
export const noted = {
  get: () => now,
  put: (x) => {
    Object.assign(now, x);
    redraw();
  },
};
let redraw = () => {};
export function notePanel() {
  if (!S.noteKit) return [h('h2', {}, '한마디'), h('p', { class: 'dim' }, '이 판의 게임에는 아직 없다.')];
  const { looks, fit } = S.noteKit,
    box = h('div', { id: 'notebox' });
  now.look = looks.some((x) => x.id === now.look) ? now.look : (looks[0]?.id ?? null);
  const paint = () => {
    const k = KINDS[now.kind];
    box.replaceChildren(
      h(
        'div',
        { class: 'chips two' },
        Object.entries(KINDS).map(([id, x]) =>
          btn(
            x.name,
            () => {
              now.kind = id;
              paint();
              check();
            },
            { icon: id === 'shout' ? 'megaphone' : 'flag', 'data-note': id, 'aria-pressed': String(id === now.kind) },
          ),
        ),
      ),
      h('p', { class: 'dim' }, k.say),
      field(
        '글',
        h('input', {
          id: 'ntext',
          value: now[now.kind],
          maxLength: fit[now.kind],
          placeholder: k.hint,
          oninput: (e) => {
            now[now.kind] = e.target.value;
            check();
          },
        }),
      ),
      h(
        'div',
        { class: 'row' },
        h('small', { id: 'ncount', class: 'dim' }),
        h('small', { id: 'nwhy', role: 'status' }),
      ),
      koOnly(),
      now.kind === 'banner'
        ? field(
            '오는 모습',
            h(
              'select',
              { id: 'nlook', onchange: (e) => (now.look = e.target.value) },
              options(Object.fromEntries(looks.map((x) => [x.id, x.name])), now.look),
            ),
          )
        : '',
      btn(
        '시험 마을에서 보기',
        () => run({ type: 'note', note: note() }, '게임에 넣었다. 게임에 창이 열려 있으면 닫은 뒤에 나온다'),
        { id: 'nshow', class: 'main' },
      ),
      h(
        'p',
        { class: 'dim' },
        '진짜 이용자에게 보내기는 게임 서버가 준비된 뒤에 열린다. 그때 고른 마을이나 서버 전체로 보낸다.',
      ),
    );
  };
  redraw = () => (paint(), check());
  paint();
  queueMicrotask(() => $('ntext') && check());
  return [h('h2', {}, '한마디'), box];
}
