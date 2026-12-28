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
  calls: 'packages/calls/index.mjs',
  audience: 'packages/audience/index.mjs',
  maps: 'packages/maps/index.mjs',
  sheet: 'packages/schema/sheet.mjs',
  stats: 'packages/stats/index.mjs',
  practice: 'packages/stats/practice.mjs',
  versions: 'packages/versions/index.mjs',
};
const page = (list, type) => Object.fromEntries(list.map(([url, file]) => [url, [file, type]]));
// 묶어 둔 편집기(BlockNote). 만드는 법은 tools/blocknote. 「지식」을 열 때만 부른다
export const VENDOR = { 'blocknote.js': 'text/javascript; charset=utf-8', 'blocknote.css': 'text/css; charset=utf-8' };
export const PAGES = {
  ...Object.fromEntries(Object.entries(VENDOR).map(([f, t]) => [`/vendor/${f}`, [`apps/studio/vendor/${f}`, t]])),
  ...page([['/', 'apps/studio/index.html']], 'text/html; charset=utf-8'),
  '/icon.ico': ['installer/ops.ico', 'image/x-icon'],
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
