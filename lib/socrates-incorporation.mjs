// socrates-incorporation.mjs: deterministic pre-drain Socrates gate and mechanical diff-incorporation check (PR-9).
// Enforces a single cross-family read-only review (zero design-map profile injection) for initiatives with >=3 tasks
// or any path-derived high-consequence task, and verifies every Accepted finding maps to an actual file diff.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { effectiveConsequence, matchesGlob } from './task-readiness.mjs';

export const SOCRATES_MIN_MEMBERS = 3;
export const CROSS_FAMILY_HARNESSES = Object.freeze(['antigravity', 'claude', 'codex']);
export const PANEL_REVIEWERS = Object.freeze(['codex', 'claude', 'antigravity']);
export const PANEL_STANCES = Object.freeze(['adversarial', 'constructive']);
const INITIATIVE_ID_RE = /^[a-z]{1,3}-[0-9a-z]+$/i;

const sha256 = (text) => createHash('sha256').update(String(text ?? ''), 'utf8').digest('hex');

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

/** Plan-defining snapshot of a task, omitting execution-lifecycle fields (status, AC done marks, actuals, route, file). */
function planTaskSnapshot(task) {
  if (!task || typeof task !== 'object') return null;
  const criteria = Array.isArray(task.acceptance_criteria)
    ? task.acceptance_criteria.map((ac) => {
      if (!ac || typeof ac !== 'object') return ac;
      const { done: _done, ...rest } = ac;
      return rest;
    })
    : [];
  return {
    id: String(task.id ?? '').toUpperCase(),
    title: String(task.title ?? ''),
    type: task.type ?? null,
    kind: task.kind ?? null,
    owner: task.owner ?? null,
    stream: task.stream ?? null,
    points: task.points ?? null,
    depends_on: Array.isArray(task.depends_on) ? [...new Set(task.depends_on.map((d) => String(d).toUpperCase()))].sort() : [],
    ...(Object.hasOwn(task, 'waits_for') ? { waits_for: task.waits_for } : {}),
    tags: Array.isArray(task.tags) ? [...new Set(task.tags.map((t) => String(t).toLowerCase()))].sort() : [],
    summary: String(task.summary ?? '').replace(/\r\n?/g, '\n').trim(),
    acceptance_criteria: criteria,
    spec: task.spec ?? null,
  };
}

/**
 * Deterministic SHA-256 revision of an initiative and its member set.
 * Changes whenever members are added/removed or any plan-defining field (title, summary, depends_on, spec,
 * acceptance_criteria, kind, tags, points, owner, stream) changes; stays stable across execution-lifecycle updates
 * (status TODO->DONE, AC done marks, actuals, archiving) so a resumed drain keeps matching its approved review.
 */
export function initiativeRevision(initiative, memberTasks = []) {
  const initId = typeof initiative === 'string'
    ? initiative.toUpperCase()
    : String(initiative?.id ?? '').toUpperCase();
  const initSnap = initiative && typeof initiative === 'object' ? planTaskSnapshot(initiative) : { id: initId };
  const members = (Array.isArray(memberTasks) ? memberTasks : [])
    .filter(Boolean)
    .map((m) => (typeof m === 'string' ? { id: m.toUpperCase() } : planTaskSnapshot(m)))
    .filter((m) => m && m.id && m.id !== initId)
    .sort((a, b) => a.id.localeCompare(b.id));
  return sha256(canonicalJson({ version: 1, initiative: initSnap, members }));
}

/** Directory under the main checkout where `orbit pm critique <EN-id>` writes pre-drain review records. */
export const pmCritiqueDir = (main) => join(main, '.orbit', 'pm', 'critique');

/** Stable JSON review record path for an initiative under `<main>/.orbit/pm/critique/`. */
export function pmCritiqueRecordPath(main, initiativeId) {
  const id = String(initiativeId ?? '').trim();
  if (!INITIATIVE_ID_RE.test(id)) throw new Error(`invalid initiative id for critique record: ${initiativeId}`);
  return join(pmCritiqueDir(main), `${id.toLowerCase()}.json`);
}

/**
 * Pick the primary reviewer to record from a panel run: prefers Carbon (`antigravity`) when `carbonFirst` is true and
 * cross-family, else the first cross-family reviewer that ran; falls back to the first reviewer that ran (which is
 * same-family if only the author's family ran, so `checkSocratesGate` rejects it as `same_family_review`).
 */
export function pickPanelReviewer(reviewersRan = [], planAuthor = 'claude', { carbonFirst = true } = {}) {
  const author = String(planAuthor ?? 'claude').toLowerCase();
  const ran = (Array.isArray(reviewersRan) ? reviewersRan : [])
    .map((r) => String(r ?? '').toLowerCase().split('/')[0])
    .filter((r) => CROSS_FAMILY_HARNESSES.includes(r));
  const cross = ran.filter((r) => r !== author);
  if (cross.length > 0) {
    if (carbonFirst && cross.includes('antigravity')) return 'antigravity';
    return cross[0];
  }
  return ran[0] ?? null;
}

/**
 * Find the newest pre-drain review record for `initiativeId` under `<main>/.orbit/pm/critique/`.
 * Returns `{ path, record, error }` or `null` when no matching record exists. Rejects symlinked directories/files.
 */
export function findLatestSocratesReview(main, initiativeId) {
  const id = String(initiativeId ?? '').trim();
  if (!main || !INITIATIVE_ID_RE.test(id)) return null;
  const idUpper = id.toUpperCase();
  const idLower = id.toLowerCase();
  const dir = pmCritiqueDir(main);
  if (!existsSync(dir)) return null;
  let dirStat;
  try { dirStat = lstatSync(dir); } catch (e) { return { path: dir, record: null, error: e.message }; }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    return { path: dir, record: null, error: 'critique directory is not a regular directory' };
  }

  const candidateFiles = [];
  const collectJson = (folder, inInitiativeSubdir) => {
    let entries;
    try { entries = readdirSync(folder, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      candidateFiles.push({
        path: join(folder, entry.name),
        name: inInitiativeSubdir ? `${idLower}/${entry.name}` : entry.name,
        matchesName: inInitiativeSubdir || entry.name === `${idLower}.json` || entry.name.startsWith(`${idLower}-`),
      });
    }
  };
  collectJson(dir, false);
  const subDir = join(dir, idLower);
  if (existsSync(subDir)) {
    try {
      const subStat = lstatSync(subDir);
      if (!subStat.isSymbolicLink() && subStat.isDirectory()) collectJson(subDir, true);
    } catch { /* unreadable subdir ignored */ }
  }

  const matched = [];
  for (const item of candidateFiles) {
    let st;
    try { st = statSync(item.path); } catch { continue; }
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(item.path, 'utf8'));
    } catch (e) {
      if (item.matchesName) {
        matched.push({ path: item.path, name: item.name, record: null, error: `malformed JSON: ${e.message}`, sortTime: st.mtimeMs, mtimeMs: st.mtimeMs });
      }
      continue;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      if (item.matchesName) {
        matched.push({ path: item.path, name: item.name, record: null, error: 'review record must be a JSON object', sortTime: st.mtimeMs, mtimeMs: st.mtimeMs });
      }
      continue;
    }
    if (parsed.initiative != null) {
      if (String(parsed.initiative).toUpperCase() !== idUpper) continue;
    } else if (!item.matchesName) {
      continue;
    }
    const createdTs = typeof parsed.created_at === 'string' ? Date.parse(parsed.created_at) : NaN;
    const sortTime = Number.isFinite(createdTs) ? createdTs : st.mtimeMs;
    matched.push({ path: item.path, name: item.name, record: parsed, error: null, sortTime, mtimeMs: st.mtimeMs });
  }
  if (!matched.length) return null;
  matched.sort((a, b) => (b.sortTime - a.sortTime) || (b.mtimeMs - a.mtimeMs) || b.name.localeCompare(a.name));
  const best = matched[0];
  return { path: best.path, record: best.record, error: best.error };
}

/** Platform-aware required reviewers for `--require-all`: all 3 seats on Darwin, codex+claude off Darwin. */
export function platformRequiredReviewers(platform = process.platform) {
  return platform === 'darwin' ? ['codex', 'claude', 'antigravity'] : ['codex', 'claude'];
}

/** Collapse all whitespace runs so 1-space / blank-line / line-wrap edits produce an identical digest. */
export const normalizeSectionContent = (text = '') => String(text ?? '').replace(/\s+/g, ' ').trim();

/** Canonical lookup key for a `## Heading` reference (strips backticks, `#` markers, extra spaces, case). */
export const normalizeHeadingKey = (raw = '') => String(raw ?? '')
  .trim()
  .replace(/^`+|`+$/g, '')
  .trim()
  .replace(/^#{1,6}\s+/, '')
  .replace(/\s+#+\s*$/, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

function parseDocumentSections(markdown = '') {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  let fence = null;
  let current = null;
  let inReview = false;
  const sections = [];
  const bodyLines = [];
  const flush = () => {
    if (current) {
      sections.push({ heading: current.heading, key: current.key, content: current.lines.join('\n') });
      current = null;
    }
  };
  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fence) fence = { char: marker[0], len: marker.length };
      else if (marker[0] === fence.char && marker.length >= fence.len && /^\s*(`{3,}|~{3,})\s*$/.test(line)) fence = null;
    }
    if (!fence) {
      const h2 = line.match(/^##\s+(.+?)\s*#*\s*$/);
      if (h2) {
        flush();
        const heading = h2[1].trim();
        const key = normalizeHeadingKey(heading);
        if (key === 'adversarial review') {
          inReview = true;
          continue;
        }
        inReview = false;
        current = { heading, key, lines: [] };
        bodyLines.push(line);
        continue;
      }
      if (/^#\s+/.test(line)) {
        flush();
        inReview = false;
        bodyLines.push(line);
        continue;
      }
    }
    if (inReview) continue;
    bodyLines.push(line);
    if (current) current.lines.push(line);
  }
  flush();
  return { sections, bodyWithoutReview: bodyLines.join('\n') };
}

/**
 * Normalized per-`## Heading` SHA-256 digests of a Markdown document, excluding `## Adversarial review` and ignoring
 * headings inside fenced code blocks. Duplicate normalized keys combine their contents in document order.
 */
export function extractHeadingDigests(markdown = '') {
  const { sections } = parseDocumentSections(markdown);
  const grouped = new Map();
  for (const s of sections) {
    if (grouped.has(s.key)) grouped.get(s.key).contents.push(s.content);
    else grouped.set(s.key, { heading: s.heading, key: s.key, contents: [s.content] });
  }
  return [...grouped.values()].map(({ heading, key, contents }) => ({
    heading,
    key,
    sha256: sha256(normalizeSectionContent(contents.join('\n'))),
  }));
}

/** Normalized SHA-256 digest of the whole document excluding `## Adversarial review`. */
export function normalizedBodyDigest(markdown = '') {
  const { bodyWithoutReview } = parseDocumentSections(markdown);
  return sha256(normalizeSectionContent(bodyWithoutReview));
}

function tableRows(text, first) {
  const lines = String(text ?? '').split('\n');
  const start = lines.findIndex((l) => l.startsWith(`| ${first} |`));
  if (start < 0) return [];
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break;
    rows.push(line.split('|').slice(1, -1).map((c) => c.trim()));
  }
  return rows;
}

const unescapeCell = (text) => String(text ?? '').replace(/&#124;/g, '|').trim();
const formatTableRow = (cells) => `| ${cells.map((c) => String(c ?? '').replace(/\|/g, '&#124;').replace(/[\r\n]+/g, ' ')).join(' | ')} |`;

function parseReviewerTable(text) {
  const lines = String(text ?? '').split('\n');
  const start = lines.findIndex((l) => l.startsWith('| Reviewer |'));
  if (start < 0) return { hasStanceColumn: false, turns: [] };
  const headers = lines[start].split('|').slice(1, -1).map((c) => c.trim().toLowerCase());
  const hasStanceColumn = headers[1] === 'stance';
  const turns = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (hasStanceColumn) {
      turns.push({
        reviewer: cells[0] ?? '',
        stance: cells[1] ?? '',
        status: cells[2] ?? '',
        reason: cells[3] ?? '',
        model: cells[4] ?? '',
        how: cells[5] ?? '',
        critique: cells[6] ?? '',
        cells,
      });
    } else {
      turns.push({
        reviewer: cells[0] ?? '',
        stance: null,
        status: cells[1] ?? '',
        reason: cells[2] ?? '',
        model: cells[3] ?? '',
        how: cells[4] ?? '',
        critique: cells[5] ?? '',
        cells,
      });
    }
  }
  return { hasStanceColumn, turns };
}

/** Parse metadata, reviewer rows (with optional stances), and pre-review per-Heading digests from a `.socrates-panel.md` record. */
export function parsePanelRecord(record = '') {
  const text = String(record ?? '');
  const { hasStanceColumn, turns } = parseReviewerTable(text);
  const stancesLine = text.match(/^Stances:\s*(.+)$/m)?.[1]?.trim() ?? null;
  const headerStances = stancesLine ? stancesLine.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean) : [];
  const tableStances = hasStanceColumn ? [...new Set(turns.map((t) => t.stance).filter(Boolean))] : [];
  const stances = headerStances.length ? headerStances : tableStances;
  const hasStances = Boolean(hasStanceColumn || stancesLine);
  const reviewers = hasStanceColumn
    ? turns.map((t) => [`${t.reviewer}/${t.stance}`, t.status, t.reason, t.model, t.how, t.critique])
    : turns.map((t) => t.cells);
  const documentPath = text.match(/^Document:\s*(.+)$/m)?.[1]?.trim() ?? null;
  const documentSha256 = text.match(/^Document SHA-256:\s*([a-f0-9]{64})$/m)?.[1] ?? null;
  const normalizedBodySha256 = text.match(/^Normalized body SHA-256:\s*([a-f0-9]{64})$/m)?.[1] ?? null;
  const degradedReason = text.match(/^Degraded:\s*(.+)$/m)?.[1]?.trim() ?? null;
  const sectionDigests = new Map();
  for (const r of tableRows(text, 'Heading')) {
    if (r.length >= 2 && /^[a-f0-9]{64}$/.test(r[1])) {
      const heading = unescapeCell(r[0]);
      const key = normalizeHeadingKey(heading);
      if (key) sectionDigests.set(key, { heading, sha256: r[1] });
    }
  }
  return {
    reviewers,
    turns,
    stances,
    hasStances,
    hasStanceColumn,
    documentPath,
    documentSha256,
    normalizedBodySha256,
    degradedReason,
    sectionDigests,
    hasPreReviewDigests: Boolean(normalizedBodySha256 || sectionDigests.size > 0),
  };
}

/**
 * Mechanically verify a document's `## Adversarial review` section against its `.socrates-panel.md` record,
 * including platform-aware `--require-all` seats, dual-stance `<reviewer>/<stance>` turns and raisers,
 * and per-`## Heading` normalized content digest rewrites.
 */
export function checkPanel(writeup, record, requiredOrOptions = [], extraOptions = {}) {
  const opts = Array.isArray(requiredOrOptions)
    ? { required: requiredOrOptions, ...extraOptions }
    : { ...(requiredOrOptions && typeof requiredOrOptions === 'object' ? requiredOrOptions : {}), ...extraOptions };
  const {
    required = [],
    requireAll = false,
    allowDegraded = null,
    requireRewrite = false,
    platform = process.platform,
    changedFiles = null,
    documentPath = null,
  } = opts;
  const gaps = [];
  if (allowDegraded !== null && allowDegraded !== undefined && !String(allowDegraded).trim()) {
    gaps.push('--allow-degraded requires a non-empty reason');
  }
  const section = String(writeup ?? '').match(/^## Adversarial review\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m)?.[1] ?? '';
  if (!section) gaps.push('missing ## Adversarial review section');
  const parsedRecord = parsePanelRecord(record);
  const expected = parsedRecord.turns;
  const actualTable = parseReviewerTable(section);
  const actual = actualTable.turns;
  const validStatuses = ['ran', 'unavailable', 'failed'];
  if (parsedRecord.hasStances) {
    const turnKeys = expected.map((t) => `${t.reviewer}/${t.stance}`);
    const badHeaderStances = parsedRecord.stances.some((s) => !PANEL_STANCES.includes(s));
    if (
      !parsedRecord.hasStanceColumn
      || !expected.length
      || badHeaderStances
      || new Set(turnKeys).size !== turnKeys.length
      || expected.some((t) => !PANEL_REVIEWERS.includes(t.reviewer) || !PANEL_STANCES.includes(t.stance) || !validStatuses.includes(t.status))
    ) {
      gaps.push('invalid panel reviewer record');
    }
    if (!actualTable.hasStanceColumn || actual.length !== expected.length) {
      gaps.push('reviewer table must have one row per recorded reviewer/stance');
    }
    for (const t of expected) {
      const label = `${t.reviewer}/${t.stance}`;
      const matches = actual.filter((a) => a.reviewer === t.reviewer && a.stance === t.stance);
      if (matches.length !== 1 || matches[0].status !== t.status || matches[0].model !== t.model) {
        gaps.push(`${label} status/model must match the panel record`);
      }
      if (matches.length === 1 && (!matches[0].how || (t.status !== 'ran' && !matches[0].reason))) {
        gaps.push(`${label} needs how it ran and a reason when it did not`);
      }
    }
  } else {
    if (!expected.length || expected.some((t) => !PANEL_REVIEWERS.includes(t.reviewer) || !validStatuses.includes(t.status))) {
      gaps.push('invalid panel reviewer record');
    }
    if (actualTable.hasStanceColumn || actual.length !== expected.length) {
      gaps.push('reviewer table must have one row per recorded reviewer');
    }
    for (const t of expected) {
      const matches = actual.filter((a) => a.reviewer === t.reviewer);
      if (matches.length !== 1 || matches[0].status !== t.status || matches[0].model !== t.model) {
        gaps.push(`${t.reviewer} status/model must match the panel record`);
      }
      if (matches.length === 1 && (!matches[0].how || (t.status !== 'ran' && !matches[0].reason))) {
        gaps.push(`${t.reviewer} needs how it ran and a reason when it did not`);
      }
    }
  }
  const effectiveRequired = [...new Set([
    ...required.filter(Boolean),
    ...(requireAll && !allowDegraded ? platformRequiredReviewers(platform) : []),
  ])];
  for (const name of effectiveRequired) {
    if (parsedRecord.hasStances) {
      const recordedStances = parsedRecord.stances.length
        ? parsedRecord.stances
        : [...new Set(expected.map((t) => t.stance).filter(Boolean))];
      const neededStances = recordedStances.length ? recordedStances : PANEL_STANCES;
      for (const stance of neededStances) {
        const t = expected.find((row) => row.reviewer === name && row.stance === stance);
        if (!t || t.status !== 'ran' || (name === 'antigravity' && t.model !== 'gemini-4-carbon-high')) {
          gaps.push(`${name}/${stance} must have run${name === 'antigravity' ? ' on gemini-4-carbon-high' : ''}`);
        }
      }
    } else {
      const r = expected.find((row) => row.reviewer === name);
      if (!r || r.status !== 'ran' || (name === 'antigravity' && r.model !== 'gemini-4-carbon-high')) {
        gaps.push(`${name} must have run${name === 'antigravity' ? ' on gemini-4-carbon-high' : ''}`);
      }
    }
  }
  if (requireAll && allowDegraded && !expected.some((t) => t.status === 'ran')) {
    gaps.push('at least one reviewer must have run even with --allow-degraded');
  }
  const challenges = tableRows(section, 'ID');
  if (!challenges.length && !/^No challenges\.\s*$/m.test(section)) gaps.push('add challenge rows or No challenges.');
  const ids = new Set();
  const acceptedRows = [];
  const ranTurnKeys = parsedRecord.hasStances
    ? new Set(expected.filter((t) => t.status === 'ran').map((t) => `${t.reviewer}/${t.stance}`))
    : null;
  for (const c of challenges) {
    const parsed = parseDispositions(formatTableRow(c));
    if (c.length !== 7 || parsed.length !== 1 || !c[3] || !c[6] || ids.has(c[0].toUpperCase())) {
      gaps.push(`${c[0] || 'challenge'} needs a unique ID, disposition, reason and challenge`);
    }
    ids.add(c[0].toUpperCase());
    const raised = (c[4] ?? '').split(/[,\s]+/).filter(Boolean);
    if (parsedRecord.hasStances) {
      if (!raised.length || raised.some((name) => !ranTurnKeys.has(name))) {
        gaps.push(`${c[0]} Raised by must name only <reviewer>/<stance> turns that ran`);
      }
    } else if (!raised.length || raised.some((name) => !expected.some((r) => r.reviewer === name && r.status === 'ran'))) {
      gaps.push(`${c[0]} Raised by must name only reviewers that ran`);
    }
    if (parsed.length === 1 && parsed[0].disposition === 'accepted') {
      acceptedRows.push({ id: parsed[0].id, rawTargets: c[2] ?? '' });
    }
  }
  if (!/^\*\*Synthesis:\*\*[^\S\n]*\S[^\n]*$/m.test(section)) gaps.push('fill **Synthesis:** with text');

  // Per-Heading normalized digest rewrite verification: enforced under --require-rewrite and whenever Accepted
  // findings target ## <Heading> sections (either explicitly prefixed with `## ` or matching a pre-review heading).
  if (acceptedRows.length > 0) {
    const currentList = extractHeadingDigests(writeup);
    const currentDigests = new Map(currentList.map((d) => [d.key, d]));
    const currentBodySha = normalizedBodyDigest(writeup);
    const docRef = documentPath ?? parsedRecord.documentPath;
    let verifiedExternalDiff = false;

    if (requireRewrite && !parsedRecord.hasPreReviewDigests) {
      gaps.push('panel record has no pre-review section digests; re-run orbit socrates panel before --require-rewrite');
    } else {
      for (const item of acceptedRows) {
        const targets = String(item.rawTargets)
          .split(',')
          .map((s) => s.trim())
          .filter((t) => t && t !== '-' && t.toLowerCase() !== 'none' && t.toLowerCase() !== 'n/a');
        if (requireRewrite && targets.length === 0) {
          gaps.push(`${item.id} is Accepted and must name concrete target ## Heading(s) or file path(s)`);
          continue;
        }
        for (const rawTarget of targets) {
          const cleaned = rawTarget.replace(/^`+|`+$/g, '').trim();
          const explicitHeading = /^##\s+/.test(cleaned);
          const key = normalizeHeadingKey(cleaned);
          const inPre = parsedRecord.sectionDigests.has(key);
          const inCur = currentDigests.has(key);
          if (explicitHeading || inPre || inCur) {
            if (inPre) {
              const pre = parsedRecord.sectionDigests.get(key);
              const cur = currentDigests.get(key);
              if (cur && cur.sha256 === pre.sha256) {
                gaps.push(`${item.id} targets ## ${pre.heading} whose normalized content digest is unchanged (rewrite required)`);
              }
            } else if (!inCur) {
              gaps.push(`${item.id} targets heading "${cleaned}" which does not exist in the document`);
            }
            continue;
          }
          if (requireRewrite) {
            const normTarget = normalizeTarget(cleaned);
            const looksLikePath = /[/.]/.test(normTarget);
            if (!looksLikePath) {
              gaps.push(`${item.id} target "${cleaned}" matches no ## Heading in the document and is not a file path`);
              continue;
            }
            const targetsSelf = Boolean(docRef && (
              normTarget === basename(docRef)
              || normTarget === normalizeTarget(docRef)
              || docRef.endsWith(`/${normTarget}`)
            ));
            if (targetsSelf) {
              if (parsedRecord.normalizedBodySha256 && currentBodySha === parsedRecord.normalizedBodySha256) {
                gaps.push(`${item.id} targets ${cleaned} but the document normalized content digest is unchanged (rewrite required)`);
              }
            } else if (Array.isArray(changedFiles)) {
              const matched = changedFiles.map(normalizeTarget).filter((f) => matchesGlob(normTarget, f));
              if (!matched.length) {
                gaps.push(`${item.id} targets external path ${cleaned} with no matching diff in changed files`);
              } else {
                verifiedExternalDiff = true;
              }
            } else if (parsedRecord.normalizedBodySha256 && currentBodySha === parsedRecord.normalizedBodySha256) {
              gaps.push(`${item.id} targets ${cleaned} but the document normalized content digest is unchanged (rewrite required)`);
            }
          }
        }
      }
      if (requireRewrite && parsedRecord.normalizedBodySha256 && currentBodySha === parsedRecord.normalizedBodySha256
        && !verifiedExternalDiff && !gaps.some((g) => g.includes('digest is unchanged'))) {
        gaps.push('document normalized content digest is unchanged despite Accepted findings (rewrite required)');
      }
    }
  }

  return gaps;
}

/**
 * Tally per-stance challenge dispositions for one write-up paired with its `.socrates-panel.md` record.
 * Ignores records that did not use stances; skips write-ups lacking a completed synthesis (never counting them as zero).
 */
export function tallyWriteup(writeup, record) {
  const parsedRecord = parsePanelRecord(record);
  if (!parsedRecord.hasStances) return { kind: 'ignored', reason: 'panel record did not use stances' };
  const section = String(writeup ?? '').match(/^## Adversarial review\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m)?.[1] ?? '';
  if (!section) return { kind: 'skipped', reason: 'missing ## Adversarial review section' };
  if (!/^\*\*Synthesis:\*\*[^\S\n]*\S[^\n]*$/m.test(section)) return { kind: 'skipped', reason: 'missing or empty **Synthesis:**' };
  const challenges = tableRows(section, 'ID');
  if (!challenges.length && !/^No challenges\.\s*$/m.test(section)) {
    return { kind: 'skipped', reason: 'missing challenge rows or No challenges.' };
  }
  const stances = Object.fromEntries(PANEL_STANCES.map((s) => [s, { accepted: 0, rejected: 0, deferred: 0, total: 0 }]));
  const both = { accepted: 0, rejected: 0, deferred: 0, total: 0 };
  const seenIds = new Set();
  let count = 0;
  for (const c of challenges) {
    const parsed = parseDispositions(formatTableRow(c));
    if (c.length !== 7 || parsed.length !== 1 || seenIds.has(parsed[0].id)) {
      return { kind: 'skipped', reason: `invalid challenge row ${c[0] || '(unnamed)'}` };
    }
    seenIds.add(parsed[0].id);
    const raised = (c[4] ?? '').split(/[,\s]+/).filter(Boolean);
    const rowStances = new Set();
    for (const token of raised) {
      const m = token.match(/^([a-z0-9_-]+)\/([a-z0-9_-]+)$/);
      if (!m || !PANEL_REVIEWERS.includes(m[1]) || !PANEL_STANCES.includes(m[2])) {
        return { kind: 'skipped', reason: `invalid raiser "${token}" on ${parsed[0].id}` };
      }
      rowStances.add(m[2]);
    }
    if (!rowStances.size) return { kind: 'skipped', reason: `missing raiser on ${parsed[0].id}` };
    const disp = parsed[0].disposition;
    count++;
    for (const stance of rowStances) {
      stances[stance][disp]++;
      stances[stance].total++;
    }
    if (PANEL_STANCES.every((s) => rowStances.has(s))) {
      both[disp]++;
      both.total++;
    }
  }
  return { kind: 'counted', stances, both, challenges: count };
}

/** Whether an initiative requires a pre-drain Socrates review before launching unattended workers. */
export function needsSocratesGate(tasks = []) {
  const list = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
  const highTasks = list.filter((t) => effectiveConsequence(t).consequence === 'high');
  if (highTasks.length > 0) {
    return {
      required: true,
      reason: 'high-consequence',
      high_tasks: highTasks.map((t) => t.id ?? 'unknown'),
      member_count: list.length,
    };
  }
  if (list.length >= SOCRATES_MIN_MEMBERS) {
    return {
      required: true,
      reason: 'initiative-size',
      high_tasks: [],
      member_count: list.length,
    };
  }
  return { required: false, reason: null, high_tasks: [], member_count: list.length };
}

/**
 * Return the recommended cross-family reviewer for a plan author.
 * With carbonFirst (default true), recommends `antigravity` first whenever the plan author is not `antigravity`;
 * with carbonFirst false (or an antigravity author), returns the opposite claude <-> codex family.
 */
export function crossFamilyReviewer(planAuthor = 'claude', { carbonFirst = true } = {}) {
  const author = String(planAuthor ?? 'claude').toLowerCase();
  if (carbonFirst && author !== 'antigravity') return 'antigravity';
  if (author === 'claude') return 'codex';
  if (author === 'codex') return 'claude';
  return 'codex';
}

const normalizeTarget = (raw) => String(raw ?? '').trim().replace(/^`+|`+$/g, '').replace(/^\.\//, '');

/**
 * Parse structured finding dispositions from a Socrates review or response Markdown document.
 * Supports:
 *   - Bullet format: `- F1: Accepted — target: path/a.md, path/b.mjs (note)`
 *   - Table format:  `| F1 | Accepted | path/a.md | rationale |`
 *   - Heading block: `### F1 ...` followed by `Disposition: Accepted` and optional `Target: path/a.md`
 */
export function parseDispositions(markdown = '') {
  const text = String(markdown ?? '');
  const out = [];
  const seen = new Set();
  const push = (id, disposition, targets) => {
    const cleanId = String(id).trim().toUpperCase();
    const disp = String(disposition).trim().toLowerCase();
    if (!cleanId || !['accepted', 'rejected', 'deferred'].includes(disp) || seen.has(cleanId)) return;
    seen.add(cleanId);
    const cleanTargets = (targets ?? [])
      .map(normalizeTarget)
      .filter((t) => t && t !== '-' && t.toLowerCase() !== 'none' && t.toLowerCase() !== 'n/a');
    out.push({ id: cleanId, disposition: disp, targets: cleanTargets });
  };

  for (const line of text.split('\n')) {
    // Bullet: - F1: Accepted (target: foo.md, bar.mjs)
    const bullet = line.match(/^\s*[-*]\s*\*?\*?([A-Za-z]\d+(?:[.-]\d+)?)\*?\*?\s*[:—-]\s*\*?\*?(Accepted|Rejected|Deferred)\*?\*?(.*)$/i);
    if (bullet) {
      const rest = bullet[3] ?? '';
      const targetMatch = rest.match(/targets?\s*:\s*([^);\n]+)/i);
      const targets = targetMatch ? targetMatch[1].split(',').map((s) => s.trim()) : [];
      push(bullet[1], bullet[2], targets);
      continue;
    }
    // Markdown table row: | F1 | Accepted | path/a.md, path/b.md | ... |
    const row = line.match(/^\s*\|\s*\*?\*?([A-Za-z]\d+(?:[.-]\d+)?)\*?\*?\s*\|\s*\*?\*?(Accepted|Rejected|Deferred)\*?\*?\s*\|\s*([^|]*)\|/);
    if (row) {
      const targets = row[3].split(',').map((s) => s.trim());
      push(row[1], row[2], targets);
    }
  }

  // Heading blocks: ### F1 ... Disposition: Accepted ... Target: path/a.md
  const blocks = text.split(/(?=^#{2,4}\s+[A-Za-z]\d+)/m);
  for (const block of blocks) {
    const head = block.match(/^#{2,4}\s+([A-Za-z]\d+(?:[.-]\d+)?)\b/);
    if (!head) continue;
    const disp = block.match(/^\s*(?:[-*]\s*)?Disposition\s*:\s*\*?\*?(Accepted|Rejected|Deferred)\*?\*?/im);
    if (!disp) continue;
    const tgt = block.match(/^\s*(?:[-*]\s*)?Targets?\s*:\s*(.+)$/im);
    const targets = tgt ? tgt[1].split(',').map((s) => s.trim()) : [];
    push(head[1], disp[1], targets);
  }

  return out;
}

/**
 * Mechanical diff-incorporation check: every `accepted` finding must correspond to at least one modified file in
 * `changedFiles` (matching its declared target path/glob when specified, or any changed file if targets are omitted).
 */
export function verifyIncorporation(dispositions = [], changedFiles = []) {
  const changed = [...new Set((changedFiles ?? []).map(normalizeTarget).filter(Boolean))];
  const accepted = (dispositions ?? []).filter((d) => d?.disposition === 'accepted');
  const verified = [];
  const missing = [];
  for (const item of accepted) {
    const targets = (item.targets ?? []).map(normalizeTarget).filter(Boolean);
    if (targets.length > 0) {
      const matched = changed.filter((f) => targets.some((t) => matchesGlob(t, f)));
      if (matched.length > 0) verified.push({ id: item.id, matched });
      else missing.push({ id: item.id, targets, reason: `accepted finding ${item.id} has no matching diff for target(s): ${targets.join(', ')}` });
    } else if (changed.length > 0) {
      verified.push({ id: item.id, matched: changed });
    } else {
      missing.push({ id: item.id, targets: [], reason: `accepted finding ${item.id} has no modified files in diff` });
    }
  }
  return { ok: missing.length === 0, accepted: accepted.length, verified, missing };
}

/**
 * Load a Socrates review record from disk: accepts either a JSON review record or a `.socrates-panel.md` Markdown
 * record (pairing it with its rewritten document from `Document:` or the sibling `.md` path). Returns null if unreadable.
 */
export function readSocratesReview(file) {
  if (!file || !existsSync(file)) return null;
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return null; }
  try { return JSON.parse(text); } catch { /* check panel Markdown below */ }
  if (/^# Socrates panel\b/m.test(text) || String(file).endsWith('.socrates-panel.md')) {
    const parsed = parsePanelRecord(text);
    const fallbackDoc = String(file).endsWith('.socrates-panel.md')
      ? String(file).replace(/\.socrates-panel\.md$/, '.md')
      : null;
    const docPath = [parsed.documentPath, fallbackDoc].find((p) => p && existsSync(p)) ?? parsed.documentPath ?? fallbackDoc;
    let docText = null;
    if (docPath && existsSync(docPath)) {
      try { docText = readFileSync(docPath, 'utf8'); } catch { docText = null; }
    }
    return {
      kind: 'socrates-panel',
      panel_record_path: file,
      panel_record: text,
      document_path: docPath,
      document: docText,
    };
  }
  return null;
}

/**
 * Validate the pre-drain Socrates gate for an initiative:
 *   - Skipped when `skip === true` or initiative is below threshold (<3 tasks and no high-consequence task).
 *   - Accepts either a single cross-family review JSON record (zero design-map profile injection + diff incorporation)
 *     or a verified `.socrates-panel.md` + rewritten document (with per-Heading digest rewrite verification and at
 *     least one cross-family reviewer that ran).
 *   - Recommends `antigravity` first by default (`carbonFirst: true`), or `codex`/`claude` when `carbonFirst: false`.
 */
export function checkSocratesGate({
  tasks = [],
  reviewRecord = null,
  panelRecord = null,
  document = null,
  panelRecordPath = null,
  documentPath = null,
  changedFiles = null,
  skip = false,
  defaultAuthor = 'claude',
  carbonFirst = true,
  requireAll = false,
  allowDegraded = null,
  platform = process.platform,
  initiative = null,
  expectedRevision = null,
  requireRevision = false,
  startedBy = 'operator',
} = {}) {
  const need = needsSocratesGate(tasks);
  const actor = String(startedBy ?? 'operator').toLowerCase();
  const critiqueCmd = initiative ? `orbit pm critique ${initiative}` : 'orbit pm critique <EN-id>';
  const planAuthor = String(reviewRecord?.plan_author ?? defaultAuthor).toLowerCase();
  const recommendedReviewer = crossFamilyReviewer(planAuthor, { carbonFirst });
  const fallbackReviewer = carbonFirst && recommendedReviewer === 'antigravity'
    ? crossFamilyReviewer(planAuthor, { carbonFirst: false })
    : null;
  const recommendationLabel = fallbackReviewer
    ? `${recommendedReviewer} (fallback: ${fallbackReviewer})`
    : recommendedReviewer;
  if (skip) {
    if (actor === 'pm') {
      return {
        ok: false, skipped: false, required: need.required, reason: need.reason, recommended_reviewer: recommendedReviewer,
        code: 'skip_forbidden_for_pm',
        detail: `--skip-socrates is not allowed on a PM-started drain (the skip stays the operator's); run \`${critiqueCmd}\``,
        incorporation: null,
      };
    }
    return { ok: true, skipped: true, required: false, reason: 'explicit-skip', recommended_reviewer: recommendedReviewer, code: null, detail: null, incorporation: null };
  }
  if (!need.required) {
    return { ok: true, skipped: false, required: false, reason: null, recommended_reviewer: recommendedReviewer, code: null, detail: null, incorporation: null };
  }
  const isPanel = Boolean(
    panelRecord != null
    || panelRecordPath
    || reviewRecord?.kind === 'socrates-panel'
    || reviewRecord?.panel_record != null
    || reviewRecord?.panel_record_path != null,
  );
  if (isPanel) {
    const recPath = panelRecordPath ?? reviewRecord?.panel_record_path ?? null;
    let recText = panelRecord ?? reviewRecord?.panel_record ?? null;
    if (recText == null && recPath && existsSync(recPath)) {
      try { recText = readFileSync(recPath, 'utf8'); } catch { recText = null; }
    }
    const parsedRec = recText ? parsePanelRecord(recText) : null;
    const resolvedDocPath = documentPath ?? reviewRecord?.document_path ?? parsedRec?.documentPath
      ?? (recPath?.endsWith('.socrates-panel.md') ? recPath.replace(/\.socrates-panel\.md$/, '.md') : null);
    let docText = document ?? reviewRecord?.document ?? null;
    if (docText == null && resolvedDocPath && existsSync(resolvedDocPath)) {
      try { docText = readFileSync(resolvedDocPath, 'utf8'); } catch { docText = null; }
    }
    if (!recText || !docText) {
      return {
        ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
        code: 'panel_unreadable',
        detail: !recText ? 'Socrates panel record is missing or unreadable' : 'Socrates panel rewritten document is missing or unreadable',
        incorporation: null,
      };
    }
    const ranReviewers = [...new Set(parsedRec.turns.filter((t) => t.status === 'ran').map((t) => t.reviewer))];
    if (!ranReviewers.length) {
      return {
        ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
        code: 'panel_verification_failed',
        detail: 'panel record has no reviewer that ran',
        panel: { verified: false, reviewers_ran: [], gaps: ['panel record has no reviewer that ran'] },
        incorporation: null,
      };
    }
    if (!ranReviewers.some((r) => r !== planAuthor)) {
      return {
        ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
        code: 'same_family_review',
        detail: `pre-drain Socrates panel must include a cross-family reviewer (plan authored by ${planAuthor}; only ${ranReviewers.join(', ')} ran)`,
        panel: { verified: false, reviewers_ran: ranReviewers, gaps: [] },
        incorporation: null,
      };
    }
    const files = Array.isArray(changedFiles)
      ? changedFiles
      : (Array.isArray(reviewRecord?.changed_files) ? reviewRecord.changed_files : null);
    const gaps = checkPanel(docText, recText, {
      requireRewrite: true,
      requireAll,
      allowDegraded,
      platform,
      changedFiles: files,
      documentPath: resolvedDocPath,
    });
    const section = docText.match(/^## Adversarial review\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m)?.[1] ?? '';
    const dispositions = parseDispositions(section);
    const accepted = dispositions.filter((d) => d.disposition === 'accepted');
    if (gaps.length > 0) {
      return {
        ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
        code: 'panel_verification_failed',
        detail: gaps.join('; '),
        panel: { verified: false, reviewers_ran: ranReviewers, degraded: parsedRec.degradedReason, gaps },
        incorporation: { ok: false, accepted: accepted.length, verified: [], missing: gaps.map((reason) => ({ reason })) },
      };
    }
    return {
      ok: true, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: null, detail: null,
      panel: { verified: true, reviewers_ran: ranReviewers, degraded: parsedRec.degradedReason },
      incorporation: { ok: true, accepted: accepted.length, verified: accepted.map((a) => ({ id: a.id, matched: a.targets })), missing: [] },
    };
  }
  if (!reviewRecord || typeof reviewRecord !== 'object' || Array.isArray(reviewRecord)) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'socrates_review_missing',
      detail: actor === 'pm'
        ? `pre-drain Socrates review required (${need.reason}; no review record${initiative ? ` for ${initiative}` : ''} under .orbit/pm/critique/ — run \`${critiqueCmd}\` with cross-family reviewer ${recommendationLabel})`
        : `pre-drain Socrates review required (${need.reason}; run cross-family review with ${recommendationLabel} and pass --socrates-review <file>, or --skip-socrates)`,
      incorporation: null,
    };
  }
  const reviewer = String(reviewRecord.reviewer ?? '').toLowerCase();
  if (!CROSS_FAMILY_HARNESSES.includes(reviewer)) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'invalid_reviewer',
      detail: `Socrates reviewer must be antigravity, claude or codex (got: ${reviewer || 'none'})`,
      incorporation: null,
    };
  }
  if (reviewer === planAuthor) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'same_family_review',
      detail: `pre-drain Socrates review must be cross-family (plan authored by ${planAuthor} requires ${recommendationLabel}, not ${reviewer})`,
      incorporation: null,
    };
  }
  if (reviewRecord.design_map_injected === true) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'design_map_injected',
      detail: 'pre-drain Socrates review must run without design-map profile injection',
      incorporation: null,
    };
  }
  if (initiative && reviewRecord.initiative != null && String(reviewRecord.initiative).toUpperCase() !== String(initiative).toUpperCase()) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'initiative_mismatch',
      detail: `pre-drain Socrates review record is for ${reviewRecord.initiative}, not ${initiative}; run \`${critiqueCmd}\``,
      incorporation: null,
    };
  }
  if (expectedRevision) {
    const recordedRevision = reviewRecord.initiative_revision == null ? '' : String(reviewRecord.initiative_revision).trim();
    if (recordedRevision && recordedRevision !== String(expectedRevision)) {
      return {
        ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
        code: 'stale_review',
        detail: `pre-drain Socrates review record is for an older revision of ${initiative || 'the initiative'} (${recordedRevision.slice(0, 12)} !== ${String(expectedRevision).slice(0, 12)}); re-run \`${critiqueCmd}\``,
        incorporation: null,
      };
    }
    if (requireRevision && !recordedRevision) {
      return {
        ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
        code: 'stale_review',
        detail: `pre-drain Socrates review record for ${initiative || 'the initiative'} has no initiative_revision; re-run \`${critiqueCmd}\``,
        incorporation: null,
      };
    }
  }
  const dispositions = Array.isArray(reviewRecord.dispositions)
    ? reviewRecord.dispositions
    : parseDispositions(reviewRecord.dispositions_markdown ?? '');
  const files = Array.isArray(changedFiles)
    ? changedFiles
    : (Array.isArray(reviewRecord.changed_files) ? reviewRecord.changed_files : []);
  const incorporation = verifyIncorporation(dispositions, files);
  if (!incorporation.ok) {
    return {
      ok: false, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
      code: 'unincorporated_findings',
      detail: incorporation.missing.map((m) => m.reason).join('; '),
      incorporation,
    };
  }
  return {
    ok: true, skipped: false, required: true, reason: need.reason, recommended_reviewer: recommendedReviewer,
    code: null, detail: null, incorporation,
  };
}
