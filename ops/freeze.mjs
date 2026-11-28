#!/usr/bin/env node
// orbit freeze: local, machine-shared stop records; docs/OPS-MENU.md.
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { checkFreezes, describeFreeze, liftFreeze, processHolder, readFreezes, SCOPES, setFreeze } from '../lib/freeze.mjs';

export function duration(value) {
  const m = /^(\d+)(s|m|h|d)$/.exec(value ?? '');
  const ms = m && Number(m[1]) * ({ s: 1000, m: 60000, h: 3600000, d: 86400000 })[m[2]];
  if (!Number.isSafeInteger(ms) || ms <= 0) throw new Error('duration must be positive, e.g. 30m, 2h or 1d');
  return ms;
}

export function main(argv = process.argv.slice(2)) {
  try {
    const { values: o, positionals: [verb = 'list', id, ...rest] } = parseArgs({ args: argv, allowPositionals: true, options: {
      scope: { type: 'string' }, project: { type: 'string' }, machine: { type: 'boolean' }, owner: { type: 'string' },
      reason: { type: 'string' }, for: { type: 'string' }, until: { type: 'string' }, holder: { type: 'string' },
      'holder-bound': { type: 'boolean' }, confirm: { type: 'string' }, mode: { type: 'string' },
      'older-than': { type: 'string' }, json: { type: 'boolean' },
    } });
    if (rest.length || (id && verb !== 'lift')) throw new Error('unexpected positional argument');
    if (o.machine && o.project) throw new Error('choose --machine or --project');
    const print = data => console.log(JSON.stringify(data, null, 2));
    if (verb === 'list') {
      const state = readFreezes();
      if (o.json) print(state);
      else console.log([...state.records.map(describeFreeze), ...state.errors.map(e => e.reason)].join('\n') || 'No freezes recorded.');
      return state.errors.length ? 1 : 0;
    }
    if (!['set', 'lift', 'check', 'report'].includes(verb)) throw new Error('usage: orbit freeze set|lift|list|check|report (orbit freeze --help)');
    const project = o.machine ? null : mainCheckout(resolve(o.project ?? process.cwd()));
    if (!o.machine && !project && verb !== 'lift') throw new Error('run inside a git project, or specify --project or --machine');
    if (verb === 'check' || verb === 'report') {
      const scopes = verb === 'report' && !o.scope ? SCOPES : [o.scope];
      const decisions = scopes.map(scope => checkFreezes({ scope, project, allProjects: scope === 'update', mode: o.mode ?? 'automatic',
        ...(o['older-than'] ? { limitMs: duration(o['older-than']) } : {}) }));
      const result = { blocked: decisions.some(d => d.blocked), blocks: decisions.flatMap(d => d.blocks), notices: [...new Set(decisions.flatMap(d => d.notices))] };
      if (o.json) print(result);
      else {
        if (verb === 'check' && result.blocked) console.error(result.blocks.map(describeFreeze).join('\n'));
        if (result.notices.length) console.error(result.notices.join('\n'));
      }
      return verb === 'check' && result.blocked ? 1 : 0;
    }
    let holder = null;
    if (o.holder) {
      const observed = processHolder(Number(o.holder));
      if (observed.state !== 'alive') throw new Error('holder is dead or unreadable');
      holder = { pid: observed.pid, started_at: observed.started_at };
    }
    if (verb === 'lift') {
      const record = liftFreeze({ id, owner: o.owner, holder, confirmation: o.confirm });
      if (o.json) print(record); else console.log(`lifted ${describeFreeze(record)}`);
      return 0;
    }
    if ([!!o.for, !!o.until, !!o['holder-bound']].filter(Boolean).length !== 1) throw new Error('choose exactly one of --for, --until or --holder-bound');
    const record = setFreeze({ scope: o.scope, project, owner: o.owner, reason: o.reason, holder,
      holder_bound: !!o['holder-bound'], expires_at: o['holder-bound'] ? null : o.until ?? new Date(Date.now() + duration(o.for)).toISOString() });
    if (o.json) print(record); else console.log(describeFreeze(record));
    return 0;
  } catch (e) { console.error(`freeze: ${e.message}`); return 2; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
