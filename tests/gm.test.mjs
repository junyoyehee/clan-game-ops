import test from 'node:test'; import assert from 'node:assert/strict'; import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { COMMANDS, refuseGm, sayGm } from '../packages/gm/index.mjs'; import { EVENTS, judge } from '../packages/events/index.mjs'; import { openCustomers } from '../packages/customers/index.mjs'; import { openGm } from '../apps/server/gm.mjs'; import { openTeam } from '../apps/server/team.mjs'; import { claudeArgs, findClaude, openClaude, sayError } from '../packages/agents/claude.mjs';
const tmp = (t) => { const d = mkdtempSync(join(tmpdir(), 'gm-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
// 게임을 흉내 내는 자리. 진짜 게임은 test:ui가 본다
const world = (food = 1) => ({ save: { v: 2, people: [], food, savedAt: Date.now() }, off: 0, wx: null }), LOOK = { year: 1, saw: { tree: true, guest: 'santa' } };
async function fake(t, more = {}) { const path = join(tmp(t), 'v.json'); let now = world(), heard = []; const gm = await openGm(() => world(), 'c1', path, { wait: 200, send: (m) => { heard.push(m); if (more.off) return false; if (more.dumb) return true; const before = now; if (m.type === 'load') now = m.world; else if (m.cmd.type === 'give') now = world(now.save.food + m.cmd.n); else if (m.cmd.type === 'step') { queueMicrotask(() => gm.heard({ type: 'no', n: m.n, why: '카드가 있다' })); return true; } queueMicrotask(() => gm.heard({ type: 'did', n: m.n, before, after: now, look: LOOK })); return true; } }); return { gm, heard, path }; }
test('GM 명령은 정해 둔 것만 받는다', () => {
  for (const c of [{ type: 'weather', to: 'snow' }, { type: 'date', day: '2026-12-24' }, { type: 'beast', kind: 'tiger', n: 3 }, { type: 'clear' }]) { assert.equal(refuseGm(c), null); assert.ok(sayGm(c)); }
  for (const c of [null, {}, { type: 'toString' }, { type: 'balance', to: 1 }, { type: 'weather', to: 'night' }, { type: 'date', day: '2026-02-30' }, { type: 'beast', kind: 'tiger', n: 99 }, { type: 'beast', kind: 'tiger' }, { type: 'clear', x: 1 }, { type: 'give', what: 'people', n: 1 }, { type: 'era', to: 1.5 }]) assert.ok(refuseGm(c), JSON.stringify(c));
  assert.ok(!Object.keys(COMMANDS).some((k) => /tuning|balance|deploy/.test(k)));
});
test('되돌리기, 다시 하기, 찍어 둔 마을', async (t) => {
  const { gm, path } = await fake(t), food = () => gm.world().save.food; await gm.run({ type: 'give', what: 'food', n: 10 }); await gm.run({ type: 'snap', name: '열' }); await gm.run({ type: 'give', what: 'food', n: 5 }, '행사·맵'); assert.equal(food(), 16);
  await gm.run({ type: 'undo' }); assert.equal(food(), 11); await gm.run({ type: 'undo' }); assert.equal(food(), 1); await assert.rejects(gm.run({ type: 'undo' }), /없다/); await gm.run({ type: 'redo' }); await gm.run({ type: 'redo' }); assert.equal(food(), 16);
  await gm.run({ type: 'back', id: gm.state().snaps[0].id }); assert.equal(food(), 11); await gm.run({ type: 'undo' }); assert.equal(food(), 16); assert.ok(gm.state().log.some((x) => x.who === '행사·맵')); await gm.idle(); assert.equal(JSON.parse(readFileSync(path, 'utf8')).world.save.food, 16);
});
test('게임이 거절하거나 답이 없으면 마을과 기록을 그대로 둔다', async (t) => {
  const a = await fake(t); await assert.rejects(a.gm.run({ type: 'step' }), /카드/); assert.equal(a.gm.state().canUndo, null); assert.equal(a.gm.state().log.at(-1).ok, false); await a.gm.run({ type: 'give', what: 'food', n: 1 });
  await assert.rejects((await fake(t, { off: true })).gm.run({ type: 'clear' }), /열려 있지/); await assert.rejects((await fake(t, { dumb: true })).gm.run({ type: 'clear' }), /답하지/);
});
test('행사는 열고, 때를 옮기고, 멈추고, 되돌릴 수 있다', async (t) => {
  const { gm, heard } = await fake(t); await assert.rejects(gm.run({ type: 'event_step', step: 'last' }), /어느 행사/); await assert.rejects(gm.run({ type: 'event_open', id: 'halloween' }), /없는 행사/);
  let s = await gm.run({ type: 'event_open', id: 'yule' }); assert.equal(heard.at(-1).cmd.day, '2026-12-18'); assert.equal(s.event.checks.start.ok, true); s = await gm.run({ type: 'event_step', step: 'after' }); assert.equal(s.event.checks.after.ok, false); assert.equal(s.log.at(-1).ok, false);
  s = await gm.run({ type: 'event_step', id: 'dawn', step: 'middle' }); assert.deepEqual([s.event.id, s.event.step], ['dawn', 'middle']); s = await gm.run({ type: 'undo' }); assert.equal(s.event.id, 'yule'); s = await gm.run({ type: 'event_stop' }); assert.equal(s.event, null); s = await gm.run({ type: 'undo' }); assert.equal(s.event.step, 'after');
  assert.equal(judge(EVENTS[0].steps[1], LOOK.saw, false).ok, false); // 저장이 바뀌었으면 보상이 새어 들어온 것이다
});
test('고객 자료는 에이전트에게 가려서 준다', async () => { const c = openCustomers(), t = JSON.stringify(await c.forAgent()); assert.ok(!/@|010-|지어낸 이름/.test(t)); assert.ok((await c.forPerson())[0].name); const real = { id: 'r', name: '시험', contact: '', topic: '', at: '', body: '시험 a@b.co' }, off = await openCustomers(async () => [real, { ...real, fake: true }], { strict: false }).forAgent(); assert.ok(!off[0].body.includes('@')); assert.ok(off[1].body.includes('@')); assert.deepEqual(Object.keys(c).sort(), ['forAgent', 'forPerson']); });
test('담당은 부탁하는 동안만, 자기 도구만 쓴다', async (t) => {
  const { gm } = await fake(t), told = [], calls = []; let team, key;
  const engine = { ask: async (o) => { key = o.key; const mcp = (method, params, id = 1) => team.mcp(`Bearer ${o.key}`, { jsonrpc: '2.0', id, method, params }); calls.push(await mcp('initialize', {}), await mcp('tools/list'), await mcp('tools/call', { name: 'gm_give', arguments: { what: 'food', n: 7 } }), await mcp('tools/call', { name: 'gm_give', arguments: { what: 'food', n: 7, type: 'fresh' } }), await mcp('tools/call', { name: 'read_customers', arguments: {} })); o.onText('했다'); return { session: 's1' }; } };
  team = openTeam({ engine, gm, customers: openCustomers(), tell: (k, x) => told.push([k, x]), url: () => 'http://x/mcp' }); const { done } = await team.say({ to: 'event', text: '먹을거리 넣어 줘' }); await assert.rejects(team.say({ to: 'lead', text: '또' }), /하는 중/); await done;
  const names = calls[1].body.result.tools.map((x) => x.name); assert.ok(names.includes('gm_weather') && names.includes('event_open') && !names.includes('read_customers')); assert.equal(gm.world().save.food, 8); assert.equal(calls[2].body.result.isError, false); assert.equal(calls[4].body.result.isError, true); assert.equal(calls[3].body.result.isError, true);
  assert.equal(gm.state().log.at(-1).who, '행사·맵'); assert.equal((await team.mcp(`Bearer ${key}`, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401); assert.equal(team.state().events.at(-1).type, 'finished'); assert.equal(team.state().chat.at(-1).text, '했다');
});
test('Claude Code는 원래 도구 없이, 열쇠와 환경을 넘기지 않고 켠다', { skip: process.platform === 'win32' }, async (t) => {
  const d = tmp(t), bin = join(d, 'fake-claude'), out = join(d, 'saw.json'); writeFileSync(bin, `#!${process.execPath}\nlet t='';process.stdin.on('data',(x)=>t+=x).on('end',()=>{require('fs').writeFileSync(${JSON.stringify(out)},JSON.stringify({args:process.argv.slice(2),env:Object.keys(process.env),text:t}));const l=(x)=>console.log(JSON.stringify(x));l({type:'system',subtype:'init',session_id:'s9'});l({type:'assistant',message:{content:[{type:'text',text:'안녕'}]}});l(t.includes('실패')?{type:'result',is_error:true,result:'로그인하지 않았다'}:{type:'result',is_error:false,session_id:'s9'});});`); chmodSync(bin, 0o755);
  const e = openClaude({ command: bin, dir: join(d, 'run'), env: { PATH: process.env.PATH, HOME: d, ANTHROPIC_API_KEY: 'x', GH_TOKEN: 'y' } }), got = [], o = { system: 'S', tools: ['look'], url: 'http://127.0.0.1:1/mcp', key: 'abcdef0123456789', onText: (x) => got.push(x) };
  assert.deepEqual(await e.ask({ ...o, text: '--help 부탁' }), { session: 's9' }); assert.deepEqual(got, ['안녕']); const saw = JSON.parse(readFileSync(out, 'utf8')); assert.equal(saw.text, '--help 부탁'); assert.ok(!saw.env.includes('ANTHROPIC_API_KEY') && !saw.env.includes('GH_TOKEN')); assert.ok(!JSON.stringify(saw.args).includes(o.key)); assert.equal(saw.args[saw.args.indexOf('--tools') + 1], ''); assert.ok(saw.args.includes('--strict-mcp-config')); assert.deepEqual(readdirSync(join(d, 'run')), []);
  await assert.rejects(e.ask({ ...o, text: '실패' }), /로그인/); await assert.rejects(openClaude({ command: join(d, 'none'), dir: join(d, 'run') }).ask({ ...o, text: 'x' }), /찾지 못했다/); assert.equal(await openClaude({ command: join(d, 'none'), dir: join(d, 'run') }).installed(), null); assert.ok(claudeArgs({ ...o, mcp: 'm', resume: 's9' }).includes('--resume'));
});

test('윈도우에서 Claude Code를 찾는다', () => {
  const look = (files, more = {}) => findClaude('claude', { platform: 'win32', env: { USERPROFILE: 'C:\\U', PATH: 'C:\\a;C:\\npm' }, has: (f) => f in files, read: (f) => files[f], ...more });
  assert.deepEqual(look({ 'C:\\U\\.local\\bin\\claude.exe': '' }), ['C:\\U\\.local\\bin\\claude.exe']); assert.deepEqual(look({}), ['claude']); assert.deepEqual(look({}, { platform: 'linux' }), ['claude']);
  assert.deepEqual(look({ 'C:\\npm\\claude.cmd': '@ECHO off\r\n"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*' }), ['C:\\npm\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe']);
  assert.deepEqual(look({ 'C:\\npm\\claude.cmd': 'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\x\\cli.js" %*' }), [process.execPath, 'C:\\npm\\node_modules\\x\\cli.js']);
  assert.match(sayError('Not logged in · Please run /login'), /로그인해야/); assert.equal(sayError('다른 까닭'), '다른 까닭');
});
