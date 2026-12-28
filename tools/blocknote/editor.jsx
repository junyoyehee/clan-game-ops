// 지식 메뉴의 편집기. 작업대는 openEditor 하나만 안다
import { BlockNoteSchema, defaultBlockSpecs } from '@blocknote/core';
import { ko } from '@blocknote/core/locales';
import { BlockNoteView } from '@blocknote/mantine';
import { useCreateBlockNote } from '@blocknote/react';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import '@blocknote/mantine/style.css';
// 영상, 소리, 파일은 뺀다. 이 화면은 바깥의 것을 부르지 않고 큰 파일을 담지 않는다
const { audio, video, file, ...blockSpecs } = defaultBlockSpecs,
  schema = BlockNoteSchema.create({ blockSpecs }),
  MAX = 3e6;
const uploadFile = (f) =>
  new Promise((ok, no) => {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type) || f.size > MAX) return no(new Error('그림은 3MB까지'));
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = no;
    r.readAsDataURL(f);
  });
function Page({ blocks, theme, change, ready }) {
  const editor = useCreateBlockNote({
    schema,
    dictionary: ko,
    uploadFile,
    initialContent: blocks?.length ? blocks : undefined,
  });
  useEffect(() => void ready(editor), [editor]);
  return <BlockNoteView editor={editor} theme={theme} onChange={() => change(editor.document)} />;
}
export function openEditor(el, { blocks, theme, change }) {
  const root = createRoot(el);
  let ed = null;
  const draw = (t) =>
    root.render(<Page blocks={blocks} theme={t} change={change} ready={(e) => (ed = e)} />);
  draw(theme);
  return {
    theme: draw,
    focus: () => ed?.focus(),
    markdown: () => ed?.blocksToMarkdownLossy(ed.document) ?? '',
    close: () => root.unmount(),
  };
}
