// The delegation guidance (plugin/lib/delegation-guidance.mjs, T-MW30UA9DTRKH): one harness-neutral text, delivered
// per harness by the registry row's `guidance` and closed by the row's child route. Each delivery is driven through
// its real entry point: the Claude SessionStart hook on stdin JSON, the Codex block written under a temporary HOME,
// and the Mirror brief that `mirror_dispatch.mjs prepare` writes and the adapter's launch plan sends on stdin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HARNESSES, HARNESS_IDS } from "../chain/harnesses.mjs";
import { BYTE_BUDGET } from "../plugin/lib/operations.mjs";
import {
  AGENT_TOOL, DELEGATION_GUIDANCE, DELIVERIES, ROUTER_PARENT, STAY_INLINE, briefGuidance, guidanceProblems, renderDelegationGuidance,
} from "../plugin/lib/delegation-guidance.mjs";
import { launchPlan } from "../lib/mirror-adapter.mjs";
import { recordDir } from "../ops/mirror_dispatch.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { adoptFixture, withoutOrbitEnv } from "./helpers/ops-fixture.mjs";
import { spawnExited } from "./helpers/child-status.mjs";

const ROOT = join(import.meta.dirname, "..");
const HOOK = join(ROOT, "plugin/hooks/operations-list.mjs");
// Words a session may not be told unless its row names that route: the Claude tool, Codex's and Mirror's own, the Router's.
const TOOL_WORDS = /Agent tool|sub-?agent|orbit router child/i;

function world(t, { adopted = true } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "orbit-delegation-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, "repo"), home = join(root, "home");
  mkdirSync(repo); mkdirSync(home);
  assert.equal(spawnExited("git", ["init", "-q", repo]).status, 0); hermeticGit(repo);
  if (adopted) adoptFixture(repo);
  return { root, repo, home };
}

const hook = (w, input, extra = {}) => spawnExited(process.execPath, [HOOK], { input, encoding: "utf8", env: hermeticEnv({ HOME: w.home, CLAUDE_PROJECT_DIR: "", ...extra }) });
const contextOf = (r) => { assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).hookSpecificOutput.additionalContext; };
const start = (w) => JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: w.repo, session_id: "S1" });

test("the text keeps every rule the operator settled and promises no cheaper model", () => {
  for (const rule of [/stay inline by default/, /many turns left, hand big output to a child for a short conclusion/,
    /Name what it must return, with evidence/, /keep the writing yourself/, /One child at a time unless independent/,
    /Heavy runs go through `orbit load run`/, /Check claims you will act on/, /Script exact repeats/]) assert.match(DELEGATION_GUIDANCE, rule);
  assert.doesNotMatch(DELEGATION_GUIDANCE, /cheap|model/i, "a cheaper model holds only under a routed launch");
  const words = DELEGATION_GUIDANCE.split(/\s+/).length;
  assert.ok(words >= 40 && words <= 70, `about 60 words, not ${words}`);
});

test("AC1 Claude: the SessionStart hook gives the operations list and the guidance with the claude row's route, inside BYTE_BUDGET", (t) => {
  const w = world(t);
  // An installed copy registered in ~/.zshrc, as install.sh writes it: the hook names its real path.
  const copy = join(w.root, "orbit");
  mkdirSync(join(copy, "docs"), { recursive: true });
  writeFileSync(join(copy, "docs/AGENT-REFERENCE.md"), "# Agent reference\n");
  writeFileSync(join(w.home, ".zshrc"), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${copy}"\n# <<< orbit <<<\n`);
  const context = contextOf(hook(w, start(w)));
  assert.match(context, /^Orbit operations/);
  assert.ok(context.includes(join(copy, "docs/AGENT-REFERENCE.md")), "the reference's real path");
  assert.ok(context.endsWith(renderDelegationGuidance(HARNESSES.claude.child_route)), context);
  // Measured as it reads on a machine whose installed copy has a long path (a home folder is about as long), not the scratch folder.
  const session = context.replace(copy, "/opt/an-installed-copy-path/orbit");
  assert.ok(Buffer.byteLength(session) <= BYTE_BUDGET, `${Buffer.byteLength(session)} bytes over ${BYTE_BUDGET}`);
});

test("AC1 Claude: a Router parent's session is told the managed route, a routed launch without a grant keeps the Agent tool", async (t) => {
  const { practicalFixture } = await import("./helpers/practical-router.mjs");
  const w = world(t), f = practicalFixture(t, { readOnly: false }), assignment = join(w.root, "assignment.json");
  writeFileSync(assignment, JSON.stringify({ status: "active", model: "claude-opus-5-5[1m]", children: { parent: f.parent } }));
  const parent = contextOf(hook(w, start(w), { ORBIT_ROUTER_PARENT: f.parent, ORBIT_ROUTER_ASSIGNMENT: assignment }));
  assert.ok(parent.includes(renderDelegationGuidance(ROUTER_PARENT)), "a strict parent: its brief's section is the route");
  assert.doesNotMatch(parent, /Agent tool/);
  const passthrough = contextOf(hook(w, start(w), { ORBIT_ROUTER_PARENT: f.parent }));
  assert.ok(passthrough.includes(`${renderDelegationGuidance(ROUTER_PARENT)}\n\n## Delegating read-only sub-work`), "the section follows the guidance");
  const routed = contextOf(hook(w, start(w), { ORBIT_ROUTER_ASSIGNMENT: assignment }));
  assert.ok(routed.endsWith(renderDelegationGuidance(HARNESSES.claude.routed_child_route)));
  assert.equal(HARNESSES.claude.routed_child_route, AGENT_TOOL, "the guard rewrites the child's model; the tool stays");
});

test("AC1 Claude failure mode: malformed hook input prints nothing and never blocks a session start", (t) => {
  const w = world(t), plain = world(t, { adopted: false });
  for (const input of ["{not json", "[1,2]", "null", '"text"']) {
    const r = hook(w, input);
    assert.deepEqual([r.status, r.stdout], [0, ""], `${JSON.stringify(input)}: ${r.stderr}`);
  }
  const outside = hook(plain, start(plain));
  assert.deepEqual([outside.status, outside.stdout], [0, ""], "no guidance outside an adopted repository");
  const unreadable = hook(w, start(w), { ORBIT_ROUTER_PARENT: join(w.root, "missing.json"), ORBIT_ROUTER_ASSIGNMENT: join(w.root, "missing-assignment.json") });
  assert.ok(contextOf(unreadable).endsWith(renderDelegationGuidance(AGENT_TOOL)), "an unreadable parent adds no section and blocks nothing");
});

test("AC1 Codex: install's codex-agents step writes the guidance with the codex row's route into ~/.codex/AGENTS.md", (t) => {
  const w = world(t);
  const r = spawnExited(process.execPath, [join(ROOT, "lib/codex-agents.mjs"), ROOT], { encoding: "utf8", env: withoutOrbitEnv(hermeticEnv({ HOME: w.home })) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^set\tcreated Orbit's operations block/);
  const text = readFileSync(join(w.home, ".codex", "AGENTS.md"), "utf8");
  assert.ok(text.includes(`\n${renderDelegationGuidance(HARNESSES.codex.child_route)}\n`), text);
  assert.ok(text.indexOf(DELEGATION_GUIDANCE) > text.indexOf("in a repository with `.orbit/config.json`"), "inside the block's adopted-repository scope");
  const check = spawnExited(process.execPath, [join(ROOT, "lib/codex-agents.mjs"), "--check", ROOT], { encoding: "utf8", env: withoutOrbitEnv(hermeticEnv({ HOME: w.home })) });
  assert.match(check.stdout, /^ok\t/, "the next update finds it current");
});

test("AC1 Mirror: the prepared dispatch brief carries the guidance, and the launch plan sends it on stdin", (t) => {
  const w = world(t);
  const bin = join(w.root, "bin"), mirror = join(bin, "mirror"), state = join(w.root, "state");
  mkdirSync(bin); mkdirSync(join(w.home, ".mirror"));
  writeFileSync(mirror, "#!/bin/sh\nexit 0\n"); chmodSync(mirror, 0o755);
  writeFileSync(join(w.home, ".mirror", "config.json"), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [w.repo] }));
  const env = withoutOrbitEnv(hermeticEnv({ HOME: w.home, PATH: `${bin}:/usr/bin:/bin`, REFLECTION_API_KEY: "fixture-key-not-real" }));
  const r = spawnExited(process.execPath, [join(ROOT, "ops/mirror_dispatch.mjs"), "prepare", "--dir", w.repo, "--state", state],
    { input: "Complete the fixture task.\n", encoding: "utf8", env, cwd: w.repo });
  assert.equal(r.status, 0, r.stderr);
  const brief = readFileSync(join(recordDir(join(state, "mirror"), w.repo), "brief.md"), "utf8");
  const guidance = renderDelegationGuidance(HARNESSES.mirror.child_route);
  assert.equal(brief, `Complete the fixture task.\n\n${guidance}\n`);
  const plan = launchPlan({ brief, worktree: w.repo, provider: "reflection", model: "Beam-1.0-501B-A23B", permissionMode: "auto", env, executable: mirror });
  assert.ok(plan.stdin.endsWith(`${guidance}\n`), "Mirror's one turn reads it");
  assert.doesNotMatch(guidance, TOOL_WORDS, "Mirror's subagent tool is not qualified: no tool is named");
});

test("AC2: every harness row names its guidance delivery and child routes, and a row without them is refused", () => {
  for (const id of HARNESS_IDS) assert.deepEqual(guidanceProblems(HARNESSES[id]), [], id);
  assert.deepEqual(Object.keys(DELIVERIES).sort(), [...new Set(HARNESS_IDS.map((id) => HARNESSES[id].guidance))].sort(), "every delivery is in use");
  const { guidance: _g, child_route: _c, routed_child_route: _r, ...bare } = HARNESSES.antigravity;
  assert.equal(guidanceProblems(bare).length, 3, "a new row without the fields fails");
  assert.equal(guidanceProblems({ ...HARNESSES.codex, guidance: "prompt", child_route: "spawn_agent" }).length, 2, "an unknown delivery or unprefixed route fails");
  assert.throws(() => renderDelegationGuidance(undefined), /not a child route/);
});

test("AC2: a routed Codex launch and an unqualified Mirror are told no child route exists, never a tool they lack", () => {
  const codex = briefGuidance(HARNESSES.codex, { routed: true });
  assert.equal(codex, renderDelegationGuidance(STAY_INLINE));
  assert.match(codex, /No child route exists here: stay inline\.$/);
  assert.doesNotMatch(codex, TOOL_WORDS);
  assert.equal(briefGuidance(HARNESSES.codex, { routed: false }), null, "an unrouted Codex reads its block; the brief adds nothing");
  assert.equal(briefGuidance(HARNESSES.codex, { routed: true, parent: true }), renderDelegationGuidance(ROUTER_PARENT), "a parent is pointed at its section");
  for (const routed of [false, true]) {
    for (const id of ["mirror", "antigravity"]) {
      const told = briefGuidance(HARNESSES[id], { routed });
      assert.equal(told, renderDelegationGuidance(STAY_INLINE), `${id}, routed ${routed}`);
      assert.doesNotMatch(told, TOOL_WORDS);
    }
  }
  assert.equal(briefGuidance(HARNESSES.claude, { routed: true, parent: true }), null, "Claude's hook says it from the launch's environment");
});

test("opt-out: ORBIT_DELEGATION_GUIDANCE=off leaves the hook, the Codex block and the Mirror brief without the text", (t) => {
  const w = world(t);
  const off = { ORBIT_DELEGATION_GUIDANCE: "off" };
  const context = contextOf(hook(w, start(w), off));
  assert.match(context, /^Orbit operations/, "the operations list stays");
  assert.ok(!context.includes(DELEGATION_GUIDANCE));
  const r = spawnExited(process.execPath, [join(ROOT, "lib/codex-agents.mjs"), ROOT], { encoding: "utf8", env: hermeticEnv({ HOME: w.home, ...off }) });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!readFileSync(join(w.home, ".codex", "AGENTS.md"), "utf8").includes(DELEGATION_GUIDANCE));
  const state = join(w.root, "state");
  const p = spawnExited(process.execPath, [join(ROOT, "ops/mirror_dispatch.mjs"), "prepare", "--dir", w.repo, "--state", state],
    { input: "Complete the fixture task.\n", encoding: "utf8", env: hermeticEnv({ HOME: w.home, ...off }), cwd: w.repo });
  assert.equal(p.status, 0, p.stderr);
  assert.equal(readFileSync(join(recordDir(join(state, "mirror"), w.repo), "brief.md"), "utf8"), "Complete the fixture task.\n");
});
