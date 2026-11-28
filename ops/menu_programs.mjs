// One open-menu process reads chain and program state together. The shell only
// publishes when these rendered bytes change; no Node start on an idle tick.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readRuns, observe, counts, renderPanel, useMergeLock, inputsStamp, quietReading, reuseReading } from './chain_watch.mjs';
import { readProgramStatuses, programSummary } from './program_watch.mjs';
import { loadAdapter } from './project.mjs';
import { readHeadroom, machineReaders, headroomLine, thresholdsFrom } from '../chain/headroom.mjs';
import { CHAIN } from '../chain/plan-check.mjs';

// A terminal can disappear without running the shell's normal cache teardown.
// The inherited FIFO writer otherwise keeps the publisher alive indefinitely.
const owner = Number(process.env.OPS_MENU_PARENT);
if (owner > 0) setInterval(() => {
  try { process.kill(owner, 0); } catch (e) { if (e.code === 'ESRCH') process.exit(0); }
}, 1000).unref();

const [cache, interval] = process.argv.slice(2), main = process.env.ORBIT_MAIN;
const runs = process.env.CHAIN_RUNS_DIR || join(main, '.orbit/chain');
const programs = process.env.CHAIN_PROGRAMS_DIR || join(main, '.orbit/programs');
process.env.CHAIN_PROGRAMS_DIR = programs; // member runs share the resolved program root
try { useMergeLock(await loadAdapter()); } catch { useMergeLock(); }
let previous, headroom = '', sampled = 0, kept = null;
do {
  if (!existsSync(cache)) break;
  // With no live run and every program ended, a reading changes only when a record is written. Reading and
  // evaluating every run and program each pass was a tenth of a core for two open menus
  // (docs/research/machine-throttle.md), so a quiet reading stands until a record's stamp changes, for a minute.
  const at = Date.now(), hasPrograms = existsSync(programs);
  const stamp = inputsStamp(hasPrograms ? [runs, programs] : [runs]);
  if (!reuseReading(kept, stamp, at)) {
    const tiles = observe(readRuns(runs, { root: main }), { at });
    const statuses = hasPrograms ? await readProgramStatuses(programs, { root: main, runRoot: runs, at }) : [];
    kept = { at, stamp, tiles, summary: programSummary(statuses), quiet: quietReading(tiles, statuses) };
  }
  const { tiles, summary } = kept, { live, needs } = counts(tiles);
  // Headroom has its own thirty-second cadence and uses only account caches.
  if (at - sampled >= 30_000) {
    headroom = headroomLine(await readHeadroom({ readers: machineReaders({ main, cachedOnly: true }) }), thresholdsFrom(CHAIN.headroom), { compact: true });
    sampled = at;
  }
  let width = Number(process.env.FZF_PREVIEW_COLUMNS) || 80;
  try { width = Number(readFileSync(join(cache, 'pane.size'), 'utf8').split(' ')[0]) || width; } catch {}
  const panel = renderPanel(tiles, { width, at });
  const text = `${panel ? `${panel}\n\n` : ''}${summary ? `PROGRAMS · ${summary}\n\n` : ''}${headroom}\n`;
  const count = `${live} ${needs}${summary ? ` ${summary}` : ''}\n`;
  // Even a static panel needs the shell's wrapping pass again after a resize.
  const current = `${width}\n${text}${count}`;
  if (current !== previous) {
    writeFileSync(join(cache, 'batch.panel'), text);
    writeFileSync(join(cache, 'batch.count.new'), count);
    rmSync(join(cache, 'batch.ready'), { force: true });
    process.stdout.write('changed\n');
    if (interval) while (existsSync(cache) && !existsSync(join(cache, 'batch.ready'))) await sleep(25);
    previous = current;
  }
  if (!interval) break;
  await sleep(Number(interval) * 1000);
} while (existsSync(cache));
