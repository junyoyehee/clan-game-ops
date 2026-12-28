// 「지표」: 오늘, 사람, 놀 거리, 마을, 건강. 숫자는 모은 것뿐이고 사람마다의 기록은 없다. 세는 규칙과 읽는 일은 packages/stats에 있다
import {
  AGES,
  FEW,
  SPANS,
  VIEWS,
  binName,
  clock,
  dayAt,
  doneOf,
  eachDay,
  eachOf,
  groupName,
  many,
  part,
  percent,
  reachOf,
  sayDay,
  sayTime,
  timesOf,
  weekday,
} from '/stats.mjs';
import { $, api, btn, h } from './dom.js';
import { badge, icon } from './icons.js';
import { openSkip } from './stats-skip.js';
import { S } from './store.js';
import { bars, hours, legend, lines, scatter } from './stats-draw.js';
const PIC = { today: 'sun', people: 'users', play: 'gamepad-2', village: 'house', health: 'stethoscope' },
  EVERY = 5 * 60000; // 서버가 동접을 세는 간격과 같다
let view = 'today',
  span = { people: 30, play: 30 },
  kind = '',
  picked = '',
  x = null,
  why = '',
  busy = false,
  asked = 0;
const n = (v, unit = '명') => (v === null || v === undefined ? '모름' : `${many(v)}${unit}`),
  card = (title, about, ...kids) =>
    h('section', { class: 'scard' }, h('h2', {}, title), about ? h('p', { class: 'dim' }, about) : null, ...kids),
  none = (text) => h('div', { class: 'empty' }, icon('circle-dashed'), text),
  shut = (what) => (x.closed.includes(what) ? '진짜 게임이 이 숫자를 아직 열지 않았다' : '아직 모으지 않았다'),
  table = (head, rows, id) =>
    h(
      'div',
      { class: 'scroll' },
      h(
        'table',
        { id },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            head.map((t) => h('th', { scope: 'col' }, t)),
          ),
        ),
        h('tbody', {}, rows),
      ),
    ),
  // 그림의 값을 글자로도 본다
  asTable = (head, rows) =>
    h(
      'details',
      {},
      h('summary', {}, icon('chevron-right'), '표로 보기'),
      table(
        head,
        rows.map((r) =>
          h(
            'tr',
            {},
            r.map((t) => h('td', {}, t)),
          ),
        ),
      ),
    );
/** 앞의 값과 견준 말. 많고 적음만 말하고 좋다 나쁘다 하지 않는다 */
function than(now, was, name, say = many) {
  if (was === null || was === undefined) return h('small', {}, `${name}: 모름`);
  if (now === null || now === undefined) return h('small', {}, `${name} ${say(was)}`);
  const d = now - was;
  return h(
    'small',
    {},
    d ? icon(d > 0 ? 'arrow-up' : 'arrow-down') : null,
    `${name} ${say(was)}${d ? `보다 ${say(Math.abs(d))} ${d > 0 ? '많다' : '적다'}` : '와 같다'}`,
  );
}
const big = (id, title, value, ...notes) =>
  h('div', { class: 'big', 'data-big': id }, h('span', {}, title), h('strong', {}, value), ...notes);
function today() {
  const { live, yesterday, before, same } = x,
    wd = `지난주 ${weekday(x.today)}요일`,
    // 지난주는 하루 전체의 수만 있다. 끝나지 않은 오늘과 빼면 늘 줄어든 것처럼 보이므로 곁에 적기만 한다
    beside = (k) => h('small', {}, `${wd} 하루 전체 ${n(same?.[k])}`),
    line = live.line,
    from = line[0]?.[0],
    slots = from
      ? Array.from({ length: 288 }, (_, i) => {
          const t = from + i * 300000;
          return { name: clock(t), tick: i % 36 === 0 ? `${i / 12}시` : '' };
        })
      : [],
    at = new Map(line.map(([t, v]) => [Math.round((t - from) / 300000), v]));
  return [
    h(
      'div',
      { class: 'bigs' },
      big(
        'online',
        '지금 켜 둔 사람',
        n(live.online),
        live.was === null ? null : than(live.online, live.was, `${wd} 이맘때`, n),
      ),
      big('dau', '오늘 온 사람', n(live.dau), beside('dau')),
      big('fresh', '오늘 새로 온 사람', n(live.fresh), beside('fresh')),
      big(
        'play',
        '어제 손을 댄 시간',
        sayTime(yesterday?.play ?? null),
        h('small', {}, '한 사람 평균'),
        than(yesterday?.play, before?.play, `그 전 주 ${weekday(before?.day ?? x.today)}요일`, sayTime),
      ),
    ),
    h(
      'section',
      { class: 'scard', id: 'swatch' },
      h('h2', {}, '눈여겨볼 것'),
      x.watch.length
        ? h(
            'ul',
            {},
            x.watch.map((w) =>
              h(
                'li',
                {},
                badge(
                  ...{
                    bad: ['바로 보기', 'bad', 'triangle-alert'],
                    warn: ['살피기', 'warn', 'eye'],
                    good: ['늘었다', 'info', 'arrow-up'],
                  }[w.tone],
                ),
                h('span', {}, w.text),
                btn(VIEWS[w.go], () => go(w.go), { icon: 'arrow-right' }),
              ),
            ),
          )
        : h('p', { class: 'dim' }, '여느 때와 크게 달라진 것이 없다.'),
    ),
    card(
      '오늘의 동접',
      live.peak
        ? `가장 많을 때 ${n(live.peak.n)}${live.peak.at ? ` (${clock(live.peak.at)})` : ''}. 5분마다 센다.`
        : '5분마다 센다.',
      line.length
        ? lines('오늘의 동접', {
            xs: slots,
            series: [{ name: '켜 둔 사람', cls: 'c1', values: slots.map((_, i) => at.get(i) ?? null) }],
            until: Math.max(...at.keys()) + 1,
            say: n,
            axis: many,
          })
        : none('오늘 센 것이 아직 없다'),
    ),
    well(),
  ];
}
const spans = (k) =>
  h(
    'div',
    { class: 'spans', role: 'group', 'aria-label': '기간' },
    SPANS[k].map((d) =>
      btn(`${d}일`, () => ((span[k] = d), load()), { 'data-span': d, 'aria-pressed': String(span[k] === d) }),
    ),
  );
/** 이달과 지난달을 날짜로 나란히 놓는다 */
function months() {
  const { now, was } = x.month,
    size = Math.max(now.list.length, was.list.length),
    at = (l) => l.findLast((d) => d.n !== null)?.n ?? null,
    name = (l) => `${Math.floor(l[0].day / 100) % 100}월`,
    put = (l) => Array.from({ length: size }, (_, i) => l[i]?.n ?? null),
    [a, b] = [name(now.list), name(was.list)];
  return card(
    '달마다 온 사람',
    `${a} 들어 ${n(at(now.list))}, ${b}에는 모두 ${n(at(was.list))}. 그달에 한 번이라도 온 사람을 1일부터 쌓는다.`,
    legend([
      [a, 'c1'],
      [b, 'c2'],
    ]),
    lines('달마다 온 사람', {
      xs: Array.from({ length: size }, (_, i) => ({ name: `${i + 1}일까지`, tick: i % 5 === 0 ? `${i + 1}일` : '' })),
      series: [
        { name: a, cls: 'c1', values: put(now.list) },
        { name: b, cls: 'c2', values: put(was.list) },
      ],
      say: n,
      axis: many,
    }),
    now.whole && was.whole ? null : h('p', { class: 'dim' }, '모으지 못한 날이 있어 실제보다 적다.'),
  );
}
function people() {
  const { days, first } = x;
  if (!days || days.every((d) => d.dau === null && d.peak === null)) return [none(shut('sums'))];
  const xs = days.map((d, i) => ({
      name: `${sayDay(d.day)} (${weekday(d.day)})`,
      tick: i % Math.ceil(days.length / 8) === 0 ? `${Math.floor(d.day / 100) % 100}.${d.day % 100}` : '',
    })),
    marks = (x.marks ?? [])
      .map((m) => ({ i: days.findIndex((d) => d.day === m.day), text: m.text }))
      .filter((m) => m.i >= 0),
    some = (k) => days.some((d) => d[k] !== null),
    draw = (name, series, more) =>
      lines(name, {
        xs,
        marks,
        series: series.map(([k, name, cls]) => ({ name, cls, values: days.map((d) => d[k]) })),
        say: n,
        axis: many,
        ...more,
      }),
    two = (l) => legend(l.map(([, name, cls]) => [name, cls])),
    time = [
      ['on', '켜 둔 시간', 'c1'],
      ['play', '손을 댄 시간', 'c2'],
    ],
    live = [
      ['peak', '가장 많을 때', 'c1'],
      ['avg', '평균', 'c2'],
    ],
    wide = [
      ['wau', '이레', 'c1'],
      ['mau', '서른 날', 'c2'],
    ],
    both = days.findLast((d) => d.dau !== null && d.mau),
    most = Math.max(0, ...(first ?? []).map((s) => s.n)),
    split = (title, l) =>
      l?.length
        ? card(
            title,
            null,
            bars(
              title,
              l.slice(0, 6).map(([k, v]) => ({
                name: nameOf(k),
                n: v,
                text: part(
                  v,
                  l.reduce((a, b) => a + b[1], 0),
                  '번',
                ),
              })),
            ),
          )
        : null;
  return [
    marks.length
      ? h(
          'p',
          { class: 'dim flagline' },
          h('i', { class: 'flagkey' }),
          '세로줄은 새 소식이나 행사가 있던 날이다. 숫자가 그것 때문에 움직였다는 뜻은 아니다.',
        )
      : null,
    h(
      'div',
      { class: 'two' },
      card(
        '하루에 온 사람 (DAU)',
        '그날 30초 넘게 본 기기. 줄이 끊긴 곳은 모으지 못한 날이다.',
        some('dau')
          ? [
              two([
                [, '온 사람', 'c1'],
                [, '새로 온 사람', 'c2'],
              ]),
              draw('하루에 온 사람', [
                ['dau', '온 사람', 'c1'],
                ['fresh', '새로 온 사람', 'c2'],
              ]),
            ]
          : none(shut('sums')),
        asTable(
          ['날', '온 사람', '새로 온', '이레', '서른 날', '들어온 횟수', '켜 둔 시간', '동접 최고'],
          days
            .toReversed()
            .map((d) => [
              `${sayDay(d.day)} ${weekday(d.day)}`,
              ...['dau', 'fresh', 'wau', 'mau', 'came'].map((k) => (d[k] === null ? '모름' : many(d[k]))),
              sayTime(d.on),
              d.peak === null ? '모름' : many(d.peak),
            ]),
        ),
      ),
      card(
        '이레와 서른 날에 온 사람 (WAU·MAU)',
        both
          ? `하루에 온 사람은 서른 날에 온 사람의 ${part(both.dau, both.mau)}. 높을수록 날마다 온다.`
          : '그날까지 이레, 서른 날 안에 한 번이라도 온 사람. 모은 날이 그만큼 쌓이면 나온다.',
        some('wau') ? [two(wide), draw('이레와 서른 날에 온 사람', wide)] : none('아직 이레가 쌓이지 않았다'),
        some('wau') && days.some((d) => d.dau === null)
          ? h('p', { class: 'dim' }, '모으지 못한 날이 끼면 실제보다 적게 나온다.')
          : null,
      ),
    ),
    keeps(),
    h(
      'div',
      { class: 'two' },
      x.month && some('dau') ? months() : null,
      x.gaps?.length
        ? card(
            '며칠 만에 왔나',
            '이 기간에 온 사람을 날마다 세어 더했다. 쉬었다가도 돌아오는지 본다.',
            bars(
              '며칠 만에 왔나',
              x.gaps.map(([name, v]) => ({
                name,
                n: v,
                text: part(
                  v,
                  x.gaps.reduce((a, b) => a + b[1], 0),
                ),
              })),
            ),
          )
        : null,
    ),
    h(
      'div',
      { class: 'two' },
      some('on')
        ? card(
            '한 사람이 하루에 한 시간',
            '평균이다. 늘리려는 숫자가 아니라 너무 짧거나 긴지 보는 숫자이다.',
            two(time),
            draw('한 사람이 하루에 한 시간', time, { say: sayTime, axis: (v) => (v ? sayTime(v) : '0'), yStep: 600 }),
          )
        : null,
      some('peak') ? card('동접', '5분마다 센 것의 가장 많은 때와 평균.', two(live), draw('동접', live)) : null,
    ),
    x.hours
      ? card(
          '몇 시에 노나',
          '그 시간에 켜 둔 사람의 평균. 한국 시간이다. 행사와 점검의 때를 고를 때 본다.',
          hours('몇 시에 노나', x.hours, (v) => `평균 ${v < 10 ? Math.round(v * 10) / 10 : many(Math.round(v))}명`),
        )
      : null,
    h(
      'div',
      { class: 'two' },
      first?.length
        ? card(
            '첫걸음',
            '이 기간에 걸음마다 마친 수이다. 같은 사람을 따라간 것이 아니라서, 어디서 많이 줄어드는지만 본다.',
            bars(
              '첫걸음',
              first.map((s) => ({
                name: nameOf(s.key),
                n: s.n,
                text: n(s.n),
                tip: `가장 많은 걸음의 ${percent(s.n / most)}`,
              })),
            ),
          )
        : null,
      split('기기', x.dev),
      split('게임의 말', x.lang),
    ),
  ];
}
const nameOf = (k) => x.names.play[k] ?? k;
/** 잔존율 한 칸. 진할수록 높다 */
const heat = (v, of) =>
  v === null
    ? h('td', { class: 'dim', title: '아직 그날이 오지 않았거나 모으지 못했다' }, '·')
    : h(
        'td',
        {
          class: 'heat',
          style: of >= FEW ? `--p:${Math.min(60, Math.round((v / of) * 100))}%` : '',
          title: `${of}명 가운데 ${v}명`,
        },
        part(v, of),
      );
const keeps = () =>
  card(
    '잔존율',
    `${x.cohorts?.length ? `${sayDay(x.cohorts[0].day)}부터 ` : ''}처음 온 사람이 꼭 그날 뒤에 다시 온 비율. ${FEW}명보다 적으면 몇 명인지로 적는다. 다른 기기로 돌아온 사람은 돌아온 것으로 세지 못해 실제보다 낮게 나온다.`,
    x.cohorts?.length
      ? table(
          ['처음 온 날', '사람', ...AGES.map((a) => `${a}일 뒤`)],
          [
            h(
              'tr',
              { class: 'sum' },
              h('th', { scope: 'row' }, '모두'),
              h('td', {}, many(x.cohorts.reduce((a, c) => a + c.size, 0))),
              AGES.map((a) => heat(x.kept[a]?.n ?? null, x.kept[a]?.of)),
            ),
            ...x.cohorts.toReversed().map((c) =>
              h(
                'tr',
                {},
                h('th', { scope: 'row' }, `${sayDay(c.day)} ${weekday(c.day)}`),
                h('td', {}, many(c.size)),
                AGES.map((a) => heat(c.kept[a], c.size)),
              ),
            ),
          ],
          'keeps',
        )
      : none('이 기간에 새로 온 사람이 아직 없다'),
  );
function play() {
  const { rows, come } = x;
  if (!rows) return [none(shut('sums'))];
  if (!rows.length) return [none('이 기간에 연 놀 거리가 아직 없다')];
  const kinds = [...new Set(rows.map((r) => r.key.split('.')[0]))],
    l = rows.filter((r) => !kind || r.key.startsWith(kind + '.')),
    both = l.filter((r) => r.how === 'both'),
    // 닫힌 횟수가 적으면 한 번이 비율을 크게 흔들므로 그림에 놓지 않는다
    sure = come ? both.filter((r) => r.users !== null && r.done + r.skip >= FEW) : [],
    one = rows.find((r) => r.key === picked);
  return [
    h(
      'div',
      { class: 'kinds' },
      btn('모두', () => ((kind = ''), draw()), {
        icon: 'layout-grid',
        'data-kindof': '',
        'aria-pressed': String(!kind),
      }),
      kinds.map((k) =>
        btn(nameOf(k), () => ((kind = k), draw()), {
          icon: null,
          'data-kindof': k,
          'aria-pressed': String(kind === k),
        }),
      ),
    ),
    both.length
      ? card(
          '몇 사람이 하고, 끝까지 하나',
          '왼쪽 위는 적은 사람이 하지만 끝까지 하는 것, 오른쪽 아래는 많은 사람이 열지만 그만두는 것이다. 점선은 이 가운데의 값이다.',
          sure.length > 1
            ? scatter(
                '놀 거리의 두 축',
                sure.map((r) => ({
                  key: r.key,
                  name: nameOf(r.key),
                  x: (r.users / come) * 100,
                  y: r.done / (r.done + r.skip),
                  lines: [`온 사람 가운데 ${reachOf(r, come)}가 했다`, `닫은 것 가운데 ${doneOf(r)}가 끝까지 갔다`],
                })),
                {
                  xName: '온 사람 가운데 한 비율',
                  yName: '끝까지 간 비율',
                  xSay: (v) => `${v}%`,
                  corners: ['적은 사람·끝까지', '많은 사람·끝까지', '적은 사람·그만둠', '많은 사람·그만둠'],
                  picked,
                  onpick: (k) => ((picked = k), draw()),
                },
              )
            : none('그림을 그릴 만큼 한 것이 아직 없다. 아래 표로 본다'),
          l.length > both.length
            ? h('p', { class: 'dim' }, `끝까지 갔는지를 세지 않는 ${l.length - both.length}가지는 표에만 적었다.`)
            : null,
          both.length > sure.length
            ? h(
                'p',
                { class: 'dim' },
                `${FEW}번보다 적게 한 ${both.length - sure.length}가지는 그림에서 빼고 표에만 적었다.`,
              )
            : null,
          h(
            'p',
            { class: 'dim' },
            '사람은 날마다 따로 센다. 이틀 하면 두 번 들어간다. 늦게 열리는 놀이는 낮게 나온다. 숫자가 낮아도 좋아하는 사람이 있으니 숫자만으로 놀이를 없애지 않는다.',
          ),
        )
      : null,
    one
      ? h(
          'section',
          { class: 'scard', id: 'splay' },
          h('h2', {}, nameOf(one.key)),
          h(
            'dl',
            { class: 'facts' },
            [
              ['모두', n(timesOf(one), '번')],
              ['온 사람 가운데', reachOf(one, come)],
              ['한 사람이 하루에', eachDay(one)],
              ['끝까지 갔다', doneOf(one)],
              ['한 번에 (평균)', eachOf(one)],
            ]
              .filter(([, b]) => b !== '세지 않음')
              .map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b))),
          ),
          one.answers.length
            ? [
                h('h3', {}, '고른 답'),
                bars(
                  '고른 답',
                  one.answers.map((a) => ({
                    name: x.names.play[a.key] ?? a.answer,
                    n: a.n,
                    text: part(
                      a.n,
                      one.answers.reduce((s, b) => s + b.n, 0),
                      '번',
                    ),
                  })),
                ),
              ]
            : null,
        )
      : null,
    card(
      '놀 거리마다',
      '많이 한 차례이다. 이름을 누르면 자세히 본다.',
      table(
        ['이름', '횟수', '온 사람 가운데', '끝까지', '한 번에 (평균)'],
        l.map((r) =>
          h(
            'tr',
            { class: r.key === picked ? 'on' : '' },
            h(
              'th',
              { scope: 'row' },
              btn(nameOf(r.key), () => ((picked = r.key), draw(), $('splay').scrollIntoView({ block: 'nearest' })), {
                class: 'plain',
                'data-play': r.key,
                icon: null,
              }),
            ),
            [many(timesOf(r)), reachOf(r, come), doneOf(r), eachOf(r)].map((t) =>
              t === '세지 않음' ? h('td', { class: 'dim', title: t }, '·') : h('td', {}, t),
            ),
          ),
        ),
        'plays',
      ),
    ),
  ];
}
function village() {
  if (!x.groups?.length) return [none(shut('sums'))];
  const top = x.groups
    .find((g) => g.what === 'era')
    ?.bins.filter(([k]) => k !== 'few')
    .reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
  return [
    h(
      'p',
      { class: 'dim' },
      `${sayDay(x.day)}에 온 마을${x.all ? ` ${many(x.all)}곳` : ''}. 다섯 곳보다 적은 칸은 누구인지 짐작할 수 있어 묶는다.`,
    ),
    h(
      'div',
      { class: 'two' },
      x.groups.map((g) =>
        card(
          groupName(x, g.what),
          g.what === 'era' && top?.[1]
            ? `「${binName(x, top[0])}」에 가장 많이 모여 있다. 오래 머무는 곳인지는 며칠을 견주어 본다.`
            : null,
          bars(
            groupName(x, g.what),
            g.bins.map(([b, v]) => ({
              name: binName(x, b),
              n: v,
              text: `${many(v)}곳`,
              quiet: b === 'few',
            })),
          ),
        ),
      ),
    ),
  ];
}
/** 숫자 하나와 그 앞 이레의 값 */
const row = (title, about, now, was, say, tone) =>
  h(
    'div',
    { class: 'big', 'data-well': title },
    h('span', {}, title),
    h('strong', {}, now === null || now === undefined ? '모름' : say(now)),
    tone ?? null,
    h('small', {}, was === null || was === undefined ? '그 앞 이레: 모름' : `그 앞 이레 ${say(was)}`),
    about ? h('small', {}, about) : null,
  );
const sevens = () =>
  [
    ['지난 이레', x.week],
    ['그 앞 이레', x.prior],
  ]
    .filter(([, w]) => w && w.days < 7)
    .map(([t, w]) => ` ${t}는 ${w.days}일만 모았다.`)
    .join('');
/** 사람의 건강 셋. 많이 오고 오래 하는 숫자 곁에 늘 함께 둔다 */
const well = () => {
  const { week, prior } = x,
    sad = (w) => (w ? part(w.sad.n, w.sad.of, '번') : null);
  return card(
    '이용자의 건강',
    `지난 이레. 다른 숫자가 좋아져도 이 셋이 나빠지면 좋아진 것으로 치지 않는다.${sevens()}`,
    week
      ? h(
          'div',
          { class: 'bigs trio' },
          row('한 사람이 하루에 켜 둔 시간', '평균이다', week.on, prior?.on, sayTime),
          row('밤 0시부터 6시 사이에 논 비율', '모두가 논 시간 가운데', week.night, prior?.night, percent),
          row('슬픈 장면 바로 뒤에 나간 비율', '식구를 떠나보낸 뒤 2분 안', sad(week), sad(prior), (t) => t),
        )
      : none(shut('sums')),
  );
};
function health() {
  const { week, prior } = x,
    times = (v) => n(v, '번');
  if (!week) return [none(shut('sums'))];
  return [
    well(),
    card(
      '게임의 건강',
      `지난 이레를 모두 더한 수이다.${sevens()}`,
      h(
        'div',
        { class: 'bigs trio' },
        row(
          '저장 실패',
          null,
          week.save,
          prior?.save,
          times,
          week.save ? badge('살펴볼 것', 'bad', 'triangle-alert') : null,
        ),
        row('화면 오류', null, week.err, prior?.err, times),
        row('끊긴 장면', null, week.slow, prior?.slow, times),
      ),
    ),
  ];
}
const DRAW = { today, people, play, village, health };
function draw() {
  if ($('stab').hidden) return;
  $('shead').replaceChildren(
    h('h1', {}, icon('activity'), '지표'),
    h(
      'div',
      { role: 'tablist', 'aria-label': '지표 묶음' },
      Object.entries(VIEWS).map(([k, t]) =>
        h(
          'button',
          { type: 'button', role: 'tab', 'data-stat': k, 'aria-selected': String(k === view), onclick: () => go(k) },
          icon(PIC[k]),
          t,
        ),
      ),
    ),
    SPANS[view] ? spans(view) : '',
    h('span', { class: 'gap' }),
    h(
      'small',
      { id: 'supto', title: '한 사람이 두 기기로 오면 둘로 센다. 누구의 것인지는 남기지 않는다' },
      x && !busy
        ? `${x.upto === null ? '언제까지인지 모름' : `${sayDay(dayAt(x.upto))} ${clock(x.upto)}까지`} · 기기로 센 수`
        : '읽는 중',
    ),
    x && !x.fake ? btn('시험 계정', () => openSkip(() => load(true)), { id: 'sskip', icon: 'eye-off' }) : '',
    btn('다시 읽기', () => load(true), { id: 'sagain', disabled: busy }),
  );
  const main = $('smain'),
    top = main.dataset.view === view ? main.scrollTop : 0;
  main.dataset.view = view;
  main.replaceChildren(
    ...(why
      ? [
          h(
            'div',
            { class: 'empty' },
            icon('triangle-alert'),
            why,
            btn('다시 읽기', () => load(true)),
          ),
        ]
      : x?.view === view
        ? [
            x.fake
              ? h(
                  'div',
                  { class: 'fakenote', role: 'note' },
                  badge('연습용', 'warn', 'flag'),
                  h('span', {}, h('b', {}, '지어낸 숫자이다. '), `${x.why}. 진짜 숫자가 오면 저절로 바뀐다.`),
                )
              : x.trial
                ? h(
                    'div',
                    { class: 'fakenote', role: 'note' },
                    badge('시험 중', 'warn', 'flag'),
                    h('span', {}, h('b', {}, '시험 계정에서만 온 숫자이다. '), '모든 이용자의 숫자로 읽지 않는다.'),
                  )
                : '',
            ...DRAW[view]().flat().filter(Boolean),
          ]
        : [h('div', { class: 'empty' }, icon('loader'), '읽는 중')]),
  );
  main.scrollTop = top;
}
async function load(fresh = false) {
  const no = ++asked;
  busy = true;
  draw();
  try {
    const got = await api('/api/stats', { view, fresh, ...(SPANS[view] ? { span: span[view] } : {}) });
    if (no !== asked) return; // 그 사이에 다른 것을 골랐다
    x = got;
    why = '';
  } catch (e) {
    if (no !== asked) return;
    x = null; // 막혔을 때 앞의 숫자를 지금 것처럼 두지 않는다
    why = e.message;
  }
  busy = false;
  draw();
}
const go = (k) => {
  view = k;
  why = '';
  load();
};
export const openStats = () => load();
// 보고 있는 동안에만 다시 읽는다
setInterval(() => {
  if (S.tab === 'stats' && view === 'today' && !document.hidden && !busy) load();
}, EVERY);
