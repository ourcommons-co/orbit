// Read-only metadata audit before any source sampling or card snapshot.
export function selectCards(entries,sources) {
  const assignments=sources.map(s=>({source_id:s.source_id,book:s.book,codes:entries.filter(e=>(e.citations??[]).some(c=>c.book===s.book)).map(e=>e.code)}));
  if(assignments.some(a=>!a.book||!a.codes.length))throw new Error('source has no metadata-assigned cards');
  const codes=new Set(assignments.flatMap(a=>a.codes));
  return {assignments,entries:entries.filter(e=>codes.has(e.code))};
}
export function probeCitations(entries,probes) {
  const norm=s=>String(s).normalize('NFKC').toLowerCase().replaceAll('\\','/');
  const needles=new Set(probes.flatMap(s=>s.files.flatMap(f=>[norm(f.name),norm(f.name.replace(/\.md$/i,''))])));
  return entries.flatMap(e=>(e.citations??[]).flatMap((c,i)=>{
    const targets=[c.file,c.book].filter(Boolean).map(x=>norm(x).split('/').at(-1));
    return targets.some(t=>needles.has(t)||needles.has(t.replace(/\.md$/i,'')))?[{code:e.code,citation:i}]:[];
  }));
}
