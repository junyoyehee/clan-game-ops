// 파일 대신 이 브라우저의 저장 칸을 쓴다. 칸이 없거나 좁으면 마을만 남기고, 그것도 안 되면 열려 있는 동안만 갖고 있는다
const box = new Map(),
  local = (f) => {
    try {
      return f(localStorage);
    } catch {
      return undefined;
    }
  };
const none = () => Object.assign(new Error('없다'), { code: 'ENOENT' });
export const mkdir = async () => {};
export const readFile = async (k) => {
  const t = box.get(k) ?? local((l) => l.getItem(k));
  if (t == null) throw none();
  return t;
};
export const writeFile = async (k, t) => {
  box.set(k, t);
};
export const rename = async (a, b) => {
  const t = box.get(a) ?? local((l) => l.getItem(a));
  box.delete(a);
  if (a !== b + '.new') {
    local((l) => l.removeItem(a));
    return;
  } // 옛 게임의 마을은 두지 않는다
  box.set(b, t);
  if (
    local((l) => {
      l.setItem(b, t);
      return true;
    })
  )
    return;
  const d = JSON.parse(t);
  local((l) => l.setItem(b, JSON.stringify({ ...d, past: [], next: [], snaps: [] })));
};
export const dirname = () => '';
