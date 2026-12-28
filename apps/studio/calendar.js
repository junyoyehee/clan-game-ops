// 아래의 행사 달력과 일한 기록
import { TEAM } from '/agents.mjs';
import { spanOf } from '/events.mjs';
import { $, btn, day, h, iso, kept } from './dom.js';
import { run } from './game.js';
import { AGENT, badge, icon } from './icons.js';
import { drawGm } from './look.js';
import { openNews } from './news-panel.js';
import { setPanel } from './panels.js';
import { S, events, notices } from './store.js';

let low = kept((l) => l.getItem('calendar')) === 'low'; // 접어 두면 게임이 그만큼 커진다
const flip = () => {
  low = !low;
  kept((l) => (low ? l.setItem('calendar', 'low') : l.removeItem('calendar')));
  drawBelow();
};
let calFrom = null,
  lastDay = null;
const shift = (d, n) => {
    const x = new Date(d + 'T12:00');
    x.setDate(x.getDate() + n);
    return iso(x);
  },
  showDay = (d) => {
    if (d < calFrom || d > shift(calFrom, 27)) calFrom = shift(d, -4);
  };
export function drawBelow() {
  $('below').classList.toggle('low', low && S.tab !== 'team');
  if (S.tab === 'team') {
    const l = S.team.events
        .filter((e) => e.type === 'started')
        .slice(-30)
        .reverse(),
      end = (r) => S.team.events.find((e) => e.run === r && ['finished', 'failed'].includes(e.type));
    return $('below').replaceChildren(
      h('h2', {}, '일한 기록'),
      h('small', {}, l.length ? '' : '아직 한 일이 없다'),
      h(
        'div',
        { class: 'runs' },
        l.map((e) => {
          const x = end(e.run);
          return h(
            'div',
            {},
            h('b', {}, icon(AGENT[e.agent]), TEAM.find((a) => a.id === e.agent).name),
            !x
              ? h('span', { class: 'working' }, '일하는 중')
              : x.type === 'failed'
                ? badge('못 함', 'bad', 'circle-x')
                : badge('끝', 'good', 'circle-check'),
            h('span', {}, `${e.task}${x ? ` (${Math.round((x.at - e.at) / 1000)}초)` : ''}`),
          );
        }),
      ),
    );
  }
  const now = S.gm?.look ? iso(S.gm.look.now) : null,
    turn = (k) => {
      if (S.panel !== k) setPanel(k);
      else drawGm();
    };
  calFrom ??= shift(iso(Date.now()), -11);
  if (now && now !== lastDay) {
    if (lastDay) showDay(now);
    lastDay = now;
  } // 게임의 날이 바뀌면 달력도 그날로 간다
  const days = Array.from({ length: 28 }, (_, i) => shift(calFrom, i)),
    end = days[27],
    bar = (name, a, b, c, f) =>
      b < calFrom || a > end
        ? []
        : [
            btn(name, f, {
              class: c,
              style: `grid-column:${Math.max(0, days.indexOf(a)) + 1}/${(b > end ? 27 : days.indexOf(b)) + 2}`,
            }),
          ],
    y = +calFrom.slice(0, 4),
    roll = (n) => () => {
      calFrom = shift(calFrom, n);
      drawBelow();
    };
  $('below').replaceChildren(
    h('h2', {}, '행사 달력'),
    h('small', {}, '날을 누르면 게임이 그날의 모습으로 바뀐다'),
    h(
      'span',
      { class: 'roll' },
      btn('', roll(-14), { 'aria-label': '두 주 앞으로', icon: 'chevron-left' }),
      btn('', roll(14), { 'aria-label': '두 주 뒤로', icon: 'chevron-right' }),
      btn('', flip, {
        id: 'calfold',
        'aria-label': low ? '달력 펴기' : '달력 접기',
        icon: low ? 'chevron-up' : 'chevron-down',
      }),
    ),
    h(
      'div',
      { class: 'cal' },
      h(
        'div',
        { class: 'days' },
        days.map((d, i) =>
          btn(
            d.endsWith('-01') || !i ? `${+d.slice(5, 7)}.${+d.slice(8)}` : `${+d.slice(8)}`,
            () => run({ type: 'date', day: d }, `${day(d + 'T12:00')}의 모습이다`),
            { 'data-day': d, 'aria-label': day(d + 'T12:00'), 'aria-current': d === now ? 'date' : null },
          ),
        ),
      ),
      h(
        'div',
        { class: 'bars' },
        events().flatMap((e) =>
          [y - 1, y, y + 1].flatMap((k) =>
            bar(e.name, ...spanOf(e, k).map(iso), e.id, () => {
              S.shownEvent = e.id;
              turn('event');
            }),
          ),
        ),
        notices().flatMap((n) => bar(`공지 · ${n.name}`, n.day, n.until ?? end, 'notice', () => openNews(n.id))),
      ),
    ),
  );
}
