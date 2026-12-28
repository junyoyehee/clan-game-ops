import { build } from 'esbuild';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const out = new URL('../../apps/studio/vendor/', import.meta.url).pathname;
const r = await build({
  entryPoints: { blocknote: 'editor.jsx' },
  outdir: out,
  bundle: true,
  minify: true,
  format: 'esm',
  jsx: 'automatic',
  target: 'es2022',
  legalComments: 'none',
  metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  // 이모지의 이름은 한국어와 영어만 담는다
  plugins: [
    {
      name: 'ko-en',
      setup: (b) =>
        b.onLoad({ filter: /core[/\\]dist[/\\][a-z]+(-[a-z]+)?-[\w-]{8}\.js$/ }, ({ path }) =>
          /[/\\](ar|da|de|es|fa|fr|he|hr|is|it|ja|nl|no|pl|pt|ru|sk|tr|uk|uz|vi|zh|zh-tw)-[\w-]{8}\.js$/.test(path)
            ? { contents: 'export default {}' }
            : null,
        ),
    },
  ],
  loader: { '.woff2': 'empty', '.woff': 'empty' },
});
// 묶인 꾸러미마다 이름, 판, 라이선스 글을 적는다
const names = new Set(
  Object.keys(r.metafile.inputs).flatMap((f) => {
    const m = /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f);
    return m ? [m[0]] : [];
  }),
);
const texts = [...names].sort().map((d) => {
  const p = JSON.parse(readFileSync(d + 'package.json', 'utf8')),
    f = readdirSync(d).find((x) => /^licen[cs]e/i.test(x));
  const at = `https://www.npmjs.com/package/${p.name}/v/${p.version}`;
  return `${p.name} ${p.version} (${p.license})\n${at}\n\n${f ? readFileSync(d + f, 'utf8').trim() : '(라이선스 글이 꾸러미에 없다)'}`;
});
writeFileSync(
  out + 'LICENSES.txt',
  `blocknote.js와 blocknote.css에 묶인 것들이다. BlockNote(@blocknote/*)는 MPL-2.0이고 고치지 않고 썼다.\n원본 소스: https://github.com/TypeCellOS/BlockNote (판 0.59.0), 꾸러미마다의 주소는 아래에 있다. 묶는 방법: tools/blocknote\n\n` +
    texts.join('\n\n' + '-'.repeat(72) + '\n\n') +
    '\n',
);
console.log([...names].length, '개를 묶었다');
