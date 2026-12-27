/**
 * @typedef {{x:number, y:number, z:number}} Point
 * @typedef {{width:number, depth:number, height:number}} Room
 * @typedef {{id:string, wall:string, offset:number, width:number, sill:number, height:number, open:number}} Window
 * @typedef {{id:string, x:number, y:number, w:number, d:number, h:number}} Box
 * @typedef {{unit:string, room:Room, windows:Window[], furniture:Box[]}} Scene
 * @typedef {{azimuthDeg?:number, elevationDeg?:number, deltaPa?:number, shaded?:string[]}} Options
 * @typedef {{windowId:string, start:Point, end:Point, hit:'floor'|'wall'|'furniture', objectId:string|null}} Ray
 */

/** @param {number} n @param {number} min @param {number} max @param {string} name */
function range(n, min, max, name) {
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new RangeError(`${name} must be finite and in [${min}, ${max}]`);
  }
}

/** @param {Scene} scene @param {string[]} shaded */
function openings({ unit, room, windows, furniture }, shaded) {
  if (unit !== 'm' || !room || !Array.isArray(windows) || !Array.isArray(furniture)) {
    throw new TypeError('Expected a room in metres (unit "m"), windows and furniture arrays');
  }
  const { width, depth, height } = room;
  if (![width, depth, height].every(n => Number.isFinite(n) && n > 0)) {
    throw new RangeError('Expected positive finite room dimensions');
  }
  /** @type {Set<string>} */
  const ids = new Set();
  /** @param {string} id @param {number[]} dimensions */
  function check(id, ...dimensions) {
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) {
      throw new TypeError('Expected unique, nonempty object IDs');
    }
    ids.add(id);
    if (!dimensions.every(n => Number.isFinite(n) && n > 0)) {
      throw new RangeError(`${id}: expected positive finite dimensions`);
    }
  }
  const north = windows.find(w => w?.wall === 'north');
  const west = windows.find(w => w?.wall === 'west');
  if (windows.length !== 2 || !north || !west) {
    throw new TypeError('Expected exactly one north window and one west window');
  }
  for (const w of windows) {
    check(w.id, w.width, w.height);
    range(w.offset, 0, (w === north ? width : depth) - w.width + 1e-9, 'offset');
    range(w.sill, 0, height - w.height + 1e-9, 'sill');
    range(w.open, 0, 1, 'open');
  }
  if (!Array.isArray(shaded) || shaded.some(id => !ids.has(id))) {
    throw new TypeError('shaded must be an array of window IDs');
  }
  for (const b of furniture) {
    check(b?.id, b?.w, b?.d, b?.h);
    range(b.x, 0, width - b.w + 1e-9, 'furniture x');
    range(b.y, 0, depth - b.d + 1e-9, 'furniture y');
    range(b.h, 0, height, 'furniture height');
  }
  return { north, west };
}

/** Distance to the room boundary in one dimension.
 * @param {number} origin @param {number} direction @param {number} limit
 */
function exit(origin, direction, limit) {
  if (direction === 0) return Infinity;
  return ((direction > 0 ? limit : 0) - origin) / direction;
}

/** Intersect a downward ray with a solid, floor-based box using three slabs.
 * @param {Point} p @param {Point} d @param {Box} b
 */
function boxDistance(p, d, b) {
  let near = Math.max(0, (b.h - p.z) / d.z);
  let far = -p.z / d.z;
  for (const [origin, direction, low, size] of [[p.x, d.x, b.x, b.w], [p.y, d.y, b.y, b.d]]) {
    if (direction === 0) {
      if (origin < low || origin > low + size) return Infinity;
    } else {
      const a = (low - origin) / direction;
      const c = (low + size - origin) / direction;
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
  }
  return near <= far ? near : Infinity;
}

/** @param {Scene} scene @param {string} windowId @param {Point} start @param {Point} d @returns {Ray} */
function trace({ room, furniture }, windowId, start, d) {
  const floor = -start.z / d.z;
  let t = Math.min(floor, exit(start.x, d.x, room.width), exit(start.y, d.y, room.depth));
  let objectId = null;
  for (const b of furniture) {
    const distance = boxDistance(start, d, b);
    if (distance < t) {
      objectId = b.id;
      t = distance;
    }
  }
  const hit = objectId ? 'furniture' : t === floor ? 'floor' : 'wall';
  const end = { x: start.x + d.x * t, y: start.y + d.y * t, z: t === floor ? 0 : start.z + d.z * t };
  return { windowId, start, end, hit, objectId };
}

/**
 * Direct sunlight only. +x east, +y north, +z up. Azimuth is clockwise from
 * north. Trace a 3 by 3 grid of cell centres per sun-facing aperture. Clear
 * closed glass transmits rays. A shade blocks light without changing airflow.
 * Each ray stops at the first solid furniture box, floor or room boundary.
 * No glass losses, frames, reflected light, exterior obstacles or lux estimate.
 *
 * Steady two-opening model: deltaPa = north minus west exterior pressure.
 * Positive flowM3s means north to west. Assume constant density, uniform
 * pressure at each opening and a closed door. No buoyancy, leakage or CFD.
 *
 * @param {Scene} scene
 * @param {Options} [options]
 */
export function probeEnvironment(scene, options = {}) {
  const { azimuthDeg = 315, elevationDeg = 40, deltaPa = 2, shaded = [] } = options;
  range(azimuthDeg, 0, 360, 'azimuthDeg');
  range(elevationDeg, -90, 90, 'elevationDeg');
  if (!Number.isFinite(deltaPa)) throw new RangeError('deltaPa must be finite');
  const { north, west } = openings(scene, shaded);
  const az = azimuthDeg * Math.PI / 180;
  const el = elevationDeg * Math.PI / 180;
  // Avoid spurious rays through walls parallel to cardinal sun directions.
  /** @param {number} n */
  const snap = n => Math.abs(n) < 1e-12 ? 0 : n;
  const d = { x: snap(-Math.sin(az) * Math.cos(el)), y: snap(-Math.cos(az) * Math.cos(el)), z: -Math.sin(el) };
  /** @type {Ray[]} */
  const rays = [];
  const windows = [north, west].map(w => {
    const facesSun = w === north ? d.y < 0 : d.x > 0;
    const status = elevationDeg <= 0 ? 'night' : !facesSun ? 'facing-away' : shaded.includes(w.id) ? 'shaded' : 'lit';
    if (status === 'lit') {
      for (const i of [1, 3, 5]) {
        const u = w.offset + w.width * i / 6;
        for (const j of [1, 3, 5]) {
          const z = w.sill + w.height * j / 6;
          const start = w === north ? { x: u, y: scene.room.depth, z } : { x: 0, y: u, z };
          rays.push(trace(scene, w.id, start, d));
        }
      }
    }
    return { windowId: w.id, status };
  });
  const sun = {
    azimuthDeg, elevationDeg, windows, rays,
    floorHits: rays.filter(r => r.hit === 'floor').length,
    furnitureHits: rays.filter(r => r.hit === 'furniture').length,
    wallHits: rays.filter(r => r.hit === 'wall').length
  };

  // The two pressure drops add at the same volume flow, so 1/Ae² = 1/An² + 1/Aw².
  const northAreaM2 = north.width * north.height * north.open;
  const westAreaM2 = west.width * west.height * west.open;
  const effectiveAreaM2 = northAreaM2 && westAreaM2 ? 1 / Math.hypot(1 / northAreaM2, 1 / westAreaM2) : 0;
  const cd = 0.6;
  const densityKgM3 = 1.2;
  const flowM3s = !effectiveAreaM2 || !deltaPa ? 0 :
    Math.sign(deltaPa) * cd * effectiveAreaM2 * Math.sqrt(2 / densityKgM3) * Math.sqrt(Math.abs(deltaPa));
  if (![northAreaM2, westAreaM2, effectiveAreaM2, flowM3s].every(Number.isFinite)) {
    throw new RangeError('Opening dimensions or flow exceed numerical limits');
  }
  const air = {
    deltaPa, northAreaM2, westAreaM2, effectiveAreaM2, cd, densityKgM3, flowM3s,
    inlet: flowM3s === 0 ? null : flowM3s > 0 ? north.id : west.id,
    outlet: flowM3s === 0 ? null : flowM3s > 0 ? west.id : north.id
  };
  return { sun, air };
}
