#!/usr/bin/env node
// macos_runner_check.mjs: does this machine qualify as the owned macOS runner (docs/BATCH.md, "Switching on an owned macOS
// runner")? Run it on the candidate, as the account the runner will use, from a checkout of Orbit; it needs no installed copy.
//
//   node ops/macos_runner_check.mjs [--work <runner work folder>] [--json]
//
// Exit 0 only when every requirement holds. Otherwise exit 1, with each failed requirement on its own "FAIL" line (or in the
// --json object's requirements). The work folder defaults to ~/actions-runner/_work. Two environment names exist for tests:
// MACOS_RUNNER_CHECK_PLATFORM replaces the platform name, and the osascript and sandbox-exec probes run whatever is first on PATH.
import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { installedCopies } from '../plugin/lib/installed.mjs';

const onPath = (name, env) => (env.PATH ?? '').split(delimiter).filter(Boolean).some(dir => {
  try { accessSync(join(dir, name), constants.X_OK); return statSync(join(dir, name)).isFile(); } catch { return false; }
});
const run = (cmd, args, env) => spawnSync(cmd, args, { env, encoding: 'utf8', timeout: 20_000 }); // safety-allow: argument-array probes of fixed tools, no shell

// A seatbelt profile that denies everything except what a child needs to start and read.
const PROFILE = '(version 1)(deny default)(allow process-exec)(allow process-fork)(allow file-read*)(allow sysctl-read)';

/** Every requirement, in order, as { id, ok, detail }. detail says what to fix when ok is false. Pure of the machine but for what it probes. */
export function checkRunner({ env = process.env, home = homedir(), work = join(home, 'actions-runner', '_work'), platform = env.MACOS_RUNNER_CHECK_PLATFORM || process.platform } = {}) {
  const out = [];
  const req = (id, ok, detail) => out.push({ id, ok: Boolean(ok), detail: ok ? '' : detail });

  req('darwin', platform === 'darwin', `the platform is ${platform}, not Darwin`);

  let nodeVersion = '';
  if (onPath('node', env)) { const r = run('node', ['--version'], env); nodeVersion = r.status === 0 ? r.stdout.trim() : ''; }
  const major = Number(nodeVersion.match(/^v?(\d+)\./)?.[1]);
  req('node', major >= 22, nodeVersion ? `node ${nodeVersion} on PATH is older than 22` : 'node 22 or newer is not on PATH');
  for (const [id, bin] of [['git', 'git'], ['zsh', 'zsh'], ['python3', 'python3'], ['ripgrep', 'rg'], ['shellcheck', 'shellcheck']]) {
    req(id, onPath(bin, env), `${bin} is not on PATH`);
  }

  if (!onPath('osascript', env)) req('osascript', false, 'osascript is not on PATH');
  else { const r = run('osascript', ['-e', 'return 1'], env); req('osascript', r.status === 0, `osascript did not compile a one-line script: ${(r.stderr || 'no output').trim()}`); }

  if (!onPath('sandbox-exec', env)) req('sandbox-exec', false, 'sandbox-exec is not on PATH');
  else { const r = run('sandbox-exec', ['-p', PROFILE, '/usr/bin/true'], env); req('sandbox-exec', r.status === 0, `sandbox-exec did not run a child under a deny-default profile: ${(r.stderr || 'no output').trim()}`); }

  let leftovers = null;
  try { leftovers = existsSync(work) ? readdirSync(work) : []; } catch (e) { leftovers = [`unreadable: ${e.code ?? e.message}`]; }
  req('work-folder', leftovers.length === 0, `${work} is not empty (${leftovers.slice(0, 3).join(', ')}${leftovers.length > 3 ? ', ...' : ''}): a runner must start every job clean`);

  let copies = [];
  try { copies = installedCopies({ home }); } catch (e) { copies = [`unreadable registry: ${e.message}`]; }
  req('installed-orbit', copies.length === 0, `this account has an installed Orbit copy (${copies.join(', ')}): the runner account holds none`);
  const gh = existsSync(join(home, '.config', 'gh', 'hosts.yml')) || Boolean(env.GH_TOKEN || env.GITHUB_TOKEN);
  req('gh-login', !gh, 'this account is logged in to gh (hosts.yml or a token variable): the runner account holds no GitHub login');
  req('ssh-agent', !env.SSH_AUTH_SOCK, 'an SSH agent socket is set (SSH_AUTH_SOCK): the runner account holds no SSH agent');
  const creds = ['.claude', '.codex'].filter(d => existsSync(join(home, d)));
  req('ai-credentials', creds.length === 0, `this account holds ${creds.map(d => `~/${d}`).join(' and ')}: the runner account holds no Claude or Codex credentials`);
  return out;
}

const NAMES = {
  darwin: 'Darwin', node: 'Node 22 or newer', git: 'git', zsh: 'zsh', python3: 'Python 3', ripgrep: 'ripgrep', shellcheck: 'ShellCheck',
  osascript: 'osascript compiles a script', 'sandbox-exec': 'sandbox-exec runs a child under deny-default', 'work-folder': 'empty work folder',
  'installed-orbit': 'no installed Orbit copy', 'gh-login': 'no gh login', 'ssh-agent': 'no SSH agent socket', 'ai-credentials': 'no Claude or Codex credentials',
};

function main(argv) {
  const json = argv.includes('--json');
  const wi = argv.indexOf('--work');
  if (wi >= 0 && !argv[wi + 1]) { process.stderr.write('--work needs a folder\n'); return 2; }
  const rest = argv.filter((a, i) => a !== '--json' && a !== '--work' && (wi < 0 || i !== wi + 1));
  if (rest.length) { process.stderr.write(`unknown argument ${rest[0]}\nusage: node ops/macos_runner_check.mjs [--work <folder>] [--json]\n`); return 2; }
  const requirements = checkRunner(wi >= 0 ? { work: argv[wi + 1] } : {}).map(r => ({ ...r, name: NAMES[r.id] }));
  const ok = requirements.every(r => r.ok);
  if (json) process.stdout.write(`${JSON.stringify({ ok, requirements })}\n`);
  else {
    for (const r of requirements) process.stdout.write(r.ok ? `ok   ${r.id}: ${r.name}\n` : `FAIL ${r.id}: ${r.name}: ${r.detail}\n`);
    process.stdout.write(ok ? 'This machine qualifies as an owned macOS runner.\n' : `${requirements.filter(r => !r.ok).length} requirement(s) failed: this machine does not qualify.\n`);
  }
  return ok ? 0 : 1;
}

if (process.argv[1] && import.meta.filename === process.argv[1]) process.exitCode = main(process.argv.slice(2));
