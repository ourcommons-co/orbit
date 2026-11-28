// Version 2 stores little-endian float32 rows beside the small JSON manifest.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { validateEmbeddings, validateVectors } from './design_map_embeddings.mjs';

const checksum = bytes => createHash('sha256').update(bytes).digest('hex');
const binaryFile = dir => join(dir,'index-vectors.f32');
function regular(file) {
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.isSymbolicLink())throw new Error('embedding vectors require a regular file (no symlink)');
  return stat;
}
export function writeEmbeddings(dir,saved) {
  const file=binaryFile(dir);
  try { regular(file); }catch(error) { if(error.code!=='ENOENT')throw error; }
  const rounded=saved.vectors.map(row=>Float32Array.from(row));
  validateVectors(rounded,saved.codes.length,saved.dimension);
  const bytes=Buffer.alloc(saved.codes.length*saved.dimension*4);
  let offset=0;
  for(const row of saved.vectors)for(const value of row) {
    if(!Number.isFinite(Math.fround(value)))throw new Error('embedding value exceeds float32 range');
    bytes.writeFloatLE(value,offset);offset+=4;
  }
  const {vectors,...metadata}=saved;
  // Publish data first: an interrupted pair is refused by length/checksum, never searched.
  writeAtomic(file,bytes);
  writeAtomic(join(dir,'index-embeddings.json'),JSON.stringify({...metadata,version:2,
    byte_length:bytes.length,checksum:checksum(bytes)})+'\n');
}
export function readEmbeddings(dir,saved,entries,hash,options={}) {
  for(const [key,option] of [['query_prefix','queryPrefix'],['passage_prefix','passagePrefix']]) {
    const prefix=saved?.[key]===undefined?'':saved[key];
    if(typeof prefix!=='string'||prefix.includes('\0')||prefix!==(options[option]??''))throw new Error('embedding prefix changed; run embed again');
  }
  if(saved?.version!==2) { validateEmbeddings(saved,entries,hash,options);return saved; }
  if(saved.hash!==hash)throw new Error('missing or stale embeddings');
  const length=saved.codes?.length*saved.dimension*4;
  if(!Number.isSafeInteger(length)||length<4||saved.byte_length!==length)throw new Error('embedding binary length mismatch');
  const file=binaryFile(dir);
  if(regular(file).size!==length)throw new Error('embedding binary length mismatch');
  const bytes=readFileSync(file);
  if(bytes.length!==length||checksum(bytes)!==saved.checksum)throw new Error('embedding binary checksum mismatch');
  const vectors=[];
  for(let i=0;i<saved.codes.length;i++) {
    const row=new Float32Array(saved.dimension);
    for(let j=0;j<row.length;j++)row[j]=bytes.readFloatLE((i*row.length+j)*4);
    vectors.push(row);
  }
  const loaded={...saved,version:1,vectors};
  validateEmbeddings(loaded,entries,hash,options);
  return loaded;
}
