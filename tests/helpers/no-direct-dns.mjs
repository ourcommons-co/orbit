// Preloaded (--import) into a test's child process: no host name resolves, as in a sandbox whose only egress is
// the proxy named in HTTPS_PROXY (BF-MVXIJKLGUCDF). A direct request to any named host fails with ENOTFOUND, the
// error a seedling's shell saw, so a test can never reach a real endpoint; an IP literal and localhost (the fake
// proxy's address) still connect.
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';
import { isIP } from 'node:net';

const lookup = dns.lookup;
dns.lookup = (host, options, callback) => {
  if (isIP(host) || host === 'localhost') return lookup(host, options, callback);
  const done = typeof options === 'function' ? options : callback;
  process.nextTick(done, Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND', syscall: 'getaddrinfo', hostname: host }));
};
syncBuiltinESMExports();
