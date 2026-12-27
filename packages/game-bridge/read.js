// 저장본 한 벌을 사람이 읽을 이름으로 푼다. 셈과 이름은 게임의 것을 쓴다. 켜져 있는 시험 마을은 건드리지 않는다.
// 이 게임이 모르는 칸이 있어도 멈추지 않는다: 묶음마다 따로 풀고, 못 푼 묶음은 이름만 적어 돌려준다.
const readSave = (raw) => {
  const s = structuredClone(raw),
    missed = [],
    part = (name, f, none = []) => {
      try {
        return f();
      } catch {
        missed.push(name);
        return none;
      }
    },
    year = (t) => `${Math.floor(t / 4) + 1}년 ${SEASONS[((t % 4) + 4) % 4]}`,
    who = (id) => (id == null ? null : (s.people.find((p) => p.id === id)?.name ?? '이름 없는 사람')),
    lore = (k) => KNOW.find((x) => x.id === k)?.name ?? k;
  return {
    when: part('때', () => year(s.turn), ''),
    count: part('사람 수', () => here(s).length, null),
    stock: part('살림', () =>
      [
        ...Object.entries(YARD.goods).map(([k, [name]]) => [k, name]),
        ['tonic', '탕약'],
        ['faith', '믿음'],
        ['bond', '결속'],
      ]
        .filter(([k]) => s[k] !== undefined)
        .map(([k, name]) => ({ name, value: s[k], most: CAPS[k]?.() ?? null })),
    ),
    town: part('건물', () => YARD.list.map((x) => ({ name: x.name, level: s.town?.[x.id]?.lv ?? 0, most: YARD.max }))),
    found: part('지식', () => openKnow(s).map((k) => ({ name: k.name, count: holders(s, k.id).length }))),
    folk: part('주민', () =>
      s.people.map((p) => ({
        id: p.id,
        name: p.name ?? '이름 없는 아기',
        age: age(s, p),
        sex: p.sex === 'F' ? '여' : p.sex === 'M' ? '남' : '',
        state: p.died != null ? `${year(p.died)}에 죽음${p.cause ? ` (${p.cause})` : ''}` : p.left ? '마을을 떠남' : '',
        ill: [p.sick && '아픔', p.hurt && '다침', p.wounded && '흉터', p.preg && '아기를 가짐'].filter(Boolean),
        kin: [
          ['어머니', who(p.mother)],
          ['아버지', who(p.father)],
          ['짝', who(p.spouse)],
        ].filter((x) => x[1]),
        lore: (p.skills ?? []).map(lore),
      })),
    ),
    log: part('기록', () => s.log.slice(-160).map((l) => ({ when: year(l.turn), text: String(l.text) }))),
    missed,
  };
};
