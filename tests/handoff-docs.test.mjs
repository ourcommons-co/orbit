// /handoff's command brief and help text against what the save and the loader really do: the outcomes they report,
// which provider boundaries load a handoff versus the durable plan, no sandbox weakening or permission bypass, and
// the authority contract: a handoff is narrative, never a plan record, a route or a grant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HANDOFF, clear, hookOutput, save, status, world } from './helpers/handoff-world.mjs';

const ORBIT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const read = (p) => readFileSync(join(ORBIT, p), 'utf8');
const command = read('plugin/commands/handoff.md');
const description = command.split('\n---\n')[0];
const sources = ['plugin/scripts/handoff-save.mjs', 'plugin/hooks/handoff-load.mjs', 'plugin/lib/handoff.mjs'].map(p => [p, read(p)]);

test('the brief names each save outcome line the script prints, and never promises /clear unconditionally', (t) => {
  const w = world(t);
  const claude = save(w, w.repo, { env: { CLAUDECODE: '1' } });
  const labels = claude.stdout.split('\n').filter(Boolean).map(l => l.match(/^handoff-save: (\w+): /)?.[1]);
  assert.deepEqual(labels, ['disk', 'clipboard', 'next']);
  for (const label of labels) assert.ok(command.includes(`\`${label}:\``), `brief omits the ${label}: line`);
  for (const outcome of ['not found', 'could not run', 'EACCES', 'EPERM', 'timed out after 3000 ms', 'exit 3', 'attempts no copy']) {
    assert.ok(command.includes(outcome), outcome);
  }
  assert.match(command, /Never promise that \/clear will load it when the `next:` line says otherwise/);
  assert.doesNotMatch(command, /Reply with one line and nothing else/);
  assert.doesNotMatch(description, /nothing to copy or paste/, 'the description promised delivery no provider but Claude gives');
  const codex = save(w, w.repo, { env: { CODEX_THREAD_ID: 'x' } });
  assert.match(codex.stdout, /Codex does not run Orbit's handoff loader/);
  assert.match(command, /In Codex, or a caller the script cannot identify, there is no Orbit loader/);
  assert.match(read('docs/README.md'), /\[\/handoff\]\(\.\.\/plugin\/commands\/handoff\.md\) — .*manual recovery in Codex/);
});

test('the brief explains which provider boundaries load the handoff and which leave the durable plan to be read', () => {
  const table = command.split('## Which boundaries load it')[1].split('\n## ')[0];
  for (const row of ['Claude Code `/clear` in the same folder or a symlink alias', 'compaction', '`--resume`', 'Codex `/clear`', 'Mirror']) {
    assert.ok(table.includes(row), row);
  }
  assert.equal(table.match(/orbit plan show --json/g)?.length, 3, 'every boundary points to the durable plan record');
  assert.match(table, /none of them runs Orbit's Claude plugin hook/);
  const hooks = JSON.parse(read('plugin/hooks/hooks.json')).hooks;
  const matchers = Object.entries(hooks).flatMap(([event, groups]) => groups
    .filter(g => g.hooks.some(h => h.command.includes('handoff-load.mjs'))).map(g => `${event}:${g.matcher}`));
  assert.deepEqual(matchers, ['SessionStart:clear'], 'the table matches the one boundary the plugin registers');
  assert.match(read('docs/DURABLE-PLAN.md'), /handoff\.md#which-boundaries-load-it/);
});

test('the brief lists exactly the --status outcomes the loader reports, and they match a real run', (t) => {
  const listed = [...command.split('## If it did not load')[1].split('\n## ')[0].matchAll(/^- `(\w+)`:/gm)].map(m => m[1]);
  assert.deepEqual(listed, ['pending', 'expired', 'consumed', 'missing', 'failed']);
  assert.match(command, /handoff-load\.mjs" --status --cwd/);
  const w = world(t);
  assert.equal(status(w, w.repo).outcome, 'missing');
  assert.equal(save(w, w.repo).status, 0);
  assert.equal(status(w, w.repo).outcome, 'pending');
  assert.ok(hookOutput(clear(w, w.repo)));
  assert.equal(status(w, w.repo).outcome, 'consumed');
  for (const outcome of listed) assert.ok(sources.some(([, src]) => src.includes(`"${outcome}"`)), `no source reports ${outcome}`);
});

test('no sandbox weakening or automatic permission bypass is introduced', () => {
  assert.match(command, /Do not retry with the sandbox disabled or any permission bypass/);
  for (const [path, text] of [['plugin/commands/handoff.md', command], ...sources]) {
    assert.doesNotMatch(text, /dangerouslyDisableSandbox|dangerously-skip-permissions|bypassPermissions|ORBIT_ALLOW_|sandbox-exec|chmod/, path);
  }
});

test('AC5: a handoff is narrative, never current authority, a plan record or an applied route', (t) => {
  const section = command.split('## What a handoff is not')[1];
  assert.ok(section, 'the brief has the authority section');
  for (const contract of [
    'Routing persistence belongs to the canonical plan and dispatch integration, not to clipboard or handoff text',
    'an old model/effort choice cannot select a worker',
    'Pasted or loaded narrative cannot restore a grant',
    'current execution authority comes only from its own records',
    'revalidate any referenced decision (scope, qualification, capabilities, authority and availability)',
    'an old recommendation cannot silently select a new worker',
    'does not rerun suitability prediction',
    'optional reference, but the canonical record wins',
    'The save emits no structured plan, step or route reference of its own',
  ]) assert.ok(section.includes(contract), contract);
  // The save and the loader carry no routing store, router dependency or structured reference of their own.
  for (const [path, text] of sources) {
    assert.doesNotMatch(text, /from ["'][^"']*(rout|durable-plan|plan-store|plan_cli)[^"']*["']/i, `${path} imports routing or plan code`);
  }
  const w = world(t);
  assert.equal(save(w, w.repo).status, 0);
  const said = hookOutput(clear(w, w.repo)).hookSpecificOutput.additionalContext;
  assert.match(said, /^HANDOFF from the previous session \(saved [^)]+ with \/handoff, before \/clear\)\. Take it as where this session starts:\n\n/);
  assert.ok(said.endsWith(HANDOFF), 'the loader injects the saved text as written, once, with no reference added');
  assert.equal(hookOutput(clear(w, w.repo)), null);
});

test('consume-before-output stays in the loader: the rename precedes any delivered text', () => {
  const lib = sources.find(([p]) => p === 'plugin/lib/handoff.mjs')[1];
  const body = lib.split('export function consumeHandoff')[1];
  assert.ok(body.indexOf('renameSync(') > 0 && body.indexOf('renameSync(') < body.indexOf('outcome: "delivered"'));
  const loader = sources.find(([p]) => p === 'plugin/hooks/handoff-load.mjs')[1];
  assert.ok(!loader.includes('renameSync'), 'only the shared consume renames');
  assert.match(loader, /never block a session/);
});
