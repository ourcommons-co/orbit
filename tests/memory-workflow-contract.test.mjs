// Static contract for the memory write gate: the plugin's guard, the inbox CLI, /memory-consolidate and
// the swap (docs/MEMORY.md).
//
// Pins the invariants that make the guard + inbox + consolidation loop hold together, so a later edit to
// any one surface cannot silently reopen the "agents append straight into MEMORY.md" path. Reads only
// Orbit's own files; never a live memory directory.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const guard = read('plugin/hooks/memory-index-guard.sh');
const hooks = JSON.parse(read('plugin/hooks/hooks.json')).hooks;
const consolidate = read('plugin/commands/memory-consolidate.md');

test('guard: the only environment names expanded are HOME, CLAUDE_PROJECT_DIR, CLAUDE_PLUGIN_ROOT and PWD (path resolution)', () => {
  const names = new Set([...guard.matchAll(/\$\{?([A-Z_][A-Z0-9_]*)/g)].map((m) => m[1]));
  assert.deepEqual([...names].sort(), ['CLAUDE_PLUGIN_ROOT', 'CLAUDE_PROJECT_DIR', 'HOME', 'PWD']);
});

test('guard: no environment value selects allow versus block', () => {
  // An escape hatch looks like: test an env var, then exit 0. None may exist.
  assert.doesNotMatch(guard, /\[\s*"\$\{?[A-Z_]+[^\]]*\]\s*(&&|\|\|)\s*exit 0/);
  assert.doesNotMatch(guard, /\$\{?[A-Z_]*(SKIP|ALLOW|BYPASS|OVERRIDE|DISABLE)[A-Z_]*/);
  assert.doesNotMatch(guard, /ORBIT_MEMORY_INDEX_EDIT/);
});

test('guard: documents the enforcement boundary and residual bypasses', () => {
  for (const phrase of ['fail-open', 'interpreter program', 'shell variable', 'built at run time', 'script file run by path', 'rsync', 'ln -f', 'git checkout|restore', 'MCP', 'predates this hook', 'NotebookEdit', 'No user-level guard', 'human terminal', 'not a security boundary', 'case-insensitive']) {
    assert.ok(guard.includes(phrase), `guard header should mention "${phrase}"`);
  }
});

test('guard: block message names the topic file, the Write tool, the inbox CLI, who commits and "do not retry"', () => {
  for (const phrase of ['Do not retry', 'topic file', 'with the Write tool', 'memory-inbox-add.mjs', '3. inbox-add commits the topic and its row', 'memory-consolidate']) {
    assert.ok(guard.includes(phrase), `block message should contain "${phrase}"`);
  }
});

test('step 3 of the procedure is inbox-add\'s: the guard header and the script header agree', () => {
  assert.match(guard, /^# {3}3\. inbox-add commits both in the memory repo$/m);
  assert.match(read('plugin/scripts/memory-inbox-add.mjs'), /^\/\/ {3}3\. inbox-add commits both in the memory repo/m);
});

test('guard: executable and registered by the plugin for Edit|Write|MultiEdit and Bash', () => {
  const mode = statSync(join(root, 'plugin/hooks/memory-index-guard.sh')).mode & 0o111;
  assert.ok(mode, 'memory-index-guard.sh must be executable');
  const groups = hooks.PreToolUse;
  const cmd = '"${CLAUDE_PLUGIN_ROOT}/hooks/memory-index-guard.sh"';
  const matchersWithGuard = groups.filter((g) => (g.hooks ?? []).some((h) => h.command === cmd)).map((g) => g.matcher);
  assert.ok(matchersWithGuard.includes('Edit|Write|MultiEdit'), 'registered for Edit|Write|MultiEdit');
  assert.ok(matchersWithGuard.includes('Bash'), 'registered for Bash');
});

test('no code path inserts a row into MEMORY.md; only the inbox CLI writes, and only to the inbox', () => {
  const cli = read('plugin/scripts/memory-inbox-add.mjs');
  assert.doesNotMatch(cli, /['"`]MEMORY\.md['"`]/, 'the CLI never names MEMORY.md as a write target');
  assert.match(cli, /INBOX_FILE/);
  const validator = read('plugin/scripts/memory-row-validator.mjs');
  assert.doesNotMatch(validator, /writeFileSync|appendFileSync/, 'the validator is pure');
  const lint = read('plugin/scripts/memory-index-lint.mjs');
  assert.doesNotMatch(lint, /writeFileSync|appendFileSync|renameSync/, 'the lint never writes');
  assert.match(lint, /from '\.\/memory-row-validator\.mjs'/, 'lint imports the shared validator');
  assert.match(cli, /from '\.\/memory-row-validator\.mjs'/, 'CLI imports the shared validator');
});

test('/memory-consolidate: inbox snapshot hash, abort-before-artefacts, dispositions, three artefacts, limits, stale-safe swap', () => {
  assert.match(consolidate, /cat MEMORY\.inbox\.md 2>\/dev\/null \| shasum -a 256/);
  assert.match(consolidate, /--strict --index-only/, 'the proposal is linted index-only so a full inbox cannot deadlock the drain');
  assert.match(consolidate, /STOP: print the diagnostics and write none of the proposal artefacts/);
  assert.match(consolidate, /exactly once/);
  for (const a of ['MEMORY.proposed.md', '_archive/ARCHIVE.proposed.md', 'MEMORY.proposed.summary.md']) assert.ok(consolidate.includes(a), a);
  assert.match(consolidate, /<= 20 KiB and <= 180 lines/);
  assert.match(consolidate, /no row over 120 UTF-8 bytes/);
  assert.match(consolidate, /Feedback, Procedural, Reference, Episodic, Project/);
  // swap: hash check first, recoverable copies, install, then zero-byte drain
  const hash = consolidate.indexOf('test "$(cat MEMORY.inbox.md 2>/dev/null | shasum -a 256');
  assert.doesNotMatch(consolidate, /git add -A/, 'swap names every path; never -A');
  const keepIndex = consolidate.indexOf('cp MEMORY.md _archive/MEMORY.');
  const keepInbox = consolidate.indexOf('cp MEMORY.inbox.md _archive/MEMORY.inbox.');
  const install = consolidate.indexOf('mv MEMORY.proposed.md MEMORY.md');
  const drain = consolidate.indexOf(': > MEMORY.inbox.md');
  assert.ok(hash > 0 && hash < keepIndex && keepIndex < keepInbox && keepInbox < install && install < drain, 'swap order');
  assert.match(consolidate, /never automated and never performed through a tool call/);
  assert.match(consolidate, /25 or more inbox rows pending/);
  assert.match(consolidate, /26 fails `--strict`/);
  assert.match(consolidate, /never modify `MEMORY\.md`, `MEMORY\.inbox\.md`, any topic file, or the live `_archive\/` contents in place/i);
});

test('the swap is the operator\'s alone (by hand, or Ops MEMORY on their typed confirmation), and memory-swap.mjs is the only code path besides the inbox CLI that writes the index or the inbox', () => {
  assert.match(consolidate, /The swap is the operator's alone: they run the commands above by hand, or Ops MEMORY's swap, which runs the reviewed `orbit memory swap`/);
  assert.match(consolidate, /reads their typed confirmation from the terminal\)\. Never by an agent or a tool call/);
  assert.match(read('docs/OPS-MENU.md'), /^## MEMORY/m, 'the Ops docs describe the MEMORY row');
  const tracked = execFileSync('git', ['ls-files', '-z', '--', 'plugin', 'ops', 'chain', 'lib', 'bin'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const names = /MEMORY\.md|MEMORY\.inbox\.md|INBOX_FILE/;
  // A JavaScript file that names the index or the inbox and writes any file is a writer.
  const writes = /\b(writeFileSync|appendFileSync|renameSync|copyFileSync|truncateSync|unlinkSync|rmSync|createWriteStream|linkSync)\b/;
  const writers = tracked.filter((f) => /\.[cm]?js$/.test(f) && !/\.test\.[cm]?js$/.test(f))
    .filter((f) => { const src = read(f); return names.test(src) && writes.test(src); });
  assert.deepEqual(writers.sort(), ['plugin/scripts/memory-inbox-add.mjs', 'plugin/scripts/memory-swap.mjs'], 'only the inbox CLI and the swap write the index or the inbox');
  // No shell script redirects, moves, copies, tees or empties onto the index or the inbox (comment lines aside;
  // a `>` inside a placeholder such as <slug> is not a redirect).
  const shellWrite = /(^|[\s;|&(])>>?\s*\S*\bMEMORY(\.inbox)?\.md\b|\b(mv|cp|tee|truncate)\s[^\n]*\bMEMORY(\.inbox)?\.md\b/;
  for (const f of tracked.filter((p) => /\.(sh|zsh|bash)$/.test(p))) {
    const code = read(f).split('\n').filter((l) => !/^\s*#/.test(l));
    assert.deepEqual(code.filter((l) => shellWrite.test(l)), [], `${f} writes the index or the inbox`);
  }
  assert.ok(shellWrite.test(': > MEMORY.inbox.md') && shellWrite.test('cp MEMORY.md _archive/x') && !shellWrite.test('add <topic.md> MEMORY.inbox.md'), 'the pattern itself');
});

test('/memory-consolidate: retention uses priority before section order and preserves the signal', () => {
  assert.match(consolidate, /priority before section order/);
  assert.match(consolidate, /high, normal, low/);
  assert.match(consolidate, /untagged rows.*normal/);
  assert.match(consolidate, /high row before a normal row in the same section/);
  assert.match(consolidate, /cap binds, low rows.*first.*archive list/);
  assert.match(consolidate, /Preserve.*priority.*proposed index/);
  assert.match(consolidate, /retention.*not landing speed/);
});

test('wiring: the guard spec runs in the hook suite, and the SessionStart lint and the guard are the plugin\'s', () => {
  assert.match(read('tests/hooks.test.mjs'), /tests\/hooks/);
  const starts = hooks.SessionStart.flatMap((g) => g.hooks.map((h) => h.command));
  assert.ok(starts.includes('"${CLAUDE_PLUGIN_ROOT}/hooks/memory-index-lint.sh"'));
});

// identity-allow: this test reads the command file's swap text and runs no git commit.
// EN-MWYXU6GZ8B8U: the operator approves the staged body they can see, and the hand-run swap moves the same files,
// in the same order, as `orbit memory swap`.
test('/memory-consolidate: reads each staged body, writes the disposition list, and its hand-run swap is the swap\'s steps', async () => {
  const swap = await import('../plugin/scripts/memory-swap.mjs');
  const { DISPOSITIONS_FILE, STAGED_DIR } = await import('../plugin/scripts/memory-row-validator.mjs');
  // the staged-body read
  assert.match(consolidate, /\*\*Read the staged body of every inbox row that has one\.\*\*/);
  assert.ok(consolidate.includes(`\`${STAGED_DIR}/<file>\``), 'names the staged copy');
  assert.match(consolidate, /shasum -a 256 < _staged\/<file> \| cut -d' ' -f1/, 'records the hash of the bytes it read');
  // the disposition list, in the shape the swap parses
  assert.equal(swap.DISPOSITIONS_FILE, DISPOSITIONS_FILE);
  assert.match(consolidate, /\*\*Write exactly four artefacts\*\*/);
  assert.ok(consolidate.includes(`\`${DISPOSITIONS_FILE}\``));
  const block = consolidate.match(/```json\n([\s\S]*?)```/)[1].replace(/^ {3}/gm, '');
  const example = JSON.parse(block.replaceAll(/"<[^"]*>"/g, (m) => (/sha256/.test(m) ? `"${'a'.repeat(64)}"` : /topic/.test(m) ? '"t.md"' : m))
    .replace('"t.md", "disposition": "archived"', '"u.md", "disposition": "archived"'));
  assert.deepEqual([...swap.parseDispositions(JSON.stringify(example)).rows.values()].map((r) => r.disposition), ['placed', 'archived'], 'the example parses');
  for (const d of swap.DISPOSITIONS) assert.ok(consolidate.includes(`\`${d}\``), d);
  // the hand-run block: one line per staged move, at the swap's step, naming the swap's own paths
  const bash = consolidate.match(/```bash\n([\s\S]*?)```/)[1];
  const at = (needle) => { const i = bash.indexOf(needle); assert.ok(i > 0, `hand-run block has ${needle}`); return i; };
  const replaced = swap.replacedBodyPath('<topic>.md', '<YYYY-MM-DD>'), unplaced = swap.unplacedBodyPath('<topic>.md', '<YYYY-MM-DD>');
  const order = [
    at('test "$(cat MEMORY.inbox.md'),                              // check-inbox-hash
    at('test "$(shasum -a 256 < _staged/<topic>.md'),               //   and each staged hash
    at('cp MEMORY.md _archive/MEMORY.<YYYY-MM-DD>.md'),             // archive-index
    at(`cp <topic>.md ${replaced}`),                                //   and each replaced live body
    at('cp MEMORY.inbox.md _archive/MEMORY.inbox.'),                // archive-drained-inbox
    at(`mv _staged/<topic>.md ${unplaced}`),                        //   and each unplaced staged body
    at('mv _staged/<topic>.md <topic>.md'),                         // install-proposal: each placed staged body,
    at('mv MEMORY.proposed.md MEMORY.md'),                          //   then the index
    at('mv _archive/ARCHIVE.proposed.md'),                          // install-archive-list
    at(': > MEMORY.inbox.md'),                                      // empty-inbox
    at(`git add <topic>.md _staged/<topic>.md ${replaced}`),        // git-add
    at(`git add _staged/<topic>.md ${unplaced}`),
    at('git commit -m'),                                            // git-commit
  ];
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'the hand-run lines are in the swap\'s order');
  // the step list, named in the command file in SWAP_STEPS order
  const steps = consolidate.slice(consolidate.indexOf('These lines are `orbit memory swap`\'s steps'));
  const named = swap.SWAP_STEPS.map((step) => steps.search(new RegExp(`\\b${step}\\b`)));
  assert.ok(named.every((i) => i > 0), `every step is named: ${swap.SWAP_STEPS.filter((_, i) => named[i] <= 0)}`);
  assert.deepEqual(named, [...named].sort((a, b) => a - b), 'in SWAP_STEPS order');
  assert.match(consolidate, /`SWAP_STEPS` in the plugin's memory-swap\.mjs/);
  assert.deepEqual([...swap.SWAP_STEPS], ['check-inbox-hash', 'archive-index', 'archive-drained-inbox', 'install-proposal', 'install-archive-list', 'empty-inbox', 'git-add', 'git-commit']);
});
