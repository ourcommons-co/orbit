// Independent completion checks: a worker's exit code or final prose cannot authorize model escalation.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
const checkFiles = command => typeof command === 'string' && /^node --test(?: tests\/[A-Za-z0-9_./-]+\.test\.mjs)+$/.test(command)
  && !command.includes('..') ? command.split(' ').slice(2) : [];
export function freezeAcceptance(acceptance, dir) {
  return acceptance.map(ac => {
    let check_digest = null;
    try {
      const files = checkFiles(ac.check?.command);
      if (files.length) check_digest = createHash('sha256').update(JSON.stringify(files.map(f => [f, readFileSync(join(dir, f), 'utf8')]))).digest('hex');
    } catch { /* A missing check cannot establish independent failure. */ }
    return { ...ac, check_digest };
  });
}
export function acceptanceSnapshot(context, task, dir = context.main) {
  const path = join(context.main, context.config.backlog?.dir ?? 'backlog', `${task.toLowerCase()}.md`);
  const text = readFileSync(path, 'utf8'), front = /^---\n([\s\S]*?)\n---/.exec(text); // safety-allow: regex extracts frontmatter; no shell execution
  if (!front) throw new Error('acceptance contract unavailable');
  const criteria = parseYaml(front[1])?.acceptance_criteria;
  if (!Array.isArray(criteria) || !criteria.length) throw new Error('acceptance criteria unavailable');
  return freezeAcceptance(criteria.map(({ id, covers, text, check }) => ({ id, covers, text, check })), dir);
}
export function verifyCompletion({ dir, acceptance, env = process.env, execute = spawnSync }) {
  const diagnostics = [];
  let failure = null;
  // Bounded compatibility check, never a local full-suite run or a command supplied by the failing worker.
  for (const ac of acceptance) {
    if (ac.covers === 'suite-green') continue;
    const command = ac.check?.command;
    if (ac.check?.expected_exit !== 0 || typeof command !== 'string'
      || !checkFiles(command).length || !ac.check_digest || freezeAcceptance([ac], dir)[0].check_digest !== ac.check_digest) continue;
    const r = execute(process.execPath, command.split(' ').slice(1), { cwd: dir, env, encoding: 'utf8', timeout: 60000, maxBuffer: 1024 * 1024 });
    const output = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    diagnostics.push({ criterion: ac.id, command, exit: r.status, output: output.slice(-12000) });
    if (!r.error && r.status !== 0 && /ERR_ASSERTION|failureType: ['"]testCodeFailure/.test(output)
      && !/EACCES|EPERM|ENOSPC|ENOTFOUND|ECONNREFUSED/.test(output)) {
      failure = { verified: true, class: 'local-code-error', source: 'independent-acceptance-check', criterion: ac.id };
      break;
    }
  }
  const pr = execute('gh', ['pr', 'view', '--json', 'state,statusCheckRollup,url'], { cwd: dir, env, encoding: 'utf8', timeout: 5000, maxBuffer: 128 * 1024 });
  let pending_ci = null, pullRequest = null;
  if (pr.status === 0) {
    try {
      const p = JSON.parse(pr.stdout); pullRequest = p.url;
      pending_ci = p.state !== 'OPEN' || !Array.isArray(p.statusCheckRollup) || !p.statusCheckRollup.length || p.statusCheckRollup.some(c =>
        c.status ? c.status !== 'COMPLETED' : ['PENDING', 'EXPECTED'].includes(c.state));
    } catch { /* unknown CI holds recovery */ }
  } else if (/no pull requests? found|could not find pull request/i.test(pr.stderr ?? '')) pending_ci = false;
  return { failure, diagnostics, pending_ci, pr: pullRequest };
}
