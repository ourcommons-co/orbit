import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { YOLO_POINTER, yoloRules } from "../plugin/lib/autonomy.mjs";
import { CLAUSE } from "../lib/yolo.mjs";
import { KINDS, section } from "../ops/templates.mjs";
import { mintBrief } from "../ops/backlog_mint_brief.mjs";
import { withoutOrbitEnv } from "./helpers/ops-fixture.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = join(import.meta.dirname, "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

test('every dispatched task ends with durable lesson guidance for either provider, even without a kind', t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-task-lesson-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  for (const provider of ['claude', 'codex']) for (const kind of ['feature', undefined]) {
    const row = { id: 'EN-ABCDEFGHIJKL', kind, title: 'Do it', acceptance_criteria: [] };
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/task_brief.mjs'), row.id, provider, '/repo'], {
      input: JSON.stringify({ data: [row] }), encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: home },
    });
    assert.equal(r.status, 0, r.stderr);
    const ending = r.stdout.split('## How to finish')[1];
    assert.ok(ending, 'lesson belongs at the end');
    for (const rule of ['durable lesson', 'a repeated multi-step procedure belongs in a skill',
      'a stable repository fact in docs', 'a violated invariant in a test or guard']) assert.ok(ending.includes(rule), `${provider}, ${kind}: ${rule}`);
    assert.doesNotMatch(ending, /orbit memory inbox-add|--topic-file/);
  }
});

test('dispatched briefs keep found-work minting on the assigned task branch for both providers', t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-found-work-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  for (const provider of ['claude', 'codex']) {
    for (const kind of ['feature', undefined]) {
      const row = { id: 'EN-ABCDEFGHIJKL', kind, title: 'Do it', acceptance_criteria: [] };
      const r = spawnExited(process.execPath, [join(ROOT, 'ops/task_brief.mjs'), row.id, provider, '/repo', 'feat/assigned', '/wt', '1', '1'], {
        input: JSON.stringify({ data: [row] }), encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: home },
      });
      assert.equal(r.status, 0, r.stderr);
      const found = r.stdout.match(/^## Found work\n([\s\S]*?)(?=\n\n## )/m)?.[1];
      assert.ok(found, `${provider}, ${kind}: a dedicated found-work step`);
      assert.match(found, /orbit config get backlog\.cli/);
      assert.match(found, /<backlog cli> new/);
      assert.match(found, /own task branch/);
      assert.match(found, /choose a kind/i);
      assert.match(found, /kind template/);
      assert.match(found, /required tags.*checks/);
      assert.match(found, /summary.*criteria.*points/);
      assert.match(found, /PR body.*Found work/);
      assert.match(found, /same pull request/);
      assert.match(found, /carry on with your own task/i);
      assert.match(found, /execution.*ask rules/);
    }
  }
});

test('yolo rule 5 directs found work into the current branch and PR without a scoping session', () => {
  for (const role of ['execute', 'scoping']) {
    const found = yoloRules({ migrations: 'none', since: '2026-10-13', role }).split('\n').find(line => line.startsWith('5. Found work.'));
    assert.match(found, /<backlog cli> new/);
    assert.match(found, /own task branch/);
    assert.match(found, /kind template/);
    assert.match(found, /PR body.*Found work/);
    assert.match(found, /same pull request/);
    assert.match(found, /carry on with your own task/i);
    assert.match(found, /execution.*ask rules/);
  }
});

test('runtime found-work rules preserve BATCH mint authorisation and program caps', () => {
  const rules = yoloRules({ migrations: 'none', since: '2026-10-13' });
  const found = rules.split('\n').find(line => line.startsWith('5. Found work.'));
  assert.match(found, /BATCH.*authorisation\.mint/);
  assert.match(found, /program mint-slot.*before minting/);
  assert.match(found, /mint: none.*refused slot.*record.*found/i);
  assert.match(found, /cursor/);
});

test('dispatch and mint briefs give the three-way lesson guidance on one line without memory inbox', () => {
  const guidance = 'a repeated multi-step procedure belongs in a skill, a stable repository fact in docs, and a violated invariant in a test or guard.';
  const row = { id: 'EN-ABCDEFGHIJKL', kind: 'feature', title: 'Do it', acceptance_criteria: [] };
  const briefs = [mintBrief({ id: row.id, branch: 'b', worktree: '/w', title: row.title })];
  for (const provider of ['claude', 'codex']) {
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/task_brief.mjs'), row.id, provider, '/repo'], {
      input: JSON.stringify({ data: [row] }), encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    briefs.push(r.stdout);
  }
  for (const brief of briefs) {
    assert.ok(brief.split('\n').some(line => line.toLowerCase().includes(guidance)), brief);
    assert.doesNotMatch(brief, /orbit memory inbox-add/);
  }
});

// EN-MW1S8FDF8MPS: the three places an agent reads the CI recovery policy say the same thing. Content pins only.
test("yolo rule 4, the dispatched task brief and the agent brief agree on the CI recovery allowance", t => {
  const home = mkdtempSync(join(tmpdir(), 'orbit-task-recovery-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const flat = (text) => text.replace(/\s+/g, " ");
  const rule4 = yoloRules({ migrations: "none", since: "2026-10-06" }).split("\n").find((l) => l.startsWith("4. Landing."));
  const agent = flat(read("chain/briefs/AGENT.md").split("## 3. Ending a unit: close, land, record")[1].split("## 4. Stopping")[0]);
  const tasks = ['claude', 'codex'].map((provider) => {
    const row = { id: 'EN-ABCDEFGHIJKL', kind: 'feature', title: 'Do it', acceptance_criteria: [] };
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/task_brief.mjs'), row.id, provider, '/repo'], {
      input: JSON.stringify({ data: [row] }), encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: home },
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.split('## How to finish')[1];
  });
  for (const task of tasks) {
    assert.ok(task.includes("A rerun of CI on unchanged code is a recovery rerun (cause `flaky retry`), apart from the two fix rounds: at most two for this task's work, across agents and replacement pull requests."));
    assert.ok(task.includes("a second needs new evidence of a transient cause"));
    assert.ok(task.includes("when the recovery history is unknown, route the task with the gap instead of rerunning"));
    assert.ok(task.includes('docs/BATCH.md, "CI recovery allowance"'));
  }
  // The same terms in all three: the limit, where it is counted from, and what unknown history does.
  for (const [name, text] of [["rule 4", rule4], ["agent brief", agent], ...tasks.map((t, i) => [`task brief ${i}`, t])]) {
    assert.match(text, /at most two/, name);
    assert.match(text, /replacement pull requests/, name);
    assert.match(text, /`## CI attempts`/, name);
    assert.match(text, /gh run view <run> --json attempt/, name);
    assert.match(text, /recovery history is unknown/, name);
    assert.match(text, /unchanged code/, name);
  }
  for (const [name, text] of [["rule 4", rule4], ["agent brief", agent]]) {
    assert.match(text, /never a third/, name);
    assert.match(text, /changed signature alone/, name);
    assert.match(text, /no test verdict/, name);
    assert.match(text, /`CI recovery: declined`/, name);
  }
  assert.ok(existsSync(join(ROOT, "docs/BATCH.md")) && /^### CI recovery allowance$/m.test(read("docs/BATCH.md")), "the section both briefs point at exists");
});

test("every brief points at orbit yolo rules", () => {
  for (const f of ["chain/briefs/AGENT.md", "chain/briefs/BACKLOG-UNIT.md", "chain/briefs/SUPERVISOR.md", "plugin/commands/unblock.md"]) {
    assert.ok(read(f).includes(YOLO_POINTER), f);
  }
  for (const f of ["ops/task_brief.mjs", "ops/backlog_mint_brief.mjs", "chain/batch_plan_brief.mjs", "ops/stranded_resume.mjs"]) {
    assert.match(read(f), /YOLO_POINTER/, f);
  }
});

test("a brief's own ask-the-operator line yields to orbit yolo rules", () => {
  const task = read("ops/task_brief.mjs");
  assert.ok(task.includes("agree the done condition with the operator first, unless `orbit yolo rules` prints rules)"));
  assert.ok(task.includes("(ask before pushing, unless \\`orbit yolo rules\\` prints rules)"));
  assert.ok(read("ops/stranded_resume.mjs").includes("Ask the operator for landing consent according to the repository rules — unless \\`orbit yolo rules\\` prints rules, which approve it."));
  assert.ok(read("ops/backlog_mint_brief.mjs").includes("Ask it unless `orbit yolo rules` prints rules, which approve it: then ask nothing and land as on a yes."));
});

test("yolo rule 7 forbids editing and committing in the main checkout, not being there", () => {
  const r = yoloRules({ migrations: "additive", since: "2026-10-06" });
  assert.match(r, /Never edit or commit in the main checkout/);
  assert.doesNotMatch(r, /Never work in the main checkout/);
});

test("AGENTS.md carries the yolo clause", () => {
  assert.ok(read("AGENTS.md").includes(CLAUSE));
});

test("dispatch includes the complete bugfix method only for kind bugfix, for both providers", () => {
  for (const provider of ["claude", "codex"]) {
    for (const kind of [...KINDS, undefined, "unknown"]) {
      // An EN can be a bugfix; a BF can have another kind. Dispatch follows kind, not the id prefix.
      const row = { id: kind === "bugfix" ? "EN-ABCDEFGHIJKL" : "BF-ABCDEFGHIJKL", kind, title: "Do it", acceptance_criteria: [] };
      const r = spawnExited(process.execPath, [join(ROOT, "ops/task_brief.mjs"), row.id, provider, "/repo"], {
        input: JSON.stringify({ data: [row] }), encoding: "utf8",
      });
      assert.equal(r.status, 0, r.stderr);
      const method = r.stdout.match(/^## How \(a bugfix\)\n([\s\S]*?)(?=\n\n## )/m);
      if (kind === "bugfix") {
        assert.ok(method, `${provider}: bugfix receives its method`);
        assert.ok(method[1].includes(section("bugfix", "How")), 'the whole template section is included');
        assert.match(method[1], /1\. .*reproduce/i);
        assert.match(method[1], /4\. .*Consult the design map/i);
        assert.match(method[1], /8\. .*cause.*task body/i);
      } else {
        assert.equal(method, null, `${provider}: ${kind} receives no bugfix method`);
        assert.doesNotMatch(r.stdout, /root-cause hypothesis|search for siblings/i);
      }
    }
  }
});


test("scoping briefs share the role-aware pointer and retain their operator interview", async () => {
  const { renderBrief } = await import('../ops/brainstorm_brief.mjs');
  const brainstorm = renderBrief({ agent: 'codex', topic: 'Scope', sha: 'abc', note: '/ideas/scope.md', ops: '/ops', main: '/repo' });
  const mint = mintBrief({ id: 'T-ABCDEFGHIJKL', branch: 'chore/mint', worktree: '/wt', title: 'Scope' });
  for (const brief of [brainstorm, mint, read('plugin/commands/unblock.md')]) assert.ok(brief.includes(YOLO_POINTER));
  for (const phrase of ['If `orbit yolo rules` prints rules', 'In yolo', 'follows its ask rules', 'scoping', 'ORBIT_SESSION_ROLE', 'Codex', 'prose']) assert.ok(YOLO_POINTER.includes(phrase), phrase);
  assert.match(brainstorm, /One question at a time/);
  assert.match(mint, /Interview the operator/);
  assert.doesNotMatch(mint, /in yolo, record an agent decision on how you read it/);
  assert.match(mint, /then ask nothing and land as on a yes/);
});

test('yolo and BATCH found-work steps require kind, spec block and ready before committing', () => {
  const rules = yoloRules({ migrations: 'none', since: '2026-10-13' });
  const yolo = rules.split('\n').find(line => line.startsWith('5. Found work.'));
  const batch = read('chain/briefs/AGENT.md').split('5. **Found work.**')[1].split('6. **End the unit**')[0].replace(/\s+/g, ' ');
  for (const text of [yolo, batch]) {
    assert.ok(text.includes('<backlog cli> kind <id> <kind>'), text);
    assert.match(text, /fill the spec block it writes/);
    assert.match(text, /<backlog cli> ready <id>.*before committing the new task/);
  }
});
