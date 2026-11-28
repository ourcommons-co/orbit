// Canonical units are complete native blocks; source spans never use metadata.
import { canonical, sha256 } from './extract.mjs';
export const SECTION_RULE = Object.freeze({ version: 'canonical-sections/G2', minimum: 300, maximum: 3000,
  split: 'existing heading subtrees only; source order; whole blocks',
  merge: 'consecutive subtrees within parent and chapter; largest fitting group',
  exceptions: ['atomic-oversize', 'no-subheading', 'tiny-no-merge'] });
export function sectionCandidates(input) {
  const roots = [], stack = [];
  for (const [i, u] of input.units.entries()) {
    if (!stack.length || stack[0].chapter !== u.chapter_id) {
      stack.length = 0;
      const root = { start: i, end: i, level: 0, title: u.chapter_id, chapter: u.chapter_id, children: [], parent: null };
      roots.push(root); stack.push(root);
    }
    if (u.type === 'heading') {
      while (stack.length > 1 && stack.at(-1).level >= u.level) stack.pop();
      const parent = stack.at(-1), node = { start: i, end: i, level: u.level, title: u.title, chapter: u.chapter_id,
        children: [], parent: parent.start + ':' + parent.level };
      parent.children.push(node); stack.push(node);
    }
    for (const node of stack) node.end = i + 1;
  }
  return roots;
}
export const renderUnits = units => units.map(u => u.body).join('\n\n');
export function segment(input, counts, sourceId) {
  const roots = sectionCandidates(input), groups = [];
  const size = (a,b,path=[]) => counts(a,b,path);
  const emit = (a,b,chapter,path,reason=null) => {
    if (a === b || !input.units.slice(a,b).some(u=>/\S/u.test(u.body))) return;
    const tokens = size(a,b,path);
    if (!Number.isSafeInteger(tokens)) throw new Error('missing frozen token count');
    const exception = tokens < 300 ? 'tiny-no-merge' : tokens > 3000 ? reason : null;
    if (tokens > 3000 && !['no-subheading','atomic-oversize'].includes(exception)) throw new Error('illegal size exception');
    groups.push({ start:a, end:b, chapter, heading_path:path, token_count:tokens,
      size_exception: exception ? { type:exception, measured:tokens, start:a, end:b,
        reason: exception==='tiny-no-merge'?'immediate parent cannot absorb within limit':'no legal subheading split in retained unit range' } : null });
  };
  function walk(node, path) {
    const next = node.level ? [...path,node.title] : path;
    if (size(node.start,node.end,next)<=3000 || !node.children.length) {
      emit(node.start,node.end,node.chapter,next,node.end-node.start===1?'atomic-oversize':'no-subheading'); return;
    }
    const first=node.children[0].start;
    let start=node.start, end=first;
    for (const child of node.children) {
      if (size(start,child.end,next)<=3000) {end=child.end;continue;}
      if (end>start) emit(start,end,node.chapter,next,'no-subheading');
      if (size(child.start,child.end,[...next,child.title])>3000) {walk(child,next);start=child.end;end=start;}
      else {start=child.start;end=child.end;}
    }
    if(end>start) emit(start,end,node.chapter,next,'no-subheading');
  }
  for(const root of roots) walk(root,[]);
  const ids=new Map();
  return groups.map(g=>{
    const n=(ids.get(g.chapter)??0)+1;ids.set(g.chapter,n);
    const units=input.units.slice(g.start,g.end), body=renderUnits(units);
    const heading=units.find(u=>u.type==='heading');
    const path=g.heading_path.length?g.heading_path:[heading?.title??g.chapter];
    const section_id=`${sourceId}/${g.chapter}/s${String(n).padStart(2,'0')}`;
    return {...g,section_id,source_id:sourceId,heading_path:path,body,
      payload:`${sourceId} › ${path.join(' › ')}\n${body}`, body_sha256:sha256(body),
      source_spans:units.map(u=>({start:u.start,end:u.end,text:u.raw,locator:u.locator})),
      aliases:units.filter(u=>u.type==='heading').map(u=>({title:u.title,locator:u.locator,heading_id:u.heading_id})),
      eligible:!units.some(u=>u.figures?.some(f=>!f.alt)), exclusion_reason:units.some(u=>u.figures?.some(f=>!f.alt))?'figure-needs-review':null,
      blocks:units.filter(u=>['code','table'].includes(u.type)).map(u=>({id:sha256(canonical(u.locator)),type:u.type,payload:u.raw,cells:u.cells,complete:true,ambiguity:u.ambiguity}))};
  });
}
// WordPiece is additive across the blank-line boundaries between complete units.
// The pipeline checks final payload counts again and refuses any mismatch.
export function countRequests(input, sourceId) {
  const paths=new Map();
  const header=(a,b,path)=>`${sourceId} › ${(path.length?path:[input.units.slice(a,b).find(u=>u.type==='heading')?.title??input.units[a].chapter_id]).join(' › ')}\n`;
  function walk(n,path) {
    const p=n.level?[...path,n.title]:path;
    paths.set(canonical(p),p);
    for(const c of n.children)walk(c,p);
  }
  sectionCandidates(input).forEach(n=>walk(n,[]));
  // Include all fallback headers (split prefixes may have no native heading).
  const headers=new Set([...paths.values()].filter(p=>p.length).map(p=>`${sourceId} › ${p.join(' › ')}\n`));
  for(const u of input.units)headers.add(`${sourceId} › ${u.title??u.chapter_id}\n`);
  const texts=[...input.units.map(u=>u.body),...headers];
  return {texts, bind(values) {
    const prefix=[0];for(let i=0;i<input.units.length;i++)prefix.push(prefix.at(-1)+values[i]);
    const h=new Map([...headers].map((s,i)=>[s,values[input.units.length+i]]));
    return (a,b,path)=>{const n=h.get(header(a,b,path));if(n===undefined)throw new Error('missing header count');return prefix[b]-prefix[a]+n;};
  }};
}
