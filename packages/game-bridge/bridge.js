// 운영툴이 띄운 게임에만 끼우는 다리. 게임과 같은 묶음 안에서 돌아 CAMERA, stage, prefs를 그대로 본다.
// 게임 저장소와 공개판에는 들어가지 않는다. 게임의 값은 켜져 있는 동안만 바꾼다. 밑줄로 싸인 자리는 서버(inject.mjs)가 채운다.
(() => {
  const STUDIO = __STUDIO__;
  const { TAG, forGame } = __PROTOCOL__;
  const say = (type, more = {}) => parent.postMessage({ tag: TAG, type, ...more }, STUDIO);
  const mid = () => [innerWidth / 2, innerHeight / 2];
  let later = 0;
  function set(id, value) {
    const [root, ...path] = id.split('.'),
      last = path.pop(),
      ROOTS = __ROOTS__; // 운영툴이 고치는 묶음만 들어 있다
    if (!Object.hasOwn(ROOTS, root)) throw new Error('없는 값');
    let box = ROOTS[root];
    for (const k of path) {
      if (!Object.hasOwn(box, k)) throw new Error('없는 값');
      box = box[k];
    }
    if (!Object.hasOwn(box, last) || typeof box[last] !== typeof value || typeof value === 'object')
      throw new Error('값의 갈래가 다르다');
    box[last] = value;
    if (root === 'SKY') {
      if (typeof skyTune === 'function') skyTune();
      else if (S && !busy && !visit) render();
      return;
    }
    if (root === 'DAYLIGHT') {
      lightBase[last] = value;
      if (last === 'star' && S && !busy && !visit) {
        redraw();
        render();
      }
      return;
    } // 나머지는 게임이 그릴 때마다 읽는다
    if (root !== 'CAMERA') {
      // 여러 값이 한꺼번에 와도 한 번만 그린다
      later ||= setTimeout(() => {
        later = 0;
        if (S && !busy && !visit) render();
      });
      return;
    } // 놀이나 마실 중이면 끝난 뒤의 화면부터 보인다
    const kind = id.split('.')[1],
      turned = innerHeight > innerWidth ? 1 : 0;
    if (kind === 'bend') {
      prefs.bend = [...CAMERA.bend[turned]];
      render();
    }
    // 한계를 고칠 때는 그 한계까지 가서 보여 준다
    else if (kind === 'far') stage.zoomTo(0.01, ...mid());
    else if (kind === 'near') stage.zoomTo(99, ...mid());
    else if (kind === 'start') stage.zoomTo(stage.start, ...mid());
    else throw new Error('다시 지어야 보이는 값');
  }
  __GM__;
  __GIFT__;
  __NOTE__;
  __CALL__;
  __MAP__;
  __READ__;
  // 게임을 누르고 있던 중에도 Ctrl+Z가 듣는다. 게임 안의 글 칸에서는 글자를 되돌린다
  addEventListener('keydown', (e) => {
    const z = e.code === 'KeyZ',
      y = e.code === 'KeyY' && !e.shiftKey;
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !(z || y) || e.isComposing) return;
    if (e.target.closest?.('input, textarea')) return;
    e.preventDefault();
    say('key', { redo: y || e.shiftKey });
  });
  // 사람이 게임에서 놀며 바뀐 것도 작업대가 알게 한다. 다시 열어도 놀던 자리에서 이어진다
  let keepT = 0;
  const store = save;
  save = (...a) => {
    store(...a);
    clearTimeout(keepT);
    keepT = setTimeout(() => {
      if (S && !visit) say('kept', { world: world(), look: look() });
    }, 400);
  };
  addEventListener('message', (e) => {
    if (e.origin !== STUDIO || e.source !== parent || !forGame(e.data)) return;
    const { id, value, n } = e.data;
    if (e.data.type === 'mapping') {
      setMapping(e.data.on, e.data.tool);
      return;
    }
    // 이용자의 마을을 읽기만 한다. 답은 작업대의 화면에만 가고 시험 마을에는 닿지 않는다
    if (e.data.type === 'read') {
      try {
        say('told', { n, sheet: readSave(e.data.save) });
      } catch (x) {
        say('told', { n, sheet: null });
      }
      return;
    }
    if (e.data.type !== 'set') {
      try {
        say('did', { n, ...(e.data.type === 'gm' ? gm(e.data.cmd) : load(e.data.world)) });
      } catch (x) {
        say('no', { n, why: String(x.message).slice(0, 200) });
      }
      return;
    }
    try {
      set(id, value);
      say('applied', { id, value, zoom: stage.zoom });
    } catch (x) {
      say('failed', { id, why: String(x.message).slice(0, 200) });
    }
  });
  addEventListener('error', (e) => say('error', { why: String(e.message).slice(0, 200) }));
  if (live) {
    const doc = live;
    live = null;
    try {
      putLive(doc);
      hush();
    } catch (x) {
      say('error', { why: String(x.message).slice(0, 200) });
    }
  }
  if (map) {
    const d = map;
    map = null;
    try {
      putMap(d);
    } catch (x) {
      say('error', { why: String(x.message).slice(0, 200) });
    }
  }
  if (wx || clock.off || live || map) {
    redraw();
    render();
  }
  // 공지에 쓸 수 있는 그림과 갈 곳. 게임이 가진 것만 고르게 한다
  say('ready', {
    look: look(),
    kit: canLive ? { arts: newsArts, icons: ICONS, tabs: LIVETABS } : null,
    gifts: giftKit(),
    notes: noteKit(),
    calls: callKit(),
    homes: homeKit(),
    maps: kit7,
  });
})();
