// Parallel blinded review orchestration and mechanical verification; the author owns the synthesis.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { reviewPaths, reviewDocument, reviewSetup, resolveFrontierSeats, publishReview } from './socrates.mjs';
import { findExecutable, preflight, REVIEW_MODE } from '../lib/antigravity-adapter.mjs';
import { FRONTIER_REVIEW_SEATS, profileById } from '../lib/router/profiles.mjs';
import { providerEnv } from '../lib/router/provider-key.mjs';
import {
  checkPanel,
  extractHeadingDigests,
  normalizedBodyDigest,
  platformRequiredReviewers,
} from '../lib/socrates-incorporation.mjs';

export { checkPanel, extractHeadingDigests, normalizedBodyDigest, platformRequiredReviewers };

const REVIEWERS = ['codex', 'claude', 'antigravity'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cell = text => String(text ?? '').replace(/\|/g, '&#124;').replace(/[\r\n]+/g, ' ');
const row = cells => `| ${cells.map(cell).join(' | ')} |`;
const header = '| Reviewer | Status | Reason | Model | How it ran | Critique |';
const separator = '| --- | --- | --- | --- | --- | --- |';
const digestHeader = '| Heading | SHA-256 |';
const digestSeparator = '| --- | --- |';

/** Every sibling `.socrates-*.md` path to blind reviewers against during a parallel panel turn. */
export function siblingCritiqueDenies(file, context, panelOut) {
  const denied = new Set();
  for (const name of [...REVIEWERS, 'panel']) {
    try { denied.add(reviewPaths(file, context, name).out); } catch { /* ignore */ }
  }
  for (const dir of new Set([dirname(panelOut), dirname(file)])) {
    if (!existsSync(dir)) continue;
    try {
      for (const entry of readdirSync(dir)) {
        if (/\.socrates-[^/]+\.md$/.test(entry)) denied.add(join(dir, entry));
      }
    } catch { /* unreadable directory */ }
  }
  return [...denied].sort();
}

function defaultModelFor(reviewer, profile, project) {
  if (reviewer === 'antigravity') return profileById(FRONTIER_REVIEW_SEATS.antigravity[0]).model;
  if (profile?.model) return profile.model;
  return profileById(FRONTIER_REVIEW_SEATS[reviewer][0])?.model ?? (reviewer === 'codex' ? 'CLI default' : project.model);
}

function availability(reviewer, context, { profile = null, env = process.env, platform = process.platform } = {}) {
  if (!findExecutable(env, null, reviewer === 'antigravity' ? 'agy' : reviewer)) return `${reviewer} executable is not on PATH`;
  if (reviewer === 'antigravity') {
    if (platform !== 'darwin' || !findExecutable({}, REVIEW_MODE.wall)) return 'non-darwin: Carbon needs macOS sandbox-exec';
    try {
      const { seats, passed } = resolveFrontierSeats('antigravity', { context, env });
      if (!seats.length) return `no Carbon worker home is ready for the antigravity reviewer: ${passed.map(x => x.text).join('; ')}`;
      const preflightErrors = [];
      for (const seat of seats) {
        const seatEnv = seat.authMode === 'api-key' ? providerEnv('google', env, { main: seat.main }) : env;
        const problems = preflight({ env: seatEnv, worktree: context, workerHome: seat.home, authMode: seat.authMode });
        if (!problems.length) return null;
        preflightErrors.push(`${seat.profile}: ${problems.map(p => p.message).join('; ')}`);
      }
      return preflightErrors.join('; ');
    } catch (e) { return e.message; }
  }
  if (!profile?.model) {
    try {
      const { seats, passed } = resolveFrontierSeats(reviewer, { context, env });
      if (!seats.length) return passed.map(x => x.text).join('; ') || `no ${reviewer} frontier review seat is ready`;
    } catch (e) { return e.message; }
  }
  return null;
}

const BOOL_FLAGS = new Set(['--deny-credentials', '--require-all', '--require-rewrite']);
const VALUE_FLAGS = new Set(['--file', '--context', '--profile', '--reviewers', '--again', '--require', '--allow-degraded']);

export async function panelMain(argv, { context, project, profile, socrates, platform = process.platform }) {
  const opt = k => argv[argv.indexOf(k) + 1];
  const value = k => argv.includes(k) ? opt(k) : undefined;
  try {
    for (let i = argv[0] === 'check' ? 1 : 0; i < argv.length; i++) {
      const flag = argv[i];
      if (!BOOL_FLAGS.has(flag) && !VALUE_FLAGS.has(flag)) throw new Error(`unknown panel option ${flag}`);
      if (VALUE_FLAGS.has(flag) && (!argv[++i]?.trim() || argv[i].startsWith('--'))) throw new Error(`${flag} requires a value`);
    }
    const paths = reviewPaths(value('--file'), context, 'panel');
    const { file, out } = paths;
    const requireAll = argv.includes('--require-all');
    const allowDegraded = value('--allow-degraded')?.trim() ?? null;
    if (argv[0] === 'check') {
      let gaps;
      try {
        gaps = checkPanel(readFileSync(file, 'utf8'), readFileSync(out, 'utf8'), {
          required: value('--require')?.split(',') ?? [],
          requireAll,
          allowDegraded,
          requireRewrite: argv.includes('--require-rewrite'),
          platform,
          documentPath: file,
        });
      } catch (e) { gaps = [`cannot read panel record: ${e.message}`]; }
      if (gaps.length) { console.error(gaps.join('\n')); return 1; }
      console.log('panel synthesis complete'); return 0;
    }
    const reviewers = value('--reviewers')?.split(',') ?? REVIEWERS;
    if (!reviewers.length || new Set(reviewers).size !== reviewers.length || reviewers.some(r => !REVIEWERS.includes(r))) {
      throw new Error('--reviewers must name distinct codex,claude,antigravity reviewers');
    }
    const requiredSeats = requireAll && !allowDegraded ? platformRequiredReviewers(platform) : [];
    const omittedRequired = requiredSeats.filter(r => !reviewers.includes(r));
    if (omittedRequired.length) {
      throw new Error(`--require-all requires ${requiredSeats.join(',')} on ${platform} (missing: ${omittedRequired.join(',')}; pass --allow-degraded <reason> to override)`);
    }
    const previous = existsSync(out) ? readFileSync(out, 'utf8') : null;
    if (previous !== null && !value('--again')) throw new Error('panel record already exists; a material rewrite needs --again <reason>');
    const priorHash = previous?.match(/^Document SHA-256: ([a-f0-9]{64})$/m)?.[1];
    const priorBodyHash = previous?.match(/^Normalized body SHA-256: ([a-f0-9]{64})$/m)?.[1] ?? null;
    const priorPass = Number(previous?.match(/^Pass: (\d+)$/m)?.[1]);
    if (previous !== null && (!priorHash || !Number.isSafeInteger(priorPass) || priorPass < 1)) throw new Error('previous panel record is malformed');
    const rawBytes = readFileSync(file);
    const docText = rawBytes.toString('utf8');
    const documentHash = hash(rawBytes);
    const bodyHash = normalizedBodyDigest(docText);
    const sectionDigests = extractHeadingDigests(docText);
    if (previous !== null && (priorHash === documentHash || (priorBodyHash && priorBodyHash === bodyHash))) {
      throw new Error('--again requires a material rewrite: document SHA-256 is unchanged');
    }
    const setups = Object.fromEntries(reviewers.map(r => [r, reviewSetup(r, { profile, project })]));
    const denyRead = siblingCritiqueDenies(file, context, out);
    // Run all requested reviewers in parallel, blinded to sibling .socrates-*.md files.
    const rows = await Promise.all(reviewers.map(async (reviewer) => {
      const reason = availability(reviewer, context, { profile, platform });
      const review = reviewPaths(file, context, reviewer);
      const result = [reviewer, 'unavailable', reason ?? '', defaultModelFor(reviewer, profile, project), 'not run', review.out];
      if (!reason) {
        try {
          const turn = await reviewDocument(reviewer, {
            context, project, profile, socrates, paths: review, setup: setups[reviewer],
            denyCredentials: argv.includes('--deny-credentials'), preflightLogin: true, denyRead, blinded: true,
          });
          result[1] = 'ran'; result[3] = turn.model; result[4] = turn.how;
        } catch (e) { result[1] = e.unavailable ? 'unavailable' : 'failed'; result[2] = e.message; }
      }
      return result;
    }));
    const carbon = rows.find(r => r[0] === 'antigravity' && r[1] !== 'ran');
    const table = [header, separator, ...rows.map(row)].join('\n');
    const digestBlock = sectionDigests.length
      ? ['', '### Pre-review section digests', '', digestHeader, digestSeparator, ...sectionDigests.map(d => row([d.heading, d.sha256]))]
      : [];
    const record = [
      `# Socrates panel`,
      ...(carbon ? [`**Carbon did not run:** ${cell(carbon[2])}`] : []),
      '',
      `Document: ${file}`,
      `Document SHA-256: ${documentHash}`,
      `Normalized body SHA-256: ${bodyHash}`,
      `Profile: ${profile.name}`,
      `Profile SHA-256: ${profile.hash}`,
      `Pass: ${previous !== null ? priorPass + 1 : 1}`,
      ...(previous !== null ? [`Again: ${cell(value('--again'))}`, `Previous document SHA-256: ${priorHash}`] : []),
      ...(allowDegraded ? [`Degraded: ${cell(allowDegraded)}`] : []),
      '',
      table,
      ...digestBlock,
      '',
      'Paste the following section into the write-up and fill the challenge table and synthesis. Use No challenges. only when none were raised.',
      '',
      '## Adversarial review',
      '',
      table,
      '',
      '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      '',
      '**Synthesis:**',
      '',
    ].join('\n');
    publishReview(out, record);
    console.log(out);
    if (requiredSeats.length) {
      const missing = requiredSeats.filter(name => {
        const r = rows.find(x => x[0] === name);
        return !r || r[1] !== 'ran' || (name === 'antigravity' && r[3] !== 'gemini-4-carbon-high');
      });
      if (missing.length) {
        console.error(`socrates panel: --require-all failed on ${platform}; required reviewer(s) did not run: ${missing.join(', ')} (pass --allow-degraded <reason> to accept a degraded panel)`);
        return 1;
      }
      return 0;
    }
    return rows.some(r => r[1] === 'ran') ? 0 : 1;
  } catch (e) { console.error(`socrates panel: ${e.message}`); return argv[0] === 'check' ? 1 : 64; }
}
