// Parse local Markdown as data. Rendering keeps every original normalized byte.
import { canonical, sha256 } from './extract.mjs';
import { normalizedTitle } from './heading-coverage.mjs';

export function markdownInput(bytes) {
  const original = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  const extracted = original.replace(/\r\n?/g,'\n'), lines = extracted.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const units=[], headings=[], references=[], failures=[], normalization=[];
  let chapter='ch00', chapters=0, offset=0;
  for(let i=0;i<original.length;i++) if(original[i]==='\r') normalization.push({utf16_offset:i,removed:original[i+1]==='\n'});
  function emit(start,end,type='paragraph',title=null,level=null,ambiguity=null,cells=null) {
    const raw=lines.slice(start,end).join(''), locator={member:'original.md',line:start+1};
    if(type==='heading'&&level===1)chapter=`ch${String(++chapters).padStart(2,'0')}`;
    const u={raw,body:raw,type,title,level,chapter_id:chapter,locator,start:offset,end:offset+[...raw].length,
      cells,ambiguity,evidence_sha256:sha256(raw)};
    if(type==='heading') {
      u.heading_id=`h${String(headings.length).padStart(5,'0')}`;
      headings.push({id:u.heading_id,chapter_id:chapter,position:headings.length,title,locator,evidence_sha256:sha256(raw)});
      references.push({title,location:'original.md',fragment:null,chapter_id:chapter});
    }
    if(ambiguity)failures.push({id:sha256(canonical(locator)),type,reason:ambiguity,locator});
    offset=u.end;units.push(u);
  }
  const tableCells=line=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(s=>s.trim());
  for(let i=0;i<lines.length;) {
    const start=i, line=lines[i];
    if(i===0&&/^---\s*$/.test(line)) {
      i++;while(i<lines.length&&!/^(---|\.\.\.)\s*$/.test(lines[i]))i++;
      if(i<lines.length)i++;emit(start,i);continue;
    }
    const fence=line.match(/^ {0,3}(`{3,}|~{3,})/);
    if(fence) {
      i++;const closing=new RegExp('^ {0,3}'+fence[1][0]+'{'+fence[1].length+',}\\s*$');
      while(i<lines.length&&!closing.test(lines[i]))i++;
      const closed=i<lines.length;if(closed)i++;
      emit(start,i,'code',null,null,closed?null:'unclosed-markdown-fence');continue;
    }
    if(/^ {4}\S|^\t\S/.test(line)) {
      i++;while(i<lines.length&&(/^( {4}|\t)/.test(lines[i])||!lines[i].trim()))i++;
      emit(start,i,'code');continue;
    }
    if(/^\s*<table\b/i.test(line)) {
      i++;while(i<lines.length&&!lines.slice(start,i).join('').includes('</table>'))i++;
      emit(start,i,'table',null,null,'native-html-table-needs-cell-map');continue;
    }
    if(i+1<lines.length&&line.includes('|')&&/^\s*\|?\s*:?-+:?\s*\|/.test(lines[i+1])) {
      i+=2;while(i<lines.length&&lines[i].includes('|')&&lines[i].trim())i++;
      const cells=[tableCells(line),...lines.slice(start+2,i).map(tableCells)];
      emit(start,i,'table',null,null,cells.some(r=>r.length!==cells[0].length)?'unequal-markdown-table-cells':null,cells);continue;
    }
    const atx=line.match(/^ {0,3}(#{1,6})(?:[ \t]+|$)(.*)/);
    const setext=i+1<lines.length&&line.trim()&&/^ {0,3}(=+|-+)\s*$/.exec(lines[i+1]);
    if(atx&&normalizedTitle(atx[2])) {
      emit(i,++i,'heading',atx[2].replace(/\s+#+\s*$/,'').trim(),atx[1].length);continue;
    }
    if(setext&&normalizedTitle(line)&&!/^\s*(?:[-+*>]|\d+[.)])\s/.test(line)) {i+=2;emit(start,i,'heading',line.trim(),setext[1][0]==='='?1:2);continue;}
    // Keep lists/procedures in one unsplit paragraph between native headings.
    i++;emit(start,i);
  }
  // Coalesce adjacent ordinary lines, preserving exact source bytes and nesting.
  const merged=[];
  for(const u of units) {
    const prev=merged.at(-1);
    if(prev?.type==='paragraph'&&u.type==='paragraph'&&prev.chapter_id===u.chapter_id) {
      prev.raw+=u.raw;prev.body+=u.body;prev.end=u.end;prev.evidence_sha256=sha256(prev.raw);
    } else merged.push(u);
  }
  const files=[{location:'original.md',ids:[],sha256:sha256(bytes)}];
  return {extracted,units:merged,complete_extraction:true,block_failures:failures,
    normalization:{rule:'CRLF/CR to LF only',original_sha256:sha256(bytes),normalized_sha256:sha256(extracted),changes:normalization},
    original:{format:'markdown',original_sha256:sha256(bytes),files,listing_sha256:sha256(canonical(files))},
    heading:{complete_extraction:true,reference_method:'markdown-toc',references,headings}};
}
