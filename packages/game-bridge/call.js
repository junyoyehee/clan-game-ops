// 급한 알림. 게임의 창을 그대로 띄운다. 시험 마을에서는 게임이 진짜로 새로 열지 않는다. 없는 판에서는 null이다
const callKit = () =>
  typeof showCall === 'function'
    ? { fit: typeof CALLFIT === 'object' && CALLFIT ? JSON.parse(JSON.stringify(CALLFIT)) : {} }
    : null;
GM.call = ({ call }) => {
  if (!callKit()) deny('이 판의 게임에는 급한 알림이 아직 없다');
  const r = showCall(call);
  if (!r?.ok) deny([r?.bad ?? '게임이 받지 않았다'].flat().slice(0, 3).join(' / '));
};
