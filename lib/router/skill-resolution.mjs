// skill-resolution.mjs: whether a routed Claude launch may load a named skill (docs/ROUTER.md, "Skills in a routed
// launch"). Claude Code does not tell a hook which file a Skill name loads, so this lists every file that could answer
// to the name and lets it through only when each one is readable, does not fork and changes nothing but the turn's
// text: whichever Claude picks is then safe, in whatever order it looks. A name whose files cannot all be listed is
// refused, and so is one whose files are not those a snapshot taken as the session started recorded, since Claude
// keeps what it loaded then. The sources are those of Claude Code 2.1.311, read and run on 2026-11-24 and 2026-11-26
// (tests/router-skill-native.test.mjs).
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';

export const MAX_SKILL_BYTES = 1_000_000;
const NAME = /^[A-Za-z0-9][\w.-]*(?::[A-Za-z0-9][\w.-]*)?$/;
// A flag or variable that moves, adds or drops the folders skills load from: the list below would not be Claude's.
const CLIENT_FLAGS = /(?:^|\s)--(plugin-dir(?:-no-mcp)?|plugin-url|setting-sources|bare|safe-mode|restricted)(?=[=\s]|$)/;
// A key of the client's own --settings that does the same, and that no settings file shows.
const CLIENT_SETTINGS = /"(enabledPlugins|extraKnownMarketplaces|skillOverrides|strictPluginOnlyCustomization)"\s*:/;
const CLIENT_ENV = ['CLAUDE_CODE_PLUGIN_CACHE_DIR', 'CLAUDE_CODE_PLUGIN_SEED_DIR', 'CLAUDE_CODE_USE_COWORK_PLUGINS', 'CLAUDE_CODE_SIMPLE'];
const MANAGED = process.platform === 'darwin' ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code';
// The argument the launch's SessionStart hook gives the guard: a client started with it must have a snapshot.
export const SNAPSHOT_FLAG = '--skill-snapshot';
/** Where the snapshot of a launch's skill folders sits, beside the assignment its guard reads. */
export const snapshotFile = (assignmentFile) => `${assignmentFile.replace(/\.json$/, '')}.skills.json`;

class Refused extends Error {
  constructor(code, detail) { super(detail); this.code = code; }
}
const refuse = (code, detail) => { throw new Refused(code, detail); };
const unresolved = (detail) => refuse('skill-unresolved', detail);
const ABSENT = new Set(['ENOENT', 'ENOTDIR']);

/** fn's result, null when the path is absent; any other failure refuses with `code`. */
function attempt(code, what, fn) {
  try { return fn(); } catch (e) {
    if (e instanceof Refused) throw e;
    return ABSENT.has(e.code) ? null : refuse(code, `${what}: ${e.code ?? e.message}`);
  }
}
const entries = (dir) => attempt('skill-unresolved', dir, () => readdirSync(dir, { withFileTypes: true })) ?? [];
const stat = (path) => attempt('skill-unresolved', path, () => statSync(path));
/** Refuses a path that changed after the launch, when Claude read its skills. Absent passes. */
function settled(path, launchedAt, read = statSync) {
  const found = attempt('skill-unresolved', path, () => read(path));
  if (found && found.ctimeMs > launchedAt) refuse('skill-changed', `${path} changed since the launch, so which version Claude holds is unknown`);
}
function json(file) {
  const text = attempt('skill-unresolved', file, () => readFileSync(file, 'utf8'));
  if (text === null || !text.trim()) return null;
  let value;
  try { value = JSON.parse(text); } catch { unresolved(`${file} is not JSON`); }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : unresolved(`${file} is not an object`);
}

// ── one file ──

const bare = (key) => String(key).toLowerCase().replace(/[-_\s]/g, '');
// What each frontmatter key would let the skill do: its refusal, and the values that leave it doing nothing.
const off = (v) => v === null || v === undefined || v === '';
const no = (v) => off(v) || v === false || v === 'false';
const KEYS = new Map([
  ['context', ['skill-forks', (v) => off(v) || v === 'inline']],
  ['agent', ['skill-forks', off]],
  ['background', ['skill-forks', no]],
  ['model', ['skill-changes-model', (v) => off(v) || (typeof v === 'string' && v.trim().toLowerCase() === 'inherit')]],
  ['effort', ['skill-changes-model', off]],
  ...['hooks', 'pretooluse', 'permissionrequest', 'mcpservers', 'lspservers', 'agents', 'settings', 'monitors', 'channels', 'workflows'].map((k) => [k, ['skill-changes-session', off]]),
  // These hand the name on to another file, which could be one this cannot see.
  ...['disablemodelinvocation', 'fallback'].map((k) => [k, ['skill-unresolved', no]]),
  ['paths', ['skill-unresolved', off]],
  // Names Claude substitutes in the text; SHELL spells only these characters.
  ['arguments', ['skill-runs-shell', (v) => off(v) || [v].flat().every((x) => /^[\w\s-]*$/.test(String(x)))]],
]);
// Claude's frontmatter block; the body may reopen what a "---" inside a value cut short, so later lines are read too.
const FRONTMATTER = /^---\s*\n([\s\S]*?)---\s*\n?/;
const LINES = /^---\s*\n([\s\S]*?)\n---[ \t]*(?:\r?\n|$)/;
// A `!` command Claude runs on load, or text its arguments could complete into one.
const SHELL = [/(?:^|\s)!(?:`|\\?\$)/m, /```!/, /\$[\w{}[\].:-]*`{0,2}!/];
const SIMPLE = /^(?:-\s+)?([A-Za-z][\w -]*?)\s*:(?:\s+(.*))?$/;

/** Frontmatter that is not valid YAML, read line by line as `[key, value]` pairs at any depth; null when a line is no plain one. */
function plainFields(block) {
  const out = [];
  const lines = block.split(/\r\n|[\n\r\u0085\u2028\u2029]/).filter((l) => l.trim() && !l.trimStart().startsWith('#'));
  if (!/^[A-Za-z]/.test(lines[0] ?? '')) return null;
  for (const line of lines) {
    const pair = line.trim().match(SIMPLE);
    if (pair) out.push([pair[1], (pair[2] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2') || '(on later lines)']);
    else if (!/^(?:\s+|-\s+)["'A-Za-z0-9([-]/.test(line)) return null;
  }
  return out;
}

/** Refuses the file when it forks, changes the session or runs commands on load. Reads nothing else. */
function inspect(file, launchedAt) {
  const at = (detail) => `${file}: ${detail}`;
  const { info, text } = attempt('skill-unreadable', file, () => {
    const found = statSync(file);
    if (!found.isFile()) refuse('skill-unreadable', at('not a regular file'));
    if (found.size > MAX_SKILL_BYTES) refuse('skill-unreadable', at(`over ${MAX_SKILL_BYTES} bytes`));
    return { info: found, text: readFileSync(file, 'utf8').replace(/^﻿/, '') };
  }) ?? refuse('skill-unreadable', at('vanished while it was read'));
  if (info.ctimeMs > launchedAt) refuse('skill-changed', at('changed since the launch, so which version Claude holds is unknown'));
  // Claude's YAML reader ends a line at a lone carriage return and this one does not, so a key could hide behind it.
  if (/\r(?!\n)/.test(text)) refuse('skill-unreadable', at('holds a carriage return on its own'));
  const block = text.match(FRONTMATTER)?.[1] ?? null;
  if (block !== null) {
    const whole = text.match(LINES)?.[1] ?? block;
    let fields = null;
    try { fields = parseYaml(block) ?? {}; } catch { /* Claude repairs it: read below as plain lines */ }
    const pairs = fields === null ? plainFields(whole) ?? refuse('skill-unreadable', at('its frontmatter is not valid YAML, which Claude repairs before reading'))
      : typeof fields === 'object' && !Array.isArray(fields) ? Object.entries(fields) : refuse('skill-unreadable', at('its frontmatter is not a table'));
    const lines = whole.split(/\r?\n/).map((l) => l.match(/^["']?([\w -]+?)["']?\s*:\s*(.*)$/)).filter(Boolean);
    const early = whole.length > block.length ? lines.map(([, k, v]) => [k, v.trim()]) : [];
    for (const [key, value] of [...pairs, ...early]) {
      if (key === '<<') refuse('skill-unreadable', at('its frontmatter merges keys'));
      const [code, harmless] = KEYS.get(bare(key)) ?? [];
      if (code && !harmless(value)) refuse(code, at(`sets ${key}: ${JSON.stringify(value)?.slice(0, 60)}`));
    }
  }
  if (SHELL.some((form) => form.test(text))) refuse('skill-runs-shell', at('runs a ! command when it loads'));
}

// ── where a name can come from ──

/** The `.claude` folders Claude reads as the project's from `start`: up to the git root, never the home folder. */
function projectFolders(start, home) {
  const out = [];
  for (let dir = start; ; dir = dirname(dir)) {
    if (dir === home) return out;
    out.push(join(dir, '.claude'));
    const git = stat(join(dir, '.git'));
    if (git) {
      // A linked worktree with no skills folder of its own uses the main checkout's.
      if (git.isFile() && !stat(join(dir, '.claude', 'skills'))) {
        const pointer = (attempt('skill-unresolved', join(dir, '.git'), () => readFileSync(join(dir, '.git'), 'utf8')) ?? '').match(/^gitdir:\s*(.+?)\s*$/m)?.[1];
        const gitDir = pointer ? resolve(dir, pointer) : unresolved(`${join(dir, '.git')} names no git folder`);
        const common = attempt('skill-unresolved', gitDir, () => readFileSync(join(gitDir, 'commondir'), 'utf8'));
        if (common !== null) out.push(join(dirname(resolve(gitDir, common.trim())), '.claude'));
      }
      return out;
    }
    if (dirname(dir) === dir) return out;
  }
}

const isFolder = (entry) => entry.isDirectory() || entry.isSymbolicLink();
/** The SKILL.md of the folder named exactly `name` under `skills`, or null. */
function skillFile(skills, name) {
  if (!entries(skills).some((e) => e.name === name && isFolder(e))) return null;
  const file = join(skills, name, 'SKILL.md');
  return stat(file) ? file : null;
}
const commandFiles = (commands, parts) => [`${join(commands, ...parts)}.md`, join(commands, ...parts, 'SKILL.md')].filter((f) => stat(f));
/** The files in `dir`'s skills and commands folders that answer `name`. */
const answering = (dir, name) => [skillFile(join(dir, 'skills'), name), ...commandFiles(join(dir, 'commands'), [name])].filter(Boolean);
const identity = (file) => { const s = stat(file); return s ? `${s.dev}:${s.ino}` : null; };
const identities = (dir, name) => answering(dir, name).map(identity).filter(Boolean).sort();
/** Every name `dir`'s skills and commands folders could answer. */
const names = (dir) => [...new Set([...entries(join(dir, 'skills')).filter(isFolder).map((e) => e.name), ...entries(join(dir, 'commands')).map((e) => e.name.replace(/\.md$/, ''))])];

/** The skill folders and legacy commands named `name`, in Claude's order: managed, the operator's, then the project's. */
function skillFolders({ name, bases, launchedAt }) {
  const found = [];
  for (const { dir, kind } of bases) {
    const skills = join(dir, 'skills'), commands = join(dir, 'commands'), files = answering(dir, name);
    for (const file of files) {
      unswapped(file, launchedAt);
      found.push({ file, kind });
    }
    if (!files.length && !found.length) {
      // Until a file answers, an entry this folder gained or lost since the launch could have been the one that did.
      for (const path of [skills, join(skills, name), commands, join(commands, name)]) settled(path, launchedAt);
      if (kind === 'project' && !stat(skills) && !stat(commands)) settled(dir, launchedAt);
    }
  }
  onlyName({ name, bases, found });
  return found;
}

/** Refuses a name whose files are not the ones the session's snapshot recorded in each folder it read. */
function unchanged({ name, bases, snapshot }) {
  for (const { dir } of bases) {
    const then = snapshot.bases?.[dir];
    if (!then) continue;
    if (identities(dir, name).join() !== (then[name] ?? []).join()) refuse('skill-changed', `what answers ${name} under ${dir} is not what it was when the session started, so which version Claude holds is unknown`);
  }
}

/** Refuses a skill whose folder, link or link's target was replaced since the launch. */
function unswapped(file, launchedAt) {
  settled(dirname(file), launchedAt, lstatSync);
  settled(dirname(attempt('skill-unresolved', file, () => realpathSync(file)) ?? file), launchedAt);
}

/** Claude keeps one name of a file two folders share, and then answers the other from any skill whose `name:` says so. */
function onlyName({ name, bases, found }) {
  const same = new Set(found.map(({ file }) => identity(file)).filter(Boolean));
  for (const { dir } of found.length ? bases : []) {
    for (const other of names(dir).filter((n) => n !== name).flatMap((n) => answering(dir, n))) {
      if (same.has(identity(other))) unresolved(`${other} is the same file under another name, and Claude keeps only one of them`);
    }
  }
}

/** The settings files Claude merges; any one unreadable leaves the result unknown. */
function readSettings(config, folders) {
  const drops = entries(join(MANAGED, 'managed-settings.d')).filter((e) => e.name.endsWith('.json')).map((e) => join(MANAGED, 'managed-settings.d', e.name));
  const own = [config, ...folders].flatMap((dir) => [join(dir, 'settings.json'), join(dir, 'settings.local.json')]);
  return [...own, join(MANAGED, 'managed-settings.json'), ...drops, join(config, 'remote-settings.json')].map(json).filter(Boolean).flatMap((s) => [s, ...(s.settings && typeof s.settings === 'object' ? [s.settings] : [])]);
}

const named = (value, name) => Boolean(value) && typeof value === 'object' && (value.name === name || Object.values(value).some((v) => named(v, name)));

/** The skill files plugin `plugin` could load as `plugin:skill`. Refuses what could answer that name in their place. */
function pluginSkills({ plugin, skill, config, bases, settings, launchedAt }) {
  const name = `${plugin}:${skill}`;
  for (const { dir } of bases) {
    for (const path of [join(dir, 'commands'), join(dir, 'commands', plugin), join(dir, 'workflows')]) settled(path, launchedAt);
    if (commandFiles(join(dir, 'commands'), [plugin, skill]).length) unresolved(`a command under ${join(dir, 'commands')} answers ${name} first`);
    for (const e of entries(join(dir, 'workflows')).filter((x) => !x.isDirectory())) {
      const file = join(dir, 'workflows', e.name);
      if (attempt('skill-unresolved', file, () => readFileSync(file, 'utf8'))?.includes(name)) unresolved(`${file} may answer ${name} first`);
    }
    for (const e of entries(join(dir, 'skills')).filter(isFolder)) {
      const own = json(join(dir, 'skills', e.name, '.claude-plugin', 'plugin.json'));
      if (own && (own.name ?? e.name) === plugin) unresolved(`${join(dir, 'skills', e.name)} is a plugin of that name too`);
    }
  }
  const synced = join(config, 'plugins', 'synced');
  for (const account of entries(synced).filter(isFolder)) {
    for (const e of entries(join(synced, account.name)).filter((x) => x.name.endsWith('.json'))) {
      if (named(json(join(synced, account.name, e.name)), plugin)) unresolved(`a plugin synced from the account is named ${plugin} too`);
    }
  }
  const installed = json(join(config, 'plugins', 'installed_plugins.json'))?.plugins ?? {};
  const markets = json(join(config, 'plugins', 'known_marketplaces.json')) ?? {};
  const files = [];
  for (const [id, records] of Object.entries(installed)) {
    const market = id.slice(id.lastIndexOf('@') + 1), key = id.slice(0, id.lastIndexOf('@'));
    if (!settings.some((s) => s.enabledPlugins?.[id])) continue;
    const roots = pluginRoots({ id, key, market, records, markets, settings, wanted: plugin });
    for (const { root, updated } of roots) {
      const manifest = json(join(root, '.claude-plugin', 'plugin.json')) ?? {};
      const called = manifest.name ?? key;
      if (called !== plugin && key !== plugin) continue;
      if (called !== key) unresolved(`${id} calls itself ${called}`);
      const custom = ['skills', 'commands', 'workflows'].filter((k) => manifest[k] !== undefined);
      if (custom.length) unresolved(`${id} names its own ${custom.join(', ')} paths`);
      if (!stat(root)) unresolved(`${id}'s folder ${root} is missing`);
      if (stat(join(root, 'workflows'))) unresolved(`${id} carries workflows, one of which may answer ${name}`);
      if (commandFiles(join(root, 'commands'), [skill]).length) unresolved(`${id}'s own command answers ${name} first`);
      if (stat(join(root, 'skills', 'SKILL.md'))) unresolved(`${id} has a skill at the root of its skills folder`);
      // Claude names a plugin skill by its folder, with every other character replaced.
      const held = entries(join(root, 'skills')).filter((e) => isFolder(e) && e.name.replace(/[^a-zA-Z0-9_-]/g, '-') === skill.replace(/[^a-zA-Z0-9_-]/g, '-'))
        .map((e) => join(root, 'skills', e.name, 'SKILL.md')).filter((f) => stat(f));
      for (const path of ['commands', 'workflows', 'skills', join('.claude-plugin', 'plugin.json')]) settled(join(root, path), launchedAt);
      for (const file of held) unswapped(file, launchedAt);
      if (held.length && updated > launchedAt) refuse('skill-changed', `${id} was updated since the launch`);
      files.push(...held.map((file) => ({ file, kind: 'plugin' })));
    }
  }
  return files;
}

/** Every folder an installed plugin could load from: its installed copies and, for a directory marketplace, its source. */
function pluginRoots({ id, key, market, records, markets, settings, wanted }) {
  const copies = (Array.isArray(records) ? records : []).map((r) => ({ root: r?.installPath, updated: Date.parse(r?.lastUpdated ?? '') || 0 }));
  const mine = key === wanted;
  if (!copies.length || copies.some((c) => typeof c.root !== 'string')) return mine ? unresolved(`${id}'s install record names no folder`) : [];
  const known = markets[market];
  const declared = settings.map((s) => s.extraKnownMarketplaces?.[market]?.source).filter(Boolean);
  if (mine && (!known?.source || typeof known.installLocation !== 'string')) unresolved(`marketplace ${market} is not recorded`);
  if (mine && declared.some((d) => d.source !== known.source.source || d.path !== known.source.path)) unresolved(`marketplace ${market} is declared in settings with another source`);
  if (!known?.installLocation) return copies;
  const listing = json(join(known.installLocation, '.claude-plugin', 'marketplace.json'));
  const entry = listing?.plugins?.find?.((p) => p?.name === key);
  if (!entry) return mine ? unresolved(`marketplace ${market} does not list ${key}`) : copies;
  if (mine && (entry.strict === false || ['skills', 'commands', 'workflows'].some((k) => entry[k] !== undefined))) unresolved(`marketplace ${market} gives ${key} its own paths`);
  if (known.source.source === 'github' || known.source.source === 'git') return copies;
  if (known.source.source !== 'directory' || typeof entry.source !== 'string') return mine ? unresolved(`marketplace ${market} loads from a ${known.source.source} source`) : copies;
  return [...copies, { root: resolve(known.installLocation, listing.metadata?.pluginRoot ?? '', entry.source), updated: 0 }];
}

/** The folders Claude reads skills and commands from in a session started in `start`. */
function baseFolders(start, config, home) {
  const folders = projectFolders(start, home);
  return { folders, bases: [{ dir: join(MANAGED, '.claude'), kind: 'managed' }, { dir: config, kind: 'user' }, ...folders.map((dir) => ({ dir, kind: 'project' }))] };
}

/** The files that answer `name` in a session started in `start`. */
function candidates({ name, start, config, home, launchedAt, snapshot }) {
  const { folders, bases } = baseFolders(start, config, home);
  // A new .git or skills folder changes which folders count, and Claude still holds what it loaded from the old ones.
  const recorded = snapshot?.starts?.[start];
  if (recorded && recorded.join('\n') !== bases.map((b) => b.dir).join('\n')) refuse('skill-changed', `the folders a session in ${start} reads are not the ones they were when the session started, so which version Claude holds is unknown`);
  const settings = readSettings(config, folders);
  const [plugin, skill] = name.split(':');
  for (const s of settings) {
    if (s.strictPluginOnlyCustomization) unresolved('strictPluginOnlyCustomization is set');
    const key = Object.keys(s.skillOverrides ?? {}).find((k) => k === name || (skill && k === skill));
    if (key) unresolved(`skillOverrides names ${key}`);
  }
  const found = [...skillFolders({ name, bases, launchedAt }), ...(skill ? pluginSkills({ plugin, skill, config, bases, settings, launchedAt }) : [])];
  if (!found.length) unresolved('no project, user or plugin skill or command file answers that name');
  if (found.some((f) => f.kind === 'managed')) unresolved('a managed skill answers that name');
  if (snapshot) unchanged({ name, bases, snapshot });
  return found.map((f) => f.file);
}

/** The home, config folder and session folders a hook's paths resolve against. */
function sessionFolders({ cwd, projectDir, env }) {
  const real = (path) => attempt('skill-unresolved', path, () => realpathSync(path)) ?? unresolved(`${path} is missing`);
  const home = real(env.HOME || homedir());
  const config = env.CLAUDE_CONFIG_DIR ? resolve(env.CLAUDE_CONFIG_DIR) : join(home, '.claude');
  const starts = [...new Set([projectDir, cwd].filter(Boolean).map(real))];
  if (!starts.length) unresolved("the session's folder is unknown");
  return { home, config, starts };
}

/**
 * What answers each skill and command name in every folder a session started in `cwd` reads, by file identity: the
 * launch's SessionStart hook takes it, and a Skill call whose files differ from it is refused. Throws when a folder
 * cannot be read.
 */
export function skillSnapshot({ cwd, projectDir = null, env = process.env }) {
  const { home, config, starts } = sessionFolders({ cwd, projectDir, env });
  const recorded = Object.fromEntries(starts.map((start) => [start, baseFolders(start, config, home).bases.map((b) => b.dir)]));
  const bases = {};
  for (const dir of Object.values(recorded).flat()) {
    bases[dir] = Object.fromEntries(names(dir).map((n) => [n, identities(dir, n)]).filter(([, ids]) => ids.length));
  }
  return { starts: recorded, bases };
}

/**
 * Whether the guard lets a Skill call through: `{ ok: true, name, files }`, or `{ ok: false, name, code, detail }`.
 * `launchedAt` is when the assignment was written, just before the client started and read its skills; `client` is the
 * client's command line, null when it could not be read; `snapshot` is skillSnapshot's record from the session's start,
 * which a client started with SNAPSHOT_FLAG must have.
 */
export function resolveSkill({ input, cwd, projectDir = null, env = process.env, launchedAt, client, snapshot = null }) {
  const asked = typeof input?.skill === 'string' ? input.skill.trim().replace(/^\//, '') : '';
  const name = asked.slice(0, 128) || '(none)';
  try {
    if (!NAME.test(asked) || asked === 'synced') unresolved('not the name of a project, user or plugin skill');
    if (typeof client !== 'string' || !client) unresolved("the client's flags could not be read");
    const flag = client.match(CLIENT_FLAGS)?.[1] ?? client.match(CLIENT_SETTINGS)?.[1] ?? CLIENT_ENV.find((k) => env[k]);
    if (flag) unresolved(`${flag} changes where Claude loads skills from`);
    if (client.includes(SNAPSHOT_FLAG) && !snapshot) unresolved('this client took no snapshot of the skill folders as it started');
    if (snapshot && (!snapshot.starts || typeof snapshot.starts !== 'object' || !snapshot.bases || typeof snapshot.bases !== 'object')) unresolved('the skill snapshot does not say which folders the session read');
    const { home, config, starts: here } = sessionFolders({ cwd, projectDir, env });
    // The session's own starting folders are searched as well as the call's: Claude loaded from them.
    const starts = [...new Set([...here, ...Object.keys(snapshot?.starts ?? {})])];
    const files = [...new Set(starts.flatMap((start) => candidates({ name: asked, start, config, home, launchedAt, snapshot })))];
    for (const file of files) inspect(file, launchedAt);
    return { ok: true, name, files };
  } catch (e) {
    return { ok: false, name, code: e instanceof Refused ? e.code : 'skill-unresolved', detail: e.message };
  }
}
