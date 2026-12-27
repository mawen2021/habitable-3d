import {resolve} from 'node:path';
import {homedir} from 'node:os';
import {pack} from './pack.mjs';
try {
  if(process.argv.length!==2)throw new Error('Usage: node tools/install.mjs');
  const dest=resolve(process.env.CODEX_HOME || resolve(homedir(),'.codex'),'skills/habitable-3d');
  console.log(pack(dest,true)+': '+dest);
} catch(error){
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode=1;
}
