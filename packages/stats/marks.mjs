// 그림에 함께 그을 세로줄: 게임에 나간 새 소식과 행사의 첫날. 숫자가 움직인 날 곁에 무엇이 있었는지만 보이고, 까닭이라고 말하지 않는다
const six = (y, [m, d]) => y * 10000 + m * 100 + d;
/** from, to: 20261228. news: [{ day: '2026.12.28', id, name }], events: [{ name, from: [달, 날] }] */
export function marksOf(from, to, { news = [], events = [] }) {
  const l = [];
  for (const n of news) {
    const day = +String(n.day).replace(/\D/g, '');
    if (day >= from && day <= to) l.push({ day, text: `소식 「${n.name}」` });
  }
  for (const e of events)
    for (let y = Math.floor(from / 10000); y <= Math.floor(to / 10000); y++) {
      const day = Array.isArray(e.from) ? six(y, e.from) : 0;
      if (day >= from && day <= to) l.push({ day, text: `행사 「${e.name}」 시작` });
    }
  return l.sort((a, b) => a.day - b.day);
}
