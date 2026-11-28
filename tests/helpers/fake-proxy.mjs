// A proxy-only network for transport tests (BF-MVXIJKLGUCDF): what a seedling's Claude sandbox gives a command.
// proxyWorld starts a fake HTTP proxy that answers CONNECT (checking Proxy-Authorization) and tunnels every target
// to one local TLS origin standing in for the real endpoints, whose certificate (made here with openssl, valid two
// days, never committed) names those hosts. runNode runs a script in a child whose names never resolve
// (helpers/no-direct-dns.mjs) and that trusts the origin's certificate, so the only way to the origin is the proxy.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createProxy } from 'node:http';
import { createServer as createOrigin } from 'node:https';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ended, spawnExited } from './child-status.mjs';

const NO_DIRECT_DNS = join(import.meta.dirname, 'no-direct-dns.mjs');
export const PROXY_USER = 'seedling';
export const PROXY_PASSWORD = 'proxy-fixture-secret-0123456789';
export const basic = (user, password) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

function selfSigned(dir, hosts) {
  const config = join(dir, 'openssl.cnf'), key = join(dir, 'key.pem'), cert = join(dir, 'cert.pem');
  writeFileSync(config, ['[req]', 'distinguished_name=dn', 'x509_extensions=ext', 'prompt=no', '[dn]', 'CN=orbit fixture origin',
    '[ext]', `subjectAltName=${hosts.map(h => `DNS:${h}`).join(',')}`, 'basicConstraints=critical,CA:TRUE', ''].join('\n'));
  const r = spawnExited('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-config', config], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`openssl could not make the fixture certificate: ${ended(r)}`);
  return { key: readFileSync(key), cert: readFileSync(cert), caFile: cert };
}
const listen = server => new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(server.address().port)); });

/**
 * hosts: the names the origin answers for. respond(request) → { status, headers, body } for each origin request
 * (or a promise of one: a promise that never settles is an origin that never answers).
 * Returns the proxy's url (credentials included), what the proxy saw (connects: target, auth, headers; plain:
 * any non-CONNECT request) and what the origin saw (requests: host, method, url, headers, body).
 */
export async function proxyWorld(t, { hosts, respond }) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-proxy-'));
  const { key, cert, caFile } = selfSigned(dir, hosts);
  const connects = [], plain = [], requests = [];
  const origin = createOrigin({ key, cert }, (req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c)).on('end', () => {
      const seen = { host: req.headers.host, method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') };
      requests.push(seen);
      Promise.resolve(respond(seen)).then(({ status = 200, headers = {}, body = '' }) => res.writeHead(status, headers).end(body));
    });
  });
  const proxy = createProxy((req, res) => { plain.push({ method: req.method, url: req.url, headers: req.headers }); res.writeHead(400).end(); });
  const originPort = await listen(origin);
  proxy.on('connect', (req, socket, head) => {
    connects.push({ target: req.url, auth: req.headers['proxy-authorization'] ?? null, headers: req.headers });
    if (req.headers['proxy-authorization'] !== basic(PROXY_USER, PROXY_PASSWORD)) return socket.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
    const up = connect(originPort, '127.0.0.1', () => {
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      up.write(head); up.pipe(socket); socket.pipe(up);
    });
    up.on('error', () => socket.destroy()); socket.on('error', () => up.destroy());
  });
  const port = await listen(proxy);
  t.after(() => {
    for (const server of [proxy, origin]) { server.closeAllConnections(); server.close(); }
    rmSync(dir, { recursive: true, force: true });
  });
  const urlWith = (password = PROXY_PASSWORD, host = '127.0.0.1') => `http://${PROXY_USER}:${password}@${host}:${port}`;
  return { dir, caFile, connects, plain, requests, url: urlWith(), urlWith,
    /** A child's whole environment: no inherited proxy variable, a temporary HOME, the origin's certificate trusted. */
    env: (extra = {}) => ({ PATH: process.env.PATH, HOME: dir, NODE_EXTRA_CA_CERTS: caFile, ...extra }) };
}

/** Run an ES module script in a child that cannot resolve any host name; resolves { status, stdout, stderr }. */
export function runNode(script, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', NO_DIRECT_DNS, '--input-type=module', '-e', script], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', d => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', d => { stderr += d; });
    child.on('error', reject);
    child.on('close', (status, signal) => (status === null
      ? reject(new Error(`child ended without an exit status: ${ended({ status, signal, stderr })}`))
      : resolve({ status, stdout, stderr })));
  });
}
