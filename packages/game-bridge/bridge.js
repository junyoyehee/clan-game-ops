// 운영툴이 띄운 게임에만 끼우는 다리. 게임과 같은 묶음 안에서 돌아 CAMERA, stage, prefs를 그대로 본다.
// 게임 저장소와 공개판에는 들어가지 않는다. 밑줄로 싸인 두 자리는 서버(inject.mjs)가 채운다.
(() => {
  const STUDIO = __STUDIO__;
  const { TAG, forGame } = __PROTOCOL__;
  const say = (type, more = {}) => parent.postMessage({ tag: TAG, type, ...more }, STUDIO);
  const mid = () => [innerWidth / 2, innerHeight / 2];
  function set(id, value) {
    const path = id.split('.').slice(1), last = path.pop();
    let box = CAMERA;
    for (const k of path) { if (!Object.hasOwn(box, k)) throw new Error('없는 값'); box = box[k]; }
    if (!Object.hasOwn(box, last) || typeof box[last] !== 'number') throw new Error('숫자 값이 아니다');
    box[last] = value;
    const kind = id.split('.')[1], turned = innerHeight > innerWidth ? 1 : 0;
    if (kind === 'bend') { prefs.bend = [...CAMERA.bend[turned]]; render(); }
    // 한계를 고칠 때는 그 한계까지 가서 보여 준다
    else if (kind === 'far') stage.zoomTo(0.01, ...mid());
    else if (kind === 'near') stage.zoomTo(99, ...mid());
    else if (kind === 'start') stage.zoomTo(stage.start, ...mid());
    else throw new Error('다시 지어야 보이는 값');
  }
  addEventListener('message', (e) => {
    if (e.origin !== STUDIO || e.source !== parent || !forGame(e.data)) return;
    const { id, value } = e.data;
    try { set(id, value); say('applied', { id, value, zoom: stage.zoom }); } catch (x) { say('failed', { id, why: String(x.message).slice(0, 200) }); }
  });
  addEventListener('error', (e) => say('error', { why: String(e.message).slice(0, 200) }));
  say('ready');
})();
