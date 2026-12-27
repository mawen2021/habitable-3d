import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {root,pack} from './pack.mjs';
const out=resolve(root,'dist/habitable-3d');
pack(out);
const report=execFileSync(process.execPath,[resolve(out,'scripts/check.mjs'),resolve(root,'examples/studio.json')]);
writeFileSync(resolve(root,'dist/studio-report.json'),report);
console.log('Built dist/habitable-3d and checked the studio with the packaged CLI.');
