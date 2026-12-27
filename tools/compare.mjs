import {readFileSync,writeFileSync} from 'node:fs';
import {checkLayout} from '../skills/habitable-3d/scripts/layout.mjs';

/** @param {string} key @param {number} dx */
function panel(key,dx) {
  /** @type {Parameters<typeof checkLayout>[0]} */
  const scene=JSON.parse(readFileSync(new URL('../examples/'+key+'.json',import.meta.url),'utf8'));
  const result=checkLayout(scene);
  const ink=result.ok?'#08665a':'#b93f1d';
  const count=result.routes.filter(r=>r.reachable).length;
  const {room,door}=scene;
  const scale=80, w=room.width*scale, h=room.depth*scale, x=door.x*scale, r=door.width*scale;
  const elements=[
    '<g transform="translate('+dx+',90)">',
    '<text fill="'+ink+'" font-size="23" x="0" y="-34" font-weight="700">'+
    (result.ok?'Clear entrance':'Blocked entrance')+'</text>',
    '<text x="'+w+'" y="-34" font-size="18" text-anchor="end">'+count+' of '+scene.targets.length+' reachable</text>',
    '<rect width="'+w+'" height="'+h+'" fill="#fffdf7"/>',
    '<path stroke="#303e3a" stroke-width="7" fill="none" d="M'+x+' '+h+' H0 V0 H'+w+' V'+h+' H'+(x+r)+'"/>',
    '<path d="M'+x+' '+h+' v-'+r+' a'+r+' '+r+' 0 0 1 '+r+' '+r+' Z" fill="'+ink+'" fill-opacity=".1" stroke="'+ink+'" stroke-dasharray="4 3"/>',
    '<path d="M'+x+' '+h+' v-'+r+'" stroke="'+ink+'" stroke-width="5"/>'
  ];
  for (const o of scene.windows){
    const d=o.wall==='north'?'M'+o.offset*scale+' 0 h'+o.width*scale:'M0 '+(h-o.offset*scale)+' v-'+o.width*scale;
    elements.push('<path d="'+d+'" stroke="#94c6ce" stroke-width="8"/>');
  }
  for (const b of scene.furniture) {
    const highlight=b.id==='chest', X=b.x*scale, Y=h-(b.y+b.d)*scale;
    elements.push('<rect rx="4" x="'+X+'" y="'+Y+'" width="'+b.w*scale+'" height="'+b.d*scale+
      '" fill="'+(highlight?ink:'#dfd3bd')+'"/>');
    if(b.w>.85)elements.push('<text font-size="15" text-anchor="middle" x="'+(X+b.w*scale/2)+'" y="'+(Y+b.d*scale/2+5)+'" fill="'+
      (highlight?'#fff':'#443b32')+'">'+b.id.replace(/[^a-z]/gi,'')+'</text>');
  }
  for (const path of result.routes) {
    if(path.reachable)elements.push('<polyline fill="none" stroke="'+ink+'" stroke-width="3.5" stroke-linejoin="round" points="'+
      path.points.map(([a,b])=>Math.round(a*scale)+','+Math.round(h-b*scale)).join(' ')+'"/>');
  }
  for(const t of scene.targets){
    const X=t.x*scale,Y=h-t.y*scale;
    elements.push('<circle cx="'+X+'" cy="'+Y+'" r="8" stroke="'+ink+'" fill="#fffdf7" stroke-width="3"/>',
      '<circle cx="'+X+'" cy="'+Y+'" r="3" fill="'+ink+'"/>');
  }
  elements.push('<text y="'+(h+44)+'" x="0" font-size="17" fill="'+ink+'">'+
    (result.ok?'Entry to reading seat, desk and bedside':'DOOR_SWING · chest inside the opening arc')+'</text></g>');
  return elements.join('\n').replace(/\d+\.\d{4,}/g,n=>String(+Number(n).toFixed(3)));
}
const svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 526" width="1080" height="526" font-family="Arial, sans-serif" fill="#303e3a">',
  '<title>Moving the chest clears three paths in the studio</title>',
  '<rect width="1080" height="526" fill="#f1eee6"/>',panel('blocked',48),panel('studio',568),'</svg>'].join('\n');
writeFileSync(new URL('../docs/entry.svg',import.meta.url),svg+'\n');
