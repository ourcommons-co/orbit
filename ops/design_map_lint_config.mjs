// Static lint configuration readers. No project code or linter is executed.
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { parseDocument, isMap, isSeq, isScalar } from 'yaml';
import { safePath } from './design_map_segment.mjs';

export const LINT_FILES = {
  eslint:['eslint.config.js','eslint.config.mjs','eslint.config.cjs','.eslintrc','.eslintrc.json','.eslintrc.yaml','.eslintrc.yml','.eslintrc.js','.eslintrc.cjs'],
  biome:['biome.json','biome.jsonc'],
  golangci:['.golangci.yml','.golangci.yaml','.golangci.json','.golangci.toml'],
  ruff:['ruff.toml','.ruff.toml','pyproject.toml'],
  clippy:['Cargo.toml','clippy.toml','.clippy.toml'],
  sonar:['sonar-rules.json','sonar-profile.xml'],
  editorconfig:['.editorconfig']
};
const node=(value,offset=0)=>({value,offset,props:new Map(),items:[]});
const get=(n,...keys)=>keys.reduce((n,k)=>n?.props.get(k)?.node,n);
const pairs=n=>[...(n?.props??[])];
const items=n=>n?.items??[];
const value=n=>n?.value;
const lineAt=(text,offset)=>text.slice(0,offset).split('\n').length;
const plain=n=>n?.props.size?Object.fromEntries(pairs(n).map(([k,p])=>[k,plain(p.node)])):n?.items.length?n.items.map(plain):value(n);

function yamlTree(text) {
  const doc=parseDocument(text);if(doc.errors.length)throw new Error(doc.errors[0].message);
  function convert(n) {
    const out=node(null,n?.range?.[0]??0);
    if(isMap(n))for(const p of n.items) {
      if(!isScalar(p.key)||typeof p.key.value!=='string')throw new Error('literal string keys required');
      out.props.set(p.key.value,{offset:p.key.range[0],node:convert(p.value)});
    }
    else if(isSeq(n))out.items=n.items.map(convert);
    else if(isScalar(n))out.value=n.value;
    else if(n!==null)throw new Error('unsupported configuration alias; expand it first');
    return out;
  }
  return convert(doc.contents);
}

// A deliberately small literal grammar for JSONC, exported JS literals and TOML values.
// Every token keeps its source offset, including across comments and multiline lists.
function literal(text,start=0,{toml=false,exported=false}={}) {
  let at=start;
  const skip=()=>{for(;;){const m=text.slice(at).match(toml?/^(?:\s+|#[^\n]*)/:/^(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/);if(!m)break;at+=m[0].length;}};
  const take=s=>{skip();if(text.startsWith(s,at)){at+=s.length;return true;}return false;};
  const expect=s=>{if(!take(s))throw new Error(`unsupported literal configuration near line ${lineAt(text,at)}; expected ${s}`);};
  function string() {
    skip();const quote=text[at++];let out='';
    while(at<text.length) {
      const c=text[at++];if(c===quote)return out;
      if(c==='\\'&&!(toml&&quote==="'")) {
        const e=text[at++],esc={n:'\n',r:'\r',t:'\t',b:'\b',f:'\f','\\':'\\',"'":"'",'"':'"','/':'/'};
        if(e==='u') {const hex=text.slice(at,at+4);if(!/^[a-f\d]{4}$/i.test(hex))throw new Error('invalid string escape');out+=String.fromCharCode(parseInt(hex,16));at+=4;}
        else if(Object.hasOwn(esc,e))out+=esc[e];else throw new Error('unsupported string escape');
      }else {if(c==='\n'||c==='\r')throw new Error('unsupported multiline string');out+=c;}
    }
    throw new Error('unterminated literal string');
  }
  function key() {
    skip();if(['"',"'"].includes(text[at]))return string();
    const m=text.slice(at).match(toml?/^[\w-]+/:/^[a-zA-Z_$][\w$]*/);if(!m)throw new Error('unsupported nonliteral configuration key');at+=m[0].length;return m[0];
  }
  function read(depth=0) {
    if(depth>100)throw new Error('configuration nesting too deep');skip();const out=node(null,at);
    if(take('{')) {
      if(!take('}'))for(;;) {skip();const offset=at,k=key();expect(toml?'=':':');if(out.props.has(k))throw new Error('duplicate configuration key');out.props.set(k,{offset,node:read(depth+1)});if(take('}'))break;expect(',');if(take('}'))break;}
    }else if(take('[')) {
      if(!take(']'))for(;;) {out.items.push(read(depth+1));if(take(']'))break;expect(',');if(take(']'))break;}
    }else if(['"',"'"].includes(text[at]))out.value=string();
    else {const m=text.slice(at).match(/^(?:true\b|false\b|null\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);if(!m)throw new Error('unsupported nonliteral configuration value');out.value=JSON.parse(m[0]);at+=m[0].length;}
    return out;
  }
  skip();if(exported) {
    if(take('export'))expect('default');else {expect('module');expect('.');expect('exports');expect('=');}
  }
  const out=read();if(exported)take(';');skip();if(at!==text.length)throw new Error('unsupported literal configuration suffix');return out;
}

function tomlTree(text) {
  function dotted(text) {
    const keys=[];let rest=text.trim();
    while(rest) {
      const match=rest.match(/^(?:"([^"\\]*)"|'([^']*)'|([\w-]+))\s*/);
      if(!match)throw new Error('unsupported TOML dotted key');
      keys.push(match[1]??match[2]??match[3]);rest=rest.slice(match[0].length);
      if(rest){if(!rest.startsWith('.'))throw new Error('unsupported TOML dotted key');rest=rest.slice(1).trim();if(!rest)throw new Error('empty TOML key');}
    }
    return keys;
  }
  const root=node(null),lines=text.split('\n');let section=[],offset=0;
  for(let i=0;i<lines.length;i++) {
    const row=lines[i],trim=row.trim();
    if(!trim||trim.startsWith('#')){offset+=row.length+1;continue;}
    const header=trim.match(/^\[([^\]]+)\]\s*(?:#.*)?$/);
    if(header){section=dotted(header[1]);offset+=row.length+1;continue;}
    const assignment=row.match(/^\s*([\w.-]+|"[^"]+"|'[^']+')\s*=\s*/);
    if(!assignment)throw new Error(`unsupported TOML configuration line ${i+1}`);
    let source=row.slice(assignment[0].length),end=i,parsed;
    for(;;) {
      try {parsed=literal(source,0,{toml:true});break;}
      catch(error){if(end+1>=lines.length||(!source.trim().startsWith('[')&&!source.trim().startsWith('{')))throw error;source+='\n'+lines[++end];}
    }
    const shift=n=>{n.offset+=offset+assignment[0].length;for(const p of n.props.values()){p.offset+=offset+assignment[0].length;shift(p.node);}n.items.forEach(shift);};shift(parsed);
    let parent=root;const keys=[...section,...dotted(assignment[1])];
    for(const k of keys.slice(0,-1)){if(!parent.props.has(k))parent.props.set(k,{offset,node:node(null,offset)});parent=parent.props.get(k).node;}
    if(parent.props.has(keys.at(-1)))throw new Error('duplicate TOML configuration key');
    parent.props.set(keys.at(-1),{offset:offset+row.search(/\S/),node:parsed});
    for(;i<=end;i++)offset+=lines[i].length+1;i--;
  }
  return root;
}

export function discoverLintRules(root) {
  const records=[];
  for(const [tool,files] of Object.entries(LINT_FILES))for(const file of files) {
    const path=safePath(root,file);if(!existsSync(path))continue;if(!lstatSync(path).isFile())throw new Error(`${file}: regular configuration file required`);
    const text=readFileSync(path,'utf8');if(text.length>2*1024*1024)throw new Error(`${file}: configuration too large`);
    const add=(rule,config,offset,scope='all project files')=>records.push({tool,rule,config,file,line:lineAt(text,offset),end:text.split(/\r?\n/).length,scope});
    try {
      if(tool==='editorconfig') {
        const effective=new Map();let scope=null,offset=0;for(const row of text.split('\n')) {
          const section=row.trim().match(/^\[(.*)\]$/);if(section)scope=section[1];
          else if(scope&&!/^\s*[#;]/.test(row)) {
            const m=row.match(/^\s*([\w]+)\s*=\s*(.*?)\s*$/);
            if(m){const rule=m[1].toLowerCase(),id=JSON.stringify([scope,rule]);if(m[2].toLowerCase()==='unset')effective.delete(id);else effective.set(id,{rule,config:m[2],offset,scope});}
          }
          offset+=row.length+1;
        }
        for(const r of effective.values())add(r.rule,r.config,r.offset,r.scope);
        continue;
      }
      if(tool==='sonar'&&file.endsWith('.xml')) {
        if(/<!DOCTYPE|<!ENTITY/i.test(text))throw new Error('unsupported XML declaration');
        const decode=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
        const active=text.replace(/<!--[\s\S]*?-->/g,comment=>comment.replace(/[^\r\n]/g,' '));
        for(const m of active.matchAll(/<rule>\s*([\s\S]*?)<\/rule>/g)) {
          const tag=name=>decode(m[1].match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1]??'');
          const key=tag('key'),repository=tag('repositoryKey');if(!key||!repository)throw new Error('Sonar rule needs repositoryKey and key');
          add(`${repository}:${key}`,tag('priority')||'active',m.index+m[0].indexOf('<key>'));
        }
        continue;
      }
      const ast=file.endsWith('.toml')?tomlTree(text):/\.(?:[cm]?js|jsonc?)$/.test(file)?literal(text,0,{exported:/\.[cm]?js$/.test(file)}):yamlTree(text);
      if(tool==='eslint') {
        const scopes=ast.items.length?ast.items:[ast],effective=new Map();
        function config(n,inherited='all project files') {
          const scope=get(n,'files')||get(n,'excludedFiles')||get(n,'ignores')?JSON.stringify({files:plain(get(n,'files')),excludedFiles:plain(get(n,'excludedFiles')),ignores:plain(get(n,'ignores'))}):inherited;
          for(const [rule,p] of pairs(get(n,'rules'))) {
            const severity=value(p.node.items.length?p.node.items[0]:p.node);
            if(!['off','warn','error',0,1,2].includes(severity))throw new Error(`invalid ESLint severity for ${rule}`);
            const id=JSON.stringify([scope,rule]);effective.set(id,['off',0].includes(severity)?null:{rule,config:plain(p.node),offset:p.offset,scope});
          }
          for(const override of items(get(n,'overrides')))config(override,scope);
        }
        scopes.forEach(n=>config(n));for(const r of effective.values())if(r)add(r.rule,r.config,r.offset,r.scope);
      }else if(tool==='biome') {
        function config(n,scope='all project files') {
          if(value(get(n,'linter','enabled'))===false)return;
          for(const [group,p] of pairs(get(n,'linter','rules')))for(const [rule,r] of pairs(p.node)) {
            if(['recommended','all','preset'].includes(rule))continue;
            const level=value(get(r.node,'level')??r.node);
            if(!['off','on','info','warn','error'].includes(level))throw new Error(`invalid Biome level for ${rule}`);
            if(level!=='off')add(rule,plain(r.node),r.offset,`${scope}; group ${group}`);
          }
          for(const override of items(get(n,'overrides')))config(override,JSON.stringify(plain(get(override,'includes'))));
        }
        config(ast);
      }else if(tool==='golangci') {
        const disabled=items(get(ast,'linters','disable')).map(value);
        for(const n of items(get(ast,'linters','enable')))if(!disabled.includes(value(n)))add(value(n),'enabled',n.offset);
      }else if(tool==='ruff') {
        const base=file==='pyproject.toml'?get(ast,'tool','ruff'):ast,lint=get(base,'lint')??base;
        const selected=['select','extend-select'].flatMap(k=>items(get(lint,k))),ignored=['ignore','extend-ignore'].flatMap(k=>items(get(lint,k))).map(value);
        for(const n of selected) {
          const id=value(n);if(typeof id!=='string'||!/^\w*\d{3,4}$/.test(id))throw new Error('expand Ruff selectors to explicit rule codes before intake');
          if(!ignored.some(prefix=>id.startsWith(prefix)))add(id,'enabled',n.offset);
        }
      }else if(tool==='clippy') {
        for(const [label,n] of [['crate',get(ast,'lints','clippy')],['workspace',get(ast,'workspace','lints','clippy')]])for(const [rule,p] of pairs(n)) {
          const level=value(get(p.node,'level')??p.node);if(!['allow','warn','deny','forbid'].includes(level))throw new Error('invalid Clippy level');
          if(level==='allow')continue;
          if(['all','pedantic','nursery','cargo','restriction','complexity','correctness','perf','style','suspicious'].includes(rule))throw new Error('expand Clippy groups to explicit rule names before intake');
          add(rule,plain(p.node),p.offset,label==='crate'?'crate files':'workspace crates inheriting workspace lints');
        }
      }else if(tool==='sonar')for(const n of items(get(ast,'rules'))) {
        if(value(get(n,'active'))===false)continue;
        const p=n.props.get('key');if(!p||typeof value(p.node)!=='string')throw new Error('Sonar rule needs key');add(value(p.node),plain(n),p.offset);
      }
    }catch(error){throw new Error(`${file}: ${error.message}`);}
  }
  return records;
}
