// 한마디: 주민이 함께 외치는 말과, 글씨를 새긴 플래카드. 글자 수와 모습은 게임이 준다(kit)
export const KINDS = {
  shout: { name: '함께 외치기', say: '주민 모두가 같은 때에 외친다', hint: '새해 복 많이 받아라!' },
  banner: { name: '플래카드', say: '적은 글씨를 새긴 플래카드가 마을에 온다', hint: '솔방울 부족 만세' },
};
/** 보낼 수 없는 까닭. 보낼 수 있으면 null */
export function refuseNote(note, kit) {
  if (!kit) return '이 판의 게임에는 외치기와 플래카드가 아직 없다';
  const { kind, text, look } = note ?? {},
    most = kit.fit?.[kind];
  if (!Object.hasOwn(KINDS, kind ?? '') || !Number.isInteger(most)) return '함께 외치기와 플래카드 가운데 고른다';
  if (typeof text !== 'string' || !text.trim()) return '글을 적는다';
  if (text.trim().length > most) return `${most}자까지다. 띄어쓰기도 센다`;
  if (/[\u0000-\u001f<>]/.test(text)) return '글에 <, >와 줄바꿈은 쓸 수 없다';
  if (kind === 'banner' ? !kit.looks.some((x) => x.id === look) : look != null) return '플래카드의 모습을 고른다';
  return null;
}
export const sayNote = (n) => `${KINDS[n.kind].name}: ${n.text.trim()}`;
