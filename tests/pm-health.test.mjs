import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { MEMORY_INDEX_CAP_BYTES, PACK_MAX_BYTES, collectPmHealth, inspectAutoMemory, inspectFrontierSeats, inspectPacks, renderPmHealth } from '../lib/pm-health.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { orbitSkillsSteps } from '../lib/personal-sync.mjs';
import { collectSystemsState } from '../ops/systems_state.mjs';
import { systemFacts, systemNeeds } from '../ops/for_you.mjs';
import { glossary } from '../ops/help_view.mjs';

const ORBIT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

function makeHealthFixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-health-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
  const main = join(base, 'repo');
  const ideas = join(base, 'ideas');
  const wt = join(base, 'wt');
  mkdirSync(home, { recursive: true });
  mkdirSync(main, { recursive: true });
  mkdirSync(ideas, { recursive: true });
  mkdirSync(wt, { recursive: true });

  assert.equal(spawnExited('git', ['init', '-b', 'main', main], { encoding: 'utf8' }).status, 0); hermeticGit(main);
  mkdirSync(join(main, '.orbit'), { recursive: true });
  mkdirSync(join(main, 'ops'), { recursive: true });
  mkdirSync(join(main, 'packs'), { recursive: true });
  writeFileSync(join(main, 'ops', 'real.mjs'), 'export const ok = true;\n');
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify({
    orbit: 1,
    name: 'health-app',
    branches: { base: 'main', protected: ['main'] },
    paths: { worktrees: wt, ideas },
  }, null, 2));
  assert.equal(spawnExited('git', ['-C', main, 'add', '.'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'init'], { encoding: 'utf8' }).status, 0);

  return { base, home, main, ideas };
}

test('pm-health detects auto-memory cap violations, broken repo refs, oversized packs, and stale idea notes', (t) => {
  const { home, main, ideas } = makeHealthFixture(t);
  const env = { HOME: home, ORBIT_IDEAS: ideas, ORBIT_PERSONAL_SYNC: 'off' };

  // Write an oversized Claude auto-memory file with one valid ref and one broken ref
  const mem = inspectAutoMemory(main, { env, home });
  assert.equal(mem.present, false);

  const slug = realpathSync(main).replace(/[^a-zA-Z0-9-]/g, '-');
  const memDir = join(home, '.claude', 'projects', slug, 'memory');
  mkdirSync(memDir, { recursive: true });
  writeFileSync(join(memDir, 'MEMORY.md'), `Refs: \`ops/real.mjs\` and \`ops/missing_gone.mjs\`\n${'x'.repeat(MEMORY_INDEX_CAP_BYTES + 100)}\n`);
  writeFileSync(join(memDir, 'topic-a.md'), '# Topic A\n');

  const memAfter = inspectAutoMemory(main, { env, home });
  assert.equal(memAfter.present, true);
  assert.equal(memAfter.overCap, true);
  assert.equal(memAfter.topicFiles, 1);
  assert.deepEqual(memAfter.brokenRefs, ['ops/missing_gone.mjs']);

  // Oversized pack
  writeFileSync(join(main, 'packs', 'huge.md'), 'p'.repeat(PACK_MAX_BYTES + 50));
  const packs = inspectPacks(main);
  assert.equal(packs.count, 1);
  assert.equal(packs.oversized.length, 1);

  // Stale exploring idea note
  writeFileSync(join(ideas, '2026-09-01-stale.md'), '# Stale idea\n\nStatus: exploring\n');

  const h = collectPmHealth(main, { env, home, now: Date.now() + 45 * 86_400_000 });
  assert.equal(h.status, 'warn');
  assert.ok(h.warnings.some((w) => w.includes('25 KiB')));
  assert.ok(h.warnings.some((w) => w.includes('missing repo path')));
  assert.ok(h.warnings.some((w) => w.includes('knowledge pack')));
  assert.ok(h.warnings.some((w) => w.includes('untouched >30d')));

  const text = renderPmHealth(h);
  assert.match(text, /Orbit Health · health-app · WARN/);
  assert.match(text, /Memory & Harness Hygiene:/);
});

test('Ops HOME systems_state/for_you surfaces running and failed PM mints and GLOSSARY includes PM', (t) => {
  const { home, main } = makeHealthFixture(t);
  const env = { HOME: home, ORBIT_STATE_DIR: join(main, '.orbit') };
  const mintsDir = join(main, '.orbit', 'pm', 'mints');
  mkdirSync(join(mintsDir, 'job-run'), { recursive: true });
  mkdirSync(join(mintsDir, 'job-fail'), { recursive: true });
  writeFileSync(join(mintsDir, 'job-run', 'job.json'), JSON.stringify({ id: 'job-run', title: 'Running task', status: 'running', pid: process.pid, startedAt: new Date().toISOString() }));
  writeFileSync(join(mintsDir, 'job-fail', 'job.json'), JSON.stringify({ id: 'job-fail', title: 'Failed task', status: 'failed', error: 'lint failed', startedAt: new Date().toISOString() }));

  const sys = collectSystemsState(main, { env, probe: () => 'node pm_mint.mjs' });
  assert.equal(sys.pmMints.running.length, 1);
  assert.equal(sys.pmMints.failed.length, 1);

  const needs = systemNeeds({ systems: sys });
  assert.ok(needs.some((n) => n.text.includes('pm mint · Failed task failed') && n.view === 'orbit pm mints'));
  const facts = systemFacts(null, { systems: sys }, Date.now());
  const pmRow = facts.find(([label]) => label === 'pm mints');
  assert.ok(pmRow, 'expected pm mints row in HOME SYSTEMS');
  assert.equal(pmRow[1][0], 'failed');
  assert.match(pmRow[1][1], /1 running · 1 failed/);

  assert.ok(glossary.terms.some((entry) => entry.term === 'PM'), 'GLOSSARY.json should define PM');
});

test('BF-MXAA9YWXINZK: pm-health detects missing and stale plugin/skills links across operator home and existing worker homes', (t) => {
  const { home, main, ideas } = makeHealthFixture(t);
  const env = { HOME: home, ORBIT_IDEAS: ideas };
  const openai = join(home, '.orbit/router/workers/openai');
  const google = join(home, '.orbit/router/workers/google');
  const googleSub = join(home, '.orbit/router/workers/google-sub');
  mkdirSync(openai, { recursive: true });
  mkdirSync(google, { recursive: true });
  mkdirSync(googleSub, { recursive: true });

  // Before links exist, pm-health surfaces drift warnings for operator home and every existing worker home.
  const missing = collectPmHealth(main, { env, home, orbit: ORBIT });
  assert.equal(missing.sync.status, 'warn');
  assert.ok(missing.sync.drift.some((d) => d.step === 'codex-skills' && d.detail.includes('~/.agents/skills/orbit-pm')), JSON.stringify(missing.sync));
  assert.ok(missing.sync.drift.some((d) => d.step === 'codex-skills' && d.detail.includes('workers/openai/.agents/skills')), JSON.stringify(missing.sync));
  assert.ok(missing.sync.drift.some((d) => d.step === 'codex-skills' && d.detail.includes('workers/google/.agents/skills')), JSON.stringify(missing.sync));
  assert.ok(missing.sync.drift.some((d) => d.step === 'codex-skills' && d.detail.includes('workers/google-sub/.agents/skills')), JSON.stringify(missing.sync));
  assert.ok(missing.warnings.some((w) => /skills\/personal-rules drift/.test(w)), JSON.stringify(missing.warnings));

  // Applying orbitSkillsSteps resolves all plugin/skills drift cleanly.
  const applied = orbitSkillsSteps({ home, orbit: ORBIT, env });
  assert.ok(applied.every((s) => s.status === 'set'), JSON.stringify(applied));
  const synced = collectPmHealth(main, { env, home, orbit: ORBIT });
  assert.equal(synced.sync.status, 'ok', JSON.stringify(synced.sync));
  assert.deepEqual(synced.sync.drift, []);

  // A stale Orbit skill symlink in a worker home surfaces drift again without touching the filesystem.
  const stale = join(openai, '.agents/skills/deleted-orbit-skill');
  symlinkSync(join(ORBIT, 'plugin/skills/deleted-orbit-skill'), stale);
  const drifted = collectPmHealth(main, { env, home, orbit: ORBIT });
  assert.equal(drifted.sync.status, 'warn');
  assert.ok(drifted.sync.drift.some((d) => d.step === 'codex-skills' && /deleted-orbit-skill/.test(d.detail)), JSON.stringify(drifted.sync));
  assert.ok(drifted.warnings.some((w) => /skills\/personal-rules drift/.test(w)));

  // Malformed Antigravity worker skills.json also surfaces drift as manual.
  writeFileSync(join(google, '.gemini/config/skills.json'), '{broken');
  const malformed = collectPmHealth(main, { env, home, orbit: ORBIT });
  assert.equal(malformed.sync.status, 'warn');
  assert.ok(malformed.sync.drift.some((d) => d.status === 'manual' && /workers\/google\/\.gemini\/config\/skills\.json/.test(d.detail)), JSON.stringify(malformed.sync));
});

test('EN-MXAA9ZJ5MLGW: pm-health reports 3-seat frontier panel readiness, fallback provenance, and platform-aware degradation', (t) => {
  const { home, main: rawMain, ideas } = makeHealthFixture(t);
  const main = realpathSync(rawMain);
  const { env: actEnv } = fixtureActivation(main, home, { google: true, googleSub: true, reflection: false });
  const env = { ...withoutOrbitEnv(actEnv), HOME: home, ORBIT_IDEAS: ideas, ORBIT_PERSONAL_SYNC: 'off' };

  // On Darwin with all 3 CLIs and google-sub ready, all 3 primary seats report ready.
  const darwinReady = collectPmHealth(main, { env, home, orbit: ORBIT, platform: 'darwin' });
  assert.equal(darwinReady.socratesPanel.status, process.platform === 'darwin' ? 'ok' : 'warn');
  assert.equal(darwinReady.socratesPanel.seats.codex.seat, 'astra-62-high');
  assert.equal(darwinReady.socratesPanel.seats.codex.model, 'gpt-6.2-astra');
  assert.equal(darwinReady.socratesPanel.seats.claude.seat, 'fable-high');
  assert.equal(darwinReady.socratesPanel.seats.claude.model, 'claude-fable-5-1[1m]');
  if (process.platform === 'darwin') {
    assert.equal(darwinReady.socratesPanel.readyCount, 3);
    assert.equal(darwinReady.socratesPanel.seats.antigravity.seat, 'carbon-sub-high');
    assert.deepEqual(darwinReady.socratesPanel.missingRequired, []);
    const rendered = renderPmHealth(darwinReady);
    assert.match(rendered, /Socrates Panel \(3-seat readiness: 3\/3 ready/);
    assert.match(rendered, /codex:\s+astra-62-high \(gpt-6\.2-astra, high\) · ready/);
    assert.match(rendered, /claude:\s+fable-high \(claude-fable-5-1\[1m\], high\) · ready/);
    assert.match(rendered, /antigravity:\s+carbon-sub-high \(gemini-4-carbon-high, high\) · ready/);
  }

  // Low Claude headroom (92% active 5h window) steps down fable-high -> opus-high in health report.
  const cacheDir = join(home, '.cache', 'orbit');
  mkdirSync(cacheDir, { recursive: true });
  const futureReset = Math.floor((Date.now() + 3_600_000) / 1000);
  writeFileSync(join(cacheDir, 'claude-rate-limits.json'), JSON.stringify({
    at: Date.now(),
    rate_limits: { five_hour: { used_percentage: 92, resets_at: futureReset } },
  }));
  const stepped = inspectFrontierSeats(main, { env, platform: 'darwin' });
  assert.equal(stepped.seats.claude.ready, true);
  assert.equal(stepped.seats.claude.seat, 'opus-high');
  assert.equal(stepped.seats.claude.fallback, true);
  assert.equal(stepped.seats.claude.fallbackFrom, 'fable-high');
  assert.match(renderPmHealth(collectPmHealth(main, { env, home, orbit: ORBIT, platform: 'darwin' })), /opus-high.*fallback from fable-high/);

  // Exhausted Claude headroom (100% active window) degrades readiness and warns.
  writeFileSync(join(cacheDir, 'claude-rate-limits.json'), JSON.stringify({
    at: Date.now(),
    rate_limits: { five_hour: { used_percentage: 100, resets_at: futureReset } },
  }));
  const exhausted = collectPmHealth(main, { env, home, orbit: ORBIT, platform: 'darwin' });
  assert.equal(exhausted.socratesPanel.seats.claude.ready, false);
  assert.ok(exhausted.socratesPanel.missingRequired.includes('claude'));
  assert.ok(exhausted.warnings.some((w) => /Socrates panel 3-seat readiness degraded.*claude/.test(w)));

  // Off Darwin (Linux): only codex and claude are required; antigravity reports non-darwin without warning.
  rmSync(join(cacheDir, 'claude-rate-limits.json'), { force: true });
  const linux = collectPmHealth(main, { env, home, orbit: ORBIT, platform: 'linux' });
  assert.deepEqual(linux.socratesPanel.required, ['codex', 'claude']);
  assert.equal(linux.socratesPanel.seats.antigravity.ready, false);
  assert.match(linux.socratesPanel.seats.antigravity.reason, /non-darwin/);
  assert.equal(linux.socratesPanel.status, 'ok');
  assert.ok(!linux.warnings.some((w) => /Socrates panel 3-seat readiness/.test(w)));
});
