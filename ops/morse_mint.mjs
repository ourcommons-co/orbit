#!/usr/bin/env node
// morse_mint.mjs: what the operator's choice on a mint proposal does (docs/MORSE.md, "Mint proposals"). An enrolled
// session proposes a task (orbit morse propose-mint, lib/morse/broker.mjs proposeMint); the operator answers it in
// FOR YOU, the MORSE panel or the console, through the reviewed answer picker (ops/morse_panel.mjs respond), which
// then calls mintOutcome:
//   Mint it     MINT's own interview (wt mint, ops/agents.zsh _wt_mint) opens in a new tab with the draft prefilled
//   Edit first  the same interview, the draft editable and marked unreviewed
//   Discard     nothing opens; the reason the operator gives (optional) goes to the proposer
// Nothing is minted without the interview's own confirmation, and the task the interview writes records
// origin: { by: agent, via: morse, session, proposal }. Each choice closes the proposal with its reason and tells the
// proposer the outcome as a Morse message, which it reads at its next turn boundary.
//
//   node morse_mint.mjs fields <draft file>   the draft's title, description, type, unreviewed and origin, NUL-separated
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../lib/morse/store.mjs';
import { close, send } from '../lib/morse/broker.mjs';
import { MINT_OPTIONS } from '../lib/morse/contracts.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));

/** The draft file the interview reads (ORBIT_MINT_DRAFT): under the project's Morse folder, one per proposal. */
export const draftFile = (dir, qid) => join(dir, 'mint', `${qid}.json`);

/** The interview's prefilled description: the summary, then why, when there is one. */
export const draftDescription = (mint) => [mint.summary, ...(mint.why ? ['', `Why: ${mint.why}`] : [])].join('\n');

/** Open MINT's interview in a new Ghostty tab of the project (ops/agents.zsh _agent_tab), on `file`. */
export function openMintTab({ main, file }) {
  const command = `ORBIT_MINT_DRAFT=${shellQuote(file)} wt mint`;
  execFileSync('zsh', ['-c', `source ${shellQuote(join(OPS, 'agents.zsh'))} && _agent_tab claude ${shellQuote(main)} ${shellQuote('📝 mint proposal')} ${shellQuote(command)}`],
    { stdio: ['ignore', 'ignore', 'inherit'], timeout: 15_000 });
}
const shellQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/**
 * After the operator decided proposal `qid` with `answers` (respond's): act on the choice. Returns
 * { choice, file?, notice } for the panel to show, or null when `qid` is no mint proposal.
 */
export function mintOutcome(at, qid, answers, { openTab = openMintTab, reason: why = '', now = new Date() } = {}) {
  const entry = load(at.dir).state?.questions?.[qid];
  const mint = entry?.question.mint;
  if (!mint) return null;
  const choice = Object.values(answers)[0];
  if (!MINT_OPTIONS.includes(choice)) throw new Error(`a mint proposal's answer is one of ${MINT_OPTIONS.join(', ')}`);
  let file = null, notice;
  if (choice === 'Discard') notice = `Discarded "${mint.title}"; nothing was minted.`;
  else {
    file = draftFile(at.dir, qid);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify({ title: mint.title, description: draftDescription(mint), type: mint.type, unreviewed: choice === 'Edit first',
      origin: { by: 'agent', via: 'morse', session: entry.question.session, proposal: qid } })}\n`, { mode: 0o600 });
    openTab({ main: at.main, file });
    notice = `MINT's interview opened in a new tab${choice === 'Edit first' ? ', the draft marked unreviewed' : ''}; the task is minted only when you confirm it there.`;
  }
  const given = String(why ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);   // Discard's reason, as the operator typed it
  const reason = choice === 'Discard' ? `discarded by the operator${given ? `: ${given}` : ''}` : `${choice}: MINT's interview opened`;
  close(at.dir, qid, { by: 'operator', reason, now });
  const body = choice === 'Discard' ? `The operator discarded your mint proposal "${mint.title}" (${qid})${given ? `: ${given}` : ''}; nothing was minted.`
    : `The operator chose ${choice} for your mint proposal "${mint.title}" (${qid}): MINT's interview is open, and the task is minted only when the operator confirms it there.`;
  try { send(at.dir, { from: 'morse', to: entry.question.session, kind: 'notice', body, correlation: qid, now }); }
  catch (e) { if (!['unknown-recipient'].includes(e.code)) throw e; }   // the proposer has ended: the closed proposal keeps the reason
  return { choice, file, notice };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, file] = process.argv.slice(2);
  if (command !== 'fields' || !file) { process.stderr.write('usage: node morse_mint.mjs fields <draft file>\n'); process.exit(2); }
  const d = JSON.parse(readFileSync(file, 'utf8'));
  process.stdout.write([d.title ?? '', d.description ?? '', d.type ?? '', d.unreviewed ? '1' : '', JSON.stringify(d.origin ?? null)].join('\0'));
}
