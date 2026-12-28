// 진짜 게임에 잇는 차례. 이어지는 것을 본 뒤에만 열쇠를 저장할지 고르게 한다
import { openService } from '../../packages/service/index.mjs';
/** 읽기만 해서 이어졌는지 본다. 아무것도 보내지 않는다 */
export async function look(service) {
  const { why } = service.state();
  if (why) return { ok: false, text: why };
  try {
    const { named } = await service.open();
    return { ok: true, text: named ? '이어졌다. 선물을 보낼 수 있다' : '이어졌다. 이름 등록이 끝난 뒤에 보낼 수 있다' };
  } catch (e) {
    return { ok: false, text: e.message };
  }
}
/**
 * env: 환경 변수로 받은 주소와 열쇠, url: 지난번에 이어진 주소, renew: 저장한 열쇠를 두고 새로 묻는다
 * 돌려주는 것: { service, url, saved } (saved: 저장한 열쇠를 쓰는가)
 */
export async function connect({
  env = {},
  url = '',
  renew = false,
  vault,
  ask,
  hidden,
  say,
  tty = true,
  open = openService,
}) {
  const none = () => (say('    시험 마을만 쓴다'), { service: open(), url: '', saved: false });
  let at = env.url || url,
    key = env.key || '',
    from = key ? 'env' : '';
  for (;;) {
    if (!at) {
      at = (await ask('진짜 게임의 주소 (시험 마을만 쓰려면 그냥 Enter): ')).trim();
      if (!at) return none();
    }
    if (!key && !renew && vault.on)
      try {
        if ((key = vault.read(at))) {
          from = 'vault';
          say('    저장한 열쇠를 쓴다');
        }
      } catch (e) {
        say(`    ${e.message}`);
      }
    if (!key) {
      key = (await hidden('열쇠를 붙여 넣고 Enter (시험 마을만 쓰려면 그냥 Enter): ')).trim();
      if (!key) return none();
      from = 'typed';
    }
    const service = open({ url: at, key }),
      x = await look(service);
    say('    ' + x.text);
    if (x.ok) {
      let saved = from === 'vault';
      if (from === 'typed' && vault.on) {
        say('열쇠를 어떻게 할까요?');
        say(
          '    1: 이 컴퓨터에 저장 (다음부터 묻지 않는다. 이 윈도우 계정에 앉은 사람은 누구나 진짜 게임에 선물을 보낼 수 있다)',
        );
        say('    2: 이번만 쓰기 (켤 때마다 넣는다)');
        let a;
        do a = (await ask('    1 또는 2: ')).trim();
        while (tty && a !== '1' && a !== '2');
        try {
          if (a === '1') {
            vault.save(at, key);
            saved = true;
            say('    저장했다');
          } else if (renew) {
            vault.drop();
            say('    저장하지 않는다. 전에 저장한 열쇠도 지웠다');
          }
        } catch (e) {
          say(`    ${e.message}. 이번만 쓴다`);
        }
      }
      return { service, url: at, saved };
    }
    if (!tty) return none();
    const a = (await ask('    Enter: 다시 해 보기, 1: 열쇠 다시 넣기, 2: 주소부터 다시, 3: 시험 마을만 쓰기 ')).trim();
    if (a === '3') return none();
    if (a === '1' || a === '2') {
      key = '';
      renew = a === '1' || renew;
      if (a === '2') at = '';
    }
  }
}
