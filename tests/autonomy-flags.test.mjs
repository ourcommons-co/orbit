import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { adoptFixture } from "./helpers/ops-fixture.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { switchFile } from "../plugin/lib/autonomy.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const AGENTS = join(import.meta.dirname, "..", "ops", "agents.zsh");
const MENU = readFileSync(join(import.meta.dirname, "..", "ops", "ops_menu.zsh"), "utf8");
const NO_ZSH = spawnSync("sh", ["-c", "command -v zsh"]).status !== 0 ? "needs zsh" : false;

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "orbit-flags-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, "home"), bin = join(base, "bin"), main = join(base, "main"), log = join(base, "ops.log");
  for (const d of [home, bin, main]) mkdirSync(d, { recursive: true });
  const processes = join(base, 'processes.json'); writeFileSync(processes, '[]');
  const logger = (tool) => `#!${process.execPath}\nrequire('fs').appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2), role: process.env.ORBIT_SESSION_ROLE ?? null }) + '\\n');\n`;
  for (const tool of ["claude", "codex", "agy"]) { writeFileSync(join(bin, tool), logger(tool)); chmodSync(join(bin, tool), 0o755); }
  spawnSync("git", ["init", "-q", "-b", "staging", main]); hermeticGit(main);
  adoptFixture(main, { extra: { yolo: { migrations: "additive" }, worktrees: { autoClean: false } } });
  spawnSync("git", ["-C", main, "-c", "user.email=t@t", "-c", "user.name=t", "add", "-A"]);
  spawnSync("git", ["-C", main, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]);
  // Hold checks read the unmerged commits against the configured remote base.
  assert.equal(spawnExited("git", ["-C", main, "update-ref", "refs/remotes/origin/staging", "HEAD"]).status, 0);
  const env = { PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, XDG_CONFIG_HOME: join(home, "config"), TMPDIR: base, ORBIT_HOME: join(import.meta.dirname, ".."), ORBIT_MAIN: main, ORBIT_BASE: "staging", TERM_PROGRAM: "", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(base, "gitconfig"), OPS_LOG: log, OPS_PROCS: processes }; // path-allow: git and zsh exercise the launcher with stubbed providers
  const on = () => { mkdirSync(join(home, "config", "orbit"), { recursive: true }); writeFileSync(switchFile(env, home), JSON.stringify({ [main]: { since: "2026-10-06T00:00:00.000Z" } })); };
  const zsh = (body) => spawnExited("zsh", ["-f", "-c", `source ${JSON.stringify(AGENTS)}\n_agent_guard() { return 0; }\n_tab_watch() { return 1; }\n${body}`], { cwd: main, encoding: "utf8", env });
  const calls = () => { try { return readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  return { main, env, on, zsh, calls };
}

test("the claude and codex wrappers add the bypass flag in yolo, and not otherwise", { skip: NO_ZSH }, (t) => {
  const f = fixture(t);
  f.zsh("claude 'hello'; codex 'hello'");
  assert.deepEqual(f.calls().map((c) => c.argv.includes("--dangerously-skip-permissions") || c.argv.includes("--dangerously-bypass-approvals-and-sandbox")), [false, false]);
  f.on();
  f.zsh("claude 'hello'; codex 'hello'");
  const [c, x] = f.calls().slice(2);
  assert.equal(c.argv[0], "--dangerously-skip-permissions");
  assert.ok(x.argv.includes("--dangerously-bypass-approvals-and-sandbox"));
});

test("a permission flag the operator typed wins", { skip: NO_ZSH }, (t) => {
  const f = fixture(t); f.on();
  f.zsh("claude --permission-mode default 'hi'; codex -s read-only 'hi'; claude --version");
  for (const c of f.calls()) assert.ok(!c.argv.some((a) => a.startsWith("--dangerously")), JSON.stringify(c.argv));
});

test("dispatch, resume and clean: the sources reserve, take over and unlock worktrees", () => {
  const src = readFileSync(AGENTS, "utf8");
  assert.match(src, /_task_claude_bg "\$act" "\$dir" "\$launch" "\$name" "\$brief" "\$\{yolo\[@\]\}"/, "dispatch passes the yolo flags");
  // A refusal there stops the dispatch and drops the worktree it cut, while untouched (BF-MVEWBSCR3A6B).
  const refuse = String.raw`\|\| \{ _task_uncut "\$dir" "\$ebr" "\$made"; return 1; \}`;
  assert.match(src, new RegExp(String.raw`_wt_take "\$dir" ${refuse}\n\s+_wt_auto_trigger\n\s+_task_claude_bg "\$act" "\$dir"`), "Claude reserves before launch; refusal stops it");
  const codex = src.match(/^    codex\|codex-tab\)\n([\s\S]*?)^      ;;/m)[1];
  assert.match(codex, new RegExp(String.raw`_wt_take "\$dir" --codex ${refuse}\n\s+_wt_auto_trigger\n\s+if \[\[ \$engine == codex \]\]; then[^\n]*\n\s+AGENT_ROLE=\$\{AGENT_ROLE:-codex\}\n\s+cd "\$dir" \|\| return 1\n\s+_agent_retitle\n\s+unset ORBIT_SESSION_ROLE\n\s+print -rz`), "both Codex paths reserve before the same-shell branch changes folder and pre-types");
  assert.match(codex, /print -rz[^\n]*\n\s+_agent_ops_hint\n\s+return\n\s+fi\n\s+_codex_tab/, "new-tab Codex dispatch follows the shared reservation");
  const resume = src.match(/^_wt_resume\(\) \{[\s\S]*?^\}$/m)[0];
  assert.doesNotMatch(resume, /_wt_reserve/, "resume leaves the reservation to the tab's wrapper, which would refuse a fresh one");
  assert.match(src, /_agent_guard "\$tool" "\$target" \|\| return 1\n\s+_agent_reserve "\$tool" "\$target" \|\| return 1/, "the claude/codex wrappers reserve before they launch");
  const clean = src.match(/^_wt_clean\(\) \{[\s\S]*?^\}$/m)[0];
  assert.ok(clean.indexOf('_wt_recheck "$wpath"') < clean.indexOf('_wt_remove_rows "$wpath"'), "row removal follows the final agent check");
  assert.ok(clean.includes('_wt_transition _wt_retire "$wpath" "$wlockwhy"'), "without rows, clean still releases the judged lock and moves in one transition");
  const retire = src.match(/^_wt_retire\(\) \{[\s\S]*?^\}$/m)[0];
  assert.ok(retire.indexOf('_wt_unlock_orbit "$1" "$2"') < retire.indexOf('mv "$1" "$3"'), "the judged lock is compared and released, then the folder moves");
});

test("_wt_reserve locks a linked worktree once and refuses it while held; _wt_unlock_orbit drops only an Orbit lock", { skip: NO_ZSH }, (t) => {
  const f = fixture(t);
  const wt = join(dirname(f.main), "wt-a"), bs = join(dirname(f.main), "wt-bs");
  spawnSync("git", ["-C", f.main, "worktree", "add", "-q", "-b", "feat/a", wt], { env: f.env });
  spawnSync("git", ["-C", f.main, "worktree", "add", "-q", "--detach", "--lock", "--reason", "ops brainstorm space", bs], { env: f.env });
  const lockOf = (p) => {
    const out = spawnSync("git", ["-C", f.main, "worktree", "list", "--porcelain"], { encoding: "utf8", env: f.env }).stdout;
    const line = (out.split("\n\n").find((b) => b.startsWith(`worktree ${p}\n`)) || "").split("\n").find((x) => x.startsWith("locked"));
    return line === undefined ? null : line.slice(7);
  };
  let r = f.zsh(`_wt_reserve ${JSON.stringify(wt)}`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "", "silent when it succeeds");
  assert.match(lockOf(wt), /^orbit:launch=\d+$/);
  r = f.zsh(`_wt_reserve ${JSON.stringify(wt)} || print -r -- stopped`);
  assert.match(r.stderr, /is held by another launch/);
  assert.match(r.stdout, /stopped/);
  r = f.zsh(`_wt_reserve ${JSON.stringify(bs)} || print -r -- stopped`);
  assert.match(r.stderr, /not Orbit's to hand out/);
  assert.match(r.stdout, /stopped/);
  r = f.zsh(`_wt_unlock_orbit ${JSON.stringify(bs)} && _wt_unlock_orbit ${JSON.stringify(wt)} && print -r -- ok`);
  assert.match(r.stdout, /ok/);
  assert.equal(lockOf(wt), null, "the Orbit lock is gone");
  assert.equal(lockOf(bs), "ops brainstorm space", "the brainstorm space keeps its lock");
});

test("_wt_take checks successful owner reads and reserves unlocked, ended-session and expired-launch worktrees", { skip: NO_ZSH }, async (t) => {
  const f = fixture(t);
  const wt = join(dirname(f.main), "wt-l");
  spawnSync("git", ["-C", f.main, "worktree", "add", "-q", "-b", "feat/l", wt], { env: f.env });
  const lock = (reason) => {
    spawnSync("git", ["-C", f.main, "worktree", "unlock", wt], { env: f.env });
    spawnSync("git", ["-C", f.main, "worktree", "lock", "--reason", reason, wt], { env: f.env });
  };
  const lockOf = () => spawnSync("git", ["-C", f.main, "worktree", "list", "--porcelain"], { encoding: "utf8", env: f.env }).stdout.match(/locked (orbit:\S+)/)?.[1];
  for (const [label, reason, status] of [
    ["unlocked", undefined, 0],
    ["ended session", "orbit:session=S9@1", 0],
    ["expired launch", `orbit:launch=${Date.now() - 11 * 60 * 1000}`, 0],
    ["fresh launch", `orbit:launch=${Date.now()}`, 1],
  ]) {
    await t.test(label, () => {
      if (reason) lock(reason);
      let r = f.zsh(`_wt_take ${JSON.stringify(wt)} --check`);
      assert.equal(r.status, status, r.stderr);
      assert.equal(lockOf(), reason, "checking never changes ownership");
      r = f.zsh(`_wt_take ${JSON.stringify(wt)}`);
      assert.equal(r.status, status, r.stderr);
      if (status) {
        assert.match(r.stderr, /is being launched into; try again in a few minutes/);
        assert.equal(lockOf(), reason, "the starting launch keeps its lock");
      } else {
        assert.match(lockOf(), /^orbit:launch=\d+$/);
        assert.notEqual(lockOf(), reason, "the available worktree gets a new reservation");
      }
      assert.deepEqual(f.calls(), [], "reservation alone never launches a provider");
    });
  }
});

test("_wt_take refuses a failed PATH owner query before reserving a fresh launch lock", { skip: NO_ZSH }, async (t) => {
  const f = fixture(t), wt = join(dirname(f.main), "wt-owner-failure");
  const queries = join(dirname(f.main), "owner-queries.log"), node = join(f.env.PATH.split(":")[0], "node");
  const git = (...args) => {
    const r = spawnExited("git", ["-C", f.main, ...args], { encoding: "utf8", env: f.env });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  git("worktree", "add", "-q", "-b", "feat/owner-failure", wt);
  writeFileSync(node, `#!${process.execPath}
const { appendFileSync } = require('fs');
const { spawnSync } = require('child_process');
const args = process.argv.slice(2);
if (args[0]?.endsWith('/worktree-owner.mjs')) {
  appendFileSync(${JSON.stringify(queries)}, args[1] + '\\n');
  if (args[1] === 'owner') {
    process.stderr.write('fixture-owner-unreadable\\n');
    process.exit(7);
  }
}
const r = spawnSync(${JSON.stringify(process.execPath)}, args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
`);
  chmodSync(node, 0o755);
  for (const flags of ["", "--check", "--codex", "--mirror"]) {
    await t.test(flags || "mutation", () => {
      const fresh = `orbit:launch=${Date.now()}`;
      git("worktree", "lock", "--reason", fresh, wt);
      const before = git("worktree", "list", "--porcelain");
      writeFileSync(queries, "");
      const r = f.zsh(`_wt_take ${JSON.stringify(wt)} ${flags} && command claude hi`);
      const after = git("worktree", "list", "--porcelain");
      git("worktree", "unlock", wt);
      assert.equal(r.status, 7, `${r.stderr}\nqueries: ${readFileSync(queries, "utf8")}\nlocks: ${after}`);
      assert.match(r.stderr, /fixture-owner-unreadable/);
      assert.equal(after, before, "the fresh launch lock is unchanged");
      assert.equal(readFileSync(queries, "utf8"), "owner\n", "no reservation is attempted");
      assert.deepEqual(f.calls(), [], "no provider is launched");
    });
  }
});

test("the claude and codex wrappers reserve the linked worktree they launch into, or refuse a held one", { skip: NO_ZSH }, (t) => {
  const f = fixture(t); f.on();
  const add = (name, reason) => {
    const p = join(dirname(f.main), name);
    spawnSync("git", ["-C", f.main, "worktree", "add", "-q", "-b", `feat/${name}`, p], { env: f.env });
    if (reason) spawnSync("git", ["-C", f.main, "worktree", "lock", "--reason", reason, p], { env: f.env });
    return p;
  };
  const lockOf = (p) => {
    const out = spawnSync("git", ["-C", f.main, "worktree", "list", "--porcelain"], { encoding: "utf8", env: f.env }).stdout;
    const line = (out.split("\n\n").find((b) => b.startsWith(`worktree ${p}\n`)) || "").split("\n").find((x) => x.startsWith("locked"));
    return line === undefined ? null : line.slice(7);
  };
  const launched = () => f.calls().length;
  const free = add("wt-free"), cx = add("wt-cx"), held = add("wt-held", "orbit:session=S9@1"), space = add("wt-space", "ops brainstorm space");
  const starting = add("wt-starting", `orbit:launch=${Date.now()}`), sub = join(free, "src");
  mkdirSync(sub);

  let r = f.zsh(`_agent_holds() { print -r -- $'HOLD\\t'${JSON.stringify(free)}$'\\tclaude:4242\\tfolder'; }\ncd ${JSON.stringify(sub)} && claude hi`);
  assert.equal(r.status, 1, 'a live by-path holder refuses even an unlocked worktree');
  assert.match(r.stderr, /already has an agent/);
  assert.equal(lockOf(free), null);
  assert.equal(launched(), 0);
  r = f.zsh(`cd ${JSON.stringify(sub)} && claude hi`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(lockOf(free), /^orbit:launch=\d+$/, "plain claude in an unlocked worktree reserves it for its SessionStart claim");
  assert.equal(launched(), 1);
  r = f.zsh(`cd ${JSON.stringify(cx)} && codex hi`);
  assert.match(lockOf(cx), /^orbit:session=codex:\d+$/, "Codex keeps its lasting lock");

  r = f.zsh(`_agent_holds() { print -r -- $'HOLD\\t'${JSON.stringify(held)}$'\\tclaude:4242\\tfolder'; }\ncd ${JSON.stringify(held)} && claude hi`);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not started: .*wt-held already has an agent \(claude:4242\)/);
  assert.equal(lockOf(held), "orbit:session=S9@1");
  r = f.zsh(`cd ${JSON.stringify(starting)} && claude hi`);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not started: .*is being launched into/);
  assert.equal(launched(), 2, "neither refused launch ran");

  r = f.zsh(`_agent_holds() { return 0; }\ncd ${JSON.stringify(held)} && claude hi`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(lockOf(held), /^orbit:launch=\d+$/, "no live agent: the ended session's lock is taken over");
  r = f.zsh(`cd ${JSON.stringify(space)} && claude hi`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(lockOf(space), "ops brainstorm space", "a foreign lock: launched, not reserved");
  r = f.zsh("claude hi");
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(spawnSync("git", ["-C", f.main, "worktree", "list", "--porcelain"], { encoding: "utf8", env: f.env }).stdout.split("\n\n")[0], /locked/, "the main checkout is never reserved");
  assert.equal(launched(), 5);

  const plain = add("wt-plain");
  r = f.zsh(`cd ${JSON.stringify(plain)} && claude --version && AGENT_SHARE=1 claude hi`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(lockOf(plain), null, "a passthrough subcommand and AGENT_SHARE=1 reserve nothing");
});

test("an unreadable owner refuses an interactive launch", { skip: NO_ZSH }, async (t) => {
  const f = fixture(t);
  const wt = join(dirname(f.main), "wt-unreadable"), node = join(f.env.PATH.split(":")[0], "node");
  assert.equal(spawnExited("git", ["-C", f.main, "worktree", "add", "-q", "-b", "feat/unreadable", wt], { env: f.env }).status, 0);
  const queries = join(dirname(f.main), "owner-queries.log");
  writeFileSync(node, `#!${process.execPath}
const { appendFileSync } = require('fs');
const { spawnSync } = require('child_process');
const args = process.argv.slice(2);
if (args[0]?.endsWith('/worktree-owner.mjs')) {
  appendFileSync(${JSON.stringify(queries)}, args[1] + '\\n');
  if (args[1] === 'owner') {
    process.stderr.write('fixture-owner-unreadable\\n');
    process.exit(7);
  }
}
const r = spawnSync(${JSON.stringify(process.execPath)}, args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
`);
  chmodSync(node, 0o755);
  for (const [label, command, status] of [
    ["owner query", '_wt_owner "$PWD"', 7],
    ["reservation", '_agent_reserve claude "$PWD"', 7],
    ["Claude wrapper", "claude hi", 1],
    ["Codex wrapper", "codex hi", 1],
  ]) {
    await t.test(label, () => {
      writeFileSync(queries, "");
      const r = f.zsh(`cd ${JSON.stringify(wt)} && ${command}`);
      assert.equal(r.status, status, `${label}: ${r.stderr}`);
      assert.match(r.stderr, /fixture-owner-unreadable/);
      assert.equal(readFileSync(queries, "utf8"), "owner\n", "no reservation is attempted after the failed query");
      assert.deepEqual(f.calls(), [], "no provider is launched");
      const trees = spawnExited("git", ["-C", f.main, "worktree", "list", "--porcelain"], { encoding: "utf8", env: f.env });
      assert.equal(trees.status, 0, trees.stderr);
      assert.doesNotMatch(trees.stdout, /^locked/m, "no worktree is reserved");
    });
  }
  await t.test("AGENT_SHARE bypasses even an unreadable owner", () => {
    writeFileSync(queries, "");
    writeFileSync(f.env.OPS_LOG, "");
    const r = f.zsh(`cd ${JSON.stringify(wt)} && AGENT_SHARE=1 claude hi && AGENT_SHARE=1 codex hi`);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(queries, "utf8"), "");
    assert.deepEqual(f.calls().map(c => c.tool), ["claude", "codex"]);
  });
});

test("a Claude dispatch whose `claude --bg` fails releases its launch lock, so the retry is not refused (source)", () => {
  const src = readFileSync(AGENTS, "utf8");
  assert.match(src, /_task_claude_bg "\$act" "\$dir" "\$launch" "\$name" "\$brief" "\$\{yolo\[@\]\}" \|\| \{ _wt_untake "\$dir"; return 1; \}/, "a failed launch drops the reservation it just took");
});

test("_wt_untake drops the reservation this shell made and nothing else", { skip: NO_ZSH }, (t) => {
  const f = fixture(t);
  const add = (name, reason) => {
    const p = join(dirname(f.main), name);
    spawnSync("git", ["-C", f.main, "worktree", "add", "-q", "-b", `feat/${name}`, p], { env: f.env });
    if (reason) spawnSync("git", ["-C", f.main, "worktree", "lock", "--reason", reason, p], { env: f.env });
    return p;
  };
  const lockOf = (p) => {
    const out = spawnSync("git", ["-C", f.main, "worktree", "list", "--porcelain"], { encoding: "utf8", env: f.env }).stdout;
    const line = (out.split("\n\n").find((b) => b.startsWith(`worktree ${p}\n`)) || "").split("\n").find((x) => x.startsWith("locked"));
    return line === undefined ? null : line.slice(7);
  };
  const own = add("wt-own"), codex = add("wt-codex"), claimed = add("wt-claimed");
  const otherLaunch = `orbit:launch=${Date.now()}`;
  const other = add("wt-other", otherLaunch), session = add("wt-session", "orbit:session=S9@1"), space = add("wt-space", "ops brainstorm space");
  // T-MWER8SVF7PY4: a dispatch releases the reservation it made (the reason it wrote), not whatever Orbit lock is there
  let r = f.zsh([
    `_wt_reserve ${JSON.stringify(own)} && _wt_untake ${JSON.stringify(own)}`,
    `_wt_reserve ${JSON.stringify(codex)} --codex && _wt_untake ${JSON.stringify(codex)}`,
    // the launch started and its session claimed the worktree before the failure was seen
    `_wt_reserve ${JSON.stringify(claimed)} && git -C "$ORBIT_MAIN" worktree unlock ${JSON.stringify(claimed)} && git -C "$ORBIT_MAIN" worktree lock --reason orbit:session=S1@1 ${JSON.stringify(claimed)} && _wt_untake ${JSON.stringify(claimed)}`,
    ...[other, session, space].map((p) => `_wt_untake ${JSON.stringify(p)}`),
    `_wt_untake ${JSON.stringify(own)} && print -r -- done`,
  ].join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "done\n", "silent, and untaking again is a no-op");
  assert.equal(lockOf(own), null, "the launch reservation it made is gone");
  assert.equal(lockOf(codex), null, "and so is a Codex reservation, Codex's lasting lock");
  assert.equal(lockOf(claimed), "orbit:session=S1@1", "a session that claimed it keeps its lock");
  assert.equal(lockOf(other), otherLaunch, "another launch's reservation stays");
  assert.equal(lockOf(session), "orbit:session=S9@1", "a session's lock stays");
  assert.equal(lockOf(space), "ops brainstorm space", "a foreign lock stays");
  // the failure mode: a release that cannot take the transition lock says so and leaves the reservation
  r = f.zsh(`_wt_reserve ${JSON.stringify(own)} && mkdir "$(git -C "$ORBIT_MAIN" rev-parse --path-format=absolute --git-common-dir)/orbit-owner.lock" && print -r -- '{"pid":${process.pid},"token":"held","at":${Date.now()}}' > "$(git -C "$ORBIT_MAIN" rev-parse --path-format=absolute --git-common-dir)/orbit-owner.lock/holder.json" && ORBIT_OWNER_WAIT=0.2 _wt_untake ${JSON.stringify(own)}`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, new RegExp(`lock busy: \\S+ is held by pid ${process.pid} for \\d+s; retry`));
  assert.match(lockOf(own), /^orbit:launch=\d+$/, "the reservation stays until it expires or a retry releases it");
});


test("new execution tabs remove inherited scoping before launching Claude or Codex", { skip: NO_ZSH }, t => {
  const f = fixture(t); f.env.ORBIT_SESSION_ROLE = "scoping";
  const osascript = join(f.env.PATH.split(":")[0], "osascript");
  writeFileSync(osascript, `#!${process.execPath}
const {spawnSync} = require('child_process');
const [tool, dir, title, command] = process.argv.slice(-5);
const r = spawnSync('zsh', ['-f', '-c', command], {cwd: dir, env: process.env, encoding: 'utf8'}); // env-allow: the stand-in tab opener forwards the environment it was given
process.stderr.write(r.stderr); process.stdout.write('tab-id'); process.exit(r.status);
`); chmodSync(osascript, 0o755);
  const r = f.zsh('_in_ghostty() { return 0; }\n_agent_tab claude "$PWD" "batch plan" "claude plan"\n_agent_tab codex "$PWD" "stranded resume" "codex resume old brief"');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(f.calls().map(c => [c.tool, c.role]), [["claude", null], ["codex", null]]);
  assert.equal(f.env.ORBIT_SESSION_ROLE, "scoping", "caller retains its role");
});

test("two reservations at once: one wins", async (t) => {
  // T-MWER8SVF7PY4: reserve reads the lock and relocks inside the per-repository transition, so two started together
  // cannot both read the worktree as free. Each round starts a pair of reservations of a fresh unlocked worktree.
  const base = realpathSync(mkdtempSync(join(tmpdir(), "reserve-race-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repo = join(base, "repo");
  spawnExited("git", ["init", "-q", repo]); hermeticGit(repo);
  spawnExited("git", ["-C", repo, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "root"]);
  const owner = join(import.meta.dirname, "..", "plugin", "lib", "worktree-owner.mjs");
  const { spawn } = await import("node:child_process");
  const reserve = (dir) => new Promise((resolve) => {
    const child = spawn(process.execPath, [owner, "reserve", dir], { stdio: ["ignore", "pipe", "pipe"], env: hermeticEnv() });
    let out = "";
    child.stdout.on("data", (b) => { out += b; }); child.stderr.on("data", (b) => { out += b; });
    child.on("close", (code) => resolve({ code, out }));
  });
  for (let round = 0; round < 4; round++) {
    const dir = join(base, `wt-${round}`);
    spawnExited("git", ["-C", repo, "worktree", "add", "-q", "-b", `b${round}`, dir]);
    const results = await Promise.all([reserve(dir), reserve(dir)]);
    assert.deepEqual(results.map((r) => r.code).sort(), [0, 1], `round ${round}: ${results.map((r) => r.out.trim()).join(" | ")}`);
    assert.match(results.find((r) => r.code === 1).out, /held by another launch/);
  }
  const common = spawnExited("git", ["-C", repo, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).stdout.trim();
  assert.equal(existsSync(join(common, "orbit-owner.lock")), false, "the transition lock is released");
});

test("launching agy, claude or codex in a main-base repo after a staging-base repo reloads Orbit config", { skip: NO_ZSH }, (t) => {
  const f = fixture(t);
  const bin = f.env.PATH.split(":")[0];
  writeFileSync(join(bin, "agy"), `#!${process.execPath}\nrequire('fs').appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'agy', argv: process.argv.slice(2), base: process.env.ORBIT_BASE ?? null }) + '\\n');\n`);
  chmodSync(join(bin, "agy"), 0o755);
  const other = join(dirname(f.main), "other-main");
  mkdirSync(other, { recursive: true });
  assert.equal(spawnExited("git", ["init", "-q", "-b", "main", other], { env: f.env }).status, 0); hermeticGit(other, { env: f.env });
  adoptFixture(other, { base: "main", backlog: false, adapter: false });
  assert.equal(spawnExited("git", ["-C", other, "-c", "user.email=t@t", "-c", "user.name=t", "add", "-A"], { env: f.env }).status, 0);
  assert.equal(spawnExited("git", ["-C", other, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"], { env: f.env }).status, 0);
  assert.equal(spawnExited("git", ["-C", other, "update-ref", "refs/remotes/origin/main", "HEAD"], { env: f.env }).status, 0);
  for (const [tool, cmd] of [["agy", "agy hi"], ["claude", "claude hi"], ["codex", "codex hi"]]) {
    const wt = join(dirname(f.main), `wt-other-${tool}`);
    assert.equal(spawnExited("git", ["-C", other, "worktree", "add", "-q", "-b", `feat/${tool}`, wt, "origin/main"], { env: f.env }).status, 0);
    // Run without stubbing _agent_guard so both _agent_guard and _agent_reserve -> _wt_tasks execute with the real base.
    const r = spawnExited("zsh", ["-f", "-c",
      `source ${JSON.stringify(AGENTS)}\n_tab_watch() { return 1; }\ncd ${JSON.stringify(wt)} && ${cmd} && print -r -- "base=$ORBIT_BASE main=$ORBIT_MAIN"`,
    ], { cwd: f.main, encoding: "utf8", env: f.env });
    assert.equal(r.status, 0, `${tool}: ${r.stderr}\n${r.stdout}`);
    assert.doesNotMatch(r.stderr, /ambiguous argument|cannot read its commits/, `${tool}: ${r.stderr}`);
    assert.match(r.stdout, new RegExp(`^base=main main=${other.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"), `${tool}: ${r.stdout}`);
  }
  assert.deepEqual(f.calls().map((c) => c.tool), ["agy", "claude", "codex"]);
});

test("BF-MX8ECB5CCF9J: an agy permission flag the operator typed wins", { skip: NO_ZSH }, (t) => {
  const f = fixture(t); f.on();
  const r = f.zsh("agy --dangerously-skip-permissions 'hi'; agy --mode plan 'hi'; agy --mode=auto 'hi'; agy --sandbox 'hi'");
  assert.equal(r.status, 0, r.stderr);
  const calls = f.calls();
  assert.equal(calls.length, 4);
  assert.equal(calls[0].argv.filter(a => a === '--dangerously-skip-permissions').length, 1);
  for (const c of calls.slice(1)) assert.ok(!c.argv.includes('--dangerously-skip-permissions'), JSON.stringify(c.argv));
});

test("BF-MX8ECB5CCF9J: a Codex permission word on an agy line does not suppress yolo", { skip: NO_ZSH }, (t) => {
  const f = fixture(t); f.on();
  const r = f.zsh("agy -s read-only 'hi'; agy --full-auto 'hi'");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(f.calls().length, 2);
  for (const c of f.calls()) assert.ok(c.argv.includes('--dangerously-skip-permissions'), JSON.stringify(c.argv));
});
