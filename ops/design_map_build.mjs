// Build command routing is separate from local retrieval commands.
import { resolve, join } from 'node:path';
import { segmentProject, outsideRepository, projectOutput } from './design_map_project.mjs';
import { segmentRfcLibrary } from './design_map_rfc.mjs';
import { segmentLibrary } from './design_map_segment.mjs';
import { jsonWrite, loadSegments, runDistill, runDistillPasses, missingSegments } from './design_map_distill.mjs';
export function parseBuildArgs(argv,allowed) {
  const flags={},pos=[];
  for(let i=0;i<argv.length;i++) {
    const a=argv[i];if(!a.startsWith('--')){pos.push(a);continue;}
    if(Object.hasOwn(flags,a)&&allowed[a]!=='list'||!Object.hasOwn(allowed,a))throw new Error(`unknown or duplicate option: ${a}`);
    if(allowed[a]==='boolean')flags[a]=true;
    else { if(!argv[i+1]||argv[i+1].startsWith('--'))throw new Error(`missing value: ${a}`);if(allowed[a]==='list')(flags[a]??=[]).push(argv[++i]);else flags[a]=argv[++i]; }
  }
  return {flags,pos};
}
export function numeric(flags,key,fallback,{integer=false,min=0,max=Infinity}={}) {
  const value=flags[key]===undefined?fallback:Number(flags[key]);
  if(!Number.isFinite(value)||value<min||value>max||integer&&!Number.isSafeInteger(value))throw new Error(`invalid ${key}`);return value;
}
export const COMMON={'--sources':'value','--cap-usd':'value','--parallel':'value','--model':'value','--max-7d':'value','--claude':'value','--orbit':'value'};
export function buildOptions(flags) {
  return {raw:flags['--raw'],sources:flags['--sources'],cap:numeric(flags,'--cap-usd',60),parallel:numeric(flags,'--parallel',3,{integer:true,min:1,max:64}),
    model:flags['--model'],max7d:numeric(flags,'--max-7d',80,{max:100}),claude:flags['--claude'],orbit:flags['--orbit'],
    books:flags['--books']?.split(','),only:flags['--only']?.split(',')};
}
export async function buildMain(argv) {
  const cmd=argv[0];
  if(cmd==='segment') {
    const {flags,pos}=parseBuildArgs(argv.slice(1),{'--out':'value','--report':'boolean','--class':'value','--sources':'value','--prs':'value','--memory':'value'});
    if(pos.length!==1||!flags['--out'])throw new Error('segment needs <sources dir> --out <segments.json>');
    if(flags['--class']&&!['book','rfc','project'].includes(flags['--class']))throw new Error('unknown source class');
    if(flags['--class']==='project')outsideRepository(pos[0],flags['--out']);
    const data=flags['--class']==='project'?segmentProject(pos[0],{sources:flags['--sources'],prs:flags['--prs'],memory:flags['--memory']}):flags['--class']==='rfc'?segmentRfcLibrary(pos[0]):segmentLibrary(pos[0]);jsonWrite(resolve(flags['--out']),data);
    if(flags['--report'])for(const b of data.books)console.log(`${b.book}\t${b.code}\t${b.detector}\t${b.chapters} chapters\t${b.segments.length} segments`);
    console.log(`${data.books.length} books, ${data.books.reduce((n,b)=>n+b.segments.length,0)} segments`);return 0;
  }
  if(cmd==='merge') {
    const {flags,pos}=parseBuildArgs(argv.slice(1),{...COMMON,'--raw':'value','--out':'value','--domain':'value','--dry':'boolean','--strict':'boolean','--seed':'value','--held-out':'value','--segments':'value','--mixed-models':'boolean'});
    if(pos.length||!flags['--raw']||!flags['--out'])throw new Error('merge needs --raw <dir> --out <map dir>');
    const {runMerge}=await import('./design_map_merge.mjs');
    const options={...buildOptions(flags),cap:numeric(flags,'--cap-usd',15),raw:resolve(flags['--raw']),out:resolve(flags['--out']),domain:flags['--domain'],mixedModels:flags['--mixed-models'],dry:flags['--dry'],segments:flags['--segments'],seed:numeric(flags,'--seed',20261014,{integer:true,min:-Number.MAX_SAFE_INTEGER}),heldOut:numeric(flags,'--held-out',10,{max:100})};
    const result=await runMerge({...options,strict:flags['--strict']});if(!result.dry)console.log(JSON.stringify(result));return 0;
  }
  if(cmd==='pipeline') {
    const {flags,pos}=parseBuildArgs(argv.slice(1),{...COMMON,'--raw':'value','--out':'value','--distill-cap':'value','--merge-cap':'value','--skip-distill':'boolean','--distill-model':'value','--merge-model':'value','--mixed-models':'boolean'});
    if(pos.length!==1||!flags['--out'])throw new Error('pipeline needs <segments.json> --out <map dir>');
    const distillModel=flags['--distill-model']??flags['--model']??'sonnet',mergeModel=flags['--merge-model']??flags['--model']??'haiku';
    if(distillModel!==mergeModel&&!flags['--mixed-models'])throw new Error('pipeline stage models differ; pass --mixed-models explicitly');
    const out=resolve(flags['--out']),options={...buildOptions(flags),raw:resolve(flags['--raw']??join(out,'raw')),out},data=loadSegments(resolve(pos[0]),options.sources);
    if(data.books.some(b=>b.segments.some(s=>s.class==='project')))projectOutput(data.sources,out,options.raw);
    const distill=flags['--skip-distill']?{missing:missingSegments(data,options)}:await runDistillPasses(data,{...options,model:distillModel,cap:numeric(flags,'--distill-cap',46)});
    jsonWrite(join(out,'distill-missing.json'),distill.missing);
    if(distill.stop&&distill.stop!=='cap reached'){console.error(distill.stop);return 1;}
    const {runMerge}=await import('./design_map_merge.mjs'),merge=await runMerge({...options,model:mergeModel,mixedModels:flags['--mixed-models'],sources:data.sources,segments:resolve(pos[0]),cap:numeric(flags,'--merge-cap',14)});
    console.log(JSON.stringify({distill,merge}));return merge.stop&&merge.stop!=='cap reached'?1:0;
  }
  if(cmd==='shorten') {
    const {flags,pos}=parseBuildArgs(argv.slice(1),{...COMMON,'--raw':'value','--out':'value','--refused':'value','--segments':'value','--batch':'value'});
    if(pos.length||!flags['--raw']||!flags['--out']||!flags['--refused'])throw new Error('shorten needs --refused <merge-refused.json> --raw <dir> --out <new raw copy>');
    const {runShorten}=await import('./design_map_shorten.mjs');
    const result=await runShorten({...buildOptions(flags),out:flags['--out'],refused:flags['--refused'],segments:flags['--segments'],batch:numeric(flags,'--batch',24,{integer:true,min:1,max:100}),cap:numeric(flags,'--cap-usd',15)});
    console.log(JSON.stringify(result));return result.refused.length||result.stop?1:0;
  }
  const {flags,pos}=parseBuildArgs(argv.slice(1),{...COMMON,'--raw':'value','--books':'value','--only':'value','--class':'value','--prs':'value','--memory':'value'});
  if(flags['--class']==='lint') {
    if(pos.length!==1)throw new Error('distill --class lint needs <checkout>');
    if(Object.keys(flags).some(k=>!['--class',...Object.keys(COMMON)].includes(k))||flags['--sources'])throw new Error('lint intake writes only the checkout designMap.dir; raw/source overrides are not supported');
    const {distillLint}=await import('./design_map_lint.mjs');
    console.log(JSON.stringify(await distillLint(pos[0],{...buildOptions(flags),cap:numeric(flags,'--cap-usd',1)})));return 0;
  }
  if(pos.length!==1||!flags['--raw'])throw new Error('distill needs <segments.json> --raw <dir>');
  if(flags['--class']&&!['book','rfc','project'].includes(flags['--class']))throw new Error('unknown source class');
  const options=buildOptions(flags),data=flags['--class']==='project'?segmentProject(pos[0],{sources:options.sources,prs:flags['--prs'],memory:flags['--memory']}):flags['--class']==='rfc'?segmentRfcLibrary(options.sources??pos[0]):loadSegments(resolve(pos[0]),options.sources);
  if(flags['--class']==='project') {
    const manifest=join(resolve(options.raw),'..','segments.json');
    outsideRepository(pos[0],options.raw);outsideRepository(pos[0],manifest);jsonWrite(manifest,data);
  }
  const result=await runDistill(data,options);
  console.log(JSON.stringify(result));return result.stop&&result.stop!=='cap reached'?1:0;
}
