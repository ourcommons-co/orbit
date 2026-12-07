// Parallel blinded review orchestration and mechanical verification; the author owns the synthesis.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { critiquePath, reviewPaths, reviewDocument, reviewSetup, resolveFrontierSeats, publishReview } from './socrates.mjs';
import { loadProfile } from './socrates_profile.mjs';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { findExecutable, preflight, REVIEW_MODE } from '../lib/antigravity-adapter.mjs';
import { FRONTIER_REVIEW_SEATS, profileById } from '../lib/router/profiles.mjs';
import { providerEnv } from '../lib/router/provider-key.mjs';
import {
  checkPanel,
  extractHeadingDigests,
  normalizedBodyDigest,
  PANEL_STANCES,
  parsePanelRecord,
  platformRequiredReviewers,
  tallyWriteup,
} from '../lib/socrates-incorporation.mjs';

export { checkPanel, extractHeadingDigests, normalizedBodyDigest, PANEL_STANCES, platformRequiredReviewers, tallyWriteup };

const REVIEWERS = ['codex', 'claude', 'antigravity'];
const STANCES = PANEL_STANCES;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cell = text => String(text ?? '').replace(/\|/g, '&#124;').replace(/[\r\n]+/g, ' ');
const row = cells => `| ${cells.map(cell).join(' | ')} |`;
const header = '| Reviewer | Status | Reason | Model | How it ran | Critique |';
const separator = '| --- | --- | --- | --- | --- | --- |';
const stanceHeader = '| Reviewer | Stance | Status | Reason | Model | How it ran | Critique |';
const stanceSeparator = '| --- | --- | --- | --- | --- | --- | --- |';
const digestHeader = '| Heading | SHA-256 |';
const digestSeparator = '| --- | --- |';

/** Every sibling `.socrates-*.md` path to blind reviewers against during a parallel panel turn. */
export function siblingCritiqueDenies(file, context, panelOut, stances = []) {
  const denied = new Set();
  for (const name of [...REVIEWERS, 'panel']) {
    try { denied.add(reviewPaths(file, context, name).out); } catch { /* ignore */ }
  }
  for (const stance of stances) {
    for (const name of REVIEWERS) {
      try { denied.add(reviewPaths(file, context, name, { stance }).out); } catch { /* ignore */ }
    }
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

function isRegularFile(path) {
  try {
    const ls = lstatSync(path);
    return !ls.isSymbolicLink() && ls.isFile();
  } catch { return false; }
}

function walkMarkdown(root, out = { writeups: [], panelRecords: [] }) {
  const entries = readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = join(root, entry.name);
    if (entry.isDirectory()) {
      walkMarkdown(full, out);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    if (entry.name.endsWith('.socrates-panel.md')) out.panelRecords.push(full);
    else if (!/\.socrates-[^/]+\.md$/.test(entry.name)) out.writeups.push(full);
  }
  return out;
}

/**
 * Scan `dir` for every write-up whose panel record used stances and aggregate per-stance disposition counts
 * (Accepted, Rejected, Deferred) and challenges raised by both stances. Write-ups lacking a completed synthesis
 * are listed under `skipped` with their path and reason, never counted as zero.
 */
export function tallyPanelDir(dir, { context = null } = {}) {
  if (!dir || !String(dir).trim()) throw new Error('--dir is required');
  const resolved = resolve(dir);
  if (!existsSync(resolved)) throw new Error(`no such directory: ${dir}`);
  if (!statSync(resolved).isDirectory()) throw new Error(`not a directory: ${dir}`);
  const root = realpathSync(resolved);
  const mainRoot = mainCheckout(root) ?? (context ? mainCheckout(context) : null);
  const realMain = mainRoot && existsSync(mainRoot) ? realpathSync(mainRoot) : null;
  const { writeups, panelRecords } = walkMarkdown(root);
  const pairs = [];
  const seenDocs = new Set();
  const seenRecords = new Set();

  for (const docPath of writeups) {
    const sibling = `${docPath.slice(0, -3)}.socrates-panel.md`;
    let recordPath = isRegularFile(sibling) ? sibling : null;
    if (!recordPath && realMain && docPath.startsWith(realMain + sep)) {
      const checkoutRec = critiquePath(docPath, 'panel', { ideas: '\0', main: realMain });
      if (isRegularFile(checkoutRec)) recordPath = checkoutRec;
    }
    if (!recordPath) continue;
    const realRec = realpathSync(recordPath);
    seenDocs.add(docPath);
    seenRecords.add(realRec);
    pairs.push({ docPath, recordPath: realRec, recordText: null });
  }

  for (const recordPath of panelRecords) {
    const realRec = realpathSync(recordPath);
    if (seenRecords.has(realRec)) continue;
    const recordText = readFileSync(realRec, 'utf8');
    const parsed = parsePanelRecord(recordText);
    if (!parsed.hasStances) continue;
    const rawDoc = parsed.documentPath ?? `${realRec.slice(0, -'.socrates-panel.md'.length)}.md`;
    const docPath = existsSync(rawDoc) ? realpathSync(rawDoc) : rawDoc;
    if (seenDocs.has(docPath)) continue;
    seenDocs.add(docPath);
    seenRecords.add(realRec);
    pairs.push({ docPath, recordPath: realRec, recordText });
  }

  pairs.sort((a, b) => a.docPath.localeCompare(b.docPath));

  const stances = Object.fromEntries(STANCES.map(s => [s, { accepted: 0, rejected: 0, deferred: 0, total: 0 }]));
  const both = { accepted: 0, rejected: 0, deferred: 0, total: 0 };
  const counted = [];
  const skipped = [];
  let challenges = 0;

  for (const pair of pairs) {
    const recText = pair.recordText ?? readFileSync(pair.recordPath, 'utf8');
    if (!parsePanelRecord(recText).hasStances) continue;
    if (!isRegularFile(pair.docPath)) {
      skipped.push({ path: pair.docPath, reason: 'write-up file not found' });
      continue;
    }
    const res = tallyWriteup(readFileSync(pair.docPath, 'utf8'), recText);
    if (res.kind === 'ignored') continue;
    if (res.kind === 'skipped') {
      skipped.push({ path: pair.docPath, reason: res.reason });
      continue;
    }
    counted.push(pair.docPath);
    challenges += res.challenges;
    for (const s of STANCES) {
      stances[s].accepted += res.stances[s].accepted;
      stances[s].rejected += res.stances[s].rejected;
      stances[s].deferred += res.stances[s].deferred;
      stances[s].total += res.stances[s].total;
    }
    both.accepted += res.both.accepted;
    both.rejected += res.both.rejected;
    both.deferred += res.both.deferred;
    both.total += res.both.total;
  }

  return { dir: root, writeups: counted, skipped, stances, both, challenges };
}

/** Human-readable report for `socrates panel tally`. */
export function formatTally(result) {
  const lines = [
    `Socrates panel stance tally: ${result.dir}`,
    `Write-ups tallied: ${result.writeups.length} (skipped: ${result.skipped.length}, challenges: ${result.challenges})`,
    '',
    '| Stance | Accepted | Rejected | Deferred | Total |',
    '| --- | --- | --- | --- | --- |',
    ...STANCES.map(s => row([s, result.stances[s].accepted, result.stances[s].rejected, result.stances[s].deferred, result.stances[s].total])),
    '',
    `Both stances: ${result.both.total} (Accepted: ${result.both.accepted}, Rejected: ${result.both.rejected}, Deferred: ${result.both.deferred})`,
  ];
  if (result.skipped.length) {
    lines.push('', 'Skipped (no synthesis):', ...result.skipped.map(s => `- ${s.path}: ${s.reason}`));
  }
  lines.push('', 'Note: these counts record the author\'s dispositions, not a measure of quality.');
  return lines.join('\n');
}

const BOOL_FLAGS = new Set(['--deny-credentials', '--require-all', '--require-rewrite']);
const VALUE_FLAGS = new Set(['--file', '--context', '--profile', '--reviewers', '--stances', '--again', '--require', '--allow-degraded']);
const TALLY_BOOL_FLAGS = new Set(['--json']);
const TALLY_VALUE_FLAGS = new Set(['--dir', '--context']);

export async function panelMain(argv, { context, project, profile, socrates, platform = process.platform }) {
  const opt = k => argv[argv.indexOf(k) + 1];
  const value = k => argv.includes(k) ? opt(k) : undefined;
  try {
    if (argv[0] === 'tally') {
      for (let i = 1; i < argv.length; i++) {
        const flag = argv[i];
        if (!TALLY_BOOL_FLAGS.has(flag) && !TALLY_VALUE_FLAGS.has(flag)) throw new Error(`unknown panel tally option ${flag}`);
        if (TALLY_VALUE_FLAGS.has(flag) && (!argv[++i]?.trim() || argv[i].startsWith('--'))) throw new Error(`${flag} requires a value`);
      }
      const result = tallyPanelDir(value('--dir'), { context: value('--context') ?? context });
      console.log(argv.includes('--json') ? JSON.stringify(result, null, 2) : formatTally(result));
      return 0;
    }
    for (let i = argv[0] === 'check' ? 1 : 0; i < argv.length; i++) {
      const flag = argv[i];
      if (!BOOL_FLAGS.has(flag) && !VALUE_FLAGS.has(flag)) throw new Error(`unknown panel option ${flag}`);
      if (VALUE_FLAGS.has(flag) && (!argv[++i]?.trim() || argv[i].startsWith('--'))) throw new Error(`${flag} requires a value`);
    }
    if (argv[0] === 'check' && argv.includes('--stances')) {
      throw new Error('--stances is not valid for panel check; stances are read from the panel record');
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
    const rawStances = value('--stances');
    const stances = rawStances !== undefined ? rawStances.split(',') : null;
    if (stances !== null && (!stances.length || new Set(stances).size !== stances.length || stances.some(s => !STANCES.includes(s)))) {
      throw new Error('--stances must name distinct adversarial,constructive stances');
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
    const profileOptions = { main: mainCheckout(context) ?? context, config: socrates };
    const stanceProfiles = stances
      ? Object.fromEntries(stances.map(s => [s, s === 'adversarial' ? profile : loadProfile({ ...profileOptions, name: s })]))
      : null;
    const turns = stances
      ? reviewers.flatMap(reviewer => stances.map(stance => ({ reviewer, stance, profile: stanceProfiles[stance] })))
      : reviewers.map(reviewer => ({ reviewer, stance: null, profile }));
    const setups = turns.map(t => reviewSetup(t.reviewer, { profile: t.profile, project }));
    const denyRead = siblingCritiqueDenies(file, context, out, stances ? STANCES : []);
    // Run all requested reviewers (and stances, when given) in parallel, blinded to sibling .socrates-*.md files.
    const results = await Promise.all(turns.map(async (turn, idx) => {
      const reason = availability(turn.reviewer, context, { profile: turn.profile, platform });
      const review = reviewPaths(file, context, turn.reviewer, { stance: turn.stance });
      const outcome = {
        reviewer: turn.reviewer,
        stance: turn.stance,
        status: 'unavailable',
        reason: reason ?? '',
        model: defaultModelFor(turn.reviewer, turn.profile, project),
        how: 'not run',
        critique: review.out,
      };
      if (!reason) {
        try {
          const ran = await reviewDocument(turn.reviewer, {
            context, project, profile: turn.profile, socrates, paths: review, setup: setups[idx],
            denyCredentials: argv.includes('--deny-credentials'), preflightLogin: true, denyRead, blinded: true,
            stance: turn.stance,
          });
          outcome.status = 'ran'; outcome.model = ran.model; outcome.how = ran.how;
        } catch (e) { outcome.status = e.unavailable ? 'unavailable' : 'failed'; outcome.reason = e.message; }
      }
      return outcome;
    }));
    const carbonFailed = results.filter(r => r.reviewer === 'antigravity' && r.status !== 'ran');
    const carbonNotice = !carbonFailed.length ? null
      : new Set(carbonFailed.map(r => r.reason)).size === 1
        ? carbonFailed[0].reason
        : carbonFailed.map(r => `${r.stance ? `${r.stance}: ` : ''}${r.reason}`).join('; ');
    const table = stances
      ? [stanceHeader, stanceSeparator, ...results.map(r => row([r.reviewer, r.stance, r.status, r.reason, r.model, r.how, r.critique]))].join('\n')
      : [header, separator, ...results.map(r => row([r.reviewer, r.status, r.reason, r.model, r.how, r.critique]))].join('\n');
    const digestBlock = sectionDigests.length
      ? ['', '### Pre-review section digests', '', digestHeader, digestSeparator, ...sectionDigests.map(d => row([d.heading, d.sha256]))]
      : [];
    const profileMeta = stances
      ? [
        `Stances: ${stances.join(', ')}`,
        ...stances.flatMap(s => [`Profile (${s}): ${stanceProfiles[s].name}`, `Profile SHA-256 (${s}): ${stanceProfiles[s].hash}`]),
      ]
      : [`Profile: ${profile.name}`, `Profile SHA-256: ${profile.hash}`];
    const ranRaisers = stances ? results.filter(r => r.status === 'ran').map(r => `${r.reviewer}/${r.stance}`) : [];
    const raiserHint = stances
      ? [ranRaisers.length
        ? `Name raisers in Raised by as \`<reviewer>/<stance>\` (ran: ${ranRaisers.join(', ')}).`
        : 'Name raisers in Raised by as `<reviewer>/<stance>`.', '']
      : [];
    const record = [
      `# Socrates panel`,
      ...(carbonNotice ? [`**Carbon did not run:** ${cell(carbonNotice)}`] : []),
      '',
      `Document: ${file}`,
      `Document SHA-256: ${documentHash}`,
      `Normalized body SHA-256: ${bodyHash}`,
      ...profileMeta,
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
      ...raiserHint,
      '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      '',
      '**Synthesis:**',
      '',
    ].join('\n');
    publishReview(out, record);
    console.log(out);
    if (requiredSeats.length) {
      const missing = stances
        ? requiredSeats.flatMap(name => stances.flatMap(stance => {
          const r = results.find(x => x.reviewer === name && x.stance === stance);
          return !r || r.status !== 'ran' || (name === 'antigravity' && r.model !== 'gemini-4-carbon-high')
            ? [`${name}/${stance}`] : [];
        }))
        : requiredSeats.filter(name => {
          const r = results.find(x => x.reviewer === name);
          return !r || r.status !== 'ran' || (name === 'antigravity' && r.model !== 'gemini-4-carbon-high');
        });
      if (missing.length) {
        console.error(`socrates panel: --require-all failed on ${platform}; required reviewer(s) did not run: ${missing.join(', ')} (pass --allow-degraded <reason> to accept a degraded panel)`);
        return 1;
      }
      return 0;
    }
    return results.some(r => r.status === 'ran') ? 0 : 1;
  } catch (e) { console.error(`socrates panel: ${e.message}`); return argv[0] === 'check' ? 1 : 64; }
}
