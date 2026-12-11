#!/usr/bin/env node
// Bugbash finding and plan format: parse PLAN.md, validate every field purely, and check via CLI.
// Spec: docs/BUGBASH.md (#plan-format) and docs/research/bugbash-method.md.
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute, posix } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { isMain } from '../lib/is-main.mjs';
import { instant } from '../lib/router/gates.mjs';
import { BUGBASH_MAX_ATTEMPTS } from '../lib/router/modes.mjs';
import { PROFILES, RETIRED_PROFILES, profileById } from '../lib/router/profiles.mjs';
import { effectiveConsequence, matchesGlob, MAX_WRITE_PATHS } from '../lib/task-readiness.mjs';
import { coversOf } from './kind-gaps.mjs';
import { REF_KINDS, specErrors, UNFILLED } from './task-spec.mjs';

export const SOURCES = Object.freeze(['static', 'records', 'browser', 'cli-api', 'open-bf']);
export const HUNTERS = Object.freeze(['claude', 'codex']);
export const FINDING_KINDS = Object.freeze(['bugfix', 'investigation']);
export const SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low']);
export const CONFIDENCES = Object.freeze(['high', 'medium', 'low']);
export const CROSS_CHECK_VERDICTS = Object.freeze(['confirm', 'refute', 'unclear']);
export const CROSS_CHECK_EXPECTATIONS = Object.freeze(['supported', 'unsupported', 'unclear']);
export const DEDUPE_VERDICTS = Object.freeze(['new', 'existing-open-bf', 'duplicate-drop', 'regression-of-archived']);
export const DEFAULT_EXCEPTION_DAYS = 7;
export const MAX_EXCEPTION_DAYS = 30;
export const PLAN_SECTIONS = Object.freeze(['Coverage', 'Findings', 'Excluded']);
export const OPTIONAL_SECTIONS = Object.freeze(['Summary']);

const KEBAB_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const SEVERITY_ORDER = Object.freeze({ critical: 0, high: 1, medium: 2, low: 3 });
const CONFIDENCE_ORDER = Object.freeze({ high: 0, medium: 1, low: 2 });

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const isPositiveFinite = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

function isSafeRelativePath(p) {
  if (!isNonEmptyString(p) || /[\0\r\n\\]/.test(p) || isAbsolute(p)) return false;
  const parts = p.split('/');
  if (parts.includes('..')) return false;
  return true;
}

function isValidReproducerPath(p) {
  if (!isSafeRelativePath(p)) return false;
  const norm = posix.normalize(p);
  return norm.startsWith('reproducers/') && norm.length > 'reproducers/'.length && !norm.endsWith('/');
}

function isValidRunId(run) {
  if (!isNonEmptyString(run) || /[\0\r\n\\/]/.test(run)) return false;
  return run !== '.' && run !== '..' && !run.includes('..');
}

function scanFences(text, onLine) {
  let fenceChar = null;
  let fenceLen = 0;
  for (const line of text.split(/\r?\n/)) {
    if (fenceChar) {
      const close = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*$`);
      if (close.test(line)) {
        onLine(line, { fenceEvent: 'close', char: fenceChar, len: fenceLen, lang: '' });
        fenceChar = null;
        fenceLen = 0;
      } else {
        onLine(line, { fenceEvent: null, insideFence: true });
      }
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      fenceChar = open[1][0];
      fenceLen = open[1].length;
      const lang = open[2].trim().split(/\s+/)[0]?.toLowerCase() ?? '';
      onLine(line, { fenceEvent: 'open', char: fenceChar, len: fenceLen, lang });
      continue;
    }
    onLine(line, { fenceEvent: null, insideFence: false });
  }
  return { unclosed: fenceChar !== null };
}

function splitSections(body) {
  const sections = new Map();
  let current = null;
  let buf = [];
  const flush = () => {
    if (current !== null) sections.set(current, buf.join('\n').trim());
    buf = [];
  };
  const { unclosed } = scanFences(body, (line, { fenceEvent, insideFence }) => {
    if (!fenceEvent && !insideFence) {
      const heading = /^## (.+?)[ \t]*$/.exec(line);
      if (heading) {
        const name = heading[1];
        if (sections.has(name) || name === current) {
          throw new Error(`PLAN.md has duplicate section "## ${name}"`);
        }
        flush();
        current = name;
        return;
      }
    }
    if (current !== null) buf.push(line);
  });
  if (unclosed) throw new Error('PLAN.md has an unclosed code fence');
  flush();
  return sections;
}

function extractYamlBlocks(sectionText) {
  const blocks = [];
  const outside = [];
  let blockLang = '';
  let blockLines = [];
  let inBlock = false;
  scanFences(sectionText, (line, { fenceEvent }) => {
    if (fenceEvent === 'open') {
      inBlock = true;
      blockLang = '';
      const open = /^ {0,3}(?:`{3,}|~{3,})(.*)$/.exec(line);
      blockLang = open?.[1]?.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
      blockLines = [];
      return;
    }
    if (fenceEvent === 'close') {
      blocks.push({ lang: blockLang, content: blockLines.join('\n') });
      inBlock = false;
      blockLang = '';
      blockLines = [];
      return;
    }
    if (inBlock) blockLines.push(line);
    else outside.push(line);
  });
  return { blocks, outsideText: outside.join('\n').trim() };
}

/**
 * Parse a bugbash PLAN.md Markdown document into a structured plan object.
 * Throws an Error when front matter, required sections, or YAML blocks are malformed.
 */
export function parsePlan(markdown) {
  if (typeof markdown !== 'string') throw new Error('PLAN.md must be a string');
  const front = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown);
  if (!front) throw new Error('PLAN.md requires YAML front matter');
  let meta;
  try {
    meta = parseYaml(front[1]);
  } catch (e) {
    throw new Error(`PLAN.md front matter is not valid YAML: ${e.message}`);
  }
  if (!isPlainObject(meta)) throw new Error('PLAN.md front matter must be a mapping');

  const body = markdown.slice(front[0].length);
  const sections = splitSections(body);
  for (const name of PLAN_SECTIONS) {
    if (!sections.has(name)) throw new Error(`PLAN.md requires a "## ${name}" section`);
  }
  for (const name of sections.keys()) {
    if (!PLAN_SECTIONS.includes(name) && !OPTIONAL_SECTIONS.includes(name)) {
      throw new Error(`PLAN.md has unknown section "## ${name}"`);
    }
  }

  const coverage = sections.get('Coverage');
  if (!isNonEmptyString(coverage)) throw new Error('PLAN.md requires content in "## Coverage"');

  const findingsRaw = sections.get('Findings');
  const { blocks: findingBlocks, outsideText: findingProse } = extractYamlBlocks(findingsRaw);
  let findings;
  if (findingBlocks.length === 1 && !findingProse) {
    if (!['yaml', 'yml'].includes(findingBlocks[0].lang)) {
      throw new Error('## Findings code block must be fenced yaml');
    }
    try {
      findings = parseYaml(findingBlocks[0].content);
    } catch (e) {
      throw new Error(`## Findings YAML is invalid: ${e.message}`);
    }
    if (!Array.isArray(findings)) throw new Error('## Findings YAML block must be a list');
  } else if (findingBlocks.length === 0 && /^No findings\.?$/i.test(findingProse)) {
    findings = [];
  } else {
    throw new Error('## Findings must contain a single fenced yaml list or "No findings"');
  }

  const excluded = sections.get('Excluded');
  if (!isNonEmptyString(excluded)) throw new Error('PLAN.md requires content in "## Excluded"');
  const { blocks: excludedBlocks } = extractYamlBlocks(excluded);
  let excludedItems = [];
  if (excludedBlocks.length === 1) {
    if (!['yaml', 'yml'].includes(excludedBlocks[0].lang)) {
      throw new Error('## Excluded code block must be fenced yaml');
    }
    let parsedExcluded;
    try {
      parsedExcluded = parseYaml(excludedBlocks[0].content);
    } catch (e) {
      throw new Error(`## Excluded YAML is invalid: ${e.message}`);
    }
    if (!Array.isArray(parsedExcluded)) throw new Error('## Excluded YAML block must be a list');
    excludedItems = parsedExcluded;
  } else if (excludedBlocks.length > 1) {
    throw new Error('## Excluded may contain at most one fenced yaml list');
  }

  return {
    run: meta.run,
    focus: meta.focus,
    sources: meta.sources,
    hunter: meta.hunter,
    recordsSnapshot: meta.recordsSnapshot,
    policy: meta.policy,
    findings,
    coverage,
    excluded,
    excludedItems,
  };
}

function validatePolicy(policy, errors) {
  if (!isPlainObject(policy)) {
    errors.push('policy must be a mapping');
    return;
  }

  const activeProfileIds = new Set(PROFILES.map((p) => p.id));
  let validLadder = false;
  if (!Array.isArray(policy.ladder) || policy.ladder.length === 0) {
    errors.push('policy.ladder must be a non-empty list of Router profile ids');
  } else {
    validLadder = true;
    for (const [idx, id] of policy.ladder.entries()) {
      if (!isNonEmptyString(id)) {
        errors.push(`policy.ladder[${idx}] must be a non-empty profile id`);
        validLadder = false;
      } else if (RETIRED_PROFILES.includes(id)) {
        errors.push(`policy.ladder[${idx}] "${id}" is a retired profile in lib/router/profiles.mjs`);
        validLadder = false;
      } else if (!activeProfileIds.has(id) || !profileById(id)) {
        errors.push(`policy.ladder[${idx}] "${id}" is absent from PROFILES in lib/router/profiles.mjs`);
        validLadder = false;
      }
    }
    // The plan's bounds match what a bash may climb (lib/router/modes.mjs, the bugbash grant's 2..8): one profile is
    // one rung, tried once.
    if (policy.ladder.length > BUGBASH_MAX_ATTEMPTS) {
      errors.push(`policy.ladder has ${policy.ladder.length} rungs; a bash climbs at most ${BUGBASH_MAX_ATTEMPTS} (BUGBASH_MAX_ATTEMPTS)`);
      validLadder = false;
    }
    const seen = new Set();
    for (const id of policy.ladder) {
      if (!isNonEmptyString(id)) continue;
      if (seen.has(id)) { errors.push(`policy.ladder repeats profile "${id}": each rung is a distinct profile`); validLadder = false; }
      seen.add(id);
    }
  }

  if (!Number.isInteger(policy.maxAttempts) || policy.maxAttempts < 1) {
    errors.push('policy.maxAttempts must be a positive integer');
  } else if (policy.maxAttempts > BUGBASH_MAX_ATTEMPTS) {
    errors.push(`policy.maxAttempts (${policy.maxAttempts}) cannot exceed ${BUGBASH_MAX_ATTEMPTS} (BUGBASH_MAX_ATTEMPTS)`);
  } else if (Array.isArray(policy.ladder) && policy.ladder.length > 0 && policy.maxAttempts > policy.ladder.length) {
    errors.push(`policy.maxAttempts (${policy.maxAttempts}) cannot exceed policy.ladder.length (${policy.ladder.length})`);
  }

  let maxReserve = 0;
  let allLadderReservesValid = validLadder;
  if (!isPlainObject(policy.rungReserveUsd)) {
    errors.push('policy.rungReserveUsd must be a mapping from each ladder profile id to a positive dollar amount');
    allLadderReservesValid = false;
  } else {
    for (const [id, amount] of Object.entries(policy.rungReserveUsd)) {
      if (!isPositiveFinite(amount)) {
        errors.push(`policy.rungReserveUsd.${id} must be a positive finite number`);
        allLadderReservesValid = false;
      }
    }
    if (Array.isArray(policy.ladder)) {
      for (const id of policy.ladder) {
        if (!isNonEmptyString(id)) continue;
        if (!Object.hasOwn(policy.rungReserveUsd, id)) {
          errors.push(`policy.rungReserveUsd is missing reservation for ladder profile "${id}"`);
          allLadderReservesValid = false;
        } else if (isPositiveFinite(policy.rungReserveUsd[id])) {
          if (policy.rungReserveUsd[id] > maxReserve) maxReserve = policy.rungReserveUsd[id];
        } else {
          allLadderReservesValid = false;
        }
      }
    }
  }

  const perBugOk = isPositiveFinite(policy.budgetUsdPerBug);
  if (!perBugOk) errors.push('policy.budgetUsdPerBug must be a positive finite number');
  const perBashOk = isPositiveFinite(policy.budgetUsdPerBash);
  if (!perBashOk) errors.push('policy.budgetUsdPerBash must be a positive finite number');

  if (perBugOk && perBashOk && policy.budgetUsdPerBug > policy.budgetUsdPerBash) {
    errors.push(`policy.budgetUsdPerBug (${policy.budgetUsdPerBug}) cannot exceed policy.budgetUsdPerBash (${policy.budgetUsdPerBash})`);
  }
  if (perBugOk && maxReserve > 0 && policy.budgetUsdPerBug < maxReserve) {
    errors.push(`policy.budgetUsdPerBug (${policy.budgetUsdPerBug}) must be at least the largest rungReserveUsd (${maxReserve})`);
  }

  return maxReserve;
}

function validateFinding(f, index, { hunter, seenIds, errors }) {
  const rawLabel = isPlainObject(f) && isNonEmptyString(f.id) ? f.id : `index ${index}`;
  const prefix = `finding ${rawLabel}`;
  if (!isPlainObject(f)) {
    errors.push(`${prefix} must be a mapping`);
    return;
  }

  if (!isNonEmptyString(f.id)) {
    errors.push(`${prefix}: id must be a non-empty string`);
  } else if (seenIds.has(f.id)) {
    errors.push(`${prefix}: duplicate finding id "${f.id}"`);
  } else {
    seenIds.add(f.id);
  }

  if (!isNonEmptyString(f.title)) errors.push(`${prefix}: title must be a non-empty string`);
  if (!SOURCES.includes(f.source)) {
    errors.push(`${prefix}: source must be one of ${SOURCES.join(', ')}`);
  }

  if (f.source === 'open-bf') {
    if (!isNonEmptyString(f.task)) errors.push(`${prefix}: task must be an existing BF id when source is "open-bf"`);
  } else if (f.task !== null) {
    errors.push(`${prefix}: task must be null unless source is "open-bf"`);
  }

  if (!FINDING_KINDS.includes(f.kind)) {
    errors.push(`${prefix}: kind must be one of ${FINDING_KINDS.join(', ')}`);
  }

  if (!isNonEmptyString(f.expected)) errors.push(`${prefix}: expected must be a non-empty string`);
  if (!isNonEmptyString(f.actual)) errors.push(`${prefix}: actual must be a non-empty string`);

  if (f.kind === 'bugfix') {
    if (!isNonEmptyString(f.expectationSource)) {
      errors.push(`${prefix}: bugfix finding requires non-empty expectationSource`);
    }
    if (!isPlainObject(f.reproducer)) {
      errors.push(`${prefix}: bugfix finding requires reproducer { path, command, sha256 }`);
    }
  } else if (f.kind === 'investigation') {
    if (!Object.hasOwn(f, 'expectationSource') || (f.expectationSource !== null && !isNonEmptyString(f.expectationSource))) {
      errors.push(`${prefix}: investigation expectationSource must be a non-empty string or null`);
    }
    if (!Object.hasOwn(f, 'reproducer') || (f.reproducer !== null && !isPlainObject(f.reproducer))) {
      errors.push(`${prefix}: investigation reproducer must be null or { path, command, sha256 }`);
    }
  }

  if (isPlainObject(f.reproducer)) {
    if (!isValidReproducerPath(f.reproducer.path)) {
      errors.push(`${prefix}: reproducer.path must be a relative path under reproducers/ without parent traversal`);
    }
    if (!isNonEmptyString(f.reproducer.command)) {
      errors.push(`${prefix}: reproducer.command must be a non-empty string`);
    }
    if (typeof f.reproducer.sha256 !== 'string' || !SHA256_HEX.test(f.reproducer.sha256)) {
      errors.push(`${prefix}: reproducer.sha256 must be a 64-character lowercase hex SHA-256 digest`);
    }
  }

  if (!Object.hasOwn(f, 'crossCheck')) {
    errors.push(`${prefix}: crossCheck must be null or { provider, verdict, expectation, reason }`);
  } else if (f.crossCheck !== null) {
    if (!isPlainObject(f.crossCheck)) {
      errors.push(`${prefix}: crossCheck must be null or a mapping`);
    } else {
      if (!HUNTERS.includes(f.crossCheck.provider)) {
        errors.push(`${prefix}: crossCheck.provider must be one of ${HUNTERS.join(', ')}`);
      } else if (HUNTERS.includes(hunter) && f.crossCheck.provider === hunter) {
        errors.push(`${prefix}: crossCheck.provider ("${f.crossCheck.provider}") must differ from hunter ("${hunter}")`);
      }
      if (!CROSS_CHECK_VERDICTS.includes(f.crossCheck.verdict)) {
        errors.push(`${prefix}: crossCheck.verdict must be one of ${CROSS_CHECK_VERDICTS.join(', ')}`);
      }
      if (!CROSS_CHECK_EXPECTATIONS.includes(f.crossCheck.expectation)) {
        errors.push(`${prefix}: crossCheck.expectation must be one of ${CROSS_CHECK_EXPECTATIONS.join(', ')}`);
      }
      if (!isNonEmptyString(f.crossCheck.reason)) {
        errors.push(`${prefix}: crossCheck.reason must be a non-empty string`);
      }
    }
  }

  if (!SEVERITIES.includes(f.severity)) {
    errors.push(`${prefix}: severity must be one of ${SEVERITIES.join(', ')}`);
  }
  if (!CONFIDENCES.includes(f.confidence)) {
    errors.push(`${prefix}: confidence must be one of ${CONFIDENCES.join(', ')}`);
  }
  if (!Number.isInteger(f.points) || f.points < 1) {
    errors.push(`${prefix}: points must be a positive integer`);
  }
  if (typeof f.cluster !== 'string' || !KEBAB_SLUG.test(f.cluster)) {
    errors.push(`${prefix}: cluster must be a non-empty kebab-case slug`);
  }

  if (!isPlainObject(f.dedupe)) {
    errors.push(`${prefix}: dedupe must be { matches, verdict }`);
  } else {
    if (!Array.isArray(f.dedupe.matches) || f.dedupe.matches.some((m) => !isNonEmptyString(m))) {
      errors.push(`${prefix}: dedupe.matches must be a list of non-empty task or finding ids`);
    }
    if (!DEDUPE_VERDICTS.includes(f.dedupe.verdict)) {
      errors.push(`${prefix}: dedupe.verdict must be one of ${DEDUPE_VERDICTS.join(', ')}`);
    }
  }

  if (f.spec !== undefined && f.spec !== null) {
    const kind = FINDING_KINDS.includes(f.kind) ? f.kind : 'bugfix';
    errors.push(...findingSpecErrors(f.spec, { kind, prefix }));
  }
}

/**
 * Validate an optional finding/update `spec` block using task-spec.mjs as the single schema judge,
 * plus safe relative write-path and pending-test capacity bounds.
 */
export function findingSpecErrors(spec, { kind = 'bugfix', prefix = 'spec', maxWrites = MAX_WRITE_PATHS - 1 } = {}) {
  const out = [];
  if (!isPlainObject(spec)) return [`${prefix}: spec must be a mapping`];
  const checkSpec = { ...spec };
  if (spec.outputs !== undefined) {
    if (!Array.isArray(spec.outputs)) {
      out.push(`${prefix}: spec.outputs: a list of { kind, ref, contract? }`);
    } else {
      spec.outputs.forEach((o, i) => {
        if (!isPlainObject(o)) {
          out.push(`${prefix}: spec.outputs[${i}]: { kind, ref, contract? }`);
          return;
        }
        if (!REF_KINDS.includes(o.kind)) out.push(`${prefix}: spec.outputs[${i}].kind: one of ${REF_KINDS.join(', ')}`);
        if (!isNonEmptyString(o.ref) || (['path', 'doc', 'fixture'].includes(o.kind) && (!isSafeRelativePath(o.ref) || posix.normalize(o.ref.trim()) === '.'))) {
          out.push(`${prefix}: spec.outputs[${i}].ref: safe relative path required`);
        }
        if (o.contract !== undefined && !isNonEmptyString(o.contract)) {
          out.push(`${prefix}: spec.outputs[${i}].contract: where the contract is written`);
        }
        if (o.ac !== undefined) {
          out.push(`${prefix}: spec.outputs[${i}].ac: criterion ids are assigned at approval; omit ac`);
        }
      });
    }
    delete checkSpec.outputs;
  }
  const taskKind = kind === 'bugfix' ? 'bugfix' : 'docs';
  for (const m of specErrors({ kind: taskKind, depends_on: [], acceptance_criteria: [], spec: checkSpec }, { open: true })) {
    out.push(`${prefix}: ${m}`);
  }
  const writes = spec.effects?.writes;
  if (Array.isArray(writes)) {
    if (writes.length > maxWrites) {
      out.push(`${prefix}: spec.effects.writes: at most ${maxWrites} path(s) (leaving room for the pending reproducer test)`);
    }
    for (const w of writes) {
      if (!isNonEmptyString(w)) continue;
      if (/^\*\*?(?:\/\*\*)?$/.test(w.trim()) || posix.normalize(w.trim()) === '.') {
        out.push(`${prefix}: spec.effects.writes: unscoped target ${w} is not allowed`);
      } else if (!isSafeRelativePath(w)) {
        out.push(`${prefix}: spec.effects.writes: ${w} must be a safe relative path or glob`);
      }
    }
  }
  if (Array.isArray(spec.inputs)) {
    spec.inputs.forEach((inp, i) => {
      if (isPlainObject(inp) && ['path', 'doc', 'fixture'].includes(inp.kind) && isNonEmptyString(inp.ref)
        && (!isSafeRelativePath(inp.ref) || posix.normalize(inp.ref.trim()) === '.')) {
        out.push(`${prefix}: spec.inputs[${i}].ref: ${inp.ref} must be a safe relative path`);
      }
    });
  }
  return out;
}

/**
 * Build a complete, valid `spec` block for a bugfix member (`new-bf` or spec-less re-triaged `existing-bf`),
 * merging any finding-supplied `spec` (and non-starter fields of an existing starter block) with the pending
 * reproducer test and mapped non-`suite-green` criteria.
 */
export function buildBugfixSpec(baseSpec, { pendingTestPath = null, regId = 'AC1', existingCriteria = [], existingSpec = null } = {}) {
  const src = isPlainObject(baseSpec) ? baseSpec : {};
  const existing = isPlainObject(existingSpec) ? existingSpec : null;
  const rawWrites = [
    ...(Array.isArray(existing?.effects?.writes) ? existing.effects.writes : []),
    ...(Array.isArray(src.effects?.writes) ? src.effects.writes : []),
  ].filter(isNonEmptyString);
  const writes = [];
  for (const w of rawWrites) if (!writes.includes(w)) writes.push(w);
  if (pendingTestPath && !writes.some((w) => matchesGlob(w, pendingTestPath))) {
    writes.push(pendingTestPath);
  }

  const rawOutputs = [
    ...(Array.isArray(existing?.outputs) ? existing.outputs : []),
    ...(Array.isArray(src.outputs) ? src.outputs : []),
  ];
  const outputs = rawOutputs.map((o) => ({
    kind: o.kind,
    ref: o.ref,
    ac: Array.isArray(o.ac) && o.ac.length ? [...new Set(o.ac)] : [regId],
    ...(o.contract ? { contract: o.contract } : {}),
  }));
  const mapped = new Set(outputs.flatMap((o) => o.ac));
  const needed = [
    regId,
    ...existingCriteria
      .filter((a) => isNonEmptyString(a?.id) && !coversOf(a).includes('suite-green'))
      .map((a) => a.id),
  ].filter((id, i, arr) => isNonEmptyString(id) && arr.indexOf(id) === i);
  const unmapped = needed.filter((id) => !mapped.has(id));
  if (pendingTestPath && (!outputs.some((o) => o.ref === pendingTestPath) || unmapped.length)) {
    const entry = outputs.find((o) => o.ref === pendingTestPath);
    if (entry) entry.ac = [...new Set([...entry.ac, ...unmapped])];
    else outputs.push({ kind: 'path', ref: pendingTestPath, ac: unmapped.length ? unmapped : [regId] });
  }

  const inputs = Array.isArray(src.inputs) && src.inputs.length ? src.inputs
    : Array.isArray(existing?.inputs) && existing.inputs.length ? existing.inputs : null;
  const changes = Array.isArray(src.effects?.changes) && src.effects.changes.length ? [...new Set(src.effects.changes)]
    : Array.isArray(existing?.effects?.changes) && existing.effects.changes.length ? [...new Set(existing.effects.changes)] : null;
  const capabilities = isPlainObject(src.capabilities) ? src.capabilities
    : isPlainObject(existing?.capabilities) ? existing.capabilities : null;
  const rawConsequence = src.consequence ?? (existing?.consequence && existing.consequence !== UNFILLED ? existing.consequence : null);
  const rawComplexity = src.complexity ?? (existing?.complexity && existing.complexity !== UNFILLED ? existing.complexity : null);
  const autonomy = src.autonomy ?? existing?.autonomy;
  const constraints = Array.isArray(src.constraints) && src.constraints.length ? src.constraints
    : Array.isArray(existing?.constraints) && existing.constraints.length ? existing.constraints : null;
  const verifiedAt = src.verified_at ?? existing?.verified_at;

  return {
    ...(inputs ? { inputs } : {}),
    ...(outputs.length ? { outputs } : {}),
    effects: {
      writes,
      ...(changes ? { changes } : {}),
    },
    ...(capabilities ? { capabilities } : {}),
    // An omitted consequence follows the write set: a High-tier path promotes it (lib/task-readiness.mjs).
    consequence: rawConsequence ?? effectiveConsequence({ spec: { consequence: 'low', effects: { writes } } }).consequence,
    complexity: rawComplexity ?? 'ordinary',
    ...(autonomy !== undefined ? { autonomy } : {}),
    ...(constraints ? { constraints } : {}),
    ...(verifiedAt !== undefined ? { verified_at: verifiedAt } : {}),
  };
}

/**
 * Validate a parsed bugbash plan purely (no machine state or filesystem reads).
 * Collects every violation and returns `{ ok: boolean, errors: string[] }`.
 */
export function validatePlan(plan, { now = Date.now() } = {}) {
  const errors = [];
  if (!isPlainObject(plan)) return { ok: false, errors: ['plan must be a mapping'] };

  if (!isValidRunId(plan.run)) errors.push('run must be a non-empty run id without path separators');

  if (!Object.hasOwn(plan, 'focus') || (plan.focus !== null && !isNonEmptyString(plan.focus))) {
    errors.push('focus must be a non-empty string or null');
  }

  if (!Array.isArray(plan.sources) || plan.sources.length === 0) {
    errors.push('sources must be a non-empty list');
  } else {
    const seenSources = new Set();
    for (const [idx, s] of plan.sources.entries()) {
      if (!SOURCES.includes(s)) errors.push(`sources[${idx}] "${s}" must be one of ${SOURCES.join(', ')}`);
      else if (seenSources.has(s)) errors.push(`sources contains duplicate "${s}"`);
      else seenSources.add(s);
    }
  }

  if (!HUNTERS.includes(plan.hunter)) {
    errors.push(`hunter must be one of ${HUNTERS.join(', ')}`);
  }

  if (!Object.hasOwn(plan, 'recordsSnapshot')) {
    errors.push('recordsSnapshot must be { path, scanned_at } or null');
  } else if (plan.recordsSnapshot === null) {
    if (Array.isArray(plan.sources) && plan.sources.includes('records')) {
      errors.push('recordsSnapshot cannot be null when sources includes "records"');
    }
  } else if (!isPlainObject(plan.recordsSnapshot)) {
    errors.push('recordsSnapshot must be { path, scanned_at } or null');
  } else {
    if (!isNonEmptyString(plan.recordsSnapshot.path) || /[\0\r\n]/.test(plan.recordsSnapshot.path)) {
      errors.push('recordsSnapshot.path must be a non-empty path string');
    }
    if (Number.isNaN(instant(plan.recordsSnapshot.scanned_at))) {
      errors.push('recordsSnapshot.scanned_at must be a valid ISO-8601 date or timestamp');
    }
  }

  validatePolicy(plan.policy, errors);
  if (isPlainObject(plan.policy)) {
    const expiresAt = instant(plan.policy.exceptionExpires);
    if (Number.isNaN(expiresAt)) {
      errors.push('policy.exceptionExpires must be a valid ISO-8601 date or timestamp');
    } else if (expiresAt <= now) {
      errors.push(`policy.exceptionExpires (${plan.policy.exceptionExpires}) must be in the future`);
    }
  }

  if (!Array.isArray(plan.findings)) {
    errors.push('findings must be a list');
  } else {
    const seenIds = new Set();
    for (const [idx, finding] of plan.findings.entries()) {
      validateFinding(finding, idx, { hunter: plan.hunter, seenIds, errors });
    }
  }

  if (Object.hasOwn(plan, 'coverage') && !isNonEmptyString(plan.coverage)) {
    errors.push('coverage must be non-empty');
  }
  if (Object.hasOwn(plan, 'excluded') && !isNonEmptyString(plan.excluded)) {
    errors.push('excluded must be non-empty');
  }

  return { ok: errors.length === 0, errors };
}

function summaryTable(findings) {
  if (!findings.length) return '';
  const sorted = [...findings].sort((a, b) =>
    (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9)
    || String(a.cluster).localeCompare(String(b.cluster))
    || (CONFIDENCE_ORDER[a.confidence] ?? 9) - (CONFIDENCE_ORDER[b.confidence] ?? 9)
    || String(a.id).localeCompare(String(b.id)));
  const cell = (v) => String(v ?? '').replace(/\|/g, '&#124;').replace(/[\r\n]+/g, ' ');
  const rows = sorted.map((f) => {
    const src = f.source === 'open-bf' && f.task ? `${f.source}/${f.task}` : f.source;
    const cc = f.crossCheck ? `${f.crossCheck.verdict}/${f.crossCheck.expectation}` : 'pending';
    return `| ${[f.id, f.kind, f.severity, f.confidence, f.cluster, src, cc, f.title, f.points].map(cell).join(' | ')} |`;
  });
  return [
    '## Summary',
    '',
    '| id | kind | severity | confidence | cluster | source/task | crossCheck | title | points |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}

/** Render a plan object into canonical PLAN.md Markdown. */
export function formatPlan(plan) {
  const frontMatter = stringifyYaml({
    run: plan.run,
    focus: plan.focus ?? null,
    sources: plan.sources,
    hunter: plan.hunter,
    recordsSnapshot: plan.recordsSnapshot ?? null,
    policy: plan.policy,
  }).trimEnd();
  const findings = Array.isArray(plan.findings) ? plan.findings : [];
  const findingsBody = findings.length
    ? `\`\`\`yaml\n${stringifyYaml(findings).trimEnd()}\n\`\`\``
    : 'No findings';
  const excludedBody = isNonEmptyString(plan.excluded)
    ? plan.excluded.trim()
    : Array.isArray(plan.excludedItems) && plan.excludedItems.length
      ? `\`\`\`yaml\n${stringifyYaml(plan.excludedItems).trimEnd()}\n\`\`\``
      : 'None.';
  const parts = [
    `---\n${frontMatter}\n---`,
    '',
    `# Bugbash plan: ${plan.run}`,
    '',
  ];
  const summary = summaryTable(findings);
  if (summary) parts.push(summary);
  parts.push(
    '## Coverage',
    '',
    String(plan.coverage ?? '').trim(),
    '',
    '## Findings',
    '',
    findingsBody,
    '',
    '## Excluded',
    '',
    excludedBody,
    '',
  );
  return parts.join('\n');
}

const USAGE = 'usage: node ops/bugbash_format.mjs validate <PLAN.md> [--json]';

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  if (argv.includes('--help') || argv.includes('-h')) {
    io.out(`${USAGE}\n`);
    return 0;
  }
  const sub = argv[0];
  if (sub !== 'validate') {
    io.err(`${USAGE}\n`);
    return 1;
  }
  const rest = argv.slice(1);
  const json = rest.includes('--json');
  const positional = rest.filter((a) => a !== '--json');
  const unknownFlag = positional.find((a) => a.startsWith('-'));
  if (unknownFlag || positional.length !== 1) {
    io.err(`${USAGE}\n`);
    return 1;
  }
  const file = positional[0];
  let markdown;
  try {
    const st = statSync(file);
    if (!st.isFile()) {
      const msg = `${file}: not a regular file`;
      if (json) io.out(`${JSON.stringify({ ok: false, errors: [msg] }, null, 2)}\n`);
      else io.err(`invalid: ${msg}\n`);
      return 1;
    }
    markdown = readFileSync(file, 'utf8');
  } catch (e) {
    const msg = `${file}: ${e.code ?? e.message}`;
    if (json) io.out(`${JSON.stringify({ ok: false, errors: [msg] }, null, 2)}\n`);
    else io.err(`invalid: ${msg}\n`);
    return 1;
  }

  let plan;
  try {
    plan = parsePlan(markdown);
  } catch (e) {
    if (json) io.out(`${JSON.stringify({ ok: false, errors: [e.message] }, null, 2)}\n`);
    else io.err(`invalid: ${e.message}\n`);
    return 1;
  }

  const verdict = validatePlan(plan);
  if (!verdict.ok) {
    if (json) io.out(`${JSON.stringify({ ok: false, errors: verdict.errors }, null, 2)}\n`);
    else {
      for (const reason of verdict.errors) io.err(`invalid: ${reason}\n`);
    }
    return 1;
  }

  if (json) io.out(`${JSON.stringify({ ok: true, plan, errors: [] }, null, 2)}\n`);
  else io.out(`valid: ${file} (${plan.findings.length} finding${plan.findings.length === 1 ? '' : 's'})\n`);
  return 0;
}

if (isMain(import.meta.url)) {
  process.exitCode = main();
}
