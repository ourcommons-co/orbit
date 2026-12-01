// Opt-in execution/read probe. Never loaded by ordinary affected selection.
import fs from 'node:fs';
import children from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
const preload = `--require=${JSON.stringify(self)}`;
const isTest = path => /^tests\/.+\.test\.[cm]?[jt]sx?$/.test(path);
const slash = path => path.replaceAll('\\', '/');
const rel = (root, path) => slash(relative(root, resolve(path)));

// A test's own V8 file remains in the initial directory. Descendants inherit a per-test
// directory even when fixture helpers strip ORBIT_*; their executed scripts remain attributable.
if (process.env.ORBIT_MEASURE_DIR && process.env.NODE_V8_COVERAGE) {
  const dir = process.env.ORBIT_MEASURE_DIR, root = process.env.ORBIT_MEASURE_ROOT;
  const reader = process.env.ORBIT_MEASURE_TEST || rel(root, process.argv[1] || '');
  if (isTest(reader) && !process.execArgv.includes('--test')) {
    const write = fs.writeFileSync, append = fs.appendFileSync;
    const stem = join(dir, `process-${process.pid}-${randomUUID()}`);
    write(`${stem}.json`, JSON.stringify({ pid: process.pid, startedAt: Date.now(), reader, primary: !process.env.ORBIT_MEASURE_TEST }));
    const childDir = join(dir, 'children', encodeURIComponent(reader));
    fs.mkdirSync(childDir, { recursive: true });
    process.env.NODE_V8_COVERAGE = childDir;
    process.env.ORBIT_MEASURE_TEST = reader;
    process.once('exit', code => write(`${stem}.end`, JSON.stringify({ code })));
    const seen = new Set();
    const observe = path => {
      if (path instanceof URL) { if (path.protocol !== 'file:') return; path = fileURLToPath(path); }
      if (Buffer.isBuffer(path)) path = path.toString();
      if (typeof path !== 'string') return;
      const file = rel(root, path);
      if (file.startsWith('../') || file === '..' || seen.has(file)) return;
      seen.add(file);
      append(`${stem}.reads`, `${JSON.stringify(file)}\n`);
    };
    for (const name of ['readFileSync', 'readFile', 'openSync', 'open', 'createReadStream']) {
      const original = fs[name];
      fs[name] = function (path, ...args) { observe(path); return original.call(this, path, ...args); };
    }
    for (const name of ['readFile', 'open']) {
      const original = fs.promises[name];
      fs.promises[name] = function (path, ...args) { observe(path); return original.call(this, path, ...args); };
    }
    // Respect explicit environment isolation, as the backlog-read audit does. V8 tracing can
    // continue through NODE_V8_COVERAGE, but the read probe must not leak into sanitized children.
    for (const name of ['spawn', 'spawnSync', 'fork', 'exec', 'execSync', 'execFile', 'execFileSync']) { // safety-allow: wraps existing child APIs to preserve environment isolation; no new shell invocation
      const original = children[name];
      const wrapped = function (...args) {
        const i = args.findIndex(arg => arg && typeof arg === 'object' && !Array.isArray(arg) && arg.env);
        const options = args[i];
        if (options?.env && !options.env.ORBIT_MEASURE_DIR && options.env.NODE_OPTIONS?.includes(preload)) {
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
    syncBuiltinESMExports();
  }
}

export const BLIND_SPOTS = Object.freeze([
  'Files read by shell children and other non-Node processes are not observed.',
  'Children that replace NODE_OPTIONS or NODE_V8_COVERAGE, workers and detached processes may escape attribution or finish after collection.',
  'Sanitized Node children retain execution coverage only when NODE_V8_COVERAGE survives; their filesystem reads are not observed.',
  'Native/internal filesystem reads, file descriptors and fixture copies outside the repository are not attributed.',
  'Reads include attempted opens and source inspection; execution or a read does not prove a test will fail when the file changes.',
  'Expected failing or killed test children may produce no coverage; suite success does not imply every child was traced.',
  'Only paths exercised on this platform and run are observed; unexecuted branches are not measured.',
]);

/** Run the repository test script once, retaining logs/raw evidence in a fresh temporary directory. */
export function measureSelection({ root, expectedTests, select, runtime }) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'orbit-test-measure-'));
  const coverageDir = join(dir, 'coverage');
  fs.mkdirSync(coverageDir);
  const log = join(dir, 'suite.log'), fd = fs.openSync(log, 'w');
  console.error(`test affected: measuring npm test; log ${log}`);
  let suite;
  try {
    const compat = process.features.require_module ? '' : '--experimental-require-module ';
    suite = children.spawnSync('npm', ['test'], {
      cwd: root, stdio: ['ignore', fd, fd],
      env: { ...process.env, ORBIT_MEASURE_ROOT: root, ORBIT_MEASURE_DIR: dir,
        ORBIT_MEASURE_TEST: '', NODE_V8_COVERAGE: coverageDir,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} ${compat}${preload}`.trim() },
    });
  } finally { fs.closeSync(fd); }
  return collectMeasurement({ root, dir, expectedTests, select, runtime, suite });
}

/** Aggregate one run; process instances, not reusable OS PIDs, own read records. */
export function collectMeasurement({ root, dir, expectedTests, select, runtime, suite }) {
  const coverageDir = join(dir, 'coverage'), log = join(dir, 'suite.log');
  const issues = [], pairs = new Map(), completed = new Set(), processes = new Map();
  const add = (file, test, kind) => {
    if (resolve(root, file) === self) return; // The measurement preload itself is not a product dependency.
    if (!(runtime.test(file) || /^(?:experiments|experimental)\//.test(file)) || !fs.existsSync(join(root, file))) return;
    const key = `${file}\0${test}`;
    if (!pairs.has(key)) pairs.set(key, { module: file, test, observed: [] });
    const pair = pairs.get(key);
    if (!pair.observed.includes(kind)) pair.observed.push(kind);
  };
  if (suite.error || suite.signal || suite.status !== 0) issues.push(`suite failed: ${suite.error?.message || suite.signal || `exit ${suite.status}`}`);
  for (const name of fs.readdirSync(dir).filter(n => /^process-\d+-[a-f0-9-]+\.json$/.test(n))) {
    const stem = join(dir, name.slice(0, -5));
    try {
      const { pid, startedAt, reader, primary } = JSON.parse(fs.readFileSync(join(dir, name), 'utf8'));
      if (!isTest(reader) || !Number.isInteger(pid) || !Number.isFinite(startedAt)) throw new Error('invalid test attribution');
      const instances = processes.get(String(pid)) || [];
      instances.push({ reader, primary, startedAt });
      processes.set(String(pid), instances);
      if (primary) {
        const end = JSON.parse(fs.readFileSync(`${stem}.end`, 'utf8'));
        if (end.code !== 0) issues.push(`${reader}: process ${pid} exited ${end.code}`);
        else completed.add(reader);
      }
      if (fs.existsSync(`${stem}.reads`)) for (const line of fs.readFileSync(`${stem}.reads`, 'utf8').trim().split('\n').filter(Boolean)) add(JSON.parse(line), reader, 'read');
    } catch (e) { issues.push(`${name}: incomplete trace: ${e.message}`); }
  }
  const covered = new Set();
  const collect = (path, inheritedReader = null) => {
    if (!fs.existsSync(path)) return;
    for (const entry of fs.readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) { collect(full, decodeURIComponent(entry.name)); continue; }
      const match = /^coverage-(\d+)-(\d+)-\d+\.json$/.exec(entry.name);
      if (!match) continue;
      const [, pid, timestamp] = match;
      // Coverage is flushed before an OS PID can be reused. Choose the latest instance
      // that had started at that flush; inherited per-test directories are authoritative.
      const instance = (processes.get(pid) || []).filter(p => p.startedAt <= Number(timestamp))
        .sort((a, b) => b.startedAt - a.startedAt)[0];
      const reader = inheritedReader || instance?.reader;
      // npm and the test runner are orchestration, not originating tests.
      if (!reader || !isTest(reader)) continue;
      try {
        const data = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (!Array.isArray(data.result)) throw new Error('missing V8 result');
        if (!inheritedReader && instance?.primary) covered.add(reader);
        for (const script of data.result) {
          if (!script.url.startsWith('file:') || !script.functions.some(fn => fn.ranges.some(range => range.count > 0))) continue;
          add(rel(root, fileURLToPath(script.url)), reader, 'execution');
        }
      } catch (e) { issues.push(`${entry.name}: incomplete coverage: ${e.message}`); }
    }
  };
  collect(coverageDir); collect(join(dir, 'children'));
  for (const test of expectedTests) {
    if (!completed.has(test) || !covered.has(test)) issues.push(`${test}: missing completed test trace or execution coverage`);
  }
  if (!expectedTests.length) issues.push('no test files discovered');
  const unselected = [], experimental = [];
  const selections = new Map();
  for (const pair of [...pairs.values()].sort((a, b) => a.module.localeCompare(b.module) || a.test.localeCompare(b.test))) {
    pair.observed.sort();
    if (/^(?:experiments|experimental)\//.test(pair.module)) { experimental.push(pair); continue; }
    if (!selections.has(pair.module)) selections.set(pair.module, new Set(select(pair.module)));
    if (!selections.get(pair.module).has(pair.test)) unselected.push(pair);
  }
  const byRoot = {};
  for (const pair of unselected) { const root = pair.module.split('/')[0]; byRoot[root] = (byRoot[root] || 0) + 1; }
  const report = { complete: issues.length === 0, suiteExit: suite.status, issues, traceDirectory: dir, log,
    observedPairs: pairs.size, tracedTests: completed.size, unselected, byRoot, experimental, blindSpots: BLIND_SPOTS };
  fs.writeFileSync(join(dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}
