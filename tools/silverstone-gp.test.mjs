import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {engineAcceleration,fullThrottleSpeed,silverstoneGroundSpeed,makeSilverstoneCircuit, prepareSilverstoneTraffic, advanceSilverstoneCar} from '../src/silverstone-gp.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const geometry = JSON.parse(read('assets/silverstone-gp.json'));
const track = makeSilverstoneCircuit(geometry);
const {length, grid, poseAt, project} = track;
assert.ok(length > 5880 && length < 5900);
assert.equal(new Set(grid.map(slot => slot.marker)).size, 22);
for (const [index, slot] of grid.entries()) {
  const {translation, name} = geometry.nodes[index];
  assert.equal(name, slot.marker);
  assert.equal(slot.pose.x, translation[0]);
  assert.equal(slot.pose.y, translation[1]);
  assert.equal(slot.pose.z, translation[2]);
  const p = poseAt(slot.progress, slot.lane);
  assert.ok(Math.hypot(p.x-slot.pose.x, p.z-slot.pose.z) < .001);
  assert.ok(Math.abs(p.heading-slot.pose.heading) < .01);
  if (index) assert.ok(Math.abs(grid[index-1].progress-slot.progress-8) < .25);
}
for (const [s,x,z] of [[0,-356,201],[500,39,-12],[1000,348,-119],
  [2000,-284,-505],[3000,360,-804],[4000,418,111],[5000,-132,809],[5500,-469,532]]) {
  const p = poseAt(s);
  assert.ok(Math.hypot(p.x-x,p.z-z) < 5);
}
let hint = -200;
for (let s = hint; s < length+50; s += 2.5) {
  const p = poseAt(s, 2.5);
  hint = project(p.x,p.z,hint).progress;
  assert.ok(Math.abs(hint-s) < .2);
}

const game = read('silverstone-race.mjs');
for (const entry of ['index.html','silverstone-race.html']) {
  const chooser = read(entry).match(/<fieldset[^>]+id="grandPrixRaceLaps"[^>]*>([\s\S]*?)<\/fieldset>/)[1];
  assert.deepEqual([...chooser.matchAll(/value="(\d+)"/g)].map(match=>Number(match[1])),[2,3,5,10]);
  assert.match(chooser,/value="5" checked/);
}
function section(from, to) {
  const start = game.indexOf(from);
  const end = game.indexOf(to, start+1);
  assert.ok(start >= 0 && end > start);
  return game.slice(start,end);
}
const context = {
  document:{getElementById:()=>({hidden:true})},
  circuit:track, prepareSilverstoneTraffic, advanceSilverstoneCar, silverstoneGroundSpeed, selectedTrack:'silverstone',
  TOTAL:160+54*Math.PI, ARC:27*Math.PI, SW:80, L:40, R:27, ROAD:12, MAX_WORLD_SPEED:23, MAX_DASH_SPEED:340,
  tyreCompound:'medium', gameStarted:true, gamePaused:false, resumeCountdownActive:false, weatherKey:'sunny',
  WEATHER:{sunny:{grip:1}}, getSurfaceAt:()=> 'ROAD', gpRenderRaceHud(){},
  wheelOffsets:[[1.30,-.67],[1.30,.67],[-1.70,-.67],[-1.70,.67]], frontWheelSteer:0,
  recordMatchFrame(finish){context.finishRecorded=finish;}, gpCruise(){},raceEndOrbit(){}, clearDriveKeys(){}, fullTrack(){}, gpCompleteRace(){context.done=true;}
};
runInNewContext(section('const QUICK_FLYING_LAP', 'function qflResetAttempt') +
  section('function gpSetPace(', 'function gpCanDrive()') +
  section('function gpCanDrive()', 'function gpPrepareSession()') +
  section('function gpStepOpponent(', 'let labOptions,') +
  section('const venueContacts=', '// SURFACE_CONTACT_END') +
  section('const SILVERSTONE_FINISH_GEOMETRY =', 'function updateSilverstoneTiming(') +
  `
  globalThis.addSurface=(kind,positions)=>addVenueContact('silverstone',kind,positions);
  addVenueContact('silverstone','road',[-1500,0,-1500,1500,0,-1500,-1500,0,1500,1500,0,-1500,1500,0,1500,-1500,0,1500]);
  globalThis.begin = (silverstone, place) => {
    const roster = createGrandPrixRoster('ferrari');
    gpSetPace(roster,()=>.5,!!silverstone);
    const field = qflClassify(roster,{best:null}).map(row=>row.car);
    const player = field.pop();
    field.splice(place,0,player);
    grandPrix = {field, player, phase:'race', raceLaps:3, silverstone, elapsed:0, lastHud:0};
    gpSetRacePace(field,!!silverstone,()=>.5);
    field.forEach(gpResetDriver);
    field.forEach(car=>gpRecordSplit(car,0));
    return grandPrix;
  };
  `,context);
const oval = context.begin(null,1);
assert.equal(oval.field[0].progress,-3);
assert.equal(oval.field[1].lane,2);
for (const [a,b] of [[-2,1],[80,90],[160,170],[245,255],[326,335]]) {
  context.gpTrackRaceLap(oval,oval.player,a,b,b,true);
}
assert.equal(oval.player.laps,1);
for (const raceLaps of [2,3,5,10]) {
  const weekend = {silverstone:track,raceLaps};
  const car = {laps:raceLaps-2,lapStart:1000,nextSector:4,bestLap:Infinity,finishAt:null,splits:[]};
  context.gpTrackRaceLap(weekend,car,length-1,length+.1,86000);
  assert.equal(car.finishAt,null);
  car.nextSector=4;
  context.gpTrackRaceLap(weekend,car,2*length-1,2*length+.1,171000);
  assert.equal(car.finishAt,171000);
}

// A pole sitter who does not start must not block either staggered row.
const stalled = context.begin(track,0);
context.carX = stalled.player.pose.x;
context.carZ = stalled.player.pose.z;
context.carHeading = stalled.player.pose.heading;
context.carSpeed = 0;
context.WEATHER.sunny.grip = .66;
for (let i=0; i<900; i++) context.gpStep(.04,40);
assert.ok(stalled.field.slice(1).every(car => car.progress > 200));
assert.ok(stalled.player.progress < 0);
context.WEATHER.sunny.grip = 1;

const state = context.begin(track,21);
const player = state.player;
const lap = {history:[],best:null,bestAt:Infinity};
const times = () => context.qflClassify(state.field,lap).filter(r=>!r.car.player).map(r=>r.best);
const original = times();
lap.best = 200000;
lap.history = [200000,201000];
assert.deepEqual(times(),original);
assert.ok(Math.max(...original)<track.lapMs);
console.log('AI qualifying ms', Math.min(...original),Math.max(...original));
const leader = {progress:200,laps:0,finishAt:null,splits:[[100,2000],[200,4000]]};
const second = {progress:140,laps:0,finishAt:null,splits:[[100,3200],[140,4000]]};
const third = {progress:100,laps:0,finishAt:null};
assert.equal(context.gpInterval(second,leader,length,4000),'+1.2');
assert.equal(context.gpInterval(third,second,length,4000),'+0.8');
assert.equal(context.gpInterval(third,leader,length,4000),'+2.0');
assert.equal(context.gpInterval(leader,null,length,4000),'Leader');
assert.equal(context.gpInterval({...second,retired:true},leader,length,4000),'Out');
assert.equal(context.gpInterval({...second,progress:140-length},leader,length,4000),'+1 Lap');
assert.equal(context.gpInterval({...second,finishAt:6000},{...leader,finishAt:4000},length,6000),'+2.0');
const gridOrder=context.qflClassify(state.field,lap);
assert.ok(gridOrder.find(row=>row.car.code==='VER').position<=7);
assert.ok(gridOrder.find(row=>row.car.code==='BEA').position>10);
const dt = .04;
let s = player.progress;
let minDistance = Infinity, worstGap = 0, spreadAtLap3;
for (let tick=0; tick < 16000 && !context.done; tick++) {
  const p = poseAt(s, player.lane);
  s += Math.min(tick*dt*10, p.speedLimit*.92) * dt;
  const next = poseAt(s, player.lane);
  context.carX = next.x;
  context.carZ = next.z;
  context.carHeading = next.heading;
  context.carSpeed = 10;
  const prev = state.field.map(car=>car.pose);
  context.gpStep(dt,dt*1000);
  if(!spreadAtLap3 && state.field.some(car=>car.laps===2)){
    const order=context.gpRaceOrder(state.field.filter(car=>!car.player));
    spreadAtLap3=order.map((car,i)=>context.gpInterval(car,order[i-1],length,state.elapsed));
  }
  for (let i=0;i<state.field.length;i++) {
    const car = state.field[i];
    assert.ok(Math.abs(car.lane)<4.2);
    const {x,z} = car.pose;
    const jump = Math.hypot(x-prev[i].x,z-prev[i].z);
    worstGap = Math.max(worstGap,jump);
    assert.ok(jump<4.8);
    if (car.player || car.finishAt !== null) continue;
    for (let j=0;j<i;j++) {
      const other = state.field[j];
      if (!other.player && other.finishAt === null) {
        minDistance = Math.min(minDistance,Math.hypot(x-other.pose.x,z-other.pose.z));
      }
    }
  }
}
assert.ok(spreadAtLap3.every((gap,i)=>i===0||/^\+\d+\.\d$/.test(gap)));
const raceGaps=spreadAtLap3.slice(1).map(Number);
console.log('NPC intervals at start of lap 3',spreadAtLap3);
assert.ok(raceGaps.slice(0,4).some(gap=>gap<2), 'Some frontrunners should stay close');
assert.ok(raceGaps.filter(gap=>gap>=3 && gap<=5).length>=8, 'Much of the field should have 3–5 second intervals by lap 3');
assert.ok(context.gpRaceOrder(state.field).findIndex(car=>car.code==='VER')<7);
assert.ok(context.done);
assert.ok(minDistance > 2, 'Two racing NPCs have overlapping centres');
assert.equal(state.winner.laps,3);
assert.ok(state.field.every(car => Number.isFinite(car.bestLap)));
assert.ok(state.field.every(car=>car.finishAt !== null));
console.log('NPC best lap range', Math.min(...state.field.filter(c=>!c.player).map(c=>c.bestLap)),Math.max(...state.field.filter(c=>!c.player).map(c=>c.bestLap)));
console.log('PASS Oval, grid, GP landmarks and 22-car race', {
  seconds:state.elapsed/1000, minDistance, worstGap, playerLaps:player.laps
});

for (const phase of ['qualifying','race']) {
  const weekend={phase,elapsed:0,quickLap:{legal:true,phase:'FLYING_LAP'},player:{}};
  for(let i=0;i<4;i++){
    weekend.elapsed=i*2000;
    context.gpTrackLimits(weekend,false);
    context.gpTrackLimits(weekend,true);
    context.gpTrackLimits(weekend,true);
    assert.equal(weekend.limitsCount,i+1);
    if(i<3)assert.equal(weekend.quickLap.legal,true);
  }
  if(phase==='race')assert.equal(weekend.player.penaltyMs,5000);
  else assert.equal(weekend.quickLap.legal,false);
}
assert.equal(context.gpOutsideLimits((_x,z,_a,w)=>z-w<=-.9,0,0,0),true);
assert.equal(context.gpOutsideLimits((_x,z,_a,w)=>z-w<=-.8,0,0,0),false);
const kerb=[[0,0],[4,0],[4,1],[0,0],[4,1],[0,1]];
context.addSurface('kerb',kerb.flatMap(([x,z])=>[x+2000,0,z]));
assert.equal(context.silverstoneTyreTouchesTrack(2002,1.12,0,.1525),true);
assert.equal(context.silverstoneTyreTouchesTrack(2002,1.16,0,.1525),false);
assert.equal(context.gpOutsideLimits(context.silverstoneTyreTouchesTrack,2002,1.78,0),false);
assert.equal(context.gpOutsideLimits(context.silverstoneTyreTouchesTrack,2002,1.88,0),true);
const cooldown={phase:'race',elapsed:0,player:{}};
for(const time of [0,600,1999,2000]){
 cooldown.elapsed=time;
 context.gpTrackLimits(cooldown,false);
 context.gpTrackLimits(cooldown,true);
 assert.equal(cooldown.limitsCount,time===2000?2:1);
}
cooldown.elapsed=4500;
context.gpTrackLimits(cooldown,true);
assert.equal(cooldown.limitsCount,2);

const finish=context.begin(track,0);
finish.field=[finish.player];
Object.assign(finish.player,{progress:length-14,pose:poseAt(-.6,7.5),laps:2,nextSector:4,lapStart:10,penaltyMs:5000});
finish.elapsed=100000;
const past=poseAt(.3,7.5);
Object.assign(context,{carX:past.x,carZ:past.z,carHeading:past.heading,carSpeed:3});
context.gpStep(.04,40);
assert.equal(finish.player.laps,3);
assert.ok(finish.player.finishAt>100000 && finish.player.finishAt<100040);
assert.equal(finish.player.penaltyMs,5000);
assert.equal(context.finishRecorded,true);

// Going wide across a sector boundary should not discard an otherwise completed lap.
const rejoin=context.begin(track,0);
rejoin.field=[rejoin.player];
const sector=length*.75;
Object.assign(rejoin.player,{progress:sector-15,pose:poseAt(sector+10,20),laps:2,
 nextSector:3,lapStart:10,offTimingDistance:30,penaltyMs:5000});
const rejoined=poseAt(sector+11,8);
Object.assign(context,{carX:rejoined.x,carZ:rejoined.z,carHeading:rejoined.heading,carSpeed:3});
context.gpStep(.04,40);
assert.equal(rejoin.player.nextSector,4);
assert.equal(rejoin.player.lapStart,10);

// At the outside edge of the straight, a legal tyre overlap still counts.
const edge=poseAt(-.5,9.6),edgePast=poseAt(.5,9.6);
Object.assign(rejoin.player,{progress:length-.5,pose:edge});
rejoin.elapsed=123000;
Object.assign(context,{carX:edgePast.x,carZ:edgePast.z,carHeading:edgePast.heading,carSpeed:3});
assert.equal(context.silverstoneFinishFraction(edge,edgePast),null);
context.gpStep(.04,40);
assert.equal(rejoin.player.laps,3);
assert.equal(context.gpCanDrive(),false);
assert.equal(rejoin.player.penaltyMs,5000);
const edgeFinish=rejoin.player.finishAt;
assert.ok(edgeFinish>123000&&edgeFinish<123040);
context.gpStep(.04,40);
assert.equal(rejoin.player.finishAt,edgeFinish);

const afterWinner=context.begin(track,0);
const lapped=afterWinner.player;
afterWinner.winner={finishAt:115000};
Object.assign(lapped,{laps:1,lapStart:80000,nextSector:4,penaltyMs:5000});
context.gpTrackRaceLap(afterWinner,lapped,length-.3,length+.2,125000);
assert.equal(lapped.laps,2);
assert.equal(lapped.finishAt,125000);
assert.equal(context.gpCanDrive(),false);
assert.equal(lapped.penaltyMs,5000);
assert.equal(context.gpInterval(lapped,{laps:2,finishAt:null,splits:[[length,1000],[2*length,3000]]},length,140000),'—');

const punished={laps:3,finishAt:100000,penaltyMs:5000};
const following={laps:3,finishAt:103000};
assert.equal(context.gpRaceOrder([punished,following])[0],following);
assert.ok(Math.min(...state.field.filter(c=>!c.player).map(c=>c.bestLap))<=88000);

const warmup={phase:'qualifying',quickLap:{phase:'OUT_LAP',legal:true}};
for(let exit=0;exit<5;exit++){
  context.gpTrackLimits(warmup,true);
  context.gpTrackLimits(warmup,false);
}
assert.equal(warmup.limitsCount,undefined);
assert.equal(warmup.notice,undefined);
warmup.quickLap.phase='FLYING_LAP';
for(let exit=0;exit<4;exit++){
  warmup.elapsed=exit*2000;
  context.gpTrackLimits(warmup,true);
  context.gpTrackLimits(warmup,false);
}
assert.equal(warmup.notice,'TRACK LIMITS – LAP INVALID');
assert.equal(warmup.quickLap.legal,false);

const invalidUntil=warmup.noticeUntil;
warmup.elapsed=10000;
for(const outside of [true,false,true,false,true])context.gpTrackLimits(warmup,outside);
assert.equal(warmup.limitsCount,4);
assert.equal(warmup.notice,'TRACK LIMITS – LAP INVALID');
assert.equal(warmup.noticeUntil,invalidUntil);
warmup.quickLap.legal=true;
context.gpTrackLimits(warmup,true);
assert.equal(warmup.limitsCount,4);
context.gpTrackLimits(warmup,false);
context.gpTrackLimits(warmup,true);
assert.equal(warmup.limitsCount,5);
assert.equal(warmup.notice,'TRACK LIMITS – 1ST WARNING');

for(const grip of [.82,1,1.08]){
  let indicated=0, npcSpeed=0;
  for(let frame=0;frame<4000;frame++){
    const kmh=indicated/23*340;
    indicated=Math.min(23,indicated+engineAcceleration(kmh)*grip/60);
    npcSpeed=fullThrottleSpeed(npcSpeed,1/60,grip);
    assert.ok(Math.abs(npcSpeed-silverstoneGroundSpeed(indicated/23*340))<.001);
  }
}
assert.ok(Math.min(...state.field.filter(car=>!car.player).map(car=>car.bestLap))>=83000);

assert.ok(track.line.seconds < track.line.baseline);
assert.ok(Math.max(...track.line.offset)>2 && Math.min(...track.line.offset)<-2);
assert.ok(Math.abs(track.line.at(-1)-track.line.at(length-1))<1e-6);

function pair(progress,speed,gap,otherSpeed,lane) {
  const follower={...grid[1],progress,lane:0,targetLane:0,pose:poseAt(progress),
    speed,slot:1,spin:0,pace:1.25,finishAt:null};
  const blocker={progress:progress+gap,lane,speed:otherSpeed};
  const traffic={phase:'race',elapsed:8000,silverstone:track,field:[blocker,follower]};
  function step() {
    const lastLane=follower.lane;
    prepareSilverstoneTraffic(traffic);
    advanceSilverstoneCar(follower,traffic,.02,1);
    assert.ok(Math.abs(lastLane-follower.lane)<=6.8*.02+1e-6);
    blocker.progress+=otherSpeed*.02;
    traffic.elapsed+=20;
  }
  return {step,blocker,follower};
}
const matched=pair(0,55,9,55,0);
matched.step();
assert.ok(matched.follower.speed>=55);

const duel=pair(233,30,11,27,1.6);
for(let i=0;i<105;i++) {
  duel.step();
  if(i===16) {
    assert.equal(duel.follower.switchback.side,1);
    assert.ok(duel.follower.lane<-.8);
  }
  if(i>15)duel.blocker.lane=Math.max(-3.3,duel.blocker.lane-.13);
}
assert.ok(duel.follower.lane>2);
console.log('PASS racing line, matched speed and switchback');

for (const [grip, compound] of [[1,'M'],[.66,'W']]) {
  const car = {...grid[0], speed:0, pace:1.28, compound, slot:0, spin:0, finishAt:null};
  const session = {phase:'race', elapsed:0, silverstone:track, field:[car]};
  const markers = [620, 660, 700, 740];
  const speeds = [];
  for (let tick = 0; car.progress < markers.at(-1) && tick < 2500; tick++) {
    session.elapsed += 20;
    prepareSilverstoneTraffic(session);
    advanceSilverstoneCar(car,session,.02,grip);
    if (car.progress >= markers[speeds.length]) speeds.push(car.speed);
  }
  assert.equal(speeds.length, markers.length);
  assert.ok(speeds[0] - speeds[1] > 7, 'AI should brake well before the apex');
  assert.ok(speeds.slice(1).every((speed,i)=>speed < speeds[i]));
  console.log('Village approach', compound, speeds.map(speed=>Math.round(speed*3.6)));
}
