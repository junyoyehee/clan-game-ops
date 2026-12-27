import { readFileSync } from 'node:fs';
const bridge = readFileSync(new URL('./bridge.js', import.meta.url), 'utf8'), protocol = readFileSync(new URL('../protocol/index.mjs', import.meta.url), 'utf8');
const END = '\n}\n</script></body></html>', safe = (x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
// 지어진 게임 한 장에 모래밭 부족과 다리를 끼운다. 파일은 고치지 않고 내보내는 글에만 끼운다.
export function inject(html, { studio, save }) {
  const cut = html.trimEnd();
  if (!cut.endsWith(END) || !cut.includes('<head>')) throw new Error('게임의 끝 모양이 바뀌어 다리를 끼울 수 없다');
  const words = `(() => { ${protocol.replace(/^export /gm, '')}\nreturn { TAG, forGame }; })()`;
  const seed = `<script>localStorage.clear();localStorage.setItem('tribe-god-v2',${safe(JSON.stringify(save))});localStorage.setItem('tribe-god-news','{"shown":9999,"read":9999}');</script>`;
  const code = bridge.replace('__STUDIO__', () => safe(studio)).replace('__PROTOCOL__', () => words);
  return cut.slice(0, -END.length).replace('<head>', () => `<head>${seed}`) + `\n${code}${END}`;
}
