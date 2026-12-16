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
  assert.ok(blend>=0 && blend<=1 && first>=0 && first<count);
  assert.equal(last,(first+1)%count);
  const state=Array(count).fill(0);
  state[first]=1-blend;
  state[last]=blend;
  return state;
}
let maxJump=0,previous;
for(let d=0;d<circuit.length+2;d+=.5){
  const w=sample(d);
  if(previous)maxJump=Math.max(maxJump,...w.map((x,i)=>Math.abs(x-previous[i])));
  previous=w;
}
assert.ok(maxJump<.01,'Probe blend jumped by more than one percentage point in half a metre');
for(let i=count-1;i>=0;i--){
  const d=locations[i];
  assert.ok(sample(d-.01)[i]>.99999 && sample(d+.01)[i]>.99999,'Probe boundary at '+d);
}
console.log({count,maxJump,length:circuit.length});
