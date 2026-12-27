// 초안을 게임 저장소의 이슈로 만든다. 글의 칸은 게임의 .github/ISSUE_TEMPLATE/work.md를 따른다.
import { spawn } from 'node:child_process';
export function draftIssue({ repo, ref, commit, rows, diff, built = true }) {
  const names = [...new Set(rows.map((r) => r.name))],
    files = [...new Set(rows.map((r) => r.file))];
  const title = `[운영툴] ${names[0]}${names.length > 1 ? ` 외 ${names.length - 1}가지` : ''} 고치기`;
  const body = `[운영툴] 작업대에서 눈으로 보며 고친 값이다. 반영해 주기를 부탁한다.

**맡은 쪽**: 정해지지 않음 (게임 쪽에서 맡아 주기를 부탁)
**하는 일과 까닭**: 아래 값을 바꾼다.

| 값 | 자리 | 지금 | 바꿀 값 |
| --- | --- | --- | --- |
${rows.map((r) => `| ${r.name} | \`${r.id}\` | ${(r.show ?? [r.from, r.to]).join(' | ')} |`).join('\n')}

**기준 커밋**: \`${commit}\` (\`${ref}\`)
**바꿀 파일**: ${files.map((f) => `\`${f}\``).join(', ')}
**저장·친구 자료에 미치는 영향**: 없음 (적힌 값만 바꾼다)
**하지 않는 것**: 위에 적은 값 밖의 것
**합격 기준**: 아래 차이대로 바뀌고 \`npm run build\`와 \`npm test\`가 통과한다. ${built ? '운영툴은 이 값으로 게임을 지어 띄워 보았고' : '운영툴은 켜져 있는 시험 마을에 이 값을 넣어 보았고'}, 게임의 검사는 돌리지 않았다.
**상대에게 묻는 것**: 없음

\`\`\`diff
${diff}
\`\`\`

## 공지
없음
`;
  return { repo, title, body, labels: ['확인 부탁'] };
}
// gh의 로그인을 쓴다. 열쇠는 운영툴을 지나가지 않는다
export function sendIssue(issue, { run = ghApi } = {}) {
  if (!/^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]*$/.test(issue.repo)) throw new Error('저장소 이름이 이상하다');
  return run(
    ['api', '-X', 'POST', `repos/${issue.repo}/issues`, '--input', '-'],
    JSON.stringify({ title: issue.title, body: issue.body, labels: issue.labels }),
  );
}
function ghApi(args, input) {
  return new Promise((ok, no) => {
    const p = spawn('gh', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '',
      err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', () => no(new Error('gh를 실행할 수 없다')));
    p.on('close', (c) => {
      if (c) return no(new Error(`GitHub에 보내지 못했다: ${err.trim().slice(0, 300)}`));
      const r = JSON.parse(out);
      ok({ number: r.number, url: r.html_url });
    });
    p.stdin.end(input);
  });
}
