// Hermetic tests for ops/tool_watch.mjs and .github/workflows/tool-watch.yml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseUpstreamVersion, renderMarkdown, upstreamUrl, watchTools } from '../ops/tool_watch.mjs';

const ROOT = resolve(import.meta.dirname, '..');

test('upstreamUrl and parseUpstreamVersion handle all upstream kinds', () => {
  assert.equal(upstreamUrl({ kind: 'brew-formula', token: 'node' }), 'https://formulae.brew.sh/api/formula/node.json');
  assert.equal(upstreamUrl({ kind: 'brew-cask', token: 'claude-code' }), 'https://formulae.brew.sh/api/cask/claude-code.json');
  assert.equal(upstreamUrl({ kind: 'github-release', repo: 'supabase/cli' }), 'https://api.github.com/repos/supabase/cli/releases/latest');
  assert.equal(upstreamUrl({ kind: 'npm', pkg: '@upstash/context7-mcp' }), 'https://registry.npmjs.org/%40upstash%2Fcontext7-mcp/latest');
  assert.equal(upstreamUrl({ kind: 'local-only' }), null);

  assert.equal(parseUpstreamVersion({ kind: 'brew-formula' }, { versions: { stable: '24.1.0_1' } }), '24.1.0');
  assert.equal(parseUpstreamVersion({ kind: 'brew-cask' }, { version: '1.4.0,9999' }), '1.4.0');
  assert.equal(parseUpstreamVersion({ kind: 'github-release' }, { tag_name: 'v2.21.3' }), '2.21.3');
  assert.equal(parseUpstreamVersion({ kind: 'npm' }, { version: '4.2.0' }), '4.2.0');
});

test('watchTools advances newer versions, never downgrades, tolerates partial errors, and writes atomically', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-tool-watch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const manifestPath = join(dir, 'tools.json');
  const initial = {
    version: 1,
    updatedAt: '2026-11-01',
    tools: [
      {
        id: 'codex',
        tier: 'harness',
        command: 'codex',
        sources: [{ kind: 'brew-cask', name: 'codex' }],
        upstream: { kind: 'brew-cask', token: 'codex' },
        latest: '0.171.0',
        blocked: [],
      },
      {
        id: 'supabase',
        tier: 'cli',
        command: 'supabase',
        sources: [{ kind: 'brew-formula', name: 'supabase/tap/supabase' }],
        upstream: { kind: 'github-release', repo: 'supabase/cli' },
        latest: '2.25.0',
        blocked: [],
      },
      {
        id: 'ccusage',
        tier: 'cli',
        command: 'ccusage',
        sources: [{ kind: 'npm-global', name: 'ccusage' }],
        upstream: { kind: 'npm', pkg: 'ccusage' },
        latest: null,
        blocked: [],
      },
      {
        id: 'gh',
        tier: 'cli',
        command: 'gh',
        sources: [{ kind: 'brew-formula', name: 'gh' }],
        upstream: { kind: 'brew-formula', token: 'gh' },
        latest: '2.60.0',
        blocked: [],
      },
      {
        id: 'agy',
        tier: 'harness',
        command: 'agy',
        optional: true,
        sources: [{ kind: 'self-update', command: 'agy', args: ['update'] }],
        upstream: { kind: 'local-only' },
        latest: null,
        blocked: [],
      },
    ],
  };
  writeFileSync(manifestPath, `${JSON.stringify(initial, null, 2)}\n`);

  const mockFetch = async (url) => {
    if (url.includes('/cask/codex.json')) return { ok: true, json: async () => ({ version: '0.172.0' }) };
    // Older version than tools.json -> must NOT downgrade!
    if (url.includes('supabase/cli/releases/latest')) return { ok: true, json: async () => ({ tag_name: 'v2.24.0' }) };
    if (url.includes('registry.npmjs.org/ccusage/latest')) return { ok: true, json: async () => ({ version: '20.1.0' }) };
    if (url.includes('/formula/gh.json')) return { ok: false, status: 503 };
    throw new Error(`unexpected URL ${url}`);
  };

  // Dry run (--check) writes nothing.
  const preview = await watchTools({ manifestPath, write: false, fetchImpl: mockFetch, env: {}, now: () => Date.parse('2026-11-30T12:00:00Z') });
  assert.equal(preview.wrote, false);
  assert.equal(preview.updatedCount, 2);
  assert.equal(preview.errorCount, 1);
  assert.equal(JSON.parse(readFileSync(manifestPath, 'utf8')).updatedAt, '2026-11-01');

  // Write mode updates codex & ccusage, keeps supabase at 2.25.0, reports gh warning.
  const applied = await watchTools({ manifestPath, write: true, fetchImpl: mockFetch, env: {}, now: () => Date.parse('2026-11-30T12:00:00Z') });
  assert.equal(applied.wrote, true);
  const next = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.equal(next.updatedAt, '2026-11-30');
  assert.equal(next.tools.find((x) => x.id === 'codex').latest, '0.172.0');
  assert.equal(next.tools.find((x) => x.id === 'supabase').latest, '2.25.0');
  assert.equal(next.tools.find((x) => x.id === 'ccusage').latest, '20.1.0');

  const md = renderMarkdown(applied);
  assert.match(md, /### Harnesses/);
  assert.match(md, /`codex`.*`0\.171\.0`.*`0\.172\.0`/);
  assert.match(md, /### CLI Tools/);
  assert.match(md, /`ccusage`.*_unset_.*`20\.1\.0`/);
  assert.match(md, /HTTP 503/);
});

test('.github/workflows/tool-watch.yml schedules zero-LLM rolling PR updates on ubuntu-latest', () => {
  const yml = readFileSync(join(ROOT, '.github/workflows/tool-watch.yml'), 'utf8');
  assert.match(yml, /runs-on:\s*ubuntu-latest/);
  assert.match(yml, /cron:\s*'/);
  assert.match(yml, /ops\/tool_watch\.mjs\s+--write/);
  assert.match(yml, /chore\/tool-versions/);
  assert.match(yml, /gh pr edit/);
  assert.match(yml, /gh pr create/);
});
