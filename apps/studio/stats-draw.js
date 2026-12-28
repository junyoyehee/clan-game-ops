// 지표의 그림: 흐르는 줄, 막대, 두 축의 점. 눈금 위로 옮기거나 화살표로 짚으면 그날의 값이 보인다. 빈 날은 0으로 잇지 않고 비워 둔다
import { h } from './dom.js';
import { many } from '/stats.mjs';
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, at = {}, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) if (v != null) e.setAttribute(k, v);
  e.append(...kids.flat().filter((x) => x != null));
  return e;
};
/** 폭이 바뀔 때마다 다시 그리는 칸 */
function stretch(cls, name, make) {
  const box = h('div', { class: `sfig ${cls}`, role: 'img', tabIndex: 0, 'aria-label': name });
  let w = 0;
  new ResizeObserver(([e]) => {
    const now = Math.floor(e.contentRect.width);
    if (!now || now === w) return;
    w = now;
    box.replaceChildren(...make(w, box));
  }).observe(box);
  return box;
}
/** 0부터 깔끔한 눈금 */
const ticks = (max, n = 4) => {
  const raw = Math.max(max, 1) / n,
    p = 10 ** Math.floor(Math.log10(raw)),
    step = Math.max(1, [1, 2, 5, 10].find((m) => m * p >= raw) * p),
    top = Math.ceil(Math.max(max, 1) / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
};
const tipBox = () => h('div', { class: 'tip', hidden: true });
function showTip(tip, x, w, y, ...kids) {
  tip.replaceChildren(...kids.filter(Boolean));
  tip.hidden = false;
  const tw = tip.offsetWidth;
  tip.style.left = Math.max(0, x + 12 + tw > w ? x - 12 - tw : x + 12) + 'px';
  tip.style.top = Math.max(0, y) + 'px';
}
export const legend = (l) =>
  h(
    'div',
    { class: 'legend' },
    l.map(([name, cls]) => h('span', {}, h('i', { class: cls }), name)),
  );
/**
 * 흐르는 줄. xs: 눈금마다 { name, tick }, series: [{ name, cls, values }], marks: [{ i, text }]
 * until: 이 뒤는 아직 오지 않은 때. say: 값을 말로
 */
export function lines(name, { xs, series, marks = [], until = xs.length, say = many, axis = say, high = 170, yStep }) {
  return stretch('flowing', name, (w, box) => {
    const L = 48,
      R = 14,
      T = 16,
      B = 24,
      max = Math.max(0, ...series.flatMap((x) => x.values.filter((v) => v !== null))),
      ys = yStep ? ticks(max / yStep).map((t) => t * yStep) : ticks(max),
      X = (i) => L + ((w - L - R) * i) / Math.max(1, xs.length - 1),
      Y = (v) => high - B - ((high - B - T) * v) / ys.at(-1),
      step = (w - L - R) / Math.max(1, xs.length - 1),
      g = s('svg', { width: w, height: high, viewBox: `0 0 ${w} ${high}`, 'aria-hidden': 'true' }),
      tip = tipBox();
    // 아직 모으지 않은 날
    let from = -1;
    for (let i = 0; i <= until; i++) {
      const none = i < until && series.every((x) => x.values[i] === null);
      if (none && from < 0) from = i;
      if (!none && from >= 0) {
        const a = Math.max(L, X(from) - step / 2);
        g.append(
          s('rect', {
            class: 'nothing',
            x: a,
            y: T,
            width: Math.min(w - R, X(i - 1) + step / 2) - a,
            height: high - B - T,
          }),
        );
        from = -1;
      }
    }
    for (const t of ys)
      g.append(
        s('line', { class: t ? 'grid' : 'base', x1: L, x2: w - R, y1: Y(t), y2: Y(t) }),
        s('text', { class: 'ax', x: L - 6, y: Y(t) + 4, 'text-anchor': 'end' }, axis(t)),
      );
    // 글이 겹치지 않을 만큼만 적는다
    let right = -Infinity;
    xs.forEach((x, i) => {
      if (!x.tick || X(i) - right < 46) return;
      right = X(i);
      g.append(
        s(
          'text',
          {
            class: 'ax',
            x: X(i),
            y: high - 6,
            'text-anchor': i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle',
          },
          x.tick,
        ),
      );
    });
    for (const i of new Set(marks.map((m) => m.i)))
      g.append(
        s('line', { class: 'when', x1: X(i), x2: X(i), y1: T - 6, y2: high - B }),
        s('path', { class: 'flag', d: `M${X(i)} ${T - 8}l6 3.5l-6 3.5z` }),
      );
    for (const x of series) {
      let d = '',
        pen = false;
      x.values.forEach((v, i) => {
        if (v === null) return (pen = false);
        const alone = !pen && (x.values[i + 1] ?? null) === null;
        if (alone) g.append(s('circle', { class: `spot ${x.cls}`, cx: X(i), cy: Y(v), r: 3 }));
        d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`;
        pen = true;
      });
      const end = x.values.findLastIndex((v) => v !== null);
      g.append(s('path', { class: `ln ${x.cls}`, d }));
      if (end >= 0) g.append(s('circle', { class: `spot ${x.cls}`, cx: X(end), cy: Y(x.values[end]), r: 4 }));
    }
    const cross = s('line', { class: 'cross', y1: T, y2: high - B, visibility: 'hidden' });
    g.append(cross);
    let at = until - 1;
    const point = (i) => {
      at = Math.max(0, Math.min(until - 1, i));
      cross.setAttribute('x1', X(at));
      cross.setAttribute('x2', X(at));
      cross.setAttribute('visibility', 'visible');
      showTip(
        tip,
        X(at),
        w,
        T,
        h('b', {}, xs[at].name),
        ...series.map((x) =>
          h(
            'div',
            {},
            h('i', { class: x.cls }),
            `${x.name} `,
            h('b', {}, x.values[at] === null ? '아직 모으지 않았다' : say(x.values[at])),
          ),
        ),
        ...marks.filter((m) => m.i === at).map((m) => h('small', {}, m.text)),
      );
    };
    const leave = () => {
      tip.hidden = true;
      cross.setAttribute('visibility', 'hidden');
    };
    box.onpointermove = (e) => point(Math.round((e.clientX - box.getBoundingClientRect().left - L) / step));
    box.onpointerleave = box.onblur = leave;
    box.onkeydown = (e) => {
      const n = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
      if (!n) return;
      e.preventDefault();
      point(tip.hidden ? at : at + n);
    };
    return [g, tip];
  });
}
/** 누운 막대. rows: [{ name, n, text, tip }]. 글은 막대 밖에 적어 잘리지 않는다 */
export const bars = (name, rows, cls = 'c1') => {
  const max = Math.max(1, ...rows.map((r) => r.n ?? 0));
  return h(
    'ul',
    { class: 'hbars', 'aria-label': name },
    rows.map((r) =>
      h(
        'li',
        { title: r.tip ?? '' },
        h('span', {}, r.name),
        h('div', {}, h('i', { class: r.quiet ? 'quiet' : cls, style: `width:${((r.n ?? 0) / max) * 100}%` })),
        h('b', {}, r.text),
        r.note ? h('small', {}, r.note) : null,
      ),
    ),
  );
};
/** 선 막대 스물넷. 하루의 때 */
export const hours = (name, values, say) =>
  stretch('flowing', name, (w, box) => {
    const high = 130,
      L = 34,
      B = 22,
      T = 8,
      ys = ticks(Math.max(0, ...values.map((v) => v ?? 0)), 3),
      band = (w - L) / values.length,
      Y = (v) => high - B - ((high - B - T) * v) / ys.at(-1),
      wide = Math.min(24, Math.max(2, band - 2)),
      g = s('svg', { width: w, height: high, viewBox: `0 0 ${w} ${high}`, 'aria-hidden': 'true' }),
      tip = tipBox();
    for (const t of ys)
      g.append(
        s('line', { class: t ? 'grid' : 'base', x1: L, x2: w, y1: Y(t), y2: Y(t) }),
        s('text', { class: 'ax', x: L - 6, y: Y(t) + 4, 'text-anchor': 'end' }, many(t)),
      );
    values.forEach((v, i) => {
      const x = L + band * i + (band - wide) / 2,
        y = Y(v ?? 0),
        r = Math.min(4, wide / 2, high - B - y);
      if (v)
        g.append(
          s('path', {
            class: 'tower c1',
            d: `M${x} ${high - B}V${y + r}q0 ${-r} ${r} ${-r}h${wide - 2 * r}q${r} 0 ${r} ${r}V${high - B}z`,
          }),
        );
      if (i % (band < 18 ? 6 : 3) === 0)
        g.append(s('text', { class: 'ax', x: L + band * (i + 0.5), y: high - 6, 'text-anchor': 'middle' }, `${i}시`));
    });
    let at = 20;
    const point = (i) => {
      at = Math.max(0, Math.min(23, i));
      showTip(
        tip,
        L + band * (at + 0.5),
        w,
        T,
        h('b', {}, `${at}시부터 ${at + 1}시`),
        h('div', {}, values[at] === null ? '모름' : say(values[at])),
      );
    };
    box.onpointermove = (e) => point(Math.floor((e.clientX - box.getBoundingClientRect().left - L) / band));
    box.onpointerleave = box.onblur = () => (tip.hidden = true);
    box.onkeydown = (e) => {
      const n = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
      if (!n) return;
      e.preventDefault();
      point(tip.hidden ? at : at + n);
    };
    return [g, tip];
  });
/** 두 축의 점. rows: [{ key, name, x, y, lines }] x는 수, y는 0에서 1. 가운데 줄은 이 점들의 가운데 값이다 */
export const scatter = (name, rows, { xName, yName, xSay, corners, picked, onpick }) =>
  stretch('scatter', name, (w, box) => {
    const high = Math.max(260, Math.min(380, w * 0.55)),
      L = 48,
      R = 16,
      T = 14,
      B = 40,
      mid = (k) => {
        const l = rows.map((r) => r[k]).sort((a, b) => a - b);
        return l.length % 2 ? l[(l.length - 1) / 2] : (l[l.length / 2 - 1] + l[l.length / 2]) / 2;
      },
      top = (k) => Math.min(1, Math.ceil((Math.max(...rows.map((r) => r[k])) + 0.04) * 10) / 10),
      xs = ticks(Math.max(...rows.map((r) => r.x)) * 1.04, w < 500 ? 4 : 8),
      [mx, my, xx, yy] = [mid('x'), mid('y'), xs.at(-1), top('y')],
      X = (v) => L + ((w - L - R) * v) / xx,
      Y = (v) => high - B - ((high - B - T) * v) / yy,
      g = s('svg', { width: w, height: high, viewBox: `0 0 ${w} ${high}`, 'aria-hidden': 'true' }),
      tip = tipBox(),
      pct = (v) => `${Math.round(v * 100)}%`,
      grid = (m) =>
        Array.from({ length: Math.round(m * 10) + 1 }, (_, i) => i / 10).filter((_, i) => m <= 0.5 || i % 2 === 0);
    for (const t of grid(yy))
      g.append(
        s('line', { class: t ? 'grid' : 'base', x1: L, x2: w - R, y1: Y(t), y2: Y(t) }),
        s('text', { class: 'ax', x: L - 6, y: Y(t) + 4, 'text-anchor': 'end' }, pct(t)),
      );
    for (const t of xs)
      g.append(s('text', { class: 'ax', x: X(t), y: high - B + 16, 'text-anchor': 'middle' }, xSay(t)));
    g.append(
      s('text', { class: 'ax', x: w - R, y: high - 6, 'text-anchor': 'end' }, `${xName} →`),
      s('text', { class: 'ax', x: L + 4, y: T - 2 }, `↑ ${yName}`),
      s('line', { class: 'half', x1: X(mx), x2: X(mx), y1: T, y2: high - B }),
      s('line', { class: 'half', x1: L, x2: w - R, y1: Y(my), y2: Y(my) }),
    );
    const [gem, love, quiet, fix] = corners;
    g.append(
      s('text', { class: 'corner', x: L + 6, y: T + 14 }, gem),
      s('text', { class: 'corner', x: w - R - 4, y: T + 14, 'text-anchor': 'end' }, love),
      s('text', { class: 'corner', x: L + 6, y: high - B - 6 }, quiet),
      s('text', { class: 'corner', x: w - R - 4, y: high - B - 6, 'text-anchor': 'end' }, fix),
    );
    // 이름은 겹치지 않는 것만 적는다. 나머지는 짚으면 보인다
    const boxes = rows.map((r) => [X(r.x) - 7, Y(r.y) - 7, X(r.x) + 7, Y(r.y) + 7]),
      hit = (a) => boxes.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]),
      far = (r) => Math.abs(r.x - mx) + Math.abs(r.y - my);
    for (const r of [...rows].sort((a, b) => far(b) - far(a))) {
      const tw = r.name.length * 11.5,
        [x, y] = [X(r.x), Y(r.y)];
      for (const a of [
        [x + 9, y - 8, x + 9 + tw, y + 8],
        [x - 9 - tw, y - 8, x - 9, y + 8],
      ])
        if (a[0] > L && a[2] < w - R && a[1] > T + 18 && a[3] < high - B - 18 && !hit(a)) {
          boxes.push(a);
          g.append(s('text', { class: 'lab', x: a[0], y: y + 4 }, r.name));
          break;
        }
    }
    const dots = rows.map((r) => {
      const c = s('circle', {
        class: `spot c1${r.key === picked ? ' on' : ''}`,
        cx: X(r.x),
        cy: Y(r.y),
        r: r.key === picked ? 7 : 5,
        'data-dot': r.key,
      });
      g.append(c);
      return c;
    });
    let at = -1;
    const point = (i) => {
      at = i;
      dots.forEach((d, j) => d.classList.toggle('near', i === j));
      if (i < 0) return (tip.hidden = true);
      const r = rows[i];
      showTip(tip, X(r.x), w, Math.min(Y(r.y), high - 110), h('b', {}, r.name), ...r.lines.map((t) => h('div', {}, t)));
    };
    const near = (e) => {
      const b = box.getBoundingClientRect(),
        d = rows.map((r) => Math.hypot(X(r.x) - e.clientX + b.left, Y(r.y) - e.clientY + b.top)),
        i = d.indexOf(Math.min(...d));
      return d[i] < 28 ? i : -1;
    };
    box.onpointermove = (e) => point(near(e));
    box.onpointerleave = box.onblur = () => point(-1);
    box.onclick = (e) => {
      const i = near(e);
      if (i >= 0) onpick(rows[i].key);
    };
    box.onkeydown = (e) => {
      const n = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
      if (n) {
        e.preventDefault();
        point((at + n + rows.length) % rows.length);
      } else if (e.code === 'Enter' && at >= 0) onpick(rows[at].key);
    };
    return [g, tip];
  });
