// The per-repository Orbit config (plugin/lib/config.mjs, docs/CONFIG.md): what a valid one looks like, every
// way an invalid one is refused with the key it is about, the defaults it resolves to, the shell exports the Ops
// layer evals, the adopted-projects registry, and the CLI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COMMANDS, PM_AUTHORITY_KEYS, bugbashRuntime, YOLO_MIGRATIONS, currentProject, getKey, loadProject, pmAuthority, projects, register, registryFile, resolveConfig, runtimeProblems, shellEnv, shq, validate } from "../plugin/lib/config.mjs";
import { FIXTURE_PROJECT, makeProject } from "./helpers/project.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const CONFIG = fileURLToPath(new URL("../plugin/lib/config.mjs", import.meta.url));
const fixture = () => JSON.parse(readFileSync(join(FIXTURE_PROJECT, ".orbit", "config.json"), "utf8"));
const minimal = () => ({ orbit: 1, name: "demo", branches: { base: "main", protected: ["main"] } });

test('resolved main checkout avoids Git only for its ordinary layout; subdirs, worktrees and Git overrides still use Git', t => {
  const root = makeProject(), bin = join(root, 'test-bin'), calls = join(root, 'git-calls');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(bin);
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh\nprintf 'git\\n' >> "$CALLS"\nexec '${realGit}' "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  const wt = join(root, 'linked');
  assert.equal(spawnExited(realGit, ['-C', root, 'worktree', 'add', '-q', '-b', 'fixture-linked', wt]).status, 0);
  const query = (from, extra = {}) => {
    writeFileSync(calls, '');
    const r = spawnExited(process.execPath, ['--input-type=module', '-e',
      `import { mainCheckout } from ${JSON.stringify(new URL('../plugin/lib/config.mjs', import.meta.url).href)}; console.log(mainCheckout(process.argv[1]));`, from], {
      encoding: 'utf8', env: hermeticEnv({ ORBIT_MAIN: root, CALLS: calls, PATH: `${bin}:${process.env.PATH}`, ...extra }), // path-allow: sh and git run the logging git wrapper against the scratch repository
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), root);
    return readFileSync(calls, 'utf8');
  };
  assert.equal(query(root), '', 'the shell-resolved main needs no subprocess');
  assert.match(query(join(root, '.orbit')), /git/, 'a subdirectory needs resolution');
  assert.match(query(wt), /git/, 'a linked checkout resolves to its main');
  assert.match(query(root, { GIT_DIR: join(root, '.git') }), /git/, 'explicit Git environment retains Git semantics');
});

test('einstein.replay bounds each falsifier replay: 60 s and 64 KiB by default, refusing unsafe limits', () => {
  assert.deepEqual(resolveConfig(minimal(), FIXTURE_PROJECT).einstein.replay, { timeoutSeconds: 60, outputBytes: 65536 });
  const set = { ...minimal(), einstein: { replay: { timeoutSeconds: 5 } } };
  assert.deepEqual(validate(set), []);
  assert.deepEqual(resolveConfig(set, FIXTURE_PROJECT).einstein.replay, { timeoutSeconds: 5, outputBytes: 65536 });
  for (const timeoutSeconds of [0, -1, 601, '5', null, Infinity]) assert.ok(validate({ ...minimal(), einstein: { replay: { timeoutSeconds } } }).some(e => e.startsWith('einstein.replay.timeoutSeconds')), String(timeoutSeconds));
  for (const outputBytes of [0, 1.5, 1048577, '100']) assert.ok(validate({ ...minimal(), einstein: { replay: { outputBytes } } }).some(e => e.startsWith('einstein.replay.outputBytes')), String(outputBytes));
  assert.ok(validate({ ...minimal(), einstein: { replay: true } }).some(e => e.startsWith('einstein.replay:')));
  assert.ok(validate({ ...minimal(), einstein: { replay: { network: true } } }).some(e => e.startsWith('einstein.replay.network')));
});

test('bugbash.ladder is the escalation ladder a bugbash policy without its own climbs, lowest rung first; the default ends on the frontier', () => {
  assert.deepEqual(resolveConfig(minimal(), FIXTURE_PROJECT).bugbash.ladder, ['hydrogen-sub-xhigh', 'opus-high', 'neon-sub-xhigh', 'astra-high']);
  const set = { ...minimal(), bugbash: { ladder: ['sonnet-high', 'opus-high'] } };
  assert.deepEqual(validate(set), []);
  assert.deepEqual(resolveConfig(set, FIXTURE_PROJECT).bugbash.ladder, ['sonnet-high', 'opus-high']);
  for (const ladder of [[], 'opus-high', ['opus-high', 'opus-high'], ['Opus High'], [7], Array.from({ length: 9 }, (_, i) => `p-${i}`)]) {
    assert.ok(validate({ ...minimal(), bugbash: { ladder } }).some(e => e.startsWith('bugbash.ladder')), JSON.stringify(ladder));
  }
});

test('bugbash.pendingTest names where approved reproducers land and their pending marker: tests/bugbash and todo by default', () => {
  assert.deepEqual(resolveConfig(minimal(), FIXTURE_PROJECT).bugbash.pendingTest, { dir: 'tests/bugbash', marker: 'todo' });
  const set = { ...minimal(), bugbash: { pendingTest: { dir: 'test/pending', marker: 'skip' } } };
  assert.deepEqual(validate(set), []);
  assert.deepEqual(resolveConfig(set, FIXTURE_PROJECT).bugbash.pendingTest, { dir: 'test/pending', marker: 'skip' });
  for (const dir of ['', '/abs/tests', '../tests', 'tests/../x', './tests', '.hidden/tests', 'tests//x', 7]) {
    assert.ok(validate({ ...minimal(), bugbash: { pendingTest: { dir } } }).some(e => e.startsWith('bugbash.pendingTest.dir')), String(dir));
  }
  assert.ok(validate({ ...minimal(), bugbash: { pendingTest: { marker: 'only' } } }).some(e => e.startsWith('bugbash.pendingTest.marker')));
  assert.ok(validate({ ...minimal(), bugbash: { pendingTest: { runner: 'jest' } } }).some(e => e.startsWith('bugbash.pendingTest.runner')));
  assert.ok(validate({ ...minimal(), bugbash: { ladder: [] } }).some(e => e.startsWith('bugbash.ladder')));
  assert.ok(validate({ ...minimal(), bugbash: true }).some(e => e.startsWith('bugbash:')));
});

test('bugbash.app and bugbash.staging: the runtime hunt targets, a loopback app and a list of staging URLs, validated and defaulted', () => {
  const { app: noApp, staging: noStaging } = resolveConfig(minimal(), FIXTURE_PROJECT).bugbash;
  assert.deepEqual({ app: noApp, staging: noStaging }, { app: null, staging: [] });
  const set = { ...minimal(), bugbash: { app: { start: 'npm start', baseUrl: 'http://127.0.0.1:4173' }, staging: ['https://staging.example.com', 'https://qa.example.com:8443/'] } };
  assert.deepEqual(validate(set), []);
  assert.deepEqual(resolveConfig(set, FIXTURE_PROJECT).bugbash.app, { start: 'npm start', reset: null, baseUrl: 'http://127.0.0.1:4173', readyPath: '/', startTimeoutSeconds: 60 });
  assert.deepEqual(resolveConfig(set, FIXTURE_PROJECT).bugbash.staging, ['https://staging.example.com', 'https://qa.example.com:8443/']);
  const app = (patch) => validate({ ...minimal(), bugbash: { app: { start: 'npm start', baseUrl: 'http://localhost:3000', ...patch } } });
  for (const baseUrl of ['http://localhost:3000', 'https://127.0.0.1:8443/app', 'http://[::1]:3000']) assert.deepEqual(app({ baseUrl }), [], baseUrl);
  // Only loopback: Orbit starts the app here and drives nothing else.
  for (const baseUrl of ['http://example.com:3000', 'http://10.0.0.5:3000', 'http://localhost.example.com', 'http://0.0.0.0:3000', 'http://127.0.0.2:3000']) {
    assert.ok(app({ baseUrl }).some(e => e.startsWith('bugbash.app.baseUrl: a loopback URL')), baseUrl);
  }
  for (const baseUrl of ['localhost:3000', 'ftp://localhost', 'http://user:pw@localhost:3000', 'http://localhost:3000/?x=1', undefined]) {
    assert.ok(app({ baseUrl }).some(e => e.startsWith('bugbash.app.baseUrl')), String(baseUrl));
  }
  for (const start of ['', '   ', 'a\nb', 7, undefined]) assert.ok(app({ start }).some(e => e.startsWith('bugbash.app.start')), JSON.stringify(start));
  assert.ok(app({ reset: '' }).some(e => e.startsWith('bugbash.app.reset')));
  for (const readyPath of ['health', '/a b', '']) assert.ok(app({ readyPath }).some(e => e.startsWith('bugbash.app.readyPath')), readyPath);
  for (const startTimeoutSeconds of [0, -1, 601, '60', Infinity]) assert.ok(app({ startTimeoutSeconds }).some(e => e.startsWith('bugbash.app.startTimeoutSeconds')), String(startTimeoutSeconds));
  assert.deepEqual(app({ port: 3000 }), ['bugbash.app.port: unknown (start, reset, baseUrl, readyPath, startTimeoutSeconds)']);
  assert.ok(validate({ ...minimal(), bugbash: { app: 'npm start' } }).some(e => e.startsWith('bugbash.app: an object')));
  assert.ok(validate({ ...minimal(), bugbash: { staging: 'https://staging.example.com' } }).some(e => e.startsWith('bugbash.staging: a list')));
  assert.ok(validate({ ...minimal(), bugbash: { staging: ['https://a.example.com', 'https://a.example.com'] } }).some(e => e.startsWith('bugbash.staging: a list without repeats')));
  for (const url of ['staging.example.com', 'ws://staging.example.com', 'https://u:p@staging.example.com', 'https://staging.example.com/#x', 'https://example.com/staging']) {
    assert.ok(validate({ ...minimal(), bugbash: { staging: [url] } }).some(e => e.startsWith('bugbash.staging[0]')), url);
  }
});

test('bugbash runtime targets are read from the main checkout, so a linked worktree cannot add a staging URL, and fail closed', (t) => {
  const root = makeProject({ patch: minimal });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const linked = join(root, 'linked');
  const add = spawnExited('git', ['worktree', 'add', '--detach', '-q', linked], { cwd: root, env: hermeticEnv(), encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);
  writeFileSync(join(root, '.orbit', 'config.json'), JSON.stringify({ ...minimal(), bugbash: { staging: ['https://staging.example.com'] } }));
  writeFileSync(join(linked, '.orbit', 'config.json'), JSON.stringify({ ...minimal(), bugbash: { staging: ['https://staging.example.com', 'https://prod.example.com'], app: { start: 'x', baseUrl: 'http://localhost:1' } } }));
  assert.deepEqual(bugbashRuntime(linked), { app: null, staging: ['https://staging.example.com'] }, "the worktree's list is not read");
  writeFileSync(join(root, '.orbit', 'config.json'), JSON.stringify({ ...minimal(), bugbash: { staging: ['ftp://bad'] } }));
  assert.deepEqual(bugbashRuntime(linked), { app: null, staging: [] }, 'a malformed list is no list');
  const outside = mkdtempSync(join(tmpdir(), 'orbit-bugbash-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  assert.deepEqual(bugbashRuntime(outside), { app: null, staging: [] }, 'outside git: no target');
});

test('designMap.sections is a boolean opt-in, off by default', () => {
  assert.equal(resolveConfig(minimal(),FIXTURE_PROJECT).designMap.sections,false);
  for(const sections of [true,false]) {
    const config={...minimal(),designMap:{sections}};
    assert.deepEqual(validate(config),[]);
    assert.equal(resolveConfig(config,FIXTURE_PROJECT).designMap.sections,sections);
  }
  for(const sections of ['true',1,null,{}])assert.ok(validate({...minimal(),designMap:{sections}}).includes('designMap.sections: true or false'));
});

test('designMap.requirePrRecord is a boolean opt-in, off by default', () => {
  assert.equal(resolveConfig(minimal(),FIXTURE_PROJECT).designMap.requirePrRecord,false);
  for(const requirePrRecord of [true,false]) {
    const config={...minimal(),designMap:{requirePrRecord}};
    assert.deepEqual(validate(config),[]);
    assert.equal(resolveConfig(config,FIXTURE_PROJECT).designMap.requirePrRecord,requirePrRecord);
  }
  for(const requirePrRecord of ['true',1,null,{}])assert.ok(validate({...minimal(),designMap:{requirePrRecord}}).includes('designMap.requirePrRecord: true or false'));
});

test('designMap.routing accepts per-key overrides and preserves them in resolved config', () => {
  const routing={'kind:feature':{required:['security'],onTag:['performance']},'type:AR':{required:[]},'flow:mint':{onTag:[]}};
  const config={...minimal(),designMap:{routing}};
  assert.deepEqual(validate(config),[]);
  assert.deepEqual(resolveConfig(config,FIXTURE_PROJECT).designMap.routing,routing);
  assert.equal(resolveConfig(minimal(),FIXTURE_PROJECT).designMap.routing,undefined);
  const own=JSON.parse(readFileSync(new URL('../.orbit/config.json',import.meta.url)));
  assert.equal(Object.hasOwn(own.designMap??{},'routing'),false,'Orbit defaults live in code');
});

test('designMap.routing rejects unknown domains and malformed nested routes', () => {
  for(const routing of [null,[], 'feature', {'feature':{required:[]}}, {'flow:unknown':{required:[]}},
    {'kind:feature':null}, {'kind:feature':[]}, {'kind:feature':{require:['security']}},
    {'kind:feature':{required:'security'}}, {'kind:feature':{required:['not-a-domain']}},
    {'type:DB':{onTag:['Security']}}, {'flow:mint':{onTag:[null]}}]) {
    const errors=validate({...minimal(),designMap:{routing}});
    assert.ok(errors.some(e=>e.startsWith('designMap.routing')),JSON.stringify(routing));
  }
});

test('backlog.specBlock is optional or starter, and nothing else', () => {
  for (const specBlock of ['optional', 'starter']) assert.deepEqual(validate({ ...minimal(), backlog: { dir: 'backlog', cli: 'bin/backlog', specBlock } }), []);
  for (const specBlock of ['required', true, null, '']) {
    assert.ok(validate({ ...minimal(), backlog: { dir: 'backlog', cli: 'bin/backlog', specBlock } }).some(e => e.startsWith('backlog.specBlock: optional or starter')), JSON.stringify(specBlock));
  }
});

test("a minimal config and the fixture project's full one are valid; the docs list every key the validator knows", () => {
  assert.deepEqual(validate(minimal()), []);
  assert.deepEqual(validate(fixture(), { root: FIXTURE_PROJECT }), []);
  const docs = readFileSync(fileURLToPath(new URL("../docs/CONFIG.md", import.meta.url)), "utf8");
  for (const key of ["orbit", "name", "description", "branches.base", "branches.protected", "branches.prefixes", "paths.worktrees", "paths.ideas",
    "environments", "backlog.dir", "backlog.cli", "backlog.operator", "backlog.specBlock", "backlog.requireSpec", "backlog.generalityScan", "adapter", "chain.plans", "chain.briefs", "chain.standingGrant", "chain.programGrant", "chain.stopCodes",
    "chain.supervisorModel", "chain.launch", "chain.headroom", "brainstorm.model", "brainstorm.mcpServers", "brainstorm.reviewerServers", "autoMode", "yolo", "yolo.migrations",
    "pm.allowDispatch", "pm.allowDrain", "pm.allowMerge", "router.severity", "router.seat", "socrates.carbonFirst", "socrates.specPanelGate", "uiDesign", "uiDesign.enabled", "uiDesign.refero", "uiDesign.claudeDesign", "uiDesign.tags", "uiDesign.handoffs", ...Object.keys(COMMANDS).map((c) => `commands.${c}`)]) {
    assert.ok(docs.includes(`\`${key}\``), `docs/CONFIG.md describes ${key}`);
  }
});

test("standingGrant still refuses atLeast", () => {
  const c = fixture();
  c.chain.standingGrant.terms.atLeast = { "limits.unit_cap": 1 };
  assert.ok(validate(c).some(e => e.includes("chain.standingGrant.terms.atLeast: unknown (exactly, atMost)")));
});

test("Codex headroom warn percentage is configurable and validated", () => {
  const c = { ...minimal(), chain: { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { codexWarnPct: 75 } } };
  assert.deepEqual(validate(c), []);
  c.chain.headroom.codexWarnPct = 101;
  assert.ok(validate(c).some(e => e.includes("chain.headroom.codexWarnPct: a percentage from 0 to 100")));
});

test("the session hold's count and idle minutes are configurable under chain.headroom", () => {
  const c = { ...minimal(), chain: { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { sessionsHoldCount: 6, sessionsIdleMinutes: 20 } } };
  assert.deepEqual(validate(c), [], "both thresholds docs/CONFIG.md names are accepted, not refused as unknown");
});

test("the macOS concurrency is configurable under chain.headroom", () => {
  const c = { ...minimal(), chain: { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { macosConcurrency: 50 } } };
  assert.deepEqual(validate(c), []);
});

test("an invalid config is refused, naming the key", () => {
  const cases = [
    [(c) => { c.orbit = 2; }, "orbit: must be 1"],
    [(c) => { c.name = "Has Caps"; }, "name: a short lower-case name"],
    [(c) => { c.colour = "blue"; }, "colour: unknown key"],
    [(c) => { delete c.branches; }, "branches: required"],
    [(c) => { c.branches.base = "bad branch"; }, "branches.base"],
    [(c) => { c.branches.protected = ["staging"]; }, "branches.protected: must include the base branch main"],
    [(c) => { c.branches.prefixes = ["Fix"]; }, "branches.prefixes"],
    [(c) => { c.paths = { worktrees: "relative/wt" }; }, "paths.worktrees: an absolute path or one under ~/"],
    [(c) => { c.paths = { elsewhere: "/x" }; }, "paths.elsewhere: unknown"],
    [(c) => { c.environments = { staging: { readOnly: "yes" } }; }, "environments.staging.readOnly: true or false"],
    [(c) => { c.backlog = { dir: "docs/backlog" }; }, "backlog.cli"],
    [(c) => { c.backlog = { dir: "b", cli: "x", owner: "me" }; }, "backlog.owner: unknown"],
    [(c) => { c.commands = { deploy: "x" }; }, "commands.deploy: unknown"],
    [(c) => { c.commands = { mint: "" }; }, "commands.mint: a shell command"],
    [(c) => { c.adapter = "adapter.py"; }, "adapter: a JavaScript module"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md" } }; }, "chain.briefs.supervisor: required"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, standingGrant: "grant.md" }; }, "chain.standingGrant: { file, terms"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, stopCodes: ["Not A Code"] }; }, "chain.stopCodes"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, launch: 5 }; }, "chain.launch: an object"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, launch: { childCaps: "false" } }; }, "chain.launch.childCaps: a boolean"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, launch: { subagents: 0 } }; }, "chain.launch.subagents: a whole number from 1"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, launch: { subagentDepth: 1.5 } }; }, "chain.launch.subagentDepth: a whole number from 0"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, launch: { processes: 10 } }; }, "chain.launch.processes: a whole number from 64"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, launch: { memory: 4 } }; }, "chain.launch.memory: unknown (subagents, subagentDepth, processes, childCaps)"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: [] }; }, "chain.headroom: an object of thresholds"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { claudeBlockPct: 120 } }; }, "chain.headroom.claudeBlockPct: a percentage from 0 to 100"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { ciWarnRuns: 0 } }; }, "chain.headroom.ciWarnRuns: a whole number from 1"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { macosConcurrency: 0 } }; }, "chain.headroom.macosConcurrency: a whole number from 1"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { macosConcurrency: "50" } }; }, "chain.headroom.macosConcurrency: a whole number from 1"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { actionsWarnPct: 120 } }; }, "chain.headroom.actionsWarnPct: a percentage from 0 to 100"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { actionsBlock: "no" } }; }, "chain.headroom.actionsBlock: true or false"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { memoryLevel: 2 } }; }, "chain.headroom.memoryLevel: unknown"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { sessionsIdleMinutes: 0 } }; }, "chain.headroom.sessionsIdleMinutes: a whole number from 1"],
    [(c) => { c.chain = { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { sessionsHoldCount: 4.5 } }; }, "chain.headroom.sessionsHoldCount: a whole number from 1"],
    [(c) => { c.brainstorm = { mcpServers: { db: { args: [] } } }; }, "brainstorm.mcpServers.db: { command, args }"],
    [(c) => { c.brainstorm = { mcpServers: {}, reviewerServers: ["db"] }; }, "brainstorm.reviewerServers"],
    [(c) => { c.autoMode = { soft_deny: "one rule" }; }, "autoMode.soft_deny: a list of rule strings"],
    // the UI design tools: switches only; an endpoint or a token never belongs in this file (docs/UI-DESIGN.md)
    [(c) => { c.uiDesign = { refero: { url: "https://example.invalid/mcp" } }; }, "uiDesign.refero: a boolean"],
    [(c) => { c.uiDesign = { token: "x" }; }, "uiDesign.token: unknown"],
    [(c) => { c.uiDesign = { handoffs: "../elsewhere" }; }, "uiDesign.handoffs: a repository-relative folder"],
    [(c) => { c.autoMode = { deny: [] }; }, "autoMode.deny: unknown"],
  ];
  for (const [mutate, expected] of cases) {
    const c = minimal();
    mutate(c);
    const errs = validate(c);
    assert.ok(errs.some((e) => e.includes(expected)), `expected an error containing ${JSON.stringify(expected)}, got ${JSON.stringify(errs)}`);
  }
  assert.deepEqual(validate([]), ["config: must be a JSON object"]);
  // with the repository at hand, the files it names must be there
  const errs = validate({ ...minimal(), backlog: { dir: "docs/backlog", cli: "bin/none" }, adapter: "none.mjs" }, { root: FIXTURE_PROJECT });
  assert.ok(errs.includes("backlog.cli: bin/none does not exist") && errs.includes("adapter: none.mjs does not exist"), JSON.stringify(errs));
});

// 2026-10-24: a merged unit added `projectMap` to Orbit's own config while the installed copy did not know the key, and
// every installed `orbit chain` command refused the config until the operator's `orbit update`.
const withConfig = (t, mutate) => {
  const p = makeProject();
  t.after(() => rmSync(p, { recursive: true, force: true }));
  const file = join(p, ".orbit", "config.json"), config = JSON.parse(readFileSync(file, "utf8"));
  mutate(config);
  writeFileSync(file, JSON.stringify(config));
  return p;
};
const configCli = (p, ...args) => spawnExited(process.execPath, [CONFIG, ...args], { encoding: "utf8", cwd: p, env: hermeticEnv({ XDG_CONFIG_HOME: join(p, ".no-config") }) });

test("a repository config key newer than the installed validator does not lock the operator out", (t) => {
  const p = withConfig(t, (c) => { c.designMap = { rerank: { k: 50, jev: true } }; });
  // Recreate the pre-#908 schema, retaining today's loader and validation policy. Only the allowed-key list
  // and its diagnostic change; the shipped schema already knows jev and cannot reproduce version skew itself.
  const source = readFileSync(CONFIG, "utf8");
  const olderSchema = source.replace('["model", "command", "k", "jev"]', '["model", "command", "k"]')
    .replace('unknown (model, command, k, jev)', 'unknown (model, command, k)');
  assert.notEqual(olderSchema, source, "the older-schema fixture must remove jev from the allowed keys");
  const installed = join(p, "installed-config.mjs");
  writeFileSync(installed, olderSchema.replace(/from "(\.\/[^"]+)"/g,
    (_, specifier) => `from ${JSON.stringify(new URL(specifier, pathToFileURL(CONFIG)).href)}`));
  const run = (...args) => spawnExited(process.execPath, args, {
    encoding: "utf8", cwd: p, env: hermeticEnv({ XDG_CONFIG_HOME: join(p, ".no-config") }),
  });
  const check = run(installed, "check", p);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /designMap\.rerank\.jev: unknown \(model, command, k\)/);
  const env = run(installed, "env", p);
  for (const result of [
    env,
    run("--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      import { loadProject } from ${JSON.stringify(pathToFileURL(installed).href)};
      for (let i = 0; i < 2; i++) {
        const config = loadProject(${JSON.stringify(p)});
        assert.equal(config.base, 'staging');
        assert.equal(config.designMap.rerank.k, 50);
        assert.equal(Object.hasOwn(config.designMap.rerank, 'jev'), false);
      }
    `),
  ]) {
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr.trim().split("\n").length, 1, result.stderr);
    assert.match(result.stderr, /designMap\.rerank\.jev.*older.*orbit update/);
    assert.equal(result.stderr.match(/designMap\.rerank\.jev/g).length, 1);
  }
  assert.match(env.stdout, /^export ORBIT_BASE='staging'$/m);
  assert.equal(JSON.parse(readFileSync(join(p, ".orbit", "config.json"), "utf8")).designMap.rerank.jev, true);
});

test("runtime ignores nested unknown members before resolution, preserving open maps and dotted names", (t) => {
  const p = withConfig(t, (c) => {
    c.ci = { reuse: false, 'reuse.future': true };
    c.paths = { elsewhere: "/x" };
    c.projectMap = { dir: "map", future: null };
    c.brainstorm = { mcpServers: { 'db.with.dots': { command: "db", future: {} } } };
    c.environments = { staging: { custom: "kept" } };
  });
  const file = join(p, ".orbit", "config.json"), original = readFileSync(file, "utf8");
  const raw = JSON.parse(original);
  assert.deepEqual(runtimeProblems(raw, { root: p }), []);
  assert.equal(JSON.stringify(raw), original, "validation must not mutate its input");
  const warnings = [];
  const r = loadProject(p, { warn: (m) => warnings.push(m) });
  assert.deepEqual(r.ci, { reuse: false });
  assert.equal(r.worktrees, `${p}-wt`);
  assert.deepEqual(r.projectMap, { dir: join(p, "map") });
  assert.deepEqual(r.brainstormConfig.mcpServers, { 'db.with.dots': { command: "db" } });
  assert.equal(r.environments.staging.custom, "kept");
  assert.equal(warnings.length, 1);
  for (const key of ['ci.reuse.future', 'paths.elsewhere', 'projectMap.future', 'brainstorm.mcpServers.db.with.dots.future']) {
    assert.ok(warnings[0].includes(key), key);
  }
  assert.equal(readFileSync(file, "utf8"), original, "runtime must not rewrite the config file");
  const check = configCli(p, "check");
  assert.equal(check.status, 1);
  assert.match(check.stderr, /ci\.reuse\.future: unknown/);
});

test("BF-MVNDHDIGBEV5: loadProject reads past a top-level key this Orbit does not know, warning that an update is due", (t) => {
  const p = withConfig(t, (c) => { c.futureFeature = { dir: "~/later" }; });
  const warnings = [];
  const r = loadProject(p, { warn: (m) => warnings.push(m) });
  assert.equal(r.base, "staging");
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /futureFeature/);
  assert.match(warnings[0], /orbit update/);
  // The runtime's CLI reads past it too, with the warning on stderr and its normal output on stdout.
  const get = configCli(p, "get", "base");
  assert.equal(get.status, 0, get.stderr);
  assert.equal(get.stdout.trim(), "staging");
  assert.match(get.stderr, /futureFeature.*orbit update/);
});

test("config check still refuses unknown keys, and malformed known values refuse runtime loading", (t) => {
  const p = withConfig(t, (c) => { c.futureFeature = true; });
  assert.ok(validate(JSON.parse(readFileSync(join(p, ".orbit", "config.json"), "utf8"))).includes("futureFeature: unknown key (docs/CONFIG.md lists them)"));
  const check = configCli(p, "check");
  assert.equal(check.status, 1);
  assert.match(check.stderr, /futureFeature: unknown key/);
  for (const [mutate, expected] of [
    [(c) => { c.ci = { reuse: "yes" }; }, /ci\.reuse: a boolean/],
    [(c) => { c.designMap = { rerank: { k: "fifty", future: true } }; }, /designMap\.rerank\.k: a positive integer/],
    [(c) => { c.designMap = { rerank: [] }; }, /designMap\.rerank: an object/],
    [(c) => { c.designMap = { rerank: { jev: "yes" } }; }, /designMap\.rerank\.jev: true or false/],
    [(c) => { c.designMap = { routing: { 'kind:bugfix': { required: ['not-a-domain'] } } }; }, /an array of known domains/],
    [(c) => { c.futureFeature = true; c.name = "Has Caps"; }, /name: a short lower-case name[\s\S]*futureFeature: unknown key|futureFeature: unknown key[\s\S]*name: a short lower-case name/],
  ]) {
    const q = withConfig(t, mutate), warnings = [];
    assert.throws(() => loadProject(q, { warn: (m) => warnings.push(m) }), expected);
    assert.deepEqual(warnings, [], "a refused config warns nothing");
    const env = configCli(q, "env");
    assert.equal(env.status, 1);
    assert.match(env.stderr, expected);
    assert.equal(env.stdout, "", "a refused config exports nothing");
    assert.doesNotMatch(env.stderr, /ignoring.*orbit update/);
  }
});

test("config check accepts claude and codex for morse.provider", (t) => {
  for (const provider of ["claude", "codex", "mirror", "gpt"]) {
    const result = configCli(withConfig(t, (c) => { c.morse = { provider }; }), "check");
    if (provider === "claude" || provider === "codex") assert.equal(result.status, 0, result.stderr);
    else {
      assert.equal(result.status, 1);
      assert.match(result.stderr, /morse\.provider: claude or codex/);
    }
  }
});

// BF-MWK1WNTJ42C1: the morse key's validation (plugin/lib/config.mjs; docs/CONFIG.md) had no test of its own.
test("config check refuses a malformed morse key", (t) => {
  const cases = [
    [(c) => { c.morse = "on"; }, "morse: an object: { enabled, stage, provider, model, askWaitSeconds, hookWaitSeconds, inbound, codex, conversationReserve, messageLog, notify }"],
    [(c) => { c.morse = { enabled: "yes" }; }, "morse.enabled: true or false"],
    [(c) => { c.morse = { stage: "later" }; }, "morse.stage: observe, answer, coordinate, transfer"],
    [(c) => { c.morse = { model: 5 }; }, "morse.model: a Claude model id"],
    [(c) => { c.morse = { askWaitSeconds: 601 }; }, "morse.askWaitSeconds: a whole number of seconds from 0 to 600"],
    [(c) => { c.morse = { askWaitSeconds: -1 }; }, "morse.askWaitSeconds: a whole number of seconds from 0 to 600"],
    [(c) => { c.morse = { askWaitSeconds: "100" }; }, "morse.askWaitSeconds: a whole number"],
    [(c) => { c.morse = { hookWaitSeconds: 120 }; }, "morse.hookWaitSeconds: a whole number of seconds from 0 to 100"],
    [(c) => { c.morse = { hookWaitSeconds: 4.5 }; }, "morse.hookWaitSeconds: a whole number"],
    [(c) => { c.morse = { inbound: "maybe" }; }, "morse.inbound: accept or unchanged"],
    [(c) => { c.morse = { codex: "cli" }; }, "morse.codex: exec or app-server"],
    [(c) => { c.morse = { conversationReserve: 101 }; }, "morse.conversationReserve: a whole number of reasoning turns from 0 to 100"],
    [(c) => { c.morse = { conversationReserve: 2.5 }; }, "morse.conversationReserve: a whole number"],
    [(c) => { c.morse = { wait: 3 }; }, "morse.wait: unknown (enabled, stage, provider, model, askWaitSeconds, hookWaitSeconds, inbound, codex, conversationReserve, messageLog, notify)"],
    [(c) => { c.morse = { messageLog: 8 }; }, "morse.messageLog: an object: { maxBytes, keep, days }"],
    [(c) => { c.morse = { messageLog: { maxBytes: 100 } }; }, "morse.messageLog.maxBytes: a whole number of bytes from 4096 to 1073741824"],
    [(c) => { c.morse = { messageLog: { keep: 0 } }; }, "morse.messageLog.keep: a whole number of files from 1 to 64"],
    [(c) => { c.morse = { messageLog: { days: 1.5 } }; }, "morse.messageLog.days: a whole number of days from 1 to 36500"],
    [(c) => { c.morse = { messageLog: { size: 1 } }; }, "morse.messageLog.size: unknown (maxBytes, keep, days)"],
    [(c) => { c.morse = { notify: true }; }, "morse.notify: an object: { enabled, afterSeconds, perHour }"],
    [(c) => { c.morse = { notify: { enabled: 'no' } }; }, "morse.notify.enabled: true or false"],
    [(c) => { c.morse = { notify: { afterSeconds: -1 } }; }, "morse.notify.afterSeconds: a whole number of seconds from 0 to 86400"],
    [(c) => { c.morse = { notify: { perHour: 0 } }; }, "morse.notify.perHour: a whole number from 1 to 60"],
    [(c) => { c.morse = { notify: { sound: true } }; }, "morse.notify.sound: unknown (enabled, afterSeconds, perHour)"],
  ];
  for (const [mutate, expected] of cases) {
    const c = minimal();
    mutate(c);
    const errs = validate(c);
    assert.ok(errs.some((e) => e.includes(expected)), `expected an error containing ${JSON.stringify(expected)}, got ${JSON.stringify(errs)}`);
  }
  // The CLI refuses them too, naming the key: an unknown stage, a wait past the hook's own timeout, an unknown inbound, an unknown member.
  for (const [i, expected] of [[2, /morse\.stage: observe, answer, coordinate, transfer/], [7, /morse\.hookWaitSeconds: a whole number of seconds from 0 to 100/], [9, /morse\.inbound: accept or unchanged/], [13, /morse\.wait: unknown/]]) {
    const check = configCli(withConfig(t, cases[i][0]), "check");
    assert.equal(check.status, 1, `case ${i} refused`);
    assert.match(check.stderr, expected);
  }
  const full = { enabled: true, stage: "answer", model: "claude-opus-5-5", askWaitSeconds: 0, hookWaitSeconds: 100, inbound: "unchanged", codex: "app-server", conversationReserve: 0, messageLog: { maxBytes: 4096, keep: 1, days: 1 }, notify: { enabled: false, afterSeconds: 0, perHour: 1 } };
  assert.deepEqual(validate({ ...minimal(), morse: full }), []);
  const ok = configCli(withConfig(t, (c) => { c.morse = full; }), "check");
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(resolveConfig({ ...minimal(), morse: full }, FIXTURE_PROJECT).morse, full);
});

const NO_ZSH = spawnSync("sh", ["-c", "command -v zsh"]).status === 0 ? false : "zsh is not installed here";
test("BF-MVNDHDIGBEV5: the shell layer loads past the key and never evaluates the warning", { skip: NO_ZSH }, (t) => {
  // The warning quotes the key; were stderr evaluated with the exports, this key would run.
  const p = withConfig(t, (c) => { c["$(touch PWNED)"] = true; c.designMap = { rerank: { "$(touch NESTED_PWNED)": true } }; });
  const agents = fileURLToPath(new URL("../ops/agents.zsh", import.meta.url));
  const env = hermeticEnv({ HOME: join(p, ".home"), XDG_CONFIG_HOME: join(p, ".no-config") });
  for (const k of Object.keys(env)) if (/^(ORBIT_|CHAIN_)/.test(k)) delete env[k];
  const r = spawnExited("zsh", ["-f", "-c", `source ${JSON.stringify(agents)}\n_orbit_load ${JSON.stringify(p)} && print -r -- "base=$ORBIT_BASE"`], { cwd: p, env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^base=staging$/m);
  assert.match(r.stderr, /touch PWNED.*orbit update/);
  assert.equal(existsSync(join(p, "PWNED")), false, "stderr reached the eval");
  assert.equal(existsSync(join(p, "NESTED_PWNED")), false, "nested warning reached the eval");
});

test("yolo: the repository's allowance is an object whose only key is migrations, one of three ceilings", () => {
  const base = { orbit: 1, name: "fixture", branches: { base: "staging", protected: ["staging"] } };
  assert.deepEqual(YOLO_MIGRATIONS, ["none", "additive", "destructive-staging"]);
  assert.deepEqual(validate({ ...base, yolo: {} }), []);
  for (const m of YOLO_MIGRATIONS) assert.deepEqual(validate({ ...base, yolo: { migrations: m } }), [], m);
  assert.deepEqual(validate({ ...base, yolo: { migrations: "production" } }), ["yolo.migrations: none, additive or destructive-staging"]);
  assert.deepEqual(validate({ ...base, yolo: { merge: "always" } }), ["yolo.merge: unknown (migrations)"]);
  assert.deepEqual(validate({ ...base, yolo: true }), ['yolo: an object: { "migrations": "none" | "additive" | "destructive-staging" }']);
});

test("resolution fills the defaults: worktrees and ideas beside the main checkout, Orbit's branch types, no project commands", () => {
  const r = resolveConfig(minimal(), "/h/demo", "/h");
  assert.deepEqual([r.worktrees, r.ideas, r.brainstorm, r.prefixes, r.adapter, r.commands], ["/h/demo-wt", "/h/demo-ideas", "/h/demo-wt/brainstorm", ["fix", "chore", "feat", "docs"], null, {}]);
  const full = resolveConfig({ ...minimal(), paths: { worktrees: "~/wt", ideas: "/x/ideas" }, adapter: "a.mjs" }, "/h/demo", "/h");
  assert.deepEqual([full.worktrees, full.ideas, full.adapter], ["/h/wt", "/x/ideas", "/h/demo/a.mjs"]);
  assert.equal(getKey({ a: { b: { c: 1 } } }, "a.b.c"), 1);
});

test("the shell exports quote every value, and name every command", () => {
  const env = shellEnv(resolveConfig({ ...minimal(), description: "it's mine", commands: { mint: "scripts/mint.sh --x 'y'" } }, "/h/demo", "/h"));
  assert.match(env, /^export ORBIT_DESCRIPTION='it'\\''s mine'$/m);
  assert.match(env, /^export ORBIT_CMD_MINT='scripts\/mint\.sh --x '\\''y'\\'''$/m);
  for (const c of Object.keys(COMMANDS)) assert.match(env, new RegExp(`^export ORBIT_CMD_${c.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase()}=`, "m"), c);
  const r = spawnSync("bash", ["-c", `${env}\nprintf '%s|%s|%s' "$ORBIT_DESCRIPTION" "$ORBIT_CMD_MINT" "$ORBIT_PREFIXES"`], { encoding: "utf8" });
  assert.equal(r.stdout, "it's mine|scripts/mint.sh --x 'y'|fix chore feat docs");
  assert.equal(shq("a b"), "'a b'");
});

test("the registry: the first project adopted is the default, --default moves one first, and the shell's project is the cwd's adopted repo", (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "orbit-registry-")));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { XDG_CONFIG_HOME: join(home, "config") };
  const a = makeProject(), b = makeProject();
  t.after(() => { rmSync(a, { recursive: true, force: true }); rmSync(b, { recursive: true, force: true }); });
  assert.deepEqual(projects(env, home), []);
  assert.equal(register(a, { env, home }), true);
  assert.equal(register(a, { env, home }), false, "once");
  register(b, { env, home });
  assert.deepEqual(projects(env, home), [a, b]);
  assert.equal(registryFile(env, home), join(home, "config", "orbit", "projects"));
  register(b, { env, home, makeDefault: true });
  assert.deepEqual(projects(env, home), [b, a]);
  const plain = join(home, "plain"); mkdirSync(plain);
  assert.equal(currentProject(a, env, home), a, "inside an adopted repository: that one");
  assert.equal(currentProject(plain, env, home), b, "elsewhere: the default");
  assert.equal(currentProject(plain, { ...env, ORBIT_MAIN: a }, home), a, "unless ORBIT_MAIN names one");
  assert.equal(loadProject(a).base, "staging");
});

const routerConfigGet = (cwd, key) => spawnExited(fileURLToPath(new URL("../bin/orbit", import.meta.url)),
  ["config", "get", `router.${key}`], { cwd, encoding: "utf8", env: hermeticEnv() });

test("BF-MWRHO0TUW1MT: config get reads the Router mode and policy from the main checkout", async (t) => {
  const root = makeProject({ patch: minimal });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const linked = join(root, "linked");
  const add = spawnExited("git", ["worktree", "add", "--detach", "-q", linked], { cwd: root, env: hermeticEnv(), encoding: "utf8" });
  assert.equal(add.status, 0, add.stderr);
  const router = { mode: "automatic", policy: "orbit-best-guess-v1" };
  writeFileSync(join(root, ".orbit", "config.json"), JSON.stringify({ ...minimal(), router }));
  for (const [key, value] of Object.entries(router)) {
    await t.test(`router.${key}`, () => {
      const result = routerConfigGet(linked, key);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, `${value}\n`);
      assert.equal(result.stderr, "");
      assert.equal(loadProject(linked).router[key], value);
    });
  }
});

test("EN-MX5EMS5HMMFF: router.policy accepts orbit-best-guess-v2 and the superseded v1, and refuses any other", () => {
  for (const policy of ["orbit-best-guess-v2", "orbit-best-guess-v1"]) assert.deepEqual(validate({ ...minimal(), router: { mode: "automatic", policy } }), [], policy);
  for (const policy of ["orbit-best-guess-v3", "best-guess", 2]) assert.ok(validate({ ...minimal(), router: { mode: "automatic", policy } })
    .some(e => e.startsWith("router.policy: orbit-best-guess-v2 (orbit-best-guess-v1 also opts in)")), String(policy));
});

test("config get defaults to fixed and reports a missing Router policy", (t) => {
  const root = makeProject({ patch: minimal });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const mode = routerConfigGet(root, "mode");
  assert.equal(mode.status, 0, mode.stderr);
  assert.equal(mode.stdout, "fixed\n");
  const policy = routerConfigGet(root, "policy");
  assert.equal(policy.status, 1);
  assert.equal(policy.stdout, "");
  assert.match(policy.stderr, /orbit config: no value for router\.policy/);
});

test("config get rejects an invalid Router mode during validation", (t) => {
  const root = makeProject({ patch: () => ({ ...minimal(), router: { mode: "invalid" } }) });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = routerConfigGet(root, "mode");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /router\.mode: fixed, shadow or automatic/);
});

test("CLI: check, get, env and main, and a clear refusal outside an adopted repository", (t) => {
  const p = makeProject();
  t.after(() => rmSync(p, { recursive: true, force: true }));
  const cli = (...args) => spawnExited(process.execPath, [CONFIG, ...args], { encoding: "utf8", cwd: p, env: hermeticEnv({ XDG_CONFIG_HOME: join(p, ".no-config") }) });
  assert.match(cli("check").stdout.trim(), /^ok .*\.orbit\/config\.json$/);
  assert.equal(cli("get", "base").stdout.trim(), "staging");
  assert.deepEqual(JSON.parse(cli("get", "protected").stdout), ["main", "staging"]);
  assert.match(cli("env").stdout, /^export ORBIT_BASE='staging'$/m);
  const mtime = String(Math.floor(statSync(join(p, ".orbit", "config.json")).mtimeMs / 1000));
  assert.match(cli("env").stdout, new RegExp(`^export ORBIT_CONFIG_STAMP='${mtime}'$`, "m"), "the config's mtime, for the Ops layer's staleness check");
  assert.equal(cli("main").stdout.trim(), p);
  writeFileSync(join(p, ".orbit", "config.json"), JSON.stringify({ orbit: 1, name: "x" }));
  const bad = cli("check");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /branches: required/);
  const outside = spawnExited(process.execPath, [CONFIG, "check", tmpdir()], { encoding: "utf8" });
  assert.equal(outside.status, 1);
});


test("GPU warning percentage is configurable and validated", () => {
  const c = { ...minimal(), chain: { plans: "plans", briefs: { agent: "a.md", supervisor: "s.md" }, headroom: { gpuWarnPct: 75 } } };
  assert.deepEqual(validate(c), []);
  c.chain.headroom.gpuWarnPct = 101;
  assert.ok(validate(c).some(e => e.includes("chain.headroom.gpuWarnPct: a percentage from 0 to 100")));
});

test('ci.reuse safety switch is valid config, strict boolean, and survives resolution', () => {
  for (const reuse of [true, false]) {
    const c = { ...minimal(), ci: { reuse } };
    assert.deepEqual(validate(c), []);
    assert.deepEqual(resolveConfig(c, FIXTURE_PROJECT).ci, { reuse });
  }
  for (const ci of [null, [], false, { reuse: 'false' }, { reuse: 0 }, { typo: true }]) assert.ok(validate({ ...minimal(), ci }).some(e => e.startsWith('ci')));
});

test('backlog.requireSpec accepts only booleans, is opt-in for adopters, and is enabled for Orbit', () => {
  const config = { ...minimal(), backlog: { dir: 'backlog', cli: 'bin/backlog' } };
  assert.deepEqual(validate(config), []);
  assert.notEqual(resolveConfig(config, FIXTURE_PROJECT).backlog.requireSpec, true);
  for (const requireSpec of [true, false]) {
    const c = { ...config, backlog: { ...config.backlog, requireSpec } };
    assert.deepEqual(validate(c), []);
    assert.equal(resolveConfig(c, FIXTURE_PROJECT).backlog.requireSpec, requireSpec);
  }
  for (const requireSpec of ['true', 'required', 1, null, [], {}]) {
    assert.ok(validate({ ...config, backlog: { ...config.backlog, requireSpec } }).includes('backlog.requireSpec: true or false'));
  }
  const own = JSON.parse(readFileSync(new URL('../.orbit/config.json', import.meta.url)));
  assert.equal(own.backlog.requireSpec, true);
});


test('backlog.generalityScan accepts only booleans, defaults off, and is enabled for Orbit', () => {
  const config = { ...minimal(), backlog: { dir: 'backlog', cli: 'bin/backlog' } };
  assert.deepEqual(validate(config), []);
  assert.notEqual(resolveConfig(config, FIXTURE_PROJECT).backlog.generalityScan, true);
  for (const generalityScan of [true, false]) {
    const c = { ...config, backlog: { ...config.backlog, generalityScan } };
    assert.deepEqual(validate(c), []);
    assert.equal(resolveConfig(c, FIXTURE_PROJECT).backlog.generalityScan, generalityScan);
  }
  for (const generalityScan of ['true', 'false', 0, 1, null, [], {}]) {
    assert.ok(validate({ ...config, backlog: { ...config.backlog, generalityScan } }).includes('backlog.generalityScan: true or false'));
  }
  const own = JSON.parse(readFileSync(new URL('../.orbit/config.json', import.meta.url)));
  assert.equal(own.backlog.generalityScan, true);
});

test('backlog.preflight accepts named commands with dependency flags and refuses malformed entries', () => {
  const config = { ...minimal(), backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs' } };
  for (const preflight of [[], [{ name: 'integrity', run: 'node check.mjs', deps: true }], [{ name: 'shell', run: 'test -f README.md', deps: false }]]) {
    assert.deepEqual(validate({ ...config, backlog: { ...config.backlog, preflight } }), []);
  }
  for (const preflight of [{}, [null], ['check'], [{ name: 'x', run: 'true' }], [{ name: '', run: 'true', deps: false }], [{ name: 'x', run: '', deps: true }], [{ name: 'x', run: 'true', deps: 'true' }], [{ name: 'x', run: 'true', deps: true, extra: 1 }]]) {
    assert.ok(validate({ ...config, backlog: { ...config.backlog, preflight } }).some(e => e.includes('backlog.preflight')));
  }
});


test('config accepts worktrees.autoClean and refuses a non-boolean', t => {
  const root = makeProject();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const value of [true, false, undefined]) {
    const config = { ...minimal(), ...(value === undefined ? {} : { worktrees: { autoClean: value } }) };
    writeFileSync(join(root, '.orbit/config.json'), JSON.stringify(config));
    const resolved = loadProject(root);
    assert.equal(getKey(resolved, 'worktrees.autoClean'), value ?? true);
    assert.match(shellEnv(resolved), new RegExp(`ORBIT_WT_AUTO_CLEAN='${value === false ? 0 : 1}'`));
  }
  writeFileSync(join(root, '.orbit/config.json'), JSON.stringify({ ...minimal(), worktrees: { autoClean: 'no' } }));
  assert.throws(() => loadProject(root), /worktrees.autoClean: true or false/);
});

test('socrates.carbonFirst is a boolean defaulting to true, and orbit config check refuses non-boolean values', (t) => {
  assert.equal(resolveConfig(minimal(), '/h/demo', '/h').socrates.carbonFirst, true);
  for (const carbonFirst of [true, false]) {
    const c = { ...minimal(), socrates: { carbonFirst } };
    assert.deepEqual(validate(c), []);
    assert.equal(resolveConfig(c, '/h/demo', '/h').socrates.carbonFirst, carbonFirst);
    const ok = configCli(withConfig(t, (cfg) => { cfg.socrates = { carbonFirst }; }), 'check');
    assert.equal(ok.status, 0, ok.stderr);
  }
  for (const carbonFirst of ['true', 'false', 0, 1, null, [], {}]) {
    assert.ok(validate({ ...minimal(), socrates: { carbonFirst } }).includes('socrates.carbonFirst: a boolean'), JSON.stringify(carbonFirst));
    const bad = configCli(withConfig(t, (cfg) => { cfg.socrates = { carbonFirst }; }), 'check');
    assert.equal(bad.status, 1, `orbit config check refuses socrates.carbonFirst=${JSON.stringify(carbonFirst)}`);
    assert.match(bad.stderr, /socrates\.carbonFirst: a boolean/);
  }
});

test('socrates.specPanelGate is a boolean defaulting to false for external adopters, enabled true for Orbit, and refuses non-booleans', (t) => {
  assert.equal(resolveConfig(minimal(), '/h/demo', '/h').socrates.specPanelGate, false);
  for (const specPanelGate of [true, false]) {
    const c = { ...minimal(), socrates: { specPanelGate } };
    assert.deepEqual(validate(c), []);
    assert.equal(resolveConfig(c, '/h/demo', '/h').socrates.specPanelGate, specPanelGate);
    const ok = configCli(withConfig(t, (cfg) => { cfg.socrates = { specPanelGate }; }), 'check');
    assert.equal(ok.status, 0, ok.stderr);
  }
  for (const specPanelGate of ['true', 'false', 0, 1, null, [], {}]) {
    assert.ok(validate({ ...minimal(), socrates: { specPanelGate } }).includes('socrates.specPanelGate: a boolean'), JSON.stringify(specPanelGate));
    const bad = configCli(withConfig(t, (cfg) => { cfg.socrates = { specPanelGate }; }), 'check');
    assert.equal(bad.status, 1, `orbit config check refuses socrates.specPanelGate=${JSON.stringify(specPanelGate)}`);
    assert.match(bad.stderr, /socrates\.specPanelGate: a boolean/);
  }
  const own = JSON.parse(readFileSync(new URL('../.orbit/config.json', import.meta.url)));
  assert.equal(own.socrates?.specPanelGate, true);
});

test('pm: each authority flag is a strict boolean, false unless set, and an unknown flag is named', () => {
  assert.deepEqual(validate(minimal()), []);
  assert.deepEqual(resolveConfig(minimal(), '/h/demo', '/h').pm, { allowDispatch: false, allowDrain: false, allowMerge: false });
  const all = { allowDispatch: true, allowDrain: true, allowMerge: true };
  assert.deepEqual(validate({ ...minimal(), pm: all }), []);
  assert.deepEqual(resolveConfig({ ...minimal(), pm: all }, '/h/demo', '/h').pm, all);
  assert.deepEqual(resolveConfig({ ...minimal(), pm: { allowMerge: true } }, '/h/demo', '/h').pm, { allowDispatch: false, allowDrain: false, allowMerge: true });
  for (const key of PM_AUTHORITY_KEYS) {
    for (const value of ['true', 1, null, [], {}]) {
      assert.ok(validate({ ...minimal(), pm: { [key]: value } }).includes(`pm.${key}: true or false`), `pm.${key} refuses ${JSON.stringify(value)}`);
    }
  }
  for (const pm of [true, 'all', ['allowMerge']]) assert.ok(validate({ ...minimal(), pm }).some((p) => p.startsWith('pm: an object')));
  assert.deepEqual(validate({ ...minimal(), pm: { allowAdmin: true } }), ['pm.allowAdmin: unknown (allowDispatch, allowDrain, allowMerge)']);
  // A malformed flag refuses the load, so no caller reads a string 'true' as a grant.
  assert.deepEqual(runtimeProblems({ ...minimal(), pm: { allowMerge: 'yes' } }), ['pm.allowMerge: true or false']);
  const own = JSON.parse(readFileSync(new URL('../.orbit/config.json', import.meta.url)));
  assert.deepEqual(own.pm, all, "Orbit's own config opts its PM sessions in");
});

test('pm: the authority is read from the main checkout, so a linked worktree cannot raise it, and fails closed', (t) => {
  const root = makeProject({ patch: minimal });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const linked = join(root, 'linked');
  const add = spawnExited('git', ['worktree', 'add', '--detach', '-q', linked], { cwd: root, env: hermeticEnv(), encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);
  const all = { allowDispatch: true, allowDrain: true, allowMerge: true };
  writeFileSync(join(linked, '.orbit', 'config.json'), JSON.stringify({ ...minimal(), pm: all }));
  const none = { allowDispatch: false, allowDrain: false, allowMerge: false };
  assert.deepEqual(pmAuthority(linked), none, "the worktree's own grant is not read");
  const get = (dir) => spawnExited(process.execPath, [CONFIG, 'get', 'pm.allowDispatch', dir], { env: hermeticEnv(), encoding: 'utf8' });
  assert.equal(get(linked).stdout, 'false\n');
  writeFileSync(join(root, '.orbit', 'config.json'), JSON.stringify({ ...minimal(), pm: { allowDrain: true } }));
  assert.deepEqual(pmAuthority(linked), { ...none, allowDrain: true }, "the main checkout's grant holds in every worktree");
  writeFileSync(join(root, '.orbit', 'config.json'), JSON.stringify({ ...minimal(), pm: { allowDispatch: 'true' } }));
  assert.deepEqual(pmAuthority(linked), none, 'a malformed grant is no grant');
  const r = get(linked);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /pm\.allowDispatch: true or false/);
  const outside = mkdtempSync(join(tmpdir(), 'orbit-pm-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  assert.deepEqual(pmAuthority(outside), none, 'outside git: no grant');
});

test('router.seat: defaults off with bounded caps, validates types and ranges, and refuses unknown keys', (t) => {
  assert.deepEqual(resolveConfig(minimal(), '/h/demo', '/h').router.seat, {
    enabled: false,
    maxBudgetUsd: 1,
    maxCostShare: 0.1,
    timeoutSeconds: 600,
    maxConcurrent: 1,
    pollSeconds: 60,
    useLoadSlot: true,
  });
  const custom = {
    enabled: true,
    maxBudgetUsd: 0.75,
    maxCostShare: 0.2,
    timeoutSeconds: 300,
    maxConcurrent: 2,
    pollSeconds: 30,
    useLoadSlot: false,
  };
  assert.deepEqual(validate({ ...minimal(), router: { seat: custom } }), []);
  assert.deepEqual(resolveConfig({ ...minimal(), router: { seat: custom } }, '/h/demo', '/h').router.seat, custom);
  const okCli = configCli(withConfig(t, (cfg) => { cfg.router = { seat: custom }; }), 'check');
  assert.equal(okCli.status, 0, okCli.stderr);

  const badCases = [
    [true, 'router.seat: an object'],
    [[], 'router.seat: an object'],
    [{ enabled: 'true' }, 'router.seat.enabled: true or false'],
    [{ useLoadSlot: 'false' }, 'router.seat.useLoadSlot: true or false'],
    [{ maxBudgetUsd: 0 }, 'router.seat.maxBudgetUsd: a positive finite number of dollars, at most 100'],
    [{ maxBudgetUsd: 101 }, 'router.seat.maxBudgetUsd: a positive finite number of dollars, at most 100'],
    [{ maxCostShare: 0 }, 'router.seat.maxCostShare: a share above 0 and at most 1'],
    [{ maxCostShare: 1.5 }, 'router.seat.maxCostShare: a share above 0 and at most 1'],
    [{ timeoutSeconds: 0 }, 'router.seat.timeoutSeconds: a positive number of seconds, at most 3600'],
    [{ maxConcurrent: 0 }, 'router.seat.maxConcurrent: a whole number from 1 to 8'],
    [{ maxConcurrent: 1.5 }, 'router.seat.maxConcurrent: a whole number from 1 to 8'],
    [{ pollSeconds: 4 }, 'router.seat.pollSeconds: a whole number of seconds from 5 to 3600'],
    [{ mode: 'hold' }, 'router.seat.mode: unknown'],
  ];
  for (const [seat, expected] of badCases) {
    const errors = validate({ ...minimal(), router: { seat } });
    assert.ok(errors.some((e) => e.includes(expected)), `${JSON.stringify(seat)} -> ${JSON.stringify(errors)}`);
  }
  const badCli = configCli(withConfig(t, (cfg) => { cfg.router = { seat: { enabled: 'yes' } }; }), 'check');
  assert.equal(badCli.status, 1);
  assert.match(badCli.stderr, /router\.seat\.enabled: true or false/);
});
