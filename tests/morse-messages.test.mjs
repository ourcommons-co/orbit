// Morse MESSAGES (EN-MWLHRRSZOVP1; lib/morse/messages.mjs, docs/MORSE.md "Broker and state"): every message and question
// exchange Morse has a record of, shown with who sent it, to whom and whether it arrived; kept past compaction in a
// bounded local log that the send path never writes; and each store's size against its cap. No model runs here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { ask, decide, enroll, markMessagesDelivered, recordReceipt, send } from '../lib/morse/broker.mjs';
import { projectLeadGrant } from '../lib/morse/grant.mjs';
import { startHost, tick } from '../lib/morse/host.mjs';
import { load, transact, JOURNAL } from '../lib/morse/store.mjs';
import { exchanges, MESSAGE_LOG, readMessageLog, rowsOf, storeSizes } from '../lib/morse/messages.mjs';
import { readAttention } from '../lib/morse/attention.mjs';
import { aggregate, renderRows } from '../ops/for_you.mjs';
import { messagesPane, messageRows } from '../ops/morse_home.mjs';
import { messagesView } from '../ops/morse_panel.mjs';
import { textCols } from '../ops/markdown_view.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PROJECT = '/work/project';
const DAY = 86_400_000;
const T0 = Date.parse('2026-11-01T09:00:00Z');
const ITEMS = [{ question: 'Which fixture folder?', options: [{ label: 'tests/fixtures/morse' }, { label: 'tests/data' }] }];
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

/** A git repository whose Morse folder is <repo>/.orbit/morse, so the project's config sets the log's bounds. */
function project(t, morse = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-messages-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, 'repo'), dir = join(repo, '.orbit', 'morse');
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true, ...morse } }));
  transact(dir, (_s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: PROJECT }) }), { now: new Date(T0 - 60_000) });
  return { repo, dir, env: { ...withoutOrbitEnv(), HOME: base } };
}

/** Two workers, a question Morse answered (delivered and applied), and a message between the workers. */
async function exchangesFixture(dir, now = new Date(T0)) {
  const w1 = enroll(dir, { project: PROJECT, provider: 'claude', native: 'w1aa', mode: 'headless', task: 'BF-ONE', now });
  const w2 = enroll(dir, { project: PROJECT, provider: 'codex', native: 'w2bb', mode: 'exec', task: 'EN-TWO', now });
  const q = ask(dir, { credential: w1.token, items: ITEMS, now: new Date(+now + 1000) });
  const { generation } = startHost(dir, { pid: process.pid, now: new Date(+now + 1500) });
  const reasonFn = async ({ entry, grant }) => ({ usd: 0.01, error: null, proposal: { v: 1, question: entry.question.id, question_revision: entry.revision, action: 'answer', answers: { [ITEMS[0].question]: 'tests/fixtures/morse' }, rationale: 'Every other Morse test keeps its fixtures there.', evidence: ['tests/'], alternatives: ['tests/data'], grant_revision: grant.revision, source: 'model' } });
  await tick(dir, { generation, project: PROJECT, stage: 'answer', reasonFn, taskOf: (id) => ({ id, status: 'IN_PROGRESS' }), now: () => new Date(+now + 2000) });
  const revision = load(dir).state.questions[q.id].decision.revision;
  recordReceipt(dir, q.id, revision, 'delivered', 'hook', { evidence: 'tool result', now: new Date(+now + 3000) });
  recordReceipt(dir, q.id, revision, 'applied', 'hook', { evidence: 'tool result', now: new Date(+now + 4000) });
  const m = send(dir, { credential: w1.token, to: w2.ref.id, kind: 'notice', body: 'rebased on main now ready', task: 'EN-TWO', now: new Date(+now + 5000) });
  markMessagesDelivered(dir, [m.id], 'prose', { now: new Date(+now + 6000) });
  const s = send(dir, { credential: w2.token, purpose: 'morse', kind: 'status', body: 'halfway through EN-TWO', task: 'EN-TWO', now: new Date(+now + 7000) });
  return { w1, w2, q, m, s };
}

test('the message log shows who said what to whom and whether it arrived', async (t) => {
  const { repo, dir, env } = project(t);
  const { w1, w2, q, m } = await exchangesFixture(dir);
  const run = (...args) => spawnExited(process.execPath, [join(ROOT, 'ops/morse.mjs'), 'log', ...args], { cwd: repo, env, encoding: 'utf8' });

  const plain = run('--messages');
  assert.equal(plain.status, 0, plain.stderr);
  const lines = plain.stdout.trim().split('\n');
  assert.equal(lines.length, 4, 'the question, its answer, the message and the status report');
  const times = lines.map((l) => l.split('  ')[0]);
  assert.deepEqual(times, [...times].sort(), 'oldest first');
  const [askLine, answerLine, noticeLine, statusLine] = lines;
  assert.match(askLine, new RegExp(`${w1.ref.id} → morse  ask  BF-ONE  "Which fixture folder\\? \\[tests/fixtures/morse \\| tests/data\\]"`));
  assert.match(answerLine, new RegExp(`morse → ${w1.ref.id}  answer  BF-ONE  "tests/fixtures/morse"  why: "Every other Morse test keeps its fixtures there."  \\[applied .* via hook · delivered `));
  assert.match(noticeLine, new RegExp(`${w1.ref.id} → ${w2.ref.id}  notice  EN-TWO  "rebased on main now ready"  \\[delivered .* via prose\\]`), 'the sender as the broker stamped it, and the body as data');
  assert.match(statusLine, new RegExp(`${w2.ref.id} → morse  status  EN-TWO  "halfway through EN-TWO"  \\[pending\\]`));
  for (const token of [w1.token, w2.token]) assert.ok(!plain.stdout.includes(token), 'no credential appears');

  // The broker refuses control sequences at intake; a log record that never passed it (an older Orbit, a hand edit) is
  // still printed as data, its escapes and control characters removed.
  const raw = { v: 1, id: 'msg-raw', from: w1.ref.id, to: w2.ref.id, purpose: 'peer', kind: 'notice', body: 'paint \x1b[31mred\x1b[0m\x07 then\nnext \x1b]8;;http://x\x07link', correlation: null, causation: null, task: null, plan_revision: null, evidence: [], at: new Date(T0 - DAY).toISOString() };
  writeFileSync(join(dir, MESSAGE_LOG), `${JSON.stringify({ v: 1, folded: new Date(T0).toISOString(), type: 'message', at: raw.at, entry: { message: raw, delivery: 'pending', delivered: null, via: null } })}\n`, { mode: 0o600 });
  const withLog = run('--messages');
  assert.equal(withLog.stdout.trim().split('\n').length, 5, 'the log record joins the journal\'s, oldest first');
  assert.match(withLog.stdout.split('\n')[0], /notice {2}- {2}"paint red then next link" {2}\[pending\]/);
  assert.doesNotMatch(withLog.stdout, /\x1b|\x07/, 'control characters removed');
  rmSync(join(dir, MESSAGE_LOG));

  const json = JSON.parse(run('--messages', '--json').stdout).exchanges;
  assert.deepEqual(json.map((r) => r.kind), ['ask', 'answer', 'notice', 'status']);
  assert.equal(json[1].question, q.id);
  assert.equal(json[2].id, m.id);
  assert.deepEqual(run('--messages', '--json', '--session', w2.ref.id).stdout && JSON.parse(run('--messages', '--json', '--session', w2.ref.id).stdout).exchanges.map((r) => r.kind), ['notice', 'status'], 'a session filter keeps what it sent or received');
  assert.deepEqual(JSON.parse(run('--messages', '--json', '--task', 'BF-ONE').stdout).exchanges.map((r) => r.kind), ['ask', 'answer']);
  assert.deepEqual(JSON.parse(run('--messages', '--json', '--since', new Date(T0 + 4500).toISOString()).stdout).exchanges.map((r) => r.kind), ['notice', 'status']);

  // Read only, and refused only for a malformed request: it needs no terminal and no operator.
  const before = readFileSync(join(dir, JOURNAL), 'utf8');
  assert.equal(run('--messages').status, 0);
  assert.equal(readFileSync(join(dir, JOURNAL), 'utf8'), before, 'reading writes nothing');
  assert.equal(run().status, 2, 'log without --messages is a usage refusal');
  assert.equal(run('--messages', '--since', 'yesterday').status, 2);
});

test('compaction keeps the messages it prunes, and the log stays inside its cap', async (t) => {
  const { repo, dir, env } = project(t, { messageLog: { maxBytes: 4096, keep: 2, days: 60 } });
  const prior = process.env.ORBIT_MORSE_COMPACT_BYTES;
  t.after(() => { if (prior === undefined) delete process.env.ORBIT_MORSE_COMPACT_BYTES; else process.env.ORBIT_MORSE_COMPACT_BYTES = prior; });
  process.env.ORBIT_MORSE_COMPACT_BYTES = String(64 * 1024 * 1024);
  const w1 = enroll(dir, { project: PROJECT, provider: 'claude', native: 'w1aa', mode: 'headless', now: new Date(T0) });
  const w2 = enroll(dir, { project: PROJECT, provider: 'codex', native: 'w2bb', mode: 'exec', now: new Date(T0) });

  // The send path: one journal line per send or ask, and no message log write.
  const lines = () => readFileSync(join(dir, JOURNAL), 'utf8').trim().split('\n').length;
  const files = () => readdirSync(dir).sort();
  const before = { lines: lines(), files: files() };
  const sent = [];
  for (let i = 0; i < 12; i++) sent.push(send(dir, { credential: w1.token, to: w2.ref.id, kind: 'notice', body: `note ${i} ${'x'.repeat(500)}`, now: new Date(T0 + i * 1000) }).id);
  assert.equal(lines(), before.lines + 12, 'each send is one journal line');
  ask(dir, { credential: w1.token, items: ITEMS, now: new Date(T0 + 20_000) });
  assert.equal(lines(), before.lines + 13, 'an ask is one journal line');
  assert.deepEqual(files(), before.files, 'no new file: the send path writes no log');
  markMessagesDelivered(dir, sent, 'prose', { now: new Date(T0 + 30_000) });

  // Compaction eight days on prunes the delivered messages: each goes to the log first.
  process.env.ORBIT_MORSE_COMPACT_BYTES = '1';
  const later = new Date(T0 + 8 * DAY);
  send(dir, { credential: w2.token, purpose: 'morse', kind: 'status', body: 'still here', now: later });
  const kept = load(dir).state;
  for (const id of sent) assert.equal(kept.messages[id], undefined, 'pruned from the checkpoint');
  const log = readMessageLog(dir, { keep: 2 });
  const all = exchanges(kept, { log });
  const shown = new Set(all.map((r) => r.id));
  const survivors = sent.filter((id) => shown.has(id));
  assert.ok(survivors.length >= 1, 'pruned messages are in the log');
  assert.equal(statSync(join(dir, MESSAGE_LOG)).mode & 0o777, 0o600, 'the log is the operator\'s alone');
  // The cap: 4096 bytes a file, two files. Twelve ~600-byte messages overflow it, so the oldest rotate off; what is
  // kept is the newest, in order, and the log never passes keep × maxBytes.
  const logFiles = readdirSync(dir).filter((n) => n === MESSAGE_LOG || /^messages\.\d+\.jsonl$/.test(n));
  assert.ok(logFiles.length <= 2, `at most keep files (${logFiles.join(', ')})`);
  for (const f of logFiles) assert.ok(statSync(join(dir, f)).size <= 4096, `${f} inside maxBytes`);
  assert.deepEqual(survivors, sent.slice(sent.length - survivors.length), 'rotation drops the oldest first');
  assert.deepEqual(log.map((r) => r.entry.message.id), survivors, 'the log reads oldest file first');

  // Without the caps nothing is lost: a roomier project keeps every pruned message.
  const roomy = project(t, { messageLog: { maxBytes: 1024 * 1024, keep: 2, days: 60 } });
  process.env.ORBIT_MORSE_COMPACT_BYTES = String(64 * 1024 * 1024);
  const r1 = enroll(roomy.dir, { project: PROJECT, provider: 'claude', native: 'r1', mode: 'headless', now: new Date(T0) });
  const r2 = enroll(roomy.dir, { project: PROJECT, provider: 'codex', native: 'r2', mode: 'exec', now: new Date(T0) });
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push(send(roomy.dir, { credential: r1.token, to: r2.ref.id, kind: 'notice', body: `kept ${i}`, now: new Date(T0 + i) }).id);
  markMessagesDelivered(roomy.dir, ids, 'prose', { now: new Date(T0 + 10) });
  process.env.ORBIT_MORSE_COMPACT_BYTES = '1';
  send(roomy.dir, { credential: r1.token, purpose: 'morse', kind: 'status', body: 'tick', now: later });
  const everything = exchanges(load(roomy.dir).state, { log: readMessageLog(roomy.dir) }).map((r) => r.id);
  for (const id of ids) assert.ok(everything.includes(id), `${id} survives compaction`);
  const cli = spawnExited(process.execPath, [join(ROOT, 'ops/morse.mjs'), 'log', '--messages', '--json'], { cwd: roomy.repo, env: roomy.env, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(cli.stdout).exchanges.filter((r) => ids.includes(r.id)).map((r) => r.id), ids, 'orbit morse log reads the log and the journal together');

  // The age limit: a compaction 70 days on drops records older than 60 days from every file.
  send(roomy.dir, { credential: r1.token, purpose: 'morse', kind: 'status', body: 'much later', now: new Date(T0 + 70 * DAY) });
  assert.ok(readMessageLog(roomy.dir).every((r) => Date.parse(r.at) >= T0 + 10 * DAY), 'nothing older than 60 days remains');
  assert.ok(existsSync(join(repo, '.orbit')), 'the log lives under the git-ignored .orbit/');
  void env;
});

test('status lists each store with its size and cap', async (t) => {
  const { repo, dir, env } = project(t, { messageLog: { maxBytes: 4096, keep: 1 } });
  await exchangesFixture(dir);
  mkdirSync(join(dir, 'discussions'), { recursive: true });
  writeFileSync(join(dir, 'discussions', 'discussion-0000.json'), '{}');
  const status = (...args) => spawnExited(process.execPath, [join(ROOT, 'ops/morse.mjs'), 'status', ...args], { cwd: repo, env, encoding: 'utf8' });

  const stores = JSON.parse(status('--json').stdout).stores;
  assert.deepEqual(stores.map((s) => s.store), ['journal', 'checkpoint', 'snapshot', 'evidence', 'transcripts', 'reviews', 'message log']);
  for (const s of stores) {
    assert.ok(Number.isInteger(s.bytes) && s.bytes >= 0 && s.size, `${s.store} has a size`);
    assert.ok(s.limit, `${s.store} says what bounds it`);
  }
  const journal = stores.find((s) => s.store === 'journal');
  assert.equal(journal.bytes, statSync(join(dir, JOURNAL)).size);
  assert.match(journal.limit, /folded into the checkpoint at 4\.0 MB; refused past 64\.0 MB/);
  assert.equal(stores.find((s) => s.store === 'message log').cap, 4096, 'maxBytes × keep');
  assert.equal(stores.find((s) => s.store === 'transcripts').files, 1);
  assert.ok(stores.every((s) => !s.over), 'nothing over its cap yet');
  const details = status('--details').stdout;
  assert.match(details, /^Stores:$/m);
  assert.match(details, /· message log {2}0 B in 0 files {2}\(rotates at 4 KB into at most 1 files; drops records older than 90 days\)/);

  // A store past its cap: named in status, and one attention row in FOR YOU naming it.
  writeFileSync(join(dir, MESSAGE_LOG), 'x'.repeat(5000), { mode: 0o600 });
  assert.equal(storeSizes(dir).find((s) => s.store === 'message log').over, true);
  assert.match(status('--details').stdout, /✗ message log {2}5 KB in 1 file {2}OVER ITS CAP/);
  const attention = readAttention(repo, { env });
  assert.deepEqual(attention.failures.filter((f) => f.kind === 'store').map((f) => f.target), ['message log']);
  const now = Date.now();
  const snapshot = aggregate({ morse: { capturedAt: now, available: true, data: attention } }, { now });
  const rows = snapshot.items.filter((i) => i.kind === 'morse-attention');
  assert.equal(rows.length, 1, 'one attention row');
  assert.match(strip(renderRows(snapshot, { width: 120 })), /MORSE · message log over its cap/);
});

test('the MESSAGES view shows sender, recipient and receipt for each exchange', async (t) => {
  const { dir } = project(t);
  const { w1, w2 } = await exchangesFixture(dir);
  const rows = exchanges(load(dir).state);
  const now = T0 + 60_000;
  for (const width of [100, 60, 40]) {
    for (const height of [24, 12]) {
      const pane = messagesPane(rows, { width, height, now, log: { size: '0 B', capText: '32 MB' }, older: true });
      const lines = pane.trimEnd().split('\n');
      assert.ok(lines.length <= height, `${width}×${height} stays inside its height`);
      for (const line of lines) assert.ok(textCols(strip(line)) <= width, `a line at ${width} fits: ${JSON.stringify(strip(line))}`);
      assert.match(strip(pane), /MESSAGES/);
      assert.match(strip(pane), /esc back/);
    }
  }
  // Newest first; the selected exchange's detail carries sender, recipient, body and receipt.
  const wide = strip(messagesPane(rows, { width: 120, height: 30, now, selected: 1 }));
  assert.match(wide, /read only · 4 exchanges/);
  assert.match(wide, /▶ \d\d:\d\d {2}claude:w1aa\s+→ codex:w2bb\s+notice\s+EN-TWO/, 'the selected row: sender → recipient, kind, task');
  assert.match(wide, /from {5}claude:w1aa \(stamped by the broker\)/);
  assert.match(wide, new RegExp(`to {7}${w2.ref.id}`));
  assert.match(wide, /rebased on main now ready/);
  assert.match(wide, /● sent ─ ● delivered/);
  assert.match(wide, /delivered \d\d:\d\d:\d\d via prose/);
  const answer = strip(messagesPane(rows, { width: 120, height: 30, now, selected: 2 }));
  assert.match(answer, /ANSWER/);
  assert.match(answer, /WHY/);
  assert.match(answer, /● decided ─ ● delivered ─ ● applied/, 'the receipt trail, as the artboard draws it');
  assert.match(answer, /delivered \d\d:\d\d:\d\d via hook/, 'the receipt times wrap, never cut');
  assert.match(answer, /applied \d\d:\d\d:\d\d via hook/);
  // Stacked under 100 columns the detail drops its spacing so the receipts still fit.
  assert.match(strip(messagesPane(rows, { width: 60, height: 22, now, selected: 2 })), /● decided ─ ● delivered ─ ● applied/);
  // Filtered by session and by task; NO_COLOR keeps the glyphs (the pane is read with its escapes stripped).
  const onlyW2 = strip(messagesPane(rows, { width: 100, height: 20, now, filter: { session: w2.ref.id } }));
  assert.match(onlyW2, /2 exchanges/);
  assert.match(onlyW2, /filter: codex:w2bb · all tasks/);
  assert.match(strip(messagesPane(rows, { width: 100, height: 20, now, filter: { task: 'BF-ONE' } })), /2 exchanges/);
  assert.match(wide, /▶/);
  assert.match(wide, /→/);
  assert.equal(messageRows(rows, { filter: { session: w1.ref.id } }).length, 3, 'its question, the answer to it and its message');
  assert.match(strip(messagesPane([], { width: 60, height: 12, now })), /✓ no messages on record/);

  // A corrected answer keeps its earlier one as a superseded row; a failed delivery reads ✗ failed.
  const q = { question: { id: 'q-c', session: w1.ref.id, task: 'BF-ONE', items: ITEMS, authority: 'morse', opened: new Date(T0).toISOString() }, state: 'decided', delivery: 'failed',
    decision: { revision: 1, by: 'operator', answers: { [ITEMS[0].question]: 'tests/data' }, at: new Date(T0 + 2000).toISOString() },
    corrections: [{ from: { revision: 0, by: 'morse', answers: { [ITEMS[0].question]: 'tests/fixtures/morse' }, at: new Date(T0 + 1000).toISOString() } }],
    receipts: [{ revision: 1, stage: 'failed', via: 'hook', reason: 'the session ended', at: new Date(T0 + 3000).toISOString() }] };
  const corrected = rowsOf('question', q);
  assert.deepEqual(corrected.map((r) => [r.kind, r.delivery]), [['ask', null], ['answer', 'superseded'], ['answer', 'failed']]);
  const failedPane = strip(messagesPane(corrected, { width: 120, height: 24, now, selected: 0 }));
  assert.match(failedPane, /✗ failed/, 'the failed answer row');
  assert.match(failedPane, /✗ failed: the session ended/, 'its receipt');
  assert.match(strip(messagesPane(corrected, { width: 120, height: 24, now, selected: 1 })), /○ superseded by a later answer/);

  // The panel's view reads the live records, and the rotated log only when asked for older ones.
  writeFileSync(join(dir, MESSAGE_LOG), `${JSON.stringify({ v: 1, folded: new Date(now).toISOString(), type: 'message', at: new Date(T0 - DAY).toISOString(),
    entry: { message: { v: 1, id: 'msg-folded', from: w1.ref.id, to: w2.ref.id, purpose: null, kind: 'notice', body: 'from the log', correlation: null, causation: null, task: null, plan_revision: null, evidence: [], at: new Date(T0 - DAY).toISOString() }, delivery: 'delivered', delivered: new Date(T0 - DAY).toISOString(), via: 'prose' } })}\n`, { mode: 0o600 });
  const seen = [];
  const answers = ['__older', null];
  await messagesView({ dir }, { pick: async (title, choices) => { seen.push(choices.map((c) => c.label)); return answers.shift(); }, viewText: async () => {} });
  assert.ok(!seen[0].some((l) => /→ codex:w2bb.*notice.*-/.test(l) && seen[0].length > 7), 'first screen: live records only');
  assert.equal(seen[0].filter((l) => /\d\d:\d\d {2}/.test(l)).length, 4, 'the four live exchanges');
  assert.ok(seen[0].some((l) => /^Older: read the message log/.test(l)));
  assert.equal(seen[1].filter((l) => /\d\d:\d\d {2}/.test(l)).length, 5, 'paging older adds the folded record');
  void w1;
});
