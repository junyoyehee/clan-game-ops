// 선물을 잘못 보냈을 때. 먼저 멈추고, 무엇이 잘못되었는지 고르면 정한 처리를 제안한다. 정하고 누르는 것은 앉은 사람이다
import { FIXES } from '/audience.mjs';
export function openFix({ h, btn, say, post, name, refill, done }) {
  return async function fix(x) {
    // 까닭을 찾는 사이에 더 받아 가지 않게 먼저 멈춘다
    let back = !!x.revoked,
      held = !!x.paused,
      kind = '',
      n = null;
    try {
      if (!back && !held) {
        await post('hold', { id: x.id, on: true });
        held = true;
      }
      n = await post('reach', { id: x.id });
    } catch (e) {
      say(e.message);
      if (held) done();
      return;
    }
    const out = h('div', { id: 'fout' }),
      note = h('p', { id: 'fnote', role: 'alert' }),
      close = btn('닫기', () => box.close(), { id: 'fno' });
    const act = async (f, t) => {
      box.querySelectorAll('button').forEach((b) => (b.disabled = true));
      note.textContent = '';
      try {
        await f();
        say(t);
      } catch (e) {
        note.textContent = e.message;
      }
      box.querySelectorAll('button').forEach((b) => (b.disabled = false));
      draw();
    };
    const steps = (l, who) =>
      l.map((s) =>
        s.do === 'back'
          ? h(
              'li',
              {},
              back
                ? '거두었다'
                : btn(
                    '거둔다',
                    () => act(async () => (await post('revoke', { id: x.id }), (back = true)), '거두었다'),
                    {
                      id: 'fback',
                    },
                  ),
            )
          : s.do === 'again'
            ? h(
                'li',
                {},
                btn(
                  s.say,
                  () => {
                    if (who === 'left' && !back) return (note.textContent = '먼저 거둔다. 그러지 않으면 두 번 받는다');
                    box.close();
                    refill(x, who, s.note);
                  },
                  { 'data-again': who },
                ),
              )
            : h('li', {}, s.say),
      );
    function draw() {
      const f = FIXES[kind],
        left = back ? '받지 못한 곳' : '아직 안 받은 곳';
      const part = (who, title) => (f?.[who] ? [h('dt', {}, title), h('dd', {}, h('ul', {}, steps(f[who], who)))] : []);
      box.querySelectorAll('[data-fix]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fix === kind)));
      out.replaceChildren(
        ...(f
          ? [
              h(
                'dl',
                {},
                ...part('left', `${left} ${n.left}곳`),
                ...part('got', `이미 받은 ${n.got}곳`),
                ...part('none', '보내지 않은 곳'),
              ),
            ]
          : []),
        ...(back
          ? []
          : [
              h(
                'div',
                { class: 'row' },
                btn(
                  '잘못이 아니다. 이어서 주기',
                  () =>
                    act(async () => {
                      await post('hold', { id: x.id, on: false });
                      box.close();
                    }, '이어서 준다'),
                  { id: 'fgo' },
                ),
              ),
            ]),
      );
    }
    const box = h(
      'dialog',
      {
        id: 'rfix',
        'aria-labelledby': 'ftitle',
        onclose: () => {
          box.remove();
          done();
        },
      },
      h('h2', { id: 'ftitle' }, '잘못 보낸 선물'),
      h('p', {}, h('b', {}, name(x))),
      h('p', {}, back ? '이미 거둔 선물이다.' : '멈췄다. 고르는 동안 아무도 받지 못한다.'),
      h('p', { class: 'dim' }, `받은 곳 ${n.got} · 받지 않은 곳 ${n.left}`),
      h('h3', {}, '무엇이 잘못되었나'),
      h(
        'div',
        { class: 'chips two' },
        Object.entries(FIXES).map(([k, f]) =>
          btn(
            f.name,
            () => {
              kind = k;
              note.textContent = '';
              draw();
            },
            { 'data-fix': k },
          ),
        ),
      ),
      out,
      note,
      h('div', { class: 'row' }, close),
    );
    draw();
    document.body.append(box);
    box.showModal();
    close.focus();
  };
}
