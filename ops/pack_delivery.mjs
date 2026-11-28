#!/usr/bin/env node
// pack_delivery.mjs: the dispatch half of pack delivery (lib/pack-delivery.mjs; docs/PACKS.md#delivery), called by
// _task_pack in agents.zsh.
//
//   <backlog CLI> list --json | node pack_delivery.mjs write --task <id> --dir <worktree> [--provider claude|codex|mirror]
//       write the task kind's pack to <worktree>/.orbit/pack.md. With --provider, also record the launch's pack_delivery;
//       a headless dispatch leaves that to dispatch_headless.mjs, where routing has settled the harness.
//
// The pack runs beside the brief, so nothing here stops a dispatch: a failure is one stderr line and exit 0.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { recordDelivery, stateDir, writePack } from '../lib/pack-delivery.mjs';

try {
  const { positionals: [verb], values: { task, dir, provider } } = parseArgs({ allowPositionals: true, options: { task: { type: 'string' }, dir: { type: 'string' }, provider: { type: 'string' } } });
  if (verb !== 'write' || !task || !dir) throw new Error('usage: pack_delivery.mjs write --task <id> --dir <worktree> [--provider <harness>]');
  const row = (JSON.parse(readFileSync(0, 'utf8')).data ?? []).find((t) => t.id === task);
  if (row && writePack({ kind: row.kind, worktree: dir }) && provider) {
    recordDelivery({ state: stateDir(dir), worktree: dir, task, harness: provider, site: 'interactive', warn: (line) => process.stderr.write(`${line}\n`) });
  }
} catch (e) { process.stderr.write(`pack-delivery: no pack written: ${e.message}\n`); }
