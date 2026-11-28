// Independent host-contention controls for Ops timing tests. The runtime under test never calibrates itself.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { hermeticEnv } from './hermetic-env.mjs';
import { exited } from './child-status.mjs';

const ROOT = new URL('../..', import.meta.url);
export const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const IDLE_NODE_START = 100;
function validTiming(value, label) {
  assert.ok(Number.isFinite(value) && value > 0, `${label}: expected a finite positive timing sample, got ${value}`);
}

// Each shell sample is bracketed by independent controls. Use the faster neighbour so a single slow control
// cannot excuse a slow operation. Normalize each pair before taking the median: load may change mid-measurement.
export function sampleCalibration({ samples }) {
  assert.ok(Array.isArray(samples) && samples.length >= 20, 'timing calibration: expected at least 20 samples');
  const scales = [], normalized = [], controls = [];
  for (const [i, sample] of samples.entries()) {
    for (const key of ['elapsed', 'before', 'after']) validTiming(sample?.[key], `timing calibration sample ${i} ${key}`);
    const control = Math.min(sample.before, sample.after);
    const scale = Math.max(1, Math.ceil(control / IDLE_NODE_START));
    controls.push(control); scales.push(scale); normalized.push(sample.elapsed / scale);
  }
  return { scale: median(scales), normalizedMedian: median(normalized), nodeStart: median(controls) };
}

/** Run cmd n times; the wall-clock median, min and max in ms, and the last run. */
export function timed(n, cmd, args, { env = hermeticEnv(), cwd = ROOT, input } = {}) {
  const times = []; let last;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    last = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', input });
    times.push(performance.now() - t0);
    exited(last);
  }
  return { median: median(times), min: Math.min(...times), max: Math.max(...times), last };
}

/** A fresh control before and after each shell run; the after-control is the next run's before-control. */
export function timedCalibrated(n, cmd, args, options, measure = timed) {
  const probe = () => {
    const result = measure(1, process.execPath, ['-e', '0']);
    assert.ok(!result?.last?.error && !result?.last?.signal, 'timing calibration subprocess failed');
    assert.equal(result?.last?.status, 0, `timing calibration subprocess failed: ${result?.last?.error ?? result?.last?.signal ?? result?.last?.stderr}`);
    validTiming(result.median, 'timing calibration subprocess');
    return result.median;
  };
  const samples = []; let before = probe(), last;
  for (let i = 0; i < n; i++) {
    const result = measure(1, cmd, args, options);
    last = result.last;
    assert.equal(last?.status, 0, `timed subprocess failed: ${last?.error ?? last?.signal ?? last?.stderr}`);
    const after = probe();
    samples.push({ elapsed: result.median, before, after });
    before = after;
  }
  const times = samples.map(s => s.elapsed);
  return { median: median(times), min: Math.min(...times), max: Math.max(...times), last,
    calibration: sampleCalibration({ samples }) };
}

export function assertBudget(result, budget, label) {
  assert.ok(result.median < budget * result.calibration.scale,
    `${label}: raw median ${result.median} ms exceeds ${budget} ms ×${result.calibration.scale}`);
  assert.ok(result.calibration.normalizedMedian < budget,
    `${label}: normalized median ${result.calibration.normalizedMedian} ms exceeds ${budget} ms idle budget`);
}

function validControl(control) {
  assert.ok(!control?.error && !control?.signal, 'timing calibration subprocess failed');
  assert.equal(control?.status, 0, `timing calibration subprocess failed: ${control?.error ?? control?.signal ?? control?.status}`);
  validTiming(control?.start, 'control start');
  validTiming(control?.end, 'control end');
  validTiming(control.end - control.start, 'control duration');
}

// Nonblocking, bounded no-op starts: blocking the observer would inflate the publication delay being measured.
export function asyncControl() {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const child = spawn(process.execPath, ['-e', '0'], { env: hermeticEnv(), stdio: 'ignore', timeout: 5000 });
    child.once('error', reject);
    child.once('close', (status, signal) => resolve({ start, end: Date.now(), status, signal }));
  });
}

// Establish a control before starting the collector and finish the in-flight control after observation ends.
// Sequential probes cover the entire interval without blocking the collector's polling loop.
export async function withFreshnessControls(run, probe = asyncControl) {
  const controls = [];
  const sample = async () => { const c = await probe(); validControl(c); controls.push(c); };
  await sample();
  let stopped = false, failure;
  const sampling = (async () => { while (!stopped) await sample(); })().catch(error => { failure = error; });
  let result;
  try { result = await run(); }
  finally { stopped = true; await sampling; }
  if (failure) throw failure;
  return { ...result, controls };
}

// Each completion-to-completion segment uses the faster neighbouring no-op start, as synchronous samples do.
// Integrate only the part between this fetch's end and this row's observation; pre-fetch contention and the
// other row's interval cannot lend it a larger budget. Idle portions keep charging at the unscaled rate.
export function intervalCalibration({ start, end, controls }) {
  validTiming(start, 'interval start'); validTiming(end, 'interval end');
  assert.ok(end >= start, 'timing calibration: reversed interval');
  assert.ok(Array.isArray(controls) && controls.length >= 2, 'timing calibration: missing interval controls');
  for (const [i, c] of controls.entries()) {
    validControl(c);
    if (i) assert.ok(c.start >= controls[i - 1].end, 'timing calibration: overlapping or unordered controls');
  }
  assert.ok(controls[0].end <= start && controls.at(-1).end >= end, 'timing calibration: controls do not cover interval');
  let normalized = 0;
  const used = [];
  for (let i = 1; i < controls.length; i++) {
    const before = controls[i - 1], after = controls[i];
    const duration = Math.max(0, Math.min(end, after.end) - Math.max(start, before.end));
    if (!duration) continue;
    const control = Math.min(before.end - before.start, after.end - after.start);
    const scale = Math.max(1, Math.ceil(control / IDLE_NODE_START));
    // Scheduling gaps between probes are unmeasured: charge them as idle, never as evidence of load.
    const gap = Math.max(0, Math.min(end, after.start) - Math.max(start, before.end));
    normalized += gap + (duration - gap) / scale;
    used.push(control);
  }
  return { elapsed: end - start, normalized, nodeStart: used.length ? median(used) : null };
}
