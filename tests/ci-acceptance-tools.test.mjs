// Exercise the workflow's actual setup script without root or network access, then the real acceptance CLI.
// Only package-manager/privileged boundaries are replaced; no host rg can leak into the fixture PATH.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const workflow = parse(readFileSync(join(ROOT, '.github/workflows/test.yml'), 'utf8'));
const setup = workflow.jobs.test.steps.find(s => s.name === 'install Linux encoder confinement runtime');
const CHECK = "rg -Fq '## FOR YOU attention rows' docs/OPS-MENU.md";
const quote = s => `'${s.replaceAll("'", "'\\''")}'`;

function fixture(t, mode = 'success') {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-ci-acceptance-tools-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin'), repo = join(dir, 'repo'), home = join(dir, 'home');
  for (const path of [bin, repo, home]) mkdirSync(path);
  const env = {
    PATH: bin, HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
    FIXTURE_DIR: dir, INSTALL_MODE: mode,
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = CI Tools Test\n\temail = ci@example.invalid\n[commit]\n\tgpgsign = false\n');
  // A closed allowlist, not a prefix on the developer's PATH (which may already contain rg).
  for (const [name, path] of Object.entries({ node: process.execPath, git: '/usr/bin/git', sh: '/bin/sh', env: '/usr/bin/env' })) {
    symlinkSync(path, join(bin, name));
  }
  const executable = (path, text) => writeFileSync(path, text, { mode: 0o755 });
  executable(join(bin, 'sudo'), '#!/bin/sh\nexec "$@"\n');
  executable(join(bin, 'apt-get'), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const args = process.argv.slice(2), dir = process.env.FIXTURE_DIR;
fs.appendFileSync(path.join(dir, 'setup.log'), JSON.stringify({ args, needrestart: process.env.NEEDRESTART_SUSPEND ?? null }) + '\\n');
if (args[0] === 'update') process.exit(0);
if (args[0] !== 'install' || args[1] !== '-y') process.exit(2);
if (process.env.INSTALL_MODE === 'failure') process.exit(100);
if (args.slice(2).includes('ripgrep') && process.env.INSTALL_MODE !== 'missing') {
  fs.symlinkSync(path.join(dir, 'package-rg'), path.join(dir, 'bin/rg'));
}
`);
  writeFileSync(join(dir, 'bwrap-userns-restrict'), '# fixture profile\n');
  executable(join(bin, 'dpkg-query'), '#!/bin/sh\nprintf "%s/bwrap-userns-restrict\\n" "$FIXTURE_DIR"\n');
  executable(join(bin, 'apparmor_parser'), '#!/bin/sh\nprintf "profile-reload\\n" >> "$FIXTURE_DIR/setup.log"\n');
  // A package payload for just the rg operations under test. grep performs the real fixed-string lookup;
  // neither setup nor the acceptance runner nor the resulting criterion outcome is stubbed.
  executable(join(dir, 'package-rg'), `#!/bin/sh
if [ "$#" -eq 1 ] && [ "$1" = --version ]; then
  printf 'ripgrep fixture\\n'
  exit 0
fi
[ "$#" -eq 3 ] && [ "$1" = -Fq ] || exit 2
exec /usr/bin/grep "$@"
`);
  mkdirSync(join(repo, '.orbit'));
  mkdirSync(join(repo, 'bin'));
  mkdirSync(join(repo, 'docs'));
  mkdirSync(join(repo, 'backlog/archive'), { recursive: true });
  writeFileSync(join(repo, '.orbit/config.json'), JSON.stringify({
    orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] },
    backlog: { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' },
  }));
  executable(join(repo, 'bin/backlog'), `#!/bin/sh\nexec node ${quote(join(ROOT, 'ops/backlog_cli.mjs'))} "$@"\n`);
  writeFileSync(join(repo, 'docs/OPS-MENU.md'), '## FOR YOU attention rows\n');
  const run = (command, args) => spawnExited(command, args, { cwd: repo, env, encoding: 'utf8' });
  const git = (...args) => {
    const r = run('git', args);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main'); hermeticGit(repo);
  git('add', '-A'); git('commit', '-q', '-m', 'base');
  const base = git('rev-parse', 'HEAD');
  writeFileSync(join(repo, 'backlog/archive/t-000000000001.md'), `---
id: T-000000000001
title: Fixture documentation check
type: T
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-26
acceptance_criteria:
  - id: AC1
    covers: docs-updated
    text: The documented heading exists
    check:
      command: ${JSON.stringify(CHECK)}
      expected_exit: 0
---
Fixture task.
`);
  git('add', '-A'); git('commit', '-q', '-m', 'close task');
  const head = git('rev-parse', 'HEAD');
  const script = join(dir, 'setup.sh');
  writeFileSync(script, setup.run);
  const audit = () => {
    const out = join(dir, 'evidence.json');
    const r = run(process.execPath, [join(ROOT, 'ops/acceptance_evidence.mjs'), '--base', base, '--head', head, '--out', out]);
    assert.equal(r.status, 0, r.stdout + r.stderr); // A failing criterion remains advisory.
    const report = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(report.records.length, 1);
    const record = report.records[0];
    assert.equal(record.criteria.length, 1);
    assert.equal(record.criteria[0].command, CHECK);
    return { r, record, criterion: record.criteria[0] };
  };
  return { dir, repo, run, audit, setup: () => run('/bin/bash', ['-e', script]) };
}

test('Ubuntu setup makes an rg documentation criterion pass when the initial PATH has no ripgrep', t => {
  const f = fixture(t);
  const before = f.audit();
  assert.equal(before.criterion.exit, 127);
  assert.equal(before.criterion.outcome, 'fail');
  assert.equal(before.record.disposition, 'not-accepted');
  assert.match(before.r.stderr, /rg: (?:command )?not found/);
  const setup = f.setup();
  assert.equal(setup.status, 0, setup.stdout + setup.stderr);
  const after = f.audit();
  assert.equal(after.criterion.exit, 0, after.r.stdout + after.r.stderr);
  assert.equal(after.criterion.outcome, 'pass');
  assert.equal(after.record.disposition, 'accepted');
  assert.deepEqual(readFileSync(join(f.dir, 'setup.log'), 'utf8').trim().split('\n'), [
    JSON.stringify({ args: ['update'], needrestart: null }),
    JSON.stringify({ args: ['install', '-y', 'bubblewrap', 'python3-venv', 'apparmor', 'apparmor-profiles', 'shellcheck', 'zsh', 'ripgrep'], needrestart: '1' }),
    'profile-reload',
  ]);
  // The package payload must actually check the file, never manufacture a passing criterion.
  writeFileSync(join(f.repo, 'docs/OPS-MENU.md'), 'a different heading\n');
  const absent = f.audit();
  assert.equal(absent.criterion.exit, 1);
  assert.equal(absent.criterion.outcome, 'fail');
  assert.equal(absent.record.disposition, 'not-accepted');
});

for (const [mode, exit] of [['missing', 127], ['failure', 100]]) {
  test(`Ubuntu setup fails when ripgrep installation is ${mode}, and the audit cannot claim a pass`, t => {
    const f = fixture(t, mode);
    const setup = f.setup();
    assert.equal(setup.status, exit, setup.stdout + setup.stderr);
    if (mode === 'missing') assert.match(setup.stderr, /rg: (?:command )?not found/);
    else assert.doesNotMatch(readFileSync(join(f.dir, 'setup.log'), 'utf8'), /profile-reload/, 'installer failure stops setup immediately');
    // Diagnostic invocation after failed setup: CI would stop before this step, but the audit must still
    // report the missing tool honestly if invoked independently.
    const audit = f.audit();
    assert.equal(audit.criterion.exit, 127);
    assert.equal(audit.criterion.outcome, 'fail');
    assert.equal(audit.record.disposition, 'not-accepted');
  });
}
