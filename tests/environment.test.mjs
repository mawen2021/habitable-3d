import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { probeEnvironment } from '../skills/habitable-3d/scripts/environment.mjs';

/** @returns {Parameters<typeof probeEnvironment>[0]} */
function studio() {
  return JSON.parse(readFileSync(new URL('../examples/studio.json', import.meta.url), 'utf8'));
}

/** @param {number} actual @param {number} expected */
function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} differs from ${expected}`);
}

test('studio rays are reproducible and stop at the nearest desk, chair, wall or floor', () => {
  const scene = studio();
  const { sun } = probeEnvironment(scene);
  assert.deepEqual([sun.floorHits, sun.furnitureHits, sun.wallHits], [7, 10, 1]);
  scene.furniture.reverse();
  scene.windows.reverse();
  assert.deepEqual(probeEnvironment(scene).sun, sun);

  const { rays } = probeEnvironment(scene, { azimuthDeg: 0, elevationDeg: 45 }).sun;
  assert.equal(rays[0].objectId, 'desk');
  close(rays[0].end.z, 0.75);
  assert.equal(rays[4].objectId, 'chair');
  close(rays[4].end.y, 3.38);
  close(rays[4].end.z, 0.645);
});

test('45 degree sun in an empty room travels one sill-relative sample height horizontally', () => {
  const scene = studio();
  scene.furniture = [];
  for (const azimuthDeg of [0, 270, 360]) {
    const { rays, floorHits } = probeEnvironment(scene, { azimuthDeg, elevationDeg: 45 }).sun;
    assert.equal(rays.length, 9);
    assert.equal(floorHits, 9);
    const { windowId, start, end } = rays[4];
    const west = azimuthDeg === 270;
    assert.equal(windowId, west ? 'lane' : 'garden');
    close(start.x, west ? 0 : 2.21);
    close(start.y, west ? 2.17 : 4.4);
    close(start.z, west ? 1.55 : 1.665);
    close(end.x, west ? start.z : start.x);
    close(end.y, west ? start.y : start.y - start.z);
    assert.equal(end.z, 0);
  }
  const low = probeEnvironment(scene, { azimuthDeg: 0, elevationDeg: 5 }).sun;
  assert.equal(low.wallHits, 9);
  for (const r of low.rays) close(r.end.y, 0);
});

test('clear closed glass transmits sun while shades, night and grazing angles suppress rays', () => {
  const scene = studio();
  const baseline = probeEnvironment(scene);
  const shaded = probeEnvironment(scene, { shaded: ['garden'] });
  assert.deepEqual(shaded.air, baseline.air);
  assert.equal(shaded.sun.windows[0].status, 'shaded');
  assert.equal(shaded.sun.rays.length, 9);
  assert.ok(shaded.sun.rays.every(r => r.windowId === 'lane'));
  scene.windows[0].open = 0;
  assert.deepEqual(probeEnvironment(scene).sun, baseline.sun);
  for (const elevationDeg of [-10, 0, 90]) {
    const { sun } = probeEnvironment(scene, { elevationDeg });
    assert.equal(sun.rays.length, 0);
    assert.equal(sun.windows[0].status, elevationDeg <= 0 ? 'night' : 'facing-away');
  }
  assert.equal(probeEnvironment(scene, { azimuthDeg: 135 }).sun.rays.length, 0);
});

test('two equal 1 m² openings share a 1.2 Pa drop equally and reverse with pressure', () => {
  const scene = studio();
  for (const w of scene.windows) Object.assign(w, { width: 1, height: 1, open: 1 });
  const forward = probeEnvironment(scene, { deltaPa: 1.2 }).air;
  close(forward.effectiveAreaM2, Math.SQRT1_2);
  close(forward.flowM3s, 0.6);
  assert.deepEqual([forward.inlet, forward.outlet], ['garden', 'lane']);
  const reverse = probeEnvironment(scene, { deltaPa: -1.2 }).air;
  close(reverse.flowM3s, -0.6);
  assert.deepEqual([reverse.inlet, reverse.outlet], ['lane', 'garden']);
  close(probeEnvironment(scene, { deltaPa: 4.8 }).air.flowM3s, 1.2);
});

test('unequal fractional openings add pressure losses, either closure or no pressure stops flow', () => {
  const scene = studio();
  const { air } = probeEnvironment(scene);
  close(air.northAreaM2, 2.20545);
  close(air.westAreaM2, 0.97328);
  const drops = [air.northAreaM2, air.westAreaM2].map(area =>
    air.densityKgM3 / 2 * (air.flowM3s / (area * air.cd)) ** 2);
  close(drops[0] + drops[1], 2);
  assert.equal(probeEnvironment(scene, { deltaPa: 0 }).air.flowM3s, 0);
  for (const index of [0, 1]) {
    const closed = studio();
    closed.windows[index].open = 0;
    const stopped = probeEnvironment(closed, { deltaPa: -2 }).air;
    assert.deepEqual([stopped.effectiveAreaM2, stopped.flowM3s, stopped.inlet, stopped.outlet], [0, 0, null, null]);
  }
});

test('reject unsupported layouts, malformed dimensions and invalid controls', () => {
  const scene = studio();
  assert.throws(() => probeEnvironment(scene, { elevationDeg: 91 }), /elevationDeg/);
  assert.throws(() => probeEnvironment(scene, { azimuthDeg: -1 }), /azimuthDeg/);
  assert.throws(() => probeEnvironment(scene, { deltaPa: NaN }), /deltaPa/);
  assert.throws(() => probeEnvironment(scene, { shaded: ['desk'] }), /window IDs/);
  scene.windows[1].wall = 'east';
  assert.throws(() => probeEnvironment(scene), /north window/);
  scene.windows[1].wall = 'west';
  scene.windows[0].open = 1.1;
  assert.throws(() => probeEnvironment(scene), /open/);
  scene.windows[0].offset = 5;
  assert.throws(() => probeEnvironment(scene), /offset/);
  scene.furniture[0].h = -1;
  scene.windows = studio().windows;
  assert.throws(() => probeEnvironment(scene), /positive finite/);
});
