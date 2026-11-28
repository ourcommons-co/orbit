// Mint proposals through Morse (EN-MWLIA21BRM31; docs/MORSE.md, "Mint proposals"): an enrolled session offers a task,
// it is a scope question only the operator decides, and the operator's choice opens MINT's own interview prefilled
// (or discards it), the task recording where it came from. No model runs; the tab opener is a stub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { main as runMain } from '../ops/morse.mjs';
import { respond } from '../ops/morse_panel.mjs';
import { draftFile } from '../ops/morse_mint.mjs';
import { decide, enroll, proposeMint } from '../lib/morse/broker.mjs';
import { MINT_LIMITS, MINT_OPTIONS, validateQuestion } from '../lib/morse/contracts.mjs';
import { startHost } from '../lib/morse/host.mjs';
import { load } from '../lib/morse/store.mjs';
import { backlogOf, create, originErrors, originOf } from '../ops/backlog_cli.mjs';

const ROOT = join(import.meta.dirname, '..');

/** A repository with Morse on, one enrolled session working on T-ORIGIN00001, and that session's environment. */
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-mint-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, 'repo'), dir = join(repo, '.orbit', 'morse');
  mkdirSync(join(repo, '.orbit'), { recursive: true });
  execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
  writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true } }));
  const w = enroll(dir, { project: repo, provider: 'claude', native: 'w1', mode: 'headless', task: 'T-ORIGIN00001' });
  const env = { ...withoutOrbitEnv(), HOME: base };
  const enrolled = { ...env, ORBIT_MORSE_DIR: dir, ORBIT_MORSE_TOKEN: w.token, ORBIT_MORSE_SESSION: w.ref.id };
  return { base, repo, dir, w, env, enrolled, at: { dir, main: repo } };
}
const cli = async (argv, env, cwd) => { let out = ''; const code = await runMain(argv, env, { cwd, write: (s) => { out += s; } }); return { code, out }; };

test('an agent proposes a mint and only the operator decides it', async (t) => {
  const p = project(t);
  const draft = ['propose-mint', '--title', 'Retry the parser on a torn line', '--summary', 'The importer drops a torn last line.', '--why', 'Seen twice in T-ORIGIN00001', '--type', 'BF', '--json'];
  const first = await cli(draft, p.enrolled, p.repo);
  assert.equal(first.code, 0, first.out);
  const { id, duplicate } = JSON.parse(first.out);
  assert.equal(duplicate, false);
  // The same draft from the same session for the same origin task is one proposal.
  assert.deepEqual(JSON.parse((await cli(draft, p.enrolled, p.repo)).out), { id, duplicate: true });
  // Refused outside an enrolled session.
  assert.notEqual((await cli(draft, p.env, p.repo)).code, 0);

  const q = load(p.dir).state.questions[id];
  assert.equal(q.question.class, 'scope');
  assert.equal(q.question.authority, 'operator', 'whatever the grant says');
  assert.equal(q.question.session, p.w.ref.id, 'stamped with its sender');
  assert.equal(q.question.task, 'T-ORIGIN00001');
  assert.deepEqual(q.question.items[0].options.map((o) => o.label), MINT_OPTIONS);
  assert.deepEqual(MINT_OPTIONS, ['Mint it', 'Edit first', 'Discard']);
  assert.deepEqual(q.question.mint, { v: 1, title: 'Retry the parser on a torn line', summary: 'The importer drops a torn last line.', why: 'Seen twice in T-ORIGIN00001', type: 'BF', origin_task: 'T-ORIGIN00001' });

  // Bounded: title 120, summary 2,000, why 1,000 characters.
  assert.deepEqual(MINT_LIMITS, { title: 120, summary: 2000, why: 1000 });
  const offer = (fields) => () => proposeMint(p.dir, { credential: p.w.token, title: 't', summary: 's', ...fields });
  for (const [field, n] of Object.entries(MINT_LIMITS)) {
    assert.throws(offer({ [field]: 'x'.repeat(n + 1) }), (e) => e.code === 'invalid', `${field} over ${n}`);
    assert.doesNotThrow(offer({ [field]: 'y'.repeat(n) }), `${field} at ${n}`);
  }
  assert.throws(offer({ type: 'bf; rm' }), (e) => e.code === 'invalid');
  assert.throws(offer({ title: '' }), (e) => e.code === 'invalid');
  // The contract holds a mint draft only on an operator-decided scope question.
  assert.equal(validateQuestion({ ...q.question, authority: 'morse' }).ok, false);
  assert.equal(validateQuestion({ ...q.question, class: 'decision' }).ok, false);

  // Morse may not decide it, even with a running host.
  const { generation } = startHost(p.dir, { pid: process.pid });
  assert.throws(() => decide(p.dir, { qid: id, by: 'morse', answers: { [q.question.items[0].question]: 'Mint it' }, expectedRevision: q.revision, generation }),
    (e) => e.code === 'authority' && /only the operator decides it/.test(e.message));
  // The operator can.
  assert.doesNotThrow(() => decide(p.dir, { qid: id, by: 'operator', answers: { [q.question.items[0].question]: 'Discard' }, expectedRevision: q.revision }));
});

test('Mint it opens MINT prefilled and the task records where it came from', async (t) => {
  const p = project(t);
  const tabs = [], views = [];
  /** The reviewed answer picker, answered as the operator would: Answer, the choice, Answer to save. */
  const ui = (choice) => ({
    pick: async (title, choices) => (title === 'Choose an action' || title === 'Save these answers?' ? 'Answer'
      : choices.find((c) => c.label.startsWith(choice)).value),
    textInput: async (title) => { assert.match(title, /^Why discard it\?/, 'only Discard asks for text: its reason'); return 'out of scope for now'; },
    viewText: async (title, text) => { views.push({ title, text }); },
    openTab: (args) => tabs.push(args),
  });
  const propose = (title) => proposeMint(p.dir, { credential: p.w.token, title, summary: `About ${title}.`, why: 'found while working', type: 'EN' }).id;
  const backlog = join(p.repo, 'backlog');
  mkdirSync(backlog);
  const tasksBefore = readdirSync(backlog);
  const messagesTo = () => Object.values(load(p.dir).state.messages).map((m) => m.message).filter((m) => m.from === 'morse' && m.to === p.w.ref.id);

  // Mint it: MINT's interview opens in a new tab on the draft; nothing is minted by the choice itself.
  const mintIt = propose('Mint this one');
  await respond(p.at, mintIt, ui('Mint it'));
  assert.equal(tabs.length, 1);
  assert.equal(tabs[0].main, p.repo);
  assert.equal(tabs[0].file, draftFile(p.dir, mintIt));
  const d = JSON.parse(readFileSync(tabs[0].file, 'utf8'));
  assert.deepEqual(d, { title: 'Mint this one', description: 'About Mint this one.\n\nWhy: found while working', type: 'EN', unreviewed: false,
    origin: { by: 'agent', via: 'morse', session: p.w.ref.id, proposal: mintIt } });
  assert.deepEqual(readdirSync(backlog), tasksBefore, 'nothing is minted without the interview\'s own confirmation');
  assert.match(views.at(-1).text, /minted only when you confirm it there/);
  assert.equal(load(p.dir).state.questions[mintIt].state, 'closed');
  assert.match(messagesTo().at(-1).body, /chose Mint it for your mint proposal "Mint this one"/, 'the proposer is told, at its next turn boundary');
  // The interview reads the draft (wt mint: title, description, type, unreviewed, origin, NUL-separated) ...
  const fields = execFileSync(process.execPath, [join(ROOT, 'ops/morse_mint.mjs'), 'fields', tabs[0].file], { encoding: 'utf8' }).split('\0');
  assert.deepEqual(fields.slice(0, 4), ['Mint this one', 'About Mint this one.\n\nWhy: found while working', 'EN', '']);
  // ... and the task it writes, once confirmed, records where it came from.
  const origin = originOf({ ORBIT_MINT_ORIGIN: fields[4] });
  assert.deepEqual(origin, { by: 'agent', via: 'morse', session: p.w.ref.id, proposal: mintIt });
  assert.deepEqual(originErrors(origin), []);
  const { id: minted } = create(backlogOf(p.repo, { ORBIT_BACKLOG_DIR: 'backlog' }), { title: fields[0], type: fields[2], origin });
  assert.match(readFileSync(join(backlog, `${minted.toLowerCase()}.md`), 'utf8'), new RegExp(`origin: \\{ by: agent, via: morse, session: ${p.w.ref.id}, proposal: ${mintIt} \\}`));
  // A forged origin is refused, not stamped.
  assert.throws(() => originOf({ ORBIT_MINT_ORIGIN: JSON.stringify({ by: 'agent', via: 'morse', session: 'a b', proposal: mintIt }) }), /not a Morse proposal's origin/);
  assert.throws(() => originOf({ ORBIT_MINT_ORIGIN: JSON.stringify({ by: 'operator' }) }), /not a Morse proposal's origin/);

  // Edit first: the same interview, the draft editable and marked unreviewed.
  const edit = propose('Edit this one');
  await respond(p.at, edit, ui('Edit first'));
  assert.equal(tabs.length, 2);
  assert.equal(JSON.parse(readFileSync(tabs[1].file, 'utf8')).unreviewed, true);
  assert.match(views.at(-1).text, /marked unreviewed/);
  assert.match(messagesTo().at(-1).body, /chose Edit first/);

  // Discard: nothing opens; the proposal closes with its reason and the proposer is told.
  const discard = propose('Discard this one');
  await respond(p.at, discard, ui('Discard'));
  assert.equal(tabs.length, 2, 'no tab');
  assert.equal(existsSync(draftFile(p.dir, discard)), false);
  const closed = load(p.dir).state.questions[discard];
  assert.equal(closed.state, 'closed');
  assert.equal(closed.closed?.reason ?? closed.close_reason, 'discarded by the operator: out of scope for now', 'Discard asks for its reason');
  assert.match(messagesTo().at(-1).body, /discarded your mint proposal "Discard this one" \(q-[^)]+\): out of scope for now; nothing was minted/);
  // The review shows the draft itself, marked as the worker's.
  assert.ok(views.some((v) => v.title === 'Question' && /title Discard this one\ntype EN · from T-ORIGIN00001\nAbout Discard this one\.\nwhy found while working\nworker · unverified/.test(v.text)));

  // The interview: wt mint starts each step from the draft and passes the origin to the mint command.
  const agents = readFileSync(join(ROOT, 'ops/agents.zsh'), 'utf8');
  assert.match(agents, /fields=\("\$\{\(@0\)\$\(node "\$OPS_DIR\/morse_mint\.mjs" fields "\$ORBIT_MINT_DRAFT"\)\}"\)/);
  assert.match(agents, /--ghost='the task in a few words' \$\{d_title:\+--query=\$d_title\}/);
  assert.match(agents, /_wt_mint_desc "\$title" "\$d_desc"/);
  assert.match(agents, /json=\$\(ORBIT_MINT_ORIGIN=\$d_origin _orbit_worktree_env mint _orbit_cmd mint/);
  assert.match(agents, /Drafted by an agent through Morse\$\{d_unreviewed:\+ · unreviewed: edit it before minting\}/);
});
