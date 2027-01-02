// Cross-sections of the actual circuit in driving order, independent of the
// nearest-centreline projection used for live positions and timing intervals.
export function routeCheckpointPositions(circuit, cornerGates=[]) {
 const count=Math.ceil(circuit.length/55);
 const positions=Array.from({length:count-1},(_,i)=>(i+1)*circuit.length/count);
 for(const progress of cornerGates){
  const nearby=positions.findIndex(s=>Math.abs(s-progress)<20);
  if(nearby<0)positions.push(progress);else positions[nearby]=progress;
 }
 return positions.sort((a,b)=>a-b);
}

export function createRouteCheckpoints(circuit, touchesTrack, cornerGates=[]) {
 const gates=routeCheckpointPositions(circuit,cornerGates).map(progress=>{
  const {x,z,heading}=circuit.poseAt(progress);
  const nx=Math.cos(heading),nz=Math.sin(heading);
  const edge=sign=>{
   let lane=0;
   while(lane<18&&touchesTrack(x-nz*lane*sign,z+nx*lane*sign,heading))lane+=.5;
   // A tyre may still touch the line when the car centre is beyond it.
   // A short run wide across the same cross-section remains track limits.
   return Math.max(9,lane+3);
  };
  return {x,z,nx,nz,left:edge(-1),right:edge(1)};
 });
 let started=false,next=0,passed=0;
 return {
  observe(from,to){
   if(!started||next===gates.length||!from)return 0;
   const dx=to.x-from.x,dz=to.z-from.z;
   if(dx*dx+dz*dz>25**2)return 0;
   const crossings=[];
   for(let i=next;i<gates.length;i++){
    const {x,z,nx,nz,left,right}=gates[i];
    const ax=from.x-x,az=from.z-z;
    if(Math.abs(ax)>50||Math.abs(az)>50)continue;
    const before=ax*nx+az*nz,forward=dx*nx+dz*nz;
    if(before>=0||before+forward<0)continue;
    const t=-before/forward;
    const side=(az+dz*t)*nx-(ax+dx*t)*nz;
    if(side>=-left&&side<=right)crossings.push({i,t});
   }
   let skipped=0;
   for(const {i} of crossings.sort((a,b)=>a.t-b.t)){
    if(i<next)continue;
    skipped+=i-next;
    passed++;
    next=i+1;
   }
   return skipped;
  },
  finish(){
   const result={started,missed:started?gates.length-passed:0,coverage:passed/gates.length};
   started=true;next=0;passed=0;
   return result;
  }
 };
}
