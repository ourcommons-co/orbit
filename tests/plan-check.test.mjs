// The batch plan validator: it must accept docs/BATCH.md's own example plan and every plan the
// fixture project holds, and reject each way a plan can be malformed with an error that names
// the field, so a supervisor never starts a run on a plan it would misread. The project's chain
// config (briefs, standing grant, branch types) comes from the fixture project's .orbit/config.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chainEnv } from "./helpers/chain-project.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { adoptFixture, fixtureConfig, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { stringify } from 'yaml';
import { checkPlan, checkPlanObject, parsePlan, splitPlan, standingGrantProblems, unitEntryFor, REPO_ROOT, DEFAULT_BRIEFS,
  STANDING_GRANT, STANDING_GRANT_TERMS } from "../chain/plan-check.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const SCRIPT = fileURLToPath(new URL("../chain/plan-check.mjs", import.meta.url));
const SPEC = fileURLToPath(new URL("../docs/BATCH.md", import.meta.url));
const FIXTURE = "plans/two-unit/PLAN.md";
// The fixture project's plans live under this folder; each is found by its front matter, so this
// file names no batch (the chain machinery must stay batch-neutral).
const PLAN_DIRS = ["plans"];

const read = (p) => readFileSync(path.join(REPO_ROOT, p), "utf8");

/** Every committed batch plan: a .md file under PLAN_DIRS whose front matter has plan_version. */
function committedPlans() {
  const found = [];
  for (const dir of PLAN_DIRS) {
    if (!existsSync(path.join(REPO_ROOT, dir))) continue;
    for (const f of readdirSync(path.join(REPO_ROOT, dir), { recursive: true })) {
      const rel = path.posix.join(dir, f.split(path.sep).join("/"));
      if (rel.endsWith(".md") && /^plan_version:/m.test(splitPlan(read(rel))?.frontMatter ?? "")) found.push(rel);
    }
  }
  return found.sort();
}

/** The example plan docs/BATCH.md carries between its batch-plan-example markers. */
function specExample() {
  const spec = readFileSync(SPEC, "utf8");
  const block = /<!-- batch-plan-example:start -->\n````markdown\n([\s\S]*?)\n````\n<!-- batch-plan-example:end -->/.exec(spec);
  assert.ok(block, `${SPEC} must hold the example plan in a \`\`\`\`markdown fence between batch-plan-example markers`);
  return block[1] + "\n";
}

function fixture() {
  const parsed = parsePlan(read(FIXTURE));
  assert.equal(parsed.error, undefined);
  return parsed;
}

test("accepts docs/BATCH.md's example plan, including the files it names", () => {
  const result = checkPlan(specExample(), { planPath: "plans/example/PLAN.md" });
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
  assert.ok(result.plan.units.length >= 2, "the example should show more than one unit");
});

test("accepts the dry-run fixture and every batch plan the fixture project holds", () => {
  const plans = committedPlans();
  assert.ok(plans.length >= 1, `expected at least one committed plan under ${PLAN_DIRS.join(" or ")}`);
  for (const p of [FIXTURE, ...plans]) {
    const result = checkPlan(read(p), { planPath: p });
    assert.deepEqual(result.errors, [], p);
    if (result.plan.briefs.unit !== p) assert.equal(result.plan.unit_brief_is_plan, false, p);
  }
});

test("fills defaults and resolves the unit brief to the plan when briefs.unit is absent", () => {
  const { plan } = checkPlan(read(FIXTURE), { planPath: FIXTURE });
  assert.equal(plan.briefs.agent, DEFAULT_BRIEFS.agent);
  assert.equal(plan.briefs.supervisor, DEFAULT_BRIEFS.supervisor);
  assert.equal(plan.briefs.unit, FIXTURE);
  assert.equal(plan.unit_brief_is_plan, true);
  assert.deepEqual(plan.limits, { unit_cap: 5, wall_clock_hours: 1, budget_usd_per_agent: 1, ack_timeout_minutes: 10, hang_minutes: 45 });
  assert.deepEqual(plan.handover, { pct: 60, max_lines: 60 });
  assert.equal(plan.cursor.max_lines, 40);
  assert.equal(plan.engine.model, "claude-opus-5-5[1m]");
});

test("accepts a plan on the project's backlog unit brief, and refuses one naming a missing brief", () => {
  const BRIEF = "briefs/BACKLOG-UNIT-BRIEF.md";
  const base = fixture();
  const fm = structuredClone(base.frontMatter);
  fm.briefs = { ...(fm.briefs ?? {}), unit: BRIEF };
  const result = checkPlanObject(fm, "No unit sections: the unit brief is its own file.\n", { planPath: FIXTURE });
  assert.deepEqual(result.errors, []);
  assert.equal(result.plan.briefs.unit, BRIEF);
  assert.equal(result.plan.unit_brief_is_plan, false);
  const missing = structuredClone(base.frontMatter);
  missing.briefs = { unit: "briefs/NO-SUCH-BRIEF.md" };
  assert.match(checkPlanObject(missing, base.body, { planPath: FIXTURE }).errors.join("\n"), /briefs\.unit: .*NO-SUCH-BRIEF\.md does not exist/);
});

test("a unit's scope takes typed task ids as well as T- ones", () => {
  const base = fixture();
  const fm = structuredClone(base.frontMatter);
  fm.units[0].scope = { tasks: ["BF-MUV5SC56O328", "T-16XNWQF5DKMR"] };
  const result = checkPlanObject(fm, base.body, { planPath: FIXTURE });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  fm.units[0].scope = { tasks: ["BFX1-MUV5SC56O328"] };
  assert.equal(checkPlanObject(fm, base.body, { planPath: FIXTURE }).ok, false);
});

test('scope.paths follow the surface grammar', () => {
  const { frontMatter, body } = fixture();
  frontMatter.units[0].scope.paths = ['app/x/*.ts', '**/**'];
  const invalid = checkPlanObject(frontMatter, body, { planPath: FIXTURE });
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.errors, [
    'units[0].scope.paths[0]: not a canonical surface: app/x/*.ts',
    'units[0].scope.paths[1]: not a canonical surface: **/**',
  ]);
  for (const entry of ['app/x.ts', 'app/**', 'app/future/file.ts', 'app/[x].ts', 'app/api/x/[id]/route.ts', 'app/api/x/[id]/**']) {
    frontMatter.units[0].scope.paths = [entry];
    assert.deepEqual(checkPlanObject(frontMatter, body, { planPath: FIXTURE }).errors, [], entry);
  }
  for (const entry of ['app/?.ts', 'app/{x}.ts', './app/x.ts', 'app/../x.ts', '/app/x.ts', 'app//x.ts', 'app/**/x.ts', 'app\\x.ts', '', '   ', 3, null]) {
    frontMatter.units[0].scope.paths = [entry];
    assert.equal(checkPlanObject(frontMatter, body, { planPath: FIXTURE }).ok, false, JSON.stringify(entry));
  }
});

test("rejects a malformed plan, naming the field", () => {
  const base = fixture();
  const cases = [
    ["plan_version other than 1", (fm) => { fm.plan_version = 2; }, "plan_version: must be 1"],
    ["a misspelt key", (fm) => { fm.limits.unit_caps = 3; }, "limits.unit_caps: unknown key"],
    ["a missing unit list", (fm) => { delete fm.units; }, "units: is required"],
    ["an empty unit list", (fm) => { fm.units = []; }, "units: must list at least one unit"],
    ["a repeat that is not last", (fm) => { fm.units[0].repeat = true; }, "units[0].repeat: only the last unit may repeat"],
    ["duplicate unit ids", (fm) => { fm.units[1].id = "first"; }, "units[1].id: duplicate unit id"],
    ["a malformed task id", (fm) => { fm.units[0].scope = { tasks: ["T-123"] }; }, "units[0].scope.tasks[0]: must be a backlog id"],
    ["a scope with neither tasks nor pool", (fm) => { fm.units[0].scope = { paths: ["apps/web"] }; }, "units[0].scope: must name tasks, a pool, or both"],
    ["a unit without acceptance", (fm) => { fm.units[0].acceptance = []; }, "units[0].acceptance: must list at least one criterion"],
    ["production not never", (fm) => { fm.authorisation.production = "read-only"; }, "authorisation.production: must be \"never\""],
    ["an unknown migration authority", (fm) => { fm.authorisation.migrations = "all"; }, "authorisation.migrations: must be one of"],
    ["a branch outside the naming rule", (fm) => { fm.workspace.branch = "staging-{unit}"; }, "workspace.branch: must start with one of the project's branch types: fix/"],
    ["a workspace without {unit}", (fm) => { fm.workspace.worktree = ".worktrees/dry"; }, "workspace.worktree: must be a string containing {unit}"],
    ["a limit out of range", (fm) => { fm.limits.unit_cap = 0; }, "limits.unit_cap: must be an integer"],
    ["a handover threshold above 95", (fm) => { fm.handover.pct = 100; }, "handover.pct: must be an integer from 0 to 95"],
    ["an extra stop reusing a standard code", (fm) => { fm.stop = { extra: [{ code: "unit-cap", when: "x" }] }; }, "stop.extra[0].code: \"unit-cap\" is a standard stop code"],
    ["a path climbing out of the repo", (fm) => { fm.cursor.path = "../elsewhere.md"; }, "cursor.path: must be repo-relative"],
    ["a unit brief that does not exist", (fm) => { fm.briefs = { unit: "docs/nope/UNIT.md" }; }, "briefs.unit: docs/nope/UNIT.md does not exist"],
  ];
  for (const [name, mutate, expected] of cases) {
    const fm = structuredClone(base.frontMatter);
    mutate(fm);
    const result = checkPlanObject(fm, base.body, { planPath: FIXTURE });
    assert.equal(result.ok, false, `${name}: should be rejected`);
    assert.equal(result.plan, null);
    assert.ok(result.errors.some((e) => e.includes(expected)), `${name}: expected an error containing ${JSON.stringify(expected)}, got ${JSON.stringify(result.errors)}`);
  }

  // Shapes that are wrong before any field can be judged.
  assert.match(checkPlan("# no front matter\n").errors[0], /must start with a YAML front matter block/);
  assert.match(checkPlan("---\nunits: [\n---\n").errors[0], /not valid YAML/);
  assert.match(checkPlan("---\n- a list\n---\n").errors[0], /must be a mapping/);
  const noSections = checkPlanObject(structuredClone(base.frontMatter), "Just prose, no sections.\n", { planPath: FIXTURE });
  assert.ok(noSections.errors.some((e) => e.startsWith("body:")), "a plan that is its own unit brief needs a ## section");
});

test("the standing grant: a plan inside it, outside it on each term, and its terms are the grant's own wording", () => {
  const base = fixture();
  const inside = (mutate = () => {}) => {
    const fm = structuredClone(base.frontMatter);
    fm.authorisation.merge = "coordinator";
    mutate(fm);
    const result = checkPlanObject(fm, base.body, { planPath: FIXTURE });
    assert.deepEqual(result.errors, []);
    return standingGrantProblems(result.plan);
  };
  assert.deepEqual(inside(), [], "coordinator merges, nothing else, default limits: inside");
  assert.deepEqual(inside((fm) => Object.assign(fm.limits, { unit_cap: 8, wall_clock_hours: 24, budget_usd_per_agent: 60, ack_timeout_minutes: 10, hang_minutes: 45 })), [], "every ceiling itself is inside");
  // the fixture as committed merges nothing, which the grant does not cover
  assert.deepEqual(standingGrantProblems(checkPlan(read(FIXTURE), { planPath: FIXTURE }).plan), ["authorisation.merge is none, not coordinator"]);
  const outside = [
    [(fm) => { fm.authorisation.migrations = "additive"; }, "authorisation.migrations is additive, not none"],
    [(fm) => { fm.authorisation.mint = "unattended"; }, "authorisation.mint is unattended, not none"],
    [(fm) => { fm.limits.budget_usd_per_agent = 61; }, "limits.budget_usd_per_agent 61 is above 60"],
    [(fm) => { fm.handover.pct = 70; }, "handover.pct 70 is above 60"],
    [(fm) => { fm.limits.ack_timeout_minutes = 11; }, "limits.ack_timeout_minutes 11 is above 10"],
    [(fm) => { fm.limits.hang_minutes = 46; }, "limits.hang_minutes 46 is above 45"],
    [(fm) => { fm.limits.unit_cap = 9; }, "limits.unit_cap 9 is above 8"],
    [(fm) => { fm.limits.wall_clock_hours = 24.5; }, "limits.wall_clock_hours 24.5 is above 24"],
  ];
  for (const [mutate, expected] of outside) assert.deepEqual(inside(mutate), [expected]);

  // The terms in the project's config are exactly the ones its grant states under "What puts a plan outside it".
  const doc = read(STANDING_GRANT).split("## What puts a plan outside it\n")[1].split("\n## ")[0];
  const exactly = Object.fromEntries([...doc.matchAll(/`([a-z_.]+)` other than `([a-z]+)`/g)].map((m) => [m[1], m[2]]));
  const atMost = Object.fromEntries([...doc.matchAll(/`([a-z_.]+)` above (\d+)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual({ exactly, atMost }, { exactly: { ...STANDING_GRANT_TERMS.exactly }, atMost: { ...STANDING_GRANT_TERMS.atMost } });
});

test("unit numbers map to plan positions, and a repeating last unit absorbs the rest", () => {
  const { plan } = checkPlan(read(FIXTURE), { planPath: FIXTURE });
  assert.equal(unitEntryFor(plan, 1).id, "first");
  assert.equal(unitEntryFor(plan, 2).id, "second");
  assert.equal(unitEntryFor(plan, 3), null);
  assert.equal(unitEntryFor(plan, 0), null);
  const example = checkPlan(specExample(), { planPath: "plans/example/PLAN.md" }).plan;
  assert.equal(unitEntryFor(example, 2).id, "admin-routes");
  assert.equal(unitEntryFor(example, 3).id, "remainder");
  assert.equal(unitEntryFor(example, 71).id, "remainder");
});

test("CLI: exit 0 on a valid plan, 1 with every error on an invalid one, 2 on usage", () => {
  const ok = spawnExited("node", [SCRIPT, FIXTURE], { cwd: REPO_ROOT, encoding: "utf8", env: chainEnv() });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /ok: dry-run-fixture, 2 unit\(s\)/);
  assert.match(ok.stdout, /^standing grant: outside it \(authorisation\.merge is none, not coordinator\): the run needs its own grant$/m);

  const dir = mkdtempSync(path.join(tmpdir(), "plan-check-"));
  const bad = path.join(dir, "bad.md");
  writeFileSync(bad, read(FIXTURE).replace("production: never", "production: sometimes").replace("unit_cap: 5", "unit_cap: -1"));
  const res = spawnExited("node", [SCRIPT, bad, "--root", REPO_ROOT], { encoding: "utf8", env: chainEnv() });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /authorisation\.production/);
  assert.match(res.stderr, /limits\.unit_cap/);

  assert.equal(spawnExited("node", [SCRIPT], { encoding: "utf8", env: chainEnv() }).status, 2);
  assert.equal(spawnExited("node", [SCRIPT, path.join(dir, "missing.md")], { encoding: "utf8", env: chainEnv() }).status, 2);
});

test("a project with no chain config: no default briefs, no standing grant", async () => {
  const { chainConfig } = await import("../chain/plan-check.mjs");
  const dir = mkdtempSync(path.join(tmpdir(), "plan-check-bare-"));
  spawnSync("git", ["init", "-q", dir]); hermeticGit(dir);
  const c = chainConfig(dir);
  assert.deepEqual([c.briefs.agent, c.briefs.supervisor, c.standingGrant], [null, null, null]);
  assert.deepEqual(c.prefixes, ["fix", "chore", "feat", "docs"], "Orbit's default branch types");
});

for (const [engine, expected] of [
  [undefined, { provider: 'claude', model: 'claude-opus-5-5[1m]' }],
  [{ provider: 'codex' }, { provider: 'codex', model: 'gpt-6.1-sol' }],
  [{ provider: 'codex', model: 'gpt-fixture', reasoning_effort: 'high' }, { provider: 'codex', model: 'gpt-fixture', reasoning_effort: 'high' }],
  [{ provider: 'codex', model: 'deepseek-flash', model_provider: 'deepseek', reasoning_effort: 'none' }, { provider: 'codex', model: 'deepseek-flash', model_provider: 'deepseek', reasoning_effort: 'none' }],
]) test(`engine normalises provider/model: ${JSON.stringify(engine)}`, () => {
  const { frontMatter, body } = fixture();
  const r = checkPlanObject({ ...frontMatter, engine }, body);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.plan.engine, expected);
  if (expected.provider === 'codex') assert.equal(r.plan.limits.agent_minutes, 60);
});
for (const engine of [
  { provider: 'other' }, { provider: null }, { model: 'gpt-fixture' },
  { provider: 'codex', model: 'claude-opus-5-5' }, { provider: 'codex', model: 'opus' },
  { provider: 'claude', model: 'unrecognised' }, { provider: 'claude', reasoning_effort: 'high' },
  { provider: 'codex', reasoning_effort: 'typo' },
  { provider: 'codex', model: 'deepseek-flash', model_provider: 'deepseek', reasoning_effort: 'medium' },
]) test(`engine refuses mismatched or invalid provider/model: ${JSON.stringify(engine)}`, () => {
  const { frontMatter, body } = fixture();
  const r = checkPlanObject({ ...frontMatter, engine }, body);
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), /engine\./);
});
// The open-weight door (EN-MVHRENGU7JFE): `engine.model_provider` names the provider id of the model's row in the
// harness registry (chain/harnesses.mjs MODELS); `engine.model` may be a row's id beyond the harness's pattern.
const DOOR_ROWS = [{ id: 'beam-fixture', harness: 'codex', provider: 'openweight' }, { id: 'gpt-6.1-sol', harness: 'codex', provider: 'openai' }];
for (const [engine, expected, models] of [
  [{ provider: 'mirror', model: 'Beam-1.0-501B-A23B', model_provider: 'reflection' }, { provider: 'mirror', model: 'Beam-1.0-501B-A23B', model_provider: 'reflection' }],
  [{ provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'openai' }, { provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'openai' }],
  [{ provider: 'codex', model_provider: 'openai' }, { provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'openai' }],
  [{ provider: 'codex', model: 'gpt-6.1-sol' }, { provider: 'codex', model: 'gpt-6.1-sol' }],
  [{ provider: 'codex', model: 'beam-fixture', model_provider: 'openweight' }, { provider: 'codex', model: 'beam-fixture', model_provider: 'openweight' }, DOOR_ROWS],
  // CH-MVHREO6SD9QN: the registry's own Beam row, a host slug with one "/", and the planner's routing reason kept on the snapshot.
  [{ provider: 'codex', model: 'reflection/beam-1.0-501b-a23b', model_provider: 'openrouter', reason: 'gate-trial' }, { provider: 'codex', model: 'reflection/beam-1.0-501b-a23b', model_provider: 'openrouter', reason: 'gate-trial' }],
  [{ provider: 'codex', reason: 'quota: claude at 92%' }, { provider: 'codex', model: 'gpt-6.1-sol', reason: 'quota: claude at 92%' }],
  [{ reason: 'operator' }, { provider: 'claude', model: 'claude-opus-5-5[1m]', reason: 'operator' }],
]) test(`engine accepts a model row and its provider id: ${JSON.stringify(engine)}`, () => {
  const { frontMatter, body } = fixture();
  const r = checkPlanObject({ ...frontMatter, engine }, body, models ? { models } : {});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.plan.engine, expected);
});
for (const [engine, field, models] of [
  [{ provider: 'codex', model: 'claude-opus-5-5', model_provider: 'openai' }, 'engine.model'],
  [{ provider: 'codex', model: 'claude-opus-5-5', model_provider: 'openweight' }, 'engine.model', DOOR_ROWS],
  [{ provider: 'codex', model: 'claude-opus-5-5[1m]', model_provider: 'openweight' }, 'engine.model', DOOR_ROWS],
  [{ provider: 'codex', model: 'beam-fixture' }, 'engine.model'],
  [{ provider: 'codex', model: 'gpt-fixture', model_provider: 'openai' }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'openweight' }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'beam-fixture', model_provider: 'openai' }, 'engine.model_provider', DOOR_ROWS],
  [{ provider: 'claude', model_provider: 'openai' }, 'engine.model_provider'],
  [{ provider: 'claude', model: 'claude-opus-5-5[1m]', model_provider: 'anthropic' }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'gpt-6.1-sol', model_provider: '' }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'gpt-6.1-sol', model_provider: 'open weight' }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'gpt-6.1-sol', model_provider: null }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'reflection/beam-1.0-501b-a23b', model_provider: 'openai' }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'reflection/beam-1.0-501b-a23b' }, 'engine.model_provider'],
  [{ provider: 'codex', model: 'beam-fixture' }, 'engine.model_provider', DOOR_ROWS],
  [{ provider: 'codex', model: 'vendor/model/extra', model_provider: 'openrouter' }, 'engine.model'],
  [{ provider: 'codex', reason: 'typo' }, 'engine.reason'],
  [{ provider: 'codex', reason: 'gate-trial:' }, 'engine.reason'],
  [{ provider: 'codex', reason: '' }, 'engine.reason'],
  [{ provider: 'codex', reason: null }, 'engine.reason'],
]) test(`engine refuses an id off the rows or a provider not the row's: ${JSON.stringify(engine)}`, () => {
  const { frontMatter, body } = fixture();
  const r = checkPlanObject({ ...frontMatter, engine }, body, models ? { models } : {});
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), new RegExp(`^${field.replaceAll('.', '\\.')}:`, 'm'));
  if (field === 'engine.model') assert.match(r.errors.join('\n'), /engine\.model: must belong to engine\.provider codex/);
});

test('Codex per-agent time cap must be positive and bounded', () => {
  const { frontMatter, body } = fixture();
  for (const minutes of [0, -1, 4321, '60']) {
    const r = checkPlanObject({ ...frontMatter, engine: { provider: 'codex' }, limits: { ...frontMatter.limits, agent_minutes: minutes } }, body);
    assert.equal(r.ok, false);
    assert.match(r.errors.join('\n'), /limits.agent_minutes/);
  }
});

for (const [defaultProvider, engine, expected] of [
  [undefined, undefined, { provider: 'claude', model: 'claude-opus-5-5[1m]' }],
  ['claude', undefined, { provider: 'claude', model: 'claude-opus-5-5[1m]' }],
  ['codex', undefined, { provider: 'codex', model: 'gpt-6.1-sol' }],
  ['codex', { model: 'gpt-fixture' }, { provider: 'codex', model: 'gpt-fixture' }],
  ['codex', { provider: 'claude' }, { provider: 'claude', model: 'claude-opus-5-5[1m]' }],
  ['claude', { provider: 'codex' }, { provider: 'codex', model: 'gpt-6.1-sol' }],
]) test(`default provider ${defaultProvider} with engine ${JSON.stringify(engine)}`, () => {
  const { frontMatter, body } = fixture();
  const result = checkPlanObject({ ...frontMatter, engine }, body, { defaultProvider });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.plan.engine, expected);
});

test('an Antigravity BATCH plan accepts the pinned Google model and requires its provider', () => {
  const { frontMatter, body } = fixture();
  const engine = { provider: 'antigravity', model: 'gemini-4-carbon-medium', model_provider: 'google' };
  const checked = checkPlanObject({ ...frontMatter, engine }, body);
  assert.deepEqual(checked.errors, []);
  assert.deepEqual(checked.plan.engine, engine);
  assert.match(checkPlanObject({ ...frontMatter, engine: { ...engine, model_provider: 'openai' } }, body).errors.join(' '), /must be "google"/);
});

for (const defaultProvider of ['other', '', null, false]) test(`invalid default provider ${JSON.stringify(defaultProvider)} is rejected`, () => {
  const config = fixtureConfig(); config.chain.defaultProvider = defaultProvider;
  assert.match(validate(config).join('\n'), /chain\.defaultProvider/);
  const { frontMatter, body } = fixture();
  const result = checkPlanObject(frontMatter, body, { defaultProvider });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /chain\.defaultProvider/);
});

test('a default provider still rejects a model from the other provider', () => {
  const { frontMatter, body } = fixture();
  const result = checkPlanObject({ ...frontMatter, engine: { model: 'opus' } }, body, { defaultProvider: 'codex' });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /engine\.model.*codex/);
});

test('CLI loads the default provider from the plan root, validates it, and preserves explicit choices', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'plan-provider-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home'); mkdirSync(home);
  const env = { ...withoutOrbitEnv(chainEnv()), HOME: home };
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'main', root], { env }).status, 0); hermeticGit(root);
  const config = adoptFixture(root, { backlog: false, adapter: false });
  const { frontMatter, body } = fixture();
  const writePlan = engine => writeFileSync(path.join(root, 'PLAN.md'), `---\n${stringify({ ...frontMatter, briefs: config.chain.briefs, engine })}---\n${body}`);
  const cli = () => spawnExited(process.execPath, [SCRIPT, 'PLAN.md', '--root', root, '--json'], {
    cwd: REPO_ROOT, env, encoding: 'utf8',
  });
  for (const provider of [undefined, 'codex', 'claude']) {
    config.chain.defaultProvider = provider;
    writeFileSync(path.join(root, '.orbit/config.json'), JSON.stringify(config));
    writePlan(undefined);
    const result = cli(); assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).plan.engine, provider === 'codex'
      ? { provider: 'codex', model: 'gpt-6.1-sol' } : { provider: 'claude', model: 'claude-opus-5-5[1m]' });
    const explicit = provider === 'codex' ? 'claude' : 'codex';
    writePlan({ provider: explicit });
    const chosen = cli(); assert.equal(chosen.status, 0, chosen.stderr);
    assert.equal(JSON.parse(chosen.stdout).plan.engine.provider, explicit);
  }
  config.chain.defaultProvider = 'other';
  writeFileSync(path.join(root, '.orbit/config.json'), JSON.stringify(config));
  writePlan(undefined);
  const invalid = cli();
  assert.equal(invalid.status, 1);
  assert.match(JSON.parse(invalid.stdout).errors.join('\n'), /chain\.defaultProvider/);
});
