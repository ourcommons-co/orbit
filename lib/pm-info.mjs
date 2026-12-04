// pm-info.mjs: read-only self-inspection of Orbit's deployment and configuration for the current project.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { loadProject, mainCheckout, homeRelative, readConfig, topLevel } from '../plugin/lib/config.mjs';
import { installedCopies, where } from '../plugin/lib/installed.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { builtinBacklog } from './builtin-backlog.mjs';
import { maintainState } from '../ops/systems_state.mjs';

const DEFAULT_ORBIT_HOME = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function gitText(cwd, args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', timeout: 5000 });
  return r.status === 0 ? r.stdout.trim() : null;
}

function docTitle(file) {
  try {
    const first = readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith('# '));
    return first ? first.slice(2).trim() : null;
  } catch {
    return null;
  }
}

export function listOrbitDocs(orbitHome = DEFAULT_ORBIT_HOME) {
  const dir = join(orbitHome, 'docs');
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.md'))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => {
        const path = join(dir, e.name);
        return { name: e.name, path, title: docTitle(path) ?? e.name };
      });
  } catch {
    return [];
  }
}

/** Collect live facts about Orbit's deployment in the repository holding `root`. */
export function collectOrbitInfo(root = topLevel(), { env = process.env, home = homedir(), orbitHome = env.ORBIT_HOME || DEFAULT_ORBIT_HOME } = {}) {
  if (!root) return { unavailable: 'current directory is not inside a git repository' };
  const main = mainCheckout(root);
  if (!main) return { unavailable: 'cannot find the main checkout' };
  const project = loadProject(main);
  const rawConfig = readConfig(main) ?? {};
  const copy = where(main);
  const auto = autonomy(main);
  const maintain = maintainState(main, { env });
  const orbitVersion = gitText(orbitHome, ['describe', '--tags', '--exact-match'])
    || gitText(orbitHome, ['describe', '--tags', '--always'])
    || gitText(orbitHome, ['rev-parse', '--short', 'HEAD']);
  const orbitCommit = gitText(orbitHome, ['rev-parse', '--short', 'HEAD']);
  const orbitBranch = gitText(orbitHome, ['rev-parse', '--abbrev-ref', 'HEAD']);

  return {
    project: {
      name: project.name,
      description: project.description ?? '',
      main: homeRelative(main, home),
      base: project.base,
      protected: project.protected ?? [],
      ideas: homeRelative(env.ORBIT_IDEAS || project.ideas, home),
      worktrees: homeRelative(project.worktrees, home),
      backlog: project.backlog ? {
        dir: project.backlog.dir,
        cli: project.backlog.cli,
        builtin: builtinBacklog(main, project.backlog),
        requireSpec: Boolean(project.backlog.requireSpec),
        operator: project.backlog.operator || 'operator',
      } : null,
    },
    orbit: {
      home: homeRelative(orbitHome, home),
      version: orbitVersion ?? 'unknown',
      commit: orbitCommit ?? 'unknown',
      branch: orbitBranch ?? 'unknown',
      checkoutRole: copy.state,
      installedCopies: installedCopies().map((p) => homeRelative(p, home)),
    },
    controls: {
      yolo: auto.yolo,
      yoloMigrations: rawConfig.yolo ? rawConfig.yolo.migrations ?? 'additive' : 'none',
      landingAuthority: project.landing?.authority ?? 'agents',
      landingDirect: project.landing?.direct ?? 'never',
      routerMode: project.router?.mode ?? 'fixed',
      routerPolicy: project.router?.policy ?? null,
      maintain: { optedIn: maintain.optedIn, enrolled: maintain.enrolled, cadence: maintain.cadence, refusal: maintain.refusal },
      drainGrant: rawConfig.drain?.grant ? {
        file: rawConfig.drain.grant.file,
        maxWorkers: rawConfig.drain.grant.terms?.atMost?.workers ?? 2,
        note: rawConfig.drain.note ?? null,
      } : null,
      einstein: {
        provider: project.einstein?.provider ?? 'claude',
        budgetUsd: project.einstein?.budgetUsd ?? 5,
        agentMinutes: project.einstein?.agentMinutes ?? 60,
        maxOpenProposals: project.einstein?.maxOpenProposals ?? 10,
      },
    },
    docs: listOrbitDocs(orbitHome),
  };
}

export function renderOrbitInfo(info) {
  if (info?.unavailable) return `Orbit info unavailable: ${info.unavailable}`;
  const { project: p, orbit: o, controls: c, docs } = info;
  const lines = [
    `Project:  ${p.name}${p.description ? ` — ${p.description}` : ''}`,
    `Main:     ${p.main} (base: ${p.base}, copy: ${o.checkoutRole})`,
    `Ideas:    ${p.ideas}  |  Worktrees: ${p.worktrees}`,
    `Backlog:  ${p.backlog ? `${p.backlog.dir}/ via ${p.backlog.cli} (${p.backlog.builtin ? 'built-in' : 'custom'}${p.backlog.requireSpec ? ', requireSpec' : ''})` : 'none'}`,
    `Orbit:    ${o.version} (${o.commit} on ${o.branch}) at ${o.home}`,
    `Controls: yolo=${c.yolo ? `on (migrations: ${c.yoloMigrations})` : 'off'} · landing=${c.landingAuthority} (direct: ${c.landingDirect}) · router=${c.routerMode}`,
    `Maintain: ${c.maintain.optedIn && c.maintain.enrolled ? `on (${c.maintain.cadence})` : 'off'}${c.maintain.refusal ? ` · refusal: ${c.maintain.refusal.result}` : ''}`,
    `Drain:    ${c.drainGrant ? `grant ${c.drainGrant.file} (max ${c.drainGrant.maxWorkers} workers)` : 'no drain grant configured'}`,
    `Einstein: provider=${c.einstein.provider} · cap=$${c.einstein.budgetUsd}/${c.einstein.agentMinutes}m · maxOpen=${c.einstein.maxOpenProposals}`,
    `Docs:     ${docs.length} guides in ${o.home}/docs/ (start with AGENT-REFERENCE.md or PM.md)`,
  ];
  return lines.join('\n');
}
