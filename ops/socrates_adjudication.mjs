// Blinded exports and human-label scoring. Never infer a label from the matcher.
import { randomInt, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LABELS = ['supported', 'adjacent', 'unsupported', 'irrelevant'];
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const fail = message => { throw new Error(message); };
const unique = values => new Set(values).size === values.length;
const counts = () => Object.fromEntries(LABELS.map(label => [label, 0]));

/** Return only the judge's inputs; provenance and the profile mapping stay in the key. */
export function buildAdjudication(run) {
  if (!object(run) || !Array.isArray(run.frozen_inputs) || !run.frozen_inputs.length) fail('run needs frozen_inputs; rerun eval with a private source-manifest.json');
  const inputs = run.frozen_inputs;
  if (!inputs.every(n => object(n) && /^n\d+\.md$/.test(n.name) && typeof n.note === 'string' && typeof n.sound === 'boolean' && (n.sound || text(n.check))) || !unique(inputs.map(n => n.name))) {
    fail('invalid frozen note/check or sound status');
  }
  if (!Array.isArray(run.profiles) || !run.profiles.length || !run.profiles.every(p => object(p) && text(p.name)) || !unique(run.profiles.map(p => p.name))) fail('run needs unique profiles');
  for (const profile of run.profiles) {
    if (!Array.isArray(profile.notes) || profile.notes.length !== inputs.length || !unique(profile.notes.map(n => n?.name))) fail('every profile must cover every frozen note once');
    for (const note of profile.notes) {
      const input = inputs.find(n => n.name === note?.name);
      if (!input || note.sound !== input.sound || !Array.isArray(note.findings) || !note.findings.every(text)) fail('invalid findings or sound status for frozen note');
    }
  }
  const key = {version:1, profiles:run.profiles.map(p => p.name), notes:inputs.map(({name,sound}) => ({name,sound})), findings:[]};
  const labels = {};
  const sheets = inputs.map(input => {
    const findings = run.profiles.flatMap(profile => profile.notes.find(n => n.name === input.name).findings.map((value,index) => {
      const id = randomUUID();
      key.findings.push({id, profile:profile.name, note:input.name, index});
      return {id, text:value};
    }));
    // Fisher-Yates: neither profile order nor within-profile position survives in the sheets.
    for (let i = findings.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [findings[i],findings[j]] = [findings[j],findings[i]];
    }
    for (const finding of findings) labels[finding.id] = '';
    return {name:input.name, note:input.note, ...(input.sound ? {sound:true} : {check:input.check}), findings};
  });
  return {sheets, key, labels};
}

function validateKey(key) {
  if (!object(key) || key.version !== 1 || !Array.isArray(key.profiles) || !key.profiles.length || !key.profiles.every(text) || !unique(key.profiles) ||
      !Array.isArray(key.notes) || !key.notes.length || !key.notes.every(n => object(n) && /^n\d+\.md$/.test(n.name) && typeof n.sound === 'boolean') || !unique(key.notes.map(n => n.name)) || !Array.isArray(key.findings)) fail('invalid adjudication key');
  const ids = new Set(), positions = new Set();
  for (const f of key.findings) {
    if (!object(f) || !text(f.id) || ids.has(f.id) || !key.profiles.includes(f.profile) || !key.notes.some(n => n.name === f.note) || !Number.isSafeInteger(f.index) || f.index < 0) fail('invalid or duplicate finding in key');
    const position = JSON.stringify([f.profile,f.note,f.index]);
    if (positions.has(position)) fail('duplicate finding position in key');
    ids.add(f.id); positions.add(position);
  }
}

export function scoreAdjudication(labels, key) {
  validateKey(key);
  if (!object(labels) || Object.keys(labels).length !== key.findings.length || key.findings.some(f => !Object.hasOwn(labels,f.id) || !LABELS.includes(labels[f.id]))) fail('labels must give exactly one supported, adjacent, unsupported or irrelevant label for every key ID');
  const flawed = key.notes.filter(n => !n.sound).map(n => n.name);
  const profiles = key.profiles.map(name => {
    const label_counts = counts(), flawed_label_counts = counts(), sound_label_counts = counts(), supported = new Set();
    let raw_sound_findings = 0;
    for (const finding of key.findings.filter(f => f.profile === name)) {
      const label = labels[finding.id], sound = key.notes.find(n => n.name === finding.note).sound;
      label_counts[label]++;
      (sound ? sound_label_counts : flawed_label_counts)[label]++;
      if (sound) raw_sound_findings++;
      else if (label === 'supported') supported.add(finding.note);
    }
    return {name, flawed_notes:flawed.length, supported_count:supported.size, supported_notes:flawed.filter(n => supported.has(n)),
      label_counts, flawed_label_counts, sound_label_counts, raw_sound_findings, unsupported_sound_findings:sound_label_counts.unsupported};
  });
  const baseline = profiles[0];
  const paired = profiles.slice(1).map(profile => {
    const gains = profile.supported_notes.filter(n => !baseline.supported_notes.includes(n));
    const losses = baseline.supported_notes.filter(n => !profile.supported_notes.includes(n));
    return {baseline:baseline.name, profile:profile.name, gains, losses, net_gain:gains.length-losses.length};
  });
  return {profiles, paired};
}

export function adjudicationMain(argv) {
  let created;
  try {
    const [command,...args] = argv, options = {}, allowed = command === 'adjudicate' ? ['--run','--out'] : ['--labels','--key'];
    for (let i=0; i<args.length; i+=2) {
      const flag=args[i], value=args[i+1];
      if (!allowed.includes(flag) || Object.hasOwn(options,flag) || !value || value.startsWith('--')) fail(`invalid ${command} argument: ${flag}`);
      options[flag]=value;
    }
    if (!allowed.every(flag => options[flag])) fail(`usage: eval ${command} ${allowed.map(flag => `${flag} <path>`).join(' ')}`);
    const read = flag => JSON.parse(readFileSync(options[flag], 'utf8'));
    if (command === 'score') console.log(JSON.stringify(scoreAdjudication(read('--labels'), read('--key'))));
    else {
      const {sheets,key,labels} = buildAdjudication(read('--run')), out=options['--out'];
      mkdirSync(out,{mode:0o700}); created=out;
      mkdirSync(join(out,'sheets'),{mode:0o700});
      const write = (path,value) => writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
      for (const sheet of sheets) write(join(out,'sheets',sheet.name.replace(/\.md$/,'.json')),sheet);
      write(join(out,'key.json'),key);
      write(join(out,'labels.json'),labels);
      console.log(JSON.stringify({sheets:join(out,'sheets'),key:join(out,'key.json'),labels:join(out,'labels.json')}));
    }
    return 0;
  } catch (e) {
    if (created) rmSync(created,{recursive:true,force:true});
    console.error(`socrates eval: ${e.message}`); return 64;
  }
}
