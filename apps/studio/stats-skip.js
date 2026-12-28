// 시험 계정을 지표에서 빼고 넣는다. 사람이 이 창에서 누를 때만 진짜 게임에 적는다. 담당에게는 이 길이 없다
import { h, api, btn, modal, say } from './dom.js';
import { badge } from './icons.js';
const MOST = 30; // 한 번에 보이는 찾은 곳
export function openSkip(changed) {
  let out = null, // 지금 빼 둔 곳 [{ id, home }]
    found = null,
    why = '',
    busy = false;
  const list = h('div', { id: 'skipout' }),
    hits = h('div', { id: 'skipfound' }),
    name = h('input', {
      type: 'search',
      maxLength: 20,
      'aria-label': '찾을 이름',
      placeholder: '마을, 신, 부족의 이름',
    }),
    title = (p) =>
      p ? `${p.tribe || '이름 없는 부족'} · ${p.village || '마을 이름 없음'} · ${p.god || '신 이름 없음'}` : '',
    line = (id, p, off) =>
      h(
        'li',
        {},
        h('span', {}, p ? title(p) : '이름은 찾아야 보인다', h('small', {}, `번호 ${id.slice(0, 8)}…`)),
        off ? badge('뺐다', 'dim') : null,
        btn(off ? '다시 세기' : '지표에서 빼기', () => put(id, !off), {
          icon: null,
          disabled: busy || !out,
          'data-skip': id,
          'aria-label': `${p ? title(p) : id.slice(0, 8)} ${off ? '다시 세기' : '지표에서 빼기'}`,
        }),
      );
  const draw = () => {
    list.replaceChildren(
      h('h3', {}, out ? `빼 둔 곳 ${out.length}` : '빼 둔 곳'),
      why
        ? h('p', { class: 'dim', role: 'alert' }, why)
        : !out
          ? h('p', { class: 'dim' }, '읽는 중이다…')
          : out.length
            ? h(
                'ul',
                {},
                out.map((o) => line(o.id, o.home, true)),
              )
            : h('p', { class: 'dim' }, '아직 없다. 모든 사람을 센다.'),
    );
    const off = new Set(out?.map((o) => o.id));
    hits.replaceChildren(
      ...(!found
        ? []
        : found.length
          ? [
              h(
                'ul',
                {},
                found.slice(0, MOST).map((p) => line(p.id, p, off.has(p.id))),
              ),
              found.length > MOST
                ? h('p', { class: 'dim' }, `${found.length}곳 가운데 ${MOST}곳이다. 이름을 더 적는다.`)
                : '',
            ]
          : [h('p', { class: 'dim' }, '그런 이름이 없다')]),
    );
  };
  async function go(f) {
    if (busy) return;
    busy = true;
    draw();
    try {
      await f();
    } catch (e) {
      say(e.message);
      box.querySelector('.msg').textContent = e.message;
    }
    busy = false;
    draw();
  }
  const read = () =>
      go(async () => {
        try {
          out = (await api('/api/service/skip', {})).list;
        } catch (e) {
          why = e.message;
        }
      }),
    put = (id, skip) =>
      go(async () => {
        box.querySelector('.msg').textContent = '';
        out = (await api('/api/service/skip', { id, skip })).list;
        say(skip ? '지표에서 뺐다' : '다시 센다');
        changed();
      });
  const form = h(
    'form',
    {
      class: 'row',
      onsubmit: (e) => {
        e.preventDefault();
        if (name.value.trim())
          go(async () => (found = (await api('/api/service/find', { by: 'any', name: name.value })).list));
      },
    },
    name,
    h('button', { id: 'skipfind' }, '찾기'),
  );
  document.getElementById('skip')?.remove(); // 앞에 열었던 창의 이름을 남기지 않는다
  const box = modal(
    'skip',
    '시험 계정',
    h(
      'div',
      {},
      h('p', {}, '우리가 시험으로 쓰는 마을을 지표에서 뺀다. 그 마을에는 아무 일도 없고, 놀던 것도 그대로이다.'),
      h(
        'p',
        { class: 'dim' },
        '누르면 진짜 게임에 바로 적히고, 그때부터 그 마을의 것은 더하지 않는다. 누구의 것인지 남기지 않으므로 이미 더한 수에서 뺄 수는 없다.',
      ),
      list,
      h('h3', {}, '뺄 곳 찾기'),
      form,
      hits,
    ),
  );
  read();
}
