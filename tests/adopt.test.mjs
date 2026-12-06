// A fresh repository adopts Orbit with one command plus its config file, and gets the workflow: `orbit adopt` in
// a scratch repository holding only a .orbit/config.json registers it, puts its auto-mode rules into Claude's user
// settings and compiles Agent Deck for it; then the Ops shell layer works there on its base branch, the plugin's
// hooks act there, and the chain engine reads its plans. A second adopt changes nothing. Everything runs against a
// temporary HOME; Agent Deck's compiler is a stub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyUpdateRuntime } from './helpers/update-runtime.mjs';
import { installedFixture } from './helpers/installed-fixture.mjs';
import { installedBehind } from '../plugin/lib/installed-behind.mjs';
import { backlogStep, deckStep, report, update } from '../lib/adopt.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const BIN = join(ORBIT, "bin", "orbit");
const NO_ZSH = spawnSync("sh", ["-c", "command -v zsh"]).status === 0 ? false : "zsh is not installed here (the Linux CI runner)";

const SOFT_DENY = "Pushing directly to main of the demo project";
const CONFIG = {
  orbit: 1,
  name: "demo",
  description: "a scratch project adopting Orbit",
  branches: { base: "main", protected: ["main"] },
  chain: { plans: "plans", briefs: { agent: "briefs/agent.md", supervisor: "briefs/supervisor.md" } },
  autoMode: { soft_deny: [SOFT_DENY], environment: ["The demo project's main checkout is ~/demo"] },
};

function machine(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "orbit-adopt-")));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));
  const home = join(base, "home");
  mkdirSync(home);
  const env = {
    PATH: `${dirname(process.execPath)}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin`, HOME: home, TMPDIR: join(base, "tmp"),
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(home, ".gitconfig"), ORBIT_OSACOMPILE: "/usr/bin/true", ORBIT_DECK_APP: join(home, "Agent Deck.app"),
    TERM_PROGRAM: "", ORBIT_WATCHMAN: join(base, "absent-watchman"), ORBIT_TMUTIL: join(base, "tmutil"),
  };
  mkdirSync(env.TMPDIR);
  // The machine hygiene step's tmutil (lib/hygiene.mjs, on macOS): a stand-in keeping its exclusions in a file.
  writeFileSync(env.ORBIT_TMUTIL, `#!${process.execPath}\nconst fs = require("fs"), f = ${JSON.stringify(join(base, "tmutil.json"))};\n` +
    "const [verb, path] = process.argv.slice(2), set = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];\n" + // safety-allow: the tmutil stand-in reads its own exclusions, written by its earlier run, which exited
    "if (verb === 'isexcluded') console.log(`[${set.includes(path) ? 'Excluded' : 'Included'}]  ${path}`);\n" +
    "else if (verb === 'addexclusion') fs.writeFileSync(f, JSON.stringify([...set, path]));\nelse process.exit(2);\n");
  chmodSync(env.ORBIT_TMUTIL, 0o755);
  writeFileSync(env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Orbit Test\n\temail = orbit@example.invalid\n[init]\n\tdefaultBranch = main\n");
  const git = (cwd, ...a) => { const r = spawnExited("git", ["-C", cwd, ...a], { env, encoding: "utf8" }); assert.equal(r.status, 0, `git ${a.join(" ")}: ${r.stderr}`); return r.stdout.trim(); };
  /** A scratch repository on main with a bare origin, and (unless config is null) its Orbit config committed. */
  const repo = (name, config = CONFIG) => {
    const dir = join(base, name), origin = join(base, `${name}.git`);
    mkdirSync(dir);
    git(base, "init", "-q", "--bare", "-b", "main", origin); hermeticGit(origin);
    git(dir, "init", "-q", "-b", "main"); // hermetic-allow: the adopt and update tests assert the hygiene step sets maintenance.auto and gc.auto, so the keys start unset
    writeFileSync(join(dir, "README.md"), `# ${name}\n`);
    if (config) {
      mkdirSync(join(dir, ".orbit")); mkdirSync(join(dir, "briefs")); mkdirSync(join(dir, "plans"));
      writeFileSync(join(dir, ".orbit", "config.json"), `${JSON.stringify(config, null, 2)}\n`);
      writeFileSync(join(dir, "briefs", "agent.md"), "# agent brief\n");
      writeFileSync(join(dir, "briefs", "supervisor.md"), "# supervisor brief\n");
    }
    git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "init");
    git(dir, "remote", "add", "origin", origin); git(dir, "push", "-q", "origin", "main"); git(dir, "fetch", "-q", "origin");
    return dir;
  };
  const orbit = (cwd, ...args) => spawnExited(BIN, args, { cwd, env, encoding: "utf8" });
  return { base, home, env, git, repo, orbit };
}

test("a repository with no config is refused, and nothing is written", (t) => {
  const m = machine(t);
  const plain = m.repo("plain", null);
  const r = m.orbit(plain, "adopt");
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /FAIL\s+config\s+.*has no \.orbit\/config\.json: write it first \(docs\/CONFIG\.md\), then run orbit adopt again/);
  assert.ok(!existsSync(join(m.home, ".config", "orbit", "projects")) && !existsSync(join(m.home, ".claude", "settings.json")), "nothing written");
});

test("one command adopts a fresh repository: registered, its auto-mode rules in Claude's settings, Agent Deck compiled; a second run changes nothing", (t) => {
  const m = machine(t);
  const demo = m.repo("demo");
  const check = m.orbit(demo, "adopt", "--check");
  assert.equal(check.status, 2, check.stdout + check.stderr);
  assert.ok(!existsSync(join(m.home, ".config")), "--check writes nothing");

  const r = m.orbit(demo, "adopt");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ok\s+config\s+.*is valid \(demo, base main\)/);
  assert.match(r.stdout, /set\s+register\s+added .* as the default project/);
  assert.match(r.stdout, /set\s+auto-mode\s+wrote the 2 auto-mode rule\(s\) of 1 project\(s\)/);
  assert.match(r.stdout, /set\s+deck\s+compiled Agent Deck for/);
  assert.deepEqual(readFileSync(join(m.home, ".config", "orbit", "projects"), "utf8").split("\n").filter((l) => l && !l.startsWith("#")), [demo]);
  const settings = JSON.parse(readFileSync(join(m.home, ".claude", "settings.json"), "utf8"));
  assert.deepEqual(settings.autoMode.soft_deny, [SOFT_DENY]);
  assert.equal(settings.autoMode.environment.length, 1);
  assert.ok(readFileSync(join(m.home, "Agent Deck.app", "Contents", "Resources", "orbit-deck.sha256"), "utf8").trim().length === 64);

  // the machine hygiene step: git maintenance off in its main checkout (every platform), the checklist on macOS
  assert.match(r.stdout, /set\s+hygiene\s+.*demo: git maintenance\.auto is false now/);
  assert.match(r.stdout, /set\s+hygiene\s+.*demo: git gc\.auto is 0 now/);
  assert.equal(m.git(demo, "config", "--get", "maintenance.auto"), "false");
  if (process.platform === "darwin") {
    assert.match(r.stdout, /set\s+hygiene\s+.*demo-wt: excluded from Time Machine \(tmutil addexclusion\)/);
    assert.match(r.stdout, /note\s+checklist\s+what Orbit cannot do or check for you:/);
  } else assert.match(r.stdout, /ok\s+hygiene\s+.*demo-wt: Time Machine exclusion: not macOS/);

  const again = m.orbit(demo, "adopt");
  assert.equal(again.status, 0, again.stdout);
  assert.doesNotMatch(again.stdout, /\bset\b/, "a second adopt changes nothing");
  assert.match(again.stdout, /ok\s+hygiene\s+.*demo: git gc\.auto is 0\n/, "the hygiene step, every line ok");
  const skipped = m.orbit(demo, "adopt", "--no-hygiene");
  assert.equal(skipped.status, 0, skipped.stdout);
  assert.deepEqual(skipped.stdout.split("\n").filter((l) => /\b(hygiene|checklist)\b/.test(l)),
    ["  ok      hygiene       skipped (--no-hygiene): no Time Machine or Spotlight exclusions, no git maintenance change"], "--no-hygiene: one line");
  assert.equal(m.orbit(demo, "adopt", "--check").status, 0);
  assert.equal(m.git(demo, "status", "--porcelain"), "", "adopting never writes into the repository");

  // a second project joins the registry; the first stays the default, and both projects' rules are in the settings
  const other = m.repo("other", { ...CONFIG, name: "other", autoMode: { soft_deny: ["Pushing directly to main of the other project"] } });
  assert.equal(m.orbit(other, "adopt").status, 0);
  assert.deepEqual(readFileSync(join(m.home, ".config", "orbit", "projects"), "utf8").split("\n").filter((l) => l && !l.startsWith("#")), [demo, other]);
  const both = JSON.parse(readFileSync(join(m.home, ".claude", "settings.json"), "utf8")).autoMode.soft_deny;
  assert.deepEqual(both, [SOFT_DENY, "Pushing directly to main of the other project"]);
});

test("orbit deck --open compiles Agent Deck when needed, then opens it; --check --open writes and opens nothing", (t) => {
  const m = machine(t);
  const demo = m.repo("demo");
  assert.equal(m.orbit(demo, "adopt").status, 0);
  const opened = join(m.base, "opened");
  const opener = join(m.base, "opener");
  writeFileSync(opener, `#!/bin/sh\nprintf '%s\\n' "$@" >> ${JSON.stringify(opened)}\n`, { mode: 0o755 });
  m.env.ORBIT_OPENER = opener;
  rmSync(m.env.ORBIT_DECK_APP, { recursive: true, force: true });

  const check = m.orbit(demo, "deck", "--check", "--open");
  assert.equal(check.status, 2, check.stdout + check.stderr);
  assert.match(check.stdout, /would\s+deck\s+would compile Agent Deck/);
  assert.ok(!existsSync(m.env.ORBIT_DECK_APP) && !existsSync(opened), "--check writes nothing and opens nothing");

  const r = m.orbit(demo, "deck", "--open");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /set\s+deck\s+compiled Agent Deck for/);
  assert.match(r.stdout, /ok\s+open\s+opened .*Agent Deck\.app/);
  assert.deepEqual(readFileSync(opened, "utf8").split("\n").filter(Boolean), [m.env.ORBIT_DECK_APP]);
  assert.equal(readFileSync(join(m.env.ORBIT_DECK_APP, "Contents/Resources/applet.icns"), "utf8"), readFileSync(join(ORBIT, "assets/mark.icns"), "utf8"));

  const again = m.orbit(demo, "deck", "--open");
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /ok\s+deck\s+Agent Deck is current/);
  assert.equal(readFileSync(opened, "utf8").split("\n").filter(Boolean).length, 2, "a current deck opens without recompiling");

  writeFileSync(opener, "#!/bin/sh\necho 'no such app' >&2\nexit 1\n", { mode: 0o755 });
  const failed = m.orbit(demo, "deck", "--open");
  assert.equal(failed.status, 1, failed.stdout + failed.stderr);
  assert.match(failed.stdout, /FAIL\s+open\s+.*no such app/);
});

test("the deck step says when assets/mark.icns is absent and the icon was not applied", (t) => {
  const m = machine(t);
  const demo = m.repo("demo");
  assert.equal(m.orbit(demo, "adopt").status, 0);
  const orbit = join(m.base, "orbit-without-mark");
  mkdirSync(join(orbit, "ops"), { recursive: true });
  copyFileSync(join(ORBIT, "ops/agent-deck.applescript"), join(orbit, "ops/agent-deck.applescript"));
  const step = deckStep({ check: false, env: m.env, home: m.home, orbit });
  assert.equal(step.status, "set", JSON.stringify(step));
  assert.match(step.detail, /^compiled Agent Deck for .*: no assets\/mark\.icns, so the icon was not applied$/);
  assert.doesNotMatch(deckStep({ check: false, env: m.env, home: m.home, orbit: ORBIT }).detail, /icon/, "with the mark, nothing to say");
});

test("the adopted repository gets the workflow: the Ops shell layer on its base, the plugin's hooks, and the chain engine", { skip: NO_ZSH }, (t) => {
  const m = machine(t);
  const demo = m.repo("demo");
  assert.equal(m.orbit(demo, "adopt").status, 0);

  // the Ops shell layer, as Orbit's block in ~/.zshrc loads it, finds the project from its config
  const zsh = (cwd, body) => spawnExited("zsh", ["-f", "-c", `source ${JSON.stringify(join(ORBIT, "ops", "agents.zsh"))}\n_agent_roots() { return 0; }\n${body}`], { cwd, env: m.env, encoding: "utf8" });
  const facts = zsh(demo, 'print -r -- "$ORBIT_PROJECT|$ORBIT_BASE|$ORBIT_MAIN|$ORBIT_WT"; whence -w ops wt task claude codex | tr "\\n" " "');
  assert.equal(facts.status, 0, facts.stderr);
  assert.match(facts.stdout, new RegExp(`^demo\\|main\\|${demo}\\|${demo}-wt\\n`));
  assert.match(facts.stdout, /ops: function wt: function task: function claude: function codex: function/);
  // from anywhere else, the default project
  const away = zsh(m.home, 'print -r -- "$ORBIT_PROJECT|$ORBIT_MAIN"');
  assert.equal(away.stdout.trim(), `demo|${demo}`);
  // wt cuts a worktree from origin/<base> (git worktree add: the project names no newWorktree command), and the
  // main checkout syncs against origin/main
  const wt = zsh(demo, "wt feat/first-change && print -r -- \"PWD=$PWD\" && _main_sync && print synced");
  assert.equal(wt.status, 0, wt.stderr + wt.stdout);
  assert.match(wt.stdout, new RegExp(`PWD=${demo}-wt/feat-first-change`));
  assert.match(wt.stdout, /synced$/m);
  assert.equal(m.git(join(`${demo}-wt`, "feat-first-change"), "branch", "--show-current"), "feat/first-change");
  const refused = zsh(demo, "wt topic/x");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /wt: branch must start with one of the project's branch types: fix\/ chore\/ feat\/ docs\//);

  // the plugin's hooks act in the adopted repository: the launch-checkout guard knows its base branch
  m.git(demo, "switch", "-q", "-c", "fix/elsewhere");
  const hook = spawnExited("bash", [join(ORBIT, "plugin", "hooks", "launch-checkout-guard.sh")], { input: "{}", env: { ...m.env, CLAUDE_PROJECT_DIR: demo }, encoding: "utf8" });
  assert.equal(hook.status, 0, hook.stderr);
  assert.match(JSON.parse(hook.stdout).hookSpecificOutput.additionalContext, /is on 'fix\/elsewhere'.*behind origin\/main/s);
  m.git(demo, "switch", "-q", "main");

  // and the chain engine reads its plans against its own briefs
  writeFileSync(join(demo, "plans", "PLAN.md"), [
    "---", "plan_version: 1", "batch: first", 'title: "First batch"', "cursor:", "  path: plans/CURSOR.md", "workspace:",
    '  worktree: ".worktrees/first-{unit}"', '  branch: "feat/first-{unit}"', "authorisation:", "  merge: none", "  migrations: none", "  mint: none",
    "  production: never", "limits:", "  unit_cap: 2", "  wall_clock_hours: 1", "  budget_usd_per_agent: 1", "units:", "  - id: one",
    '    title: "One"', "    scope:", '      pool: "anything"', "    acceptance:", '      - "done"', "---", "", "# First", "", "## A unit", "", "Do it.", "",
  ].join("\n"));
  const plan = m.orbit(demo, "chain", "plan-check", "plans/PLAN.md");
  assert.equal(plan.status, 0, plan.stdout + plan.stderr);
  assert.match(plan.stdout, /plan-check: ok: first, 1 unit\(s\)/);
  assert.match(plan.stdout, /standing grant: outside it \(the project has no standing grant/);
});

test("R1: compiler lookup treats environment values as data and deck paths as strings", async (t) => {
  const { compileDeck, deckScript } = await import('../lib/adopt.mjs');
  const m = machine(t);
  const marker = join(m.base, 'executed');
  const hostile = `$(touch ${marker})`;
  assert.equal(compileDeck({ main: m.base, worktrees: m.base }, { check: true, home: m.home, env: { ORBIT_OSACOMPILE: hostile } }), 'skip:osacompile not found');
  assert.equal(existsSync(marker), false);
  const script = deckScript({ main: 'a"\\b\nc', worktrees: '__ORBIT_MAIN__' });
  assert.ok(script.includes('set mainDir to "a\\"\\\\b\\nc"'));
  assert.ok(script.includes('set wtDir to "__ORBIT_MAIN__"'));
});

test('R6: malformed registered config does not erase auto-mode rules', async t => {
  const { autoModeStep } = await import('../lib/adopt.mjs');
  const m = machine(t), demo = m.repo('demo');
  assert.equal(m.orbit(demo, 'adopt').status, 0);
  const file = join(m.home, '.claude/settings.json');
  const before = readFileSync(file, 'utf8');
  writeFileSync(join(demo, '.orbit/config.json'), '{');
  const result = autoModeStep({ check: false, env: m.env, home: m.home });
  assert.equal(result.status, 'FAIL');
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('update --check answers for the installed tools from another checkout using only the shared cache', (t) => {
  const w = installedFixture(t, 'main');
  w.push(4);
  assert.equal(installedBehind(w).behind, 4);
  const env = { ...w.env, ORBIT_CLAUDE: '/usr/bin/true' };
  const run = () => spawnExited(BIN, ['update', '--check'], { cwd: w.other, env, encoding: 'utf8' });
  let r = run();
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /would\s+pull\s+~\/orbit is 4 commit\(s\) behind origin\/main/);
  w.git(w.copy, 'merge', '--ff-only', 'origin/main');
  r = run();
  assert.equal(r.status, 2, r.stdout + r.stderr); // the plugin refresh still would run
  assert.match(r.stdout, /ok\s+pull\s+up to date/);
  writeFileSync(join(w.copy, 'tool'), 'local change');
  r = run();
  assert.equal(r.status, 1); assert.match(r.stdout, /FAIL\s+pull.*uncommitted changes.*AGENTS.md/);
});

test('update --check calls a cold or failed cache unknown, without fetching', (t) => {
  const w = installedFixture(t);
  const trace = join(w.base, 'trace');
  const r = spawnExited(BIN, ['update', '--check'], { cwd: w.other,
    env: { ...w.env, ORBIT_CLAUDE: '/usr/bin/true', GIT_TRACE: trace }, encoding: 'utf8' });
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /manual\s+pull\s+Orbit update status unknown/);
  assert.doesNotMatch(readFileSync(trace, 'utf8'), /git (?:fetch|ls-remote)/);
  assert.equal(existsSync(w.env.XDG_CACHE_HOME), false, '--check writes no cache');
});

test('an operator update clears the cached warning without another fetch', (t) => {
  const w = installedFixture(t); copyUpdateRuntime(w.copy); w.push(1); assert.equal(installedBehind(w).behind, 1);
  const steps = update({ home: w.home, orbit: w.copy, env: { ...w.env, ORBIT_CLAUDE: '/usr/bin/true' } });
  assert.equal(steps[0].status, 'set', JSON.stringify(steps));
  assert.equal(installedBehind({ ...w, cachedOnly: true }).behind, 0);
});

// EN-MVHOHDKWVPVD: orbit update refreshes Orbit's operations block in Codex's global AGENTS.md, as install.sh does.
test('update writes the Codex operations block, previews it under --check, and is ok once current', (t) => {
  const w = installedFixture(t); copyUpdateRuntime(w.copy);
  const file = join(w.home, '.codex/AGENTS.md');
  const step = (check) => update({ check, home: w.home, orbit: w.copy, env: { ...w.env, ORBIT_CLAUDE: '/usr/bin/true' } })
    .find((s) => s.step === 'codex-agents');
  assert.equal(step(true)?.status, 'would');
  assert.equal(existsSync(file), false, '--check writes nothing');
  assert.equal(step(false)?.status, 'set');
  assert.ok(readFileSync(file, 'utf8').includes(join(w.copy, 'docs/AGENT-REFERENCE.md')), 'the reference names the installed copy');
  assert.equal(step(false)?.status, 'ok');
});

function backlogMachine(t) {
  const m = machine(t);
  const orbit = m.repo('tools', null);
  m.git(orbit, 'branch', '--set-upstream-to=origin/main');
  copyUpdateRuntime(orbit);
  mkdirSync(join(orbit, '.orbit'), { recursive: true });
  writeFileSync(join(orbit, '.orbit/config.json'), JSON.stringify({ update: { follow: 'main' } }));   // tests/update-tags.test.mjs proves the tags
  copyFileSync(join(ORBIT, 'ops/agent-deck.applescript'), join(orbit, 'ops/agent-deck.applescript'));
  writeFileSync(join(m.home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${orbit}"\n# <<< orbit <<<\n`);
  const env = { ...withoutOrbitEnv(m.env), ORBIT_CLAUDE: '/usr/bin/true', ORBIT_TMUTIL: m.env.ORBIT_TMUTIL,
    ORBIT_OSACOMPILE: '/usr/bin/true', ORBIT_DECK_APP: join(m.home, 'Agent Deck.app') };
  const project = (name, cli = 'bin/backlog') => {
    const main = m.repo(name, null);
    const backlog = { dir: 'backlog', cli };
    adoptFixture(main, { chain: false, adapter: false, extra: { name, backlog, commands: {} } });
    mkdirSync(join(main, 'bin'));
    // The checker must read the tasks itself, never invoke even a built-in shim.
    writeFileSync(join(main, cli), `#!/bin/sh\n${name === 'external' ? '' : '# forwards to backlog_cli.mjs\n'}touch invoked\nexit 1\n`);
    return { main, backlog };
  };
  return { ...m, env, copy: orbit, project };
}

const criterion = { id: 'AC1', text: 'Prove the behaviour', check: { command: 'node --test' } };
const tagged = { kind: 'feature', acceptance_criteria: [
  { ...criterion, covers: ['behaviour-test', 'docs-updated', 'suite-green'] },
] };
function taskFile(p, n, fields = {}, archived = false) {
  const dir = join(p.main, p.backlog.dir, archived ? 'archive' : '');
  mkdirSync(dir, { recursive: true });
  const id = `T-${String(n).padStart(12, '0')}`;
  writeFileSync(join(dir, `${id.toLowerCase()}.md`), `---\n${JSON.stringify({ id, title: 'Fixture task', status: 'TODO', ...fields })}\n---\n`);
}

for (const check of [false, true]) test(`update${check ? ' --check' : ''}: kind warnings are per project, read-only and do not stop later steps`, (t) => {
  const m = backlogMachine(t);
  const good = m.project('tagged', 'bin/backlog_cli.mjs');
  const bad = m.project('untagged');
  const external = m.project('external');
  const plain = m.repo('plain');
  taskFile(good, 1, tagged);
  taskFile(good, 2); // no criteria yet: no kind needed
  taskFile(good, 3, { status: 'DONE', acceptance_criteria: [criterion] }, true);
  taskFile(bad, 1, { acceptance_criteria: [criterion] });
  taskFile(bad, 2, { acceptance_criteria: [criterion], status: 'DEFERRED' });
  taskFile(external, 1, { acceptance_criteria: [criterion] });
  const mains = [bad.main, external.main, good.main, plain];
  for (const main of mains) { m.git(main, 'add', '.'); m.git(main, 'commit', '--allow-empty', '-qm', 'backlog fixtures'); }
  mkdirSync(join(m.home, '.config/orbit'), { recursive: true });
  writeFileSync(join(m.home, '.config/orbit/projects'), mains.join('\n') + '\n');
  installedBehind({ ...m, orbit: m.copy });
  const steps = update({ check, home: m.home, env: m.env, orbit: m.copy });
  // the machine hygiene step for every adopted project: its git config lines would change under --check, and do now
  for (const main of mains) for (const key of ['maintenance.auto', 'gc.auto']) {
    const line = steps.find(s => s.step === 'hygiene' && s.detail.startsWith(`${main}: git`) && s.detail.includes(key));
    assert.equal(line?.status, check ? 'would' : 'set', JSON.stringify(steps, null, 2));
  }
  if (check && process.platform === 'darwin') assert.ok(steps.some(s => s.step === 'hygiene' && s.status === 'would' && /exclude it from Time Machine/.test(s.detail)));
  const backlogs = steps.filter(s => s.step === 'backlog');
  assert.equal(backlogs.length, 2, JSON.stringify(steps));
  assert.equal(backlogs[0].status, 'warn');
  assert.ok(backlogs[0].detail.startsWith(`${bad.main}: 2 open task(s)`));
  assert.match(backlogs[0].detail, /backlog_cli\.mjs kind --untagged.*backlog_cli\.mjs kind <id> <kind>/);
  assert.deepEqual(backlogs[1], { status: 'ok', step: 'backlog', detail: `${good.main}: open tasks pass the kind lint` });
  assert.deepEqual(steps.filter(s => s.step !== 'health').slice(-2).map(s => s.step), ['auto-mode', 'deck']);
  assert.equal(report(steps).code, check ? 2 : 0, report(steps).text);
  for (const main of mains) assert.equal(m.git(main, 'status', '--porcelain'), '', 'no project files changed');
  if (check) {
    assert.equal(existsSync(join(m.home, '.claude/settings.json')), false);
    assert.equal(existsSync(m.env.ORBIT_DECK_APP), false);
    const r = spawnExited(BIN, ['update', '--check'], { cwd: bad.main, env: m.env, encoding: 'utf8' });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /warn\s+backlog\s+.*untagged: 2 open task\(s\)/);
    assert.match(r.stdout, /ok\s+backlog\s+.*tagged: open tasks pass the kind lint/);
    assert.match(r.stdout, /would\s+deck/);
    for (const main of mains) assert.equal(m.git(main, 'status', '--porcelain'), '');
  }
});

test('the backlog advisory counts tasks once across all kind-lint rules', (t) => {
  const m = backlogMachine(t), p = m.project('kinds');
  for (const [i, fields] of [
    { acceptance_criteria: [criterion] },
    { kind: 'unknown' },
    { kind: 'feature', acceptance_criteria: [criterion] },
    { kind: 'feature', acceptance_criteria: [{ ...criterion, covers: ['behaviour-test', 'docs-updated', 'suite-green', 'foreign'] }] },
  ].entries()) {
    taskFile(p, i + 1, fields);
    const result = backlogStep(p.main, p.backlog, m.home);
    assert.equal(result.status, 'warn');
    assert.ok(result.detail.startsWith(`${p.main}: ${i + 1} open task(s)`), result.detail);
  }
  taskFile(p, 5, { status: 'WONTFIX', acceptance_criteria: [criterion] }, true);
  taskFile(p, 6, tagged);
  assert.ok(backlogStep(p.main, p.backlog, m.home).detail.startsWith(`${p.main}: 4 open task(s)`));
});

test('update selects the Codex input theme and retires ANSI red, previews without writes, is idempotent and honours opt-out', t => {
  const w = installedFixture(t); copyUpdateRuntime(w.copy);
  const env = { ...w.env, ORBIT_CLAUDE: '/usr/bin/true', CODEX_HOME: join(w.home, '.codex'),
    CLAUDE_CONFIG_DIR: join(w.home, '.claude'), XDG_CONFIG_HOME: join(w.home, '.config') };
  const apply = check => update({ check, home: w.home, orbit: w.copy, env })
    .filter(s => ['codex-theme', 'input-palette', 'input-theme'].includes(s.step));
  assert.equal(apply(true).length, 3);
  assert.ok(!existsSync(join(w.home, '.codex/config.toml')));
  assert.ok(!existsSync(join(w.home, '.config/ghostty/config.ghostty')));
  assert.ok(apply(false).every(s => s.status === 'set'));
  const claude = join(w.home, '.claude/settings.json'), codex = join(w.home, '.codex/config.toml');
  assert.ok(!existsSync(claude));
  assert.match(readFileSync(codex, 'utf8'), /tui.theme = "orbit-input"/);
  assert.match(readFileSync(join(w.home, '.config/ghostty/config.ghostty'), 'utf8'), /palette = 1=#ff9e64/);
  assert.ok(apply(false).every(s => s.status === 'ok'));
  mkdirSync(join(w.home, '.claude'), { recursive: true });
  writeFileSync(claude, '{"theme":"light"}\n'); writeFileSync(codex, '[tui]\ntheme="chosen"\n');
  env.ORBIT_INPUT_THEME = 'off';
  assert.equal(apply(false)[0].step, 'input-theme');
  assert.equal(readFileSync(claude, 'utf8'), '{"theme":"light"}\n');
  const afterCodex = readFileSync(codex, 'utf8');
  assert.ok(afterCodex.startsWith('[tui]\ntheme="chosen"\n'), afterCodex);
  assert.doesNotMatch(afterCodex, /orbit-input/, 'input-theme opt-out keeps operator theme');
});


test("adopt --check prints the advisory watchman note without changing config or starting watchman", (t) => {
  const m = machine(t);
  const demo = m.repo("demo");
  const folder = join(demo, '.claude', 'worktrees');
  m.git(demo, 'worktree', 'add', '--detach', join(folder, 'unit'));
  const log = join(m.base, 'watchman-calls');
  m.env.ORBIT_WATCHMAN = join(m.base, 'watchman');
  writeFileSync(m.env.ORBIT_WATCHMAN, `#!${process.execPath}\nrequire('fs').writeFileSync(${JSON.stringify(log)}, 'called');\n`);
  chmodSync(m.env.ORBIT_WATCHMAN, 0o755);
  const r = m.orbit(demo, 'adopt', '--check');
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const notes = r.stdout.split('\n').filter((line) => /watchman:/.test(line));
  assert.equal(notes.length, 1);
  assert.match(notes[0], /note\s+hygiene/);
  assert.ok(notes[0].includes(folder));
  assert.match(notes[0], /ignore_dirs/);
  assert.ok(!existsSync(join(demo, '.watchmanconfig')));
  assert.ok(!existsSync(log));
});

// BF-MXAA9YWXINZK: orbit update links shipped plugin/skills/* into ~/.agents/skills/ and existing Router worker homes.
test('BF-MXAA9YWXINZK: update links plugin/skills into operator home and existing worker homes, previews under --check, and is idempotent', (t) => {
  const w = installedFixture(t); copyUpdateRuntime(w.copy);
  const openai = join(w.home, '.orbit/router/workers/openai');
  const google = join(w.home, '.orbit/router/workers/google');
  const googleSub = join(w.home, '.orbit/router/workers/google-sub');
  const deepseek = join(w.home, '.orbit/router/workers/deepseek');
  for (const dir of [openai, google, googleSub, deepseek]) mkdirSync(dir, { recursive: true });
  const env = { ...w.env, ORBIT_CLAUDE: '/usr/bin/true' };

  const preview = update({ check: true, home: w.home, orbit: w.copy, env }).filter((s) => s.step === 'codex-skills');
  assert.equal(preview.length, 4, JSON.stringify(preview));
  assert.ok(preview.every((s) => s.status === 'would'), JSON.stringify(preview));
  assert.equal(existsSync(join(w.home, '.agents/skills/orbit-pm')), false, '--check writes nothing');
  assert.equal(existsSync(join(google, '.gemini/config/skills.json')), false, '--check writes no worker skills.json');

  const applied = update({ home: w.home, orbit: w.copy, env }).filter((s) => s.step === 'codex-skills');
  assert.equal(applied.length, 4, JSON.stringify(applied));
  assert.ok(applied.every((s) => s.status === 'set'), JSON.stringify(applied));
  for (const targetHome of [w.home, openai, google, googleSub]) {
    for (const skill of ['orbit-mint', 'orbit-pm']) {
      const dst = join(targetHome, '.agents/skills', skill);
      assert.equal(existsSync(join(dst, 'SKILL.md')), true, `${dst} linked`);
    }
  }
  for (const agyHome of [google, googleSub]) {
    const skillsJson = JSON.parse(readFileSync(join(agyHome, '.gemini/config/skills.json'), 'utf8'));
    assert.deepEqual(skillsJson.entries, [{ path: join(agyHome, '.agents/skills') }]);
  }
  assert.equal(existsSync(join(deepseek, '.agents')), false, 'retired deepseek worker home is never written');

  const again = update({ home: w.home, orbit: w.copy, env }).filter((s) => s.step === 'codex-skills');
  assert.equal(again.length, 4);
  assert.ok(again.every((s) => s.status === 'ok'), JSON.stringify(again));
});
