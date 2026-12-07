// Operator-editable Socrates context; no model weights are trained here.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { expandHome } from '../plugin/lib/config.mjs';

const SHIPPED_DIRS = Object.freeze({
  default: fileURLToPath(new URL('../templates/socrates/default/', import.meta.url)),
  constructive: fileURLToPath(new URL('../templates/socrates/constructive/', import.meta.url)),
});
const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const validProfileName = name => typeof name === 'string' && NAME.test(name);

/** Sorted relative file names and bytes, rejecting links and special files rather than reading outside the profile. */
function filesIn(dir, prefix = '') {
  return readdirSync(dir).sort().flatMap(name => {
    const path = join(dir, name), rel = prefix + name, stat = lstatSync(path);
    if (stat.isSymbolicLink()) throw new Error(`profile symlink is not allowed: ${rel}`);
    if (stat.isDirectory()) return filesIn(path, rel + '/');
    if (!stat.isFile()) throw new Error(`profile requires regular files: ${rel}`);
    return [{ path: rel, bytes: readFileSync(path) }];
  });
}

/** Hash path/content pairs with byte-length framing, independent of directory order or profile name. */
function hashFiles(files) {
  const hash = createHash('sha256');
  for (const { path, bytes } of files) {
    const name = Buffer.from(path);
    hash.update(`${name.length}:`).update(name).update(`${bytes.length}:`).update(bytes);
  }
  return hash.digest('hex');
}

/** Skills are procedures, not hooks, servers or agents that can act outside the review tool restrictions. */
function validateSkills(files) {
  const fail = path => { throw new Error(`profile requires a skills-only plugin: ${path}`); };
  for (const {path,bytes} of files.filter(f => f.path.startsWith('skills/'))) {
    const rel = path.slice('skills/'.length);
    if (rel === '.claude-plugin/plugin.json') {
      let manifest;
      try { manifest = JSON.parse(bytes.toString('utf8')); } catch { fail(path); }
      if (!object(manifest) || Object.keys(manifest).some(k => !['name','version','description','author','homepage','repository','license','keywords'].includes(k))) fail(path);
    } else if (!rel.startsWith('skills/') && !/^[^/]+\.md$/.test(rel)) fail(path);
    if (rel.endsWith('/SKILL.md')) {
      const text = bytes.toString('utf8'), front = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
      if (!front) continue;
      let meta;
      try { meta = parse(front[1]); } catch { fail(path); }
      if (!object(meta) || meta.hooks !== undefined || meta.agent !== undefined || meta.context === 'fork') fail(path);
      if (meta['allowed-tools'] !== undefined) {
        const tools = Array.isArray(meta['allowed-tools']) ? meta['allowed-tools'] : String(meta['allowed-tools']).split(/[\s,]+/);
        if (tools.some(t => !['Read','Grep','Glob'].includes(t))) fail(path);
      }
    }
  }
}

/** A profile folder, with absent parts empty. Shipped profiles ("default" and "constructive") fall back to Orbit's templates. */
export function loadProfile({ main, config = {}, name = config.defaultProfile ?? 'default' }) {
  if (!validProfileName(name)) throw new Error('invalid profile name: use letters, digits, - or _');
  const root = config.profilesDir ?? join(main, '.orbit', 'socrates');
  let dir = join(root, name);
  if (!existsSync(dir)) {
    if (!Object.hasOwn(SHIPPED_DIRS, name)) throw new Error(`no such profile: ${name}`);
    dir = SHIPPED_DIRS[name];
  }
  if (lstatSync(dir).isSymbolicLink()) throw new Error(`profile symlink is not allowed: ${name}`);
  if (!lstatSync(dir).isDirectory()) throw new Error(`profile is not a folder: ${name}`);
  dir = realpathSync(dir);
  const files = filesIn(dir).sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  validateSkills(files);
  const byPath = new Map(files.map(f => [f.path, f.bytes]));
  let meta = {};
  if (byPath.has('profile.json')) {
    try { meta = JSON.parse(byPath.get('profile.json').toString('utf8')); }
    catch (e) { throw new Error(`invalid profile.json: ${e.message}`); }
    if (!object(meta)) throw new Error('profile.json must be an object');
    for (const key of Object.keys(meta)) if (!['provider','model','mcpServers','maxExampleChars','corpusDir'].includes(key)) throw new Error(`profile.json: unknown key ${key}`);
    if (meta.provider !== undefined && !['claude','codex'].includes(meta.provider)) throw new Error('profile.json provider must be claude or codex');
    if (meta.model !== undefined && (typeof meta.model !== 'string' || !meta.model.trim())) throw new Error('profile.json model must be a nonempty string');
    if (meta.mcpServers !== undefined && (!Array.isArray(meta.mcpServers) || !meta.mcpServers.every(validProfileName))) throw new Error('profile.json mcpServers must be server names (letters, digits, - or _)');
    if (meta.maxExampleChars !== undefined && (!Number.isSafeInteger(meta.maxExampleChars) || meta.maxExampleChars < 0)) throw new Error('profile.json maxExampleChars must be a nonnegative integer');
  }
  const maxExampleChars = meta.maxExampleChars ?? 12000;
  const exampleFiles = files.filter(f => /^examples\/[^/]+\.md$/.test(f.path));
  const examples = exampleFiles.map(f => `### ${f.path}\n${f.bytes.toString('utf8')}`).join('\n\n').slice(0,maxExampleChars);
  const hasDir = part => existsSync(join(dir,part)) && lstatSync(join(dir,part)).isDirectory();
  const practicesFile = byPath.has('practices.md') ? join(dir,'practices.md') : null;
  let corpusDir = hasDir('corpus') ? join(dir,'corpus') : null;
  if (meta.corpusDir !== undefined) {
    if (typeof meta.corpusDir !== 'string' || !meta.corpusDir.trim() || meta.corpusDir.includes('\0') ||
        !(meta.corpusDir.startsWith('~/') || isAbsolute(meta.corpusDir))) {
      throw new Error('profile.json corpusDir must be an absolute path or one under ~/');
    }
    corpusDir = expandHome(meta.corpusDir);
    let directory = false;
    try { directory = statSync(corpusDir).isDirectory(); } catch { /* Missing or inaccessible directories are invalid. */ }
    if (!directory) throw new Error('profile.json corpusDir must name an existing directory');
  }
  const skillsDir = hasDir('skills') ? join(dir,'skills') : null;
  const parts = [practicesFile && 'practices', exampleFiles.length && 'examples', corpusDir && 'corpus', skillsDir && 'skills',
    meta.mcpServers?.length && 'mcpServers', meta.model && 'model'].filter(Boolean);
  return { name, dir, hash: hashFiles(files), parts, practicesFile, practices: byPath.get('practices.md')?.toString('utf8') ?? '',
    examples, corpusDir, skillsDir, provider: meta.provider ?? null, model: meta.model ?? null, mcpServers: meta.mcpServers ?? null, maxExampleChars };
}

/** Include Orbit's shipped profiles unless the project overrides them; list names and hashes without revealing contents. */
export function listProfiles({ main, config = {} }) {
  const root = config.profilesDir ?? join(main,'.orbit','socrates');
  const names = new Set(Object.keys(SHIPPED_DIRS));
  if (existsSync(root)) for (const entry of readdirSync(root,{withFileTypes:true})) {
    if ((entry.isDirectory() || entry.isSymbolicLink()) && validProfileName(entry.name)) names.add(entry.name);
  }
  return [...names].sort().map(name => {
    const p = loadProfile({main,config,name});
    return {name:p.name,hash:p.hash,parts:p.parts};
  });
}
