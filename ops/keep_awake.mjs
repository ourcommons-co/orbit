#!/usr/bin/env node
// Host/user-scoped idle sleep assertion. Status is read-only; no project config,
// launch agent, login enable, terminal, load slot or persistent power setting.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createConnection, createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { writeAtomic } from '../plugin/lib/state.mjs';

const SELF = fileURLToPath(import.meta.url);
const STATES = ['Off', 'Starting', 'On', 'Stopping', 'Failed', 'Unknown', 'Unsupported'];
export const MAX_AGE = 30_000;
const result = (state, detail = '', extra = {}) => ({ state, detail, observedAt: Date.now(), ...extra });
const errorText = e => String(e.message || e).replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 240);
const command = (bin, args) => {
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 2500,
    env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C', TZ: 'UTC' } });
  if (r.status !== 0) throw new Error(`${bin}: ${r.error?.message || r.stderr?.trim() || 'inspection failed'}`);
  return r.stdout;
};
export function parseProcesses(text) {
  const rows = text.trim().split('\n').map(line => {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\w+\s+\w+\s+\d+\s+[\d:]+\s+\d+)\s*$/);
    if (!m) throw new Error('process inspection format unavailable');
    return { pid: +m[1], uid: +m[2], state: m[3], identity: m[4].replace(/\s+/g, ' ') };
  });
  return rows.filter(p => !p.state.startsWith('Z'));
}
export function parseAssertion(text, pid) {
  if (!text.includes('Listed by owning process:')) throw new Error('power assertion inspection unavailable');
  return text.split('\n').some(line => new RegExp(`^\\s*pid ${pid}\\(caffeinate\\):.*\\bPreventUserIdleSystemSleep\\b`).test(line));
}
export function macSystem() {
  let bootId;
  const boot = () => {
    if (!bootId) {
      const value = command('/usr/sbin/sysctl', ['-n', 'kern.bootsessionuuid']).trim();
      if (!/^[\w-]{16,80}$/.test(value)) throw new Error('boot identity unavailable');
      bootId = value;
    }
    return bootId;
  };
  return {
    // A host name can change with networking. Boot identity is host-unique and
    // stable for exactly this feature's lifetime, including with a shared HOME.
    platform: process.platform, home: process.env.HOME || homedir(), host: boot, uid: process.getuid?.() ?? -1,
    boot,
    processes: () => parseProcesses(command('/bin/ps', ['-axo', 'pid=,uid=,stat=,lstart='])),
    assertion: pid => parseAssertion(command('/usr/bin/pmset', ['-g', 'assertions']), pid),
    start: () => spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { cwd: '/', stdio: 'ignore' }),
    stop: child => child.kill('SIGTERM'),
    launch: id => {
      // Deliberately discard agent/project state and terminal descriptors.
      const child = spawn(process.execPath, [SELF, '--serve', id], { cwd: '/', detached: true, stdio: 'ignore',
        env: { HOME: process.env.HOME || homedir(), PATH: '/usr/bin:/bin:/usr/sbin:/sbin' } });
      child.on('error', () => {}); child.unref(); return child;
    },
  };
}
export const stateDir = system => join(system.home, '.cache', 'orbit', `keep-awake-${createHash('sha256').update(typeof system.host === 'function' ? system.host() : system.host).digest('hex').slice(0, 12)}`);
function privateDir(dir, system, create = false) {
  if (create) mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    const s = lstatSync(dir);
    if (!s.isDirectory() || s.uid !== system.uid || (s.mode & 0o077)) throw new Error('keep-awake directory must be private and owned by this user');
    return true;
  } catch (e) { if (!create && e.code === 'ENOENT') return false; throw e; }
}
function readJSON(file, system) {
  try {
    const s = lstatSync(file);
    if (!s.isFile() || s.uid !== system.uid || (s.mode & 0o077)) throw new Error('unsafe keep-awake state ownership');
    const value = JSON.parse(readFileSync(file, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('keep-awake state must be an object');
    return value;
  } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
function readRecord(dir, system) {
  const r = readJSON(join(dir, 'state.json'), system);
  if (r && (r.version !== 1 || !/^[a-f0-9]{64}$/.test(r.secret) || !/^[\w-]{36}$/.test(r.id)
    || !STATES.includes(r.state) || typeof r.boot !== 'string' || !Number.isFinite(r.updatedAt)
    || !Number.isInteger(r.owner?.pid) || r.owner.pid <= 0 || typeof r.owner.identity !== 'string' || !r.owner.identity
    || (r.port !== null && (!Number.isInteger(r.port) || r.port <= 0 || r.port > 65535))
    || (r.child !== null && (!Number.isInteger(r.child?.pid) || r.child.pid <= 0 || typeof r.child.identity !== 'string' || !r.child.identity)))) throw new Error('keep-awake record corrupt; inspect private state before recovery');
  return r;
}
const alive = (owner, rows, uid) => rows.some(p => p.pid === owner.pid && p.identity === owner.identity && p.uid === uid);
const identity = (system, pid = process.pid) => {
  const p = system.processes().find(p => p.pid === pid && p.uid === system.uid);
  if (!p) throw new Error('process identity unavailable'); return { pid, identity: p.identity };
};

// The load-slot bakery pattern, without taking a load slot. Every contender owns
// a unique filename forever: stale cleanup cannot unlink a new holder's lock.
async function gate(dir, system, boot, fn, timeout = 12_000) {
  const locks = join(dir, 'control'); privateDir(locks, system, true);
  const owner = { ...identity(system), boot, id: randomUUID() }, file = join(locks, `${owner.id}.json`);
  const records = () => readdirSync(locks).filter(n => n.endsWith('.json')).flatMap(n => {
    const value = readJSON(join(locks, n), system);
    if (!value) return [];
    if (!value.id || !value.identity || !Number.isInteger(value.pid) || !Number.isFinite(value.ticket)) throw new Error('control lock corrupt; inspect private state');
    return [{ file: join(locks, n), value }];
  });
  const save = value => writeAtomic(file, JSON.stringify(value));
  save({ ...owner, choosing: true, ticket: 0 });
  try {
    const initial = records(), rows = system.processes();
    const ticket = Math.max(0, ...initial.filter(r => r.value.boot === boot && alive(r.value, rows, system.uid)).map(r => r.value.ticket)) + 1;
    save({ ...owner, choosing: false, ticket });
    const deadline = Date.now() + timeout;
    for (;;) {
      const candidates = records(), observed = system.processes();
      let blocked = false;
      for (const r of candidates) {
        if (r.file === file) continue;
        if (r.value.boot !== boot || !alive(r.value, observed, system.uid)) { rmSync(r.file, { force: true }); continue; }
        if (r.value.choosing || r.value.ticket < ticket || (r.value.ticket === ticket && r.value.id < owner.id)) blocked = true;
      }
      if (!blocked) return await fn();
      if (Date.now() >= deadline) throw new Error('another keep-awake control is busy; retry');
      await sleep(25);
    }
  } finally { rmSync(file, { force: true }); }
}

export function rpc(record, action, timeout = 7000) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port: record.port });
    let data = '', settled = false;
    const finish = (err, value) => { if (settled) return; settled = true; socket.destroy(); err ? reject(err) : resolve(value); };
    socket.setTimeout(timeout, () => finish(new Error('keep-awake helper did not respond; retry')));
    socket.on('error', e => finish(e));
    socket.on('connect', () => socket.write(JSON.stringify({ secret: record.secret, action }) + '\n'));
    socket.on('data', chunk => {
      data += chunk;
      if (data.length > 8192) return finish(new Error('invalid keep-awake response'));
      if (data.includes('\n')) try {
        const value = JSON.parse(data.split('\n')[0]);
        if (!STATES.includes(value.state)) throw new Error('invalid keep-awake state');
        finish(null, value);
      } catch (e) { finish(e); }
    });
    socket.on('end', () => { if (!settled) finish(new Error('keep-awake helper closed the connection')); });
  });
}

async function observed(record, system, boot) {
  if (!record || record.boot !== boot) return result('Off', record ? 'Restart cleared Orbit’s assertion.' : 'Orbit’s assertion is off.');
  if (!alive(record.owner, system.processes(), system.uid)) return result(record.state === 'Off' ? 'Off' : 'Failed', 'Keep-awake helper exited; choose On to retry.');
  if (!record.port && record.state === 'Failed') return result('Failed', 'Keep-awake helper failed to start; choose On to retry.');
  if (!record.port) return result(Date.now() - record.updatedAt < 7000 ? 'Starting' : 'Failed', 'Waiting for helper startup; choose On to retry if it fails.');
  const value = await rpc(record, 'status');
  // ps lstart is captured in UTC. Prefer the assertion child's start: the
  // supervisor remains alive across Off/On, so its age can overstate this On.
  const startedAt = Date.parse(`${record.child?.identity || record.owner.identity} UTC`);
  return value.state === 'On' && Number.isFinite(startedAt) && startedAt <= value.observedAt
    ? { ...value, startedAt } : value;
}
export async function status({ system = macSystem() } = {}) {
  if (system.platform !== 'darwin') return result('Unsupported', 'macOS only; this host is unchanged.');
  try {
    const dir = stateDir(system);
    if (!privateDir(dir, system)) return result('Off', 'Orbit’s assertion is off.');
    const record = readRecord(dir, system);
    if (!record && readJSON(join(dir, 'initialized.json'), system)) return result('Unknown', 'Keep-awake ownership record missing; inspect private state before recovery.');
    return await observed(record, system, system.boot());
  } catch (e) { return result('Unknown', errorText(e)); }
}

export async function control(action, { system = macSystem(), timeout = 12_000 } = {}) {
  if (!['on', 'off'].includes(action)) throw new Error('choose on or off explicitly');
  if (system.platform !== 'darwin') return result('Unsupported', 'macOS only; this host is unchanged.');
  try {
    const dir = stateDir(system);
    // Off on a fresh machine is a read-only no-op.
    if (action === 'off' && !privateDir(dir, system)) return result('Off', 'Orbit’s assertion is off.');
    privateDir(dir, system, true);
    const boot = system.boot();
    return await gate(dir, system, boot, async () => {
      let record = readRecord(dir, system);
      const initialized = readJSON(join(dir, 'initialized.json'), system);
      if (!record && initialized) return result('Unknown', 'Keep-awake ownership record missing; inspect private state before recovery.');
      const rows = system.processes();
      if (record?.boot === boot && alive(record.owner, rows, system.uid) && (record.port || record.state === 'Starting')) {
        if (!record.port) return result('Unknown', 'Helper startup incomplete; retry shortly.');
        return await rpc(record, action);
      }
      // An orphan child is bound to the supervisor with -w. Never signal its
      // saved PID, and never overlap a new assertion until it demonstrably exits.
      if (record?.boot === boot && record.child && alive(record.child, rows, system.uid)) {
        return result('Unknown', 'Previous assertion is still exiting; retry after the helper releases it.');
      }
      if (action === 'off') {
        if (record) writeAtomic(join(dir, 'state.json'), JSON.stringify({ ...record, boot, state: 'Off', child: null, updatedAt: Date.now() }));
        return result('Off', 'Orbit’s assertion is off.');
      }
      record = { version: 1, id: randomUUID(), secret: randomBytes(32).toString('hex'), boot,
        owner: identity(system), state: 'Starting', updatedAt: Date.now(), port: null, child: null };
      // This write precedes launch and survives loss of the mutable record.
      // Missing ownership must never masquerade as first use and start a duplicate.
      if (!initialized) writeAtomic(join(dir, 'initialized.json'), JSON.stringify({ version: 1 }), { exclusive: true });
      writeAtomic(join(dir, 'state.json'), JSON.stringify(record));
      let child, launchFailed = false;
      const launchError = () => { launchFailed = true; };
      try {
        child = system.launch(record.id);
        // Listening does not ref the detached child or keep the caller alive.
        child?.once('error', launchError);
        const deadline = Date.now() + 5000;
        do {
          await sleep(25);
          const next = readRecord(dir, system);
          if (next?.id !== record.id) throw new Error('keep-awake startup ownership changed');
          if (next.port) return await rpc(next, 'on');
          if (launchFailed || child?.exitCode != null || child?.signalCode != null) {
            throw new Error('keep-awake helper exited before it was ready; choose On to retry');
          }
        } while (Date.now() < deadline);
        throw new Error('keep-awake helper failed to start; choose On to retry');
      } catch (e) {
        const latest = readRecord(dir, system);
        if (latest?.id === record.id && !latest.port) {
          writeAtomic(join(dir, 'state.json'), JSON.stringify({ ...latest, state: 'Failed', updatedAt: Date.now() }));
          return result('Failed', errorText(e));
        }
        throw e;
      } finally { child?.off('error', launchError); }
    }, timeout);
  } catch (e) { return result('Unknown', errorText(e)); }
}

/** Detached lifecycle entry point. Dependencies are OS boundaries, also used by
 * real controlled-child tests. No timer runs once startup/stop has completed. */
export async function supervise(id, { system = macSystem(), startupMs = 3000, stopMs = 3000 } = {}) {
  if (system.platform !== 'darwin') throw new Error('macOS only');
  const dir = stateDir(system); privateDir(dir, system);
  let record = readRecord(dir, system), child = null, childError = null, closing = false, sequence = Promise.resolve();
  if (!record || record.id !== id || record.boot !== system.boot() || record.port || record.state !== 'Starting') return;
  record = { ...record, owner: identity(system), state: 'Off', child: null };
  const save = (state, detail = '') => {
    if (readRecord(dir, system)?.id !== id) throw new Error('keep-awake helper lost ownership');
    record = { ...record, state, detail, updatedAt: Date.now() };
    writeAtomic(join(dir, 'state.json'), JSON.stringify(record));
    return result(state, detail);
  };
  // A ChildProcess error can also mean a failed signal. Only exit evidence
  // (or no spawned PID) proves that the owned assertion has ended.
  const liveChild = () => child?.pid > 0 && child.exitCode === null && child.signalCode === null;
  const observe = async () => {
    if (!liveChild()) return result(record.state === 'Off' ? 'Off' : 'Failed', record.detail || 'Assertion helper exited; choose On to retry.');
    if (['Starting', 'Stopping', 'Failed'].includes(record.state)) return result(record.state, record.detail);
    try {
      if (!record.child || !alive(record.child, system.processes(), system.uid)) return result('Failed', 'Assertion process identity changed; choose Off then On.');
      return system.assertion(child.pid) ? result('On', 'Orbit idle-sleep assertion observed.')
        : result('Failed', 'Idle-sleep assertion missing; choose Off then On.');
    } catch (e) { return result('Unknown', errorText(e)); }
  };
  const off = async () => {
    if (!liveChild()) { child = null; record.child = null; return save('Off', 'Orbit’s assertion is off.'); }
    save('Stopping', 'Waiting for Orbit’s assertion to exit.');
    try { if (!system.stop(child)) throw new Error('assertion stop was refused'); }
    catch (e) { return save('Failed', `Stop failed; assertion may remain active: ${errorText(e)}`); }
    const deadline = Date.now() + stopMs;
    while (liveChild() && Date.now() < deadline) await sleep(25);
    if (liveChild()) return save('Failed', 'Stop timed out; assertion may remain active. Choose Off to retry.');
    child = null; record.child = null; return save('Off', 'Orbit’s assertion is off.');
  };
  const on = async () => {
    if (liveChild()) return observe();
    childError = null; save('Starting', 'Waiting for an idle-sleep assertion.');
    try {
      child = system.start();
      child.on('error', e => { childError = e; });
      child.on('exit', () => {
        if (!closing && !['Stopping', 'Off'].includes(record.state)) {
          try { save('Failed', 'Assertion helper exited; choose On to retry.'); } catch { /* owner has gone */ }
        }
      });
      if (!child.pid) await sleep(0); // allow spawn's error event to supply its diagnostic
      const deadline = Date.now() + startupMs;
      while (Date.now() < deadline) {
        if (!liveChild()) throw childError || new Error('assertion helper exited during startup');
        const p = system.processes().find(p => p.pid === child.pid && p.uid === system.uid);
        if (p) { record.child = { pid: p.pid, identity: p.identity }; save('Starting', 'Waiting for an idle-sleep assertion.'); }
        if (p && system.assertion(child.pid)) { save('On', 'Orbit idle-sleep assertion observed.'); return observe(); }
        await sleep(25);
      }
      throw new Error('idle-sleep assertion did not become ready');
    } catch (e) {
      const failure = errorText(e), stopped = await off();
      return save('Failed', `Startup failed: ${failure}${stopped.state === 'Failed' ? '; assertion may remain active; choose Off' : '; choose On to retry'}`);
    }
  };
  const server = createServer(socket => {
    let data = '', handled = false;
    socket.setTimeout(8000, () => socket.destroy()); socket.on('error', () => {});
    socket.on('data', chunk => {
      if (handled) return;
      data += chunk;
      if (data.length > 1024) { handled = true; socket.destroy(); return; }
      if (!data.includes('\n')) return;
      handled = true;
      let request;
      try { request = JSON.parse(data.split('\n')[0]); } catch { socket.destroy(); return; }
      const secret = Buffer.from(String(request.secret));
      if (secret.length !== record.secret.length || !timingSafeEqual(secret, Buffer.from(record.secret))) { socket.destroy(); return; }
      const respond = async fn => {
        try { socket.end(JSON.stringify(await fn()) + '\n'); }
        catch (e) { socket.end(JSON.stringify(result('Unknown', errorText(e))) + '\n'); }
      };
      if (request.action === 'status') void respond(observe);
      else if (['on', 'off'].includes(request.action)) sequence = sequence.then(() => respond(request.action === 'on' ? on : off));
      else socket.destroy();
    });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  record.port = server.address().port;
  try { save('Off', 'Orbit’s assertion is off.'); }
  catch (e) { server.close(); throw e; }
  // SIGHUP cannot tie the helper to a launching terminal. SIGKILL is covered by
  // caffeinate -w; graceful shutdown reaps the direct child before exiting.
  const hup = () => {};
  const shutdown = async () => { if (closing) return; closing = true; await off(); server.close(); };
  process.on('SIGHUP', hup); process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
  server.on('close', () => { process.off('SIGHUP', hup); process.off('SIGTERM', shutdown); process.off('SIGINT', shutdown); });
  return { server, shutdown };
}

export async function main(argv, options = {}) {
  const [action, id] = argv;
  if (action === '--serve') return supervise(id, options);
  const value = action === 'status' ? await status(options) : await control(action, options);
  const plain = argv.includes('--text');
  process.stdout.write(plain ? `${value.state}: ${value.detail}\n` : JSON.stringify(value) + '\n');
  if (plain && ['Failed', 'Unknown', 'Unsupported'].includes(value.state)) process.exitCode = 1;
  return value;
}
if (process.argv[1] && resolve(process.argv[1]) === SELF) {
  main(process.argv.slice(2)).catch(e => { process.stderr.write(`keep-awake: ${errorText(e)}\n`); process.exitCode = 1; });
}
