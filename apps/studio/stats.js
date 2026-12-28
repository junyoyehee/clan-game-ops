// 「지표」: 오늘, 사람, 놀 거리, 마을, 건강. 숫자는 모은 것뿐이고 사람마다의 기록은 없다. 세는 규칙과 읽는 일은 packages/stats에 있다
import {
  AGES,
  FEW,
  SPANS,
  VIEWS,
  binName,
  clock,
  dayAt,
  eachOf,
  many,
  part,
  rateOf,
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
    was = live.was,
    // 지난주의 같은 때를 모르면 하루 전체의 수만 곁에 적는다. 끝나지 않은 오늘과 빼면 늘 줄어든 것처럼 보인다
    beside = (k) =>
      was ? than(live[k], was[k], `${wd} 이맘때`, n) : h('small', {}, `${wd} 하루 전체 ${n(same?.[k])}`),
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
      big('online', '지금 켜 둔 사람', n(live.online), was ? than(live.online, was.online, `${wd} 이맘때`, n) : null),
      big('dau', '오늘 온 사람', n(live.dau), beside('dau')),
      big('fresh', '오늘 새로 온 사람', n(live.fresh), beside('fresh')),
      big(
        'play',
        '어제 손을 댄 시간',
        sayTime(yesterday?.play ?? null),
        h('small', {}, '가운데 사람의 값'),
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
function people() {
  const { days, cohorts, kept, first } = x,
    xs = (days ?? []).map((d, i) => ({
      name: `${sayDay(d.day)} (${weekday(d.day)})`,
      tick: i % Math.ceil(days.length / 8) === 0 ? `${Math.floor(d.day / 100) % 100}.${d.day % 100}` : '',
    })),
    marks = (x.marks ?? [])
      .map((m) => ({ i: days?.findIndex((d) => d.day === m.day) ?? -1, text: m.text }))
      .filter((m) => m.i >= 0),
    col = (k) => (days ?? []).map((d) => d[k]),
    some = (k) => days?.some((d) => d[k] !== null),
    draw = (name, series, more) => lines(name, { xs, marks, series, say: n, axis: many, ...more }),
    last = days?.findLast((d) => d.dau !== null),
    most = first?.[0]?.users ?? 0,
    drop = first?.slice(1).map((s, i) => first[i].users - s.users) ?? [],
    worst = drop.length ? drop.indexOf(Math.max(...drop)) + 1 : -1,
    split = (title, l) =>
      card(
        title,
        null,
        l?.length
          ? bars(
              title,
              l.slice(0, 6).map(([k, v]) => ({
                name: DEV[k] ?? LANG[k] ?? x.names.land[k] ?? k,
                n: v,
                text: part(
                  v,
                  l.reduce((a, b) => a + b[1], 0),
                  '번',
                ),
              })),
            )
          : none(shut('days')),
      );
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
        '그날 30초 넘게 한 사람. 줄이 끊긴 곳은 모으지 못한 날이다.',
        some('dau') ? draw('하루에 온 사람', [{ name: '온 사람', cls: 'c1', values: col('dau') }]) : none(shut('days')),
        days &&
          asTable(
            ['날', '온 사람', '새로 온', '돌아온', '이레', '서른 날'],
            days
              .toReversed()
              .map((d) => [
                `${sayDay(d.day)} ${weekday(d.day)}`,
                ...['dau', 'fresh', 'back', 'wau', 'mau'].map((k) => (d[k] === null ? '모름' : many(d[k]))),
              ]),
          ),
      ),
      card(
        '서른 날에 온 사람 (MAU)',
        last?.mau
          ? `하루에 온 사람을 이것으로 나누면 ${part(last.dau, last.mau)}. 높을수록 날마다 온다.`
          : '그날까지 서른 날에 한 번이라도 온 사람.',
        some('mau')
          ? draw('서른 날에 온 사람', [{ name: '서른 날에 온 사람', cls: 'c1', values: col('mau') }])
          : none(shut('days')),
      ),
    ),
    card(
      '잔존율',
      `처음 온 사람이 꼭 그날 뒤에 다시 온 비율. ${FEW}명보다 적으면 몇 명인지로 적는다.`,
      cohorts?.length
        ? table(
            ['처음 온 날', '사람', ...AGES.map((a) => `${a}일 뒤`)],
            [
              h(
                'tr',
                { class: 'sum' },
                h('th', { scope: 'row' }, '모두'),
                h('td', {}, many(cohorts.reduce((a, c) => a + c.size, 0))),
                AGES.map((a) => heat(kept[a]?.n ?? null, kept[a]?.of ?? null)),
              ),
              ...cohorts.map((c) =>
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
        : none(shut('cohorts')),
    ),
    h(
      'div',
      { class: 'two' },
      card(
        '처음 온 사람의 길',
        worst > 0 && drop[worst - 1] > 0
          ? `「${nameOf(first[worst - 1].key)}」 다음에 가장 많이 떠난다 (${n(drop[worst - 1])}).`
          : '걸음마다 남은 사람.',
        first?.length
          ? bars(
              '처음 온 사람의 길',
              first.map((s, i) => ({
                name: nameOf(s.key),
                n: s.users,
                text: part(s.users, most),
                tip: `${n(s.users)} 남았다`,
                note: i === worst && drop[i - 1] > 0 ? `앞 걸음에서 ${n(drop[i - 1])} 떠남` : '',
              })),
            )
          : none(shut('first')),
      ),
      card(
        '하루에 한 시간',
        '가운데 사람의 값이다. 늘리려는 숫자가 아니라 너무 짧거나 긴지 보는 숫자이다.',
        some('on')
          ? [
              legend([
                ['켜 둔 시간', 'c1'],
                ['손을 댄 시간', 'c2'],
              ]),
              draw(
                '하루에 한 시간',
                [
                  { name: '켜 둔 시간', cls: 'c1', values: col('on') },
                  { name: '손을 댄 시간', cls: 'c2', values: col('play') },
                ],
                { say: sayTime, axis: (v) => (v ? sayTime(v) : '0'), yStep: 600 },
              ),
            ]
          : none(shut('days')),
      ),
    ),
    card(
      '몇 시에 오나',
      '한국 시간. 행사와 점검의 때를 고를 때 본다.',
      x.hours?.some((v) => v !== null) ? hours('몇 시에 오나', x.hours) : none(shut('days')),
    ),
    h('div', { class: 'two' }, split('기기', x.dev), split('게임의 말', x.lang)),
  ].filter(Boolean);
}
const DEV = { m: '휴대폰', w: '눕힌 화면', d: '컴퓨터' },
  LANG = { ko: '한국어', en: '영어', ja: '일본어', zh: '중국어' },
  nameOf = (k) => x.names.play[k] ?? k;
/** 잔존율 한 칸. 진할수록 높다. 아직 그날이 오지 않았으면 비운다 */
const heat = (v, of) =>
  v === null || of === null
    ? h('td', { class: 'dim', title: '아직 그날이 오지 않았다' }, '·')
    : h(
        'td',
        {
          class: 'heat',
          style: of >= FEW ? `--p:${Math.min(60, Math.round((v / of) * 100))}%` : '',
          title: `${of}명 가운데 ${v}명`,
        },
        of ? part(v, of) : '',
      );
function play() {
  const { rows, of } = x;
  if (!rows?.length) return [none(shut('play'))];
  const kinds = [...new Set(rows.map((r) => r.key.split('.')[0]))],
    l = rows.filter((r) => !kind || r.key.startsWith(kind + '.')),
    // 연 사람이 적으면 한 사람이 비율을 크게 흔들므로 그림에 놓지 않는다
    again = l.filter((r) => r.how !== 'once'),
    sure = of >= FEW ? again.filter((r) => r.users >= FEW && r.again !== null) : [],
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
        btn(x.names.play[k] ?? k, () => ((kind = k), draw()), {
          icon: null,
          'data-kindof': k,
          'aria-pressed': String(kind === k),
        }),
      ),
    ),
    card(
      '무엇이 닿고, 무엇을 또 하나',
      '왼쪽 위는 적게 열었지만 또 하는 것, 오른쪽 아래는 많이 열었지만 다시 안 하는 것이다. 점선은 이 가운데의 값이다.',
      sure.length > 1
        ? scatter(
            '놀 거리의 두 축',
            sure.map((r) => ({
              key: r.key,
              name: nameOf(r.key),
              x: Math.min(1, r.users / of),
              y: Math.min(1, r.again / r.users),
              lines: [
                `그동안 온 사람 가운데 ${part(r.users, of)}가 열었다`,
                `연 사람 가운데 ${part(r.again, r.users)}가 이레 안에 또 했다`,
              ],
            })),
            {
              xName: '그동안 온 사람 가운데 연 비율',
              yName: '이레 안에 또 한 비율',
              corners: ['숨은 보석', '사랑받는 것', '조용한 것', '손볼 것'],
              picked,
              onpick: (k) => ((picked = k), draw()),
            },
          )
        : none('그림을 그릴 만큼 연 사람이 아직 없다. 아래 표로 본다'),
      l.length > again.length
        ? h(
            'p',
            { class: 'dim' },
            `한 번에 끝나는 ${l.length - again.length}가지는 또 했는지를 견줄 수 없어 표에만 적었다.`,
          )
        : null,
      again.length > sure.length
        ? h(
            'p',
            { class: 'dim' },
            `연 사람이 ${FEW}명보다 적은 ${again.length - sure.length}가지는 그림에서 빼고 표에만 적었다.`,
          )
        : null,
      h(
        'p',
        { class: 'dim' },
        '마지막 이레에 연 사람은 또 할 날이 남아 있어 「또 한 비율」이 실제보다 조금 낮다. 늦게 열리는 놀이는 연 비율이 낮게 나온다. 숫자가 낮아도 좋아하는 사람이 있으니 숫자만으로 놀이를 없애지 않는다.',
      ),
    ),
    one
      ? h(
          'section',
          { class: 'scard', id: 'splay' },
          h('h2', {}, nameOf(one.key)),
          h(
            'dl',
            { class: 'facts' },
            [
              ['연 사람', n(one.users)],
              ['모두', n(timesOf(one), '번')],
              ['끝까지 갔다', rateOf(one, 'done')],
              ['이레 안에 또 했다', rateOf(one, 'again')],
              ['건너뛰었다', rateOf(one, 'skip')],
              ['한 번에 (가운데 사람)', eachOf(one)],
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
                    n: a.users,
                    text: part(
                      a.users,
                      one.answers.reduce((s, b) => s + (b.users ?? 0), 0),
                    ),
                  })),
                ),
              ]
            : null,
        )
      : null,
    card(
      '놀 거리마다',
      '연 사람이 많은 차례이다. 줄을 누르면 자세히 본다.',
      table(
        ['이름', '연 사람', '그동안 온 사람 가운데', '횟수', '끝까지', '또 함', '건너뜀', '한 번에'],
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
            [
              many(r.users),
              part(r.users, of),
              n(timesOf(r), ''),
              rateOf(r, 'done'),
              rateOf(r, 'again'),
              rateOf(r, 'skip'),
              eachOf(r),
            ].map((t) => (t === '세지 않음' ? h('td', { class: 'dim', title: t }, '·') : h('td', {}, t))),
          ),
        ),
        'plays',
      ),
    ),
  ].filter(Boolean);
}
function village() {
  if (!x.all) return [none(shut('village'))];
  const list = (title, about, k) =>
      card(
        title,
        about,
        x[k].length
          ? bars(
              title,
              x[k].map(([b, v]) => ({
                name: binName(x, k, b),
                n: v,
                text: `${many(v)}곳`,
                tip: part(v, x.all, '곳'),
                quiet: b === 'few',
              })),
            )
          : none('아직 모으지 않았다'),
      ),
    top = x.era.filter(([k]) => k !== 'few').reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
  return [
    h(
      'p',
      { class: 'dim' },
      `${sayDay(x.day)}에 게임을 켠 마을 ${many(x.all)}곳. 다섯 곳보다 적은 칸은 누구인지 짐작할 수 있어 묶는다.`,
    ),
    list(
      '시대마다의 마을',
      top[1]
        ? `「${binName(x, 'era', top[0])}」에 가장 많이 모여 있다. 오래 머무는 곳인지는 며칠을 견주어 본다.`
        : null,
      'era',
    ),
    h('div', { class: 'two' }, list('고장', null, 'land'), list('식구 수', null, 'folk')),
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
/** 사람의 건강 셋. 많이 오고 오래 하는 숫자 곁에 늘 함께 둔다 */
const well = () => {
  const { week, prior, came } = x,
    of = (v) => (came == null || v === null || v > came ? null : `온 사람 ${part(v, came)}`),
    sad = (w) =>
      w?.sad
        ? part(w.sad.n, w.sad.of)
        : w?.sadRate != null && w.sadRate <= 1
          ? `${Math.round(w.sadRate * 100)}%`
          : null;
  return card(
    '이용자의 건강',
    '지난 이레. 다른 숫자가 좋아져도 이 셋이 나빠지면 좋아진 것으로 치지 않는다.',
    week
      ? h(
          'div',
          { class: 'bigs trio' },
          row('하루 세 시간을 넘긴 사람', of(week.long), week.long, prior?.long, n),
          row('밤 0시부터 6시 사이에 한 사람', of(week.night), week.night, prior?.night, n),
          row('슬픈 장면 바로 뒤에 나간 사람', '장례와 이별 장면 뒤 2분 안', sad(week), sad(prior), (t) => t),
        )
      : none(shut('health')),
  );
};
function health() {
  const { week, prior } = x;
  if (!week) return [none(shut('health'))];
  return [
    well(),
    card(
      '게임의 건강',
      '지난 이레. 모두 더한 수이다.',
      h(
        'div',
        { class: 'bigs' },
        row(
          '저장 실패',
          null,
          week.save,
          prior?.save,
          (v) => n(v, '번'),
          week.save ? badge('살펴볼 것', 'bad', 'triangle-alert') : null,
        ),
        row('화면 오류', null, week.err, prior?.err, (v) => n(v, '번')),
        row('끊긴 장면', null, week.slow, prior?.slow, (v) => n(v, '번')),
        // 게임이 재지 않는 동안에는 칸을 두지 않는다
        week.load === null
          ? null
          : row('여는 데 걸린 시간', null, week.load, prior?.load, (v) => `${(v / 1000).toFixed(1)}초`),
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
      { id: 'supto' },
      x && !busy
        ? `${x.upto === null ? '언제까지인지 모름' : `${sayDay(dayAt(x.upto))} ${clock(x.upto)}까지`} · ${x.share === null ? '보낸 사람의 비율은 모름' : `온 사람의 ${Math.round(x.share * 100)}%가 보낸 숫자`}`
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
            ...DRAW[view]().flat(),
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
