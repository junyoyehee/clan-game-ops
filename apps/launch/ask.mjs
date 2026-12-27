// 창에서 묻기. 열쇠는 별표로만 보인다
import { createInterface } from 'node:readline/promises';
export async function askLine(q) {
  if (!process.stdin.isTTY) return '';
  const r = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await r.question(q);
  } finally {
    r.close();
  }
}
/** 글자를 모은다. 다 되면 true, 그만두면 null */
export function typed(text, d) {
  // 붙여 넣기의 앞뒤 표시와 화살표 같은 단추는 버린다
  for (const ch of d.replace(/\x1b\[[0-9;]*[A-Za-z~]/g, '')) {
    if (ch === '\r' || ch === '\n') return { text, done: true };
    if (ch === '\x03') return { text: '', done: null };
    if (ch === '\x7f' || ch === '\b') text = text.slice(0, -1);
    else if (ch >= ' ') text += ch;
  }
  return { text, done: false };
}
export function askHidden(q, { input = process.stdin, output = process.stdout } = {}) {
  if (!input.isTTY) return Promise.resolve('');
  return new Promise((ok) => {
    let text = '';
    output.write(q);
    input.setRawMode(true);
    input.setEncoding('utf8');
    input.resume();
    const on = (d) => {
      const was = text.length,
        x = typed(text, d);
      text = x.text;
      if (x.done === false) {
        if (text.length > was) output.write('*'.repeat(text.length - was));
        else output.write('\b \b'.repeat(was - text.length));
        return;
      }
      input.off('data', on);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      if (x.done === null) process.exit(0);
      ok(text);
    };
    input.on('data', on);
  });
}
