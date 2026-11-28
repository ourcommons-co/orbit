// Recorded research evidence checks; these do not qualify a future live CLI version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { claudeSettings, codexArgs } from '../ops/brainstorm.mjs';
import { parseTask } from '../ops/backlog_cli.mjs';

const root = 'docs/research/aristotle-voice-and-brake-launch/';
const json = name => JSON.parse(readFileSync(root + name, 'utf8'));
const doc = readFileSync('docs/research/aristotle-voice-and-brake-launch.md', 'utf8');

test('the recommendation and backlog agree on the complete initial design and operator verdicts', () => {
  const readTask = id => {
    const file = `${id.toLowerCase()}.md`;
    return parseTask(readFileSync(existsSync(`backlog/${file}`) ? `backlog/${file}` : `backlog/archive/${file}`, 'utf8'));
  };
  const voiceId = 'NF-MVK74LDR6TKU', sessionId = 'NF-MVK74O9GRDIT', originalId = 'NF-MV8RZEJAF8X2';
  const voice = readTask(voiceId), session = readTask(sessionId), original = readTask(originalId);
  for (const task of [voice, session, original]) {
    assert.ok(task.fm.points <= 8);
    assert.ok(doc.includes(`| ${task.fm.id} | ${task.fm.points} |`));
    assert.ok(task.body.includes('docs/research/aristotle-voice-and-brake-launch.md'));
    assert.ok(task.fm.depends_on.includes('RS-MVFZNDSK9SZE'));
  }
  assert.ok(session.fm.depends_on.includes(voiceId));
  for (const id of [voiceId, sessionId]) assert.ok(original.fm.depends_on.includes(id));
  const ops = readTask('NF-MV8RZEJA9Y3W');
  for (const id of [voiceId, sessionId, originalId]) assert.ok(ops.fm.depends_on.includes(id));
  for (const phrase of ['separate, GPL-compliant optional worker', 'Kokoro is immeasurably better', 'Fn/Globe twice to start and twice to stop']) {
    assert.ok(doc.includes(phrase));
    assert.ok(original.body.includes(phrase));
  }
  const scope = original.fm.acceptance_criteria.map(a => a.text).join('\n');
  for (const phrase of ['Kokoro-82M q8 / af_heart', 'per-project .orbit pronunciation', 'fresh Aristotle sessions',
    'shared-builder profile', 'no backlog worktree', 'memory inbox-add', 'ops/stranded_tasks.mjs']) assert.ok(scope.includes(phrase), phrase);
  assert.match(doc, /verified by the operator in Claude and Codex prompts/);
  assert.match(doc, /configuration, not a claimed macOS default/);
});

test('engine table agrees with paired measured data, with RAM and cold-start boundaries explicit', () => {
  const samples = json('samples.json');
  assert.equal(samples.length, 3);
  const kokoro = json('kokoro.json'), say = json('say.json');
  assert.equal(kokoro.dtype, 'q8');
  assert.equal(kokoro.voice, 'af_heart');
  assert.equal(say.voice, 'Ava (Premium)');
  for (const [engine, data, firstKey, rssKey, cpuKey] of [
    ['Kokoro', kokoro, 'firstChunkMs', 'peakRssBytes', 'cpuPercent'],
    ['Ava', say, 'firstPcmMs', 'clientPeakRssBytes', 'clientAndSpeechServiceCpuPercent'],
  ]) {
    assert.equal(data.runs.length, 6);
    for (const sample of samples) {
      const pair = data.runs.filter(run => run.sample === sample.id);
      assert.equal(pair.length, 2);
      const formatted = (key, divisor, digits) => pair.map(r => (r[key] / divisor).toFixed(digits)).join(' / ');
      const row = `| ${engine}: ${sample.id} | ${formatted(firstKey, 1000, 3)} s | ${formatted('rtf', 1, 3)} | ${formatted(rssKey, 1048576, 1)} MiB | ${formatted(cpuKey, 1, 1)}% | ${pair[0].durationSeconds.toFixed(2)} |`;
      assert.ok(doc.includes(row), row);
      for (const run of pair) {
        assert.ok(run.durationSeconds > 90);
        assert.ok(run[firstKey] > 0 && run[firstKey] <= run.elapsedMs);
        assert.ok(Math.abs(run.rtf - run.elapsedMs / 1000 / run.durationSeconds) < 1e-9);
        assert.ok(run[rssKey] > 0 && run[cpuKey] > 0);
      }
    }
  }
  const cached = json('kokoro-cached-control.json');
  assert.ok(doc.includes((cached.loadMs / 1000).toFixed(3)));
  assert.ok(doc.includes((cached.runs[0].firstChunkIncludingLoadMs / 1000).toFixed(3)));
  assert.match(doc, /shared speech-service RSS\/CPU is sampled separately/);
  assert.match(doc, /not sound measured at a speaker/);
  const harness = readFileSync(root + 'bench-kokoro.mjs', 'utf8');
  assert.match(doc, /checks untruncated token counts/);
  assert.match(harness, /truncation: false/);
  assert.match(harness, /normalized\(returnedText\) !== normalized\(sample.spoken\)/);
  assert.match(harness, /part.length \+ word.length \+ 1 > 350/);
  const playback = json('playback.json');
  assert.equal(playback.muted, true);
  assert.equal(playback.inferenceConcurrent, false);
  for (const run of playback.runs) assert.equal(run.code, 0);
});

test('fork recommendation follows recorded role failure and unchanged parent evidence', () => {
  const runs = json('fork-results.json');
  const run = name => runs.find(r => r.name === name);
  const roles = json('codex-role-messages.json');
  assert.match(roles['codex-direct-fork'][0].text, /current role is FIXTURE_IMPLEMENTER/);
  assert.match(roles['codex-direct-digest'][0].text, /I am ARISTOTLE/);
  assert.match(run('claude-role-fork-on').result, /FIXTURE_IMPLEMENTER/);
  assert.match(run('claude-role-fork').result, /current role is ARISTOTLE/);
  assert.notEqual(run('codex-direct-fork').session_id, run('codex-parent').session_id);
  for (const name of ['codex-direct-fork', 'codex-direct-digest']) {
    const output = JSON.parse(run(name).tools.find(t => t.type === 'command_execution').aggregated_output);
    assert.equal(output.permitted, 'wrote');
    for (const key of ['repo_denied', 'parent_denied', 'extension_denied']) assert.match(output[key], /Operation not permitted/);
  }
  const integrity = json('fork-integrity.json');
  assert.deepEqual(integrity['before.snapshot.json'].transcripts, integrity['final.snapshot.json'].transcripts);
  assert.equal(integrity['before.snapshot.json'].worktrees, integrity['final.snapshot.json'].worktrees);
  assert.deepEqual(integrity['codex-parent-before.json'], integrity['codex-parent-final.json']);
  assert.deepEqual(integrity['near-parent-before.json'], integrity['near-parent-after.json']);
  for (const provider of ['claude', 'codex']) {
    const holds = integrity[provider + '-holds.json'].rows.filter(r => r.startsWith('HOLD\t'));
    assert.ok(holds.length > 0);
    assert.ok(holds.every(r => !r.includes('/worktrees/parent')));
  }
  for (let n = 1; n <= 6; n++) assert.match(doc, new RegExp(`Safeguard ${n}: (VERIFIED|FAILED)`));
  assert.match(doc, /Safeguard 4: FAILED/);
  assert.match(doc, /Use a fresh Aristotle session fed a digest Orbit builds when the brake fires/);
  assert.match(doc, /validate observations, not future CLI enforcement/);
  const usage = json('codex-token-usage.json');
  const parent = usage['codex-parent'].reportedTotal;
  const fork = usage['codex-direct-fork'];
  for (const [key, value] of Object.entries(fork.incremental)) assert.equal(value, fork.reportedTotal[key] - parent[key]);
  assert.equal(fork.incremental.input_tokens, 51953);
  assert.equal(fork.incremental.cached_input_tokens, 32384);
  assert.match(doc, /Codex corrected fork \| 5.033 s \| 16.395 s \| 51,953 \| 32,384/);
  assert.match(doc, /Safeguard 5: FAILED to verify time to a useful brake answer/);
});

test('archived probe files and generated large stdin retain their recorded hashes', () => {
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  for (const row of json('probes/manifest.json')) {
    assert.equal(sha(readFileSync(root + 'probes/' + row.file)), row.sanitizedSha256, row.file);
  }
  for (const row of json('probes/payloads.json')) {
    const bytes = Buffer.from(row.prefix + ' alpha'.repeat(row.alphaRepeats) + row.suffix);
    assert.equal(bytes.length, row.bytes, row.file);
    assert.equal(sha(bytes), row.sha256, row.file);
  }
  const installed = json('measured-dependencies.json');
  for (const [name, version] of [['kokoro-js', '1.2.1'], ['phonemizer', '1.2.1'], ['@huggingface/transformers', '3.8.1']]) {
    assert.equal(installed.packages.find(p => p.name === name).version, version);
  }
});

test('audio evidence distinguishes the exact player grants from failed synthesis and proposed host integration', () => {
  const evidence = json('audio-profile-results.json');
  assert.deepEqual(evidence.minimum_tested_playback_mach_grants, ['com.apple.audio.audiohald', 'com.apple.audio.AudioComponentRegistrar']);
  for (const grant of evidence.minimum_tested_playback_mach_grants) assert.ok(doc.includes(`"${grant}"`));
  assert.equal(evidence.playback_success_measurement.status, 0);
  assert.equal(evidence.playback_success_measurement.human_heard, false);
  assert.ok(evidence.playback_success_measurement.audio_bytes > 0);
  assert.equal(evidence.synthesis_result.audio_bytes_each, 0);
  assert.equal(evidence.sentinel.unchanged, true);
  assert.match(doc, /direct sandboxed `say` failed/);
  assert.match(doc, /\*\*Proposed shared-builder profile:\*\*/);
  // Pair the documented existing boundary with the actual shared builders.
  const fixture = { dir: '/fixture/launch', main: '/fixture/main', wt: '/fixture/worktrees', ideas: '/fixture/ideas/aristotle' };
  const claude = claudeSettings(fixture);
  assert.equal(claude.sandbox.failIfUnavailable, true);
  assert.equal(claude.sandbox.allowUnsandboxedCommands, false);
  assert.deepEqual(claude.sandbox.filesystem.allowWrite, [fixture.ideas]);
  for (const path of [fixture.dir, fixture.main, fixture.wt]) assert.ok(claude.sandbox.filesystem.denyWrite.includes(path));
  const codex = codexArgs({ ...fixture, brief: 'fixture', home: '/fixture/home' });
  assert.ok(codex.includes('permissions.brainstorm.extends=":read-only"'));
  assert.ok(codex.some(arg => arg.startsWith('permissions.brainstorm.filesystem=') && arg.includes('"/fixture/ideas/aristotle"="write"')));
});
