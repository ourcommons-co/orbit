// The registered experiment-relative length framing, not a hash of concatenated digests.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';

const fail = message => { throw new Error(`freeze: ${message}`); };
const sorted = paths => paths.sort((a,b) => Buffer.compare(Buffer.from(a),Buffer.from(b)));
function bytes(path) {
  if (!lstatSync(path).isFile() || realpathSync(path) !== path) fail(`requires a regular file without symlinks: ${path}`);
  return readFileSync(path);
}

/** file is the existing registration; its directory is the experiment root. */
export function registeredFreeze(file, set) {
  // Do not resolve away a symlink to the registration itself.
  const root = realpathSync(dirname(file)), path = join(root, file.split(sep).at(-1));
  let registration, record;
  try { registration=bytes(path); record=JSON.parse(registration); }
  catch (e) { fail(`cannot read registration: ${e.message}`); }
  if (record?.version !== 1 || record.algorithm !== 'sha256-length-framed-v1' || !/^[a-f0-9]{64}$/.test(record.sha256) || !Array.isArray(record.files) || !record.files.every(p => typeof p === 'string')) fail('expected version 1, algorithm sha256-length-framed-v1, sha256 and files');
  const subdir = relative(root,set);
  if (!subdir || subdir === '..' || subdir.startsWith('..'+sep) || isAbsolute(subdir)) fail('set must be beneath the experiment directory containing freeze.json');
  const source = join(root,'source-manifest.json');
  const verify = () => {
    try {
      if (!registration.equals(bytes(path))) fail('registration changed during eval');
      if (realpathSync(set) !== set) fail('set path changed during eval');
      const inputs = readdirSync(set).filter(name => name.endsWith('.md') || name.endsWith('.flaws.json') || name === 'eval-manifest.json');
      if (!inputs.includes('eval-manifest.json')) fail('eval-manifest.json is required');
      const files = sorted(['source-manifest.json',...inputs.map(name => relative(root,join(set,name)).split(sep).join('/'))]);
      if (JSON.stringify(files) !== JSON.stringify(record.files)) fail('registered files must exactly cover sorted notes, sidecars, eval manifest and source manifest');
      const hash = createHash('sha256');
      for (const name of files) {
        const nameBytes = Buffer.from(name,'utf8'), content = bytes(join(root,name));
        hash.update(`${nameBytes.length}:`).update(nameBytes).update(`${content.length}:`).update(content);
      }
      if (hash.digest('hex') !== record.sha256) fail('input hash differs from registered length-framed SHA-256');
    } catch (e) {
      if (e.message.startsWith('freeze:')) throw e;
      fail(e.message);
    }
  };
  verify();
  return {record,source,verify};
}
