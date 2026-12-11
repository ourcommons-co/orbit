// Shared publication policy for host-side backlog commands. All GitHub calls name the repository.
import { spawnSync } from 'node:child_process';

export function mergeFlag(repo) {
  for (const [key, flag] of [['mergeCommitAllowed', '--merge'], ['squashMergeAllowed', '--squash'], ['rebaseMergeAllowed', '--rebase']]) {
    if (repo[key] === true) return flag;
  }
  throw new Error('the repository reports no allowed merge method');
}

export function github(cwd, name = null) {
  const run = (args, options = {}) => spawnSync('gh', [...args, ...(name && args[0] === 'pr' ? ['--repo', name] : [])], { cwd, encoding: 'utf8', ...options });
  const checked = (args, options) => {
    const r = run(args, options);
    if (r.status !== 0) throw new Error(`gh ${args.slice(0, 2).join(' ')} failed: ${r.stderr || r.stdout || r.error?.message || r.status}`);
    return r.stdout;
  };
  return { run, checked, json: args => JSON.parse(checked(args)) };
}

export function repository(cwd) {
  const repo = github(cwd).json(['repo', 'view', '--json', 'nameWithOwner,mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed']);
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo?.nameWithOwner ?? '')) throw new Error('could not read the GitHub repository name');
  return repo;
}

export function findPullRequest(api, branch, base) {
  const prs = api.json(['pr', 'list', '--head', branch, '--state', 'all', '--limit', '100', '--json', 'number,state,url,baseRefName']);
  if (!Array.isArray(prs)) throw new Error('could not read the branch\'s pull requests');
  if (prs.some(pr => pr.state === 'MERGED')) throw new Error('the branch\'s pull request has already merged; leave new files for NOT LANDED');
  if (prs.some(pr => pr.state !== 'OPEN' || pr.baseRefName !== base) || prs.length > 1) {
    throw new Error('the branch has a closed, ambiguous or different-base pull request; leave files for NOT LANDED');
  }
  return prs[0] ?? null;
}

export function publishPullRequest({ api, pr, base, branch, title, body, bodyFile = '-' }) {
  if (pr) api.checked(['pr', 'edit', String(pr.number), '--body-file', bodyFile], { input: body });
  else {
    const url = api.checked(['pr', 'create', '--base', base, '--head', branch, '--title', title, '--body-file', bodyFile], { input: body }).trim();
    pr = api.json(['pr', 'view', url, '--json', 'number,url']);
  }
  if (!Number.isInteger(pr?.number) || pr.number < 1) throw new Error('could not read the pull request number');
  return pr;
}

/** Hand a pull request to the project's own landing command (commands.land): the PR number is its one argument, the rest
 * is in its environment. It runs in the main checkout and exits once the pull request is merged or queued; a non-zero
 * exit leaves the pull request open. */
export function runProjectLand({ land, cwd, repo, number, base, branch, head, env = process.env }) {
  const r = spawnSync('sh', ['-c', `${land} "$@"`, 'sh', number], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
    env: { ...env, ORBIT_LAND_PR: number, ORBIT_LAND_HEAD: head ?? '', ORBIT_LAND_BASE: base, ORBIT_LAND_BRANCH: branch, ORBIT_LAND_REPO: repo.nameWithOwner },
  });
  const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-20).join('\n');
  if (r.status !== 0) throw new Error(`commands.land exited ${r.status ?? r.signal ?? r.error?.message}; leaving the pull request open${tail ? `\n${tail}` : ''}`);
  return tail;
}

export function landPullRequest({ api, repo, pr, base, branch, head, yolo, authority, land = null, cwd = process.cwd(), report, watchOptions = {} }) {
  const number = String(pr.number);
  report.update({ pr: pr.number });
  report.line(`✓ pull request #${number}${pr.url ? ` · ${pr.url}` : ''}`);
  if (!yolo) {
    // Write completion lines before publishing the terminal state so observers polling status always read the full log.
    report.line(`✓ Safe to close this tab. PR #${number} awaits your review; no merge was requested.`);
    report.update({ state: 'proposed' });
    return;
  }
  if (authority === 'lander') {
    if (!/^[a-f0-9]{40}$/.test(head ?? '')) throw new Error('cannot pin an unreadable head');
    api.checked(['pr', 'comment', number, '--body', `ready-to-land: ${head}`]);
    api.checked(['pr', 'edit', number, '--add-label', 'ready-to-land']);
    report.line(`✓ PR #${number} pinned at ${head} and labelled ready-to-land`);
    report.update({ state: 'lander-queued' });
    return;
  }
  if (land) {
    // The project lands its own way (a merge coordinator, a queue it drives): never gh pr merge here.
    report.update({ step: 'project landing' });
    const output = runProjectLand({ land, cwd, repo, number, base, branch, head });
    report.line(`${output ? `${output}\n` : ''}✓ handed to the project's landing command\n✓ Safe to close this tab. PR #${number} is awaiting merge verification.`);
    report.update({ state: 'merge-queued', step: 'merge queued' });
    return;
  }
  report.update({ step: 'merge rules' });
  const required = api.run(['pr', 'checks', number, '--required', '--json', 'name,bucket']);
  let rows;
  try { rows = JSON.parse(required.stdout); } catch { /* report unreadable checks below */ }
  if (required.status === 1 && !required.stdout?.trim()
    && [`no required checks reported on the '${branch}' branch`, `no checks reported on the '${branch}' branch`].includes(required.stderr?.trim())) rows = [];
  if (![0, 1, 8].includes(required.status) || !Array.isArray(rows)) throw new Error(`could not read required checks: ${required.stderr || required.error?.message || 'invalid response'}`);
  // Explicit endpoint: placeholders would refer to the caller's checkout after mint removes its worktree.
  const rules = api.json(['api', `repos/${repo.nameWithOwner}/rules/branches/${encodeURIComponent(base)}`]);
  if (!Array.isArray(rules)) throw new Error('could not read the base branch\'s merge rules');
  const requiredRules = rules.filter(r => r.type === 'required_status_checks');
  const requiredByRule = requiredRules.some(r => r.parameters?.required_status_checks?.some(c => typeof c.context === 'string' && c.context.length));
  const method = mergeFlag(repo), queue = rules.some(r => r.type === 'merge_queue');
  if (rows.length || requiredByRule) {
    report.update({ step: 'merge queued' });
    api.checked(['pr', 'merge', number, '--auto', method, ...(queue ? [] : ['--delete-branch'])]);
    report.line(`✓ merge queued\n✓ Safe to close this tab. PR #${number} is awaiting merge verification.`);
    report.update({ state: 'merge-queued', step: 'merge queued' });
    return;
  }
  report.update({ step: 'checks' });
  api.checked(['pr', 'checks', number, '--watch', '--interval', '60', '--fail-fast'], watchOptions);
  // Watch returning zero can mean no checks or cancelled work; verify the complete verdict.
  const all = api.json(['pr', 'checks', number, '--json', 'name,bucket']);
  if (!Array.isArray(all) || !all.some(c => c.bucket === 'pass') || all.some(c => !['pass', 'skipping'].includes(c.bucket))) {
    throw new Error('not every check has passed; leaving the pull request open');
  }
  const state = api.json(['pr', 'view', number, '--json', 'mergeStateStatus']).mergeStateStatus;
  const strict = requiredRules.map(r => r.parameters?.strict_required_status_checks_policy);
  if (state === 'DIRTY' || (state === 'BEHIND' && (!strict.length || !strict.every(v => v === false)))) {
    throw new Error('pull request conflicts or is behind without a non-strict base rule; leaving the pull request open');
  }
  api.checked(['pr', 'merge', number, method, ...(queue ? [] : ['--delete-branch'])]);
  report.line(`✓ merge requested\n✓ Safe to close this tab. PR #${number} is awaiting merge verification.`);
  report.update({ state: 'merged', step: 'merged' });
}
