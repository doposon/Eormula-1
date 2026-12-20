// Run from release root with node tools/check-spray.mjs.
import assert from 'node:assert/strict';
import {aggregateBytes} from '../lab-lighting.mjs';
import {rearJets,sampleTrail,waterSampler} from '../lab-spray.mjs';
import {makeSilverstoneCircuit} from '../src/silverstone-gp.mjs';
import {readFileSync} from 'node:fs';

const samples=[
  {t:4,x:7,z:9,speed:14,heading:Math.PI-.1},
  {t:5,x:2,z:8,speed:10,heading:-Math.PI+.1}
];
assert.equal(sampleTrail([],0),null);
assert.equal(sampleTrail(samples,3.9),null);
const middle=sampleTrail(samples,4.5);
assert.equal(middle.x,4.5);
assert.equal(middle.z,8.5);
assert.equal(middle.speed,12);
assert.ok(Math.abs(middle.heading-Math.PI)<1e-6);
assert.equal(sampleTrail(samples,5).speed,10);
assert.equal(sampleTrail(samples.slice(0,1),4).speed,14);

const road=makeSilverstoneCircuit(JSON.parse(readFileSync('assets/silverstone-gp.json')));
const water=waterSampler(aggregateBytes());
let high=0,low=Infinity;
for(let s=0;s<road.length;s+=5){
  const {x,z}=road.poseAt(s);
  const levels=[0,.25,.6,1].map(r=>water(x,z,r,3));
  assert.equal(levels[0],0);
  for(let i=1;i<4;i++)assert.ok(levels[i]>levels[i-1]);
  assert.ok(levels[3]>water(x,z,1,.71));
  high=Math.max(high,levels[3]);low=Math.min(low,levels[3]);
}
assert.ok(high-low>.5);
console.log('Spray sampling checks passed', {low,high});

// Compare by birth time. Emissions must move between slots without
// rerolling their shape or locking to the opposite wheel's clock.
function packets(t,side,seed=35){
  const result=[];
  rearJets(t,seed,side,(age,period,kick,fan,weight,noise)=>{
    assert.ok(age>0 && age<9*period);
    assert.ok(weight>0 && weight<=1.02);
    for(const n of [kick,fan,noise])assert.ok(n>=0 && n<1);
    result.push({birth:t-age,kick,fan,weight,noise});
  });
  assert.ok(result.length>=7 && result.length<=9);
  return result;
}
for(let i=0;i<22;i++){
  const seed=35+13*i;
  const left=packets(0,-1,seed),right=packets(0,1,seed);
  assert.notEqual(left[0].birth,right[0].birth);
  const next=packets(.02,-1,seed);
  assert.ok(next[0].birth>left[0].birth);
  for(const p of left.slice(0,5)){
    const q=next.find(q=>Math.abs(q.birth-p.birth)<1e-8);
    assert.ok(q);
    assert.deepEqual([q.kick,q.fan,q.noise],[p.kick,p.fan,p.noise]);
    assert.ok(q.weight<p.weight || p===left[0]);
  }
  assert.deepEqual(packets(0,-1,seed),left);
}
console.log('Independent rear tyre emission and seek checks passed');
