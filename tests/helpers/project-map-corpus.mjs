// Synthetic history only: representative project fields, citations and rendered prose.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { createHash } from 'node:crypto';

export function corpusEntry(i, project = true, diverse = false) {
  const topic=['validation','publication','readiness','ownership'][i%4];
  const entry={
    code:`${project?'PH':'BOOK'}${i}-S1-VALIDATION`,title:`Preserve ${topic} at boundary ${i}`,
    kind:project?'decision':'rule',domain:'reliability-and-operations',source_form:'prose',
    directive:`Keep ${topic} checks on every fresh read before publishing a snapshot.`,
    rationale:'A reader must inspect the current bytes and refuse changed unsafe content before returning a result. Reusing a prior success can hide a malformed replacement after a writer publishes another revision.',
    problem:'Repeated validation spends time hashing shared vocabulary across entries and serialized fields.',
    applies_when:'A local retrieval service reads structured history with immutable citations and mutable entry files.',
    does_not_apply_when:'The caller requests an already validated resident search snapshot.',
    trade_off:'Preserve the complete integrity boundary while reducing repeated computations over identical candidate strings.',
    check:'Change an entry after the first query and verify that a fresh read reports the new validation result.',
    anti_pattern:'Trust an earlier successful read after replacing a file or changing a source reference.',
    tags:[topic,'snapshot','integrity'],confidence:'stated',
    ...(project?{details:{
      choice:'Keep validation at the reader boundary for every fresh load and every requested entry retrieval, including rendered prose outside the structured front matter.',
      why:'Mutable files can change after an earlier search. A previously validated snapshot remains suitable for that searcher but cannot authorize a new current read.',
      alternatives:'Skipping validation was rejected because it would permit changed unsafe content. Increasing the timeout was rejected because it preserves unnecessary repeated computation.'},
    }:{}),
    citations:[{book:project?'project-task':'Fixture',file:`task/boundary-${i}.md`,chapter:'Boundary',lines:[12,38],
      ...(project?{class:'project',source_kind:'task',source_id:`task:BF-${i}`,repository:'project',path:`backlog/archive/bf-${i}.md`,commit:'a'.repeat(40)}:{})}],
  };
  if(diverse) {
    const subjects=['reader','writer','queue','worker','scheduler','index','snapshot','parser','lease','token','manifest','gateway','replica','journal','archive','adapter'];
    const actions=['validates','rejects','retains','inspects','retries','checks','observes','compares','loads','records','bounds','rebuilds','releases','copies','normalizes','publishes'];
    const objects=['metadata','entries','references','requests','results','revisions','messages','operations','payloads','tokens','citations','windows','digests','segments','paths','sources'];
    const sentence=n=>`The ${subjects[n%16]} ${actions[Math.floor(n/16)%16]} ${objects[Math.floor(n/256)%16]} before the next ${subjects[Math.floor(n/4096)%16]} operation.`;
    for(const [j,key] of ['rationale','problem','applies_when','trade_off','check','anti_pattern'].entries())entry[key]+=' '+sentence(i*7+j);
    if(project) {
      for(const [j,key] of Object.keys(entry.details).entries())entry.details[key]+=' '+sentence(i*11+j);
      entry.citations[0].commit=createHash('sha256').update(`synthetic-source-${i}`).digest('hex').slice(0,40);
    }
  }
  return entry;
}

export function corpusMarkdown(entry) {
  return `---\n${stringify(entry)}---\n\n# ${entry.title}\n\n${entry.directive}\n\n${entry.rationale}\n`;
}

export function writeCorpus(dir,count,{project=true,diverse=false}={}) {
  mkdirSync(join(dir,'entries','reliability-and-operations'),{recursive:true});
  const files=[];
  for(let i=1;i<=count;i++) {
    const entry=corpusEntry(i,project,diverse),path=`entries/${entry.domain}/${entry.code}.md`;
    // The turnover control also repeats all structured prose in the rendered body,
    // as assembled project-history entries do.
    const body=diverse?'\n'+['problem','applies_when','does_not_apply_when','trade_off','check','anti_pattern'].map(k=>`**${k}.** ${entry[k]}`).join('\n\n')+
      (project?'\n\n**details.** '+JSON.stringify(entry.details):'')+'\n':'';
    const bytes=Buffer.from(corpusMarkdown(entry)+body);
    writeFileSync(join(dir,path),bytes);files.push({path,bytes,entry:{...entry,path}});
  }
  return files;
}
