// gh-rest.mjs: the few pull request reads Orbit needs, through GitHub's REST API (`gh api`), for sessions where the
// GraphQL API that `gh pr …` uses is refused (a cloud Claude Code session's GitHub proxy; docs/CLOUD.md). Each
// function takes an async `gh(args) -> { status, stdout, stderr }`. Spec: tests/cloud.test.mjs.

/** owner/name from a git remote URL: https, ssh, or a proxy path ending /<owner>/<name>[.git]; null when unreadable. */
export function repoFromRemote(url) {
  const m = String(url ?? '').trim().match(/[/:]([^/:\s]+)\/([^/\s]+?)(?:\.git)?\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Whether a gh failure is GraphQL being refused, the case worth a REST fallback. */
export const graphqlRefused = (text) => /graphql/i.test(String(text ?? ''));

async function json(gh, args) {
  const r = await gh(['api', ...args]);
  if (r.status !== 0) throw new Error((r.stderr || `gh api exited ${r.status}`).trim().split('\n')[0]);
  return JSON.parse(r.stdout);
}

/**
 * The open pull requests authored by the authenticated user in repo, shaped like `gh pr list --json
 * number,title,headRefName,statusCheckRollup` (statusCheckRollup holds the head's ci-ok check runs only).
 */
export async function myOpenPrsRest(gh, repo, { maxPages = 10 } = {}) {
  const me = (await json(gh, ['user'])).login;
  const mine = [];
  for (let page = 1; page <= maxPages; page++) {
    const rows = await json(gh, ['-X', 'GET', `repos/${repo}/pulls`, '-f', 'state=open', '-f', 'per_page=100', '-f', `page=${page}`]);
    mine.push(...rows.filter((p) => p?.user?.login === me));
    if (rows.length < 100) break;
    if (page === maxPages) throw new Error(`PR list reached its ${maxPages * 100}-item limit; the complete list is unavailable`);
  }
  return Promise.all(mine.map(async (p) => {
    const runs = await json(gh, ['-X', 'GET', `repos/${repo}/commits/${p.head.sha}/check-runs`, '-f', 'check_name=ci-ok', '-f', 'per_page=100']);
    const statusCheckRollup = (runs.check_runs ?? []).map((c) => ({
      __typename: 'CheckRun', name: c.name, status: String(c.status ?? '').toUpperCase(),
      conclusion: c.conclusion ? String(c.conclusion).toUpperCase() : null, startedAt: c.started_at, completedAt: c.completed_at, detailsUrl: c.details_url,
    }));
    return { number: p.number, title: p.title, headRefName: p.head.ref, statusCheckRollup };
  }));
}
