// Metres. Origin: interior southwest corner. The south door swings north from its west hinge.
/** @typedef {{x:number,y:number}} Point */
/** @typedef {Point & {id:string,w:number,d:number,h:number}} Box */
/** @typedef {{id:string, wall:"north"|"west",offset:number,width:number,sill:number,height:number,open:number}} Opening */
/** @typedef {{name:string, unit:"m", room:{width:number, depth:number, height:number},
 * door:{x:number,width:number,height:number}, person:{radius:number,height:number},
 * windows:Opening[], furniture:Box[], targets:(Point & {id:string})[]}} Studio */

const EPS = 1e-8;
const STEP = 0.05;
/** @param {unknown} n @param {string} field @param {boolean} [zero] */
function length(n, field, zero = false) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || (!zero && !n))
    throw new Error('Invalid dimension: ' + field);
}

/** @param {Studio} s */
export function validate(s) {
  if (s.unit !== 'm' || typeof s.name !== 'string' || !s.name.trim()) throw new Error('Use a name and unit "m"');
  const {room, door, person} = s;
  length(room.width,'width'); length(room.depth,'depth'); length(room.height,'height');
  if (room.width > 30 || room.depth > 30) throw new Error('Maximum room size is 30 × 30 m');
  length(person.radius,'radius'); length(person.height,'person.height');
  length(door.x,'door.x',true); length(door.width,'door.width'); length(door.height,'door.height');
  if (door.x + door.width > room.width + EPS || door.height > room.height + EPS)
    throw new Error('Door outside south wall');
  if (!Array.isArray(s.furniture) || !Array.isArray(s.targets) || !s.targets.length ||
      !Array.isArray(s.windows) || s.windows.length !== 2 ||
      !['north','west'].every(w => s.windows.some(o => o.wall === w)))
    throw new Error('Expected furniture, targets and one window on each of north and west walls');
  const ids = new Set();
  for (const item of [...s.windows,...s.furniture,...s.targets]) {
    if (typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)) throw new Error('Missing or duplicate ID');
    ids.add(item.id);
  }
  for (const w of s.windows) {
    length(w.offset,'offset',true); length(w.sill,'sill',true);
    length(w.width,'window.width'); length(w.height,'window.height'); length(w.open,'open',true);
    const span = w.wall === 'north' ? room.width : room.depth;
    if (w.open > 1 || w.offset+w.width > span+EPS || w.sill+w.height > room.height+EPS)
      throw new Error('Invalid window: ' + w.id);
  }
  for (const p of [...s.furniture,...s.targets]) {
    length(p.x,p.id+'.x',true); length(p.y,p.id+'.y',true);
  }
  for (const b of s.furniture) {
    length(b.w,b.id+'.w'); length(b.d,b.id+'.d'); length(b.h,b.id+'.h');
  }
}

/** @param {Studio} s @param {Box} b */
function inSwing(s,b) {
  // Closest point of the rectangle in the NE quadrant of the hinge.
  const {x,width} = s.door;
  return b.x+b.w > x+EPS && Math.hypot(Math.max(0,b.x-x),b.y) < width-EPS;
}

/** @param {Studio} s */
export function checkLayout(s) {
  validate(s);
  const {person,room,door,furniture} = s;
  const r = person.radius;
  /** @type {{code:string,ids:string[]}[]} */
  const issues = [];
  /** @param {string} code @param {string[]} ids */
  const fail = (code,...ids) => issues.push({code,ids});
  if (door.width < 2*r-EPS || door.height < person.height-EPS || room.height < person.height-EPS)
    fail('ENTRY_CLEARANCE');
  if (door.width > room.depth+EPS) fail('DOOR_DEPTH');
  for (const [i,b] of furniture.entries()) {
    if (b.x+b.w > room.width+EPS || b.y+b.d > room.depth+EPS || b.h > room.height+EPS)
      fail('OUT_OF_ROOM',b.id);
    if (inSwing(s,b)) fail('DOOR_SWING',b.id);
    for (const a of furniture.slice(0,i))
      if (a.x < b.x+b.w-EPS && b.x < a.x+a.w-EPS && a.y < b.y+b.d-EPS && b.y < a.y+a.d-EPS)
        fail('OVERLAP',a.id,b.id);
  }

  // Conservative swept square around the person. A blocked swing invalidates entry.
  const barriers = [...furniture,{x:door.x,y:0,w:0,d:door.width}];
  /** @param {Point} a @param {Point} b */
  function clear(a,b) {
    const x0 = Math.min(a.x,b.x)-r, y0 = Math.min(a.y,b.y)-r;
    const x1 = Math.max(a.x,b.x)+r, y1 = Math.max(a.y,b.y)+r;
    return x0 >= -EPS && x1 <= room.width+EPS && y1 <= room.depth+EPS &&
      (y0 >= -EPS || (x0 >= door.x-EPS && x1 <= door.x+door.width+EPS)) &&
      !barriers.some(o => x0 < o.x+o.w-EPS && x1 > o.x+EPS && y0 < o.y+o.d-EPS && y1 > o.y+EPS);
  }
  const xEntry = door.x+door.width/2;
  const entry = {x:xEntry,y:r};
  const nx = Math.floor((room.width+EPS)/STEP)+1, ny = Math.floor((room.depth+EPS)/STEP)+1;
  const prev = new Int32Array(nx*ny).fill(-1);
  /** @type {number[]} */
  const queue = [];
  /** @param {number} id */
  const point = id => ({x:(id%nx)*STEP, y:Math.floor(id/nx)*STEP});
  // Link the exact threshold to adjacent grid points. Never teleport past a thin obstacle.
  if (!issues.some(e => ['ENTRY_CLEARANCE','DOOR_DEPTH','DOOR_SWING'].includes(e.code)) &&
      clear({x:xEntry,y:-r},entry)) {
    for (const x of [Math.floor(xEntry/STEP), Math.ceil(xEntry/STEP)]) {
      const id = Math.ceil((r-EPS)/STEP)*nx + x;
      if (id>=0 && id<prev.length && prev[id]===-1 && clear(entry,point(id))) {
        prev[id] = -2; queue.push(id);
      }
    }
  }
  for (let i=0; i<queue.length; i++) {
    const id = queue[i], p = point(id);
    for (const n of [id+1,id-1,id+nx,id-nx]) {
      if (n<0 || n>=prev.length || prev[n]!==-1) continue;
      const q = point(n);
      if (Math.abs(q.x-p.x)>STEP+EPS || q.y < r-EPS || !clear(p,q)) continue;
      prev[n] = id; queue.push(n);
    }
  }
  const routes = s.targets.map(t => {
    let n = queue.findIndex(id => {
      const p = point(id);
      return Math.abs(p.x-t.x)<=STEP+EPS && Math.abs(p.y-t.y)<=STEP+EPS && clear(p,t);
    });
    if (n<0 || t.y < r-EPS) {
      fail('UNREACHABLE',t.id);
      return {id:t.id,reachable:false,points:[]};
    }
    const path = [{x:t.x,y:t.y}];
    for(n=queue[n]; n>=0; n=prev[n]) path.push(point(n));
    path.push(entry,{x:xEntry,y:0});
    const points = path.reverse().map(p=>[+p.x.toFixed(4),+p.y.toFixed(4)]);
    return {id:t.id,reachable:true,points};
  });
  return {ok:!issues.length, stepM:STEP, issues, routes};
}
