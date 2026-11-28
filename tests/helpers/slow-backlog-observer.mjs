// A preload for tests/backlog-refresh-fresh-scan.test.mjs: it makes the backlog observer's reconcile as slow as a
// test says, without a seam in the observer. The fixture's NODE_OPTIONS loads it into every Node child; it acts only
// in ops/backlog_observer.mjs, and only on the task-folder reads under the fixture (lib/backlog-index.mjs fileSource
// lists each worktree's backlog folder and its archive through fs/promises readdir).
//
// BACKLOG_OBSERVER_FIXTURE names a folder the test owns:
//   plan.json    { under, delayMs, gate, untilFresh }, read at every listing. under: only folders below it count.
//                delayMs: each listing takes that much longer, as a larger index would. gate: a listing waits while
//                that file exists. untilFresh: a fresh request reaching the observer removes the gate, so a reconcile
//                holds the queue exactly until the request under test is waiting behind it.
//   events.log   one line per event, for the test to gate on: `readdir <folder>`, `listed <folder>`, and
//                `request <command>` or `request <command> fresh` for every message the observer's socket receives.
import fs from 'node:fs';
import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const control = process.env.BACKLOG_OBSERVER_FIXTURE;
if (control && basename(process.argv[1] ?? '') === 'backlog_observer.mjs') {
  const log = (line) => fs.appendFileSync(join(control, 'events.log'), `${line}\n`);
  const plan = () => { try { return JSON.parse(fs.readFileSync(join(control, 'plan.json'), 'utf8')); } catch { return {}; } };
  const createServer = net.createServer;
  net.createServer = function (...args) {
    const server = createServer.apply(this, args);
    server.on('connection', (socket) => socket.once('data', (chunk) => {
      let m;
      try { m = JSON.parse(String(chunk).split('\n')[0]); } catch { return; }
      log(`request ${m.command}${m.fresh ? ' fresh' : ''}`);
      const p = plan();
      if (m.fresh && p.untilFresh && p.gate) fs.rmSync(p.gate, { force: true });
    }));
    return server;
  };
  const readdir = fs.promises.readdir;
  fs.promises.readdir = async function (path, ...rest) {
    const p = plan();
    if (p.under && String(path).startsWith(`${p.under}/`)) {
      log(`readdir ${path}`);
      if (p.delayMs) await sleep(p.delayMs);
      while (p.gate && fs.existsSync(p.gate)) await sleep(10);
      log(`listed ${path}`);
    }
    return readdir.call(this, path, ...rest);
  };
  syncBuiltinESMExports();
}
