// Serial review orchestration and mechanical verification; the author owns the synthesis.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { reviewPaths, reviewDocument, reviewSetup, antigravitySeat, publishReview } from './socrates.mjs';
import { findExecutable, preflight, REVIEW_MODE } from '../lib/antigravity-adapter.mjs';
import { providerEnv } from '../lib/router/provider-key.mjs';
import { parseDispositions } from '../lib/socrates-incorporation.mjs';

const REVIEWERS = ['codex', 'claude', 'antigravity'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cell = text => String(text ?? '').replace(/\|/g, '&#124;').replace(/[\r\n]+/g, ' ');
const row = cells => `| ${cells.map(cell).join(' | ')} |`;
const header = '| Reviewer | Status | Reason | Model | How it ran | Critique |';
const separator = '| --- | --- | --- | --- | --- | --- |';

function availability(reviewer, context) {
  if (!findExecutable(process.env, null, reviewer === 'antigravity' ? 'agy' : reviewer)) return `${reviewer} executable is not on PATH`;
  if (reviewer !== 'antigravity') return null;
  try {
    const seat = antigravitySeat({ context });
    const env = seat.authMode === 'api-key' ? providerEnv('google', process.env, { main: seat.main }) : process.env;
    const problems = preflight({ env, worktree: context, workerHome: seat.home, authMode: seat.authMode });
    if (problems.length) return problems.map(p => p.message).join('; ');
    if (process.platform !== 'darwin' || !findExecutable({}, REVIEW_MODE.wall)) return 'Carbon needs macOS sandbox-exec';
    return null;
  } catch (e) { return e.message; }
}

// Only the record's own header table is read; its paste skeleton is a second copy.
function tableRows(text, first) {
  const lines = text.split('\n');
  const start = lines.findIndex(l => l.startsWith(`| ${first} |`));
  if (start < 0) return [];
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break;
    rows.push(line.split('|').slice(1, -1).map(c => c.trim()));
  }
  return rows;
}

export function checkPanel(writeup, record, required = []) {
  const gaps = [];
  const section = writeup.match(/^## Adversarial review\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m)?.[1] ?? '';
  if (!section) gaps.push('missing ## Adversarial review section');
  const expected = tableRows(record, 'Reviewer');
  const actual = tableRows(section, 'Reviewer');
  if (!expected.length || expected.some(r => !REVIEWERS.includes(r[0]) || !['ran', 'unavailable', 'failed'].includes(r[1]))) gaps.push('invalid panel reviewer record');
  if (actual.length !== expected.length) gaps.push('reviewer table must have one row per recorded reviewer');
  for (const r of expected) {
    const matches = actual.filter(a => a[0] === r[0]);
    if (matches.length !== 1 || matches[0][1] !== r[1] || matches[0][3] !== r[3]) gaps.push(`${r[0]} status/model must match the panel record`);
    if (matches.length === 1 && (!matches[0][4] || (r[1] !== 'ran' && !matches[0][2]))) gaps.push(`${r[0]} needs how it ran and a reason when it did not`);
  }
  for (const name of required) {
    const r = expected.find(r => r[0] === name);
    if (!r || r[1] !== 'ran' || (name === 'antigravity' && r[3] !== 'gemini-4-carbon-high')) gaps.push(`${name} must have run${name === 'antigravity' ? ' on gemini-4-carbon-high' : ''}`);
  }
  const challenges = tableRows(section, 'ID');
  if (!challenges.length && !/^No challenges\.\s*$/m.test(section)) gaps.push('add challenge rows or No challenges.');
  const ids = new Set();
  for (const c of challenges) {
    const parsed = parseDispositions(row(c));
    if (c.length !== 7 || parsed.length !== 1 || !c[3] || !c[6] || ids.has(c[0].toUpperCase())) gaps.push(`${c[0] || 'challenge'} needs a unique ID, disposition, reason and challenge`);
    ids.add(c[0].toUpperCase());
    const raised = (c[4] ?? '').split(/[,\s]+/).filter(Boolean);
    if (!raised.length || raised.some(name => !expected.some(r => r[0] === name && r[1] === 'ran'))) gaps.push(`${c[0]} Raised by must name only reviewers that ran`);
  }
  if (!/^\*\*Synthesis:\*\*[^\S\n]*\S[^\n]*$/m.test(section)) gaps.push('fill **Synthesis:** with text');
  return gaps;
}

export async function panelMain(argv, { context, project, profile, socrates }) {
  const opt = k => argv[argv.indexOf(k) + 1];
  const value = k => argv.includes(k) ? opt(k) : undefined;
  try {
    const allowed = new Set(['--file', '--context', '--profile', '--reviewers', '--again', '--require', '--deny-credentials']);
    for (let i = argv[0] === 'check' ? 1 : 0; i < argv.length; i++) {
      const flag = argv[i];
      if (!allowed.has(flag)) throw new Error(`unknown panel option ${flag}`);
      if (flag !== '--deny-credentials' && (!argv[++i]?.trim() || argv[i].startsWith('--'))) throw new Error(`${flag} requires a value`);
    }
    const paths = reviewPaths(value('--file'), context, 'panel');
    const { file, out } = paths;
    if (argv[0] === 'check') {
      let gaps;
      try { gaps = checkPanel(readFileSync(file, 'utf8'), readFileSync(out, 'utf8'), value('--require')?.split(',') ?? []); }
      catch (e) { gaps = [`cannot read panel record: ${e.message}`]; }
      if (gaps.length) { console.error(gaps.join('\n')); return 1; }
      console.log('panel synthesis complete'); return 0;
    }
    const reviewers = value('--reviewers')?.split(',') ?? REVIEWERS;
    if (!reviewers.length || new Set(reviewers).size !== reviewers.length || reviewers.some(r => !REVIEWERS.includes(r))) throw new Error('--reviewers must name distinct codex,claude,antigravity reviewers');
    const previous = existsSync(out) ? readFileSync(out, 'utf8') : null;
    if (previous !== null && !value('--again')) throw new Error('panel record already exists; a material rewrite needs --again <reason>');
    const priorHash = previous?.match(/^Document SHA-256: ([a-f0-9]{64})$/m)?.[1];
    const priorPass = Number(previous?.match(/^Pass: (\d+)$/m)?.[1]);
    if (previous !== null && (!priorHash || !Number.isSafeInteger(priorPass) || priorPass < 1)) throw new Error('previous panel record is malformed');
    const documentHash = hash(readFileSync(file));
    if (previous !== null && priorHash === documentHash) throw new Error('--again requires a material rewrite: document SHA-256 is unchanged');
    const setups = Object.fromEntries(reviewers.map(r => [r, reviewSetup(r, { profile, project })]));
    const rows = [];
    for (const reviewer of reviewers) {
      const reason = availability(reviewer, context);
      const review = reviewPaths(file, context, reviewer);
      const result = [reviewer, 'unavailable', reason ?? '', reviewer === 'antigravity' ? 'gemini-4-carbon-high' : profile.model ?? (reviewer === 'codex' ? 'CLI default' : project.model), 'not run', review.out];
      if (!reason) {
        try {
          const turn = await reviewDocument(reviewer, { context, project, profile, socrates, paths: review, setup: setups[reviewer], denyCredentials: argv.includes('--deny-credentials'), preflightLogin: true });
          result[1] = 'ran'; result[3] = turn.model; result[4] = turn.how;
        } catch (e) { result[1] = e.unavailable ? 'unavailable' : 'failed'; result[2] = e.message; }
      }
      rows.push(result);
    }
    const carbon = rows.find(r => r[0] === 'antigravity' && r[1] !== 'ran');
    const table = [header, separator, ...rows.map(row)].join('\n');
    const record = [`# Socrates panel`, ...(carbon ? [`**Carbon did not run:** ${cell(carbon[2])}`] : []), '',
      `Document SHA-256: ${documentHash}`, `Profile: ${profile.name}`, `Profile SHA-256: ${profile.hash}`, `Pass: ${previous !== null ? priorPass + 1 : 1}`,
      ...(previous !== null ? [`Again: ${cell(value('--again'))}`, `Previous document SHA-256: ${priorHash}`] : []), '', table, '',
      'Paste the following section into the write-up and fill the challenge table and synthesis. Use No challenges. only when none were raised.', '',
      '## Adversarial review', '', table, '', '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
      '| --- | --- | --- | --- | --- | --- | --- |', '', '**Synthesis:**', ''].join('\n');
    publishReview(out, record);
    console.log(out);
    return rows.some(r => r[1] === 'ran') ? 0 : 1;
  } catch (e) { console.error(`socrates panel: ${e.message}`); return argv[0] === 'check' ? 1 : 64; }
}
