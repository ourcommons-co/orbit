// R2 (docs/research/test-reliability.md): a repository a test creates is hermetic. Git's detached auto-maintenance,
// started by a commit, fetch or push, kept writing into fixtures after their test ended (BF-MUZGHYVXR4BB,
// BF-MV4B83QN7SQY, BF-MVFC51PRDC2J), so every fixture `git init` or `git clone` is followed on the same line by
// hermeticGit(dir), before the repository's first commit, fetch or push; a clone also passes --no-hardlinks, so the
// source's maintenance cannot rewrite objects the clone shares. tests/static-safety.test.mjs ('fixture git is
// hermetic') holds the rule; tests/helpers/hermetic-git.sh is the same helper for shell tests.
import { execFileSync } from 'node:child_process';
import { hermeticEnv } from './hermetic-env.mjs';

export const HERMETIC_GIT_CONFIG = [['maintenance.auto', 'false'], ['gc.auto', '0']];

/** Turn automatic maintenance and gc off in the repository at dir (a checkout or a bare one). Returns dir. */
export function hermeticGit(dir, { env = hermeticEnv() } = {}) {
  for (const [key, value] of HERMETIC_GIT_CONFIG) execFileSync('git', ['-C', dir, 'config', key, value], { env, stdio: 'pipe' });
  return dir;
}
