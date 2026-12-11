// Every rule-bypass guard refusal is logged, yolo or not, with a stable rule id, the rule set's version and Orbit's
// own (plugin/lib/guard-log.mjs, EN-MXIY5Y53Q87C). Before this change a refusal outside yolo left no trace.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { yoloWorld } from "./helpers/yolo.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from "./helpers/child-status.mjs";
import { readRefusals, ruleId, ruleTemplate, rulesVersionOf } from "../plugin/lib/guard-log.mjs";
import { readLog } from "../plugin/lib/yolo-log.mjs";

const HOOK = join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs");

test("the hook logs every refusal with its rule id and versions, in yolo and outside it", (t) => {
  for (const yolo of [true, false]) {
    const w = yoloWorld(t);
    if (yolo) w.on();
    const refuse = (command) => {
      const payload = JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: w.main, session_id: "S1" });
      return spawnExited(process.execPath, [HOOK], { input: payload, encoding: "utf8", env: hermeticEnv({ ...w.env }) });
    };
    assert.equal(refuse("git push --force").status, 2);
    assert.equal(refuse("git push -f origin other-branch").status, 2);
    assert.equal(refuse("git status").status, 0);
    const rows = readRefusals(w.name(), { env: w.env, home: w.home });
    assert.equal(rows.length, 2, `two refusals logged (yolo ${yolo})`);
    for (const r of rows) {
      assert.equal(r.event, "refused");
      assert.equal(r.session, "S1");
      assert.equal(r.tool, "Bash");
      assert.equal(r.yolo, yolo);
      assert.equal(r.harness, "claude");
      assert.match(r.rule, /^rg-[0-9a-f]{12}$/);
      assert.match(r.rules_version, /^[0-9a-f]{12}$/);
      assert.ok(r.orbit && "version" in r.orbit && "sha" in r.orbit);
      assert.match(r.reason, /force push/);
    }
    assert.equal(rows[0].rule, rows[1].rule, "the same rule gives the same id whatever the command named");
    // The yolo log keeps its own rows, in yolo only, as before.
    assert.equal(readLog(w.name(), { env: w.env, home: w.home }).filter((e) => e.event === "refused").length, yolo ? 2 : 0);
  }
});

test("ruleId: the same rule shares an id across instances, different rules do not", () => {
  const a = "setting ORBIT_ALLOW_MAIN_PUSH is the operator's override: the operator runs it themselves (with `!`), never an agent";
  const b = "setting ORBIT_ALLOW_DEV_COPY is the operator's override: the operator runs it themselves (with `!`), never an agent";
  assert.equal(ruleId(a), ruleId(b));
  assert.equal(ruleId("worktree /Users/x/a/.claude/worktrees/one belongs to another session"), ruleId("worktree /tmp/b/.claude/worktrees/two belongs to another session"));
  assert.notEqual(ruleId(a), ruleId("a force push rewrites history others have"));
  assert.match(ruleTemplate("PR #12 needs 3 checks"), /PR #N needs N checks/);
  assert.match(rulesVersionOf(), /^[0-9a-f]{12}$/);
});
