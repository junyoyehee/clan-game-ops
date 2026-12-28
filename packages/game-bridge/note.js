// 외치기와 플래카드. 게임의 연출을 그대로 부른다. 없는 판에서는 null이고, 그러면 작업대에 판이 나오지 않는다
const noteKit = () =>
  typeof showNote === 'function' && typeof noteLooks === 'function' && typeof NOTEFIT === 'object'
    ? { fit: { ...NOTEFIT }, looks: noteLooks().map(({ id, name }) => ({ id, name })) }
    : null;
GM.note = ({ note }) => {
  if (!noteKit()) deny('이 판의 게임에는 외치기와 플래카드가 아직 없다');
  const r = showNote(note);
  if (!r?.ok) deny((r?.bad ?? ['게임이 받지 않았다']).slice(0, 3).join(' / '));
};
