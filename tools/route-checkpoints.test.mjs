import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createRouteCheckpoints} from '../src/route-checkpoints.mjs';
import {makeSilverstoneCircuit} from '../src/silverstone-gp.mjs';

const circuit=makeSilverstoneCircuit(JSON.parse(readFileSync(new URL('../assets/silverstone-gp.json',import.meta.url))));
const create=()=>createRouteCheckpoints(circuit,(x,z)=>circuit.project(x,z).distance<7,[746,899]);
function drive(route,lane,skip){
 let last=circuit.poseAt(0,lane),skipped=0;
 for(let s=2;s<circuit.length;s+=2){
  if(skip&&s>766&&s<971)continue;
  const point=circuit.poseAt(s,lane);
  const steps=Math.ceil(Math.hypot(point.x-last.x,point.z-last.z)/2);
  let from=last;
  for(let i=1;i<=steps;i++){
   const to={x:last.x+(point.x-last.x)*i/steps,z:last.z+(point.z-last.z)*i/steps};
   skipped+=route.observe(from,to);
   from=to;
  }
  last=point;
 }
 return skipped;
}

test('a full Silverstone lap passes all checkpoints on inside and outside lines',()=>{
 for(const lane of [-6,0,6]){
  const route=create();
  assert.equal(route.finish().started,false);
  assert.equal(drive(route,lane,false),0);
  assert.deepEqual(route.finish(),{started:true,missed:0,coverage:1});
 }
});

test('cutting The Loop skips gates as one incident and a new lap starts clean',()=>{
 const route=create();
 route.finish();
 const skipped=drive(route,0,true),result=route.finish();
 assert.ok(skipped>=2);
 assert.equal(result.missed,skipped);
 assert.equal(drive(route,0,false),0);
 assert.equal(route.finish().missed,0);
});

test('re-crossing the timing line or travelling backwards does not credit checkpoints',()=>{
 const route=create();
 route.finish();
 const missed=route.finish().missed;
 for(let s=circuit.length;s>0;s-=2)route.observe(circuit.poseAt(s),circuit.poseAt(s-2));
 assert.deepEqual(route.finish(),{started:true,missed,coverage:0});
});
