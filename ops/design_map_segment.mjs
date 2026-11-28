// Deterministic segmentation of converted source books; source files are read-only.
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve, relative, sep } from 'node:path';
export const CODES = {
  "agentic-design-patterns": "ADP",
  "ai-agents-and-applications-with-langchain-langgraph-and-mcp": "AALM",
  "ai-engineering": "AIE",
  "application-security-program-handbook": "ASPH",
  "building-agentic-ai-systems": "BAAS",
  "building-applications-with-ai-agents": "BAAA",
  "building-reliable-ai-systems": "BRAS",
  "clean-architecture": "CA",
  "command-line-applications-in-go": "CLAG",
  "ddia": "DDIA",
  "designing-ai-interfaces": "DAI",
  "engineering-ai-systems": "EAIS",
  "establishing-sre-foundations": "ESF",
  "experimentation-for-engineers": "EFE",
  "fundamentals-of-devops-and-software-delivery": "FDSD",
  "grokking-system-design": "GSD",
  "head-first-design-patterns": "HFDP",
  "head-first-software-architecture": "HFSA",
  "java-concurrency-and-parallelism": "JCAP",
  "java-concurrency-in-practice": "JCIP",
  "knowledge-graphs-and-llms-in-action": "KGLA",
  "large-language-models-in-finance": "LLMF",
  "llm-engineers-handbook": "LEH",
  "model-driven-devops": "MDD",
  "modern-systems-analysis-and-design": "MSAD",
  "patterns-of-distributed-systems": "PODS",
  "philosophy-of-software-design": "POSD",
  "practical-llm-evaluation-for-production-systems": "PLEP",
  "pragmatic-programmer": "PP",
  "react-clean-architecture": "RCA",
  "refactoring-improving-the-design-of-existing-code": "REF",
  "release-it": "RI",
  "site-reliability-engineering": "SRE2",
  "software-architecture-hard-parts": "SAHP",
  "software-engineering-at-google": "SEAG",
  "spec-driven-ai-engineering": "SDAE",
  "system-design-interview": "SDI",
  "tidy-first": "TF",
  "transforming-data-annotation-with-ai-agents": "TDAA",
  "working-effectively-with-legacy-code": "WELC",
  // Batch 4 (2026-10-22) and the four books converted after the first build.
  "agentic-architectural-patterns": "AAPM",
  "agentic-graphrag": "AGR",
  "ai-assisted-coding": "AAC",
  "ai-assisted-programming-planning-coding-testing": "AAPT",
  "ai-assisted-programming-web-ml": "AAPW",
  "ai-and-software-testing": "AIST",
  "beyond-naive-rag": "BNR",
  "beyond-vibe-coding": "BVC",
  "building-ai-agents-rag-knowledge-graphs": "BAKG",
  "code-revealed": "CR",
  "modern-software-engineering-with-codex": "MSEC",
  "software-testing-with-generative-ai": "STGA",
  "ai-agent-engineers-guide": "AAEG",
  "unlocking-data-with-generative-ai-and-rag": "UDGR",
  "vector-databases-for-enterprise-ai": "VDEA",
  "open-knowledge-format": "OKF",
  "grokking-ai-algorithms": "GAA",
  "domain-specific-small-language-models": "DSSLM",
  "quantization-and-fast-inference": "QFI",
  "ux-for-ai": "UXAI"
};
const PRIORITY = [
  "philosophy-of-software-design",
  "patterns-of-distributed-systems",
  "release-it",
  "tidy-first",
  "ddia",
  "software-engineering-at-google",
  "software-architecture-hard-parts",
  "clean-architecture",
  "refactoring-improving-the-design-of-existing-code",
  "working-effectively-with-legacy-code",
  "pragmatic-programmer",
  "head-first-software-architecture",
  "head-first-design-patterns",
  "site-reliability-engineering",
  "establishing-sre-foundations",
  "fundamentals-of-devops-and-software-delivery",
  "system-design-interview",
  "grokking-system-design",
  "java-concurrency-in-practice",
  "java-concurrency-and-parallelism",
  "ai-engineering",
  "building-applications-with-ai-agents",
  "agentic-design-patterns",
  "building-agentic-ai-systems",
  "building-reliable-ai-systems",
  "practical-llm-evaluation-for-production-systems",
  "spec-driven-ai-engineering",
  "engineering-ai-systems",
  "llm-engineers-handbook",
  "designing-ai-interfaces",
  "ai-agents-and-applications-with-langchain-langgraph-and-mcp",
  "experimentation-for-engineers",
  "application-security-program-handbook",
  "model-driven-devops",
  "command-line-applications-in-go",
  "modern-systems-analysis-and-design",
  "react-clean-architecture",
  "knowledge-graphs-and-llms-in-action",
  "transforming-data-annotation-with-ai-agents",
  "large-language-models-in-finance",
  "beyond-naive-rag",
  "vector-databases-for-enterprise-ai",
  "unlocking-data-with-generative-ai-and-rag",
  "agentic-graphrag",
  "building-ai-agents-rag-knowledge-graphs",
  "open-knowledge-format",
  "agentic-architectural-patterns",
  "ai-agent-engineers-guide",
  "software-testing-with-generative-ai",
  "ai-and-software-testing",
  "beyond-vibe-coding",
  "ai-assisted-coding",
  "ai-assisted-programming-planning-coding-testing",
  "modern-software-engineering-with-codex",
  "code-revealed",
  "ai-assisted-programming-web-ml",
  "domain-specific-small-language-models",
  "quantization-and-fast-inference",
  "grokking-ai-algorithms",
  "ux-for-ai"
];
export const MAX_CHARS=60000, MIN_CHARS=8000;
const leaders=/(?:\. ){3,}|\.{4,}/;
const back=/^(?:#{1,6}\s*)?\**\s*(?:Index|Bibliography|Glossary|About the Authors?)\b/i;
const front=/^(?:#{1,6}\s*)?\**\s*(?:Contents|Table of Contents|Acknowledgments|About the Authors?|Preface|Foreword)\b/i;
const strip=s=>s.replace(/<[^>]+>/g,'').trim();
const clean=s=>strip(s).replace(/^[#\s]*/,'').replace(/[*_]/g,' ').split(leaders)[0].replace(/\s+/g,' ').trim().slice(0,90);
export function safePath(root,...parts) {
  const base=resolve(root),path=resolve(base,...parts),rel=relative(base,path);
  if(rel==='..'||rel.startsWith('..'+sep)||resolve(path)===base&&parts.length)throw new Error('path escapes its source/output directory');
  let current=base;
  for(const part of ['',...rel.split(sep).filter(Boolean)]) {
    if(part)current=join(current,part);
    try { if(lstatSync(current).isSymbolicLink())throw new Error(`symlink is not allowed: ${current}`); }
    catch(e) { if(e.code!=='ENOENT')throw e; }
  }
  return path;
}
export function sourceLines(sources,book,file,sourceClass) {
  if(typeof book!=='string'||!book||typeof file!=='string'||!file)throw new Error('source needs book and file');
  const path=['rfc','project','lint'].includes(sourceClass)?safePath(sources,file):safePath(sources,book,file);
  if(!lstatSync(path).isFile())throw new Error('regular source file required');
  return readFileSync(path,'utf8').split(/\r?\n/);
}
export function outsideCode(lines) {
  let fence=null;
  return lines.map(line=>{
    const match=line.match(/^\s*(`{3,}|~{3,})/);
    if(match) {
      if(!fence)fence=match[1];
      else if(match[1][0]===fence[0]&&match[1].length>=fence.length)fence=null;
      return false;
    }
    return !fence;
  });
}
const heading=s=>/^#{1,6}\s+/.test(s)||/^(?=(?:[^A-Za-z]*[A-Za-z]){4})(?:[A-Z0-9][A-Z0-9 ,:'’\-()&/]{7,79}|\d{1,2}\.\d{1,2}\s+[A-Z].{2,80})$/.test(s.trim());
function windows(lines,a,b,heads) {
  const sizes=[0];for(const line of lines)sizes.push(sizes.at(-1)+line.length+1);
  const size=(s,e)=>sizes[e]-sizes[s],out=[];
  for(let start=a;start<b;) {
    let end=start;
    while(end<b&&size(start,end+1)<=MAX_CHARS)end++;
    if(end===start)throw new Error('source line exceeds 60,000 characters; split that line before segmentation');
    if(end<b) {
      const candidates=[];for(let i=start+1;i<=end;i++)if(size(start,i)>=MIN_CHARS&&size(i,b)>=MIN_CHARS)candidates.push(i);
      end=candidates.filter(i=>heads[i]).at(-1)??candidates.filter(i=>!lines[i].trim()).at(-1)??end;
    }
    out.push([start,end]);start=end;
  }
  for(let i=0;i<out.length&&out.length>1;i++)if(size(...out[i])<MIN_CHARS) {
    const j=i===0?1:i-1,left=Math.min(i,j),right=Math.max(i,j);
    if(size(out[left][0],out[right][1])<=MAX_CHARS) { out.splice(left,2,[out[left][0],out[right][1]]);i=-1; }
    else {
      // Rebalance an unavoidable short tail without exceeding the maximum.
      const [a,b]=[out[left][0],out[right][1]];let cut=a+1;
      while(cut<b&&size(a,cut)<size(a,b)/2)cut++;
      if(size(a,cut)<=MAX_CHARS&&size(cut,b)>=MIN_CHARS)out.splice(left,2,[a,cut],[cut,b]);
    }
  }
  return out;
}
export function segmentBook(sources,book,file) {
  const lines=sourceLines(sources,book,file),outside=outsideCode(lines),heads=lines.map((l,i)=>outside[i]&&heading(l));
  const detectors=[['heading','Chapter',/^#{1,3}\s*\**\s*Chapter\s+(\d{1,3})\b[.:]?\s*(.*)$/i],
    ['bare','Chapter',/^\**\s*Chapter\s+(\d{1,3})\**\s*[.:]?\s*$/i],
    ['titled','Chapter',/^Chapter\s+(\d{1,3})\s*[.:]\s*(.{2,90})$/i],
    ['topic','Topic',/^(?:#+\s*)?Topic\s+(\d{1,3})[.:]?\s+(.{2,90})$/i]];
  let best=null;
  for(const [name,word,rx] of detectors) {
    const found=[];let last=0;
    for(let i=0;i<lines.length;i++) {
      const s=strip(lines[i]);if(!outside[i]||leaders.test(s)||s.length>110)continue;
      const m=s.match(rx);if(!m)continue;const n=Number(m[1]);
      if(n<=last||n>last+4)continue;
      let title=clean(m[2]??'');
      if(!title)for(let j=i+1;j<Math.min(i+6,lines.length);j++)if(lines[j].trim()&&lines[j].length<=90&&!/^\d+$/.test(lines[j].trim())){title=clean(lines[j]);break;}
      found.push({start:i,num:n,title});last=n;
    }
    // Four substantial sequential chapters distinguish contents lists from real chapter starts.
    const gaps=found.slice(1).map((x,i)=>lines.slice(found[i].start,x.start).join('\n').length).sort((a,b)=>a-b);
    if(found.length>=4&&found[0].start<=lines.length*.45&&gaps[Math.floor(gaps.length/2)]>=1500&&(!best||found.length>best.found.length))best={name,word,found};
  }
  let start=0,end=lines.length;
  const last=best?best.found.at(-1).start:Math.floor(lines.length*.15);
  // Back matter is a heading or a short bare line in the second half: a mid-book glossary, a sentence starting
  // "Index files" or a URL ending in "glossary/#r" is body text.
  const backMark=i=>{const s=strip(lines[i]);return outside[i]&&back.test(s)&&(/^#{1,6}\s/.test(s)||s.length<=60);};
  for(let i=Math.max(last+1,Math.floor(lines.length*.5));i<lines.length;i++)if(backMark(i)){end=i;break;}
  if(!best)for(let i=0;i<Math.floor(lines.length*.15);i++)if(outside[i]&&(leaders.test(lines[i])||front.test(strip(lines[i]))))start=i+1;
  while(start<end&&!lines[start].trim())start++;
  const code=CODES[book]??book.split('-').filter(w=>!['of','the','with','for','in','a','to','and'].includes(w)).map(w=>w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);
  if(!code)throw new Error(`cannot derive book code: ${book}`);
  const segments=[],groups=best?best.found.map((x,i)=>({...x,end:best.found[i+1]?.start??end})):[{start,end}];
  for(const group of groups) {
    const pieces=windows(lines,group.start,group.end,heads);
    if(best&&pieces.length>26)throw new Error('chapter needs more than 26 parts');
    pieces.forEach(([s,e],j)=>{
      const section=lines.slice(s,e).find((l,k)=>heads[s+k])??'',part=best&&pieces.length>1?String.fromCharCode(65+j):'';
      const chapter=best?`${best.word} ${group.num}${group.title?': '+group.title:''}`:clean(section)||`window ${j+1}`;
      const key=best?`${String(group.num).padStart(2,'0')}${part}`:`S${String(j+1).padStart(3,'0')}`;
      segments.push({book,code,file,seg:segments.length+1,chapter_no:group.num??null,chapter,part,section:j&&best?clean(section):'',key,prefix:`${code}-${key}`,start:s+1,end:e,chars:lines.slice(s,e).reduce((n,l)=>n+l.length+1,0)});
    });
  }
  return {book,code,file,lines:lines.length,detector:best?.name??'windows',chapters:best?.found.length??0,segments};
}
export function segmentLibrary(sources) {
  sources=resolve(sources);const books=[],codes=new Set();
  safePath(sources);
  for(const book of readdirSync(sources).sort()) {
    const dir=safePath(sources,book);if(!lstatSync(dir).isDirectory())continue;
    const file=[`${book}.md`,`${book}.txt`].find(f=>{try{return lstatSync(safePath(sources,book,f)).isFile();}catch(e){if(e.code==='ENOENT')return false;throw e;}});
    if(!file||file==='CONVERSION.md'||file.endsWith('.described.md'))continue;
    const b=segmentBook(sources,book,file);if(codes.has(b.code))throw new Error(`duplicate book code: ${b.code}`);codes.add(b.code);books.push(b);
  }
  const rank=book=>PRIORITY.includes(book)?PRIORITY.indexOf(book):PRIORITY.length;
  books.sort((a,b)=>rank(a.book)-rank(b.book)||(a.book<b.book?-1:1));
  if(!books.length)throw new Error('no converted books found');
  return {sources,max_chars:MAX_CHARS,min_chars:MIN_CHARS,books};
}
