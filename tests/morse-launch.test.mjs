// Headless enrollment must use the installed harness build for qualification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { makeProject } from './helpers/project.mjs';
import { morseLaunch } from '../lib/morse/launch.mjs';
import { recordQualification } from '../lib/morse/capabilities.mjs';
import { load } from '../lib/morse/store.mjs';

test('headless briefs advertise Morse enrollment for Claude and Codex only', (t) => {
  const repo = makeProject({ patch: config => { config.morse = { enabled: true }; } });
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const task = { id: 'T-7K3M9P2Q4R5W', title: 'Fixture' };
  for (const provider of ['claude', 'codex', 'mirror']) {
    const result = spawnExited(process.execPath, [join(import.meta.dirname, '../ops/task_brief.mjs'), task.id, provider, repo, '', '', '', '', 'headless'], {
      env: { ...withoutOrbitEnv(), HOME: repo }, input: JSON.stringify({ data: [task] }), encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(/^## Morse$/m.test(result.stdout), provider !== 'mirror', provider);
  }
});

test('only briefs for launches Morse enrolls offer propose-mint', async (t) => {
  const task = { id: 'T-7K3M9P2Q4R5W', title: 'Fixture' };
  for (const enabled of [true, false]) {
    const repo = makeProject({ patch: config => { config.morse = { enabled }; } });
    t.after(() => rmSync(repo, { recursive: true, force: true }));
    for (const provider of ['claude', 'codex', 'mirror']) for (const headless of [false, true]) {
      await t.test(`${provider}, ${headless ? 'headless' : 'interactive'}, Morse ${enabled ? 'on' : 'off'}`, () => {
        const result = spawnExited(process.execPath, [join(import.meta.dirname, '../ops/task_brief.mjs'), task.id, provider, repo, '', '', '', '', ...(headless ? ['headless'] : [])], {
          env: { ...withoutOrbitEnv(), HOME: repo }, input: JSON.stringify({ data: [task] }), encoding: 'utf8',
        });
        assert.equal(result.status, 0, result.stderr);
        const expected = enabled && (provider === 'claude' || (provider === 'codex' && headless));
        assert.equal(result.stdout.includes('propose-mint'), expected);
        if (expected) assert.match(result.stdout, /## Found work\n(?:(?!\n## )[\s\S])*orbit morse propose-mint/);
      });
    }
  }
});

test('a headless launch enrolls with its harness version', async (t) => {
  for (const provider of ['claude', 'codex']) for (const available of [true, false]) {
    await t.test(`${provider}: ${available ? 'installed' : 'failed read'}`, (t) => {
      const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-launch-')));
      t.after(() => rmSync(base, { recursive: true, force: true }));
      const repo = join(base, 'repo'), home = join(base, 'home'), bin = join(base, 'bin');
      mkdirSync(join(repo, '.orbit'), { recursive: true });
      mkdirSync(home); mkdirSync(bin);
      symlinkSync(execFileSync('which', ['git'], { encoding: 'utf8' }).trim(), join(bin, 'git'));
      execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
      writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true } }));
      const version = provider === 'claude' ? '2.1.311 (Claude Code)' : 'codex-cli 0.167.0';
      writeFileSync(join(bin, provider), `#!/bin/sh\n${available ? `printf '  ${version}\\n'` : 'exit 1'}\n`, { mode: 0o755 });
      if (provider === 'claude') recordQualification({ harness: provider, mode: 'headless', capability: 'pause', version, evidence: 'fixture', home });
      const env = { ...withoutOrbitEnv(), HOME: home, PATH: bin };
      const result = morseLaunch({ id: 'run', provider, worktree: repo }, { env, home });
      assert.equal(result.error, null);
      const ref = Object.values(load(join(repo, '.orbit', 'morse')).state.sessions)[0].ref;
      assert.equal(ref.version, available ? version : null);
      if (provider === 'claude') assert.equal(ref.capabilities.includes('pause'), available);
    });
  }
});

test('a headless Codex launch enrolls in the mode morse.codex names: exec unless app-server', async (t) => {
  for (const codex of [undefined, 'exec', 'app-server']) {
    await t.test(String(codex), (t) => {
      const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-launch-')));
      t.after(() => rmSync(base, { recursive: true, force: true }));
      const repo = join(base, 'repo'), home = join(base, 'home'), bin = join(base, 'bin');
      mkdirSync(join(repo, '.orbit'), { recursive: true });
      mkdirSync(home); mkdirSync(bin);
      symlinkSync(execFileSync('which', ['git'], { encoding: 'utf8' }).trim(), join(bin, 'git'));
      execFileSync('git', ['init', '-q', repo]); hermeticGit(repo);
      writeFileSync(join(repo, '.orbit', 'config.json'), JSON.stringify({ morse: { enabled: true, ...(codex ? { codex } : {}) } }));
      writeFileSync(join(bin, 'codex'), "#!/bin/sh\nprintf 'codex-cli 0.169.0\\n'\n", { mode: 0o755 });
      const result = morseLaunch({ id: 'run', provider: 'codex', worktree: repo }, { env: { ...withoutOrbitEnv(), HOME: home, PATH: bin }, home });
      const mode = codex === 'app-server' ? 'app-server' : 'exec';
      assert.deepEqual([result.error, result.mode, result.version], [null, mode, 'codex-cli 0.169.0']);
      assert.equal(Object.values(load(join(repo, '.orbit', 'morse')).state.sessions)[0].ref.mode, mode);
    });
  }
});
