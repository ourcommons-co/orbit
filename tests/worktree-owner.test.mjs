import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lanes } from "./helpers/yolo.mjs";
import { backgroundClaudePs, DAEMON, SPARE } from "./helpers/claude-bg-ps.mjs";
import { claim, claudePid, codexComm, codexPid, LAUNCH_PREFIX, listTrees, operatorClaimIn, owner, real, reserve, SESSION_PREFIX, standing, treeAt } from "../plugin/lib/worktree-owner.mjs";
import { BACKLOG_LOCK_PREFIX } from "../ops/brainstorm.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

test("a dead-pid session lock still reads own beside the release hook", (t) => {
  const l = lanes(t), ended = spawnExited(process.execPath, ["-e", "0"]).pid;
  const cwd = l.add("dead-pid", `${SESSION_PREFIX}ended@${ended}`);
  assert.equal(standing(treeAt(listTrees(l.main), cwd), "successor"), "own");
});

test("a brainstorm's backlog worktree lock (orbit:brainstorm=<slug>) is foreign: neither refused, claimed nor handed out", (t) => {
  const l = lanes(t);
  const reason = `${BACKLOG_LOCK_PREFIX}levy-reminders-by-sms`;
  const bwt = l.add("bwt", reason);
  const trees = listTrees(l.main);
  assert.deepEqual(owner(treeAt(trees, bwt)), { kind: "foreign", reason });
  assert.equal(standing(treeAt(trees, join(bwt, "backlog", "t-x.md")), "S1"), "foreign");
  assert.equal(claim(treeAt(trees, bwt), "S1"), false, "never claimed by a session");
  const r = reserve(bwt, { takeover: true });
  assert.equal(r.ok, false);
  assert.match(r.message, /is locked \(orbit:brainstorm=levy-reminders-by-sms\): not Orbit's to hand out/);
  assert.equal(treeAt(listTrees(l.main), bwt).locked, reason, "the lock is untouched");
});

test("listTrees and standing: own, other, unlocked, foreign, main, outside", (t) => {
  const l = lanes(t);
  const trees = listTrees(l.main);
  assert.equal(trees[0].main, true);
  const at = (p) => standing(treeAt(trees, p), "S1");
  assert.equal(at(join(l.own, "src", "deep")), "own", "a path inside a worktree");
  assert.equal(at(l.other), "other");
  assert.equal(at(l.free), "unlocked");
  assert.equal(at(l.space), "foreign", "a non-Orbit lock is left alone");
  assert.equal(at(join(l.main, "README.md")), "main");
  assert.equal(standing(treeAt(trees, tmpdir()), "S1"), "outside");
});

test("treeAt sees through a symlinked spelling", (t) => {
  const l = lanes(t);
  const linkDir = realpathSync(mkdtempSync(join(tmpdir(), "orbit-link-")));
  t.after(() => rmSync(linkDir, { recursive: true, force: true }));
  const link = join(linkDir, "own-link");
  symlinkSync(l.own, link);
  assert.equal(standing(treeAt(listTrees(l.main), join(link, "x.txt")), "S1"), "own");
});

test("launch reservations: claimable for ten minutes, then stale", (t) => {
  const l = lanes(t);
  const now = Date.now();
  const fresh = l.add("fresh", `${LAUNCH_PREFIX}${now}`);
  const stale = l.add("stale", `${LAUNCH_PREFIX}${now - 11 * 60_000}`);
  const trees = listTrees(l.main);
  assert.equal(owner(treeAt(trees, fresh), now).kind, "launch");
  assert.equal(standing(treeAt(trees, fresh), "S9", now), "other", "reserved for the session being launched");
  assert.equal(standing(treeAt(trees, stale), "S9", now), "unlocked");
  assert.equal(claim(treeAt(trees, fresh), "S9", now), true);
  assert.equal(standing(treeAt(listTrees(l.main), fresh), "S9", now), "own");
  assert.equal(claim(treeAt(listTrees(l.main), l.other), "S9", now), false, "never another session's");
  assert.equal(claim(treeAt(listTrees(l.main), l.space), "S9", now), false, "never a foreign lock");
});

test("reserve: locks a free worktree for the launch, refuses a held one unless taking over, codex locks for good", (t) => {
  const l = lanes(t);
  assert.equal(reserve(l.free).ok, true);
  assert.equal(owner(treeAt(listTrees(l.main), l.free)).kind, "launch");
  const held = reserve(l.other);
  assert.equal(held.ok, false);
  assert.match(held.message, /held by session S2/);
  assert.equal(reserve(l.other, { takeover: true }).ok, true);
  assert.equal(reserve(l.space, { takeover: true }).ok, false, "a foreign lock is never taken over");
  const cx = l.add("cx");
  assert.equal(reserve(cx, { codex: true, now: 42 }).ok, true);
  assert.equal(treeAt(listTrees(l.main), cx).locked, `${SESSION_PREFIX}codex:42`);
  assert.equal(reserve(l.main).ok, false, "never the main checkout");
});

// A pid that has ended: a short-lived child, waited for.
const deadPid = () => spawnSync(process.execPath, ["-e", "0"]).pid;

test("a session lock's successor: the same Claude process, or any session once that process has ended", (t) => {
  const l = lanes(t);
  const same = l.add("same", `${SESSION_PREFIX}old-1@${process.pid}`);
  const dead = l.add("dead", `${SESSION_PREFIX}old-2@${deadPid()}`);
  const live = l.add("live", `${SESSION_PREFIX}old-3@${process.pid}`);
  const trees = listTrees(l.main);
  assert.deepEqual(owner(treeAt(trees, same)), { kind: "session", id: "old-1", pid: process.pid }, "the id splits on the last @");
  assert.equal(standing(treeAt(trees, same), "new", Date.now(), process.pid), "own", "/clear: same process, new session id");
  assert.equal(standing(treeAt(trees, same), "new", Date.now(), () => process.pid), "own", "the caller's pid may be found lazily");
  assert.equal(standing(treeAt(trees, dead), "new", Date.now(), 1), "own", "an ended process: claimable");
  assert.equal(standing(treeAt(trees, live), "new", Date.now(), 1), "other", "a live, different process");
  assert.equal(standing(treeAt(trees, l.other), "new", Date.now(), 1), "other", "an older lock without a pid has no successor");
  const cx = l.add("cx", `${SESSION_PREFIX}codex:42`);
  assert.equal(standing(treeAt(listTrees(l.main), cx), "new", Date.now(), 1), "other", "nor Codex's");
  assert.equal(claim(treeAt(listTrees(l.main), dead), "new", Date.now(), 777), true);
  assert.equal(treeAt(listTrees(l.main), dead).locked, `${SESSION_PREFIX}new@777`);
  assert.equal(claim(treeAt(listTrees(l.main), live), "new", Date.now(), 1), false, "never a live process's");
  assert.equal(claim(treeAt(listTrees(l.main), l.other), "new", Date.now(), 1), false);
  assert.equal(claim(treeAt(listTrees(l.main), dead), "new", Date.now(), 777), false, "already locked so: nothing to do");
});

test("claudePid: the hook's parent, or past a shell that did not exec the hook", () => {
  assert.equal(claudePid(process.pid), process.pid, "a node parent is the one");
  const lib = new URL("../plugin/lib/worktree-owner.mjs", import.meta.url).href;
  const js = `import { claudePid } from ${JSON.stringify(lib)}; process.stdout.write(process.ppid + " " + claudePid())`;
  // the trailing ':' keeps the shell from exec'ing node, so node's parent is the shell, whose parent is this runner
  const probe = spawnSync("/bin/sh", ["-c", `"$0" --input-type=module -e "$1"; :`, process.execPath, js], { encoding: "utf8" });
  const [parent, found] = probe.stdout.split(" ").map(Number);
  assert.notEqual(parent, process.pid, `node ran under the shell: ${probe.stderr}`);
  assert.equal(found, process.pid, "claudePid steps past it");
});

test("a Codex reservation (orbit:session=codex:<ms>) is claimed only with acceptCodexReserve, and then is that session's", (t) => {
  const l = lanes(t), now = Date.now();
  const wt = l.add("codex-reserved", `${SESSION_PREFIX}codex:${now}`);
  const tree = () => treeAt(listTrees(l.main), wt);
  assert.equal(standing(tree(), "S1", now, process.pid), "other");
  assert.equal(claim(tree(), "S1", now, process.pid), false, "by default no caller (a Claude session) takes it");
  assert.equal(tree().locked, `${SESSION_PREFIX}codex:${now}`);
  assert.equal(claim(tree(), "S1", now, process.pid, { acceptCodexReserve: true }), true);
  assert.equal(tree().locked, `${SESSION_PREFIX}S1@${process.pid}`);
  assert.equal(claim(tree(), "S2", now, null, { acceptCodexReserve: true }), false, "a claimed lock is a normal session lock");
  assert.equal(claim(treeAt(listTrees(l.main), l.other), "S2", now, null, { acceptCodexReserve: true }), false, "never another session's");
  assert.equal(claim(treeAt(listTrees(l.main), l.space), "S2", now, null, { acceptCodexReserve: true }), false, "never a foreign lock");
  const mirror = l.add("mirror-reserved", `${SESSION_PREFIX}mirror:${now}`);
  assert.equal(claim(treeAt(listTrees(l.main), mirror), "S2", now, null, { acceptCodexReserve: true }), false, "only Codex's reservation");
});

test("provider reservation claims require the matching opt-in and recheck a competing session", (t) => {
  const l = lanes(t), now = Date.now();
  for (const provider of ['antigravity', 'codex']) {
    const cwd = l.add(`${provider}-opt-in`, `${SESSION_PREFIX}${provider}:${now}`);
    const tree = () => treeAt(listTrees(l.main), cwd);
    assert.equal(claim(tree(), 'new-session', now), false);
    assert.equal(claim(tree(), 'new-session', now, null, { acceptReserve: provider === 'codex' ? 'antigravity' : 'codex' }), false);
    assert.equal(claim(tree(), 'new-session', now, null, { acceptReserve: 'mirror' }), false);
    const stale = tree();
    assert.equal(claim(tree(), 'new-session', now, null, { acceptReserve: provider }), true);
    assert.deepEqual(owner(tree()), { kind: 'session', id: 'new-session', pid: null });
    assert.equal(claim(stale, 'competitor', now, null, { acceptReserve: provider }), false, 'transition rechecks the current lock');
    assert.equal(tree().locked, `${SESSION_PREFIX}new-session`);
  }
  for (const [name, reason] of [
    ['mirror', `${SESSION_PREFIX}mirror:42`],
    ['malformed', `${SESSION_PREFIX}antigravity:not-a-timestamp`],
    ['live-pid', `${SESSION_PREFIX}antigravity:42@${process.pid}`],
    ['foreign', 'operator hold'],
  ]) {
    const cwd = l.add(name, reason);
    assert.equal(claim(treeAt(listTrees(l.main), cwd), 'new-session', now, null, { acceptReserve: 'antigravity' }), false);
    assert.equal(treeAt(listTrees(l.main), cwd).locked, reason);
  }
});

// BF-MX4KRPE43MX2: `orbit dispatch --provider auto` reserves the worktree before the Router has chosen the harness. It
// reserved as Codex, a lock only a Codex session claims, so a routed Claude or Antigravity session was left outside its
// own worktree. These are the claims each harness's SessionStart hook makes (plugin/hooks/worktree-claim.mjs,
// codex/hooks/session-start.mjs, plugin/antigravity/orbit/hooks/session-start.mjs) against each reservation.
test("R1: a launch reservation is claimed by the SessionStart of whichever harness runs; a Codex reservation only by Codex's; Mirror's by none", (t) => {
  const l = lanes(t), now = Date.now();
  const hooks = { claude: [process.pid, {}], codex: [process.pid, { acceptCodexReserve: true }], antigravity: [null, { acceptReserve: "antigravity" }] };
  const tree = (dir) => treeAt(listTrees(l.main), dir);
  for (const [harness, [pid, options]] of Object.entries(hooks)) {
    const launched = l.add(`launch-${harness}`);
    assert.equal(reserve(launched, { now }).reason, `${LAUNCH_PREFIX}${now}`, "no provider named: a launch reservation");
    assert.equal(claim(tree(launched), `${harness}-session`, now, pid, options), true, `${harness} claims a launch reservation`);
    assert.deepEqual(owner(tree(launched)), { kind: "session", id: `${harness}-session`, pid });
    const codex = l.add(`codex-${harness}`);
    assert.equal(reserve(codex, { now, codex: true }).reason, `${SESSION_PREFIX}codex:${now}`);
    assert.equal(claim(tree(codex), `${harness}-session`, now, pid, options), harness === "codex", `${harness} and a Codex reservation`);
    if (harness !== "codex") assert.equal(tree(codex).locked, `${SESSION_PREFIX}codex:${now}`, "left as it was: the session stays locked out");
  }
  // Mirror runs no hook. Its launch re-keys the reservation to the lasting lock, which takes a takeover and no claim.
  const mirror = l.add("launch-mirror");
  reserve(mirror, { now });
  const refused = reserve(mirror, { now, mirror: true });
  assert.equal(refused.ok, false);
  assert.match(refused.message, /is held by another launch/);
  assert.equal(reserve(mirror, { now: now + 1, mirror: true, takeover: true }).reason, `${SESSION_PREFIX}mirror:${now + 1}`);
  for (const [harness, [pid, options]] of Object.entries(hooks)) assert.equal(claim(tree(mirror), `${harness}-late`, now, pid, options), false, `${harness} never takes Mirror's lock`);
  // It does not lapse as a launch reservation does.
  const later = now + 11 * 60_000;
  assert.deepEqual(owner(tree(mirror), later), { kind: "session", id: `mirror:${now + 1}`, pid: null });
  const lapsed = l.add("launch-lapsed");
  reserve(lapsed, { now });
  assert.deepEqual(owner(tree(lapsed), later), { kind: "unlocked", stale: true });
});

test("codexPid: the nearest Codex ancestor, never a shared Codex server, null when there is none", (t) => {
  assert.equal(codexComm("/opt/homebrew/bin/codex"), true);
  assert.equal(codexComm("codex-aarch64-apple-darwin"), true);
  assert.equal(codexComm("codex exec"), true);
  assert.equal(codexComm("/usr/bin/codexy"), false);
  assert.equal(codexComm("claude"), false);
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "orbit-codex-pid-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  // the hook's parent (this runner) ← zsh 90011 ← node 90012 (the npm launcher) ← codex 90013, at the ps boundary:
  // each row is that pid's parent and its own name
  writeFileSync(join(bin, "ps"), `#!/bin/sh
[ "$3" = -p ] || exit 1
if [ "$2" = args= ]; then [ "$4" = 90013 ] && printf '%s\\n' "/fixture/bin/codex $CODEX_SUB --json" && exit 0; exit 1; fi
[ "$2" = ppid=,comm= ] && [ "$PS_FAIL" != 1 ] || exit 1
case "$4" in
  ${process.pid}) printf '%s\\n' '90011 node' ;;
  90011) printf '%s\\n' '90012 /bin/zsh' ;;
  90012) printf '%s\\n' '90013 node' ;;
  90013) printf '%s\\n' "1 $CODEX_COMM" ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  const lib = new URL("../plugin/lib/worktree-owner.mjs", import.meta.url).href;
  const js = `import { codexPid } from ${JSON.stringify(lib)}; process.stdout.write(JSON.stringify(codexPid()))`;
  const probe = (extra) => {
    const r = spawnExited(process.execPath, ["--input-type=module", "-e", js], {
      encoding: "utf8", env: hermeticEnv({ PATH: `${bin}:${process.env.PATH}`, CODEX_COMM: "/fixture/bin/codex", CODEX_SUB: "exec", ...extra }) }); // path-allow: the fixture's fake ps goes before the real tools
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  assert.equal(probe({}), 90013, "past the shell and the npm launcher");
  assert.equal(probe({ CODEX_SUB: "app-server" }), null, "an app-server serves many sessions: its pid is no one session's");
  assert.equal(probe({ CODEX_SUB: "mcp-server" }), null);
  assert.equal(probe({ CODEX_COMM: "/fixture/bin/claude" }), null, "no Codex ancestor");
  assert.equal(probe({ PS_FAIL: "1" }), null, "a failed ps never guesses");
});

test("operatorSession: a background session's retitled process holds the record", (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "orbit-operator-session-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin"), sessions = join(dir, "sessions");
  mkdirSync(bin); mkdirSync(sessions);
  // node ← zsh (this runner) ← `claude bg-spare` ← `claude bg-pty-host` ← the daemon, at the ps boundary
  backgroundClaudePs(bin, process.pid);
  const lib = new URL("../plugin/lib/worktree-owner.mjs", import.meta.url).href;
  const js = `import { operatorSession } from ${JSON.stringify(lib)}; process.stdout.write(JSON.stringify(operatorSession()))`;
  const probe = () => {
    const r = spawnExited(process.execPath, ["--input-type=module", "-e", js], {
      encoding: "utf8", env: hermeticEnv({ PATH: `${bin}:${process.env.PATH}`, OPS_CLAUDE_SESSIONS: sessions }) }); // path-allow: sh and ps inspect fixture processes alongside the stubbed process commands
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  writeFileSync(join(sessions, `${SPARE}.json`), JSON.stringify({ sessionId: "background", kind: "bg" }));
  assert.deepEqual(probe(), { session: "background", pid: SPARE }, "the session's own retitled process");
  rmSync(join(sessions, `${SPARE}.json`));
  writeFileSync(join(sessions, `${DAEMON}.json`), JSON.stringify({ sessionId: "outer" }));
  assert.equal(probe(), null, "the walk stops at the first Claude process: it never borrows another's record");
});

// Replay the native macOS U+2028 rendering, or inject a query failure, at the ps executable boundary.
function localePsProbe(t, { error = false, unicodeName = false } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "orbit-owner-locale-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin"), sessions = join(dir, "sessions");
  mkdirSync(bin); mkdirSync(sessions);
  writeFileSync(join(sessions, `${SPARE}.json`), JSON.stringify({ sessionId: "locale-session" }));
  writeFileSync(join(bin, "ps"), `#!/bin/sh
if { [ "\${LC_ALL:-}" != C ] && [ "${unicodeName}" = false ]; } || [ "$PS_FORCE_ERROR" = 1 ]; then
  echo 'ps: illegal byte sequence' >&2
  exit 1
fi
[ "$1" = -o ] && [ "$2" = ppid=,comm= ] && [ "$3" = -p ] || exit 1
case "$4" in
  ${process.pid})
    if [ "\${LC_ALL:-}" = C ]; then
      printf '%s\\n' '${SPARE} /fixture/M-bM^@M-(/zsh'
    else
      printf '%s\\n' '${SPARE} /fixture/\u2028/zsh'
    fi ;;
  ${SPARE}) printf '%s\\n' '1 claude bg-spare' ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  const lib = new URL("../plugin/lib/worktree-owner.mjs", import.meta.url).href;
  const js = `import { claudePid, operatorSession } from ${JSON.stringify(lib)};
    process.stdout.write(JSON.stringify({ pid: claudePid(), session: operatorSession() }));`;
  const r = spawnExited(process.execPath, ["--input-type=module", "-e", js], {
    encoding: "utf8", env: hermeticEnv({ PATH: `${bin}:${process.env.PATH}`, OPS_CLAUDE_SESSIONS: sessions, // path-allow: sh and ps inspect fixture processes alongside the stubbed process commands
      LC_ALL: "C.UTF-8", PS_FORCE_ERROR: error ? "1" : "0" }) });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test("worktree-owner reads ps under LC_ALL=C", (t) => {
  assert.deepEqual(localePsProbe(t), { pid: SPARE, session: { session: "locale-session", pid: SPARE } });
});

test("worktree-owner: a Unicode line separator in the shell name does not stop the ancestor walk", (t) => {
  assert.deepEqual(localePsProbe(t, { unicodeName: true }), { pid: SPARE, session: { session: "locale-session", pid: SPARE } });
});

test("worktree-owner: a failed ps keeps the given pid and never guesses a session", (t) => {
  assert.deepEqual(localePsProbe(t, { error: true }), { pid: process.pid, session: null });
});

test("real: a deep missing tail, `..` through a symlink, a nonexistent root", (t) => {
  const l = lanes(t);
  assert.equal(real(join(l.own, "a", "b", "c.txt")), join(realpathSync(l.own), "a", "b", "c.txt"));

  const dir = realpathSync(mkdtempSync(join(tmpdir(), "orbit-real-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = join(dir, "elsewhere", "inner");
  mkdirSync(target, { recursive: true });
  mkdirSync(join(dir, "wt"));
  symlinkSync(target, join(dir, "wt", "link"));
  const viaLink = `${join(dir, "wt", "link")}/../f`;
  assert.equal(real(viaLink), join(dir, "elsewhere", "f"), "missing file: the physical parent, not the lexical one");
  writeFileSync(join(dir, "elsewhere", "f"), "x");
  assert.equal(real(viaLink), join(dir, "elsewhere", "f"), "existing file");

  assert.equal(real("/nonexistent-root-xyz/a/b"), "/nonexistent-root-xyz/a/b");
});


test("continued session in a new process: same id owns the lock while a changed id cannot claim a live process", (t) => {
  const l = lanes(t);
  const wt = l.add("continued", `${SESSION_PREFIX}continued@${process.pid}`);
  const tree = () => treeAt(listTrees(l.main), wt);
  const now = Date.now(), newPid = process.ppid;
  assert.notEqual(newPid, process.pid);
  assert.equal(standing(tree(), "continued", now, newPid), "own", "same session id, different process, old pid still alive");
  assert.equal(standing(tree(), "changed", now, newPid), "other", "a changed id proves no continuation");
  assert.equal(claim(tree(), "changed", now, newPid), false);
  assert.equal(tree().locked, `${SESSION_PREFIX}continued@${process.pid}`, "refusing never changes the lock");
  assert.equal(claim(tree(), "continued", now, newPid), true);
  assert.equal(tree().locked, `${SESSION_PREFIX}continued@${newPid}`, "same-id continuation re-locks to its process");
});

// BF-MWX7RWSP7HPK: a session lock's owner has ended only when the kernel says no such process (ESRCH). A pid Node
// cannot probe (out of range: ERR_INVALID_ARG_TYPE) or one the caller may not signal (EPERM) is no such proof.
const UNQUERYABLE = 2147483648;
const asRoot = process.getuid?.() === 0;

test("an unqueryable or EPERM owner pid is not ended", async (t) => {
  const at = (pid) => ({ path: "/x", locked: `${SESSION_PREFIX}other@${pid}` });
  assert.equal(standing(at(UNQUERYABLE), "me"), "other", "out of range: no kernel answer");
  assert.equal(standing(at(UNQUERYABLE), "me", Date.now(), 777), "other");
  assert.equal(standing(at(deadPid()), "me", Date.now(), 777), "own", "a really-ended pid stays claimable");
  assert.equal(standing(at(process.pid), "me", Date.now(), process.pid), "own", "the caller's own Claude process");
  assert.equal(standing(at(UNQUERYABLE), "other", Date.now(), 777), "own", "a matching session id");
  await t.test("EPERM pid 1", { skip: asRoot && "running as root: pid 1 can be signalled, so it gives no EPERM" }, () => {
    assert.equal(standing(at(1), "me", Date.now(), 777), "other");
  });
  const l = lanes(t);
  const out = l.add("out-of-range", `${SESSION_PREFIX}other@${UNQUERYABLE}`);
  assert.equal(claim(treeAt(listTrees(l.main), out), "me", Date.now(), 777), false, "never take an unqueryable owner's");
  assert.equal(treeAt(listTrees(l.main), out).locked, `${SESSION_PREFIX}other@${UNQUERYABLE}`, "refusing never changes the lock");
  await t.test("claim: EPERM pid 1", { skip: asRoot && "running as root: pid 1 can be signalled, so it gives no EPERM" }, () => {
    const eperm = l.add("eperm", `${SESSION_PREFIX}other@1`);
    assert.equal(claim(treeAt(listTrees(l.main), eperm), "me", Date.now(), 777), false);
    assert.equal(treeAt(listTrees(l.main), eperm).locked, `${SESSION_PREFIX}other@1`);
  });
  const dead = l.add("ended", `${SESSION_PREFIX}other@${deadPid()}`);
  assert.equal(claim(treeAt(listTrees(l.main), dead), "me", Date.now(), 777), true, "a really-ended owner's is claimable");
  assert.equal(treeAt(listTrees(l.main), dead).locked, `${SESSION_PREFIX}me@777`);
});

test("operator claim refuses an unqueryable owner pid", async (t) => {
  const l = lanes(t), current = { session: "current", pid: process.pid };
  let n = 0;
  const take = (reason) => { const p = l.add(`op-${++n}`, reason); return [p, operatorClaimIn(treeAt(listTrees(l.main), p), p, current)]; };
  const held = `${SESSION_PREFIX}busy@${UNQUERYABLE}`;
  const [out, refused] = take(held);
  assert.equal(refused.ok, false);
  assert.equal(refused.message, `${out} has a live holder (locked: ${held}); use its existing session`);
  assert.equal(treeAt(listTrees(l.main), out).locked, held, "refusing never changes the lock");
  await t.test("EPERM pid 1", { skip: asRoot && "running as root: pid 1 can be signalled, so it gives no EPERM" }, () => {
    const [, r] = take(`${SESSION_PREFIX}busy@1`);
    assert.equal(r.ok, false);
    assert.match(r.message, /live holder/);
  });
  const [dead, claimed] = take(`${SESSION_PREFIX}old@${deadPid()}`);
  assert.equal(claimed.ok, true, "a really-ended holder is recoverable");
  assert.equal(treeAt(listTrees(l.main), dead).locked, `${SESSION_PREFIX}current@${process.pid}`);
  const [, same] = take(`${SESSION_PREFIX}current@${UNQUERYABLE}`);
  assert.equal(same.ok, true, "the operator's own session id");
});
