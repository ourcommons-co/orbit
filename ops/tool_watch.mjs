#!/usr/bin/env node
// tool_watch.mjs: zero-LLM upstream release watcher for tools.json (run by .github/workflows/tool-watch.yml
// or locally with --check). Queries public Homebrew, npm, and GitHub Releases APIs and advances tools.json
// without ever downgrading.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { compareVersions, MANIFEST_FILE, normalizeVersion, validateToolsManifest } from '../lib/tools.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';

export const ORBIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TIMEOUT_MS = 10_000;

/** Upstream JSON endpoint URL for a tool manifest upstream descriptor, or null for local-only tools. */
export function upstreamUrl(upstream) {
  if (!upstream || upstream.kind === 'local-only') return null;
  if (upstream.kind === 'brew-formula') return `https://formulae.brew.sh/api/formula/${encodeURIComponent(upstream.token)}.json`;
  if (upstream.kind === 'brew-cask') return `https://formulae.brew.sh/api/cask/${encodeURIComponent(upstream.token)}.json`;
  if (upstream.kind === 'github-release') return `https://api.github.com/repos/${upstream.repo}/releases/latest`;
  if (upstream.kind === 'npm') return `https://registry.npmjs.org/${encodeURIComponent(upstream.pkg)}/latest`;
  return null;
}

/** Human-readable upstream package/releases URL for PR summaries. */
export function upstreamLink(upstream) {
  if (!upstream || upstream.kind === 'local-only') return null;
  if (upstream.kind === 'brew-formula') return `https://formulae.brew.sh/formula/${encodeURIComponent(upstream.token)}`;
  if (upstream.kind === 'brew-cask') return `https://formulae.brew.sh/cask/${encodeURIComponent(upstream.token)}`;
  if (upstream.kind === 'github-release') return `https://github.com/${upstream.repo}/releases/latest`;
  if (upstream.kind === 'npm') return `https://www.npmjs.com/package/${upstream.pkg}`;
  return null;
}

/** Extract and normalize the upstream version from a JSON API response payload. */
export function parseUpstreamVersion(upstream, payload) {
  if (!upstream || !payload || typeof payload !== 'object') return null;
  if (upstream.kind === 'brew-formula') return normalizeVersion(payload.versions?.stable);
  if (upstream.kind === 'brew-cask') return normalizeVersion(payload.version);
  if (upstream.kind === 'github-release') return normalizeVersion(payload.tag_name || payload.name);
  if (upstream.kind === 'npm') return normalizeVersion(payload.version);
  return null;
}

async function queryOne(tool, { fetchImpl, env }) {
  const url = upstreamUrl(tool.upstream);
  if (!url) return { id: tool.id, tier: tool.tier, status: 'local-only', before: tool.latest ?? null, observed: null };
  const headers = { Accept: 'application/json', 'User-Agent': 'orbit-tool-watch' };
  const token = env.GITHUB_TOKEN || env.GH_TOKEN;
  if (tool.upstream.kind === 'github-release' && token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { id: tool.id, tier: tool.tier, status: 'error', before: tool.latest ?? null, observed: null, error: `HTTP ${res.status} from ${url}` };
    const payload = await res.json();
    const observed = parseUpstreamVersion(tool.upstream, payload);
    if (!observed) return { id: tool.id, tier: tool.tier, status: 'error', before: tool.latest ?? null, observed: null, error: `could not parse version from ${url}` };
    const before = normalizeVersion(tool.latest);
    const newer = !before || (compareVersions(observed, before) ?? 0) > 0;
    return {
      id: tool.id,
      tier: tool.tier,
      status: newer ? 'updated' : 'unchanged',
      before: tool.latest ?? null,
      observed,
      link: upstreamLink(tool.upstream),
    };
  } catch (e) {
    return { id: tool.id, tier: tool.tier, status: 'error', before: tool.latest ?? null, observed: null, error: e.message || String(e) };
  }
}

/** Query every upstream in `manifestPath` and optionally write updated versions back atomically. */
export async function watchTools({
  manifestPath = join(ORBIT, MANIFEST_FILE),
  write = false,
  fetchImpl = globalThis.fetch,
  env = process.env,
  now = Date.now,
} = {}) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const errors = validateToolsManifest(manifest);
  if (errors.length) throw new Error(`invalid manifest: ${errors.join('; ')}`);

  const results = await Promise.all(manifest.tools.map((tool) => queryOne(tool, { fetchImpl, env })));
  const byId = new Map(results.map((r) => [r.id, r]));
  const updates = results.filter((r) => r.status === 'updated');
  const queryErrors = results.filter((r) => r.status === 'error');
  const queried = results.filter((r) => r.status !== 'local-only');

  let wrote = false;
  if (updates.length && write) {
    const next = {
      ...manifest,
      updatedAt: new Date(now()).toISOString().slice(0, 10),
      tools: manifest.tools.map((t) => {
        const r = byId.get(t.id);
        return r?.status === 'updated' ? { ...t, latest: r.observed } : t;
      }),
    };
    writeAtomic(manifestPath, `${JSON.stringify(next, null, 2)}\n`);
    wrote = true;
  }

  return {
    manifestPath,
    checkedAt: new Date(now()).toISOString(),
    queriedCount: queried.length,
    updatedCount: updates.length,
    errorCount: queryErrors.length,
    wrote,
    updates,
    errors: queryErrors,
    results,
  };
}

/** Render a concise Markdown summary suitable for a rolling tool-versions pull request. */
export function renderMarkdown(report) {
  const lines = [
    '## 3rd-Party Tool Version Updates',
    '',
    `Checked ${report.queriedCount} upstream feed(s) at \`${report.checkedAt}\`.`,
    '',
  ];
  const order = ['harness', 'runtime', 'cli', 'gui'];
  const headings = { harness: 'Harnesses', runtime: 'Runtimes', cli: 'CLI Tools', gui: 'GUI' };
  for (const tier of order) {
    const items = report.updates.filter((u) => u.tier === tier);
    if (!items.length) continue;
    lines.push(`### ${headings[tier]}`, '', '| Tool | Previous | Latest | Source |', '|---|---|---|---|');
    for (const u of items) {
      const src = u.link ? `[upstream](${u.link})` : '-';
      lines.push(`| \`${u.id}\` | ${u.before ? `\`${u.before}\`` : '_unset_'} | \`${u.observed}\` | ${src} |`);
    }
    lines.push('');
  }
  if (report.errors.length) {
    lines.push('### Upstream check warnings', '');
    for (const e of report.errors) lines.push(`- \`${e.id}\`: ${e.error}`);
    lines.push('');
  }
  lines.push(
    '---',
    'Merging this PR updates `tools.json` so the next tagged Orbit release surfaces these updates to all Orbit instances via `orbit update` and opt-in `orbit maintain auto-update`. To hold a broken 3rd-party release across instances, add it to that tool\'s `blocked` array in `tools.json`.',
  );
  return `${lines.join('\n')}\n`;
}

const USAGE = 'usage: node ops/tool_watch.mjs [--manifest <path>] [--check] [--write] [--markdown <file>] [--json]';

export async function main(argv = process.argv.slice(2), { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      allowPositionals: false,
      options: {
        manifest: { type: 'string' },
        check: { type: 'boolean' },
        write: { type: 'boolean' },
        markdown: { type: 'string' },
        json: { type: 'boolean' },
      },
    }));
    if (values.check && values.write) throw new Error('--check and --write cannot be combined');
  } catch {
    console.error(USAGE);
    return 64;
  }
  try {
    const report = await watchTools({
      manifestPath: values.manifest ? resolve(values.manifest) : join(ORBIT, MANIFEST_FILE),
      write: Boolean(values.write),
      fetchImpl,
      env,
    });
    if (values.markdown) writeFileSync(resolve(values.markdown), renderMarkdown(report));
    if (values.json) console.log(JSON.stringify(report, null, 2));
    else {
      for (const r of report.results) {
        const detail = r.status === 'updated' ? `${r.before || 'unset'} -> ${r.observed}`
          : r.status === 'error' ? r.error
            : r.status === 'local-only' ? 'local-only (self-updated)'
              : r.observed || r.before || '-';
        console.log(`  ${r.status.padEnd(10)}  ${r.id.padEnd(14)}  ${detail}`);
      }
    }
    if (report.queriedCount > 0 && report.errorCount === report.queriedCount) return 1;
    return values.check && report.updatedCount > 0 ? 2 : 0;
  } catch (e) {
    console.error(`tool_watch: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
