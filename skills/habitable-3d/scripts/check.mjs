import {readFileSync} from 'node:fs';
import {checkLayout} from './layout.mjs';
import {probeEnvironment} from './environment.mjs';

try {
  const [file, flag] = process.argv.slice(2);
  if (!file || process.argv.length>4 || (flag && flag!=='--paths'))
    throw new Error('Usage: node check.mjs room.json [--paths]');
  const scene = JSON.parse(readFileSync(file, 'utf8'));
  const layout = checkLayout(scene);
  const routes = layout.routes.map(({id,reachable,points}) =>
    flag ? {id,reachable,points} : {id,reachable});
  const probe = layout.issues.some(i => i.code==='OUT_OF_ROOM') ? null : probeEnvironment(scene);
  const environment = probe && {sun: flag ? probe.sun : {
    floorHits:probe.sun.floorHits, furnitureHits:probe.sun.furnitureHits,
    wallHits:probe.sun.wallHits, samples:probe.sun.rays.length
  }, air:probe.air};
  console.log(JSON.stringify({name:scene.name,layout:{...layout,routes},environment}, null, 2));
  if (!layout.ok) process.exitCode=1;
} catch (error) {
  console.error(JSON.stringify({error:error instanceof Error ? error.message : String(error)}));
  process.exitCode=2;
}
