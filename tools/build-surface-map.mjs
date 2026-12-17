// From the Lab root: node tools/build-surface-map.mjs
// Run after build-car-ao.mjs when changing any model. The same index order
// is used for both LODs. Neither the GLBs nor their atlases are modified.
import {readFileSync, writeFileSync} from 'node:fs';
import {inflateSync, deflateSync} from 'node:zlib';

const teams = ['user','mercedes','alpine','astonmartin','audi','haas',
  'cadillac','racingbulls','williams','ferrari','npc'];
const ao = inflateSync(readFileSync('assets/lab-car-ao.bin'));
let offset = 0;
const blocks = [];

function ramp(a,b,x) {
  const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// Coordinates measured on these exports, in metres, with +X forward,
// Z measured from the centreline and Y near zero at cockpit sill height.
// A short falloff avoids a hard boundary on a shared triangle.
function finishMask(x,y,z,mixed,fixedWheels) {
  // The Halo and its decals share a primitive with the body paint on
  // the RB22 and the single-atlas cars. Include the narrow centre post.
  const ring = ramp(-.26,-.12,x)*(1-ramp(.5,.64,x))*
    ramp(.108,.155,y)*(1-ramp(.27,.31,z));
  const post = ramp(.30,.39,x)*(1-ramp(.64,.70,x))*
    ramp(.106,.13,y)*(1-ramp(.04,.074,z));
  let mask = 1-.96*Math.max(ring,post);
  if (mixed) {
    // Unpainted tub and controls below the Halo, plus the carbon floor.
    const tub = ramp(-.34,-.22,x)*(1-ramp(.43,.51,x))*
      (1-ramp(.12,.155,z))*(1-ramp(.085,.13,y));
    const floor = (1-ramp(-.40,-.32,y))*(1-ramp(1.31,1.50,Math.abs(x)));
    mask = Math.min(mask,1-.98*tub,1-.93*floor);
  }
  if (fixedWheels) {
    // Mercedes and the seven additional atlas cars have no wheel
    // material or animation node. Fit the four local wheel cylinders.
    // Paint colour alone would make white lettering shiny on black rubber.
    const dx = x-(x>0?1.255:-1.70);
    const radius = Math.sqrt(dx*dx+(y+.197)*(y+.197));
    const wheel = ramp(.411,.442,z)*(1-ramp(.323,.35,radius));
    const tyre = ramp(.184,.215,radius);
    mask = Math.min(mask,1-wheel*(.78+.22*tyre));
  }
  return Math.round(255*mask);
}

for (const team of teams) {
  const bytes = inflateSync(readFileSync('assets/'+team+'_car_glb_deflate_b64.bin'));
  const size = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20,20+size));
  const nodes = team==='npc'?doc.nodes:doc.meshes.map((_,mesh)=>({mesh}));
  const forward = (team==='user' || team==='npc') ? 1 : -1;
  const sill = team==='npc' ? .50 : 0;
  const fixedWheels = !['user','npc','ferrari'].includes(team);
  let vertices=0, muted=0;
  for (const node of nodes) {
    if (node.mesh==null) continue;
    for (const p of doc.meshes[node.mesh].primitives) {
      if (p.indices==null || (team==='ferrari'&&!p.indices)) continue;
      const a = doc.accessors[p.attributes.POSITION];
      const v = doc.bufferViews[a.bufferView];
      if (a.type!=='VEC3'||a.componentType!==5126||v.byteStride||a.sparse ||
          ao.readUInt32LE(offset)!==doc.accessors[p.indices].count ||
          ao.readUInt32LE(offset+4)!==a.count || offset+8+a.count>ao.length)
        throw Error('AO or geometry layout mismatch for '+team);
      const xyz = new Float32Array(bytes.buffer,
        bytes.byteOffset+size+28+(v.byteOffset||0)+(a.byteOffset||0),3*a.count);
      const mixed = fixedWheels || (team==='user' && p.extras.animationGroup==='body');
      const material = doc.materials[p.material].name;
      // Dedicated wheel, interior and carbon materials use their own
      // roughness profiles. Apply this mask to paint and sponsor layers.
      const maskable = mixed || /^(redbull_paint|redbull_decals|sf25_paints|sf25_decals2?)$/.test(material);
      const pairs = Buffer.alloc(2*a.count);
      blocks.push(ao.subarray(offset,offset+8),pairs);
      offset+=8;
      for (let i=0;i<a.count;i++) {
        const k=3*i;
        const mask = maskable
          ? finishMask(forward*xyz[k],xyz[k+1]-sill,Math.abs(xyz[k+2]),mixed,fixedWheels)
          : 255;
        pairs[2*i]=ao[offset+i];
        pairs[2*i+1]=mask;
        if (mask<128) muted++;
      }
      offset+=a.count;
      vertices+=a.count;
    }
  }
  if (!muted || muted===vertices) throw Error('Check finish regions for '+team);
  console.log(team,{vertices,muted});
}
if (offset!==ao.length) throw Error('Unexpected trailing AO data');
writeFileSync('assets/lab-surface.bin', deflateSync(Buffer.concat(blocks),{level:9}));
