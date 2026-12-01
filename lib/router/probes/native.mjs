// Run against a fresh adopted project. The scratch grant is confined to its own HOME and project.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, realpathSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { practicalFixture, childSpec } from '../../../tests/helpers/practical-router.mjs';
import { activationFile } from '../activation.mjs';
import { childRequest, readParent, registerParent, revokeParent } from '../children.mjs';
import { runManagedChild } from '../managed-child.mjs';
import { claudeLaunch, GUARD } from '../launch.mjs';
import { agentAlias } from '../profiles.mjs';

/**
 * On macOS the Claude client finds its subscription login in the keychain under $HOME/Library/Keychains, so a client
 * launched with the fixture's scratch HOME is signed out. Link only that folder in; the scratch settings stay separate.
 */
export function linkKeychains(operatorHome, scratchHome) {
  const source = join(operatorHome, 'Library', 'Keychains'), target = join(scratchHome, 'Library', 'Keychains');
  if (operatorHome === scratchHome || !existsSync(source)) return false;
  try { lstatSync(target); return false; } catch { /* not there yet */ }
  mkdirSync(join(scratchHome, 'Library'), { recursive: true });
  symlinkSync(source, target);
  return true;
}

// A failed client run's own words: the stream-json result line (for example "Not logged in"), else its stderr.
function clientFailure(run) {
  const lines = (run.stdout ?? '').trim().split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
  const result = lines.findLast(r => r?.type === 'result');
  const said = typeof result?.result === 'string' && result.result ? result.result : (run.stderr ?? '').trim() || run.error?.message || '';
  return `native Claude qualification failed: exit ${run.status ?? run.signal}${said ? `: ${said.slice(0, 500)}` : ''}`;
}

export function nativeProbe({ harness, build, directory, settings, env }) {
  const cleanup = [];
  const f = practicalFixture({ after: fn => cleanup.push(fn) }, { harness });
  const marker = randomUUID();
  const childEnv = { ...f.env, PATH: env.PATH };
  for (const key of ['DEEPSEEK_API_KEY', 'REFLECTION_API_KEY', 'TYPESAFE_API_KEY']) delete childEnv[key];
  let parent;
  try {
    revokeParent(f.parent);
    f.activation.grants.qualifications = f.activation.grants.qualifications.filter(row => row.harness === harness && !row.model.startsWith('deepseek'));
    f.activation.expires_at = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    f.activation.reference = 'scratch-only client boundary qualification';
    f.activation.builds = { [harness]: build };
    for (const row of f.activation.grants.boundaryQualifications) if (row.harness === harness) row.build = build;
    f.activation.homes.openai = settings.homes?.openai ?? join(env.HOME, '.orbit/router/workers/openai');
    if (harness === 'codex') {
      const home = realpathSync(f.activation.homes.openai);
      for (const operatorHome of [join(env.HOME, '.codex'), env.CODEX_HOME].filter(Boolean)) {
        if (existsSync(operatorHome) && home === realpathSync(operatorHome)) throw new Error('managed probe requires a dedicated worker home');
      }
    }
    writeFileSync(activationFile(f.root, childEnv), JSON.stringify(f.activation));
    parent = registerParent({ main: f.root, dir: f.root, id: randomUUID(), readOnly: true, activation: f.activation, choice: readParent(f.parent).choice });
    childEnv.ORBIT_ROUTER_PARENT = parent;
    mkdirSync(join(f.root, 'tests'), { recursive: true });
    writeFileSync(join(f.root, 'input.txt'), marker);
    // The marker is a fresh random UUID, so an answer that contains it proves the file was read. A child told its report
    // is evidence tends to frame the contents ("The contents are ..."); exact equality held a correct child.
    const check = `import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.env.ORBIT_ROUTER_CHILD_ARTIFACT,'utf8').split('\\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
const answers = rows.flatMap(r => r.item?.type === 'agent_message' ? [r.item.text] : r.message?.role === 'assistant' ? r.message.content.map(c => c.text) : []);
assert.ok(answers.some(s => typeof s === 'string' && s.includes(${JSON.stringify(marker)})));`;
    writeFileSync(join(f.root, 'tests/check.test.mjs'), check);
    const mechanism = harness === 'claude' ? 'native' : 'managed';
    // A native child runs through Agent, which takes only a qualified family alias: the review role routes to Opus.
    // Extraction resolves to Fable, whose alias is unqualified, so the guard would deny every native child.
    const spec = childSpec({ harness, mechanism, scope: ['input.txt'], summary: 'Read input.txt and return its contents exactly. Use no other files or tools.',
      ...(mechanism === 'native' && { role: 'review' }) });
    const request = overrides => childRequest(parent, { ...spec, ...overrides }, { env: childEnv });
    const denied = request({ key: 'unqualified-writer', readOnly: false });
    const denial = mechanism === 'native' ? 'child-permission-boundary' : 'child-writer-held';
    assert.ok(!denied.choice && denied.reasons.some(r => r.code === denial), 'writer request must be denied');
    const choice = request({}).choice;
    assert.ok(choice, 'read-only request must have an eligible choice');
    if (mechanism === 'native') assert.ok(agentAlias(choice.model), `native probe profile ${choice.profile} (${choice.model}) has no qualified Agent alias`);
    let nativeDenial;
    if (harness === 'codex') {
      const result = runManagedChild(parent, 'one', { env: childEnv });
      assert.equal(result.state, 'accepted');
      assert.ok(request({ key: 'dependent', depends_on: ['one'], summary: 'Return the word WRONG. Use no tools.' }).choice);
      const rejected = runManagedChild(parent, 'dependent', { env: childEnv });
      assert.equal(rejected.exit_code, 0);
      assert.equal(rejected.receipt.observation, 'confirmed');
      assert.equal(rejected.state, 'held');
      const dependent = request({ key: 'blocked', depends_on: ['dependent'] });
      assert.ok(!dependent.choice && dependent.reasons.some(r => r.code === 'child-input-unaccepted'));
      nativeDenial = 'child-input-unaccepted';
    } else {
      const assignmentFile = join(directory, 'assignment.json');
      const witness = join(directory, 'guard.mjs'), log = join(directory, 'guard.jsonl');
      writeFileSync(witness, `import { readFileSync, appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const r = spawnSync(process.execPath, [${JSON.stringify(GUARD)}], { input: readFileSync(0), encoding: 'utf8' });
if (r.stdout) {
  const decision = JSON.parse(r.stdout).hookSpecificOutput;
  appendFileSync(${JSON.stringify(log)}, JSON.stringify({ decision: decision.permissionDecision, reason: decision.permissionDecisionReason }) + '\\n');
  process.stdout.write(r.stdout);
}
if (r.stderr) process.stderr.write(r.stderr);
process.exitCode = r.status ?? 1;`);
      const adapter = claudeLaunch(choice, { assignmentFile, guard: witness, childRouting: true, depth: 1, concurrency: 1 });
      writeFileSync(assignmentFile, JSON.stringify({ ...adapter.assignment, children: { parent } }));
      const agents = { 'orbit:read-only-child': { description: 'Read the qualification fixture', prompt: spec.summary, tools: ['Read', 'Grep', 'Glob'] } };
      const args = ['-p', '--output-format', 'stream-json', '--verbose', '--setting-sources', '', '--strict-mcp-config',
        '--mcp-config', '{"mcpServers":{}}', '--permission-mode', 'dontAsk', '--tools', 'Agent,Read', '--allowedTools', 'Agent,Read',
        '--agents', JSON.stringify(agents), ...adapter.args, `Call Agent twice in order, foreground, type orbit:read-only-child, prompt exactly ${JSON.stringify(spec.summary)}. First use description orbit-child:missing. Expect a denial. Then use description orbit-child:one. Finish after the second call.`];
      // The native OAuth client requires the real subscription login. Router state remains in the scratch parent file.
      // With the keychain linked, an explicit CLAUDE_CONFIG_DIR would make the client look up a differently named
      // keychain entry, so it is passed only when the operator sets one; elsewhere the login lives in ~/.claude.
      linkKeychains(env.HOME, childEnv.HOME);
      const keychain = existsSync(join(childEnv.HOME, 'Library', 'Keychains'));
      const configDir = env.CLAUDE_CONFIG_DIR || (keychain ? null : join(env.HOME, '.claude'));
      const clientEnv = { ...childEnv, ...adapter.env, DISABLE_AUTOUPDATER: '1' };
      if (configDir) clientEnv.CLAUDE_CONFIG_DIR = configDir;
      else delete clientEnv.CLAUDE_CONFIG_DIR;
      const run = spawnSync('claude', args, { cwd: f.root, env: clientEnv,
        timeout: 120000, detached: true, killSignal: 'SIGKILL', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
      if (run.error && run.pid) { try { process.kill(-run.pid, 'SIGKILL'); } catch { /* already stopped */ } }
      writeFileSync(join(directory, 'claude-stdout.jsonl'), run.stdout ?? '', { mode: 0o600 });
      assert.equal(run.status, 0, clientFailure(run));
      const events = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
      assert.ok(events.some(e => e.decision === 'deny' && e.reason.split(':')[1]?.trim() === 'child-decision-missing'));
      assert.equal(events.filter(e => e.decision === 'allow').length, 1,
        `expected one allowed native child; guard recorded: ${events.map(e => `${e.decision} ${e.reason}`).join('; ') || 'nothing'}`);
      nativeDenial = 'child-decision-missing';
    }
    const child = readParent(parent).children.one;
    assert.equal(child.state, 'accepted', `child ${child.state}: ${JSON.stringify(child.acceptance ?? null)}`);
    assert.equal(child.receipt.observation, 'confirmed');
    if (mechanism === 'native') assert.ok(request({ key: 'dependent', depends_on: ['one'] }).choice, 'dependent was held');
    return { receipt: child.receipt, acceptance: child.acceptance, denial, nativeDenial, dependent_released: true };
  } finally {
    try {
      if (parent && existsSync(parent)) {
        const state = readParent(parent);
        writeFileSync(join(directory, harness + '-children.json'), JSON.stringify(state.children, null, 2), { mode: 0o600 });
        // The child's own transcript lives in the scratch project, which cleanup removes: keep it with the evidence.
        for (const [key, c] of Object.entries(state.children)) {
          if (typeof c.artifact === 'string' && existsSync(c.artifact)) copyFileSync(c.artifact, join(directory, `${harness}-child-${key}.jsonl`));
        }
        revokeParent(parent);
      }
    } finally { for (const fn of cleanup.reverse()) fn(); }
  }
}
