// lib/proxy-fetch.mjs (BF-MVXIJKLGUCDF): which proxy a URL is asked through, and the tunnelled request itself, run
// in a child whose host names never resolve against an origin behind tests/helpers/fake-proxy.mjs. The callers'
// own cases are tests/design-map-jev-proxy.test.mjs, tests/plan-limits.test.mjs and tests/jev-client.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proxyFetch, proxyFor } from '../lib/proxy-fetch.mjs';
import { PROXY_PASSWORD, PROXY_USER, basic, proxyWorld, runNode } from './helpers/fake-proxy.mjs';

const URL_ = 'https://api.fixture.example/v1/thing';
const PROXY = 'http://user:secret@127.0.0.1:8080';

test('proxyFor: the variable read, lower case first, then ALL_PROXY; only an http proxy for an https URL', () => {
  const href = env => proxyFor(URL_, env)?.href ?? null;
  assert.equal(href({}), null);
  assert.equal(href({ HTTPS_PROXY: PROXY }), `${PROXY}/`);
  assert.equal(href({ https_proxy: 'http://lower:1', HTTPS_PROXY: PROXY, ALL_PROXY: 'http://all:1' }), 'http://lower:1/');
  assert.equal(href({ HTTPS_PROXY: '  ', all_proxy: 'http://all:1' }), 'http://all:1/');
  assert.equal(href({ HTTPS_PROXY: '127.0.0.1:3128' }), 'http://127.0.0.1:3128/');   // no scheme reads as http
  assert.equal(href({ HTTP_PROXY: PROXY }), null);                                    // the variable for http URLs
  // A proxy this transport cannot speak, or a value that is no URL, leaves the request on Node's fetch as before.
  for (const value of ['socks5h://127.0.0.1:1080', 'https://tls-proxy.example:443', 'http://']) assert.equal(href({ HTTPS_PROXY: value }), null, value);
  assert.equal(proxyFor('http://plain.example/', { HTTPS_PROXY: PROXY, ALL_PROXY: PROXY }), null);
  assert.equal(proxyFor('not a url', { HTTPS_PROXY: PROXY }), null);
});

test('proxyFor: NO_PROXY names a host, a domain, a port, an address, a range or everything', () => {
  const direct = (noProxy, url = URL_) => proxyFor(url, { HTTPS_PROXY: PROXY, NO_PROXY: noProxy }) === null;
  for (const list of ['*', 'api.fixture.example', 'API.Fixture.Example', 'fixture.example', '.fixture.example', '*.fixture.example', 'example',
    'other.test, api.fixture.example', 'other.test api.fixture.example', 'api.fixture.example:443']) assert.ok(direct(list), list);
  for (const list of ['', 'ixture.example', 'api.fixture.example.evil.test', 'www.api.fixture.example', 'api.fixture.example:8443', 'localhost,127.0.0.1,::1,10.0.0.0/8'])
    assert.ok(!direct(list), list);
  assert.ok(direct('api.fixture.example:8443', 'https://api.fixture.example:8443/'));
  assert.ok(direct('127.0.0.1', 'https://127.0.0.1:9/'));
  assert.ok(direct('::1', 'https://[::1]:9/'));
  assert.ok(direct('10.0.0.0/8', 'https://10.20.30.40/'));
  assert.ok(!direct('10.0.0.0/8', 'https://11.0.0.1/'));
  assert.ok(direct('192.168.0.0/16', 'https://192.168.255.1/'));
  assert.ok(!direct('10.0.0.0/8', 'https://ten.example/'));                          // a range names addresses, never a host name
  assert.equal(proxyFor(URL_, { HTTPS_PROXY: PROXY, no_proxy: 'api.fixture.example', NO_PROXY: 'other.test' }), null);   // lower case first
});

test('a fetch put in Node\'s place after load stays the transport, whatever the proxy variables say', async t => {
  const real = globalThis.fetch, calls = [];
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (...args) => { calls.push(args); return new Response('stub'); };
  const init = { method: 'POST' };
  assert.equal(await (await proxyFetch(URL_, init, { env: { HTTPS_PROXY: 'http://127.0.0.1:9' } })).text(), 'stub');
  assert.deepEqual(calls, [[URL_, init]]);
});

// One request from the child: its outcome as JSON, a rejection as { error: name, message }.
const REQUEST = `
  import { proxyFetch } from ${JSON.stringify(new URL('../lib/proxy-fetch.mjs', import.meta.url).href)};
  const { url, init = {}, timeout } = JSON.parse(process.env.FIXTURE_REQUEST);
  try {
    const res = await proxyFetch(url, { ...init, ...(timeout === undefined ? {} : { signal: timeout === 0 ? AbortSignal.abort() : AbortSignal.timeout(timeout) }) });
    process.stdout.write(JSON.stringify({ status: res.status, ok: res.ok, retryAfter: res.headers.get('retry-after'), text: await res.text() }));
  } catch (error) { process.stdout.write(JSON.stringify({ error: error.name, message: error.message })); }
`;
const HOST = 'api.fixture.example';
const world = (t, hosts = [HOST]) => proxyWorld(t, { hosts, respond: ({ url, method, body }) => ({
  '/v1/thing': { headers: { 'retry-after': '7' }, body: `${method} ${body}` },
  '/moved': { status: 302, headers: { location: 'https://elsewhere.example/' } },
  '/empty': { status: 204 },
  '/busy': { status: 429, headers: { 'retry-after': '2' }, body: 'slow down' },
  '/hang': new Promise(() => {}),
})[url] });
async function request(w, req, proxyEnv = { HTTPS_PROXY: w.url }) {
  const r = await runNode(REQUEST, w.env({ FIXTURE_REQUEST: JSON.stringify(req), ...proxyEnv }));
  assert.equal(r.status, 0, r.stderr);
  for (const secret of [PROXY_PASSWORD, basic(PROXY_USER, PROXY_PASSWORD)]) assert.ok(!(r.stdout + r.stderr).includes(secret), 'the proxy credential was printed');
  return JSON.parse(r.stdout);
}

test('a tunnelled request carries its method, headers and body to the endpoint and returns the status, headers and body', async t => {
  const w = await world(t);
  assert.deepEqual(await request(w, { url: URL_, init: { method: 'POST', headers: { 'x-fixture': 'yes' }, body: 'payload' } }),
    { status: 200, ok: true, retryAfter: '7', text: 'POST payload' });
  assert.deepEqual(w.connects.map(c => [c.target, c.auth]), [[`${HOST}:443`, basic(PROXY_USER, PROXY_PASSWORD)]]);
  assert.equal(w.requests[0].headers['x-fixture'], 'yes');
  assert.equal(w.requests[0].headers['proxy-authorization'], undefined);   // the proxy's credential stops at the proxy
  assert.deepEqual(await request(w, { url: `https://${HOST}/busy` }), { status: 429, ok: false, retryAfter: '2', text: 'slow down' });
  assert.deepEqual(await request(w, { url: `https://${HOST}/empty` }), { status: 204, ok: true, retryAfter: null, text: '' });
});

test('no redirect is followed: redirect error rejects it, otherwise the 3xx is the response', async t => {
  const w = await world(t);
  assert.deepEqual(await request(w, { url: `https://${HOST}/moved`, init: { redirect: 'error' } }),
    { error: 'TypeError', message: 'fetch failed through the proxy: unexpected redirect' });
  assert.equal((await request(w, { url: `https://${HOST}/moved` })).status, 302);
  assert.deepEqual(w.requests.map(q => q.host), [HOST, HOST]);
});

test('an endpoint whose certificate names another host is refused: the tunnel does not weaken TLS', async t => {
  const w = await world(t, ['another.example']);
  const out = await request(w, { url: URL_ });
  assert.deepEqual(out, { error: 'TypeError', message: 'fetch failed through the proxy: the request failed (ERR_TLS_CERT_ALTNAME_INVALID)' });
  assert.equal(w.requests.length, 0);
});

test('an abort ends the request: before it starts nothing is sent, and an endpoint that never answers times out', async t => {
  const w = await world(t);
  assert.equal((await request(w, { url: URL_, timeout: 0 })).error, 'AbortError');
  assert.equal(w.connects.length, 0);
  assert.equal((await request(w, { url: `https://${HOST}/hang`, timeout: 300 })).error, 'TimeoutError');
  assert.equal(w.requests.length, 1);
});

test('a proxy that is not there, or refuses, is an error naming a code or status and no credential', async t => {
  const w = await world(t);
  assert.deepEqual(await request(w, { url: URL_ }, { HTTPS_PROXY: `http://${PROXY_USER}:${PROXY_PASSWORD}@127.0.0.1:9` }),
    { error: 'TypeError', message: 'fetch failed through the proxy: the proxy could not be reached (ECONNREFUSED)' });
  assert.deepEqual(await request(w, { url: URL_ }, { HTTPS_PROXY: w.urlWith('wrong-fixture-password') }),
    { error: 'TypeError', message: 'fetch failed through the proxy: the proxy refused the tunnel (407)' });
  assert.deepEqual(await request(w, { url: URL_, init: { body: { not: 'bytes' } } }),
    { error: 'TypeError', message: 'fetch through the proxy: the body must be a string or bytes' });
  assert.equal(w.requests.length, 0);
});
