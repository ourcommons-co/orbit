#!/usr/bin/env node
// orbit tools: inspect, check, and safely upgrade Orbit-managed 3rd-party tools (docs/TOOLS.md).
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { devCopyStep, report } from '../lib/adopt.mjs';
import { checkFreezes, describeFreeze } from '../lib/freeze.mjs';
import { checkTools, statusTools, upgradeTools } from '../lib/tools.mjs';

export const ORBIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'usage: orbit tools status [--json] | check [<id>...] [--json] | upgrade [<id>...] [--check] [--all-brew] [--automatic] [--json]';

function renderTable(snap) {
  if (!snap.manifest) return 'No tools.json manifest found in this Orbit checkout.';
  const lines = [];
  for (const t of snap.tools) {
    const tag = t.status === 'ok' ? 'ok'
      : t.status === 'outdated' ? 'update'
        : t.status === 'blocked' || t.status === 'blocked-available' ? 'BLOCK'
          : t.status === 'not-installed' ? 'skip'
            : 'miss';
    const ver = t.installed ? (t.outdated && t.available ? `${t.installed} -> ${t.available}` : t.installed) : '-';
    const note = t.blockedInstalled ? ` [blocked: ${t.blockedInstalled.reason}]`
      : t.blockedAvailable ? ` [available ${t.available} blocked: ${t.blockedAvailable.reason}]`
        : t.belowMin ? ` [below min ${t.minVersion}]` : '';
    lines.push(`  ${tag.padEnd(6)}  ${t.id.padEnd(14)}  ${t.tier.padEnd(8)}  ${t.provenance.padEnd(12)}  ${ver}${note}`);
  }
  if (snap.nonOrbitOutdatedBrew?.length) {
    const sample = snap.nonOrbitOutdatedBrew.slice(0, 5).join(', ') + (snap.nonOrbitOutdatedBrew.length > 5 ? ', ...' : '');
    lines.push(`  note    brew            -         brew-formula  ${snap.nonOrbitOutdatedBrew.length} non-Orbit formula(e) outdated (${sample})`);
  }
  if (snap.checkedAt) lines.push(`Checked: ${snap.checkedAt}`);
  if (snap.lastUpgrade?.at) {
    lines.push(`Last upgrade: ${snap.lastUpgrade.at} (${snap.lastUpgrade.upgraded?.length || 0} upgraded, ${snap.lastUpgrade.failed?.length || 0} failed)`);
  }
  return lines.join('\n');
}

export function main(argv = process.argv.slice(2), { env = process.env, orbit = ORBIT } = {}) {
  let values, positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        check: { type: 'boolean' },
        'all-brew': { type: 'boolean' },
        automatic: { type: 'boolean' },
        json: { type: 'boolean' },
      },
    }));
  } catch {
    console.error(USAGE);
    return 64;
  }
  const [verb, ...ids] = positionals;
  if (!['status', 'check', 'upgrade'].includes(verb)) {
    console.error(USAGE);
    return 64;
  }
  if (verb === 'status' && (ids.length || values.check || values['all-brew'] || values.automatic)) {
    console.error(USAGE);
    return 64;
  }
  if (verb === 'check' && (values.check || values['all-brew'] || values.automatic)) {
    console.error(USAGE);
    return 64;
  }

  const home = env.HOME || homedir();
  try {
    if (verb === 'status') {
      const snap = statusTools({ orbit, env, home });
      console.log(values.json ? JSON.stringify(snap, null, 2) : renderTable(snap));
      return 0;
    }
    if (verb === 'check') {
      const snap = checkTools({ orbit, env, home, filterIds: ids.length ? ids : null });
      console.log(values.json ? JSON.stringify(snap, null, 2) : renderTable(snap));
      return snap.outdatedCount > 0 || snap.blockedCount > 0 ? 2 : 0;
    }

    // upgrade
    if (!values.check) {
      const refused = devCopyStep({ env, home, orbit });
      if (refused) {
        const res = report([refused]);
        console.log(values.json ? JSON.stringify({ steps: [refused], code: res.code }, null, 2) : res.text);
        return res.code;
      }
      if (values.automatic) {
        const frozen = checkFreezes({ scope: 'update', allProjects: true, home, mode: 'automatic' });
        if (frozen.blocked) {
          const freezeStep = { status: 'FAIL', step: 'freeze', detail: [...frozen.blocks.map(describeFreeze), ...frozen.notices].join('; ') };
          const res = report([freezeStep]);
          console.log(values.json ? JSON.stringify({ steps: [freezeStep], code: res.code }, null, 2) : res.text);
          return res.code;
        }
      }
    }
    const result = upgradeTools({
      orbit,
      env,
      home,
      check: Boolean(values.check),
      allBrew: Boolean(values['all-brew']),
      automatic: Boolean(values.automatic),
      filterIds: ids.length ? ids : null,
      nonFatal: false,
    });
    const formatted = report(result.steps);
    if (values.json) console.log(JSON.stringify({ ...result, code: formatted.code }, null, 2));
    else console.log(formatted.text);
    return formatted.code;
  } catch (e) {
    console.error(`orbit tools: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
