// Derived from backlog-map.test.mjs: pure exports and isolated project fixtures.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { spawnExited } from './helpers/child-status.mjs';

async function listening() { return import('../ops/aristotle_listening.mjs'); }
function backlogProject(t) {
  const { root, env } = project(t);
  // Keep the canned reply independent of Node startup inside taskTitles' timeout.
  writeFileSync(join(root, 'backlog.sh'), `#!/bin/sh
printf '{"ok":true,"data":{"id":"%s","title":"Make tea"}}\\n' "$2"
`, { mode: 0o755 });
  const config = loadProject(root, { home: root });
  config.backlog = { cli: 'backlog.sh' };
  return { root, env, config };
}
function project(t, extra = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-voice-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: root };
  assert.equal(spawnExited('git', ['init', '-q', root], { env }).status, 0); hermeticGit(root);
  adoptFixture(root, { backlog: false, chain: false, adapter: false, extra });
  return { root, env };
}

test('listening preserves headings, Unicode, recommendation and nested pros/cons without mutating transcript', async () => {
  const { listeningText } = await listening();
  const source = '# Décision\n\n1. **Local** (recommended)\n   - Pro: no upload\n   - Con: 2 GB\n2. Remote\n   - Do not send secrets.\n\n[Read more](https://example.invalid/a)';
  const result = listeningText(source);
  for (const value of ['Décision', 'Option 1: Local (recommended)', 'Local (recommended): Pro: no upload', 'Local (recommended): Con: 2 GB', 'Option 2: Remote', 'Do not send secrets.', 'Read more']) assert.ok(result.includes(value), result);
  assert.doesNotMatch(result, /https:|\*\*|^#/m);
  assert.ok(source.includes('**Local**'));
});
test('tables retain headers, row labels, empty cells, escaped pipes and ambiguous cells', async () => {
  const { listeningText } = await listening();
  assert.equal(listeningText('| Choice | Benefit | Cost |\n|---|---|---|\n| A | fast | 2 |\n| B | | 3 |'), 'Choice: A. Benefit: fast. Cost: 2.\nChoice: B. Benefit: empty. Cost: 3.');
  const ambiguous = listeningText('| | Same | Same |\n|---|---|---|\n| x | a\\|b | no |\n| y | extra | cell | retained |');
  for (const v of ['Same', 'x', 'a|b', 'no', 'retained']) assert.ok(ambiguous.includes(v), ambiguous);
});
test('fenced and indented code becomes counted markers, never pronunciation or executable content', async () => {
  const { listeningText } = await listening();
  assert.equal(listeningText('Before\n```sh\nSQL\necho secret\n```\n\n    hidden()\n\nAfter'), 'Before\ncode block, 2 lines, skipped\ncode block, 1 lines, skipped\nAfter');
});
test('task names resolve from configured backlog and unavailable lookup is explicit', async t => {
  const { listeningText, taskTitles } = await listening();
  const { config, env } = backlogProject(t);
  const titles = taskTitles('NF-AAAAAAAAAAAA', config, { env });
  assert.equal(listeningText('Do NF-AAAAAAAAAAAA, not T-BBBBBBBBBBBB.', { titles }), 'Do Make tea, not unresolved task identifier.');
  config.backlog.cli = 'missing';
  const unavailable = taskTitles('NF-AAAAAAAAAAAA', config, { env });
  assert.deepEqual(unavailable, {});
  assert.equal(listeningText('Do NF-AAAAAAAAAAAA.', { titles: unavailable }), 'Do unresolved task identifier.');
});
test('BF-MWXLJTB63BL1: large task title lookup', async t => {
  const { listeningText, taskTitles } = await listening();
  const { root, config, env } = backlogProject(t);
  const id = 'NF-AAAAAAAAAAAA';
  const answer = JSON.stringify({ ok: true, data: { id, title: 'Make tea', summary: 'x'.repeat(145158) } });
  assert.ok(Buffer.byteLength(answer, 'utf8') > 65536);
  writeFileSync(join(root, 'answer.json'), answer);
  writeFileSync(join(root, 'backlog.sh'), '#!/bin/sh\ncat answer.json\n', { mode: 0o755 });
  const titles = taskTitles(id, config, { env });
  assert.equal(listeningText(`Do ${id}.`, { titles }), 'Do Make tea.');
  assert.deepEqual(titles, { [id]: 'Make tea' });
});
test('task names resolve when the fake backlog CLI starts slowly', async t => {
  const { listeningText, taskTitles } = await listening();
  const { root, config, env } = backlogProject(t);
  // Hold any Node-based fake before its body runs, beyond taskTitles' two-second deadline.
  const preload = join(root, 'slow-start.cjs');
  writeFileSync(preload, 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);\n');   // clock-allow: a start past taskTitles' 2 s deadline, which abandons the fake; the titles come from the fallback
  const titles = taskTitles('NF-AAAAAAAAAAAA', config, {
    env: { ...env, NODE_OPTIONS: `--require=${JSON.stringify(preload)}` },
  });
  assert.deepEqual(titles, { 'NF-AAAAAAAAAAAA': 'Make tea' });
  assert.equal(listeningText('Do NF-AAAAAAAAAAAA.', { titles }), 'Do Make tea.');
});
test('identifier omissions preserve negation, quantities, dates, versions and short numbers', async () => {
  const { listeningText } = await listening();
  const out = listeningText('Do not choose 123456789 or deadbeef12345678. Keep 1234, 2 GB, 12345678 bytes, 12%, v12.345.6789 and 2026-10-23.');
  assert.equal(out, 'Do not choose long identifier omitted or long identifier omitted. Keep 1234, 2 GB, 12345678 bytes, 12%, v12.345.6789 and 2026-10-23.');
});
test('known paths get labels; unknown paths become words', async () => {
  const { listeningText } = await listening();
  assert.equal(listeningText('Read `ops/tab_status.mjs` and src/longFile_name.js.', { paths: { 'ops/tab_status.mjs': 'tab status script' } }), 'Read tab status script and src long File name js.');
});
test('project pronunciation is isolated, optional and overrides defaults literally once', async t => {
  const { listeningText } = await listening();
  const a = project(t), b = project(t, { speech: { pronunciationFile: 'terms.json' } });
  writeFileSync(join(a.root, '.orbit/pronunciation.json'), JSON.stringify({ version: 1, entries: [{ term: 'SQL', say: 'structured query language' }, { term: 'SQL CLI', say: 'SQL tool' }, { term: 'C++', say: 'see plus plus' }, { term: '(a+)+', say: 'literal' }] }));
  writeFileSync(join(b.root, 'terms.json'), JSON.stringify({ version: 1, entries: [{ term: 'SQL', say: 'ess cue ell' }] }));
  const first = loadProject(a.root, { home: a.root }), second = loadProject(b.root, { home: b.root });
  assert.equal(first.speech.pronunciationFile, join(a.root, '.orbit/pronunciation.json'));
  assert.equal(listeningText('SQL CLI, SQL, NoSQL, C++ and (a+)+.', { pronunciation: first.speech.entries }), 'SQL tool, structured query language, NoSQL, see plus plus and literal.');
  assert.equal(listeningText('SQL', { pronunciation: second.speech.entries }), 'ess cue ell');
  rmSync(join(a.root, '.orbit/pronunciation.json'));
  assert.equal(listeningText('CLI', { pronunciation: loadProject(a.root, { home: a.root }).speech.entries }), 'command line interface');
});
test('loadProject rejects malformed pronunciation schemas, traversal and symlink escape with the key', t => {
  const { root } = project(t);
  for (const body of ['{', '{}', '{"version":2,"entries":[]}', '{"version":1,"entries":[{"term":"","say":"x"}]}', '{"version":1,"entries":[{"term":"x","say":"y","regex":true}]}']) {
    writeFileSync(join(root, '.orbit/pronunciation.json'), body);
    assert.throws(() => loadProject(root, { home: root }), /speech.pronunciationFile/);
  }
  rmSync(join(root, '.orbit/pronunciation.json'));
  const outside = project(t);
  symlinkSync(outside.root, join(root, 'outside'));
  for (const file of ['../escape.json', '/absolute.json', 'outside/missing.json']) {
    adoptFixture(root, { backlog: false, chain: false, adapter: false, extra: { speech: { pronunciationFile: file } } });
    assert.throws(() => loadProject(root, { home: root }), /speech.pronunciationFile/);
  }
});

const worker = resolve('tests/fixtures/aristotle-worker.mjs');
const player = resolve('tests/fixtures/aristotle-player.mjs');
async function client(t, mode = 'ok', options = {}) {
  const { SpeechClient } = await import('../ops/aristotle_speech.mjs');
  const { root, env } = project(t);
  const log = join(root, 'playback.jsonl');
  const speech = new SpeechClient({ worker: [process.execPath, worker, mode, `${log}.worker`], player: [process.execPath, player, log], cacheRoot: root, env, timeoutMs: 1500, ...options });
  t.after(() => speech.close());
  return { speech, root, log };
}
test('spawned worker speech is ordered, serialized, limited to one prefetch and cleaned on exit', async t => {
  const { speech, root, log } = await client(t, 'ok');
  await speech.speak('One. Two. Three.');
  const rows = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(r => r.event), ['start', 'end', 'start', 'end', 'start', 'end']);
  assert.deepEqual(rows.filter(r => r.event === 'start').map(r => r.sample), [1000, 2000, 3000]);
  await speech.close();
  const { readdirSync } = await import('node:fs');
  assert.equal(readdirSync(root).filter(f => f.startsWith('aristotle-audio-')).length, 0);
});
for (const mode of ['truncated', 'silent', 'oversize', 'wrong-id', 'crash', 'timeout', 'bad-version']) {
  test(`client refuses ${mode} worker output without playback`, async t => {
    const { speech, log } = await client(t, mode, { timeoutMs: 300 });
    await assert.rejects(speech.speak('One.'), /coverage|silent|bound|identifier|exited|timeout|protocol/i);
    const { existsSync } = await import('node:fs');
    assert.equal(existsSync(log), false);
  });
}
test('missing worker is an actionable setup state', async t => {
  const { speech } = await client(t, 'ok', { worker: ['/missing-aristotle-worker'] });
  await assert.rejects(speech.speak('Hello.'), /setup.*ARISTOTLE-VOICE/i);
});
test('Stop cancels playback and prefetched speech; a new request restarts a fresh worker', async t => {
  const { speech, log } = await client(t, 'delayed');
  const pending = speech.speak('One. Two. Three.');
  const rejected = assert.rejects(pending, /stopped/);
  const { existsSync } = await import('node:fs');
  const until = Date.now() + 2000;
  while (!existsSync(log) && Date.now() < until) await new Promise(r => setTimeout(r, 10));
  assert.ok(existsSync(log));
  await assert.rejects(speech.speak('Concurrent.'), /busy/);
  await speech.stop();
  await rejected;
  await new Promise(r => setTimeout(r, 200));
  assert.equal(readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse).filter(r => r.event === 'start').length, 1);
  await speech.speak('Again.');
});
test('request text and sentence sizes are bounded before spawning', async t => {
  const { speech } = await client(t);
  await assert.rejects(speech.speak('x'.repeat(17000)), /bound/);
  await assert.rejects(speech.speak('word '.repeat(300)), /sentence/);
});

test('only one sentence is prefetched while the real player process is held', async t => {
  const { speech, log } = await client(t);
  writeFileSync(`${log}.hold`, 'hold');
  const speaking = speech.speak('One. Two. Three. Four.');
  const { existsSync } = await import('node:fs');
  const until = Date.now() + 3000;
  while ((!existsSync(`${log}.worker`) || readFileSync(`${log}.worker`, 'utf8').trim().split('\n').length < 2) && Date.now() < until) await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(readFileSync(`${log}.worker`, 'utf8').trim().split('\n').map(JSON.parse).map(r => r.text), ['One.', 'Two.']);
  rmSync(`${log}.hold`);
  await speaking;
});
test('close during playback cancels the utterance and removes the audio directory before returning', async t => {
  const { speech, log, root } = await client(t);
  writeFileSync(`${log}.hold`, 'hold');
  const result = assert.rejects(speech.speak('One. Two.'), /stopped/);
  const { existsSync, readdirSync } = await import('node:fs');
  const until = Date.now() + 2000;
  while (!existsSync(log) && Date.now() < until) await new Promise(r => setTimeout(r, 10));
  assert.ok(existsSync(log));
  await speech.close();
  assert.equal(readdirSync(root).filter(f => f.startsWith('aristotle-audio-')).length, 0);
  await result;
  await assert.rejects(speech.speak('Later.'), /closed/);
});
test('opaque identifiers and known bare paths keep labels without losing meaningful quantities', async () => {
  const { listeningText } = await listening();
  assert.equal(listeningText('Do not use 123e4567-e89b-12d3-a456-426614174000. Read README.md with 12345678 records and 12345678%.' , { paths: { 'README.md': 'read me guide' } }), 'Do not use long identifier omitted. Read read me guide with 12345678 records and 12345678%.');
});

test('nested Markdown links, reference links and list code preserve speech content without destinations or code', async () => {
  const { listeningText } = await listening();
  const source = 'Read [the guide](https://example.invalid/a_(b)) and [details][ref].\n\n[ref]: https://example.invalid/hidden\n\n1. Local\n    ```sh\n    rm important\n    ```\n\nUse _care_, not **force**.';
  const out = listeningText(source);
  assert.match(out, /^Read the guide and details\./);
  assert.ok(out.includes('code block, 1 lines, skipped'), out);
  assert.ok(out.includes('Use care, not force.'), out);
  assert.doesNotMatch(out, /https:|rm important|\[ref\]|\) and/);
});
test('listening source bound counts UTF-8 bytes', async () => {
  const { listeningText } = await listening();
  assert.throws(() => listeningText('é'.repeat(40000)), /bound/);
});

test('tables keep first-column units and single-column headers', async () => {
  const { listeningText } = await listening();
  assert.equal(listeningText('| Time (ms) | Status |\n|---|---|\n| 150 | failed |'), 'Time (ms): 150. Status: failed.');
  assert.equal(listeningText('| Total |\n|---|\n| 2 |'), 'Total: 2.');
});
test('numeric fractions and slash dates are not paths; large monetary and measured quantities survive', async () => {
  const { listeningText } = await listening();
  const text = 'The probability is 1/2 on 2026/10/23. The budget is $12345678, not $23456789. Keep 12345678 requests, 12345678 euros and 12345678 °C.';
  assert.equal(listeningText(text), text);
});
test('list context survives continuation prose while nested indented code is omitted', async () => {
  const { listeningText } = await listening();
  const out = listeningText('1. Choice\n   Continuation\n   - Pro: quick\n   - Con: costly\n\n       do_not_read_secret()\n\n2. Remote');
  assert.ok(out.includes('Choice: Pro: quick'), out);
  assert.ok(out.includes('Choice: Con: costly'), out);
  // Code is indented relative to the top-level option, after its nested list ends.
  assert.doesNotMatch(listeningText('1. Local\n\n       do_not_read_secret()\n\n2. Remote'), /do_not_read_secret/);
});
