// 작업대가 내보내는 파일의 목록. 서버(apps/server)와 서버 없는 페이지(apps/page)가 함께 쓴다
import { readdirSync } from 'node:fs';
const DIR = new URL('.', import.meta.url),
  names = (sub, end) =>
    readdirSync(new URL(sub, DIR))
      .filter((f) => f.endsWith(end))
      .sort();
export const UI = names('./', '.js');
export const CSS = names('./css/', '.css');
export const FONTS = names('./fonts/', '.woff2');
// 화면과 서버가 같은 규칙을 쓰도록 그대로 내주는 것
export const SHARED = {
  protocol: 'packages/protocol/index.mjs',
  agents: 'packages/protocol/agents.mjs',
  gm: 'packages/gm/index.mjs',
  events: 'packages/events/index.mjs',
  gifts: 'packages/gifts/index.mjs',
  notes: 'packages/notes/index.mjs',
  audience: 'packages/audience/index.mjs',
  maps: 'packages/maps/index.mjs',
  sheet: 'packages/schema/sheet.mjs',
};
const page = (list, type) => Object.fromEntries(list.map(([url, file]) => [url, [file, type]]));
export const PAGES = {
  ...page([['/', 'apps/studio/index.html']], 'text/html; charset=utf-8'),
  ...page(
    UI.map((f) => [`/ui/${f}`, `apps/studio/${f}`]),
    'text/javascript; charset=utf-8',
  ),
  ...page(
    Object.entries(SHARED).map(([k, f]) => [`/${k}.mjs`, f]),
    'text/javascript; charset=utf-8',
  ),
  ...page(
    CSS.map((f) => [`/css/${f}`, `apps/studio/css/${f}`]),
    'text/css; charset=utf-8',
  ),
  ...page(
    FONTS.map((f) => [`/fonts/${f}`, `apps/studio/fonts/${f}`]),
    'font/woff2',
  ),
};
