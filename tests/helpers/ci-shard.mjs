// Keep the current file list authoritative; recorded durations only determine placement.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';

const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function partition(files, durations, total = 2, shard1OverheadMs = 0) {
  if (!Number.isInteger(total) || total < 1 || total > files.length || new Set(files).size !== files.length) {
    throw new Error('shards require unique files and a positive count no larger than the file count');
  }
  const measured = files.filter(f => Object.hasOwn(durations, f)).map(f => durations[f]);
  if (measured.some(ms => typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0)) {
    throw new Error('recorded durations must be finite positive milliseconds');
  }
  if (typeof shard1OverheadMs !== 'number' || !Number.isFinite(shard1OverheadMs) || shard1OverheadMs < 0) {
    throw new Error('shard 1 overhead must be finite nonnegative milliseconds');
  }
  measured.sort((a, b) => a - b);
  const middle = Math.floor(measured.length / 2);
  const fallback = measured.length ? (measured[(measured.length - 1) >> 1] + measured[middle]) / 2 : 1000;
  const weight = f => Object.hasOwn(durations, f) ? durations[f] : fallback;
  const shards = Array.from({ length: total }, (_, i) => ({ files: [], duration_ms: i === 0 ? shard1OverheadMs : 0 }));
  for (const file of [...files].sort((a, b) => weight(b) - weight(a) || compare(a, b))) {
    const shard = shards.reduce((lightest, next) => next.duration_ms < lightest.duration_ms ? next : lightest);
    shard.files.push(file);
    shard.duration_ms += weight(file);
  }
  // Keep duration_ms a functional-only prediction for existing timing consumers.
  shards[0].duration_ms -= shard1OverheadMs;
  for (const shard of shards) shard.files.sort(compare);
  return shards;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(process.argv[2] ?? '');
    if (!match) throw new Error('usage: node tests/helpers/ci-shard.mjs <index>/<total> <test files...>');
    const index = Number(match[1]), total = Number(match[2]);
    if (index > total) throw new Error('shard index exceeds total');
    const { duration_ms, shard1_overhead } = JSON.parse(readFileSync(new URL('../fixtures/ci-timings.json', import.meta.url), 'utf8'));
    const offset = shard1_overhead?.duration_ms ?? 0;
    const shard = partition(process.argv.slice(3), duration_ms, total, offset)[index - 1];
    const overhead_ms = index === 1 ? offset : 0;
    // A comment is valid TAP, and makes the prediction and exact selection visible in the run log.
    console.log(`# CI_SHARD ${JSON.stringify({ index, total, ...shard, overhead_ms,
      predicted_total_ms: shard.duration_ms + overhead_ms, parallelism: availableParallelism() })}`);
    // A large offset can leave a small selection empty; bare --test would discover other files.
    if (shard.files.length) {
      const reporter = fileURLToPath(new URL('./ci-timings.mjs', import.meta.url));
      const audit = fileURLToPath(new URL('./backlog-read-audit.mjs', import.meta.url));
      const result = spawnSync(process.execPath, ['--import', audit, '--test', '--test-reporter=tap', '--test-reporter-destination=stdout',
        `--test-reporter=${reporter}`, '--test-reporter-destination=stdout', ...shard.files], { stdio: 'inherit' });
      if (result.error) throw result.error;
      process.exitCode = result.status ?? 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
