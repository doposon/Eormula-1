// Run with Node 22+ from the download branch root. Exercise the real
// circuit projection and capture the cube-pair uniforms without a GPU.
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {makeSilverstoneCircuit} from '../src/silverstone-gp.mjs';
import {prepareLighting} from '../lab-lighting.mjs';

const circuit=makeSilverstoneCircuit(JSON.parse(readFileSync('assets/silverstone-gp.json')));
const bytes=inflateSync(readFileSync('assets/lab-track-probes.bin'));
const count=bytes.readUInt32LE();
const locations=Array.from({length:count},(_,i)=>bytes.readFloatLE(4+i*4));
assert.equal(locations[0],0);
assert.ok(locations.every((v,i)=>v<circuit.length && (!i || v>locations[i-1])));

let active=0,probes=0,first,last,blend;
const gl=new Proxy({
  TEXTURE2:2,TEXTURE7:7,TEXTURE_CUBE_MAP:12,
  createTexture(){return probes++},
  getParameter(){return 8192},
  getUniformLocation(_,name){return name},
  getExtension(){return null},
  activeTexture(unit){active=unit},
  bindTexture(kind,texture){
    if(kind!==this.TEXTURE_CUBE_MAP)return;
    if(active===2)first=texture;
    if(active===7)last=texture;
  },
  uniform1f(name,value){if(name==='uProbeMix')blend=value}
},{get(o,k){return o[k]??(()=>{});}});
const realFetch=globalThis.fetch;
globalThis.fetch=async key=>new Response(readFileSync(key));
let apply;
try {
  apply=await prepareLighting(gl,[1],[],circuit);
} finally {
  globalThis.fetch=realFetch;
}

function sample(distance){
  const pos=circuit.poseAt(distance);
  apply({sun:1,lighting:true,reflections:true,shadow:true},[0,1,0],[0,0,0],pos.x,pos.z);
  assert.ok(blend>=0 && blend<=1 && first>=0 && first<count, 'Unbounded probe mix '+blend+' at '+distance);
  const visible=((distance%circuit.length)+circuit.length)%circuit.length;
  const a=locations[first],b=locations[first+1]??circuit.length;
  const t=Math.min(1,Math.max(0,(visible-a)/(b-a)));
  const atSeam=first===count-1 && visible<1e-5;
  assert.ok(atSeam || (visible>=a-1e-5 && visible<=b+1e-5),'Wrong probe pair at '+distance);
  assert.ok(Math.abs(blend-(atSeam?1:t*t*(3-2*t)))<1e-5,'Incorrect interpolation at '+distance);
  assert.equal(last,(first+1)%count);
  const state=Array(count).fill(0);
  state[first]=1-blend;
  state[last]=blend;
  return state;
}
let maxJump=0,previous;
// A grid start crosses the line with a nonzero segment hint. Include
// multiple laps and travel backwards across the seam before testing seeks.
const start=circuit.grid.at(-1).progress;
for(let d=start;d<2*circuit.length+600;d+=.5){
  const w=sample(d);
  if(previous)maxJump=Math.max(maxJump,...w.map((x,i)=>Math.abs(x-previous[i])));
  previous=w;
}
for(let d=500;d>-circuit.length-300;d-=2)sample(d);
for(const d of [0,3800,210,-190,340,2*circuit.length+270])sample(d);
assert.ok(maxJump<.01,'Probe blend jumped by more than one percentage point in half a metre');
for(let i=count-1;i>=0;i--){
  const d=locations[i];
  assert.ok(sample(d-.01)[i]>.99999 && sample(d+.01)[i]>.99999,'Probe boundary at '+d);
}
console.log({count,maxJump,length:circuit.length});
