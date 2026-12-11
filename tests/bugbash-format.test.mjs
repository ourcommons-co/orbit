import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildBugfixSpec, formatPlan, parsePlan, validatePlan } from '../ops/bugbash_format.mjs';
import { BUGBASH_MAX_ATTEMPTS } from '../lib/router/modes.mjs';
import { PROFILES, RETIRED_PROFILES } from '../lib/router/profiles.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const FORMAT_CLI = resolve(import.meta.dirname, '../ops/bugbash_format.mjs');
const NOW = Date.parse('2026-12-08T00:00:00.000Z');
const FUTURE = '2026-12-15T00:00:00.000Z';
const SAMPLE_SHA = createHash('sha256').update('test("repro", () => { throw new Error("fail"); });\n').digest('hex');

function validPlan(overrides = {}) {
  return {
    run: '2026-12-08-static-a1b2c3d4',
    focus: 'ops/brainstorm.mjs',
    sources: ['static', 'records', 'open-bf'],
    hunter: 'claude',
    recordsSnapshot: { path: '.orbit/einstein/candidates.json', scanned_at: '2026-12-07T23:50:00.000Z' },
    policy: {
      maxAttempts: 4,
      ladder: ['hydrogen-sub-xhigh', 'opus-high', 'neon-sub-xhigh', 'astra-high'],
      rungReserveUsd: { 'hydrogen-sub-xhigh': 10, 'opus-high': 10, 'neon-sub-xhigh': 10, 'astra-high': 10 },
      budgetUsdPerBug: 30,
      budgetUsdPerBash: 60,
      exceptionExpires: FUTURE,
    },
    coverage: 'HEAD abc1234 at 2026-12-08T00:00:00Z; snapshot age 10m; browser and cli-api skipped (no app configured).',
    excluded: '```yaml\n- id: BF-DEFERRED0001\n  status: DEFERRED\n  owner: agent\n  reason: deferred by operator\n```',
    findings: [
      {
        id: 'F1',
        title: 'Null config throws unhandled TypeError',
        source: 'static',
        task: null,
        kind: 'bugfix',
        expected: 'Explicit error mentioning missing config path',
        actual: 'Throws TypeError reading properties of null',
        expectationSource: 'docs/CONFIG.md#validation',
        reproducer: {
          path: 'reproducers/null-config.test.mjs',
          command: 'node --test reproducers/null-config.test.mjs',
          sha256: SAMPLE_SHA,
        },
        crossCheck: {
          provider: 'codex',
          verdict: 'confirm',
          expectation: 'supported',
          reason: 'docs/CONFIG.md requires explicit error output on missing config',
        },
        severity: 'high',
        confidence: 'high',
        points: 2,
        cluster: 'config-null-guard',
        dedupe: { matches: [], verdict: 'new' },
      },
      {
        id: 'F2',
        title: 'Re-triaged open BF reproduces on HEAD',
        source: 'open-bf',
        task: 'BF-EXISTING0001',
        kind: 'bugfix',
        expected: 'Command exits 0 with clean status',
        actual: 'Exits 2 on empty worktree list',
        expectationSource: 'backlog/bf-existing0001.md',
        reproducer: {
          path: 'reproducers/existing-bf.test.mjs',
          command: 'node --test reproducers/existing-bf.test.mjs',
          sha256: SAMPLE_SHA,
        },
        crossCheck: null,
        severity: 'medium',
        confidence: 'medium',
        points: 2,
        cluster: 'worktree-empty-list',
        dedupe: { matches: ['BF-EXISTING0001'], verdict: 'existing-open-bf' },
      },
      {
        id: 'F3',
        title: 'Staging redirect loop only reproduces against live server',
        source: 'browser',
        task: null,
        kind: 'investigation',
        expected: 'Login redirects once to dashboard',
        actual: 'Loops 302 under live staging proxy',
        expectationSource: 'ambiguous — no offline fixture reproduces proxy header chain',
        reproducer: null,
        crossCheck: null,
        severity: 'medium',
        confidence: 'low',
        points: 3,
        cluster: 'staging-auth-redirect',
        dedupe: { matches: ['BF-OLDARCHIVED1'], verdict: 'regression-of-archived' },
      },
    ],
    ...overrides,
  };
}

test('a valid plan passes', () => {
  const plan = validPlan();
  assert.deepEqual(validatePlan(plan, { now: NOW }), { ok: true, errors: [] });

  const markdown = formatPlan(plan);
  const parsed = parsePlan(markdown);
  assert.equal(parsed.run, plan.run);
  assert.equal(parsed.hunter, 'claude');
  assert.equal(parsed.findings.length, 3);
  assert.equal(parsed.excludedItems.length, 1);
  assert.deepEqual(validatePlan(parsed, { now: NOW }), { ok: true, errors: [] });

  const zeroFindingsMd = formatPlan(validPlan({
    focus: null,
    sources: ['static'],
    recordsSnapshot: null,
    findings: [],
    excluded: 'None.',
  }));
  const zeroParsed = parsePlan(zeroFindingsMd);
  assert.deepEqual(zeroParsed.findings, []);
  assert.deepEqual(validatePlan(zeroParsed, { now: NOW }), { ok: true, errors: [] });

  const doc = readFileSync(resolve(import.meta.dirname, '../docs/BUGBASH.md'), 'utf8');
  const docExample = /````markdown\n([\s\S]*?)\n````/.exec(doc)?.[1];
  assert.ok(docExample, 'docs/BUGBASH.md contains an Example PLAN.md block');
  assert.deepEqual(validatePlan(parsePlan(docExample), { now: NOW }), { ok: true, errors: [] });
});

test('a bugfix finding without expectationSource or reproducer is refused with that reason', () => {
  const missingExpectation = validPlan({
    findings: [{ ...validPlan().findings[0], expectationSource: null }],
  });
  const expResult = validatePlan(missingExpectation, { now: NOW });
  assert.equal(expResult.ok, false);
  assert.ok(expResult.errors.some((e) => /expectationSource/i.test(e)), JSON.stringify(expResult.errors));

  const missingReproducer = validPlan({
    findings: [{ ...validPlan().findings[0], reproducer: null }],
  });
  const repResult = validatePlan(missingReproducer, { now: NOW });
  assert.equal(repResult.ok, false);
  assert.ok(repResult.errors.some((e) => /reproducer/i.test(e)), JSON.stringify(repResult.errors));

  const badReproducerFields = validPlan({
    findings: [{
      ...validPlan().findings[0],
      reproducer: { path: '../outside.test.mjs', command: '', sha256: 'not-a-sha' },
    }],
  });
  const fieldResult = validatePlan(badReproducerFields, { now: NOW });
  assert.equal(fieldResult.ok, false);
  assert.ok(fieldResult.errors.some((e) => /reproducer\.path/.test(e)));
  assert.ok(fieldResult.errors.some((e) => /reproducer\.command/.test(e)));
  assert.ok(fieldResult.errors.some((e) => /reproducer\.sha256/.test(e)));
});

test('a ladder naming a profile absent from lib/router/profiles.mjs is refused', () => {
  const unknownProfile = validPlan({
    policy: {
      ...validPlan().policy,
      ladder: ['hydrogen-sub-xhigh', 'nonexistent-model-high'],
      maxAttempts: 2,
      rungReserveUsd: { 'hydrogen-sub-xhigh': 10, 'nonexistent-model-high': 10 },
    },
  });
  const unknownResult = validatePlan(unknownProfile, { now: NOW });
  assert.equal(unknownResult.ok, false);
  assert.ok(unknownResult.errors.some((e) => /nonexistent-model-high.*absent from PROFILES/.test(e)), JSON.stringify(unknownResult.errors));

  const retiredId = RETIRED_PROFILES[0];
  const retiredProfile = validPlan({
    policy: {
      ...validPlan().policy,
      ladder: ['opus-high', retiredId],
      maxAttempts: 2,
      rungReserveUsd: { 'opus-high': 10, [retiredId]: 10 },
    },
  });
  const retiredResult = validatePlan(retiredProfile, { now: NOW });
  assert.equal(retiredResult.ok, false);
  assert.ok(retiredResult.errors.some((e) => e.includes(retiredId) && /retired/.test(e)), JSON.stringify(retiredResult.errors));
});

test('validatePlan enforces distinct ladder rungs and BUGBASH_MAX_ATTEMPTS', () => {
  assert.equal(BUGBASH_MAX_ATTEMPTS, 8);
  const ids = PROFILES.map((p) => p.id);
  const policyOf = (ladder, maxAttempts) => ({ ...validPlan().policy, ladder, maxAttempts, rungReserveUsd: Object.fromEntries(ladder.map((id) => [id, 10])) });
  const errorsOf = (ladder, maxAttempts) => validatePlan(validPlan({ policy: policyOf(ladder, maxAttempts) }), { now: NOW }).errors;

  // a repeated rung is one profile tried twice: refused, whatever maxAttempts says
  const repeated = errorsOf(['opus-high', 'astra-high', 'opus-high'], 3);
  assert.ok(repeated.some((e) => /policy\.ladder repeats profile "opus-high"/.test(e)), JSON.stringify(repeated));

  // nine distinct rungs is past what a bash may climb (lib/router/modes.mjs)
  const nine = ids.slice(0, BUGBASH_MAX_ATTEMPTS + 1);
  const tooLong = errorsOf(nine, BUGBASH_MAX_ATTEMPTS);
  assert.ok(tooLong.some((e) => /policy\.ladder has 9 rungs; a bash climbs at most 8/.test(e)), JSON.stringify(tooLong));
  const tooMany = errorsOf(nine, BUGBASH_MAX_ATTEMPTS + 1);
  assert.ok(tooMany.some((e) => /policy\.maxAttempts \(9\) cannot exceed 8/.test(e)), JSON.stringify(tooMany));

  // within bounds: eight distinct rungs at 8 attempts, a climbing 2-of-4, and a 1-rung non-climbing plan
  assert.deepEqual(errorsOf(ids.slice(0, BUGBASH_MAX_ATTEMPTS), BUGBASH_MAX_ATTEMPTS), []);
  assert.deepEqual(errorsOf(ids.slice(0, 4), 2), []);
  assert.deepEqual(errorsOf(['opus-high'], 1), []);
  assert.ok(errorsOf(['opus-high'], 2).some((e) => /cannot exceed policy\.ladder\.length/.test(e)));
  assert.ok(errorsOf(['opus-high'], 0).some((e) => /positive integer/.test(e)));
});

test('buildBugfixSpec promotes an omitted consequence to high on a High-tier write', () => {
  const pending = 'tests/bugbash/run-f1.test.mjs';
  assert.equal(buildBugfixSpec({ effects: { writes: ['lib/router/seat.mjs'] } }, { pendingTestPath: pending }).consequence, 'high');
  assert.equal(buildBugfixSpec({ effects: { writes: ['app.mjs'] } }, { pendingTestPath: pending }).consequence, 'low');
  assert.equal(buildBugfixSpec(null, { pendingTestPath: pending }).consequence, 'low');
  // a declared consequence is the finding's word, kept as written
  assert.equal(buildBugfixSpec({ effects: { writes: ['lib/router/seat.mjs'] }, consequence: 'low' }, { pendingTestPath: pending }).consequence, 'low');
});

test('policy constraints and finding contracts report every violation', () => {
  const broken = validPlan({
    run: '../bad-run',
    focus: '',
    sources: ['static', 'static', 'records', 'unknown-source'],
    hunter: 'antigravity',
    recordsSnapshot: null,
    policy: {
      maxAttempts: 3,
      ladder: ['opus-high', 'astra-high'],
      rungReserveUsd: { 'opus-high': 25 },
      budgetUsdPerBug: 20,
      budgetUsdPerBash: 15,
      exceptionExpires: '2026-02-31',
    },
    findings: [
      {
        ...validPlan().findings[0],
        source: 'open-bf',
        task: null,
        crossCheck: { provider: 'claude', verdict: 'maybe', expectation: 'wrong', reason: '' },
        severity: 'urgent',
        confidence: 'certain',
        points: 0,
        cluster: 'Not_Kebab',
        dedupe: { matches: [''], verdict: 'bogus' },
      },
      {
        ...validPlan().findings[1],
        id: 'F1',
        source: 'static',
        task: 'BF-SHOULD-BE-NULL',
        crossCheck: { provider: 'claude', verdict: 'confirm', expectation: 'supported', reason: 'same hunter' },
      },
    ],
  });
  // Verify same-hunter crossCheck rejection separately with a valid hunter ('claude').
  const sameHunter = validPlan({
    hunter: 'claude',
    findings: [{
      ...validPlan().findings[0],
      crossCheck: { provider: 'claude', verdict: 'confirm', expectation: 'supported', reason: 'same provider' },
    }],
  });
  const sameHunterRes = validatePlan(sameHunter, { now: NOW });
  assert.equal(sameHunterRes.ok, false);
  assert.ok(sameHunterRes.errors.some((e) => /crossCheck\.provider.*differ from hunter/.test(e)), JSON.stringify(sameHunterRes.errors));

  const res = validatePlan(broken, { now: NOW });
  assert.equal(res.ok, false);
  for (const pattern of [
    /run must be/,
    /focus must be/,
    /sources contains duplicate "static"/,
    /unknown-source/,
    /hunter must be/,
    /recordsSnapshot cannot be null/,
    /policy\.maxAttempts \(3\) cannot exceed policy\.ladder\.length \(2\)/,
    /missing reservation for ladder profile "astra-high"/,
    /budgetUsdPerBug \(20\) cannot exceed policy\.budgetUsdPerBash \(15\)/,
    /budgetUsdPerBug \(20\) must be at least the largest rungReserveUsd \(25\)/,
    /policy\.exceptionExpires must be a valid ISO-8601/,
    /task must be an existing BF id/,
    /duplicate finding id "F1"/,
    /task must be null unless source is "open-bf"/,
    /crossCheck\.verdict/,
    /crossCheck\.expectation/,
    /crossCheck\.reason/,
    /severity must be/,
    /confidence must be/,
    /points must be/,
    /cluster must be/,
    /dedupe\.matches/,
    /dedupe\.verdict/,
  ]) {
    assert.ok(res.errors.some((e) => pattern.test(e)), `missing error for ${pattern}: ${JSON.stringify(res.errors)}`);
  }

  const expired = validPlan({ policy: { ...validPlan().policy, exceptionExpires: '2026-12-07T00:00:00.000Z' } });
  const expRes = validatePlan(expired, { now: NOW });
  assert.equal(expRes.ok, false);
  assert.ok(expRes.errors.some((e) => /in the future/.test(e)));
});

test('parsePlan rejects missing front matter, missing sections, duplicate headings, and malformed findings blocks', () => {
  assert.throws(() => parsePlan('# No front matter\n'), /YAML front matter/);
  assert.throws(() => parsePlan('---\nrun: x\n---\n## Coverage\nok\n## Excluded\nNone.\n'), /"## Findings"/);
  assert.throws(() => parsePlan('---\nrun: x\n---\n## Coverage\nok\n## Findings\nNo findings\n## Coverage\nagain\n## Excluded\nNone.\n'), /duplicate section/);
  assert.throws(() => parsePlan('---\nrun: x\n---\n## Coverage\nok\n## Findings\nprose here\n## Excluded\nNone.\n'), /single fenced yaml list or "No findings"/);
});

test('a CLI run on a malformed file exits 1', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bugbash-format-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home };

  const malformed = join(base, 'MALFORMED.md');
  writeFileSync(malformed, 'not valid front matter');
  const badSyntax = spawnExited(process.execPath, [FORMAT_CLI, 'validate', malformed], { cwd: base, env, encoding: 'utf8' });
  assert.equal(badSyntax.status, 1);
  assert.match(badSyntax.stderr, /YAML front matter/);

  const invalidSemantic = join(base, 'INVALID.md');
  writeFileSync(invalidSemantic, formatPlan(validPlan({
    policy: {
      ...validPlan().policy,
      ladder: ['missing-profile'],
      maxAttempts: 1,
      rungReserveUsd: { 'missing-profile': 10 },
      exceptionExpires: '2099-01-01T00:00:00.000Z',
    },
    findings: [{ ...validPlan().findings[0], expectationSource: null }],
  })));
  const badSemantic = spawnExited(process.execPath, [FORMAT_CLI, 'validate', invalidSemantic], { cwd: base, env, encoding: 'utf8' });
  assert.equal(badSemantic.status, 1);
  assert.match(badSemantic.stderr, /missing-profile/);
  assert.match(badSemantic.stderr, /expectationSource/);

  const missingFile = spawnExited(process.execPath, [FORMAT_CLI, 'validate', join(base, 'missing.md')], { cwd: base, env, encoding: 'utf8' });
  assert.equal(missingFile.status, 1);
  assert.match(missingFile.stderr, /ENOENT/);

  const validFile = join(base, 'PLAN.md');
  writeFileSync(validFile, formatPlan(validPlan({
    policy: { ...validPlan().policy, exceptionExpires: '2099-01-01T00:00:00.000Z' },
  })));
  const good = spawnExited(process.execPath, [FORMAT_CLI, 'validate', validFile], { cwd: base, env, encoding: 'utf8' });
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /valid:.*3 findings/);
});
