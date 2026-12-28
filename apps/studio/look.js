// 게임이 알려 온 모습에 맞춰 열린 판을 새로 그린다
import { ERA, SEASON, WEATHER } from '/gm.mjs';
import { drawBelow } from './calendar.js';
import { $, btn, day, eul, h, iso, once } from './dom.js';
import { eventForm, eventPanel } from './event-panel.js';
import { run } from './game.js';
import { newsForm, newsPanel } from './news-panel.js';
import { drawMap } from './map.js';
import { gift } from './panels.js';
import { S, events, notices } from './store.js';

// 지금 보는 것이 어느 서버의 누구 마을인지 늘 보인다. 진짜 이용자의 것은 붉게 보인다
export function drawPlace() {
  const l = S.gm?.look,
    v = S.tab === 'homes' && S.home;
  let t;
  if (v)
    t = `진짜 게임 (${S.st.service.host}) · ${v.tribe || '이름 없는 부족'} · 신 ${v.god} · 번호 ${v.id.slice(0, 8)} · ${v.online ? '접속 중' : '접속하지 않음'}`;
  else if (document.body.classList.contains('realgame')) t = `진짜 게임 (${S.st.service.host})`;
  else
    t = ['시험 마을 (이 컴퓨터)', l?.names?.tribe, l?.dated && `${day(l.now)}로 보는 중`].filter(Boolean).join(' · ');
  $('place').textContent = $('place').title = t;
}
export function drawGm() {
  const l = S.gm?.look;
  $('gundo').disabled = !S.gm?.canUndo;
  $('gredo').disabled = !S.gm?.canRedo;
  $('gundo').title = S.gm?.canUndo ? `되돌릴 것: ${S.gm.canUndo}` : '';
  drawPlace();
  $('place').classList.toggle('dated', !!l?.dated);
  $('frame').classList.toggle('dated', !!l?.dated);
  // 답하지 않은 카드는 마을을 가린다. 어느 판에서든 바로 치울 수 있게 맨 위에 둔다
  $('waiting')?.remove();
  if (l?.cards.length && S.tab === 'game')
    $('panel').prepend(
      h(
        'div',
        { id: 'waiting', class: 'row' },
        h('span', {}, `게임이 답을 기다린다 (카드 ${l.cards.length})`),
        btn('묻는 창 치우기', () => run({ type: 'clear' }, '묻는 창을 치웠다'), { id: 'clear' }),
      ),
    );
  if (l && $('day') && !$('day').value) $('day').value = iso(l.now);
  if (l && $('now')) {
    $('now').textContent =
      `${l.year}년째 ${SEASON[l.season]}, ${WEATHER[l.wx] ?? l.wx}. ${ERA[l.era - 1]}. 식구 ${l.people}명`;
    document.querySelectorAll('[data-wx]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.wx === l.wx));
    document.querySelectorAll('[data-sn]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.sn === l.season));
  }
  if (l?.names && $('vnow')) $('vnow').textContent = `지금: ${l.names.village}`;
  if (S.gm && $('quick')) {
    once(
      'quick',
      events()
        .map((e) => e.id + e.name)
        .join(),
      () => [
        ...events().map((e) =>
          btn(e.name, () => run({ type: 'event_open', id: e.id }, `${eul(e.name)} 열었다`), { 'data-ev': e.id }),
        ),
        btn('멈추기', () => run({ type: 'event_stop' }, '행사를 멈추고 오늘로 돌아왔다'), { id: 'quickstop' }),
      ],
    );
    document
      .querySelectorAll('[data-ev]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.ev === S.gm.event?.id));
    $('quickstop').disabled = !S.gm.event;
  }
  if (S.gm && $('gmlog')) {
    $('gmlog').replaceChildren(
      ...S.gm.log
        .slice(-15)
        .reverse()
        .map((x) => h('li', { class: x.ok ? '' : 'no' }, `${x.who} · ${x.what}`)),
    );
    $('snaps')?.replaceChildren(
      ...S.gm.snaps.map((s) =>
        h(
          'li',
          { class: 'row' },
          h('span', { style: 'flex:1' }, s.name),
          btn('이 마을로', () => run({ type: 'back', id: s.id }, `${s.name}(으)로 왔다`)),
        ),
      ),
    );
  }
  if ($('eventbox') && S.gm) {
    if (S.shownEvent && !events().some((e) => e.id === S.shownEvent)) S.shownEvent = events()[0]?.id ?? '';
    $('eventbox').replaceChildren(...eventPanel());
    const e = events().find((x) => x.id === S.shownEvent);
    if (S.kit)
      once('eventform', JSON.stringify(e ? [e.id, e.name, e.from, e.to, e.guest, e.gifts, e.more] : 'new'), eventForm);
  }
  if ($('newsbox') && S.gm) {
    $('newsbox').replaceChildren(...newsPanel());
    once('newsform', S.kit ? JSON.stringify(notices().find((n) => n.id === S.shownNews) ?? 'new') : 'none', newsForm);
  }
  if ($('livebar')) {
    $('livebar').hidden = !S.kit;
    $('livesave').disabled = $('liveclear').disabled = !S.gm?.live;
  }
  if (S.panel === 'gift' && S.tab === 'game') gift.place();
  drawMap();
  drawBelow();
}
