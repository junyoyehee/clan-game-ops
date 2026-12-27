// 고객 자료를 분석하려고 읽는 이음매. 읽기만 한다. 답, 보상, 제재, 계정 고치기는 독립된 고객센터의 일이라 여기에 없다.
// 진짜 자료는 서버가 정해진 뒤에 잇는다. 지금은 지어낸 자료만 있다. 고객 자료는 저장소, 이슈, 기록 파일에 남기지 않는다.
export const FAKE = [
  {
    id: 'fake-1',
    fake: true,
    name: '지어낸 이름 가',
    contact: 'made-up@example.com',
    topic: '버그',
    at: '2026-12-26',
    body: '지어낸 이름 가입니다. 배를 눌러도 떠나지 않아요. made-up@example.com 으로 알려 주세요.',
  },
  {
    id: 'fake-2',
    fake: true,
    name: '지어낸 이름 나',
    contact: '010-0000-0000',
    topic: '바람',
    at: '2026-12-26',
    body: '눈 오는 날이 더 많으면 좋겠어요. 010-0000-0000',
  },
];
export function openCustomers(source = async () => FAKE, { strict = true } = {}) {
  const hide = (r) => {
    let t = r.body;
    for (const x of [r.name, r.contact]) if (x) t = t.replaceAll(x, '[가림]');
    return t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[가림]').replace(/01\d[-. ]?\d{3,4}[-. ]?\d{4}/g, '[가림]');
  };
  return {
    forPerson: () => source(), // 자리에 앉은 사람은 원문을 본다
    // strict를 꺼도 지어낸 자료만 그대로 준다. 진짜 자료가 들어오면 저절로 다시 가린다
    // 에이전트에게는 이름과 연락처를 가린다. 대화 엔진은 바깥 회사로 글을 보내기 때문이다. 글 속의 다른 이름까지 다 거르지는 못한다
    forAgent: async () =>
      (await source()).map((r) => ({
        id: r.id,
        fake: !!r.fake,
        topic: r.topic,
        at: r.at,
        body: r.fake === true && !strict ? r.body : hide(r),
      })),
  };
}
