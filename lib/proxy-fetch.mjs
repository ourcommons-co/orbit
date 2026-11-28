// fetch for Orbit's own HTTPS requests, honouring the proxy variables (BF-MVXIJKLGUCDF). Node's fetch ignores
// HTTPS_PROXY unless the process was started with NODE_USE_ENV_PROXY=1, which no Orbit launcher sets and Node 22
// cannot switch on once running; so in a session whose only egress is a proxy (a seedling's Claude sandbox) a
// request resolved its host directly and failed. proxyFetch asks through the proxy when one applies to the URL:
// a CONNECT tunnel to the proxy, then TLS to the endpoint inside it, verified against the endpoint's name as
// ever. The proxy sees the endpoint's host and port and its own credential, never the request. With no proxy for
// the URL it is Node's fetch, unchanged.
//
// Kept small on purpose. An https URL given as a string or URL only; a string or byte body; no redirect is
// followed (redirect: 'error' rejects one, otherwise the 3xx is the response); the body is read whole. A proxy
// this cannot speak (socks, a TLS proxy) or a value that is no URL leaves the request on Node's fetch, as before.
// An error names a status or an error code, never the proxy's URL, which carries its credential.
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

const nodeFetch = globalThis.fetch;
const first = (env, names) => names.map(n => env[n]).find(v => typeof v === 'string' && v.trim())?.trim() ?? null;
const v4 = ip => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
const bare = host => host.replace(/^\[|\]$/g, '').toLowerCase();

/** Does a NO_PROXY list name this URL? `*`, a host or domain (suffix match, a leading dot or `*.` allowed), host:port, an IP, an IPv4 CIDR. */
function bypassed(url, list) {
  if (!list) return false;
  const host = bare(url.hostname), port = url.port || '443';
  return list.split(/[\s,]+/).filter(Boolean).some(raw => {
    const entry = bare(raw);
    if (entry === '*') return true;
    if (isIP(entry)) return entry === host;
    const cidr = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(entry);
    if (cidr) return isIP(host) === 4 && Number(cidr[2]) <= 32 && Math.floor(v4(host) / 2 ** (32 - cidr[2])) === Math.floor(v4(cidr[1]) / 2 ** (32 - cidr[2]));
    const [, name, entryPort] = entry.match(/^(.*?)(?::(\d+))?$/);
    const domain = name.replace(/^\*?\./, '');
    return domain !== '' && (!entryPort || entryPort === port) && (host === domain || host.endsWith(`.${domain}`));
  });
}

/** The http proxy to ask this URL through, as a URL, or null: lower-case names first, then ALL_PROXY, as curl reads them. */
export function proxyFor(target, env = process.env) {
  let url, proxy;
  try { url = new URL(target); } catch { return null; }
  const named = first(env, ['https_proxy', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']);
  if (url.protocol !== 'https:' || !named || bypassed(url, first(env, ['no_proxy', 'NO_PROXY']))) return null;
  try { proxy = new URL(named.includes('://') ? named : `http://${named}`); } catch { return null; }
  return proxy.protocol === 'http:' && proxy.hostname ? proxy : null;
}

function tunnelled(url, { method = 'GET', headers = {}, body = null, signal = null, redirect = 'follow' }, proxy) {
  return new Promise((resolve, reject) => {
    if (body !== null && body !== undefined && typeof body !== 'string' && !(body instanceof Uint8Array)) throw new TypeError('fetch through the proxy: the body must be a string or bytes');
    signal?.throwIfAborted();
    const target = `${url.hostname}:${url.port || 443}`;
    const credential = proxy.username || proxy.password
      ? { 'proxy-authorization': `Basic ${Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')}` } : {};
    let live = httpRequest({ host: bare(proxy.hostname), port: proxy.port || 80, method: 'CONNECT', path: target, headers: { host: target, ...credential }, agent: false });
    const settle = (finish, value) => { signal?.removeEventListener('abort', aborted); live.destroy(); finish(value); };
    const fail = what => settle(reject, new TypeError(`fetch failed through the proxy: ${what}`));
    const aborted = () => settle(reject, signal.reason);
    signal?.addEventListener('abort', aborted, { once: true });
    live.on('error', e => fail(`the proxy could not be reached (${e.code ?? 'error'})`));
    live.once('connect', (answer, socket) => {
      if (answer.statusCode !== 200) { socket.destroy(); return fail(`the proxy refused the tunnel (${answer.statusCode})`); }
      // https.request hands `socket` to tls.connect, which starts TLS on the tunnel and checks the endpoint's name.
      live = httpsRequest(url, { method, headers: headers instanceof Headers ? Object.fromEntries(headers) : headers, agent: false, socket });
      live.on('error', e => fail(`the request failed (${e.code ?? 'error'})`));
      live.once('response', res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error', e => fail(`the response failed (${e.code ?? 'error'})`));
        res.once('end', () => {
          const status = res.statusCode;
          if (redirect === 'error' && status >= 300 && status < 400) return fail('unexpected redirect');
          const responseHeaders = new Headers();
          for (let i = 0; i < res.rawHeaders.length; i += 2) responseHeaders.append(res.rawHeaders[i], res.rawHeaders[i + 1]);
          try { settle(resolve, new Response([204, 205, 304].includes(status) ? null : Buffer.concat(chunks), { status, headers: responseHeaders })); }
          catch { fail(`unusable response (${status})`); }
        });
      });
      live.end(body ?? undefined);
    });
    live.end();
  });
}

/**
 * fetch(input, init), through the proxy the environment names for the URL when there is one. A fetch a caller or a
 * test has put in Node's place since this module loaded stays the transport: it is asked instead, proxy or not.
 */
export function proxyFetch(input, init = {}, { env = process.env } = {}) {
  const proxy = globalThis.fetch === nodeFetch && (typeof input === 'string' || input instanceof URL) ? proxyFor(input, env) : null;
  return proxy ? tunnelled(new URL(input), init ?? {}, proxy) : globalThis.fetch(input, init);
}
