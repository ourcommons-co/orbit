// task-readiness.mjs: 8 zero-LLM machine-checkable "Well-Scoped Task" predicates enforced before unattended drain launch.
//
// Predicates:
//   1. Size & write-set cap: points <= 3 and 1 <= effects.writes.length <= 12 narrow paths/globs (no bare ** wildcard).
//   2. Write-set disjointness + BARRIER_FILES serialization against concurrently live workers; a bugbash fix whose
//      write set is only its pending reproducer test runs alone.
//   3. Executable fails-first AC checks: at least one runnable check, local timeout <= 60s when set, no unguarded --test-name-pattern trap.
//   4. Input freshness & existence: spec.inputs (kind: path) exist at base, and spec age < 14 days (when enforceFreshness is set).
//   5. Explicit constraints + post-run scope_escape verifier (diff files outside effects.writes + allowed extras).
//   6. Pre-launch capabilities.required match against the target harness.
//   7. Hermetic offline verifiability: tasks declaring staging-db or macos-only route to manual queue off unattended drain.
//   8. Path-derived consequence: high auto-promotion when effects.writes matches protected globs.

import { pendingCriterion } from '../plugin/lib/bugbash-reproducer.mjs';

export const MAX_UNATTENDED_POINTS = 3;
export const MAX_WRITE_PATHS = 12;
export const MAX_SPEC_AGE_DAYS = 14;
export const MAX_LOCAL_CHECK_TIMEOUT_S = 60;

export const BARRIER_FILES = Object.freeze([
  'CHANGELOG.md',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'authorization-surface-manifest.json',
]);

export const DEFAULT_HIGH_GLOBS = Object.freeze([
  '.githooks/**',
  '.github/workflows/**',
  'plugin/hooks/**',
  'plugin/lib/rule-guard.mjs',
  'plugin/lib/installed.mjs',
  'lib/router/**',
  'lib/adopt.mjs',
  'ops/land*.mjs',
  'ops/test_affected.mjs',
  '.orbit/config.json',
  '**/migrations/**',
  '**/auth/**',
]);

export const MANUAL_CAPABILITIES = Object.freeze(['staging-db', 'macos-only']);
export const UNSUPPORTED_HEADLESS_CAPABILITIES = Object.freeze(['browser', 'prod-db-guard']);
export const ALLOWED_SCOPE_EXTRAS = Object.freeze(['backlog/**', 'changelog.d/**']);

const globToRegExp = (pattern) => {
  const clean = String(pattern ?? '').replace(/^\.\//, '').replace(/\/+$/, '');
  let re = '^';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '*' && clean[i + 1] === '*') {
      if (clean[i + 2] === '/') { re += '(?:.*/)?'; i += 2; }
      else { re += '.*'; i += 1; }
    } else if (ch === '*') {
      re += '[^/]*';
    } else if (ch === '?') {
      re += '[^/]';
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`${re}$`);
};

/** Whether a concrete repo-relative file path matches a narrow path or glob pattern. */
export function matchesGlob(pattern, filePath) {
  const p = String(pattern ?? '').replace(/^\.\//, '').replace(/\/+$/, '');
  const f = String(filePath ?? '').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!p || !f) return false;
  if (p === f || f.startsWith(`${p}/`)) return true;
  return globToRegExp(p).test(f);
}

const staticPrefix = (pattern) => {
  const clean = String(pattern ?? '').replace(/^\.\//, '');
  const idx = clean.search(/[*?[{]/);
  return idx === -1 ? clean.replace(/\/+$/, '') : clean.slice(0, idx).replace(/\/+$/, '');
};

/** Conservative overlap check between two write patterns (concrete paths or globs). */
export function globsOverlap(a, b) {
  const ca = String(a ?? '').replace(/^\.\//, '').replace(/\/+$/, '');
  const cb = String(b ?? '').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!ca || !cb) return false;
  if (ca === cb || matchesGlob(ca, cb) || matchesGlob(cb, ca)) return true;
  // Leading `**/` patterns (e.g. `**/migrations/**`) only overlap when their named segment appears in the other pattern.
  const leadA = /^\*\*\/([^/*?]+)(?:\/|$)/.exec(ca);
  const leadB = /^\*\*\/([^/*?]+)(?:\/|$)/.exec(cb);
  if (leadA && !leadB) return cb.split('/').includes(leadA[1]) || cb === '**';
  if (leadB && !leadA) return ca.split('/').includes(leadB[1]) || ca === '**';
  if (leadA && leadB) return leadA[1] === leadB[1];
  const pa = staticPrefix(ca), pb = staticPrefix(cb);
  if (!pa || !pb) return true;
  if (pa === pb || pa.startsWith(`${pb}/`) || pb.startsWith(`${pa}/`)) {
    // Only overlap if the shorter prefix actually has a wildcard covering the longer one.
    if (pa === pb) return true;
    const shorter = pa.length < pb.length ? ca : cb;
    const longer = pa.length < pb.length ? cb : ca;
    return shorter.includes('*') || matchesGlob(shorter, longer);
  }
  return false;
}

/** Whether a pattern touches any configured barrier file. */
export function touchesBarrier(writes = [], barrierFiles = BARRIER_FILES) {
  const hits = [];
  for (const w of writes) {
    for (const b of barrierFiles) {
      if (matchesGlob(w, b) || String(w).endsWith(`/${b}`) || String(w) === b) hits.push(b);
    }
  }
  return [...new Set(hits)];
}

/** Predicate 8: path-derived consequence: high auto-promotion. */
export function effectiveConsequence(row, highGlobs = DEFAULT_HIGH_GLOBS) {
  const declared = row?.spec?.consequence ?? 'low';
  if (declared === 'high') return { consequence: 'high', promoted: false, matched: [] };
  const writes = Array.isArray(row?.spec?.effects?.writes) ? row.spec.effects.writes : [];
  const matched = [];
  for (const w of writes) {
    if (highGlobs.some((g) => globsOverlap(g, w))) matched.push(w);
  }
  return matched.length ? { consequence: 'high', promoted: true, matched } : { consequence: declared, promoted: false, matched: [] };
}

/** Predicate 5 (post-run): flag diff files outside declared effects.writes + allowed extras. */
export function checkScopeEscape(diffFiles = [], writes = [], allowedExtras = ALLOWED_SCOPE_EXTRAS) {
  if (!Array.isArray(writes) || !writes.length) return { escaped: false, files: [] };
  const allowed = [...writes, ...allowedExtras];
  const outside = diffFiles.filter((f) => !allowed.some((p) => matchesGlob(p, f)));
  return { escaped: outside.length > 0, files: outside };
}

/**
 * The pending reproducer tests a task's criteria name (`node --test <t> && ! grep -q bugbash-pending <t>`, the form
 * bugbash approve writes under any bugbash.pendingTest.dir), and whether its write set is only those: a bugbash fix
 * whose target files nobody named, so no write-set check can tell what it will touch.
 */
export function pendingTestsOf(row) {
  const criteria = Array.isArray(row?.acceptance_criteria) ? row.acceptance_criteria : [];
  return [...new Set(criteria.map((a) => pendingCriterion(a?.check?.command)?.test).filter(Boolean))];
}
export function pendingTestOnly(writes, row) {
  const pending = pendingTestsOf(row);
  return Array.isArray(writes) && writes.length > 0 && pending.length > 0 && writes.every((w) => pending.includes(w));
}

/**
 * Evaluate all 8 zero-LLM well-scoped predicates for a task before unattended drain launch.
 * Returns { ok, reasons: [{ code, detail }], consequence: { consequence, promoted, matched } }.
 */
export function checkWellScoped(row, {
  liveWrites = [],
  liveCount = 0,
  harness = 'claude',
  supportedCapabilities = null,
  exists = null,
  now = Date.now(),
  enforceFreshness = false,
  barrierFiles = BARRIER_FILES,
  highGlobs = DEFAULT_HIGH_GLOBS,
} = {}) {
  const reasons = [];
  const add = (code, detail) => reasons.push({ code, detail });
  const spec = row?.spec && typeof row.spec === 'object' ? row.spec : null;
  const writes = Array.isArray(spec?.effects?.writes) ? spec.effects.writes : [];

  // 1. Size & write-set cap
  if (Number.isFinite(row?.points) && row.points > MAX_UNATTENDED_POINTS) {
    add('oversized_points', `points ${row.points} exceeds unattended cap ${MAX_UNATTENDED_POINTS}; split before drain`);
  }
  if (spec) {
    if (writes.length < 1 || writes.length > MAX_WRITE_PATHS) {
      add('writes_cap', `effects.writes has ${writes.length} path(s); unattended drain requires 1..${MAX_WRITE_PATHS}`);
    }
    const tooBroad = writes.filter((w) => /^\*\*?(?:\/\*\*)?$/.test(String(w).trim()));
    if (tooBroad.length) add('writes_too_broad', `effects.writes contains unscoped wildcard: ${tooBroad.join(', ')}`);
  }

  // 2. Write-set disjointness + BARRIER_FILES serialization
  if (writes.length) {
    const conflicts = [];
    for (const live of liveWrites) {
      for (const w of writes) {
        if (live.writes?.some((lw) => globsOverlap(w, lw))) conflicts.push(`${live.task} (${w})`);
      }
    }
    if (conflicts.length) add('write_overlap', `effects.writes overlaps live worker(s): ${[...new Set(conflicts)].join(', ')}`);
    // A pending-reproducer-only bugbash fix runs alone: its real targets are unknown until it runs. A live entry may
    // carry its task's acceptance_criteria, so a live pending-only worker holds back the rest the same way.
    const live = liveCount > 0 || liveWrites.length > 0;
    const pendingLive = liveWrites.filter((lw) => pendingTestOnly(lw.writes, lw)).map((lw) => lw.task);
    if (live && pendingTestOnly(writes, row)) {
      add('write_overlap', `effects.writes names its pending reproducer only (${writes.join(', ')}): it runs alone while ${Math.max(liveCount, liveWrites.length)} worker(s) are live`);
    } else if (pendingLive.length) {
      add('write_overlap', `live worker(s) ${pendingLive.join(', ')} name their pending reproducer only: their targets are unknown, so nothing runs beside them`);
    }
    const barriers = touchesBarrier(writes, barrierFiles);
    if (barriers.length && (liveCount > 0 || liveWrites.length > 0)) {
      const liveTouchesBarrier = liveWrites.some((lw) => touchesBarrier(lw.writes ?? [], barrierFiles).length > 0);
      // Only serialize against another live barrier task (or when liveCount > 0 without write metadata).
      if (liveTouchesBarrier || (liveCount > 0 && liveWrites.length === 0)) {
        add('barrier_serialization', `touches barrier file(s) ${barriers.join(', ')} while ${Math.max(liveCount, liveWrites.length)} worker(s) are live`);
      }
    }
  }

  // 3. Executable fails-first AC checks
  const criteria = Array.isArray(row?.acceptance_criteria) ? row.acceptance_criteria : [];
  const checks = criteria.map((a) => a?.check).filter((c) => c && typeof c.command === 'string' && c.command.trim());
  if (criteria.length > 0 && checks.length === 0) {
    add('no_executable_check', 'at least one acceptance criterion must carry a runnable check command');
  }
  for (const a of criteria) {
    const cmd = a?.check?.command ?? '';
    if (!cmd) continue;
    // Detect unguarded `node --test --test-name-pattern ...` without a test file path (passes trivially on 0 matches).
    if (/--test-name-pattern/.test(cmd) && !/\btests\/\S+\.test\.m?js\b/.test(cmd)) {
      add('passes_early_check', `${a.id ?? 'AC'}: --test-name-pattern without an explicit tests/*.test.mjs file can pass with 0 tests`);
    }
    if (Number.isFinite(a?.check?.timeout_s) && a.check.timeout_s > MAX_LOCAL_CHECK_TIMEOUT_S && !/npm test|ci-ok/.test(cmd)) {
      add('check_timeout_high', `${a.id ?? 'AC'}: local check timeout_s ${a.check.timeout_s}s exceeds ${MAX_LOCAL_CHECK_TIMEOUT_S}s`);
    }
  }

  // 4. Input freshness & existence
  if (spec && Array.isArray(spec.inputs) && exists) {
    for (const inp of spec.inputs) {
      if (inp?.kind === 'path' && !inp.from && !exists(inp.ref)) {
        add('missing_input', `spec.inputs path ${inp.ref} does not exist at base`);
      }
    }
  }
  if (enforceFreshness && spec) {
    const stamp = spec.verified_at || row?.created;
    const ms = stamp ? Date.parse(stamp) : NaN;
    if (Number.isFinite(ms) && (now - ms) > MAX_SPEC_AGE_DAYS * 86_400_000) {
      add('stale_spec', `task spec timestamp ${stamp} is older than ${MAX_SPEC_AGE_DAYS} days; re-verify before unattended drain`);
    }
  }

  // 6 & 7. Pre-launch capabilities.required match & hermetic offline verifiability
  const reqCaps = Array.isArray(spec?.capabilities?.required) ? spec.capabilities.required : [];
  const manual = reqCaps.filter((c) => MANUAL_CAPABILITIES.includes(c));
  if (manual.length) {
    add('manual_only', `requires non-hermetic capability ${manual.join(', ')}; route off unattended drain to manual queue`);
  }
  const unsupported = supportedCapabilities
    ? reqCaps.filter((c) => !MANUAL_CAPABILITIES.includes(c) && !supportedCapabilities.includes(c))
    : reqCaps.filter((c) => UNSUPPORTED_HEADLESS_CAPABILITIES.includes(c));
  if (unsupported.length) {
    add('capability_unsupported', `harness ${harness} lacks required capability: ${unsupported.join(', ')}`);
  }

  // 8. Path-derived consequence: high auto-promotion
  const consequence = effectiveConsequence(row, highGlobs);
  return { ok: reasons.length === 0, reasons, consequence };
}
