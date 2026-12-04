// The operations list (plugin/lib/operations.mjs): the always-loaded routing table from an operator's plain request
// to the Orbit command for it. Every command, skill and doc it names must exist, its rendering stays inside its byte
// budget, and docs/AGENT-REFERENCE.md's Operations table is the same source rendered (EN-MVHOHDFNT08E).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { operatorHelp } from "../lib/operator-help.mjs";
import { BYTE_BUDGET, OPERATIONS, REFERENCE_DOC, RULE, TABLE_BEGIN, TABLE_END, renderOperations, renderOperationsTable } from "../plugin/lib/operations.mjs";

const ROOT = join(import.meta.dirname, "..");
const bin = readFileSync(join(ROOT, "bin/orbit"), "utf8");
const words = (topic) => new Set(operatorHelp(topic).split(/[^a-z0-9-]+/));

test("the list holds the operator's five operations, in order", () => {
  assert.deepEqual(OPERATIONS.map((op) => op.name), ["Mint a task", "Identify work", "Status of my PRs and runs", "Drain an initiative", "Audit the pull request pipeline"]);
  for (const op of OPERATIONS) {
    assert.ok(op.purpose && op.example && op.phrasings.length >= 3, `${op.name}: purpose, example and phrasings`);
    assert.ok(op.commands.length >= 1, `${op.name}: at least one command`);
  }
  assert.deepEqual(OPERATIONS[0].commands, ["orbit mint", "orbit backlog new"]);
  assert.deepEqual(OPERATIONS[0].skills, ["orbit-mint"]);
  assert.deepEqual(OPERATIONS[1].commands, ["orbit backlog ready", "orbit backlog blockers", "orbit backlog unblockers"]);
  assert.match(OPERATIONS[1].note, /dispatch stays the operator's/);
  assert.deepEqual(OPERATIONS[2].commands, ["orbit status"]);
  assert.deepEqual(OPERATIONS[3].commands, ["orbit drain"]);
  assert.match(OPERATIONS[3].note, /only when the operator asks/, "a drain dispatches: starting one stays the operator's");
  assert.deepEqual(OPERATIONS[4].commands, ["orbit pr audit"]);
});

test("every command it names is a bin/orbit command whose help lists the subcommand, and every skill and doc exists", () => {
  for (const op of OPERATIONS) {
    for (const command of op.commands) {
      const [orbit, family, sub] = command.split(" ");
      assert.equal(orbit, "orbit", command);
      assert.ok(bin.includes(`\n  ${family})`), `bin/orbit has no ${family} command: ${command}`);
      if (sub) assert.ok(words(family).has(sub), `orbit help ${family} lacks ${sub}: ${command}`);
    }
    for (const skill of op.skills) assert.ok(existsSync(join(ROOT, "plugin/skills", skill, "SKILL.md")), `skill ${skill} exists`);
  }
  assert.ok(existsSync(join(ROOT, REFERENCE_DOC)), REFERENCE_DOC);
});

test("the rendered list carries the rule, each operation and the reference path, inside its byte budget", () => {
  const text = renderOperations({ reference: "/opt/orbit/docs/AGENT-REFERENCE.md" });
  assert.ok(text.includes(RULE));
  for (const op of OPERATIONS) {
    assert.ok(text.includes(`- ${op.name}:`), op.name);
    for (const command of op.commands) assert.ok(text.includes(`\`${command}\``), command);
  }
  assert.match(text, /: \/opt\/orbit\/docs\/AGENT-REFERENCE\.md\.$/);
  assert.match(renderOperations(), new RegExp(`: ${REFERENCE_DOC.replace(/[./]/g, "\\$&")}\\.$`), "without a path it names the doc");
  assert.ok(Buffer.byteLength(text) <= BYTE_BUDGET, `${Buffer.byteLength(text)} bytes over ${BYTE_BUDGET}`);
});

test("docs/AGENT-REFERENCE.md's Operations table is the source rendered, and the plugin description names the hook", () => {
  const doc = readFileSync(join(ROOT, REFERENCE_DOC), "utf8");
  const section = doc.split("## Operations")[1].split("\n## ")[0];
  assert.ok(section.includes(RULE), "the section states the rule");
  const from = section.indexOf(TABLE_BEGIN), to = section.indexOf(TABLE_END);
  assert.ok(from >= 0 && to > from, "the table sits between its markers");
  assert.equal(section.slice(from + TABLE_BEGIN.length, to).trim(), renderOperationsTable());
  assert.match(section, /`plugin\/hooks\/operations-list\.mjs`/);
  assert.match(readFileSync(join(ROOT, "plugin/.claude-plugin/plugin.json"), "utf8"), /operations-list hook/);
  assert.match(readFileSync(join(ROOT, "plugin/hooks/hooks.json"), "utf8"), /hooks\/operations-list\.mjs/);
});

test("Mint routes researched, authorized drafts separately from interviews and execution found work", () => {
  const mint = OPERATIONS[0];
  assert.equal(mint.example, 'orbit mint --from <draft>');
  for (const claim of [/authorized/, /target code read/, /evidence cited/, /done settled/,
    /no open operator decision/, /Otherwise WORK → SEEDLING/, /headless: route/,
    /Execution found work: backlog new in assigned PR/]) assert.match(mint.note, claim);
  assert.match(operatorHelp('mint'), /orbit mint --from <draft>/);
  assert.match(bin, /mint\) exec node "\$ORBIT_HOME\/ops\/mint_land\.mjs"/);
  const cli = readFileSync(join(ROOT, 'ops/mint_land.mjs'), 'utf8');
  assert.match(cli, /from: \{ type: 'string', multiple: true \}/);
});
