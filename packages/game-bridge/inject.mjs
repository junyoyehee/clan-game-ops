import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8'),
  bridge = read('./bridge.js'),
  gm = read('./gm.js'),
  gift = read('./gift.js'),
  map = read('./map.js'),
  note = read('./note.js'),
  call = read('./call.js'),
  reader = read('./read.js'),
  protocol = readFileSync(new URL('../protocol/index.mjs', import.meta.url), 'utf8');
const END = '\n}\n</script></body></html>',
  safe = (x) =>
    JSON.stringify(x)
      .replace(/</g, '\\u003c')
      .replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
// 지어진 게임 한 장에 모래밭 부족과 다리를 끼운다. 파일은 고치지 않고 내보내는 글에만 끼운다.
export function inject(
  html,
  { studio, world: { save, off = 0, wx = null, live = null, map: land = null }, roots = ['CAMERA'] },
) {
  const cut = html.trimEnd();
  if (!cut.endsWith(END) || !cut.includes('<head>')) throw new Error('게임의 끝 모양이 바뀌어 다리를 끼울 수 없다');
  const words = `(() => { ${protocol.replace(/^export /gm, '')}\nreturn { TAG, forGame }; })()`;
  // 게임이 읽는 시계. 진짜 시계에 차이만 더하므로 바꾼 날에도 시간은 흐른다
  const tick = `(()=>{const Real=Date,c=globalThis.opsClock={Real,off:${+off},wx:${safe(wx)},live:${safe(live)},map:${safe(land)}};globalThis.Date=new Proxy(Real,{construct:(T,a)=>a.length?new T(...a):new T(T.now()+c.off),apply:(T)=>String(new T(T.now()+c.off)),get:(T,k)=>k==='now'?()=>T.now()+c.off:T[k]});})();`;
  const seed = `<script>${tick}localStorage.clear();localStorage.setItem('tribe-god-v2',${safe(JSON.stringify(save))});localStorage.setItem('tribe-god-news','{"shown":9999,"read":9999}');</script>`;
  const code = bridge
    .replace('__GM__', () => gm)
    .replace('__GIFT__', () => gift)
    .replace('__MAP__', () => map)
    .replace('__NOTE__', () => note)
    .replace('__CALL__', () => call)
    .replace('__READ__', () => reader)
    .replace('__STUDIO__', () => safe(studio))
    .replace('__PROTOCOL__', () => words)
    .replace('__ROOTS__', () => {
      if (roots.some((r) => !/^[A-Z][A-Z0-9_]*$/.test(r))) throw new Error('이상한 묶음 이름');
      return `{ ${roots.join(', ')} }`;
    });
  return cut.slice(0, -END.length).replace('<head>', () => `<head>${seed}`) + `\n${code}${END}`;
}
