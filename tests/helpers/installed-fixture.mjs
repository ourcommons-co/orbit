import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { hermeticGit } from './hermetic-git.mjs';
import { spawnExited } from './child-status.mjs';

export function installedFixture(t, branch = 'trunk') {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-behind-')));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const home = join(base, 'home'), origin = join(base, 'origin.git'), copy = join(home, 'orbit'), other = join(base, 'other');
  mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CACHE_HOME: join(home, '.cache'),
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Fixture\nemail = fixture@example.invalid\n');
  const git = (cwd, ...args) => {
    const r = spawnExited('git', ['-C', cwd, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git(base, 'init', '-q', '--bare', '-b', branch, origin); hermeticGit(origin);
  git(base, 'clone', '-q', '--no-hardlinks', origin, other); hermeticGit(other);
  writeFileSync(join(other, 'tool'), 'initial\n');
  git(other, 'add', '.'); git(other, 'commit', '-qm', 'initial'); git(other, 'push', '-qu', 'origin', branch);
  git(base, 'clone', '-q', '--no-hardlinks', origin, copy); hermeticGit(copy);
  // This copy follows its branch's head and holds no `orbit version`; tests/update-tags.test.mjs proves the tags.
  mkdirSync(join(copy, '.orbit'));
  writeFileSync(join(copy, '.orbit/config.json'), JSON.stringify({ update: { follow: 'main' } }));
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${copy}"\n# <<< orbit <<<\n`);
  const push = (n) => {
    for (let i = 0; i < n; i++) git(other, 'commit', '-q', '--allow-empty', '-m', `incoming ${i}`);
    git(other, 'push', '-q', 'origin', branch);
  };
  return { base, home, copy, origin, other, env, git, push, branch };
}
