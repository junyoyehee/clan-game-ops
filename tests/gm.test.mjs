import { refuseNote } from '../packages/notes/index.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { COMMANDS, refuseGm, sayGm } from '../packages/gm/index.mjs';
import { changeLive, judge, OLD, planOf, sayBad } from '../packages/events/index.mjs';
import { openCustomers } from '../packages/customers/index.mjs';
import { openGm } from '../apps/server/gm.mjs';
import { openTeam } from '../apps/server/team.mjs';
import { findCodex } from '../packages/agents/codex.mjs';
import { claudeOptions, findClaude, openClaude, sayError } from '../packages/agents/claude.mjs';
import { codexThread, openCodex } from '../packages/agents/codex.mjs';
import { first, homeOf, openSettings } from '../packages/agents/settings.mjs';
import { isEvent, stateOf } from '../packages/protocol/agents.mjs';
const tmp = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'gm-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
};
// 게임을 흉내 내는 자리. 진짜 게임은 test:ui가 본다
const world = (food = 1) => ({ save: { v: 2, people: [], food, savedAt: Date.now() }, off: 0, wx: null }),
  LOOK = { year: 1, saw: { tree: true, guest: 'santa' } };
async function fake(t, more = {}) {
  const path = join(tmp(t), 'v.json');
  let now = world(),
    heard = [];
  const gm = await openGm(() => world(), 'c1', path, {
    wait: 200,
    now: () => new Date(2026, 11, 27, 12),
    send: (m) => {
      heard.push(m);
      if (more.off) return false;
      if (more.dumb) return true;
      const before = now;
      if (m.type === 'load') now = m.world;
      else if (m.cmd.type === 'give') now = { ...world(now.save.food + m.cmd.n), live: now.live };
      else if (m.cmd.type === 'live') now = { ...now, live: m.cmd.data };
      else if (m.cmd.type === 'step') {
        queueMicrotask(() => gm.heard({ type: 'no', n: m.n, why: '카드가 있다' }));
        return true;
      }
      queueMicrotask(() => gm.heard({ type: 'did', n: m.n, before, after: now, look: LOOK }));
      return true;
    },
  });
  return { gm, heard, path };
}
test('GM 명령은 정해 둔 것만 받는다', () => {
  for (const c of [
    { type: 'weather', to: 'snow' },
    { type: 'date', day: '2026-12-24' },
    { type: 'beast', kind: 'tiger', n: 3 },
    { type: 'clear' },
  ]) {
    assert.equal(refuseGm(c), null);
    assert.ok(sayGm(c));
  }
  for (const c of [
    null,
    {},
    { type: 'toString' },
    { type: 'balance', to: 1 },
    { type: 'weather', to: 'night' },
    { type: 'date', day: '2026-02-30' },
    { type: 'beast', kind: 'tiger', n: 99 },
    { type: 'beast', kind: 'tiger' },
    { type: 'clear', x: 1 },
    { type: 'give', what: 'people', n: 1 },
    { type: 'era', to: 1.5 },
  ])
    assert.ok(refuseGm(c), JSON.stringify(c));
  assert.ok(!Object.keys(COMMANDS).some((k) => /tuning|balance|deploy/.test(k)));
});
test('되돌리기, 다시 하기, 찍어 둔 마을', async (t) => {
  const { gm, path } = await fake(t),
    food = () => gm.world().save.food;
  await gm.run({ type: 'give', what: 'food', n: 10 });
  await gm.run({ type: 'snap', name: '열' });
  await gm.run({ type: 'give', what: 'food', n: 5 }, '행사·맵');
  assert.equal(food(), 16);
  await gm.run({ type: 'undo' });
  assert.equal(food(), 11);
  await gm.run({ type: 'undo' });
  assert.equal(food(), 1);
  await assert.rejects(gm.run({ type: 'undo' }), /없다/);
  await gm.run({ type: 'redo' });
  await gm.run({ type: 'redo' });
  assert.equal(food(), 16);
  await gm.run({ type: 'back', id: gm.state().snaps[0].id });
  assert.equal(food(), 11);
  await gm.run({ type: 'undo' });
  assert.equal(food(), 16);
  assert.ok(gm.state().log.some((x) => x.who === '행사·맵'));
  await gm.idle();
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).world.save.food, 16);
});
test('게임이 거절하거나 답이 없으면 마을과 기록을 그대로 둔다', async (t) => {
  const a = await fake(t);
  await assert.rejects(a.gm.run({ type: 'step' }), /카드/);
  assert.equal(a.gm.state().canUndo, null);
  assert.equal(a.gm.state().log.at(-1).ok, false);
  await a.gm.run({ type: 'give', what: 'food', n: 1 });
  await assert.rejects((await fake(t, { off: true })).gm.run({ type: 'clear' }), /열려 있지/);
  await assert.rejects((await fake(t, { dumb: true })).gm.run({ type: 'clear' }), /답하지/);
});
test('행사는 열고, 때를 옮기고, 멈추고, 되돌릴 수 있다', async (t) => {
  const { gm, heard } = await fake(t);
  await assert.rejects(gm.run({ type: 'event_step', step: 'last' }), /어느 행사/);
  await assert.rejects(gm.run({ type: 'event_open', id: 'halloween' }), /없는 행사/);
  let s = await gm.run({ type: 'event_open', id: 'yule' });
  assert.equal(heard.at(-1).cmd.day, '2026-12-18');
  assert.equal(s.event.checks.start.ok, true);
  s = await gm.run({ type: 'event_step', step: 'after' });
  assert.equal(s.event.checks.after.ok, false);
  assert.equal(s.log.at(-1).ok, false);
  s = await gm.run({ type: 'event_step', id: 'dawn', step: 'middle' });
  assert.deepEqual([s.event.id, s.event.step], ['dawn', 'middle']);
  s = await gm.run({ type: 'undo' });
  assert.equal(s.event.id, 'yule');
  s = await gm.run({ type: 'event_stop' });
  assert.equal(s.event, null);
  s = await gm.run({ type: 'undo' });
  assert.equal(s.event.step, 'after');
  assert.equal(judge(planOf(OLD, new Date(2026, 11, 27))[0].steps[1], LOOK.saw, false).ok, false); // 저장이 바뀌었으면 보상이 새어 들어온 것이다
});
test('고객 자료는 에이전트에게 가려서 준다', async () => {
  const c = openCustomers(),
    t = JSON.stringify(await c.forAgent());
  assert.ok(!/@|010-|지어낸 이름/.test(t));
  assert.ok((await c.forPerson())[0].name);
  const real = { id: 'r', name: '시험', contact: '', topic: '', at: '', body: '시험 a@b.co' },
    off = await openCustomers(async () => [real, { ...real, fake: true }], { strict: false }).forAgent();
  assert.ok(!off[0].body.includes('@'));
  assert.ok(off[1].body.includes('@'));
  assert.deepEqual(Object.keys(c).sort(), ['forAgent', 'forPerson']);
});
test('담당은 부탁하는 동안만, 자기 도구만 쓴다', async (t) => {
  const { gm } = await fake(t),
    told = [],
    calls = [];
  let team, key;
  const engine = {
    ask: async (o) => {
      key = o.key;
      const mcp = (method, params, id = 1) => team.mcp(`Bearer ${o.key}`, { jsonrpc: '2.0', id, method, params });
      calls.push(
        await mcp('initialize', {}),
        await mcp('tools/list'),
        await mcp('tools/call', { name: 'gm_give', arguments: { what: 'food', n: 7 } }),
        await mcp('tools/call', { name: 'gm_give', arguments: { what: 'food', n: 7, type: 'fresh' } }),
        await mcp('tools/call', { name: 'read_customers', arguments: {} }),
      );
      o.onText('했다');
      return { session: 's1' };
    },
  };
  team = openTeam({
    engine,
    gm,
    customers: openCustomers(),
    tell: (k, x) => told.push([k, x]),
    url: () => 'http://x/mcp',
  });
  const { done } = await team.say({ to: 'event', text: '먹을거리 넣어 줘' });
  await assert.rejects(team.say({ to: 'lead', text: '또' }), /하는 중/);
  await done;
  const names = calls[1].body.result.tools.map((x) => x.name);
  assert.ok(names.includes('gm_weather') && names.includes('event_open') && !names.includes('read_customers'));
  assert.equal(gm.world().save.food, 8);
  assert.equal(calls[2].body.result.isError, false);
  assert.equal(calls[4].body.result.isError, true);
  assert.equal(calls[3].body.result.isError, true);
  assert.equal(gm.state().log.at(-1).who, '행사·맵');
  assert.equal((await team.mcp(`Bearer ${key}`, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401);
  assert.equal(team.state().events.at(-1).type, 'finished');
  assert.equal(team.state().chat.at(-1).text, '했다');
});
test('엔진은 원래 도구 없이, 열쇠와 환경을 넘기지 않고 켠다', async (t) => {
  const d = tmp(t),
    saw = [],
    env = { PATH: process.env.PATH, HOME: d, ANTHROPIC_API_KEY: 'x', GH_TOKEN: 'y', OPS_KEY: 'z' },
    sdk = async () => ({
      query: (q) => {
        saw.push(q);
        return (async function* () {
          yield { type: 'system', subtype: 'init', session_id: 's9' };
          yield {
            type: 'stream_event',
            event: { type: 'content_block_delta', delta: { type: 'text_delta', text: '안' } },
          };
          yield { type: 'assistant', message: { content: [{ type: 'text', text: '안녕' }] } };
          yield q.prompt.includes('실패')
            ? { type: 'result', is_error: true, result: 'Not logged in' }
            : { type: 'result', is_error: false, session_id: 's9', usage: { input_tokens: 3, output_tokens: 2 } };
        })();
      },
    }),
    e = openClaude({ command: 'claude', dir: join(d, 'run'), env, sdk }),
    got = [],
    live = [],
    o = {
      system: 'S',
      tools: ['look'],
      url: 'http://127.0.0.1:1/mcp',
      key: 'abcdef0123456789',
      onText: (x) => got.push(x),
      onLive: (x) => live.push(x.type),
    };
  assert.deepEqual(await e.ask({ ...o, text: '--help 부탁', home: join(d, 'home'), model: 'sonnet' }), {
    session: 's9',
  });
  assert.deepEqual([got, live], [['안녕'], ['delta', 'usage']]);
  const x = saw[0].options;
  assert.deepEqual([x.tools, x.settingSources, x.permissionMode, x.strictMcpConfig], [[], [], 'dontAsk', true]);
  assert.deepEqual([x.allowedTools, x.model], [['mcp__ops__look'], 'sonnet']);
  assert.ok(!['ANTHROPIC_API_KEY', 'GH_TOKEN', 'OPS_KEY'].some((k) => k in x.env));
  assert.equal(x.env.CLAUDE_CONFIG_DIR, join(d, 'home'));
  assert.ok(!JSON.stringify(x.mcpServers).includes(o.key)); // 열쇠는 명령줄에 나가는 곳에 두지 않는다
  await assert.rejects(e.ask({ ...o, text: '실패' }), /로그인/);
  assert.equal(await openClaude({ command: join(d, 'none'), dir: join(d, 'run') }).installed(), null);
  assert.equal(claudeOptions({ ...o, resume: 's9' }).resume, 's9');
  const c = codexThread({ ...o, cwd: d, others: ['mine', 'ops'] });
  assert.deepEqual([c.sandbox, c.approvalPolicy, c.config['features.shell_tool']], ['read-only', 'never', false]);
  assert.deepEqual(c.config.mcp_servers.mine, { enabled: false });
  assert.deepEqual(c.config.mcp_servers.ops.enabled_tools, ['look']);
  assert.deepEqual(await openCodex({ command: join(d, 'none'), dir: join(d, 'run') }).look(null), {
    version: null,
    login: null,
    models: [],
  });
});
test('담당끼리 일을 맡기고 답을 받는다', async (t) => {
  const { gm } = await fake(t),
    settings = first(),
    seen = [];
  let team;
  const mcp = (o, name, args) =>
    team.mcp(`Bearer ${o.key}`, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const ask = (engine) => async (o) => {
    seen.push([engine, o.home, o.text]);
    if (o.text === '눈 오게 해 줘') {
      const x = await mcp(o, 'hand_over', { to: 'event', task: '눈을 내린다' });
      assert.ok(x.wait); // 오래 걸리는 일이라 약속으로 돌려준다
      const r = (await x.wait).body.result;
      o.onText(`받았다: ${r.content[0].text}`);
    } else {
      const no = (await (await mcp(o, 'hand_over', { to: 'lead', task: '되맡긴다' })).wait).body.result;
      assert.ok(no.isError && /맡긴 쪽/.test(no.content[0].text));
      await mcp(o, 'gm_weather', { to: 'snow' });
      o.onText('눈이 온다');
    }
    return { session: engine };
  };
  settings.team[1].engine = 'codex';
  settings.codex = { home: 'own', dir: '' };
  const told = [];
  team = openTeam({
    engines: { claude: { ask: ask('claude') }, codex: { ask: ask('codex') } },
    settings: () => settings,
    homes: (k) => homeOf(settings, k, '/w'),
    gm,
    customers: openCustomers(),
    tell: (k) => told.push(k),
    url: () => 'http://x/mcp',
  });
  await (
    await team.say({ to: 'lead', text: '눈 오게 해 줘' })
  ).done;
  assert.deepEqual(
    seen.map((x) => x[0]),
    ['claude', 'codex'],
  );
  assert.equal(seen[0][1], null);
  assert.ok(seen[1][1].endsWith(join('home', 'codex')));
  const { chat, events } = team.state();
  assert.equal(chat.at(-1).text, '받았다: 눈이 온다');
  assert.ok(events.every(isEvent), JSON.stringify(events.find((e) => !isEvent(e))));
  assert.ok(events.some((e) => e.type === 'handed' && e.to === 'event'));
  assert.deepEqual([stateOf(events).event.state, stateOf(events).event.steps], ['done', 2]);
});
test('운영팀의 설정은 홈 폴더와 팀을 살피고 적어 둔다', async (t) => {
  const d = tmp(t),
    root = join(d, 'ops'),
    where = { root, work: join(root, 'workspace') },
    file = join(where.work, 'agents.json'),
    s = await openSettings(file, where),
    x = (more) => ({ ...first(), ...more });
  assert.equal(s.home('claude'), null);
  assert.equal(await s.set(x({ claude: { home: 'own', dir: join(d, 'c') }, codex: { home: 'own', dir: '' } })), null);
  assert.deepEqual([s.home('claude'), s.home('codex')], [join(d, 'c'), join(where.work, 'home', 'codex')]);
  assert.equal((await openSettings(file, where)).home('claude'), join(d, 'c'));
  for (const [bad, why] of [
    [{ claude: { home: 'own', dir: 'c' } }, /드라이브부터/],
    [{ claude: { home: 'own', dir: join(root, 'docs') } }, /운영툴 폴더 안/],
    [{ claude: { home: 'own', dir: join(d, 'c') }, codex: { home: 'own', dir: join(d, 'c') } }, /따로 고른다/],
    [{ team: [] }, /하나에서/],
    [{ team: first().team.slice(1) }, /팀장/],
    [{ team: [...first().team, { ...first().team[1] }] }, /둘/],
    [{ team: [{ ...first().team[0], tools: ['bash'] }] }, /도구/],
    [{ key: 'x' }, /모르는 칸/],
  ])
    assert.match(await s.set(x(bad)), why);
  writeFileSync(file, '{');
  assert.equal((await openSettings(file, where)).get().engine, 'claude');
});

test('윈도우에서 Claude Code를 찾는다', () => {
  const look = (files, more = {}) =>
    findClaude('claude', {
      platform: 'win32',
      env: { USERPROFILE: 'C:\\U', PATH: 'C:\\a;C:\\npm' },
      has: (f) => f in files,
      read: (f) => files[f],
      ...more,
    });
  assert.deepEqual(look({ 'C:\\U\\.local\\bin\\claude.exe': '' }), ['C:\\U\\.local\\bin\\claude.exe']);
  assert.deepEqual(look({}), ['claude']);
  assert.deepEqual(look({}, { platform: 'linux' }), ['claude']);
  assert.deepEqual(
    look({
      'C:\\npm\\claude.cmd': '@ECHO off\r\n"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*',
    }),
    ['C:\\npm\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe'],
  );
  assert.deepEqual(
    look({
      'C:\\npm\\claude.cmd':
        'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\x\\cli.js" %*',
    }),
    [process.execPath, 'C:\\npm\\node_modules\\x\\cli.js'],
  );
  assert.match(sayError('Not logged in · Please run /login'), /로그인해야/);
  assert.equal(sayError('다른 까닭'), '다른 까닭');
});
test('행사의 날짜와 때는 게임의 목록에서 나온다', () => {
  const at = (l, ...d) => planOf(l, new Date(...d, 12)),
    [yule, dawn] = at(OLD, 2026, 11, 27);
  assert.deepEqual(
    [yule.start, yule.end, dawn.start, dawn.end],
    ['2026-12-18', '2026-12-31', '2026-12-26', '2027-01-10'],
  );
  assert.equal(at(OLD, 2027, 0, 5)[1].start, '2026-12-26');
  assert.equal(at(OLD, 2027, 0, 5)[0].start, '2027-12-18');
  assert.deepEqual(
    yule.steps.map((s) => [s.want.tree, s.want.guest]),
    [
      [false, null],
      [true, 'santa'],
      [true, 'santa'],
      [true, 'lamb'],
      [false, 'lamb'],
    ],
  );
  const one = at([{ id: 'a', name: '하루', from: [3, 1], to: [3, 1] }], 2027, 0, 1)[0];
  assert.deepEqual(
    one.steps.map((s) => s.day),
    ['2027-02-28', '2027-03-01', '2027-03-02'],
  );
  assert.equal(judge(one.steps[1], { tree: false, guest: null, open: [] }, true, 'a').ok, false);
  assert.equal(judge(one.steps[1], { tree: false, guest: null, open: ['a'] }, true, 'a').ok, true);
});
test('고친 자료: 넣고, 고치고, 빼고, 게임에 적힌 대로', () => {
  let d = changeLive(
    null,
    { type: 'event_save', event: { id: 'spring', name: ' 봄맞이 ', from: [3, 1], to: [3, 9], guest: 'none' } },
    OLD,
  );
  assert.deepEqual(d.events.at(-1), { id: 'spring', name: '봄맞이', from: [3, 1], to: [3, 9] });
  assert.equal(d.events.length, 3);
  assert.equal(d.news, undefined);
  assert.equal(OLD.length, 2);
  d = changeLive(d, { type: 'event_save', event: { ...OLD[0], to: [12, 30] } }, OLD);
  assert.equal(d.events[0].to[1], 30);
  assert.deepEqual(d.events[0].rest, [48, 35]);
  assert.equal(d.events.length, 3);
  d = changeLive(d, { type: 'event_drop', id: 'yule' }, OLD);
  assert.equal(d.events.length, 2);
  assert.throws(() => changeLive(d, { type: 'event_drop', id: 'yule' }, OLD), /없는/);
  d = changeLive(
    d,
    {
      type: 'news_save',
      news: {
        id: 0,
        day: '2027-01-02',
        until: '',
        name: '인사',
        say: '반갑다',
        art: 'folk',
        list: [
          { icon: 'star', text: '하나', go: 'people' },
          { icon: 'star', text: '둘', go: '' },
        ],
      },
    },
    OLD,
  );
  assert.deepEqual(d.news, [
    {
      id: 1,
      day: '2027-01-02',
      name: '인사',
      say: '반갑다',
      art: 'folk',
      list: [
        ['star', '하나', 'tab:people'],
        ['star', '둘'],
      ],
    },
  ]);
  assert.equal(sayBad('news[0].list[1]: 길다', d), '공지「인사」 2째 줄: 길다');
  assert.equal(changeLive(d, { type: 'live_clear' }, OLD), null);
  for (const doc of [null, [], 'x', { a: 'x'.repeat(41000) }])
    assert.throws(() => changeLive(d, { type: 'live_open', doc }, OLD));
  for (const x of [{ type: 'event_save' }, { type: 'news_save', news: [] }]) assert.throws(() => changeLive(d, x, OLD));
});
test('고칠 때도 되돌릴 때도 번호가 오르고, 처음 마을로 가도 고친 행사는 남는다', async (t) => {
  const { gm } = await fake(t),
    ev = { type: 'event_save', event: { id: 'spring', name: '봄맞이', from: [3, 1], to: [3, 9] } },
    n = () => gm.state();
  assert.equal(n().live, null);
  await gm.run(ev);
  assert.equal(n().live.rev, 1);
  assert.equal(n().events.length, 3);
  await gm.run({ type: 'undo' });
  assert.equal(n().live, null);
  await gm.run({ type: 'redo' });
  assert.equal(n().live.rev, 3);
  await gm.run({ type: 'give', what: 'food', n: 1 });
  assert.equal(n().live.rev, 3);
  await gm.run({ type: 'fresh' });
  assert.equal(n().events.length, 3);
  assert.equal(n().live.rev, 3);
  await gm.run({ type: 'live_open', doc: { v: 1, rev: 40, events: [] } });
  assert.equal(n().live.rev, 41);
  assert.deepEqual(n().events, []);
});

test('외치기와 플래카드는 게임이 가진 것만 받는다', () => {
  const NOTES = { fit: { shout: 14, banner: 20 }, looks: [{ id: 'giant', name: '거인' }] };
  assert.equal(refuseNote({ kind: 'shout', text: '가'.repeat(14) }, NOTES), null);
  assert.match(refuseNote({ kind: 'shout', text: '가'.repeat(15) }, NOTES), /14자/);
  assert.match(refuseNote({ kind: 'shout', text: '  ' }, NOTES), /적는다/);
  assert.match(refuseNote({ kind: 'shout', text: '<b>' }, NOTES), /쓸 수 없다/);
  assert.match(refuseNote({ kind: 'toString', text: '가' }, NOTES), /고른다/);
  assert.match(refuseNote({ kind: 'banner', text: '가', look: 'x' }, NOTES), /모습/);
  assert.equal(refuseNote({ kind: 'banner', text: '가', look: 'giant' }, NOTES), null);
  assert.match(refuseNote({ kind: 'shout', text: '가' }, null), /아직 없다/);
});
test('Codex를 까는 길마다 다른 자리에서 찾는다', () => {
  const env = {
      PATH: 'C:\\Windows',
      APPDATA: 'C:\\U\\Roaming',
      LOCALAPPDATA: 'C:\\U\\Local',
      USERPROFILE: 'C:\\U',
    },
    at = (file, text) => findCodex('codex', { platform: 'win32', env, has: (f) => f === file, read: () => text });
  assert.deepEqual(at('C:\\U\\Local\\Microsoft\\WinGet\\Links\\codex.exe'), [
    'C:\\U\\Local\\Microsoft\\WinGet\\Links\\codex.exe',
  ]);
  assert.deepEqual(
    at('C:\\U\\Roaming\\npm\\codex.cmd', '"%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*'),
    [process.execPath, 'C:\\U\\Roaming\\npm\\node_modules\\@openai\\codex\\bin\\codex.js'],
  );
  assert.deepEqual(at('C:\\U\\.codex\\packages\\standalone\\current\\bin\\codex.exe'), [
    'C:\\U\\.codex\\packages\\standalone\\current\\bin\\codex.exe',
  ]);
  // 데스크톱 앱은 판마다 다른 폴더에 풀고 PATH에 넣지 않는다
  const app = 'C:\\U\\Local\\OpenAI\\Codex\\bin';
  assert.deepEqual(
    findCodex('codex', {
      platform: 'win32',
      env,
      list: (d) => (d === app ? [`${app}\\new`, `${app}\\old`] : []),
      has: (f) => /(new|old)\\codex\.exe$/.test(f),
    }),
    [`${app}\\new\\codex.exe`],
  );
  assert.deepEqual(at(''), ['codex']);
});
