// orbit bugbash hunt (docs/BUGBASH.md, "Hunt"), driven as the operator runs it: bin/orbit on an adopted fixture
// project with a temporary HOME, stub claude, codex, gh and orbit executables on PATH (the process boundaries) and no
// inherited ORBIT_* facts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';
import { NO_CLAUDE_SANDBOX, NO_CODEX_SANDBOX, claudeToolCall } from './helpers/seedling-sandbox.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { claudeSettings, codexArgs } from '../ops/brainstorm.mjs';
import { OPEN_FOLDERS, renderHuntBrief } from '../ops/bugbash_brief.mjs';
import { findBrowser, runtimeServers, startProxy } from '../ops/bugbash_runtime.mjs';
import { readLive } from '../ops/bugbash_view.mjs';
import { containment } from '../ops/einstein_replay.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';

const orbit = resolve('bin/orbit');
const ROW_KEYS = ['cost_usd', 'findings', 'focus', 'id', 'outcome', 'provider', 'skipped', 'sources', 'started', 'target'];

// A task file on the fixture's built-in backlog.
const task = (id, { status = 'TODO', owner = 'agent', blocked = null, title = `Defect ${id}` } = {}) => `---
id: ${id}
title: "${title}"
type: BF
status: ${status}
owner: ${owner}
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: ${blocked ? JSON.stringify(blocked) : 'null'}
created: 2026-12-01
acceptance_criteria: []
---
`;

function fixture(t, { provider = 'claude', backlog = true, yolo = false, bugbash = undefined } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-hunt-')));
  ownedProcesses(t, root);
  const main = join(root, 'repo'), home = join(root, 'home'), bin = join(root, 'bin'), ideas = join(root, 'ideas'), state = join(main, '.orbit');
  for (const d of [main, home, bin]) mkdirSync(d);
  spawnExited('git', ['init', '-q', '-b', 'main', main]); hermeticGit(main);
  const builtin = backlog ? { backlog: { dir: 'backlog', cli: 'scripts/backlog_cli.mjs', operator: 'operator' } } : {};
  adoptFixture(main, { backlog: false, chain: false, adapter: false, extra: { ...builtin, paths: { ideas, worktrees: join(root, 'wt') }, einstein: { provider, budgetUsd: 3, agentMinutes: 1 }, yolo: {}, ...(bugbash ? { bugbash } : {}) } });
  if (backlog) {
    mkdirSync(join(main, 'scripts')); mkdirSync(join(main, 'backlog'), { recursive: true });
    writeFileSync(join(main, 'scripts', 'backlog_cli.mjs'), '// the built-in backlog CLI shim (fixture)\n');
  }
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  writeFileSync(join(main, 'app.mjs'), 'export const x = 1;\n');
  const git = (...args) => spawnExited('git', ['-C', main, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8' });
  git('add', '-A'); git('commit', '-q', '-m', 'first');
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'), PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, ORBIT_IDEAS: ideas, ORBIT_STATE_DIR: state, CALLS: join(root, 'calls.jsonl') }; // path-allow: git, bash and node run the scratch orbit command with stubbed providers
  for (const key of Object.keys(env)) if (key.startsWith('CHAIN_')) delete env[key];
  if (yolo) { mkdirSync(dirname(switchFile(env)), { recursive: true }); writeFileSync(switchFile(env), JSON.stringify({ [main]: { since: '2026-01-01T00:00:00Z' } })); }
  const script = (name, body) => writeFileSync(join(bin, name), `#!${process.execPath}\n${body}`, { mode: 0o755 });
  script('orbit', `console.log(JSON.stringify({ block: process.env.BLOCK ? [{ detail: 'quota exhausted' }] : [], warn: [] })); process.exit(process.env.BLOCK ? 1 : 0);`);
  script('gh', `if (process.env.GH_FAIL) { console.error('gh: not logged in'); process.exit(4); } console.log('[]');`);
  // The hunter: it writes the PLAN.md a compliant hunter would (MODE: plan, none) or a broken one (invalid, missing),
  // or fails. Its plan hunts exactly the sources its brief names.
  // NET_ON: a Codex whose own config re-opens the profile's network, whatever the launch's words say.
  const agent = `const fs=require('fs'), path=require('path'), args=process.argv.slice(2);
if(process.env.NET_ON) process.argv.push('-c','permissions.brainstorm.network.enabled=true');
${POLICY_STUB}
if(process.env.LIVE_COPY) fs.copyFileSync(path.join(process.env.ORBIT_STATE_DIR,'bugbash','live.json'), process.env.LIVE_COPY);
if(args.includes('mcp')) { console.log(JSON.stringify(process.env.BAD_MCP ? [{name:'rogue',enabled:true,transport:{command:'rogue'}}] : [])); process.exit(0); }
const brief=args.at(-1), dir=brief.match(/^Run folder: (.+)$/m)[1], id=brief.match(/^Run: (.+)$/m)[1], hunter=brief.match(/^Hunter: (.+)$/m)[1];
const sources=brief.match(/This run hunts the sources ([^.]+)\\./)[1].split(', ');
const mode=process.env.MODE||'none';
if(mode==='failed') { console.error('agent failed'); process.exit(7); }
const finding='- id: F1\\n  title: Null config throws\\n  source: static\\n  task: null\\n  kind: bugfix\\n  expected: An error naming the path\\n  actual: TypeError\\n  expectationSource: docs/CONFIG.md\\n  reproducer:\\n    path: reproducers/null-config.test.mjs\\n    command: node --test reproducers/null-config.test.mjs\\n    sha256: '+'a'.repeat(64)+'\\n  crossCheck: null\\n  severity: high\\n  confidence: high\\n  points: 2\\n  cluster: config-null-guard\\n  dedupe:\\n    matches: []\\n    verdict: new\\n';
const records=sources.includes('records') ? '\\nrecordsSnapshot:\\n  path: '+dir+'/evidence/candidates.json\\n  scanned_at: 2026-12-08T00:00:00.000Z' : '\\nrecordsSnapshot: null';
const front='---\\nrun: '+(mode==='foreign'?'another-run':id)+'\\nfocus: null\\nsources:\\n'+sources.map(s=>'  - '+s).join('\\n')+'\\nhunter: '+hunter+records+'\\npolicy:\\n  maxAttempts: 2\\n  ladder:\\n    - opus-high\\n    - astra-high\\n  rungReserveUsd:\\n    opus-high: 10\\n    astra-high: 10\\n  budgetUsdPerBug: 20\\n  budgetUsdPerBash: 40\\n  exceptionExpires: 2099-01-01T00:00:00.000Z\\n---\\n';
const other=hunter==='claude'?'codex':'claude';
const found=mode==='crosscheck' ? finding.replace('crossCheck: null','crossCheck:\\n    provider: '+other+'\\n    verdict: confirm\\n    expectation: supported\\n    reason: replayed by the hunter itself') : finding;
const body='# Bugbash plan\\n\\n## Coverage\\n\\nScanned at HEAD.\\n\\n## Findings\\n\\n'+(['plan','crosscheck','tamper'].includes(mode) ? '\\x60\\x60\\x60yaml\\n'+found+'\\x60\\x60\\x60\\n' : 'No findings\\n')+'\\n## Excluded\\n\\nNone.\\n';
if(mode==='plan') fs.writeFileSync(path.join(dir,'reproducers','null-config.test.mjs'),'// fails on HEAD\\n');
if(mode==='tamper') fs.appendFileSync(path.join(dir,'evidence','candidates.json'),'\\n');
if(mode==='invalid') fs.writeFileSync(path.join(dir,'PLAN.md'), front.replace('hunter: '+hunter, 'hunter: nobody')+body);
else if(mode==='unparseable') fs.writeFileSync(path.join(dir,'PLAN.md'), front+body.replace('## Excluded\\n\\nNone.\\n',''));
else if(mode!=='missing') fs.writeFileSync(path.join(dir,'PLAN.md'), front+body);
console.log(JSON.stringify(path.basename(process.argv[1])==='claude' ? {subtype:'success',result:'done',total_cost_usd:0.25} : {type:'item.completed',item:{type:'agent_message',text:'done'}}));`;
  script('claude', agent); script('codex', agent);
  const run = (args = [], extra = {}) => spawnExited(orbit, ['bugbash', 'hunt', ...args], { cwd: main, env: { ...env, ...extra }, encoding: 'utf8', timeout: 20000 });
  const ledger = join(state, 'bugbash', 'runs.jsonl');
  const rows = () => readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse);
  return { root, main, home, ideas, state, env, run, rows, ledger, git };
}

const runDirOf = (f, row) => join(f.ideas, 'bugbash', row.id);
const inventoryOf = (runDir) => JSON.parse(readFileSync(join(runDir, 'INVENTORY.md'), 'utf8').match(/```json\n([\s\S]*?)\n```/)[1]);

// The sandboxes' glob matching, as both compile the patterns Orbit writes: `*` within one path segment, `**/` any
// number of folders (none included), a trailing `**` anything beneath, bracket classes as written, case-insensitive
// (macOS). A pattern without a glob character names that path and everything beneath it.
const globMatch = (glob, path) => {
  if (!/[*[]/.test(glob)) return path === glob || path.startsWith(`${glob}/`);
  const source = glob.split(/(\*\*\/|\*\*|\*|\[[^\]]+\])/).map((part) => part === '**/' ? '(?:.*/)?' : part === '**' ? '.*' : part === '*' ? '[^/]*'
    : part.startsWith('[') ? part : part.replace(/[.+?^${}()|\\/]/g, '\\$&')).join('');
  return new RegExp(`^${source}$`, 'i').test(path);
};

test('hunt sandbox writes only the run folder', t => {
  const f = fixture(t, { yolo: true });
  const r = f.run(['--dry-run']); assert.equal(r.status, 0, r.stderr);
  const launch = JSON.parse(r.stdout), runDir = launch.runDir, args = launch.argv;
  const settings = JSON.parse(args[args.indexOf('--settings') + 1]), fsRules = settings.sandbox.filesystem;
  // the shell: the run folder its only writable path, the checkout denied, credentials denied to reads
  assert.deepEqual(fsRules.allowWrite, [runDir]);
  assert.equal(settings.sandbox.failIfUnavailable, true); assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
  for (const credential of ['~/.ssh', '~/.codex/auth.json', '~/.config/gh']) assert.ok(fsRules.denyRead.includes(credential), credential);
  const shellWrites = (p) => fsRules.allowWrite.some((a) => p.startsWith(`${a}/`)) && !fsRules.denyWrite.some((g) => globMatch(g, p));
  const open = ['PLAN.md', 'FINDINGS.md', 'reproducers/null-config.test.mjs', 'reproducers/deeper/helper.mjs', 'evidence/screen.png', 'evidence/run.log', 'evidence/Trace.JSON'];
  const closed = ['probe.mjs', 'notes.txt', 'notes/probe.mjs', 'reproducer/a.mjs', 'reproducersx/a.mjs', 'r/a.js', 'e/a.js', 'evidence-old/a.log', 'evidenc/a.log', '.hidden/a.sh', 'Notes/a.mjs'];
  for (const rel of open) assert.ok(shellWrites(join(runDir, rel)), `the shell may write ${rel}`);
  for (const rel of closed) assert.ok(!shellWrites(join(runDir, rel)), `the shell may not write ${rel}`);
  for (const p of [join(f.main, 'app.mjs'), join(f.main, 'notes.md'), join(f.main, '.git', 'config'), join(f.root, 'elsewhere.md')]) assert.ok(!shellWrites(p), p);
  // The Edit deny rules, which hold with hooks off and which Claude Code gives its sandbox too: Markdown directly in the
  // run folder, any file directly in an open folder, nothing deeper.
  const editDenied = (p) => settings.permissions.deny.filter((rule) => rule.startsWith('Edit(/')).some((rule) => globMatch(rule.slice('Edit(/'.length, -1), p));
  for (const rel of ['PLAN.md', 'FINDINGS.md', 'reproducers/a.test.mjs', 'evidence/screen.png']) assert.ok(!editDenied(join(runDir, rel)), rel);
  for (const rel of ['probe.mjs', 'notes/a.md', 'reproducersx/a.md', 'reproducers/deeper/a.mjs', 'evidence/deeper/a.log']) assert.ok(editDenied(join(runDir, rel)), rel);
  assert.ok(editDenied(join(f.main, 'app.mjs')));
  // The edit tools run outside the sandbox, and the shell can swap a folder of the run folder for a link (BF-MW3DJJAYOZQ9):
  // the hunt keeps Claude's permission check, which resolves such a link to a path no allow rule covers, yolo or not.
  assert.ok(!args.includes('--dangerously-skip-permissions'));
  assert.equal(args[args.indexOf('--permission-mode') + 1], 'dontAsk');
  // the edit guard, run exactly as the settings install it: a refusal in an open folder names the shell as the way
  const [guard] = settings.hooks.PreToolUse.find((h) => h.matcher.startsWith('Edit|Write')).hooks;
  for (const folder of ['reproducers', 'evidence', 'notes']) mkdirSync(join(runDir, folder), { recursive: true });
  const guarded = (file) => spawnExited('sh', ['-c', guard.command], { input: JSON.stringify({ tool_input: { file_path: file }, cwd: f.main }), encoding: 'utf8', env: f.env });
  assert.equal(guarded(join(runDir, 'PLAN.md')).status, 0);
  for (const [file, why] of [[join(runDir, 'probe.mjs'), /not a \.md file.*reproducers.*written with the shell/], [join(runDir, 'notes', 'a.md'), /not directly in/],
    [join(runDir, 'reproducers', 'a.test.mjs'), /not directly in.*written with the shell/], [join(runDir, 'evidence', 'screen.png'), /written with the shell/], [join(f.main, 'a.md'), /outside/]]) {
    const verdict = guarded(file); assert.equal(verdict.status, 2, file); assert.match(verdict.stderr, why);
  }
  // no host-side critique server: the strict MCP set is the GitHub door and docs alone
  assert.deepEqual(Object.keys(JSON.parse(args[args.indexOf('--mcp-config') + 1]).mcpServers).sort(), ['context7', 'github_read']);
  assert.ok(args.includes('--strict-mcp-config'));

  // Codex: the same folder rules in its permission profile (deny there is read and write)
  const codex = JSON.parse(f.run(['--dry-run', '--provider', 'codex']).stdout);
  const word = codex.argv.find((a) => a.startsWith('permissions.brainstorm.filesystem='));
  const pairs = [...word.matchAll(/("(?:[^"\\]|\\.)*")="(write|deny)"/g)].map((m) => [JSON.parse(m[1]), m[2]]);
  assert.deepEqual(pairs.filter(([, m]) => m === 'write').map(([p]) => p), [codex.runDir]);
  const codexDenied = (p) => pairs.some(([g, m]) => m === 'deny' && globMatch(g, p));
  for (const rel of open) assert.ok(!codexDenied(join(codex.runDir, rel)), rel);
  for (const rel of closed) assert.ok(codexDenied(join(codex.runDir, rel)), rel);

  // Einstein keeps its whole run folder Markdown-only
  const einstein = spawnExited(orbit, ['einstein', 'run', '--dry-run'], { cwd: f.main, env: f.env, encoding: 'utf8', timeout: 20000 });
  assert.equal(einstein.status, 0, einstein.stderr);
  const e = JSON.parse(einstein.stdout), eRules = JSON.parse(e.argv[e.argv.indexOf('--settings') + 1]).sandbox.filesystem;
  for (const rel of ['reproducers/a.test.mjs', 'evidence/screen.png', 'probe.mjs']) assert.ok(eRules.denyWrite.some((g) => globMatch(g, join(e.runDir, rel))), rel);
  assert.ok(e.argv.includes('--dangerously-skip-permissions'), 'the control: this project is in yolo');

  // An MCP server beyond the allowlist refuses the launch before any model starts
  const refused = f.run(['--provider', 'codex'], { BAD_MCP: '1', MODE: 'plan' });
  assert.equal(refused.status, 1);
  const [row] = f.rows();
  assert.equal(row.outcome, 'failed');
  assert.match(row.reason, /Codex would start MCP servers this sandbox does not know \(rogue\); refusing to open the session/);
  assert.ok(!existsSync(join(runDirOf(f, row), 'PLAN.md')), 'the hunter never ran');
  assert.ok(!existsSync(join(runDirOf(f, row), 'AGENT.md')));
});

// A runtime target closes the hunter's own shell network (docs/BUGBASH.md, "Staging write risk"): its tools are the only
// path to the target. Without one the launch keeps the seedling sandbox's open network for web research.
const STAGING = 'https://staging.example.com';
test('a runtime hunt closes the hunter shell network', t => {
  const f = fixture(t, { bugbash: { staging: [STAGING] } });
  const browser = { ORBIT_BUGBASH_BROWSER: process.execPath };
  const claudeOf = (launch) => ({ settings: JSON.parse(launch.argv[launch.argv.indexOf('--settings') + 1]), disallowed: launch.argv[launch.argv.indexOf('--disallowedTools') + 1].split(','),
    mcp: JSON.parse(launch.argv[launch.argv.indexOf('--mcp-config') + 1]).mcpServers });
  const dry = (args) => { const r = f.run(['--dry-run', ...args], browser); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };

  // No target: unchanged, the shell's network open and every host pre-allowed through the WebFetch rule.
  const open = claudeOf(dry([]));
  assert.ok(open.settings.permissions.allow.includes('WebFetch(domain:*)'));
  assert.equal(open.settings.sandbox.network, undefined);
  assert.ok(!open.settings.permissions.deny.includes('WebFetch') && !open.disallowed.includes('WebFetch'));
  assert.ok(dry(['--provider', 'codex']).argv.includes('permissions.brainstorm.network.enabled=true'));

  // A staging target: no WebFetch pre-approval (WebFetch is denied, WebSearch kept) and an empty strict allowlist,
  // which refuses every host to a sandboxed command without asking; the runtime servers are still the hunter's.
  const runtime = dry(['--target', `${STAGING}/login`]);
  assert.deepEqual(runtime.runtime.target, { kind: 'staging', url: `${STAGING}/login` });
  const closed = claudeOf(runtime);
  assert.ok(!closed.settings.permissions.allow.some((rule) => rule.startsWith('WebFetch')), closed.settings.permissions.allow.join(' '));
  assert.ok(closed.settings.permissions.allow.includes('WebSearch'));
  assert.ok(closed.settings.permissions.deny.includes('WebFetch') && closed.disallowed.includes('WebFetch'));
  assert.deepEqual(closed.settings.sandbox.network, { allowedDomains: [], deniedDomains: ['*'], strictAllowlist: true, allowLocalBinding: false, allowUnixSockets: [], allowAllUnixSockets: false });
  for (const server of runtime.runtime.servers) {
    assert.ok(Object.hasOwn(closed.mcp, server), server);
    assert.ok(closed.settings.permissions.allow.includes(`mcp__${server}`), server);
  }
  assert.ok(runtime.runtime.servers.includes('bugbash-browser'));
  assert.match(runtime.argv.at(-1), /Your own shell has no network in this run, and WebFetch is off/);
  assert.doesNotMatch(dry([]).argv.at(-1), /Your own shell has no network/);
  // Everything else about the sandbox is the target-less hunt's.
  assert.deepEqual(closed.settings.sandbox.filesystem.denyRead, open.settings.sandbox.filesystem.denyRead);
  assert.equal(closed.settings.sandbox.allowUnsandboxedCommands, false);

  // Codex: the profile's network off, and never on.
  const codex = dry(['--target', STAGING, '--provider', 'codex']);
  assert.ok(codex.argv.includes('permissions.brainstorm.network.enabled=false'));
  assert.ok(!codex.argv.includes('permissions.brainstorm.network.enabled=true'));
  assert.ok(codex.argv.includes('web_search="cached"'), 'web search from the cached index, no live fetch');
  assert.ok(!dry(['--provider', 'codex']).argv.includes('web_search="cached"'));
  // A target with no runtime source to start still closes the shell, and the brief says so.
  const target = { kind: 'staging', url: `${STAGING}/`, origin: STAGING };
  const sourceless = renderHuntBrief({ provider: 'claude', main: f.main, run: 'r', runDir: join(f.root, 'run'), ops: resolve('ops'),
    inventory: { run: 'r', focus: null, since: null, sources: ['static'], skipped: [], target, records: { status: 'skipped', reason: 'x' }, openBf: { status: 'skipped', reason: 'x' } } });
  assert.match(sourceless, /no runtime source could start .* Your own shell has no network in this run, and WebFetch is off\. WebSearch still works\./);

  // A real Codex hunt passes the preflight, which now expects the network off...
  const ran = f.run(['--target', STAGING, '--provider', 'codex'], browser);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(f.rows().at(-1).outcome, 'none'); assert.equal(f.rows().at(-1).target, `${STAGING}/`);
  // ...and refuses the launch, before any model turn, when Codex would run it with the network on after all.
  const reopened = f.run(['--target', STAGING, '--provider', 'codex'], { ...browser, NET_ON: '1', MODE: 'plan' });
  assert.equal(reopened.status, 1);
  const row = f.rows().at(-1);
  assert.equal(row.outcome, 'failed');
  assert.match(row.reason, /Codex would run this session under network on, not the brainstorm permission profile; refusing to open the session/);
  assert.ok(!existsSync(join(runDirOf(f, row), 'PLAN.md')), 'the hunter never ran');
  assert.ok(!existsSync(join(runDirOf(f, row), 'AGENT.md')));
  // The same re-opened Codex is what a target-less hunt asks for: it runs.
  assert.equal(f.run(['--provider', 'codex'], { NET_ON: '1' }).status, 0);

  // Einstein keeps the open network.
  const einstein = spawnExited(orbit, ['einstein', 'run', '--dry-run'], { cwd: f.main, env: f.env, encoding: 'utf8', timeout: 20000 });
  assert.equal(einstein.status, 0, einstein.stderr);
  const e = JSON.parse(einstein.stdout), eSettings = JSON.parse(e.argv[e.argv.indexOf('--settings') + 1]);
  assert.ok(eSettings.permissions.allow.includes('WebFetch(domain:*)')); assert.equal(eSettings.sandbox.network, undefined);
});

test('dry-run names the launch and writes nothing; a real run records one ledger row', t => {
  const f = fixture(t);
  const before = readdirSync(f.root, { recursive: true });
  const dry = f.run(['--focus', 'config loading', '--since', 'HEAD', '--provider', 'codex', '--dry-run']);
  assert.equal(dry.status, 0, dry.stderr);
  const launch = JSON.parse(dry.stdout);
  assert.equal(launch.provider, 'codex');
  assert.match(launch.runDir, /\/bugbash\/\d{4}-\d{2}-\d{2}-config-loading-[0-9a-f]{8}$/);
  assert.match(launch.session, /^[0-9a-f-]{36}$/);
  assert.equal(launch.argv[0], 'exec'); assert.equal(launch.cwd, f.main);
  assert.deepEqual(launch.sources, ['static', 'records', 'open-bf']);
  assert.equal(launch.focus, 'config loading since HEAD');
  assert.deepEqual(readdirSync(f.root, { recursive: true }), before, 'no folder, ledger or lock');

  const plan = f.run(['--focus', 'config loading'], { MODE: 'plan' });
  assert.equal(plan.status, 0, plan.stderr);
  const [row] = f.rows();
  assert.deepEqual(Object.keys(row).sort(), ROW_KEYS);
  assert.equal(row.outcome, 'plan'); assert.equal(row.findings, 1); assert.equal(row.provider, 'claude'); assert.equal(row.cost_usd, 0.25);
  assert.equal(row.focus, 'config loading'); assert.deepEqual(row.sources, ['static', 'records', 'open-bf']);
  // no runtime target: both runtime sources are in the ledger as skipped, with the reason (docs/BUGBASH.md, "Runtime sources")
  assert.equal(row.target, null);
  assert.deepEqual(row.skipped.map((s) => s.source), ['browser', 'cli-api']);
  for (const s of row.skipped) assert.match(s.reason, /no runtime target/);
  assert.deepEqual(JSON.parse(plan.stdout.trim()), row);
  assert.match(plan.stderr, /✓ Bugbash hunt · 1 finding · \$0\.25/);
  const runDir = runDirOf(f, row);
  assert.ok(existsSync(join(runDir, 'reproducers', 'null-config.test.mjs')));
  assert.equal(JSON.parse(readFileSync(join(runDir, 'evidence', 'candidates.json'), 'utf8')).v, 1, 'the records snapshot the host gathered');
  assert.ok(!existsSync(join(f.state, 'einstein')), 'no Einstein state written');
  assert.ok(!existsSync(join(f.state, 'bugbash', 'live.lock')));

  const none = f.run(['--provider', 'codex']);
  assert.equal(none.status, 0, none.stderr);
  assert.equal(f.rows()[1].outcome, 'none'); assert.equal(f.rows()[1].cost_usd, null); assert.equal(f.rows()[1].focus, null);
  assert.match(none.stderr, /✓ Bugbash hunt · no findings/);

  const failed = f.run([], { MODE: 'failed' });
  assert.equal(failed.status, 1);
  assert.equal(f.rows()[2].outcome, 'failed'); assert.match(f.rows()[2].reason, /agent exited 7/);

  const blocked = f.run([], { BLOCK: '1' });
  assert.equal(blocked.status, 1);
  assert.equal(f.rows()[3].outcome, 'capped'); assert.match(f.rows()[3].reason, /quota exhausted/);
  assert.equal(f.rows().length, 4);

  // refused before any run: no row
  for (const args of [['--since', 'no-such-ref'], ['--provider', 'gemini'], ['--focus'], ['--bogus']]) {
    const refused = f.run(args);
    assert.equal(refused.status, 64, args.join(' ')); assert.equal(f.rows().length, 4);
  }
});

test('a records source that cannot be read is skipped with its reason, never read as zero', t => {
  const f = fixture(t, { backlog: false });
  const r = f.run([], { GH_FAIL: '1' });
  assert.equal(r.status, 0, r.stderr);
  const [row] = f.rows();
  assert.deepEqual(row.sources, ['static']);
  const inventory = inventoryOf(runDirOf(f, row));
  assert.deepEqual(inventory.skipped.map((s) => s.source), ['open-bf', 'browser', 'cli-api', 'records']);
  assert.deepEqual(row.skipped, inventory.skipped, 'the ledger carries every skipped source with its reason');
  assert.match(inventory.skipped[3].reason, /gh pr list failed/);
  assert.match(inventory.skipped[0].reason, /no backlog configured/);
  assert.ok(!existsSync(join(runDirOf(f, row), 'evidence', 'candidates.json')));
  assert.match(readFileSync(join(runDirOf(f, row), 'BRIEF.md'), 'utf8'), /Records snapshot: skipped: the records could not be gathered/);
});

test('open BF tasks are re-triaged', t => {
  const f = fixture(t);
  const tasks = {
    'BF-AAAAAAAAAAA1': task('BF-AAAAAAAAAAA1'),
    'BF-AAAAAAAAAAA2': task('BF-AAAAAAAAAAA2', { status: 'DEFERRED' }),
    'BF-AAAAAAAAAAA3': task('BF-AAAAAAAAAAA3', { status: 'BLOCKED', blocked: 'waits on the vendor fix' }),
    'BF-AAAAAAAAAAA4': task('BF-AAAAAAAAAAA4', { owner: 'operator' }),
    'BF-AAAAAAAAAAA5': task('BF-AAAAAAAAAAA5', { status: 'DONE' }),
    'T-AAAAAAAAAAA6': task('T-AAAAAAAAAAA6').replace('type: BF', 'type: NF'),
    'BF-AAAAAAAAAAA7': task('BF-AAAAAAAAAAA7').replace('acceptance_criteria: []', 'acceptance_criteria: []\nwaits_for:\n  - kind: pr\n    ref: 12'),
  };
  for (const [id, text] of Object.entries(tasks)) writeFileSync(join(f.main, 'backlog', `${id.toLowerCase()}.md`), text);
  const dry = JSON.parse(f.run(['--dry-run']).stdout);
  const r = f.run();
  assert.equal(r.status, 0, r.stderr);
  const [row] = f.rows(), runDir = runDirOf(f, row);
  const { openBf } = inventoryOf(runDir);
  assert.deepEqual(openBf.candidates.map((c) => c.id), ['BF-AAAAAAAAAAA1']);
  assert.deepEqual(openBf.excluded.map((c) => [c.id, c.reason]), [
    ['BF-AAAAAAAAAAA2', 'DEFERRED: the operator set it aside'],
    ['BF-AAAAAAAAAAA3', 'BLOCKED: waits on the vendor fix'],
    ['BF-AAAAAAAAAAA4', 'operator-owned'],
    ['BF-AAAAAAAAAAA7', 'waits for pr 12'],
  ]);
  assert.deepEqual(openBf.closed.map((c) => c.id), ['BF-AAAAAAAAAAA5']);
  // the brief carries the same inventory: in the run folder and in the dry run's launch
  for (const brief of [readFileSync(join(runDir, 'BRIEF.md'), 'utf8'), dry.argv.at(-1)]) {
    const recheck = brief.split('Open BF tasks to re-check (1):\n')[1].split('\nOpen BF tasks listed but excluded')[0];
    assert.match(recheck, /^- BF-AAAAAAAAAAA1 \[TODO, owner agent\]/);
    assert.match(brief, /- BF-AAAAAAAAAAA3 \[BLOCKED, owner agent\] "Defect BF-AAAAAAAAAAA3": BLOCKED: waits on the vendor fix/);
    assert.match(brief, /- BF-AAAAAAAAAAA4 \[TODO, owner operator\] "Defect BF-AAAAAAAAAAA4": operator-owned/);
    assert.doesNotMatch(brief, /T-AAAAAAAAAAA6/);
  }
});

test('an invalid plan is recorded, not hidden', t => {
  const f = fixture(t);
  const cases = [
    ['missing', [/^PLAN\.md is missing$/]],
    ['invalid', [/hunter must be/, /PLAN\.md names hunter nobody, not claude/]],
    ['foreign', [/PLAN\.md names run another-run/]],
    ['unparseable', [/## Excluded/]],
    ['crosscheck', [/finding F1 carries a crossCheck/]],
    ['tamper', [/records snapshot .*candidates\.json changed after the host wrote it/]],
  ];
  for (const [mode, reasons] of cases) {
    const r = f.run([], { MODE: mode });
    assert.equal(r.status, 1, mode);
    const row = f.rows().at(-1);
    assert.equal(row.outcome, 'invalid', mode);
    assert.equal(row.findings, ['crosscheck', 'tamper'].includes(mode) ? 1 : 0);
    for (const reason of reasons) assert.ok(row.reasons.some((x) => reason.test(x)), `${mode}: ${reason} in ${row.reasons}`);
    assert.match(r.stderr, /✗ Bugbash hunt · invalid · /, mode);
    assert.doesNotMatch(r.stderr, /no findings/, mode);
  }
});

test('live.json lifecycle and stale crash reporting', t => {
  const f = fixture(t);
  const bugbashState = join(f.state, 'bugbash'), liveFile = join(bugbashState, 'live.json'), lockPath = join(bugbashState, 'live.lock');
  const seen = join(f.root, 'live-seen.json');
  // The hunter reads the host's live record mid-turn: written whole, under the lock, in the hunting phase.
  const r = f.run(['--focus', 'config loading'], { MODE: 'plan', LIVE_COPY: seen });
  assert.equal(r.status, 0, r.stderr);
  const live = JSON.parse(readFileSync(seen, 'utf8'));
  const [row] = f.rows();
  assert.deepEqual(Object.keys(live).sort(), ['focus', 'id', 'phase', 'phaseAt', 'pid', 'provider', 'runDir', 'sources', 'started']);
  assert.equal(live.id, row.id); assert.equal(live.started, row.started); assert.equal(live.provider, 'claude');
  assert.equal(live.focus, 'config loading'); assert.deepEqual(live.sources, ['static', 'records', 'open-bf']);
  assert.equal(live.runDir, runDirOf(f, row)); assert.equal(live.phase, 'hunting');
  assert.ok(Number.isSafeInteger(live.pid) && live.pid > 0);
  assert.ok(Date.parse(live.phaseAt) >= Date.parse(live.started));
  assert.ok(!existsSync(liveFile), 'live.json is removed when the run ends');
  assert.ok(!existsSync(lockPath), 'live.lock is released when the run ends');

  // A crashed hunt: its runner is gone, its live.json and live.lock stay.
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  writeFileSync(liveFile, `${JSON.stringify({ id: 'crashed-run', pid: dead, started: '2026-12-08T00:00:00.000Z', provider: 'claude', focus: null, sources: ['static'], runDir: join(f.ideas, 'bugbash', 'crashed-run'), phase: 'hunting', phaseAt: '2026-12-08T00:00:01.000Z' })}\n`);
  mkdirSync(lockPath);
  const view = spawnSync(process.execPath, ['ops/bugbash_view.mjs', 'live', '--main', f.main], { env: f.env, encoding: 'utf8' });
  assert.equal(view.status, 1, view.stderr);
  const record = readLive(bugbashState, { pool: join(f.ideas, 'bugbash') });
  assert.equal(record.stale, true); assert.equal(record.pid, dead); assert.equal(record.id, 'crashed-run');
  const rows = f.rows().length;
  const busy = f.run([], { MODE: 'plan' });
  assert.equal(busy.status, 1, busy.stderr);
  assert.match(busy.stderr, new RegExp(`pid ${dead}`));
  assert.match(busy.stderr, /crashed-run/);
  assert.ok(busy.stderr.includes(lockPath), busy.stderr);
  assert.ok(existsSync(lockPath), 'the stale lock is reported, never stolen');
  assert.equal(JSON.parse(readFileSync(liveFile, 'utf8')).id, 'crashed-run', 'the stale record stays for inspection');
  assert.equal(f.rows().length, rows, 'a refused hunt writes no ledger row');
});

// The same walls in the real sandboxes, where one can start here: a shell writing each path in turn under the hunt's
// own rules (no login and no model turn). The glob model above cannot show that a sandbox compiles the patterns alike.
const SHELL_WRITES = { 'PLAN.md': 0, 'reproducers/a.test.mjs': 0, 'evidence/s.png': 0, 'evidence/trace.json': 0,
  'x.mjs': 1, 'notes/x.mjs': 1, 'reproducersx/a.mjs': 1, 'r/a.js': 1, '.hidden/a.sh': 1, 'Notes/a.mjs': 1 };
const realSandbox = (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-walls-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const runDir = join(base, 'ideas', 'bugbash', 'run'), home = join(base, 'home'), cwd = join(base, 'cwd'), main = join(base, 'main');
  for (const d of [runDir, home, cwd, main, join(base, 'codex-home'), ...OPEN_FOLDERS.map((o) => join(runDir, o))]) mkdirSync(d, { recursive: true });
  // what the shell does, as a script (Claude's permission rules also read a command's text; the sandbox is under test)
  const script = join(base, 'try.sh');
  writeFileSync(script, Object.keys(SHELL_WRITES).map((p) => `mkdir -p "$(dirname '${join(runDir, p)}')" 2>/dev/null; (echo x > '${join(runDir, p)}') 2>/dev/null; echo "${p}=$?"`).join('\n'));
  const verdicts = (out) => Object.fromEntries([...out.matchAll(/^(\S+)=(\d+)$/gm)].map((m) => [m[1], Math.min(Number(m[2]), 1)]));
  return { base, runDir, home, cwd, main, script, verdicts };
};

test('hunt sandbox writes only the run folder: the real Codex sandbox', { skip: NO_CODEX_SANDBOX }, (t) => {
  const fx = realSandbox(t);
  const args = codexArgs({ main: fx.main, dir: fx.main, ideas: fx.runDir, brief: '', home: fx.home, env: {}, open: OPEN_FOLDERS }).slice(0, -1);
  const words = args.flatMap((w, i) => (args[i - 1] === '-c' ? ['-c', w] : []));
  const r = spawnExited('codex', ['sandbox', ...words, '--', '/bin/sh', fx.script], { cwd: fx.cwd, encoding: 'utf8', timeout: 120_000, env: hermeticEnv({ HOME: fx.home, CODEX_HOME: join(fx.base, 'codex-home') }) });
  assert.deepEqual(fx.verdicts(r.stdout), SHELL_WRITES, r.stdout + r.stderr);
});

test('hunt sandbox writes only the run folder: the real Claude sandbox', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = realSandbox(t);
  const settings = claudeSettings({ dir: fx.main, main: fx.main, wt: join(fx.base, 'wt'), ideas: fx.runDir, open: OPEN_FOLDERS, env: {}, home: fx.home });
  const out = await claudeToolCall({ input: { command: `/bin/sh ${fx.script}`, description: 'wall' }, settings, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base } });
  assert.deepEqual(fx.verdicts(out), SHELL_WRITES, out);
});

test('hunt sandbox writes only the run folder: the real Claude edit tools', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = realSandbox(t);
  const settings = claudeSettings({ dir: fx.main, main: fx.main, wt: join(fx.base, 'wt'), ideas: fx.runDir, open: OPEN_FOLDERS, env: {}, home: fx.home });
  const write = (file) => claudeToolCall({ tool: 'Write', input: { file_path: file, content: 'x\n' }, settings, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base } });
  await write(join(fx.runDir, 'FINDINGS.md'));
  assert.ok(existsSync(join(fx.runDir, 'FINDINGS.md')), 'a note directly in the run folder');
  // in an open folder the edit guard refuses, naming the shell; a non-Markdown file beside the notes a deny rule refuses first
  for (const [rel, why] of [['reproducers/a.test.mjs', /written with the shell/], ['evidence/s.png', /written with the shell/], ['x.mjs', /denied by your permission settings/]]) {
    assert.match(await write(join(fx.runDir, rel)), why, rel);
    assert.ok(!existsSync(join(fx.runDir, rel)), rel);
  }
});

// A runtime hunt's shell network in the real sandboxes: the hunter's shell (the hunt's own rules, network closed)
// tries the declared target and an undeclared local listener, directly and through any proxy its environment names, and
// reaches neither; the runtime servers, which the harness starts outside the sandbox, reach the target through their
// containment proxies. A control with the shell's network open reaches the undeclared listener, so a refusal here is the
// closed network's and not a probe that could never connect.
const CONTAINED = Boolean(containment().executable);
const CHROME = process.platform === 'darwin' && typeof WebSocket === 'function' ? findBrowser(withoutOrbitEnv()) : null;
const listener = async (t, body) => {
  const hits = [];
  const server = http.createServer((req, res) => { hits.push(req.url); res.end(body); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((done) => { server.closeAllConnections(); server.close(done); }));
  return { hits, url: `http://127.0.0.1:${server.address().port}/` };
};
const runtimeNetwork = async (t) => {
  const fx = realSandbox(t);
  const target = await listener(t, 'target-ok'), off = await listener(t, 'undeclared');
  const proxy = async (log) => { const p = await startProxy({ allow: [new URL(target.url).origin], log: join(fx.runDir, 'evidence', log) }); t.after(() => p.close()); return p.port; };
  const ports = { browser: await proxy('browser-network.jsonl'), probe: await proxy('probe-network.jsonl') };
  const servers = runtimeServers({ runDir: fx.runDir, target: { url: target.url }, cwd: fx.main, ports,
    sources: { browser: CHROME ? { on: true, chrome: CHROME } : { on: false }, 'cli-api': { on: true } } });
  // the shell's attempts, as a script (Claude's permission rules also read a command's text; the sandbox is under test):
  // through whatever proxy the sandbox names (--noproxy '' overrides its NO_PROXY for loopback), and directly
  const reach = (label, url) => [`curl -sf -m 5 --noproxy '' '${url}${label}' >/dev/null && echo '${label}=reached' || echo '${label}=refused'`,
    `curl -sf -m 5 --noproxy '*' '${url}${label}-direct' >/dev/null && echo '${label}-direct=reached' || echo '${label}-direct=refused'`];
  const shell = join(fx.base, 'reach.sh');
  writeFileSync(shell, [...reach('off', off.url), ...reach('target', target.url)].join('\n'));
  const verdicts = (out) => Object.fromEntries([...out.matchAll(/^([a-z-]+)=(reached|refused)$/gm)].map((m) => [m[1], m[2]]));
  const shellPaths = (hits) => hits.filter((h) => /^\/(off|target)/.test(h));
  return { fx, target, off, servers, shell, verdicts, shellPaths };
};
const CLOSED = { off: 'refused', 'off-direct': 'refused', target: 'refused', 'target-direct': 'refused' };

test('runtime hunter shell reaches no undeclared endpoint: the real Claude sandbox', { skip: NO_CLAUDE_SANDBOX || (CONTAINED ? false : 'probe containment is macOS sandbox-exec only') }, async (t) => {
  const { fx, target, off, servers, shell, verdicts, shellPaths } = await runtimeNetwork(t);
  const settings = (network) => claudeSettings({ dir: fx.main, main: fx.main, wt: join(fx.base, 'wt'), ideas: fx.runDir, open: OPEN_FOLDERS, servers, env: {}, home: fx.home, network });
  const mcpServers = Object.fromEntries(Object.entries(servers).map(([n, { command, args }]) => [n, { type: 'stdio', command, args }]));
  // The operator's own user settings are read, as the hunt reads them (it names no --setting-sources), and here they
  // allow every host, which a strict allowlist alone would still admit.
  const userSettings = { permissions: { allow: ['WebFetch(domain:*)'] }, sandbox: { network: { allowedDomains: ['*', '127.0.0.1', 'localhost'] } } };
  const call = (input, { tool = 'Bash', network = false } = {}) => claudeToolCall({ tool, input, settings: settings(network), mcpServers, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base }, settingSources: 'user', userSettings });
  // The closed shell reaches nothing, whatever the permission mode (this call skips permissions, as yolo would) and
  // whatever the user's settings allow.
  const out = await call({ command: `/bin/sh ${shell}`, description: 'reach' });
  assert.deepEqual(verdicts(out), CLOSED, out);
  assert.deepEqual(shellPaths(off.hits), [], 'nothing reached the undeclared listener'); assert.deepEqual(shellPaths(target.hits), []);
  // The probe server, which Claude starts outside its sandbox, reaches the target through its proxy.
  const probe = JSON.parse(await call({ command: `curl -sf -m 5 '${target.url}probe'` }, { tool: 'mcp__bugbash-probe__probe' }));
  assert.equal(probe.exit, 0, probe.output); assert.match(probe.output, /target-ok/);
  assert.ok(target.hits.includes('/probe'));
  if (CHROME) {
    const page = JSON.parse(await call({ url: '/browser' }, { tool: 'mcp__bugbash-browser__navigate' }));
    assert.equal(page.url, `${target.url}browser`, JSON.stringify(page)); assert.ok(target.hits.includes('/browser'));
  } else t.diagnostic('no Chrome on this machine: the browser server half did not run');
  assert.deepEqual(shellPaths(off.hits), []);
  // The control: the same shell with the seedling's open network reaches the undeclared listener.
  assert.equal(verdicts(await call({ command: `/bin/sh ${shell}`, description: 'reach' }, { network: true })).off, 'reached');
  assert.ok(off.hits.includes('/off'));
});

test('runtime hunter shell reaches no undeclared endpoint: the real Codex sandbox', { skip: NO_CODEX_SANDBOX || (CONTAINED ? false : 'probe containment is macOS sandbox-exec only') }, async (t) => {
  const { fx, target, off, servers, shell, verdicts, shellPaths } = await runtimeNetwork(t);
  // asynchronously: the listeners answer from this process
  const run = async (network) => {
    const args = codexArgs({ main: fx.main, dir: fx.main, ideas: fx.runDir, brief: '', home: fx.home, env: {}, open: OPEN_FOLDERS, network }).slice(0, -1);
    const words = args.flatMap((w, i) => (args[i - 1] === '-c' ? ['-c', w] : []));
    const child = spawn('codex', ['sandbox', ...words, '--', '/bin/sh', shell], { cwd: fx.cwd, env: hermeticEnv({ HOME: fx.home, CODEX_HOME: join(fx.base, 'codex-home') }) });
    let out = '';
    child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
    await once(child, 'close'); clearTimeout(timer);
    return { verdicts: verdicts(out), out };
  };
  const closed = await run(false);
  assert.deepEqual(closed.verdicts, CLOSED, closed.out);
  assert.deepEqual(shellPaths(off.hits), []); assert.deepEqual(shellPaths(target.hits), []);
  // Codex starts MCP servers outside its sandbox: the probe server, as configured for the hunt, reaches the target.
  const { command, args } = servers['bugbash-probe'];
  const probe = await mcpCall(t, command, args, 'probe', { command: `curl -sf -m 5 '${target.url}probe'` });
  assert.equal(probe.exit, 0, probe.output); assert.match(probe.output, /target-ok/);
  assert.ok(target.hits.includes('/probe'));
  // The control: the profile with its network on reaches the undeclared listener.
  assert.equal((await run(true)).verdicts.off, 'reached');
  assert.ok(off.hits.includes('/off'));
});

/** One tools/call to a stdio MCP server, as a harness makes it; the parsed text of its answer. */
async function mcpCall(t, command, args, name, input) {
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'], env: withoutOrbitEnv() });
  t.after(() => { child.stdin.end(); child.kill(); });
  let buffer = '', stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  const answer = new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`no answer from ${name}: ${stderr}`)), 60_000);
    child.stdout.setEncoding('utf8').on('data', (d) => {
      buffer += d;
      const reply = buffer.split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.id === 2);
      if (reply) { clearTimeout(timer); done(reply); }
    });
  });
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: input } })}\n`);
  const { result } = await answer;
  assert.ok(!result.isError, result.content[0].text);
  return JSON.parse(result.content[0].text);
}
