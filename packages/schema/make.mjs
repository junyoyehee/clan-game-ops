// 게임 파일의 글에서 목록 하나를 만든다. 서버와 서버 없는 화면이 함께 쓴다
import { catalog } from './index.mjs';
import { inOrder, moreFiles, tuningRules, tuningValues } from './tuning.mjs';
import { skyValues } from './sky.mjs';
import { listNamed, readList } from '../game-data/index.mjs';
export function makeCatalog(
  { names, tuning, sky, events, more = {} },
  camera = { VALUES: [], RULES: [] },
  keep = () => true,
) {
  const weather = [...listNamed(tuning, 'WEATHER'), ...(sky ? listNamed(sky, 'SKYSKINS') : [])],
    values = [
      ...inOrder(
        [
          ...tuningValues(tuning, names),
          ...moreFiles(names).flatMap(([f, l]) => (more[f] ? tuningValues(more[f], names, f, l) : [])),
        ],
        names,
      ),
      ...(sky ? skyValues(sky, weather) : []),
    ].filter(keep);
  return {
    ...catalog([...camera.VALUES, ...values], [...camera.RULES, ...tuningRules(values, names)]),
    weather,
    events: events ? readList(events, 'EVENTS') : null,
  };
}
