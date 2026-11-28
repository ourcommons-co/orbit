// MCP-only provider policy. The manifest is explicit operator trust, never map metadata
// or project command configuration. OS confinement applies before Python imports run.
import { readFileSync, readlinkSync, realpathSync, statSync, mkdtempSync, rmSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const adapters={embed:fileURLToPath(new URL('./design_map_embed.py',import.meta.url)),
  rerank:fileURLToPath(new URL('./design_map_rerank.py',import.meta.url))};
const contains=(parent,path)=>path===parent||path.startsWith(parent+'/');
const absolute=p=>typeof p==='string'&&isAbsolute(p)&&!/[\0\r\n]/.test(p)&&resolve(p)===p;
const modelId=s=>typeof s==='string'&&/^[\w-]+\/[\w.-]+$/.test(s)&&!s.split('/').some(p=>p==='.'||p==='..');

export function selectConfinedModel(saved,policy) {
  if(policy?.version!==1||!absolute(policy.python)||!Array.isArray(policy.readOnly)||!policy.readOnly.every(absolute))throw new Error('invalid confined runtime manifest');
  if(!modelId(saved?.model)||!Object.hasOwn(policy.models??{},saved.model))throw new Error('embedding model is not registered in confined runtime');
  const model=policy.models[saved.model];
  if(!absolute(model?.path))throw new Error('confined model requires an absolute prepared asset path');
  if(!/^[a-f0-9]{64}$/.test(model.commandHash??'')||saved.command_hash!==model.commandHash)throw new Error('embedding provider differs from confined runtime');
  for(const [cache,key] of [['query_prefix','queryPrefix'],['passage_prefix','passagePrefix']]) {
    if(typeof (model[key]??'')!=='string'||(model[key]??'').includes('\0')||(saved[cache]??'')!==(model[key]??''))throw new Error('embedding prefix differs from confined runtime');
  }
  return {model:model.path,queryPrefix:model.queryPrefix??'',passagePrefix:model.passagePrefix??''};
}

// Reranking has no generated index identity: its entire selection is operator-owned.
export function selectConfinedReranker(policy) {
  if(policy?.version!==1||!absolute(policy.python)||!Array.isArray(policy.readOnly)||!policy.readOnly.every(absolute))throw new Error('invalid confined runtime manifest');
  const selected=policy.rerank;
  if(!selected||!modelId(selected.model)||!absolute(selected.path)||
    Object.keys(selected).some(key=>!['model','path','k'].includes(key)))throw new Error('missing or invalid confined reranker assets');
  const k=selected.k??50;
  if(!Number.isSafeInteger(k)||k<1)throw new Error('confined reranker k must be a positive integer');
  return {model:selected.path,k,policy};
}

export const runtimeManifestPath = (env=process.env) => env.ORBIT_DESIGN_MAP_RUNTIME ?? join(env.HOME ?? homedir(), '.orbit', 'design-map', 'runtime.json');

export function readRuntimePolicy(env=process.env,mapDir) {
  const path=runtimeManifestPath(env);
  if(!absolute(path))throw new Error('no confined runtime manifest (ORBIT_DESIGN_MAP_RUNTIME)');
  const manifest=realpathSync(path);
  const location=join(realpathSync(dirname(path)),basename(path));
  if(mapDir&&[manifest,location].some(path=>contains(realpathSync(mapDir),path)))throw new Error('runtime manifest must be outside generated map data');
  return JSON.parse(readFileSync(manifest,'utf8'));
}
export function confinedSettings(saved,env=process.env,mapDir) {
  const policy=readRuntimePolicy(env,mapDir);
  return {...selectConfinedModel(saved,policy),policy};
}

// Linux seccomp: reject socket creation (including Unix sockets), io_uring (which
// could bypass syscall filtering), and x32/foreign ABIs. Bwrap supplies all other
// namespaces and drops capabilities. Filter is loaded by bwrap before exec.
function socketFilter(arch) {
  const architectures={x64:{audit:0xc000003e,deny:[41,53,425]},arm64:{audit:0xc00000b7,deny:[198,199,425]}};
  const spec=architectures[arch];if(!spec)throw new Error('unsupported confined encoder architecture');
  const instructions=[[0x20,0,0,4],[0x15,1,0,spec.audit],[0x06,0,0,0x80000000],[0x20,0,0,0],
    [0x45,0,1,0x40000000],[0x06,0,0,0x80000000]];
  for(const syscall of spec.deny)instructions.push([0x15,0,1,syscall],[0x06,0,0,0x00050001]); // EPERM
  instructions.push([0x06,0,0,0x7fff0000]);
  const bytes=Buffer.alloc(instructions.length*8);
  instructions.forEach(([code,jt,jf,k],i)=>{bytes.writeUInt16LE(code,i*8);bytes[i*8+2]=jt;bytes[i*8+3]=jf;bytes.writeUInt32LE(k,i*8+4);});
  return bytes;
}

// Record intermediate symlink paths for metadata lookup without granting their
// containing directories as readable trees (e.g. a venv's Python launcher).
function lookupPaths(path) {
  const paths=[path];let current=path;
  for(let hops=0;hops<40;hops++) {
    const parts=current.split('/').filter(Boolean);let changed=false;
    for(let i=0;i<parts.length;i++) {
      const prefix='/'+parts.slice(0,i+1).join('/');
      let target;try {target=readlinkSync(prefix);}catch {continue;}
      paths.push(prefix);current=resolve(dirname(prefix),target,...parts.slice(i+1));paths.push(current);changed=true;break;
    }
    if(!changed)return paths;
  }
  throw new Error('runtime asset symlink loop');
}

export function prepareConfinedLaunch({policy,model},mapDir,{platform=process.platform,arch=process.arch,kind='embed'}={}) {
  if(!Object.hasOwn(adapters,kind))throw new Error('unknown confined adapter kind');
  const adapter=adapters[kind];
  if(!['darwin','linux'].includes(platform))throw new Error('confined encoder requires macOS Seatbelt or Linux Bubblewrap');
  const map=realpathSync(mapDir),python=policy.python;
  // Preserve every file alias in the launcher's chain: a venv tree can restore
  // python -> python3 -> /usr/bin/python3 -> python3.x over an earlier file mount.
  // Directory prefixes are lookup metadata only, never inferred runtime grants.
  const launchers=lookupPaths(python).filter(path=>statSync(path).isFile());
  const assets=[...launchers,realpathSync(python),...policy.readOnly,model,adapter];
  const roots=[...new Set(assets.map(p=>realpathSync(p)))];
  for(const root of roots)if(root==='/'||contains(root,map))throw new Error('runtime asset grant must not contain the map or filesystem root');
  const scratch=realpathSync(mkdtempSync(join(tmpdir(),'orbit-encoder-')));
  const cleanup=()=>rmSync(scratch,{recursive:true,force:true});
  let fd;
  try {
    const env={PATH:'/usr/bin:/bin',HOME:scratch,TMPDIR:scratch,TMP:scratch,TEMP:scratch,
      HF_HOME:scratch,XDG_CACHE_HOME:scratch,SENTENCE_TRANSFORMERS_HOME:scratch,
      HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',
      PYTHONDONTWRITEBYTECODE:'1',TOKENIZERS_PARALLELISM:'false',OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1',
      ORBIT_EMBED_STREAM:'1'};
    let executable,args;
    if(platform==='darwin') {
      executable='/usr/bin/sandbox-exec';
      const readRoots=[...new Set([...assets,...roots,'/System/Library','/usr/lib','/dev/null','/dev/random','/dev/urandom'])];
      const rule=p=>`(${statSync(p).isDirectory()?'subpath':'literal'} ${JSON.stringify(p)})`;
      const profile=['(version 1)','(deny default)','(import "dyld-support.sb")',
        '(allow process-exec process-fork)',
        // Explicitly deny other-process metadata: default denial alone does not
        // stop KERN_PROCARGS2. CoreFoundation needs its own process identity.
        '(deny process-info* (target others))',
        '(allow process-info* (target self))',
        '(allow sysctl-read (sysctl-name-prefix "hw.") (sysctl-name-prefix "machdep.cpu.") (sysctl-name "kern.osrelease" "kern.ostype" "kern.osversion" "kern.version" "kern.hostname"))',
        `(allow file-read* ${readRoots.map(rule).join(' ')})`,
        `(allow file-read-metadata ${readRoots.flatMap(lookupPaths).map(p=>`(literal ${JSON.stringify(p)}) (path-ancestors ${JSON.stringify(p)})`).join(' ')})`,
        `(allow file-read* file-write* (subpath ${JSON.stringify(scratch)}))`,
        '(allow file-write-data (literal "/dev/null"))'].join('\n');
      args=['-p',profile,python,'-I','-B',adapter];
    }else {
      executable='/usr/bin/bwrap';
      const filter=join(scratch,'socket-filter');writeFileSync(filter,socketFilter(arch));fd=openSync(filter,'r');
      args=['--die-with-parent','--new-session','--unshare-all','--cap-drop','ALL','--clearenv'];
      // Preserve configured aliases as well as canonical locations (venvs and
      // distribution /lib symlinks), all read-only. No host /proc or /dev mounts.
      // A later directory bind would hide an earlier launcher file bind. Preserve
      // exact aliases in the approved interpreter's chain, without granting their
      // containing directories (lookupPaths also includes directory symlinks).
      const interpreter=realpathSync(python);
      const aliases=lookupPaths(python).filter(path=>statSync(path).isFile()&&realpathSync(path)===interpreter);
      const grants=[...new Set([...assets,...roots,...aliases])];
      const directories=grants.filter(path=>statSync(path).isDirectory());
      // A granted directory already exposes its descendants, including symlinks.
      // Rebinding those paths could target a symlink, which Bubblewrap rejects.
      const mounts=grants.filter(path=>!directories.some(dir=>dir!==path&&contains(dir,path)))
        .sort((a,b)=>a.length-b.length||a.localeCompare(b));
      for(const path of mounts)args.push('--ro-bind',path,path);
      args.push('--proc','/proc','--dir','/dev');
      // ro-bind adds nodev; only the null sink needs a real device mount.
      // Python obtains randomness via getrandom, without exposing random devices.
      args.push('--dev-bind','/dev/null','/dev/null');
      // Freeze bwrap's otherwise writable root/ancestor directories; the nested
      // scratch bind stays writable because --remount-ro is nonrecursive.
      args.push('--bind',scratch,scratch,'--remount-ro','/','--chdir',scratch,'--seccomp','3');
      for(const [key,value] of Object.entries(env))args.push('--setenv',key,value);
      args.push('--',python,'-I','-B',adapter);
    }
    return {executable,args,cwd:scratch,env,stdio:fd===undefined?['pipe','pipe','pipe']:['pipe','pipe','pipe',fd],
      afterSpawn(){if(fd!==undefined){closeSync(fd);fd=undefined;}},cleanup};
  }catch(error){if(fd!==undefined)closeSync(fd);cleanup();throw error;}
}
