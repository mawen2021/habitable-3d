import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { probeEnvironment } from '../skills/habitable-3d/scripts/environment.mjs';

/** @param {'blocked' | 'studio'} name
 * @returns {Parameters<typeof probeEnvironment>[0]} */
function load(name) {
  return JSON.parse(readFileSync(new URL('../examples/' + name + '.json', import.meta.url), 'utf8'));
}

test('article: moving only the chest sends two rays to the floor and one to the south wall', () => {
  const before = load('blocked');
  const after = load('studio');
  const old = probeEnvironment(before).sun.rays;
  const next = probeEnvironment(after).sun.rays;
  const chest = before.furniture.find(f => f.id === 'chest');
  assert.ok(chest);
  Object.assign(chest, { x: 4.1, y: 0.13 });
  assert.deepEqual(before, after);
  assert.deepEqual(old.map(r => r.start), next.map(r => r.start));
  const changed = old.flatMap((r, i) => r.objectId === 'chest' ? [next[i].hit] : []);
  assert.deepEqual(changed.sort(), ['floor', 'floor', 'wall']);
  assert.equal(old[11].windowId, 'lane');
  assert.equal(old[11].objectId, 'chest');
  assert.equal(Math.round(100 * old[11].end.z), 78);
  assert.equal(next[11].hit, 'wall');
  assert.ok(Math.abs(next[11].end.y) < 1e-8);
  assert.equal(Math.round(100 * next[11].end.z), 11);
});

test('article: closing the transparent west window and drawing its shade have distinct effects', () => {
  const studio = load('studio');
  const open = probeEnvironment(studio);
  const shaded = probeEnvironment(studio, { shaded: ['lane'] });
  const lane = studio.windows.find(w => w.id === 'lane');
  assert.ok(lane);
  assert.equal(lane.open, 0.4);
  lane.open = 0;
  const closed = probeEnvironment(studio);
  assert.deepEqual([open, closed, shaded].map(p => [p.sun.rays.length, p.air.flowM3s.toFixed(4)]),
    [[18,'0.9754'], [18,'0.0000'], [9,'0.9754']]);
  assert.deepEqual(open.sun, closed.sun);
  assert.deepEqual(open.air, shaded.air);
});
