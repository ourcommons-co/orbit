// Build the replaceable deck mark with macOS tools; no installed app or user settings are changed.
import { mkdtempSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = fileURLToPath(new URL('../assets/', import.meta.url));

/** Return set or skip:<reason>. Failed conversions throw and leave any existing output intact. */
export function buildIcon({ source = join(assets, 'mark.svg'), output = join(assets, 'mark.icns'),
  platform = process.platform, env = process.env } = {}) {
  if (platform !== 'darwin') return 'skip:not macOS';
  for (const tool of ['sips', 'iconutil']) {
    if (spawnSync('/bin/sh', ['-c', 'command -v "$1"', 'orbit-icon', tool], { env }).status !== 0)
      return `skip:${tool} not found`;
  }
  const work = mkdtempSync(join(dirname(output), '.orbit-icon-'));
  const run = (tool, args) => {
    const result = spawnSync(tool, args, { env, encoding: 'utf8' });
    if (result.error || result.status !== 0)
      throw new Error(`${tool} failed: ${result.error?.message || result.stderr.trim() || `exit ${result.status}`}`);
  };
  try {
    const iconset = join(work, 'mark.iconset'); mkdirSync(iconset);
    for (const size of [16, 32, 128, 256, 512]) for (const scale of [1, 2]) {
      const pixels = String(size * scale);
      run('sips', ['-s', 'format', 'png', '-z', pixels, pixels, source, '--out',
        join(iconset, `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`)]);
    }
    const icon = join(work, 'mark.icns');
    run('iconutil', ['--convert', 'icns', '--output', icon, iconset]);
    renameSync(icon, output);
    return 'set';
  } finally { rmSync(work, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(buildIcon()); }
  catch (error) { console.error(`orbit icon: ${error.message}`); process.exitCode = 1; }
}
