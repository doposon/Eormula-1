// Run from release root with node tools/check-spray.mjs.
import assert from 'node:assert/strict';
import {aggregateBytes} from '../lab-lighting.mjs';
import {frontJets,rearJets,sampleTrail,waterSampler} from '../lab-spray.mjs';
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

// Resolve the full footprint into the current car frame, including the
// upper mist. Check both lock directions and the wrap at the finish line.
function frontStream(time,side,progress,speed,spread=1,lift=1){
  const car=road.poseAt(progress),c=Math.cos(car.heading),s=Math.sin(car.heading);
  const packets=[];
  frontJets(time,35,side,car,1.22,-1.615,speed,spread,lift,
    age=>road.poseAt(progress-speed*age),
    ({back,x,z,angle,length,width,weight,curl,curlY,curlHeight,curlWidth,tilt,lateral})=>{
      const along=(x-car.x)*c+(z-car.z)*s;
      const across=(z-car.z)*c-(x-car.x)*s;
      assert.ok(Math.abs(along+back-1.22)<1e-6);
      assert.ok(side*across>.4 && side*across<1.6);
      assert.ok(along+Math.max(length,width,curlWidth)<1.22);
      assert.ok(curl>=0 && curl<=.75 && curlY>=.08 && curlY+Math.hypot(curlHeight,tilt*length)<=.630001);
      assert.ok(side*(across+lateral)>.35 && side*(across+lateral)<1.8);
      assert.ok(Math.abs(angle-car.heading)<.2);
      packets.push({x,z,weight,curl,curlY,tilt,lateral,angle,back,length});
    });
  return packets;
}
assert.equal(frontStream(0,1,0,0).length,0);
for(const side of [-1,1]){
  for(const progress of [0,240,490,744,775,888,932,road.length-1]){
    for(let tick=0;tick<50;tick++){
      const stream=frontStream(tick/50,side,progress,43,2,2);
      assert.ok(stream.some(p=>p.back<.7 && p.curl>0));
      assert.ok(stream.some(p=>p.back+p.length>2.835 && p.weight>.06));
      // The fine spray rises just behind the wheel, rolls over next
      // to the inlet and drops away before the rear axle.
      assert.ok(stream.some(p=>p.back<.82 && p.tilt>0 && p.curl>0));
      assert.ok(stream.some(p=>p.back<1.45 && p.curlY>.24 && p.curl>.15));
      assert.ok(stream.some(p=>p.back>1.5 && p.tilt<0 && p.curl>.05));
      assert.ok(stream.filter(p=>p.back>2.9).every(p=>p.curl<.12));
      assert.ok(stream[0].curlY<.46);
    }
  }
  const a=frontStream(0,side,750,43);
  assert.notDeepEqual(a,frontStream(.02,side,750,43));
  assert.deepEqual(a,frontStream(0,side,750,43));
  const slow=frontStream(0,side,750,5);
  assert.ok(slow.every(p=>p.curlY<.2 && p.curl<.1));
  const sameWheel=frontStream(.002,side,750,43);
  assert.ok(a.some(p=>sameWheel.some(q=>q.back>p.back && q.back-p.back<.06 &&
      q.curlY!==p.curlY && q.lateral!==p.lateral)));
  assert.ok(a.some(p=>Math.abs(p.angle-road.poseAt(750).heading)>.005));
}
console.log('Front spray bounds, wake overlap and cornering checks passed');
