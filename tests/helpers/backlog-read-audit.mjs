// Preloaded by the suite: an unnamed task read by an unlisted test invalidates the fast-path coverage inventory.
// Observe file access rather than trying to infer arbitrary JavaScript data flow from test source.
import fs from 'node:fs';
import children from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BACKLOG_INTEGRITY_TESTS } from '../../chain/base-verdict.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const reader = process.env.ORBIT_BACKLOG_READ_TEST || relative(root, resolve(process.argv[1] ?? '')).replaceAll('\\', '/');
if (/^tests\/.*\.test\.[cm]?js$/.test(reader) && !['tests/scan.test.mjs', ...BACKLOG_INTEGRITY_TESTS].includes(reader)) {
  const read = fs.readFileSync, list = fs.readdirSync;
  // Child Node processes retain the originating test and preload, including reads performed with node -e.
  process.env.ORBIT_BACKLOG_READ_TEST = reader;
  // --require preserves CommonJS entry scripts with nonstandard extensions; --import changes their loader.
  const compat = process.features.require_module ? '' : '--experimental-require-module ';
  const preload = `${compat}--require=${JSON.stringify(fileURLToPath(import.meta.url))}`;
  if (!(process.env.NODE_OPTIONS ?? '').includes(preload)) process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} ${preload}`.trim();
  // An explicitly sanitized child has no originating test. Do not leave our bootstrap behind in that env:
  // require preloads consult cwd's package.json, which may intentionally be malformed in a CLI fixture.
  for (const name of ['spawn', 'spawnSync', 'fork', 'exec', 'execSync', 'execFile', 'execFileSync']) {
    const original = children[name];
    const wrapped = function (...args) {
      const i = args.findIndex(arg => arg && typeof arg === 'object' && !Array.isArray(arg) && arg.env);
      const options = args[i];
      if (options?.env && !options.env.ORBIT_BACKLOG_READ_TEST && options.env.NODE_OPTIONS?.includes(preload)) {
        const env = { ...options.env }, rest = env.NODE_OPTIONS.replace(preload, '').trim();
        if (rest) env.NODE_OPTIONS = rest; else delete env.NODE_OPTIONS;
        args[i] = { ...options, env };
      }
      return original.apply(this, args);
    };
    for (const key of Reflect.ownKeys(original).filter(k => !['name', 'length', 'prototype', 'arguments', 'caller'].includes(k)))
      Object.defineProperty(wrapped, key, Object.getOwnPropertyDescriptor(original, key));
    children[name] = wrapped;
  }
  let sources;
  function audit(path, directory = false) {
    if (path instanceof URL) path = fileURLToPath(path);
    if (Buffer.isBuffer(path)) path = path.toString();
    if (typeof path !== 'string') return;
    const file = relative(root, resolve(path)).replaceAll('\\', '/');
    if (directory && /^backlog(?:\/archive)?\/?$/.test(file)) {
      for (const entry of list(resolve(path), { recursive: true, withFileTypes: true }))
        if (entry.isFile()) audit(resolve(entry.parentPath, entry.name));
      return;
    }
    const id = /^backlog\/(?:archive\/)?([a-z]{1,3}-[a-z0-9]{12})\.md$/i.exec(file)?.[1].toLowerCase();
    if (!id) return;
    // Read once, lazily: most suite files never read this repository's own tasks. As with suiteNamedTasks,
    // any mention anywhere under tests/ counts, including comments and fixtures, case-insensitively.
    sources ??= list(new URL('tests/', new URL('../..', import.meta.url)), { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile()).map(entry => read(resolve(entry.parentPath, entry.name), 'utf8').toLowerCase()).join('\n');
    if (!sources.includes(id)) throw new Error(`${reader} reads unnamed task ${id}; add the reader to BACKLOG_INTEGRITY_TESTS or name the task under tests/`);
  }
  function wrap(original, directory) {
    const wrapped = function (path, ...args) { audit(path, directory); return original.call(this, path, ...args); };
    Object.assign(wrapped, original);
    if (typeof original.native === 'function') wrapped.native = wrap(original.native, directory);
    return wrapped;
  }
  for (const name of ['readFile', 'open', 'access', 'stat', 'lstat', 'realpath', 'readdir', 'opendir']) {
    const directory = name === 'readdir' || name === 'opendir', promise = fs.promises[name];
    fs[`${name}Sync`] = wrap(fs[`${name}Sync`], directory);
    fs[name] = wrap(fs[name], directory);
    fs.promises[name] = async function (path, ...args) { audit(path, directory); return promise.call(this, path, ...args); };
  }
  const exists = fs.existsSync;
  fs.existsSync = function (path) { audit(path); return exists.call(this, path); };
  syncBuiltinESMExports();
}
