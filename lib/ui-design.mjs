// ui-design.mjs: Refero and Claude Design in Orbit's UI flows (docs/UI-DESIGN.md). The pure half: what makes a
// session UI-scoped, each tool's state read from the clients' own inventories, the handoff record a design session
// works to, the UI section the briefs share, the one research server a UI brainstorm gains, and the operator smoke.
// ops/ui_design.mjs is the command line over it (`orbit ui-design`); ops/brainstorm.mjs, ops/brainstorm_brief.mjs,
// ops/task_brief.mjs and lib/design-map-brief.mjs call it.
//
// Verified surfaces (2026-10-26; recheck on a client upgrade, docs/UI-DESIGN.md names the versions):
//   Refero: the official package (github.com/referodesign/refero_skill, plugin `refero`, marketplace
//     `referodesign/refero_skill`) bundles the refero-design skill and one read-only MCP connection, http at
//     https://api.refero.design/mcp, signed in with OAuth in the client; live research needs a paid plan. On this
//     machine the plugin also arrives as a claude.ai synced plugin, whose server exposes only its two authenticate
//     tools until the operator signs in.
//   Claude Design: a Claude artifact. In Claude Code, `/design` (artboards on a canvas, Claude Code 2.1.265 or
//     later, an account where the Design template is available) and `/design-sync` (a repository's React design
//     system, uploaded to the standalone site, which closes on 2026-12-14). Exports: PNG and PDF per artboard, and
//     the artifact's HTML or zip archive from claude.ai. There is no Claude Design MCP server or API, and nothing
//     here invents one: Codex consumes an export.
// Nothing in this file reads, stores or prints a token: the clients own sign-in, and every text that comes back from
// a client is redacted before it reaches a report.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { parse as parseYaml, stringify as yaml } from 'yaml';
import { DEFAULT_UI_DESIGN, uiDesignConfig } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
export { DEFAULT_UI_DESIGN, uiDesignConfig } from '../plugin/lib/config.mjs';

export const UI_TAGS = DEFAULT_UI_DESIGN.tags;
export const DEFAULT_HANDOFFS = DEFAULT_UI_DESIGN.handoffs;
export const STATES = Object.freeze(['ready', 'installed', 'auth-required', 'unavailable', 'error']);
export const EVIDENCE_HEADING = '## UI design evidence';
export const HANDOFF_FILE = 'HANDOFF.md';

export const REFERO = Object.freeze({
  name: 'refero',
  url: 'https://api.refero.design/mcp',
  host: 'api.refero.design',
  skill: 'refero-design',
  plugin: 'refero',
  marketplace: 'referodesign/refero_skill',
  docs: 'https://doc.refero.design/mcp/getting-started',
  tools: Object.freeze(['refero_search_styles', 'refero_get_style', 'refero_search_screens', 'refero_get_screen', 'refero_get_similar_screens', 'refero_get_screen_image', 'refero_search_flows', 'refero_get_flow']),
  install: Object.freeze({
    claude: ['/plugin marketplace add referodesign/refero_skill', '/plugin install refero@refero'],
    codex: ['codex plugin marketplace add referodesign/refero_skill', 'codex plugin add refero@refero'],
  }),
  login: Object.freeze({ claude: 'claude mcp login refero', codex: 'codex mcp login refero' }),
});

export const CLAUDE_DESIGN = Object.freeze({
  commands: Object.freeze(['/design', '/design-sync']),
  minVersion: '2.1.265',
  standaloneCloses: '2026-12-14',
  exports: Object.freeze(['PNG', 'PDF', 'HTML', 'zip']),
});

// The map entries the research named for each stage (docs/research/design-map-ui-spec-coverage.md): to inspect,
// never prescriptions, and the cross-domain query that finds their neighbours.
export const MAP_UI = Object.freeze({
  query: 'user interface states usability accessible semantic html prototype',
  entries: Object.freeze([
    ['AAEG-16-THREE_UX_SURFACES', 'interfaces-and-apis; brainstorming'],
    ['AAPW-04A-SEMANTIC_ACCESSIBLE_HTML_PROMPTING', 'interfaces-and-apis; implementation and checks: its mockup exception is practitioner guidance, not permission to waive accessibility requirements'],
    ['SDAE-05-GIVEN_WHEN_THEN_CRITERIA', 'testing-and-verification; the acceptance examples'],
  ]),
});

const SMOKE_RESULTS = Object.freeze({
  'refero-research': ['query', 'ids'],
  'design-artifact': ['artifact', 'revision', 'export'],
  'rendered-comparison': ['viewports', 'screenshots', 'mismatches'],
  'a11y-functional': ['a11y.tool', 'a11y.findings', 'functional.tests', 'functional.exit'],
});
const SMOKE_STATUSES = Object.freeze(['pending', 'done', 'auth-required', 'missing-entitlement', 'unavailable', 'error']);

// ── secrets ──

const SECRET_SHAPES = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/,   // a JWT
  /\bsbp_[a-f0-9]{40}\b/,
  /\bsk-[A-Za-z0-9_-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:access_token|refresh_token|api[_-]?key|client_secret)\s*[=:]\s*["']?[A-Za-z0-9._~+/=-]{8,}/i,
];

/** Whether text carries something shaped like a credential (a bearer token, a JWT, a provider key, a private key). */
export const looksLikeSecret = (text) => SECRET_SHAPES.some((re) => re.test(String(text)));

/** text with every credential shape replaced, so a client's output can be quoted in a report. */
export function redact(text) {
  let out = String(text);
  for (const re of SECRET_SHAPES) out = out.replace(new RegExp(re.source, `${re.flags}g`), '<redacted>');
  return out;
}

// ── scope ──

/** A topic that carries the UI tag: a `#ui` word, or a `ui:` prefix. A keyword in prose never counts. */
export const uiTopic = (topic) => typeof topic === 'string' && (/(^|\s)#ui\b/i.test(topic) || /^\s*ui\s*:/i.test(topic));

/**
 * Whether a session is UI-scoped, and by what: an explicit task tag (uiDesign.tags, default `ui`), a topic tag, or
 * a flag the operator passed. Nothing is inferred from a title or a summary: a session that is not UI-scoped must
 * get no tool call and no login prompt. { ui, by: 'tag' | 'topic' | 'flag' | null }.
 */
export function uiScope({ task = null, topic = null, flag = false, config } = {}) {
  const cfg = uiDesignConfig(config);
  if (!cfg.enabled) return { ui: false, by: null };
  if (flag) return { ui: true, by: 'flag' };
  const tags = Array.isArray(task?.tags) ? task.tags.filter((t) => typeof t === 'string').map((t) => t.toLowerCase()) : [];
  if (tags.some((t) => cfg.tags.includes(t))) return { ui: true, by: 'tag' };
  if (uiTopic(topic)) return { ui: true, by: 'topic' };
  return { ui: false, by: null };
}

// ── the clients' inventories ──

/** The state of server `name` in `claude mcp list`'s text (Claude Code 2.1.310), or null when it lists no such server. */
export function classifyClaudeMcpList(text, name = REFERO.name) {
  const line = String(text).split('\n').find((l) => l.startsWith(`${name}:`));
  if (!line) return null;
  if (/needs authentication|not authenticated|sign in/i.test(line)) return 'auth-required';
  if (/✔|\bconnected\b/i.test(line) && !/not connected|disconnected/i.test(line)) return 'ready';
  if (/✘|failed|error|disconnected|not connected/i.test(line)) return 'error';
  return 'installed';
}

const officialHost = (url) => { try { const u = new URL(url); return u.hostname === REFERO.host; } catch { return false; } };

/** The state of server `name` in `codex mcp list --json` (codex-cli 0.163.0), or null when it lists no such server. */
export function classifyCodexMcpList(json, name = REFERO.name) {
  let list;
  try { list = typeof json === 'string' ? JSON.parse(json) : json; } catch { return 'error'; }
  if (!Array.isArray(list)) return 'error';
  const s = list.find((e) => e?.name === name);
  if (!s) return null;
  if (s.enabled === false) return 'unavailable';
  if (name === REFERO.name && !(s.transport?.type === 'streamable_http' && officialHost(s.transport?.url))) return 'error';
  switch (s.auth_status) {
    case 'o_auth': case 'bearer_token': return 'ready';
    case 'not_logged_in': return 'auth-required';
    default: return 'installed';
  }
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const listDirs = (dir) => { try { return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dir, e.name)); } catch { return []; } };

/** Whether Claude Code has the Refero plugin: from a marketplace (installed_plugins.json) or synced from claude.ai. */
export function claudePlugin({ home = homedir() } = {}) {
  const plugins = join(home, '.claude', 'plugins');
  const installed = readJson(join(plugins, 'installed_plugins.json'))?.plugins ?? {};
  const key = Object.keys(installed).find((k) => k.startsWith(`${REFERO.plugin}@`));
  if (key) return { installed: true, source: 'marketplace', path: installed[key]?.[0]?.installPath ?? null };
  for (const install of listDirs(join(plugins, 'synced'))) {
    for (const dir of listDirs(install)) {
      if (readJson(join(dir, '.claude-plugin', 'plugin.json'))?.name === REFERO.plugin) return { installed: true, source: 'synced', path: dir };
    }
  }
  return { installed: false, source: null, path: null };
}

/** Whether Codex has the Refero plugin: enabled in config.toml, or present in its plugin cache. */
export function codexPlugin({ codexHome = join(homedir(), '.codex') } = {}) {
  let toml = '';
  try { toml = readFileSync(join(codexHome, 'config.toml'), 'utf8'); } catch { /* no config */ }
  const block = toml.match(new RegExp(`^\\[plugins\\."${REFERO.plugin}@[^"]*"\\]\\s*\\n([^[]*)`, 'm'));
  if (block && /^\s*enabled\s*=\s*true/m.test(block[1])) return { installed: true, source: 'config' };
  if (block) return { installed: false, source: 'config' };
  for (const market of listDirs(join(codexHome, 'plugins', 'cache'))) {
    if (existsSync(join(market, REFERO.plugin))) return { installed: true, source: 'cache' };
  }
  return { installed: false, source: null };
}

/** v is at least min, both dotted numbers. */
export function versionAtLeast(v, min) {
  const a = String(v).match(/\d+(?:\.\d+)*/)?.[0].split('.').map(Number), b = min.split('.').map(Number);
  if (!a) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return true;
}

const firstLine = (text) => redact(String(text ?? '').split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 200);

const defaultRun = (env) => (tool, args) => {
  const r = spawnSync(tool, args, { env, encoding: 'utf8', timeout: 60_000 });
  return { status: r.error ? -1 : r.status, stdout: r.stdout ?? '', stderr: r.error ? r.error.message : (r.stderr ?? '') };
};

const usable = (state) => state === 'ready' || state === 'installed';

/**
 * Each tool's state for a UI-scoped session, read from the client's own inventory (never from a token): the
 * refero-design skill (plugin installed?), the Refero MCP connection (`claude mcp list`, `codex mcp list --json`)
 * and Claude Design (`/design` on a Claude Code at or above its documented floor, in an attended session; nothing
 * on Codex, which consumes an export). A headless session gets auth-required with `retry: false`: it hands the one
 * interactive sign-in to the operator and never starts one. `run(tool, args)` is the process boundary the tests stub.
 */
export function preflight({ provider, home = homedir(), env = process.env, codexHome = env.CODEX_HOME || join(home, '.codex'), headless = env.ORBIT_HEADLESS === '1', run = defaultRun(env), now = new Date() } = {}) {
  if (!['claude', 'codex'].includes(provider)) throw new Error(`provider must be claude or codex, not ${provider}`);
  const tools = {};
  const login = REFERO.login[provider];
  const loginHow = provider === 'claude' ? `\`${login}\` in a shell, or /mcp in the tab` : `\`${login}\``;
  const authDetail = headless
    ? `sign-in is needed and this session is headless: the operator signs in once (${loginHow}); this session records auth-required, leaves the live research pending and does not retry a browser sign-in`
    : `sign in once (${loginHow}); the client keeps and refreshes the token, this preflight never reads it`;
  const authRequired = () => ({ state: 'auth-required', detail: authDetail, login, ...(headless ? { retry: false } : {}) });

  if (provider === 'claude') {
    const plugin = claudePlugin({ home });
    tools['refero-skill'] = plugin.installed
      ? { state: 'installed', detail: `the ${REFERO.skill} skill is installed (${plugin.source} plugin); load it with the Skill tool for UI work` }
      : { state: 'unavailable', detail: `the Refero plugin is not installed: in Claude Code run ${REFERO.install.claude.map((c) => `\`${c}\``).join(' then ')} (${REFERO.marketplace}); the bundled craft references and the live research both come with it` };
    const list = run('claude', ['mcp', 'list']);
    if (list.status !== 0) tools['refero-mcp'] = { state: 'error', detail: `claude mcp list failed: ${firstLine(list.stderr || list.stdout) || `exit ${list.status}`}` };
    else {
      const state = classifyClaudeMcpList(list.stdout);
      if (state === 'ready') tools['refero-mcp'] = { state, detail: `connected to ${REFERO.url}; entitlement (a paid Refero plan) shows on the first search, not here` };
      else if (state === 'auth-required') tools['refero-mcp'] = authRequired();
      else if (state === 'error') tools['refero-mcp'] = { state, detail: `claude mcp list reports the refero server failed to connect; check the client, then \`${login}\`` };
      else if (state === 'installed') tools['refero-mcp'] = { state, detail: 'claude mcp list shows the refero server without a connection verdict; the session shows its state at start' };
      else if (plugin.installed) tools['refero-mcp'] = { state: 'installed', detail: `the plugin's server connects at session start (plugin:${REFERO.plugin}:${REFERO.name}); until sign-in it exposes only its authenticate tools, so sign in once from the tab (/mcp) or with \`${login}\`; headless, record auth-required and move on` };
      else tools['refero-mcp'] = { state: 'unavailable', detail: `no Refero server: install the plugin (above), or register the official endpoint with \`claude mcp add --transport http refero ${REFERO.url}\` and sign in with \`${login}\`` };
    }
    const version = run('claude', ['--version']);
    const v = version.status === 0 ? version.stdout.match(/\d+\.\d+\.\d+/)?.[0] : null;
    if (!v) tools['claude-design'] = { state: 'error', detail: `claude --version failed: ${firstLine(version.stderr || version.stdout) || `exit ${version.status}`}` };
    else if (!versionAtLeast(v, CLAUDE_DESIGN.minVersion)) tools['claude-design'] = { state: 'unavailable', detail: `/design needs Claude Code ${CLAUDE_DESIGN.minVersion} or later; this is ${v}` };
    else if (headless) tools['claude-design'] = { state: 'unavailable', detail: `/design needs an operator-attended interactive session (this one is headless): the design artifact stays pending until one makes it; implement against an existing selected export if the handoff record has one` };
    else tools['claude-design'] = { state: 'installed', detail: `/design and /design-sync are built-in skills of Claude Code ${v}: run /design in the tab; it needs a session where artifacts are available and an account with the Design template (/design consent when asked). The session confirms, this preflight cannot. The standalone site /design-sync uploads to closes on ${CLAUDE_DESIGN.standaloneCloses}` };
  } else {
    const plugin = codexPlugin({ codexHome });
    tools['refero-skill'] = plugin.installed
      ? { state: 'installed', detail: `the ${REFERO.skill} skill is installed (Codex plugin, ${plugin.source}); use it for UI work` }
      : { state: 'unavailable', detail: `the Refero plugin is not installed: run ${REFERO.install.codex.map((c) => `\`${c}\``).join(' then ')} (${REFERO.marketplace}) and restart Codex` };
    const list = run('codex', ['mcp', 'list', '--json']);
    if (list.status !== 0) tools['refero-mcp'] = { state: 'error', detail: `codex mcp list failed: ${firstLine(list.stderr || list.stdout) || `exit ${list.status}`}` };
    else {
      const state = classifyCodexMcpList(list.stdout);
      if (state === 'ready') tools['refero-mcp'] = { state, detail: `signed in to ${REFERO.url}; entitlement (a paid Refero plan) shows on the first search, not here` };
      else if (state === 'auth-required') tools['refero-mcp'] = authRequired();
      else if (state === 'error') tools['refero-mcp'] = { state, detail: `codex mcp list has a refero server that is not the official endpoint (${REFERO.url}), or no readable inventory; it is not used` };
      else if (state === 'unavailable') tools['refero-mcp'] = { state, detail: 'the refero server is disabled in the Codex config; enable the plugin to use it' };
      else if (state === 'installed') tools['refero-mcp'] = { state, detail: 'codex mcp list shows the refero server without an OAuth verdict; the session shows its state at start' };
      else if (plugin.installed) tools['refero-mcp'] = { state: 'installed', detail: 'the plugin is installed and its server is not in codex mcp list yet (restart Codex after installing); the session shows its state at start' };
      else tools['refero-mcp'] = { state: 'unavailable', detail: `no Refero server: install the plugin (above); the official endpoint is ${REFERO.url}` };
    }
    tools['claude-design'] = { state: 'unavailable', detail: `Claude Design has no Codex surface (no MCP server, no API): an operator makes the artifact in Claude or in a Claude Code session and places its export (${CLAUDE_DESIGN.exports.join(', ')}) in the handoff folder; Codex records it with \`orbit ui-design handoff select\` and builds from it` };
  }
  const pending = [];
  if (!usable(tools['refero-mcp'].state)) pending.push('refero-research');
  if (provider === 'claude' && !usable(tools['claude-design'].state)) pending.push('design-artifact');
  const ready = usable(tools['refero-skill'].state) && usable(tools['refero-mcp'].state) && (provider === 'codex' || usable(tools['claude-design'].state));
  const next = [];
  if (tools['refero-mcp'].state === 'auth-required') next.push(headless ? `operator: ${login} (once; this session does not retry)` : `sign in once: ${loginHow}`);
  if (tools['refero-skill'].state === 'unavailable') next.push(`install the Refero plugin: ${REFERO.install[provider].join(' ; ')}`);
  if (pending.length) next.push(`keep ${pending.join(' and ')} pending in the evidence record; never report a mock or a fallback as the service`);
  return { ui: true, provider, headless, checkedAt: now.toISOString(), tools, pending, ready, next };
}

/** The preflight as text, one tool a line. */
export function renderPreflight(report) {
  if (!report.ui) return `UI design preflight (${report.provider}): not UI-scoped, nothing probed\n`;
  const lines = [`UI design preflight (${report.provider}, ${report.headless ? 'headless' : 'attended'}, ${report.checkedAt})`];
  for (const [name, t] of Object.entries(report.tools)) lines.push(`  ${name}: ${t.state} — ${redact(t.detail)}${t.login ? ` [${t.login}]` : ''}${t.retry === false ? ' [no retry]' : ''}`);
  lines.push(`usable: ${report.ready ? 'yes' : 'no'}; pending: ${report.pending.join(', ') || 'none'}`);
  for (const n of report.next) lines.push(`next: ${redact(n)}`);
  return `${lines.join('\n')}\n`;
}

// ── the research server a UI brainstorm gains ──

/**
 * The read-only research servers a UI-scoped brainstorm gets beside the project's own: Refero at its official
 * endpoint when uiDesign.refero is on. Nothing in config can move the endpoint or add a host here.
 */
export function researchServers({ ui = false, config } = {}) {
  const cfg = uiDesignConfig(config);
  return ui && cfg.enabled && cfg.refero ? { [REFERO.name]: { type: 'http', url: REFERO.url } } : {};
}

/** A Codex `mcp mcp list` transport test for a research server: streamable http at exactly that endpoint. */
export const researchTransport = (url) => (t) => {
  try { return typeof t?.url === 'string' && new URL(t.url).href === new URL(url).href && (t.type === undefined || /http/.test(t.type)); } catch { return false; }
};

// ── the handoff record ──

function handoffFolder({ worktree, dir = DEFAULT_HANDOFFS, id }) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id)) throw new Error(`a task id names the handoff folder, not ${JSON.stringify(id)}`);
  let folder;
  try { folder = containedPath(worktree, join(dir, id)); } catch (e) { throw new Error(`the handoff folder must stay inside the worktree (${dir}): ${e.message}`); }
  return { folder, file: join(folder, HANDOFF_FILE), rel: `${dir.replace(/\/+$/, '')}/${id}/` };
}

function readHandoff(file) {
  const text = readFileSync(file, 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${file} has no front matter`);
  const fm = parseYaml(m[1]);
  if (!fm || typeof fm !== 'object') throw new Error(`${file}: front matter is not a mapping`);
  return { fm, body: m[2] };
}

const writeHandoff = (file, fm, body) => writeFileSync(file, `---\n${yaml(fm, { lineWidth: 0 }).trimEnd()}\n---\n${body}`);

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** The evidence record every UI flow fills (the PR body, the idea note's Design handoff section). */
export function evidenceTemplate() {
  return [EVIDENCE_HEADING,
    'Preflight: <tool: state, ...; the orbit ui-design preflight line>',
    'Map: <codes applied, or none found with the query>',
    'Refero: <style, screen and flow ids used, or auth-required | unavailable | skipped: why>',
    'Design: <artifact, revision and export sha256 from the handoff record; handoff check: selected | drift | pending>',
    'States: <the observable examples implemented: loading, empty, error, success, permission, recovery, responsive>',
    'Comparison: <viewports, screenshots, mismatches and the fixes>',
    'Functional: <the command and its result>',
    'Accessibility: <the tool, its findings and the fixes; keyboard and focus, names and roles, contrast, resize>',
    'Skipped: <tool: why, or none>',
  ].join('\n');
}

/**
 * Start a handoff record: <dir>/<id>/HANDOFF.md naming the inputs the design session may use and the output folder
 * it writes to. Nothing is selected yet. Refuses to overwrite one.
 */
export function initHandoff({ worktree, dir = DEFAULT_HANDOFFS, id, title = '', inputs = [], date = new Date().toISOString().slice(0, 10) }) {
  const { folder, file, rel } = handoffFolder({ worktree, dir, id });
  if (existsSync(file)) throw new Error(`${file} exists: select or check it instead of starting another`);
  const list = inputs.map((i) => (typeof i === 'string' ? { kind: 'ref', ref: i } : { kind: String(i.kind ?? 'ref'), ref: String(i.ref ?? '') }));
  if (list.some((i) => looksLikeSecret(i.ref)) || looksLikeSecret(title)) throw new Error('a token or secret is not a handoff input');
  mkdirSync(folder, { recursive: true });
  const fm = { task: id, title, created: date, inputs: list, output: rel, selected: { artifact: null, revision: null, export: null, sha256: null } };
  const body = [`# Design handoff for ${id}${title ? `: ${title}` : ''}`, '',
    'A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,',
    'then the one chosen is recorded here (artifact, revision and the export\'s hash) with',
    `\`orbit ui-design handoff select --task ${id} --artifact <artifact> --revision <revision> --export <file in this folder>\`.`,
    'Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.',
    'No repository upload, no credential and no screenshot embedded merely to satisfy a format.', '',
    '## Inputs', ...(list.length ? list.map((i) => `- ${i.kind}: ${i.ref}`) : ['- (none named: add them before the design session)']), '',
    '## Output', `- ${rel}: the chosen artboard\'s export (${CLAUDE_DESIGN.exports.join(', ')}) and this record`, '',
    evidenceTemplate(), ''].join('\n');
  writeHandoff(file, fm, body);
  return { file, folder };
}

/** Record the selected artifact, its revision and the export file's hash in the handoff record. */
export function selectArtifact({ worktree, dir = DEFAULT_HANDOFFS, id, artifact, revision, export: exportName }) {
  const { folder, file } = handoffFolder({ worktree, dir, id });
  if (!existsSync(file)) throw new Error(`no handoff record at ${file}: run orbit ui-design handoff init first`);
  for (const [k, v] of [['artifact', artifact], ['revision', revision], ['export', exportName]]) {
    if (typeof v !== 'string' || !v.trim()) throw new Error(`--${k} is required`);
    if (looksLikeSecret(v)) throw new Error(`--${k} looks like a token or secret: a record names an artifact, never a credential`);
  }
  if (exportName !== basename(exportName) || exportName.startsWith('.')) throw new Error('--export names a file inside the handoff folder, by name');
  const target = join(folder, exportName);
  if (!existsSync(target)) throw new Error(`export ${exportName} does not exist in ${folder}: place the export there first`);
  const { fm, body } = readHandoff(file);
  fm.selected = { artifact: artifact.trim(), revision: revision.trim(), export: exportName, sha256: sha256(target) };
  writeHandoff(file, fm, body);
  return { file, selected: fm.selected };
}

/**
 * The handoff record's state: missing (no record, or the selected export is gone), pending (nothing selected),
 * selected (the export still hashes as recorded) or drift (it changed since). { state, file, selected, drift }.
 */
export function checkHandoff({ worktree, dir = DEFAULT_HANDOFFS, id }) {
  const { folder, file } = handoffFolder({ worktree, dir, id });
  if (!existsSync(file)) return { state: 'missing', file, selected: null, drift: `no handoff record at ${file}` };
  const { fm } = readHandoff(file);
  const s = fm.selected ?? {};
  if (!s.artifact) return { state: 'pending', file, selected: null, drift: null };
  const selected = { artifact: s.artifact, revision: s.revision ?? null, export: s.export ?? null, sha256: s.sha256 ?? null };
  if (!selected.export || selected.export !== basename(selected.export)) return { state: 'missing', file, selected, drift: 'the record names no export file' };
  const target = join(folder, selected.export);
  if (!existsSync(target)) return { state: 'missing', file, selected, drift: `${selected.export} is gone from ${folder}` };
  const now = sha256(target);
  if (now !== selected.sha256) return { state: 'drift', file, selected, drift: `${selected.export} changed since it was selected (sha256 ${String(selected.sha256).slice(0, 8)}… is now ${now.slice(0, 8)}…): reselect it deliberately or restore the selected export` };
  return { state: 'selected', file, selected, drift: null };
}

// ── the brief section ──

/**
 * The UI section a brief carries, for a task session (flow 'task', with its provider) or a brainstorm (flow
 * 'brainstorm'). The same evidence record in both; Codex is never told to run a Claude Code slash command.
 */
export function uiDesignBrief({ flow = 'task', provider = 'claude', task = null, topic = null, handoffs = DEFAULT_HANDOFFS, by = null } = {}) {
  const codex = provider === 'codex';
  const id = task?.id ?? '<task id>';
  const folder = `${String(handoffs).replace(/\/+$/, '')}/${id}/`;
  const why = by === 'tag' ? ` (tag ${UI_TAGS[0]})` : by === 'topic' ? ' (topic tag)' : by === 'flag' ? ' (--ui)' : '';
  const common = [
    `Refero and Claude Design are this project's default UI tools, not optional pointers: use them, and record under Skipped: why one was not used. The design map supplies engineering constraints, Refero (the ${REFERO.skill} skill and its read-only MCP research) contemporary visual, screen and flow references, Claude Design inspectable alternatives and the selected target. None of them is verification. The operator's choices and the project's own design system outrank the skill's defaults; a terminal or native UI needs its own patterns, not web styling. Never write a token, a sign-in URL or a credential anywhere: the clients own sign-in.`,
  ];
  const mapStep = `Map: besides the routed domains, run one query without --domain from the concrete problem plus topic terms (\`orbit design-map search ${MAP_UI.query}\`), inspect only fitting entries, and start from ${MAP_UI.entries.map(([code, note]) => `${code} (${note})`).join('; ')}.`;
  const research = `Refero research: load the ${REFERO.skill} skill; when the MCP is usable search styles (\`refero_search_styles\`, then \`refero_get_style\`), screens (\`refero_search_screens\`, \`refero_get_screen\`) and flows (\`refero_search_flows\`, \`refero_get_flow\`) for the concrete journey, and record the ids. References are adapted, not copied, and prove no accessibility. Without the MCP (auth-required, unavailable, error) the bundled craft references are a labelled fallback, never reported as Refero research.`;
  if (flow === 'brainstorm') {
    return [`## UI design`,
      `This brainstorm is UI-scoped${why}. ${common[0]}`,
      `- ${mapStep}`,
      `- ${research} The refero server here is read-only and at its official endpoint; it is the one tool this sandbox gains, and it needs the operator's sign-in (auth-required: say so and continue; do not retry a browser sign-in).`,
      `- Directions: compare two or three plausible directions against the project's own design system; name each reference and what is adapted.`,
      `- Handoff: this sandbox cannot create a Claude Design artifact here (no edit tools, no cloud writes) and must not try another way. Add a \`## Design handoff\` section to the idea note naming the inputs (the idea, the map codes, the Refero ids, the constraints and states) and the output (the task worktree's ${String(handoffs).replace(/\/+$/, '')}/<task id>/ folder, started with \`orbit ui-design handoff init\`). The minted task carries the \`${UI_TAGS[0]}\` tag: its dispatched session is the scoped design session, where ${codex ? 'a Claude session or the operator makes the artifact and Codex builds from its export' : '`/design` makes the alternatives and the chosen export is recorded'}.`,
      `- Evidence: end the Design handoff section with the record below, filled as far as this session got; a required live output without access stays pending.`,
      '', evidenceTemplate()].join('\n');
  }
  const designStep = codex
    ? `Claude Design has no Codex surface: an operator (or a Claude Code session) makes the artifact and places its export (${CLAUDE_DESIGN.exports.join(', ')}) in ${folder}; record it with \`orbit ui-design handoff select --task ${id} --artifact <artifact> --revision <revision> --export <file>\` and build from that export. Until it is there, the design artifact is pending: do the research, the state examples and the work that does not depend on it.`
    : `For substantial new UI run \`/design <brief>\` in this interactive session (Claude Code ${CLAUDE_DESIGN.minVersion} or later, an account where the Design template is available; \`/design consent\` when asked), compare two or three alternatives, export the chosen artboard (PNG or PDF) into ${folder} and record it: \`orbit ui-design handoff select --task ${id} --artifact <artifact> --revision <revision> --export <file>\`. A headless session cannot run /design: it leaves the artifact pending.`;
  return [`## UI design (a UI-scoped task)`,
    `This task is UI-scoped${why}. ${common[0]}`,
    `1. Preflight first: \`orbit ui-design preflight --provider ${provider}\` gives each tool's state (ready, installed, auth-required, unavailable, error). auth-required: the operator signs in once interactively (\`${REFERO.login[provider]}\`${codex ? '' : ', or /mcp in the tab'}); a headless session records auth-required, leaves the live outputs pending and never retries a browser sign-in. Non-UI work in this task needs none of this.`,
    `2. ${mapStep}`,
    `3. ${research}`,
    `4. Design target: the handoff record ${folder}HANDOFF.md names the inputs and the output folder the design session is scoped to (\`orbit ui-design handoff init --task ${id} --input <kind:ref> ...\` when none exists). ${designStep} A small fix reuses the existing selected design: no new mockups for a button fix.`,
    `5. Specification before code: write the observable examples the selected revision implies, covering the loading, empty, error, success, permission and recovery states, responsive behaviour and the accessibility constraints, each tied to that revision.`,
    `6. Implementation: existing components and tokens first; reconsult Refero for a missing pattern${codex ? '' : ' and /design for a substantial unresolved visual choice'}. Run \`orbit ui-design handoff check --task ${id}\` before you start and before you finish: drift means the export changed after selection; reselect deliberately or restore it.`,
    `7. Checks: compare the rendered result with the selected export at the agreed viewports; then keyboard and focus order, names and roles, contrast, resize and zoom and the relevant WCAG 2.2 clauses, plus the functional examples. Functional and accessibility checks need their own evidence (a test run, an audit tool's output): a tool's visual opinion marks nothing passed.`,
    `In the PR body add the record below. A required live output without access stays pending, never done.`,
    '', evidenceTemplate()].join('\n');
}

// ── the operator smoke ──

/** The bounded authenticated smoke an operator runs once per client version (docs/UI-DESIGN.md). */
export function smokeProtocol() {
  return [
    'UI design smoke (operator-run, authenticated, bounded: one query, one artifact, one screen, under an hour)',
    `1. refero-research: in an attended session with the ${REFERO.skill} skill, after \`claude mcp login refero\` or \`codex mcp login refero\`, run one query (\`refero_search_screens\` for the screen under trial) and record the query and the returned ids. A plan refusal is missing-entitlement, not a failure of the integration.`,
    '2. design-artifact: in an attended Claude Code session run `/design <brief>` for the same screen, export one artboard into the task\'s handoff folder and record it with `orbit ui-design handoff select`; record the artifact, revision and export. Codex-led: record the export the operator placed.',
    '3. rendered-comparison: build the screen, capture it at the agreed viewports and compare with the selected export; record viewports, screenshots and mismatches.',
    '4. a11y-functional: run the functional checks (a test command and its exit) and an accessibility audit tool (its name and findings); a visual opinion counts for neither.',
    'Each result is pending until it is done, and stays pending without access. Record capability limits observed (plan, consent, client version, headless).',
    `Record the results in docs/research/ui-design-smoke.json and check the file with \`orbit ui-design smoke --check <file>\`.`,
  ].join('\n');
}

const dig = (o, path) => path.split('.').reduce((v, k) => (v && typeof v === 'object' ? v[k] : undefined), o);
// A field is present when it is there and not blank; an empty list counts (no mismatches is a finding), a blank string does not.
const present = (v) => v !== undefined && v !== null && !(typeof v === 'string' && !v.trim());

/** The problems with a smoke record: every result present with a known status, evidence for every done one, no secret. */
export function validateSmoke(record) {
  const problems = [];
  if (!record || typeof record !== 'object' || !record.results || typeof record.results !== 'object') return { ok: false, problems: ['record: an object with results'], summary: {} };
  if (looksLikeSecret(JSON.stringify(record))) problems.push('record: contains what looks like a secret; remove it');
  const summary = {};
  for (const [name, fields] of Object.entries(SMOKE_RESULTS)) {
    const r = record.results[name];
    if (!r || typeof r !== 'object') { problems.push(`${name}: missing result`); continue; }
    if (!SMOKE_STATUSES.includes(r.status)) { problems.push(`${name}: status must be one of ${SMOKE_STATUSES.join(', ')}`); continue; }
    summary[r.status] = (summary[r.status] ?? 0) + 1;
    if (r.status === 'done') {
      const missing = fields.filter((f) => { const v = dig(r.evidence, f); return !present(v) || (f === 'ids' && !(Array.isArray(v) && v.length)); });
      if (missing.length) problems.push(`${name}: done needs evidence (${missing.join(', ')})`);
    } else if (r.status !== 'pending' && !present(r.detail)) problems.push(`${name}: ${r.status} needs a detail`);
  }
  return { ok: problems.length === 0, problems, summary };
}
