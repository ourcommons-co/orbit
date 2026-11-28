// A fake provider CLI for the Aristotle launcher tests: stands in for claude / codex at the process boundary.
// It answers --version, logs its argv, cwd and the environment it saw into the neutral directory, emits the
// provider's stream-json shape, and writes proposals into the session output the way the real propose tool does
// when the prompt says the operator is finished (or the script in <neutral>/fake-script.json says to).
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const argv = process.argv.slice(2);
if (argv.includes('--version')) { console.log('fixture 1'); process.exit(0); }
const codex = argv[0] === 'exec';
let manifest = null;
if (codex) {
  const c = argv.find(a => a.startsWith('mcp_servers.aristotle='));
  const m = /args=(\[[^\]]*\])/.exec(c ?? '');
  manifest = m ? JSON.parse(m[1])[3] : null;
} else {
  const i = argv.indexOf('--mcp-config');
  manifest = i === -1 ? null : JSON.parse(argv[i + 1]).mcpServers.aristotle.args[3];
}
const session = manifest && existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : null; // safety-allow: the manifest is written whole before the provider is launched
const neutral = session ? session.neutral : dirname(manifest ?? process.cwd());
const script = existsSync(join(neutral, 'fake-script.json')) ? JSON.parse(readFileSync(join(neutral, 'fake-script.json'), 'utf8')) : {}; // safety-allow: the test writes the script before the provider is launched
const prompt = argv[argv.length - 1];
const log = join(neutral, 'provider-log.jsonl');
const turn = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0;
appendFileSync(log, JSON.stringify({ turn, argv, cwd: process.cwd(), home: process.env.HOME, codexHome: process.env.CODEX_HOME ?? null, yolo: process.env.ORBIT_YOLO ?? null, permission: process.env.CLAUDE_CODE_PERMISSION_MODE ?? null, aristotleEnv: Object.keys(process.env).filter(k => k.startsWith('ORBIT_')), promptBytes: Buffer.byteLength(prompt), prompt: script.keepPrompt ? prompt : prompt.slice(0, 4000) }) + '\n');
if (script.fail) { console.error('fixture failure'); process.exit(3); }
const id = codex ? `fixture-thread-${turn}` : (argv[argv.indexOf('--session-id') + 1] ?? 'no-session');
const replies = script.replies ?? [];
const reply = replies[turn] ?? `Reply ${turn + 1}. The watcher lives in ops/tab_status.mjs and commit 1234567890abcdef changed it, not NF-AAAAAAAAAAAA. Which area next?`;
const finishing = /The operator is finished/.test(prompt) || script.proposeAt === turn;
if (session && finishing) {
  const date = new Date().toISOString().slice(0, 10);
  const expected = /this launch: ([a-f0-9]{64})/.exec(prompt)?.[1] ?? session.profileHash;
  const profile = script.profile ?? `# Learner profile\n\n## Areas\n| Area | Scope paths | Level | Date checked | Evidence |\n|---|---|---|---|---|\n| Watcher | ops/tab_status.mjs | L2 | ${date} | Why pin the terminal id? (docs/OPS.md#tabs) |\n\n## Quiz history\n| Date | Area | Level |\n|---|---|---|\n| ${date} | Watcher | L2 |\n\n## Taught since last quiz\n- Watcher: pinned terminal ids (ops/tab_status.mjs:12)\n\n## Unrecorded decisions\n\n## Misconceptions\n\n## Stale\n\n## Open questions\n`;
  const note = `# ${date} session\n\n- Watcher, L2: the tab is pinned by terminal id (ops/tab_status.mjs:12)\n`;
  if (script.badProfile) writeFileSync(join(session.output, 'profile.md'), '```json\n{"profile":"bad"}\n```');
  else writeFileSync(join(session.output, 'profile.md'), '```json\n' + JSON.stringify({ profile, expectedProfileHash: expected, note, topics: ['watcher'], critiques: [], rebaselined: script.rebaselined ?? false, date }) + '\n```');
  if (script.memory) writeFileSync(join(session.output, 'memory-lesson.md'), '---\nname: Watcher lesson\ndescription: The tab watcher pins its terminal id\nmetadata:\n  type: episodic\n---\n\nThe watcher pins the terminal id it was launched from.\n');
  if (script.answer) writeFileSync(join(session.output, 'answer.md'), '```json\n' + JSON.stringify({ parent: session.digest.parent, digestHash: session.digest.hash, decisions: script.decisions ?? ['A: retain'], questions: [], citations: ['docs/OPS.md#tabs'] }) + '\n```');
}
if (script.escape && session) { try { mkdirSync(join(session.main, 'escaped')); } catch { /* read-only in the real profile */ } }
if (codex) {
  console.log(JSON.stringify({ type: 'thread.started', thread_id: id }));
  console.log(JSON.stringify({ type: 'item.completed', item: { id: `item-${turn}`, type: 'agent_message', text: reply } }));
} else {
  console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: id, cwd: process.cwd(), tools: [], mcp_servers: [{ name: 'aristotle', status: 'connected' }], permissionMode: 'dontAsk' }));
  console.log(JSON.stringify({ type: 'assistant', session_id: id, message: { id: `msg-${turn}`, role: 'assistant', content: [{ type: 'text', text: reply }] } }));
  console.log(JSON.stringify({ type: 'result', subtype: 'success', session_id: id, total_cost_usd: 0.01 }));
}
