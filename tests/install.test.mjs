// install.sh sets up the machine layer idempotently, and --check writes nothing.
//
// Hermetic: each test gets a temporary HOME and a bin folder of stubs (brew, npm, gh, and the
// commands npm "installs": claude, codex, context7-mcp, ccusage, pnpm, vercel). Every stub logs
// its call and makes the change the real tool would, inside HOME. PATH holds only the stubs, node
// and /usr/bin:/bin, and ORBIT_BREW_PREFIX points nowhere, so no test can reach a real Homebrew,
// npm or Claude. Runs on Linux CI and on macOS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { codexNotify, mergeInto } from "../lib/orbit.mjs";
import { BEGIN, END, codexBlock } from "../lib/codex-agents.mjs";
import { ownedProcesses } from "./helpers/owned-processes.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = fileURLToPath(new URL("..", import.meta.url));
const INSTALL = join(ORBIT, "install.sh");
const STEPS = ["homebrew", "brew-bundle", "npm-globals", "orbit-deps", "ghostty", "zshrc", "status-line", "claude-plugins", "claude-settings", "context7-mcp", "codex-notifier", "codex-config", "codex-skills", "codex-agents", "codex-hooks", "projects"];
// projects is ok on a machine with no adopted project: the steps that change something on a first run
const FIRST_RUN_SETS = STEPS.slice(1).filter((s) => s !== "projects");

// JSON edits the claude stub makes, written as one node script per change.
const jsonEdit = (file, body) => `node -e 'const fs=require("fs"),f=${file};const j=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):{};${body};fs.mkdirSync(require("path").dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(j))' "$@"`; // safety-allow: the claude stub edits its own state file, written by its earlier run, which exited
const STUBS = {
  brew: `case "$1 $2" in
  "--version ") echo "Homebrew 9.9.9" ;;
  "bundle check") [ -f "$STUB_STATE/bundled" ] || exit 1 ;;
  "bundle install") touch "$STUB_STATE/bundled" ;;
esac`,
  // npm install -g <pkg>...: put each package's command (from npm-globals.txt) in the stub bin.
  npm: `[ "$1 $2" = "install -g" ] || exit 0
shift 2
for pkg in "$@"; do
  cmd=$(awk -v p="$pkg" '$1==p {print $2}' "$STUB_ORBIT/npm-globals.txt")
  if [ -f "$STUB_SRC/$cmd" ]; then cp "$STUB_SRC/$cmd" "$STUB_BIN/$cmd"; else printf '#!/bin/sh\\necho "%s $*" >> "$STUB_LOG"\\n' "$cmd" > "$STUB_BIN/$cmd"; fi
  chmod +x "$STUB_BIN/$cmd"
done`,
  gh: `[ "$1 $2" = "auth token" ] && { [ -n "$STUB_GH_OUT" ] && exit 1; echo gho_stub; }`,
  claude: `case "$1 $2" in
  "auth status") [ -n "$STUB_LOGGED_OUT" ] && echo '{"loggedIn": false}' || echo '{"loggedIn": true, "authMethod": "claude.ai"}' ;;
  "plugin install") ${jsonEdit('process.env.HOME+"/.claude/plugins/installed_plugins.json"', 'j.plugins??={};j.plugins[process.argv[3]]=[{scope:"user"}]')} ;;
  "plugin marketplace") ${jsonEdit('process.env.HOME+"/.claude/plugins/known_marketplaces.json"', 'const src=process.argv[4];if(src&&src.startsWith("/"))j.orbit={source:{source:"directory",path:src}};else j["claude-plugins-official"]={}')} ;;
  "mcp add") ${jsonEdit('process.env.HOME+"/.claude.json"', 'const a=process.argv.slice(1),i=a.indexOf("--");j.mcpServers??={};j.mcpServers[a[i-1]]={type:"stdio",command:a[i+1],args:a.slice(i+2),env:{}}')} ;;
esac`,
};

function machine({ brew = true } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "orbit-install-")));
  const m = { base, home: join(base, "home"), bin: join(base, "bin"), src: join(base, "stub-src"), state: join(base, "state"), log: join(base, "calls.log") };
  for (const d of [m.home, m.bin, m.src, m.state]) mkdirSync(d, { recursive: true });
  symlinkSync(process.execPath, join(m.bin, "node"));
  const stub = (dir, name) => {
    writeFileSync(join(dir, name), `#!/bin/sh\necho "${name} $*" >> "$STUB_LOG"\n${STUBS[name]}\nexit 0\n`);
    chmodSync(join(dir, name), 0o755);
  };
  for (const name of ["npm", "gh"].concat(brew ? ["brew"] : [])) stub(m.bin, name);
  stub(m.src, "claude"); // installed by the npm stub
  return m;
}

function run(m, args = [], env = {}) {
  const r = spawnExited("bash", [m.install ?? INSTALL, ...args], {
    encoding: "utf8",
    env: installEnv(m, env),
  });
  return { ...r, out: r.stdout + r.stderr };
}

function installEnv(m, env = {}) {
  return {
      PATH: `${m.bin}:/usr/bin:/bin`, HOME: m.home, ORBIT_BREW_PREFIX: join(m.base, "no-homebrew"), ORBIT_NODE_MODULES: join(m.base, "node_modules"),
      OPS_PROGRESS_TTY: join(m.base, "no-tty", "tty"),
      STUB_BIN: m.bin, STUB_SRC: m.src, STUB_STATE: m.state, STUB_LOG: m.log, STUB_ORBIT: ORBIT, ...env,
  };
}

const line = (r, step) => r.stdout.split("\n").find((l) => new RegExp(`^\\s+\\S+\\s+${step}\\s`).test(l)) ?? "";
const calls = (m) => (existsSync(m.log) ? readFileSync(m.log, "utf8").trim().split("\n").filter(Boolean) : []);
const MUTATING = /^(brew bundle install|npm install|claude (plugin install|plugin marketplace|mcp add))/;
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (lstatSync(p).isSymbolicLink()) out[relative(dir, p)] = `link:${readlinkSync(p)}`;
      else if (statSync(p).isDirectory()) { out[`${relative(dir, p)}/`] = "dir"; walk(p); } else out[relative(dir, p)] = createHash("sha256").update(readFileSync(p)).digest("hex");
    }
  };
  walk(dir);
  return out;
}

test("--check on a bare machine reports every step, names the manual ones, writes nothing and installs nothing", () => {
  const m = machine();
  writeFileSync(join(m.home, ".zshrc"), "export KEEP=1\n");
  const before = snapshot(m.home);
  const r = run(m, ["--check"]);
  assert.equal(r.status, 3, r.out); // logins are pending
  for (const step of STEPS) assert.ok(line(r, step), `reports ${step}:\n${r.stdout}`);
  for (const step of ["brew-bundle", "npm-globals", "orbit-deps", "ghostty", "zshrc", "status-line", "claude-settings", "context7-mcp", "codex-notifier", "codex-config"]) {
    assert.match(line(r, step), /^\s+would\s/, `${step} would change:\n${r.stdout}`);
  }
  assert.match(r.stdout, /Steps install\.sh cannot do:/);
  for (const what of ["Claude Code login: claude auth login", "Codex login: codex login", "macOS Accessibility", "macOS Automation", "macOS Notifications"]) {
    assert.ok(r.stdout.includes(what), `names ${what}`);
  }
  assert.deepEqual(snapshot(m.home), before, "--check changed a file");
  assert.deepEqual(calls(m).filter((c) => MUTATING.test(c)), [], "--check ran an installer");
});

test("a run sets everything up, a second run changes nothing, and --check then has nothing left", () => {
  const m = machine();
  mkdirSync(join(m.home, '.config/ghostty'), { recursive: true });
  const localGhostty = join(m.home, '.config/ghostty/local.ghostty');
  writeFileSync(localGhostty, 'confirm-close-surface = false\nfont-size = 17\n');
  mkdirSync(join(m.home, ".codex"));
  writeFileSync(join(m.home, ".codex/auth.json"), "{}"); // the Codex login install.sh cannot do
  const first = run(m);
  assert.equal(first.status, 0, first.out);
  for (const step of FIRST_RUN_SETS) assert.match(line(first, step), /^\s+set\s/, `${step} set:\n${first.stdout}`);
  assert.match(line(first, "projects"), /^\s+ok\s/, `no project adopted yet:\n${first.stdout}`);
  assert.ok(calls(m).includes("npm ci --no-audit --no-fund --silent"), "Orbit's own dependencies are installed");

  assert.equal(readFileSync(join(m.home, ".config/ghostty/config.ghostty"), "utf8"), readFileSync(join(ORBIT, "ghostty/config.ghostty"), "utf8"));
  const ghostty = readFileSync(join(m.home, '.config/ghostty/config.ghostty'), 'utf8');
  assert.match(ghostty, /^keybind = cmd\+escape=goto_tab:1$/m);
  assert.match(ghostty, /^window-new-tab-position = end$/m);
  assert.doesNotMatch(ghostty, /^\s*confirm-close-surface\s*=/m);
  assert.match(ghostty, /^config-file = \?local\.ghostty$/m);
  assert.equal(readFileSync(localGhostty, 'utf8'), 'confirm-close-surface = false\nfont-size = 17\n');
  const zshrc = readFileSync(join(m.home, ".zshrc"), "utf8");
  assert.match(zshrc, /# >>> orbit \(install\.sh manages this block\) >>>\n(#.*\n)*setopt INTERACTIVE_COMMENTS\n[^]*# <<< orbit <<<\n$/);
  assert.ok(zshrc.includes(`export ORBIT_HOME="${ORBIT.replace(/\/$/, "")}"`), "the block names this Orbit checkout");
  assert.match(zshrc, /\[\[ -f \$ORBIT_HOME\/ops\/agents\.zsh \]\] && source "\$ORBIT_HOME\/ops\/agents\.zsh"/, "and sources its Ops layer");
  assert.ok(!zshrc.includes("__ORBIT__"));
  const settings = readJson(join(m.home, ".claude/settings.json"));
  assert.equal(settings.permissions.defaultMode, "auto");
  assert.ok(!existsSync(join(m.home, '.claude/themes/orbit-input.json')));
  assert.equal(readFileSync(join(m.home, '.codex/themes/orbit-input.tmTheme'), 'utf8'), readFileSync(join(ORBIT, 'codex/orbit-input.tmTheme'), 'utf8'));
  assert.equal(settings.statusLine.command, "bash ~/.claude/statusline-throttled.sh");
  assert.equal(settings.enabledPlugins["typescript-lsp@claude-plugins-official"], false);
  assert.deepEqual(Object.keys(readJson(join(m.home, ".claude/plugins/installed_plugins.json")).plugins).sort(),
    ["orbit@orbit", "pr-review-toolkit@claude-plugins-official", "ralph-loop@claude-plugins-official", "superpowers@claude-plugins-official"]);
  assert.equal(settings.enabledPlugins["orbit@orbit"], true, "Orbit's own plugin is on");
  assert.deepEqual(readJson(join(m.home, ".claude/plugins/known_marketplaces.json")).orbit, { source: { source: "directory", path: ORBIT.replace(/\/$/, "") } }, "served from this checkout");
  const c7 = readJson(join(m.home, ".claude.json")).mcpServers.context7;
  assert.equal(c7.command, join(m.bin, "context7-mcp"));
  const codex = readFileSync(join(m.home, ".codex/config.toml"), "utf8");
  assert.match(codex, /tui.theme = "orbit-input"/);
  assert.ok(codex.includes(`notify = ["${m.home}/.codex/orbit-notify.sh"]`), codex);
  assert.ok(!codex.includes("__HOME__"));
  assert.ok(statSync(join(m.home, ".codex/orbit-notify.sh")).mode & 0o100, "the notifier is executable");
  assert.ok(statSync(join(m.home, ".claude/statusline-throttled.sh")).mode & 0o100, "the status line is executable");

  const after = snapshot(m.home);
  const mutatingCalls = calls(m).filter((c) => MUTATING.test(c)).length;
  const second = run(m);
  assert.equal(second.status, 0, second.out);
  for (const step of STEPS) assert.match(line(second, step), /^\s+ok\s/, `${step} ok on the second run:\n${second.stdout}`);
  assert.deepEqual(snapshot(m.home), after, "the second run changed a file");
  assert.equal(calls(m).filter((c) => MUTATING.test(c)).length, mutatingCalls, "the second run installed something");

  const check = run(m, ["--check"]);
  assert.equal(check.status, 0, check.out);
  assert.match(check.stdout, /Nothing left to do\./);
});

test("Codex skill link is previewed without writes, installed from the plugin and idempotent", t => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  const checkout = join(m.base, 'orbit fixture');
  cpSync(ORBIT, checkout, { recursive: true, verbatimSymlinks: true,
    filter: path => !['.git', '.orbit', '.claude', 'tests', 'backlog'].includes(relative(ORBIT, path).split('/')[0]) });
  m.install = join(checkout, 'install.sh');
  const source = join(checkout, 'plugin/skills/new-skill');
  mkdirSync(source);
  writeFileSync(join(source, 'SKILL.md'), '---\nname: new-skill\ndescription: Fixture skill\n---\n');
  mkdirSync(join(checkout, 'plugin/skills/non-skill'));
  const target = join(m.home, '.agents/skills/new-skill');
  const before = snapshot(m.home);
  const check = run(m, ['--check']);
  assert.equal(check.status, 3, check.out); // logins still need the operator
  assert.match(line(check, 'codex-skills'), /^\s+would\s.*~\/\.agents\/skills\/new-skill/);
  assert.ok(line(check, 'codex-skills').includes(source));
  assert.deepEqual(snapshot(m.home), before);
  const first = run(m);
  assert.equal(first.status, 3, first.out);
  assert.match(line(first, 'codex-skills'), /^\s+set\s/);
  assert.ok(lstatSync(target).isSymbolicLink());
  assert.equal(existsSync(join(m.home, '.claude/skills/new-skill')), false);
  assert.equal(existsSync(join(m.home, '.agents/skills/non-skill')), false);
  assert.equal(readlinkSync(target), source);
  assert.equal(realpathSync(join(target, 'SKILL.md')), realpathSync(join(source, 'SKILL.md')));
  const after = snapshot(m.home);
  for (const args of [[], ['--check']]) {
    const again = run(m, args);
    assert.equal(again.status, 3, again.out);
    assert.match(line(again, 'codex-skills'), /^\s+ok\s/);
    assert.deepEqual(snapshot(m.home), after);
  }
});

for (const kind of ['folder', 'file', 'symlink', 'dangling symlink']) {
  test(`Codex skill installation preserves an existing foreign ${kind} and reports manual`, t => {
    const m = machine();
    t.after(() => rmSync(m.base, { recursive: true, force: true }));
    const target = join(m.home, '.agents/skills/orbit-mint');
    mkdirSync(join(m.home, '.agents/skills'), { recursive: true });
    if (kind === 'folder') {
      mkdirSync(target);
      writeFileSync(join(target, 'SKILL.md'), 'user skill\n');
    } else if (kind === 'file') writeFileSync(target, 'user file\n');
    else {
      const foreign = join(m.home, 'foreign-skill');
      if (kind === 'symlink') mkdirSync(foreign);
      symlinkSync(foreign, target);
    }
    const before = snapshot(join(m.home, '.agents'));
    for (const args of [['--check'], []]) {
      const r = run(m, args);
      assert.equal(r.status, 3, r.out);
      assert.match(line(r, 'codex-skills'), /^\s+manual\s.*~\/\.agents\/skills\/orbit-mint/);
      assert.deepEqual(snapshot(join(m.home, '.agents')), before);
      assert.ok(!existsSync(join(target, 'orbit-mint')), 'ln must not nest a link in a foreign directory');
    }
  });
}

test("existing files are merged, chained or replaced with a backup, never clobbered blindly", () => {
  const m = machine();
  const h = m.home;
  mkdirSync(join(h, ".claude"), { recursive: true });
  mkdirSync(join(h, ".codex"), { recursive: true });
  mkdirSync(join(h, ".config/ghostty"), { recursive: true });
  writeFileSync(join(h, ".claude/settings.json"), JSON.stringify({ model: "opus", enabledPlugins: { "typescript-lsp@claude-plugins-official": true, "mine@x": true }, autoMode: { soft_deny: ["a"] } }), { mode: 0o600 });
  writeFileSync(join(h, ".codex/config.toml"), 'notify = ["/opt/other/notifier", "turn-ended"]\nmodel = "m"\n\n[projects."/w"]\ntrust_level = "trusted"\n', { mode: 0o600 });
  writeFileSync(join(h, ".config/ghostty/config.ghostty"), "font-size = 20\n");
  const stale = "# >>> orbit (install.sh manages this block) >>>\nexport OLD=1\n# <<< orbit <<<";
  // ~/.zshrc as a symlink into a dotfiles folder, as many setups have it.
  mkdirSync(join(h, "dotfiles"));
  writeFileSync(join(h, "dotfiles/zshrc"), `export KEEP=1\n${stale}\nexport AFTER=1\n`, { mode: 0o640 });
  symlinkSync(join(h, "dotfiles/zshrc"), join(h, ".zshrc"));

  const r = run(m);
  assert.notEqual(r.status, 1, r.out);
  const settings = readJson(join(h, ".claude/settings.json"));
  assert.equal(settings.model, "opus", "keys Orbit does not own are kept");
  assert.deepEqual(settings.autoMode, { soft_deny: ["a"] });
  assert.equal(settings.enabledPlugins["mine@x"], true);
  assert.equal(settings.enabledPlugins["typescript-lsp@claude-plugins-official"], false, "typescript-lsp is switched off");

  const codex = readFileSync(join(h, ".codex/config.toml"), "utf8");
  assert.ok(codex.includes(`notify = ["${h}/.codex/orbit-notify.sh", "--chain", "/opt/other/notifier", "turn-ended"]\nmodel = "m"\n`), codex);
  assert.ok(codex.includes('[projects."/w"]\ntrust_level = "trusted"\n'), "the rest of the Codex config is kept");

  const zshrc = readFileSync(join(h, ".zshrc"), "utf8");
  assert.ok(!zshrc.includes("export OLD=1"), "the stale block is replaced");
  assert.equal(zshrc.match(/# >>> orbit/g).length, 1, "exactly one Orbit block");
  assert.ok(zshrc.indexOf("export KEEP=1") < zshrc.indexOf("# >>> orbit") && zshrc.indexOf("# <<< orbit <<<") < zshrc.indexOf("export AFTER=1"),
    "the block is replaced where it stood, between the user's own lines");
  assert.ok(lstatSync(join(h, ".zshrc")).isSymbolicLink(), "a symlinked ~/.zshrc stays a symlink");
  assert.equal(statSync(join(h, "dotfiles/zshrc")).mode & 0o777, 0o640, "and keeps its mode");
  for (const f of [".claude/settings.json", ".codex/config.toml"]) {
    assert.equal(statSync(join(h, f)).mode & 0o777, 0o600, `${f} stays private`);
  }

  const backups = readdirSync(join(h, ".config/ghostty")).filter((f) => f.includes(".orbit-backup-"));
  assert.equal(backups.length, 1);
  assert.equal(readFileSync(join(h, ".config/ghostty", backups[0]), "utf8"), "font-size = 20\n", "the replaced Ghostty config is backed up");
  for (const f of [".claude/settings.json", ".codex/config.toml", ".zshrc"]) {
    const dir = join(h, f, "..");
    const name = f.split("/").pop();
    assert.ok(readdirSync(dir).some((x) => x.startsWith(`${name}.orbit-backup-`)), `${f} is backed up before it changes`);
  }
});

test("a ~/.zshrc with a begin marker but no end marker is a manual step and is not touched", () => {
  const m = machine();
  const text = "export KEEP=1\n# >>> orbit (install.sh manages this block) >>>\nexport MINE=1\nexport ALSO_MINE=1\n";
  writeFileSync(join(m.home, ".zshrc"), text);
  const r = run(m);
  assert.match(line(r, "zshrc"), /^\s+manual\s.*1 Orbit begin and 0 end markers/);
  assert.equal(readFileSync(join(m.home, ".zshrc"), "utf8"), text);
});

test("without Homebrew it names the manual install and stops short of brew", () => {
  const m = machine({ brew: false });
  const r = run(m, ["--check"]);
  assert.equal(r.status, 3, r.out);
  assert.match(line(r, "homebrew"), /^\s+manual\s.*raw\.githubusercontent\.com\/Homebrew\/install/);
  assert.match(line(r, "brew-bundle"), /^\s+manual\s.*needs Homebrew/);
});

test("logged-out tools are todo items, and a notify line it cannot read is a manual step", () => {
  const m = machine();
  assert.equal(run(m).status, 3); // set up, Codex login still missing
  mkdirSync(join(m.home, ".codex"), { recursive: true });
  writeFileSync(join(m.home, ".codex/auth.json"), "{}");
  const out = run(m, ["--check"], { STUB_LOGGED_OUT: "1", STUB_GH_OUT: "1" });
  assert.equal(out.status, 3, out.out);
  assert.match(out.stdout, /todo\s+Claude Code login: claude auth login/);
  assert.match(out.stdout, /todo\s+GitHub CLI login: gh auth login/);
  assert.match(out.stdout, /done\s+Codex login/);

  writeFileSync(join(m.home, ".codex/config.toml"), "notify = [ 'single-quoted' ]\n");
  const bad = run(m, ["--check"]);
  assert.match(line(bad, "codex-config"), /^\s+manual\s.*edit it by hand/);
});

test("the closing lines, after the manual steps, say how to start: Agent Deck or ops in a new zsh", () => {
  const m = machine();
  const r = run(m, ["--check"]);
  const start = r.stdout.indexOf("To start, once the macOS permissions above are granted:");
  assert.ok(start > r.stdout.indexOf("Steps install.sh cannot do:"), `start lines follow the manual steps:\n${r.stdout}`);
  const lines = r.stdout.slice(start).split("\n").slice(1, 3);
  assert.match(lines[0], /^\s+open ~\/Applications\/Agent\\ Deck\.app\s+Agent Deck, Orbit's window \(orbit deck --open compiles it first if needed\)$/);
  assert.match(lines[1], /^\s+ops\s+in a new zsh, the Ops menu alone$/);
  const named = run(m, ["--check"], { ORBIT_DECK_APP: join(m.base, "My Apps", "Deck.app") });
  assert.ok(named.stdout.includes(`open ${join(m.base, "My\\ Apps", "Deck.app")} `), `ORBIT_DECK_APP's path, shell-quoted:\n${named.stdout}`);
});

test("--help prints the header; an unknown argument is refused", () => {
  const m = machine();
  const help = run(m, ["--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^install\.sh: set up what every project on this Mac shares/);
  assert.ok(!help.stdout.includes("set -uo pipefail"));
  assert.equal(run(m, ["--bogus"]).status, 1);
});

test("lib: settings merge keeps foreign keys; codex notify chains, keeps, inserts and refuses", () => {
  assert.deepEqual(mergeInto({ a: 1, p: { x: true, y: true } }, { p: { y: false }, b: 2 }), { a: 1, p: { x: true, y: false }, b: 2 });
  const n = "/h/.codex/orbit-notify.sh";
  assert.equal(codexNotify(`notify = ["${n}", "--chain", "x"]\n`, n), null, "already runs the notifier");
  assert.equal(codexNotify('model = "m"\n', n), `notify = ["${n}"]\nmodel = "m"\n`, "inserted above everything");
  assert.equal(codexNotify('notify = ["a", "b"]\n[t]\n', n), `notify = ["${n}", "--chain", "a", "b"]\n[t]\n`);
  assert.equal(codexNotify('[t]\nnotify = ["a"]\n', n), `notify = ["${n}"]\n[t]\nnotify = ["a"]\n`, "a table's notify is not Codex's");
  assert.equal(codexNotify('notify = ["a"]\n\nmodel = "m"\n', n), `notify = ["${n}", "--chain", "a"]\n\nmodel = "m"\n`, "the blank line after it stays");
  assert.throws(() => codexNotify("notify = ['a']\n", n), /edit it by hand/);
  // Shapes it cannot rewrite safely; adding a second notify would be a duplicate TOML key.
  for (const shape of ['notify = ["a"] # mine\n', 'notify = [\n  "a",\n]\n', '  notify = ["a"]\n']) {
    assert.throws(() => codexNotify(shape, n), /edit it by hand/, JSON.stringify(shape));
  }
});

const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const FRAMES = /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/;

function prependStub(m, name, script) {
  const file = join(name === "claude" ? m.src : m.bin, name);
  writeFileSync(file, readFileSync(file, "utf8").replace("#!/bin/sh\n", `#!/bin/sh\n${script}\n`));
}

function adoptStub(m, script) {
  const file = join(m.bin, "node");
  rmSync(file); // replace the fixture symlink, never write through it to the real node binary
  writeFileSync(file, `#!/bin/sh\ncase "$*" in *"adopt --all"*) ${script} ;; esac\nexec '${process.execPath}' "$@"\n`, { mode: 0o755 });
}

test("long install steps draw labelled elapsed frames only on the terminal and keep their reports", (t) => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  const tty = join(m.base, "tty");
  // A stubbed step lasts until the spinner has drawn its labelled frame on the configured terminal: that frame, which the
  // assertions below read, is the handshake, where a pause could end a quick step before any frame under load. Only
  // frames written after the step began count, since the terminal file keeps every earlier step's frames.
  const untilFrame = label => `start=$(($(wc -c < "$OPS_PROGRESS_TTY" 2>/dev/null || echo 0))); n=0; until tail -c +$((start + 1)) "$OPS_PROGRESS_TTY" 2>/dev/null | grep -q '${label}'; do n=$((n+1)); [ "$n" -lt 400 ] || exit 9; sleep 0.05; done`;
  prependStub(m, "brew", `if [ "$1 $2" = "bundle install" ]; then ${untilFrame("brew bundle install  1s")}; fi`);   // the long step: its frame has counted a whole second
  prependStub(m, "npm", `case "$1" in install|ci) ${untilFrame("npm")} ;; esac`);
  prependStub(m, "claude", `if [ "$1" = plugin ]; then ${untilFrame("claude plugin")}; fi`);
  adoptStub(m, untilFrame("orbit adopt"));
  const r = run(m, [], { OPS_PROGRESS_TTY: tty });
  assert.equal(r.status, 3, r.out);
  const out = plain(r.stdout);
  for (const label of ["brew bundle install", "npm install -g", "npm ci", "claude plugin marketplace add anthropics/claude-plugins-official", `claude plugin marketplace add ${ORBIT.replace(/\/$/, "")}`, "claude plugin install orbit@orbit", "claude plugin install superpowers@claude-plugins-official", "claude plugin install pr-review-toolkit@claude-plugins-official", "claude plugin install ralph-loop@claude-plugins-official", "orbit adopt --all"]) {
    assert.ok(out.includes(`✓ ${label}  `), `completion for ${label}:\n${out}`);
    assert.ok(existsSync(tty), "spinner wrote to the configured terminal");
    const frames = plain(readFileSync(tty, "utf8"));
    assert.ok(frames.includes(`${label}  `), `terminal frames for ${label}:\n${frames}`);
  }
  assert.match(plain(readFileSync(tty, "utf8")), /brew bundle install  [1-9]\d*s/);
  assert.doesNotMatch(r.stdout + r.stderr, FRAMES);
  assert.doesNotMatch(r.stdout + r.stderr, /\r|\x1b\[K/);
  assert.equal(line(r, "brew-bundle"), "  set     brew-bundle      installed the missing Brewfile entries");
  for (const step of FIRST_RUN_SETS) assert.match(line(r, step), /^\s+set\s/);
  assert.equal(line(r, "projects"), "  ok      projects         every adopted project is current (orbit adopt --all)");
});

test("without a tty long steps retain output bytes and unchanged report lines", (t) => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  prependStub(m, "brew", `if [ "$1 $2" = "bundle install" ]; then printf 'brew stdout\\n\\n'; printf 'brew stderr\\n\\n' >&2; fi`);
  const r = run(m);
  assert.equal(r.status, 3, r.out);
  assert.match(plain(r.stdout), /✓ brew bundle install  \d+s\nbrew stdout\n\nbrew stderr\n\n  set     brew-bundle/);
  assert.doesNotMatch(r.out, FRAMES);
  assert.doesNotMatch(r.out, /\r|\x1b\[K/);
  const second = run(m);
  assert.equal(line(second, "brew-bundle"), "  ok      brew-bundle      every Brewfile entry is installed");
  assert.equal(line(second, "npm-globals"), "  ok      npm-globals      all 6 commands are on PATH");
  assert.equal(line(second, "orbit-deps"), "  ok      orbit-deps       node_modules matches package-lock.json");
  assert.doesNotMatch(plain(second.stdout), /✓ (brew bundle install|npm install -g|npm ci|claude plugin)/);
});

test("a failed long step keeps its FAIL report and shows both output streams beneath it", async (t) => {
  const cases = [
    { name: "brew", cmd: '"$1 $2" = "bundle install"', step: "brew-bundle", detail: "brew bundle install failed (its output is above)", label: "brew bundle install" },
    { name: "npm", cmd: '"$1" = ci', step: "orbit-deps", detail: `npm ci failed in ${ORBIT.replace(/\/$/, "")} (its output is above)`, label: "npm ci" },
    { name: "claude", cmd: '"$1 $2" = "plugin install"', step: "claude-plugins", label: "claude plugin install" },
    { name: "claude", cmd: '"$1 $2" = "plugin marketplace"', step: "claude-plugins", label: "claude plugin marketplace add" },
  ];
  for (const c of cases) await t.test(`${c.name} ${c.step} ${c.label}`, () => {
    const m = machine();
    t.after(() => rmSync(m.base, { recursive: true, force: true }));
    prependStub(m, c.name, `if [ ${c.cmd} ]; then printf 'fixture stdout\\n\\n'; printf 'fixture stderr\\n\\n' >&2; exit 7; fi`);
    const r = run(m);
    assert.equal(r.status, 1, r.out);
    assert.match(line(r, c.step), /^\s+FAIL\s/);
    if (c.detail) assert.ok(line(r, c.step).endsWith(c.detail), line(r, c.step));
    const tail = plain(r.stdout.slice(r.stdout.indexOf(line(r, c.step))));
    assert.ok(tail.includes(`✗ ${c.label}`), tail);
    assert.match(tail, /exit 7 · \d+s\nfixture stdout\n\nfixture stderr\n\n/);
    if (c.step === "orbit-deps") assert.ok(!existsSync(join(m.base, "node_modules/.orbit-lock.sha256")), "failed npm ci leaves no success stamp");
  });
});

test("adopt failures remain indented under the projects FAIL report", (t) => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  adoptStub(m, `printf '  FAIL fixture adopt failed\\n'; exit 7`);
  const r = run(m);
  assert.equal(r.status, 1, r.out);
  assert.equal(line(r, "projects"), "  FAIL    projects         orbit adopt --all failed:");
  assert.match(plain(r.stdout), /✗ orbit adopt --all  exit 7 · \d+s/);
  assert.ok(r.stdout.indexOf("            FAIL fixture adopt failed\n") > r.stdout.indexOf(line(r, "projects")), r.stdout);
});

test("--check never starts a spinner even with a writable terminal", (t) => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  const tty = join(m.base, "tty");
  writeFileSync(tty, "untouched\n");
  const before = snapshot(m.home);
  const r = run(m, ["--check"], { OPS_PROGRESS_TTY: tty });
  assert.equal(r.status, 3, r.out);
  assert.equal(readFileSync(tty, "utf8"), "untouched\n");
  assert.doesNotMatch(r.out, /[✓✗⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/);
  assert.deepEqual(snapshot(m.home), before);
  assert.deepEqual(calls(m).filter((c) => MUTATING.test(c)), []);
  assert.equal(line(r, "brew-bundle"), "  would   brew-bundle      brew bundle install --no-upgrade --file Brewfile");
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Run install.sh detached, as a terminal does, into its brew-bundle step, whose stub touches `started` and
// then holds its mutation `finished` behind the parent's `release` file (tests/helpers/cancellation-command.mjs,
// the gate the phase-progress fixture in tests/ops-ui.test.mjs uses). Only the parent can let the mutation
// happen, so its scheduling delay before Ctrl-C cannot make the command finish first. Ctrl-C goes to the
// process group `delayMs` after readiness; the gate opens only after that, so a command that survived Ctrl-C
// mutates where the caller can see it instead of hiding behind the gate, and the group is given a bounded
// time to drain before the caller inspects what was left behind.
async function cancelInstallStep(t, { stubPrefix = "", delayMs }) {
  const m = machine();
  prependStub(m, "brew", `${stubPrefix}if [ "$1 $2" = "bundle install" ]; then READY="$STUB_STATE/started" RELEASE="$STUB_STATE/release" node "$STUB_ORBIT/tests/helpers/cancellation-command.mjs"; touch "$STUB_STATE/finished"; fi`);
  const child = spawn("bash", [INSTALL], { detached: true, env: installEnv(m, { TMPDIR: m.base }) });
  child.stdout.resume(); child.stderr.resume();
  const closed = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code, signal) => resolve({ code, signal }));
  });
  ownedProcesses(t, m.base)(child.pid); // the teardown ends the install's group and waits for it before removing m.base
  const deadline = Date.now() + 3000;
  while (!existsSync(join(m.state, "started")) && Date.now() < deadline) await sleep(10);
  assert.ok(existsSync(join(m.state, "started")), "the install command started before cancellation");
  await sleep(delayMs);
  const mutatedBeforeCancel = existsSync(join(m.state, "finished"));
  process.kill(-child.pid, "SIGINT"); // a terminal sends Ctrl-C to its foreground process group
  const result = await closed;
  writeFileSync(join(m.state, "release"), "");
  const drained = Date.now() + 2000;
  let groupAlive = true;
  while (groupAlive && Date.now() < drained) {
    try { process.kill(-child.pid, 0); } catch (e) {
      if (e.code === "ESRCH") { groupAlive = false; break; }
      if (e.code !== "EPERM") throw e; // macOS reports EPERM briefly while the group is being reaped
    }
    await sleep(10);
  }
  return { m, result, mutatedBeforeCancel, groupAlive };
}

test("Ctrl-C stops a long install command and removes its progress buffers even when the parent is delayed", { timeout: 8000 }, async (t) => {
  // A loaded parent can miss the former one-second mutation window entirely (T-MV72Z1BV9W7Q).
  const { m, result, mutatedBeforeCancel, groupAlive } = await cancelInstallStep(t, { delayMs: 1200 });
  assert.ok(!mutatedBeforeCancel, "the install command mutated while the parent was delayed before Ctrl-C");
  assert.ok(result.signal === "SIGINT" || result.code === 130, JSON.stringify(result));
  assert.ok(!existsSync(join(m.state, "finished")), "the install command kept mutating after Ctrl-C");
  assert.deepEqual(readdirSync(m.base).filter((f) => /^(ops-spin|orbit-install)\./.test(f)), [], "progress buffers were not removed");
  assert.ok(!groupAlive, "the install process group (its progress animator) survived Ctrl-C");
  assert.ok(!existsSync(join(m.home, ".config/ghostty")), "installation continued to another step");
});

test("the Ctrl-C fixture still sees an install command that survives Ctrl-C (negative control)", { timeout: 8000 }, async (t) => {
  // A command that ignores SIGINT, as one a regressed ops_spin backgrounded would, must be caught mutating.
  const { m, result, groupAlive } = await cancelInstallStep(t, { stubPrefix: "trap '' INT\n", delayMs: 0 });
  assert.ok(result.signal === "SIGINT" || result.code === 130, JSON.stringify(result));
  assert.ok(existsSync(join(m.state, "finished")), "an install command that survived Ctrl-C went unseen");
  assert.ok(!groupAlive, "the surviving install command's process group did not drain");
});

// EN-MVHOHDKWVPVD: Orbit's operations block in Codex's global ~/.codex/AGENTS.md.
test("Codex AGENTS.md: created with the block, previewed by --check without writes, and ok on a rerun", t => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  const file = join(m.home, ".codex/AGENTS.md");
  const check = run(m, ["--check"]);
  assert.match(line(check, "codex-agents"), /^\s+would\s+codex-agents\s+create Orbit's operations block in ~\/\.codex\/AGENTS\.md/);
  assert.equal(existsSync(file), false, "--check writes nothing");
  const first = run(m);
  assert.match(line(first, "codex-agents"), /^\s+set\s+codex-agents\s+created/);
  const text = readFileSync(file, "utf8");
  assert.ok(text.startsWith(codexBlock(ORBIT.replace(/\/$/, ""))), text);
  assert.match(text, /in a repository with `\.orbit\/config\.json`/);
  assert.match(text, /`orbit backlog new`, skill `orbit-mint`/);
  assert.ok(text.includes(join(ORBIT, "docs/AGENT-REFERENCE.md")), "the reference names this checkout's real path");
  for (const args of [[], ["--check"]]) {
    const again = run(m, args);
    assert.match(line(again, "codex-agents"), /^\s+ok\s+codex-agents\s/);
    assert.equal(readFileSync(file, "utf8"), text);
  }
});

test("Codex AGENTS.md: the operator's own text stays byte for byte, and only the block changes when the list does", t => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  const file = join(m.home, ".codex/AGENTS.md");
  mkdirSync(join(m.home, ".codex"), { recursive: true });
  const mine = "# My rules\n\nAlways answer in British English.\n";
  writeFileSync(file, mine);
  assert.match(line(run(m), "codex-agents"), /^\s+set\s+codex-agents\s+added/);
  const added = readFileSync(file, "utf8");
  assert.ok(added.startsWith(mine), "the operator's text is a byte-for-byte prefix");
  // A stale block (an older list) between the markers, with operator text on both sides.
  const after = "\n## Later notes\nkeep me\n";
  writeFileSync(file, `${mine}\n${BEGIN}\nan older list\n${END}${after}`);
  const changed = run(m);
  assert.match(line(changed, "codex-agents"), /^\s+set\s+codex-agents\s+updated/);
  const updated = readFileSync(file, "utf8");
  assert.equal(updated, `${mine}\n${codexBlock(ORBIT.replace(/\/$/, ""))}${after}`, "only the block was replaced");
  // Broken markers are left for the operator.
  writeFileSync(file, `${mine}${BEGIN}\n`);
  assert.match(line(run(m), "codex-agents"), /^\s+manual\s+codex-agents\s.*1 Orbit begin and 0 end markers/);
  assert.equal(readFileSync(file, "utf8"), `${mine}${BEGIN}\n`);
});

test("Codex AGENTS.md: an AGENTS.override.md is reported manual and nothing is written", t => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  mkdirSync(join(m.home, ".codex"), { recursive: true });
  writeFileSync(join(m.home, ".codex/AGENTS.override.md"), "override\n");
  for (const args of [["--check"], []]) {
    assert.match(line(run(m, args), "codex-agents"), /^\s+manual\s+codex-agents\s+~\/\.codex\/AGENTS\.override\.md exists/);
    assert.equal(existsSync(join(m.home, ".codex/AGENTS.md")), false);
  }
});

test('input theme opt-out preserves an existing operator palette and both selected themes', t => {
  const m = machine(); t.after(() => rmSync(m.base, { recursive: true, force: true }));
  for (const dir of ['.claude', '.codex', '.config/ghostty']) mkdirSync(join(m.home, dir), { recursive: true });
  writeFileSync(join(m.home, '.claude/settings.json'), '{"theme":"light"}\n');
  writeFileSync(join(m.home, '.codex/config.toml'), '[tui]\ntheme = "chosen"\n');
  const ghostty = 'theme = chosen\npalette = 1=#abcdef\n';
  writeFileSync(join(m.home, '.config/ghostty/config.ghostty'), ghostty);
  const r = run(m, [], { ORBIT_INPUT_THEME: 'off' });
  assert.notEqual(r.status, 1, r.out);
  assert.match(r.out, /input-theme\s+skipped/);
  assert.equal(readJson(join(m.home, '.claude/settings.json')).theme, 'light');
  assert.ok(readFileSync(join(m.home, '.codex/config.toml'), 'utf8').includes('[tui]\ntheme = "chosen"\n'));
  assert.equal(readFileSync(join(m.home, '.config/ghostty/config.ghostty'), 'utf8'), ghostty);
  assert.ok(!existsSync(join(m.home, '.codex/themes/orbit-input.tmTheme')));
});

test('Antigravity plugin: install.sh registers ~/.gemini/config/plugins.json when agy or ~/.gemini is present', t => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  // Without agy or ~/.gemini, agy-plugin skips cleanly without creating ~/.gemini.
  const withoutAgy = run(m, ['--check']);
  assert.match(line(withoutAgy, 'agy-plugin'), /^\s+ok\s+agy-plugin\s+Antigravity not installed/);
  assert.equal(existsSync(join(m.home, '.gemini')), false);

  // Once ~/.gemini exists, --check reports would, apply registers Orbit, and repeat runs are ok.
  mkdirSync(join(m.home, '.gemini'), { recursive: true });
  const check = run(m, ['--check']);
  assert.match(line(check, 'agy-plugin'), /^\s+would\s+agy-plugin\s+/);
  assert.equal(existsSync(join(m.home, '.gemini/config/plugins.json')), false);

  const first = run(m);
  assert.match(line(first, 'agy-plugin'), /^\s+set\s+agy-plugin\s+/);
  const plugins = readJson(join(m.home, '.gemini/config/plugins.json'));
  assert.deepEqual(plugins.entries, [{ path: join(ORBIT.replace(/\/$/, ''), 'plugin/antigravity') }]);

  const again = run(m);
  assert.match(line(again, 'agy-plugin'), /^\s+ok\s+agy-plugin\s+/);
});

test('Personal sync: install.sh links shared skills and syncs optional PERSONAL.md across providers', t => {
  const m = machine();
  t.after(() => rmSync(m.base, { recursive: true, force: true }));
  mkdirSync(join(m.home, '.agents/skills/my-skill'), { recursive: true });
  writeFileSync(join(m.home, '.agents/skills/my-skill/SKILL.md'), '---\nname: my-skill\n---\n');
  mkdirSync(join(m.home, '.config/orbit'), { recursive: true });
  writeFileSync(join(m.home, '.config/orbit/PERSONAL.md'), 'Always prefer plain language.\n');
  mkdirSync(join(m.home, '.gemini'), { recursive: true });

  const check = run(m, ['--check']);
  assert.match(line(check, 'shared-skills'), /^\s+would\s+shared-skills\s+/);
  assert.match(line(check, 'personal-rules'), /^\s+would\s+personal-rules\s+/);
  assert.equal(existsSync(join(m.home, '.claude/skills/my-skill')), false);

  const first = run(m);
  assert.match(line(first, 'shared-skills'), /^\s+set\s+shared-skills\s+/);
  assert.match(line(first, 'personal-rules'), /^\s+set\s+personal-rules\s+/);
  assert.equal(readlinkSync(join(m.home, '.claude/skills/my-skill')), join(m.home, '.agents/skills/my-skill'));
  assert.match(readFileSync(join(m.home, '.claude/CLAUDE.md'), 'utf8'), /Always prefer plain language\./);
  assert.match(readFileSync(join(m.home, '.codex/AGENTS.md'), 'utf8'), /Always prefer plain language\./);
  assert.match(readFileSync(join(m.home, '.gemini/config/rules/AGENTS.md'), 'utf8'), /Always prefer plain language\./);
  assert.deepEqual(readJson(join(m.home, '.gemini/config/skills.json')).entries, [{ path: '~/.agents/skills' }]);

  const again = run(m);
  assert.match(line(again, 'shared-skills'), /^\s+ok\s+shared-skills\s+/);
  assert.match(line(again, 'personal-rules'), /^\s+ok\s+personal-rules\s+/);
});
