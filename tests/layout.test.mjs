import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLayout } from '../skills/habitable-3d/scripts/layout.mjs';

/** @param {string} path */
const file=path=>fileURLToPath(new URL('../'+path,import.meta.url));
/** @returns {Parameters<typeof checkLayout>[0]} */
const room=(key='studio')=>JSON.parse(readFileSync(file('examples/'+key+'.json'),'utf8'));

test('three routes start at the threshold, end on target and keep furniture clearance',()=>{
  const s=room(), a=checkLayout(s);
  assert.equal(a.ok,true);
  assert.equal(a.routes.length,3);
  for (const [i,r] of a.routes.entries()) {
    assert.deepEqual(r.points[0],[1.375,0]);
    assert.deepEqual(r.points.at(-1),[s.targets[i].x,s.targets[i].y]);
    for (const [x,y] of r.points) {
      const margin=s.person.radius-1e-7;
      for (const b of s.furniture)
        assert.ok(x<=b.x-margin || x>=b.x+b.w+margin || y<=b.y-margin || y>=b.y+b.d+margin);
    }
  }
});
test('a chest inside the door arc breaks entry, moving only the chest fixes it',()=>{
  const s=room('blocked'), a=checkLayout(s);
  assert.deepEqual(a.issues[0],{code:'DOOR_SWING',ids:['chest']});
  assert.equal(a.routes.filter(t=>t.reachable).length,0);
  const b=s.furniture.find(f=>f.id==='chest'); assert.ok(b);
  Object.assign(b,{x:4.1,y:0.13});
  assert.deepEqual(s,room());
  assert.equal(checkLayout(s).ok,true);
});
test('a thin divider cannot be crossed between grid samples',()=>{
  const s=room();
  s.furniture=[{id:'wall',x:0,y:1.314,w:s.room.width,d:0.001,h:2}];
  s.targets.push({id:'foyer',x:1.4,y:0.7});
  assert.deepEqual(checkLayout(s).routes.map(r=>r.reachable),[false,false,false,true]);
});
test('a stool beyond the door arc is clear even inside its bounding square',()=>{
  const s=room();
  s.furniture=[{id:'stool',x:1.76,y:0.91,w:0.09,d:0.08,h:0.5}];
  assert.ok(!checkLayout(s).issues.some(i=>i.code==='DOOR_SWING'));
});
test('entry requires width and head clearance',()=>{
  for (const mod of [{width:0.59},{height:1.69}]) {
    const s=room(); Object.assign(s.door,mod);
    assert.equal(checkLayout(s).issues[0].code,'ENTRY_CLEARANCE');
  }
});
test('overlap and out-of-room bounds are separate issues',()=>{
  const s=room();
  s.furniture[0].x=4.8;
  s.furniture.push({...s.furniture[1],id:'copy'});
  const codes=checkLayout(s).issues.map(i=>i.code);
  assert.ok(codes.includes('OVERLAP') && codes.includes('OUT_OF_ROOM'));
});
test('reject duplicate IDs, impossible opening, invalid unit and oversize grid',()=>{
  const s=room(); s.windows[0].id='bed'; assert.throws(()=>checkLayout(s),/duplicate/);
  const t=room(); t.windows[0].open=1.01; assert.throws(()=>checkLayout(t),/window/);
  assert.throws(()=>checkLayout(Object.assign(room(),{unit:'ft'})),/unit/);
  const huge=room(); huge.room.width=10000; assert.throws(()=>checkLayout(huge),/Maximum/);
});
test('CLI status distinguishes success, obstruction and invalid input',()=>{
  for(const [path,status] of [['examples/studio.json',0],['examples/blocked.json',1],['package.json',2]]) {
    const child=spawnSync(process.execPath,[file('skills/habitable-3d/scripts/check.mjs'),file(String(path))],{encoding:'utf8'});
    assert.equal(child.status,status);
    assert.ok(JSON.parse(status===2 ? child.stderr : child.stdout));
  }
});
test('isolated install works across directories and never overwrites a different skill',()=>{
  const temp=mkdtempSync(join(tmpdir(),'room-test-'));
  const opts={cwd:temp,env:{...process.env,CODEX_HOME:temp}};
  const install=()=>spawnSync(process.execPath,[file('tools/install.mjs')],opts);
  try {
    assert.equal(install().status,0);
    assert.equal(install().status,0);
    const skill=join(temp,'skills/habitable-3d');
    const run=spawnSync(process.execPath,[join(skill,'scripts/check.mjs'),file('examples/studio.json')],opts);
    assert.equal(run.status,0);
    const path=join(skill,'SKILL.md');
    writeFileSync(path,'personal edition');
    assert.equal(install().status,1);
    assert.equal(readFileSync(path,'utf8'),'personal edition');
  } finally { rmSync(temp,{recursive:true,force:true}); }
});
test('GLB snapshot is self-contained and exposes the scene furniture by ID',()=>{
  const b=readFileSync(file('examples/studio.glb'));
  assert.equal(b.toString('utf8',0,4),'glTF');
  assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);
  const end=20+b.readUInt32LE(12);
  const model=JSON.parse(b.toString('utf8',20,end));
  assert.equal(model.buffers.length,1);
  assert.equal(model.buffers[0].uri,undefined);
  assert.equal(model.buffers[0].byteLength,b.length-end-8);
  for(const box of room().furniture)
    assert.ok(model.nodes.some(/** @param {{name:string}} n */ n=>n.name===box.id));
});
