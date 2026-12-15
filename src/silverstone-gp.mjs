// Coordinates use the same X,Z plane as silverstoneVs. The signed distance
// of each start box is negative until its car passes the timing gate.
const wrap = (value, period) => ((value % period) + period) % period;
const headingDelta = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const approach = (v, goal, amount) => v + Math.max(-amount, Math.min(goal - v, amount));

const bound = (value, min, max) => Math.min(max, Math.max(min, value));
export function engineAcceleration(kmh){
 if(kmh<240){const t=bound(kmh/240,0,1);return 8.5-7.0*Math.pow(t,1.4);}
 if(kmh<314){const t=(kmh-240)/74;return 1.5-1.15*t;}
 if(kmh<338){return 0.35*Math.pow(bound((338-kmh)/24,0,1),0.45);}
 if(kmh<339.4)return 0.06;
 return 0.25;
}

export function motionMultiplier(kmh) {
  const t = bound((kmh-200)/140,0,1);
  return 1 + .65*t*t*(3-2*t);
}

export function silverstoneGroundSpeed(kmh) {
  return kmh * (23/340) * 2.45 * motionMultiplier(kmh);
}

// Invert the speedometer mapping using adjacent km/h samples.
const indicatedSpeeds = Array.from({length:341}, (_, kmh) => silverstoneGroundSpeed(kmh));
function indicatedSpeed(speed) {
  let lo=0, hi=340;
  while (hi-lo>1) {
    const mid=(lo+hi)>>1;
    if (indicatedSpeeds[mid]<=speed) lo=mid;
    else hi=mid;
  }
  let kmh=lo+bound((speed-indicatedSpeeds[lo])/(indicatedSpeeds[hi]-indicatedSpeeds[lo]),0,1);
  if(kmh>200 && kmh<340) {
    const slope=(silverstoneGroundSpeed(kmh+.001)-silverstoneGroundSpeed(kmh-.001))/.002;
    kmh-=(silverstoneGroundSpeed(kmh)-speed)/slope;
  }
  return kmh;
}

export function fullThrottleSpeed(speed,dt,grip=1) {
  const kmh=indicatedSpeed(speed);
  const next=kmh+engineAcceleration(kmh)*(340/23)*grip*dt;
  return silverstoneGroundSpeed(Math.min(340,next));
}

// Search a family of smooth lines inside the asphalt corridor validated by
// silverstone_geometry.py. Work in the road normal frame to keep timing,
// grid and lap distances identical for every driver.
function planLine(center, tangents, step, curvature) {
  const n = center.length;
  const lowPass = (values, radius) => {
    const result = new Float64Array(n);
    let sum = 0;
    for (let j = -radius; j <= radius; j++) sum += values[wrap(j,n)];
    for (let i = 0; i < n; i++) {
      result[i] = sum / (2*radius+1);
      sum += values[(i+radius+1)%n] - values[wrap(i-radius,n)];
    }
    return result;
  };
  function evaluate(offset) {
    const points = center.map(([x,z],i) => [
      x - offset[i]*Math.sin(tangents[i]), z + offset[i]*Math.cos(tangents[i])
    ]);
    const distance = new Float64Array(n);
    const heading = new Float64Array(n);
    const speed = new Float64Array(n);
    for (let i=0;i<n;i++) {
      const a=points[wrap(i-3,n)], b=points[(i+3)%n], next=points[(i+1)%n];
      heading[i]=Math.atan2(b[1]-a[1],b[0]-a[0]);
      distance[i]=Math.hypot(next[0]-points[i][0],next[1]-points[i][1]);
    }
    for (let i=0;i<n;i++) {
      const turn=headingDelta(heading[(i+6)%n]-heading[wrap(i-6,n)]);
      speed[i]=Math.min(84,Math.sqrt(32*12*distance[i]/Math.max(.001,Math.abs(turn))));
    }
    for (let pass=0;pass<2;pass++) {
      for (let i=n-1;i>=0;i--) {
        speed[i]=Math.min(speed[i],Math.sqrt(speed[(i+1)%n]**2+56*distance[i]));
      }
      for (let i=0;i<n;i++) {
        const prev=wrap(i-1,n);
        speed[i]=Math.min(speed[i],Math.sqrt(speed[prev]**2+18*distance[prev]));
      }
    }
    const seconds=distance.reduce((total,d,i)=>total+d/speed[i],0);
    return {seconds,offset,speed};
  }
  let best=evaluate(new Float64Array(n));
  const baseline=best.seconds;
  // Subtract the wider bend trend to move out before turn-in and back
  // inside at the apex. Score linked bends as one continuous lap.
  for (const radius of [19,27,35]) {
    const smooth=lowPass(lowPass(lowPass(curvature,radius),radius),radius);
    const wide=lowPass(smooth,radius*4);
    for(const gain of [300,550,850]) {
      const raw=smooth.map((k,i)=>3.45*Math.tanh(gain*(k-1.36*wide[i])/3.45));
      const candidate=evaluate(lowPass(lowPass(raw,12),12));
      if(candidate.seconds<best.seconds)best=candidate;
    }
  }
  function at(s) {
    const f=wrap(s,n*step)/step, i=Math.floor(f)%n;
    return best.offset[i]+(best.offset[(i+1)%n]-best.offset[i])*(f-Math.floor(f));
  }
  return {...best,baseline,at};
}

export function makeSilverstoneCircuit({center, nodes}) {
  const count = center.length;
  const at = i => center[wrap(i, count)];
  const tangents = new Float64Array(count);
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = at(i - 1), b = at(i + 1);
    tangents[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    length += Math.hypot(b[0] - center[i][0], b[1] - center[i][1]);
  }
  const step = length / count;
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = tangents[wrap(i - 4, count)], b = tangents[(i + 4) % count];
    curvature[i] = headingDelta(b - a) / (8 * step);
  }
  const line = planLine(center,tangents,step,curvature);
  const limits = line.speed;

  function speedLimitAt(progress) {
    const sample = wrap(progress, length) / step;
    const index = Math.floor(sample);
    return limits[index] + (limits[(index + 1) % count] - limits[index]) * (sample - index);
  }

  function poseAt(progress, lane = 0) {
    const sample = wrap(progress, length) / step;
    const i = Math.floor(sample) % count, j = (i + 1) % count;
    const t = sample - Math.floor(sample);
    const heading = tangents[i] + t * headingDelta(tangents[j] - tangents[i]);
    const a = center[i], b = center[j];
    const x = a[0] + (b[0] - a[0]) * t - Math.sin(heading) * lane;
    const z = a[1] + (b[1] - a[1]) * t + Math.cos(heading) * lane;
    return {x, z, heading, curvature: curvature[i], speedLimit: limits[i]};
  }

  // Project onto segments, including those before the gate. Preserve lap number
  // and limit the search around the car to avoid jumping onto a nearby straight.
  function project(x, z, hint) {
    const first = hint === undefined ? 0 : Math.floor(hint / step) - 60;
    const end = hint === undefined ? count : first + 121;
    let best = Infinity, progress = 0;
    for (let i = first; i < end; i++) {
      const a = at(i), b = at(i + 1);
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1,
        ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      const distance2 = (x - a[0] - t * dx) ** 2 + (z - a[1] - t * dz) ** 2;
      if (distance2 < best) {
        best = distance2;
        progress = (i + t) * step;
      }
    }
    return {progress, distance: Math.sqrt(best)};
  }

  const grid = nodes.map(node => {
    const [x, y, z] = node.translation;
    const heading = -2 * Math.atan2(node.rotation[1], node.rotation[3]);
    const progress = project(x, z).progress - length;
    const middle = poseAt(progress);
    const lane = (z - middle.z) * Math.cos(middle.heading) - (x - middle.x) * Math.sin(middle.heading);
    return {progress, lane, pose: {x, y, z, heading}, marker: node.name};
  });
  if (grid.length !== 22 || grid.some((g, i) => g.progress >= 0 || g.progress < -230 ||
      Math.abs(g.lane) > 4.1 || (i && grid[i-1].progress - g.progress < 7))) {
    throw new Error('Invalid Silverstone grid');
  }

  const nx = Math.cos(tangents[0]), nz = Math.sin(tangents[0]);
  const gate = {x:center[0][0], z:center[0][1], nx, nz, tx:-nz, tz:nx, halfWidth:9};
  const lapMs = Math.round(limits.reduce((sum, v) => sum + step / v, 0) * 1000);
  return {line, speedLimitAt, length, step, center, tangents, curvature, grid, gate, poseAt, project, lapMs};
}

// Snapshot once per simulation step so a car's apparent gap never depends
// on which driver happened to be updated first.
export function prepareSilverstoneTraffic(state) {
  const field = state.phase==='qualifying' ? [...state.field,state.player] : state.field;
  state.traffic = [];
  for (const car of field) {
    if (car.retired || car.finishAt !== null && car.finishAt !== undefined) continue;
    state.traffic.push({
      car, s:car.frameStartProgress ?? car.progress, lane:car.frameStartLane ?? car.lane,
      rate:car.rate ?? car.speed,
      lateral:car.lateral ?? 0, goal:car.targetLane ?? car.lane
    });
  }
}

function nearbyCars(car,state) {
  const {length}=state.silverstone;
  const nearby=[];
  for (const rival of state.traffic) {
    if (rival.car===car) continue;
    const gap=wrap(rival.s-car.progress+length/2,length)-length/2;
    if (gap < -55 || gap > 130) continue;
    const closing=(car.rate ?? car.speed)-rival.rate;
    nearby.push({rival,gap,closing});
  }
  return nearby;
}

function predictedLane(rival,t) {
  if (rival.car.player) return rival.lane + rival.lateral*Math.min(t,.55);
  return approach(rival.lane,rival.goal,4.5*t);
}

function choosePass(car,nearby,track) {
  const {line,poseAt}=track;
  const lead=Math.max(12,car.speed*.65);
  const bend=poseAt(car.progress+lead).curvature;
  const inside=Math.sign(bend);
  const preferred=line.at(car.progress+lead);
  const blocker=nearby.find(({gap,closing,rival})=>gap>0 &&
    gap<16+Math.max(0,closing)*2 && Math.abs(rival.lane-car.lane)<2.7);
  // If an opponent covers the apex, delay turn-in and cross behind them
  // on exit. The second move is still subject to the overlap veto below.
  if (blocker && Math.abs(bend)>.011 && blocker.rival.lane*inside>1 &&
      blocker.gap>6.8 && blocker.closing>0 && !car.switchback) {
    car.switchback={side:inside,apex:car.progress+lead};
  }
  const plan=car.switchback;
  if (plan && car.progress>plan.apex+45) car.switchback=null;
  let desired=preferred;
  if (car.switchback)desired=car.progress<plan.apex-8 ? -plan.side*2.9 : plan.side*2.9;
  let best=-Infinity, goal=car.lane;
  const choices=[desired,car.targetLane,car.lane,-3.35,0,3.35];
  for(const lane of choices) {
    const change=Math.abs(lane-car.lane);
    let score=-.3*change-.7*Math.abs(lane-desired);
    if(car.commit>0 && Math.abs(lane-car.targetLane)<.25)score+=4;
    for(const {rival,gap,closing} of nearby) {
      for(const t of [.2,.55,1,1.55,2]) {
        const distance=gap-closing*t;
        if (distance < -9 || distance>23)continue;
        const side=Math.abs(approach(car.lane,lane,4.5*t)-predictedLane(rival,t));
        if(side>2.8)continue;
        const weight=bound((2.8-side)*1.8,0,1);
        if(Math.abs(distance)<7.5)score-=weight*(t<.7?95:28);
        else if(distance>0 && closing>-.4)score-=weight*(23-distance)*.22;
      }
    }
    if(score>best){best=score;goal=lane;}
  }
  if (!nearby.length) goal=preferred;
  if (Math.abs(goal-car.targetLane)>1 && Math.abs(goal-desired)>.6)car.commit=.92;
  car.targetLane=goal;
  car.passing=Math.abs(goal-preferred)>.7;
}

// A tight corner must be reachable at its target speed using a normal
// brake application. Keep the frame-by-frame limit independent of traffic
// so a pass or a change of line cannot bypass the braking zone.
function cornerApproachSpeed(car, track, grip, tyreGrip) {
  const brakeDeceleration = 26 * grip * tyreGrip;
  const reactionDistance = car.speed * .12;
  const lookAhead = Math.min(240, car.speed ** 2 / (2 * brakeDeceleration) + reactionDistance);
  const slotPace = car.pace * Math.sqrt(grip);
  let limit = track.speedLimitAt(car.progress) * slotPace;
  for (let distance = 4; distance <= lookAhead; distance += 4) {
    const cornerSpeed = track.speedLimitAt(car.progress + distance) * slotPace;
    const brakingDistance = Math.max(0, distance - reactionDistance);
    limit = Math.min(limit, Math.sqrt(cornerSpeed ** 2 + 2 * brakeDeceleration * brakingDistance));
  }
  return limit;
}

export function advanceSilverstoneCar(car, state, dt, grip) {
  const track=state.silverstone;
  const {length,poseAt,line}=track;
  const from=car.progress;
  const here=poseAt(from);
  const nearby=nearbyCars(car,state);
  const tyreGrip=({S:1.08,H:.94,I:.82,W:.68})[car.compound]??1;
  const launch=state.phase==='race' && state.elapsed<750;
  const free=car.finishAt===null ? cornerApproachSpeed(car,track,grip,tyreGrip) : 16;
  car.commit=Math.max(0,(car.commit??0)-dt);
  car.think=(car.think??0)-dt;
  if (!launch && car.think<=0) {
    car.think=.11+.004*(car.slot%6);
    choosePass(car,nearby,track);
  }
  let goal=launch ? car.lane : car.passing ? car.targetLane : line.at(from+car.speed*.32);
  const stopped=nearby.find(({gap,rival})=>gap>0 && gap<48 && rival.rate<2 && Math.abs(car.lane-rival.lane)<2.7);
  if(stopped && !launch) {
    const escape=[-3.6,0,3.6].filter(lane=>Math.abs(lane-stopped.rival.lane)>2.9 &&
      nearby.every(({rival,gap})=>gap < -6.2 || gap>10 || Math.abs(lane-rival.lane)>2.7));
    if(escape.length)goal=escape.sort((a,b)=>Math.abs(a-car.lane)-Math.abs(b-car.lane))[0];
  }
  const lateralLimit=Math.min(6.8,1.5+car.speed*.19);
  const desired=bound((goal-car.lane)*3.2,-lateralLimit,lateralLimit);
  const lateral=approach(car.lateral??0,desired,dt*15);
  let nextLane=bound(car.lane+lateral*dt,-4.05,4.05);
  let acceleration=Infinity;
  let followSpeed=Infinity;
  for(const {rival,gap,closing} of nearby) {
    const side=Math.abs(car.lane-rival.lane);
    if(gap> -6.1 && gap<9 && Math.abs(nextLane-rival.lane)<Math.min(side,2.75)) {
      nextLane=car.lane;
    }
    if(gap<=0 || side>2.45)continue;
    // Reserve a car length plus a closing-speed buffer. In particular,
    // matching the leader's speed must not collapse the follower's speed.
    const clearance=gap-7.4;
    const factor=bound(1-here.curvature*car.lane,.7,1.3);
    if(clearance<7 && closing>-.01) {
      const allowed=Math.max(0,rival.rate+clearance*1.5);
      followSpeed=Math.min(followSpeed,allowed*factor);
    }
    if(closing<=0)continue;
    const space=Math.max(.2,gap-7.5);
    const time=space/closing;
    if(time>2.2)continue;
    const look=Math.min(time,.9);
    const clear=Math.abs(approach(car.lane,goal,4.5*look)-predictedLane(rival,look))>2.7;
    if(clear && time>.93)continue;
    // Only reduce speed if the gap is shrinking. Match a small closing
    // speed by lifting; reserve heavy braking for an imminent collision.
    acceleration=Math.min(acceleration,-closing*closing/(2*space)-.72*closing);
  }
  const powered=fullThrottleSpeed(car.speed,dt,grip*tyreGrip);
  const target=Math.min(free,powered,followSpeed,car.speed+acceleration*dt);
  car.speed=Math.max(0,car.speed-56*dt,target);
  car.lateral=(nextLane-car.lane)/dt;
  car.lane=nextLane;
  const along=Math.sqrt(Math.max(0,car.speed**2-car.lateral**2));
  car.rate=along/Math.max(.7,1-here.curvature*car.lane);
  const distance=car.rate*dt;
  car.progress+=distance;
  const pose=poseAt(car.progress,car.lane);
  const yaw=Math.atan2(car.lateral,Math.max(9,along));
  car.yaw=approach(car.yaw??0,yaw,dt*1.1);
  pose.heading+=car.yaw;
  const turn=headingDelta(pose.heading-car.pose.heading);
  car.pose=pose;
  car.spin=(car.spin+car.speed*dt/.3)%(2*Math.PI);
  car.steer=bound(Math.atan2(3.13*turn,Math.max(.15,car.speed*dt)),-.42,.42);
  if(distance>0){
    const remaining=length-wrap(from,length);
    const time=state.elapsed-Math.max(0,1-remaining/distance)*dt*1000;
    return [car,from,car.progress,time,true];
  }
}
