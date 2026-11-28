// No matched source text or identifiers appear in diagnostics.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, sha256 } from './extract.mjs';
import { json } from './library.mjs';
const words = s => String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
export function shingles(s) {
  const tokens = words(s), result = new Set();
  for (let i=0;i+12<=tokens.length;i++) result.add(sha256(tokens.slice(i,i+12).join(' ')));
  return result;
}
export function scanPayload(publicText, sourceTexts, identifiers = []) {
  const publicShingles = shingles(publicText); let shingle_hits = 0;
  for (const source of sourceTexts) for (const hash of shingles(source)) if (publicShingles.has(hash)) shingle_hits++;
  const normalized = words(publicText).join(' ');
  const identifier_hits = [...new Set(identifiers.filter(Boolean).map(x => words(x).join(' ')).filter(x => x.length >= 8))]
    .filter(x => (' ' + normalized + ' ').includes(' ' + x + ' ')).length;
  return {shingle_hits,identifier_hits,passed:shingle_hits === 0 && identifier_hits === 0};
}
export function privacyCheck(root, publicTexts) {
  if(existsSync(safePath(root,'final-sub/input-freeze.json'))) {
    const manifest=json(root,'final-sub/manifest.json');
    return scanPayload(publicTexts.join('\n'),manifest.sources.map(s=>json(root,s.final_replacement?'final-sub/input.json':`${s.frozen?'g2':'s2sub'}/inputs/${s.source_id}/input.json`).extracted),json(root,'final-sub/identifiers.json'));
  }
  if(existsSync(safePath(root,'s2sub/input-freeze.json'))) {
    const manifest=json(root,'s2sub/manifest.json');
    return scanPayload(publicTexts.join('\n'),manifest.sources.map(s=>json(root,`${s.frozen?'g2':'s2sub'}/inputs/${s.source_id}/input.json`).extracted),json(root,'s2sub/identifiers.json'));
  }
  if(existsSync(safePath(root,'g2/input-freeze.json'))) {
    const manifest=json(root,'g2/manifest.json');
    return scanPayload(publicTexts.join('\n'),manifest.sources.map(s=>json(root,`g2/inputs/${s.source_id}/input.json`).extracted),json(root,'g2/privacy-identifiers.json'));
  }
  if(existsSync(safePath(root,'preflight-freeze.json'))) {
    const manifest=json(root,'input-manifest.json');
    const sources=manifest.sources.flatMap(s=>Object.values(json(root,s.inventory_path).locations).flat());
    return scanPayload(publicTexts.join('\n'),sources,json(root,'privacy-identifiers.json'));
  }
  const manifest = json(root,'manifest.json');
  const sources = manifest.sources.map(s => readPrivate(root,s.converted_path).toString());
  const cards = json(root,'input-map/index.json');
  const identifiers = [...manifest.sources.flatMap(s => {
    const filename = basename(s.supplied_original_path);
    return [s.book,s.supplied_original_path,filename,filename.slice(0,filename.length-extname(filename).length)];
  }),...cards.flatMap(c => [c.code,c.title,...(c.citations ?? []).flatMap(x => [x.book,x.file])])];
  return scanPayload(publicTexts.join('\n'), sources, identifiers);
}
export function stagedAdditions(cwd) {
  const diff = execFileSync('git',['diff','--cached','--no-ext-diff','--unified=0','--no-color'],{cwd,encoding:'utf8',maxBuffer:20*1024*1024});
  return diff.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1)).join('\n');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2), i=args.indexOf('--private');
    if(i<0 || !args[i+1] || !args.includes('--staged')) throw new Error('arguments');
    const result=privacyCheck(args[i+1],[stagedAdditions(process.cwd())]);
    console.log(canonical(result)); if(!result.passed) process.exitCode=1;
  } catch { console.error('privacy verification failed without exporting private details'); process.exitCode=1; }
}
