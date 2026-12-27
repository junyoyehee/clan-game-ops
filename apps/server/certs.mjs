// 이 컴퓨터가 믿는 인증서도 믿는다. 백신이나 회사망이 끼운 인증서 때문에 진짜 게임에 닿지 못하는 일을 막는다. 확인은 끄지 않는다
import tls from 'node:tls';
export function trustSystem() {
  if (!tls.setDefaultCACertificates || !tls.getCACertificates) return false; // Node 22.19보다 옛것
  try {
    const own = tls.getCACertificates('default'),
      more = tls.getCACertificates('system');
    tls.setDefaultCACertificates([...new Set([...own, ...more])]);
    return true;
  } catch (e) {
    console.error('이 컴퓨터의 인증서를 읽지 못했다:', e.message);
    return false;
  }
}
