// All distances are game-world metres. Speeds at the API boundary are dashboard km/h.
import {silverstoneGroundSpeed as ground, engineAcceleration} from './silverstone-gp.mjs?v=race-intervals';

export function createGuide(circuit,physics){
 const count=Math.round(circuit.length/5),step=circuit.length/count;
 const wrap=i=>(i+count)%count;
 const speeds=Array.from({length:341},(_,v)=>ground(v));
 const yaw=speeds.map((_,v)=>Math.tan(physics.lock(v))/physics.wheelbase);
 const brakeDistance=[0],accelDistance=[0];
 for(let v=1;v<=340;v++){
  const average=(speeds[v]+speeds[v-1])/2;
  const internal=(v-.5)*23/340;
  brakeDistance[v]=brakeDistance[v-1]+average*23/340/(physics.decel(internal)*physics.pedal(.84));
  accelDistance[v]=accelDistance[v-1]+average*23/340/engineAcceleration(v-.5);
 }
 function profile(points,grip,weather){
  const limits=[],distance=[];
  for(let i=0;i<count;i++){
   const a=points[wrap(i-2)],b=points[i],c=points[wrap(i+2)];
   const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-b.x,vz=c.z-b.z;
   const k=2*Math.abs(ux*vz-uz*vx)/Math.max(.001,Math.hypot(ux,uz)*Math.hypot(vx,vz)*Math.hypot(c.x-a.x,c.z-a.z));
   let low=0,high=341;
   while(high-low>1){
    const mid=(high+low)>>1;
    if(speeds[mid]**2*k<=45*grip && k<=yaw[mid]*grip)low=mid;else high=mid;
   }
   limits.push(low);
   const next=points[wrap(i+1)];
   distance.push(Math.hypot(next.x-b.x,next.z-b.z));
  }
  // Propagate braking limits backwards through linked turns, including the timing line.
  const braking=limits.map(v=>brakeDistance[v]);
  for(let i=count*2-1;i>=0;i--){
   const j=i%count;
   braking[j]=Math.min(braking[j],braking[wrap(j+1)]+distance[j]*weather);
  }
  function inverse(table,x){
   let lo=0,hi=340;
   while(hi-lo>1){const m=(hi+lo)>>1;if(table[m]<=x)lo=m;else hi=m;}
   return lo+Math.min(1,(x-table[lo])/(table[hi]-table[lo]));
  }
  const cap=braking.map(v=>inverse(brakeDistance,v));
  const acceleration=cap.map(v=>accelDistance[Math.floor(v)]);
  for(let i=0;i<count*2;i++){
   const j=i%count,n=wrap(j+1);
   acceleration[n]=Math.min(acceleration[n],acceleration[j]+distance[j]);
  }
  const seconds=distance.reduce((sum,d,i)=>sum+d/ground(inverse(accelDistance,acceleration[i])),0);
  return {cap,seconds};
 }
 let best,points;
 // Compare whole-lap travel times. Moving the apex changes the speed carried onto the next straight.
 for(const shift of [0,6,12,-6])for(const gain of [1,1.25,.8]){
  const path=Array.from({length:count},(_,i)=>{
   const s=i*step,lane=Math.max(-4.25,Math.min(4.25,gain*circuit.line.at(s-shift)));
   return circuit.poseAt(s,lane);
  });
  const trial=profile(path,1,1);
  if(!best||trial.seconds<best.seconds){best=trial;points=path;}
 }
 let lastGrip=1,lastWeather=1,cap=best.cap;
 return {points,step,limit(i,grip,weather){
  grip=Math.max(.1,Math.round(grip*50)/50);
  if(grip!==lastGrip||weather!==lastWeather){
   cap=profile(points,grip,weather).cap;lastGrip=grip;lastWeather=weather;
  }
  return cap[wrap(i)];
 }};
}
