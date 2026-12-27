import { copyFileSync, mkdirSync, readFileSync, constants, existsSync, lstatSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root=fileURLToPath(new URL('..',import.meta.url));
const src=resolve(root,'skills/habitable-3d');
const files=['agents/openai.yaml','references/evidence.md','references/space.md',
  'references/verification.md','references/probe.md','scripts/layout.mjs',
  'scripts/environment.mjs','scripts/check.mjs','SKILL.md'];

/** @param {string} dest @param {boolean} [keep] */
export function pack(dest,keep=false){
  for(const file of files){
    const path=join(src,file);
    if(!lstatSync(path).isFile())throw new Error('Expected a file: '+file);
    const text=readFileSync(path,'utf8');
    if(!text.trim() || text.includes('[TODO'))throw new Error('Incomplete: '+file);
    if(file==='SKILL.md'){
      if(!text.startsWith('---\nname: habitable-3d\ndescription: '))throw new Error('Missing skill metadata');
      for(const [,ref] of text.matchAll(/\]\((references\/[^)]+)\)/g))
        if(!files.includes(ref))throw new Error('Missing reference: '+ref);
    }
  }
  if(keep && existsSync(dest)){
    if(!lstatSync(dest).isDirectory() || files.some(f=>!existsSync(join(dest,f)) ||
      !readFileSync(join(dest,f)).equals(readFileSync(join(src,f)))))
      throw new Error('A different installation exists. No changes made: '+dest);
    return 'Already installed';
  }
  mkdirSync(dirname(dest),{recursive:true});
  mkdirSync(dest,{recursive:!keep});
  for(const f of files){
    const from=join(src,f),to=join(dest,f);
    mkdirSync(dirname(to),{recursive:true});
    copyFileSync(from,to,keep ? constants.COPYFILE_EXCL : 0);
    if(!readFileSync(from).equals(readFileSync(to)))throw new Error('Copy failed: '+f);
  }
  return 'Installed';
}
