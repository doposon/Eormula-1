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
  const limits = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = tangents[wrap(i - 4, count)], b = tangents[(i + 4) % count];
    curvature[i] = headingDelta(b - a) / (8 * step);
    limits[i] = Math.min(84, Math.sqrt(32 / Math.max(.0001, Math.abs(curvature[i]))));
  }
  // Propagate braking and acceleration limits across the start/finish seam.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = count - 1; i >= 0; i--) {
      limits[i] = Math.min(limits[i], Math.sqrt(limits[(i + 1) % count] ** 2 + 2 * 28 * step));
    }
    for (let i = 0; i < count; i++) {
      limits[i] = Math.min(limits[i], Math.sqrt(limits[wrap(i - 1, count)] ** 2 + 2 * 9 * step));
    }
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
  return {length, step, center, tangents, curvature, grid, gate, poseAt, project, lapMs};
}

export function advanceSilverstoneCar(car, state, dt, grip) {
  const {length, poseAt} = state.silverstone;
  const from = car.progress;
  const here = poseAt(from);
  const next = poseAt(from + 55);
  const wet = Math.sqrt(grip);
  let target = car.finishAt === null ? here.speedLimit * car.pace * wet : 16;
  const gapTo = other => wrap(other.progress - from, length);
  const traffic = state.field.filter(other => other !== car && !other.retired && other.finishAt === null);
  const clearPath = lane => traffic.every(other => {
    const gap = gapTo(other);
    const across = other.lane < Math.min(car.lane, lane) - 2.2 ||
                   other.lane > Math.max(car.lane, lane) + 2.2;
    return across || (gap > 10 && gap < length - 10);
  });

  // Keep the two staggered columns through launch. Merge only where there
  // is space. The pit straight has room to clear a stationary player.
  const straight = Math.abs(here.curvature) < .003 && next.speedLimit >= here.speedLimit - 1;
  let lane = car.lane;
  if (from > 0 && clearPath(0)) lane = 0;
  let gap = Infinity, ahead;
  for (const other of traffic) {
    const distance = gapTo(other);
    if (distance < gap && Math.abs(other.lane - car.lane) < 2.2) {
      gap = distance;
      ahead = other;
    }
  }
  if (ahead && gap < 45 && (ahead.speed < target || gap < 8)) {
    if (straight || ahead.speed < target * .65) {
      const side = [-2.8, 0, 2.8].find(offset => Math.abs(offset - ahead.lane) > 2.4 &&
        traffic.every(other => Math.abs(other.lane - offset) > 2.2 ||
          (gapTo(other) > 16 && gapTo(other) < length - 12)));
      if (side !== undefined) lane = side;
    }
    target = Math.min(target, Math.max(0, ahead.speed + (gap - 8) * 1.25));
  }
  const nextLane = approach(car.lane, lane, 2.4 * dt);
  // A free destination lane does not guarantee space to cross the middle.
  // Allow a car to move away from a close neighbour, never sideways into it.
  if (traffic.every(other => {
    const gap = gapTo(other);
    const separation = Math.abs(other.lane - nextLane);
    return (gap > 10 && gap < length - 10) || separation >= 2.25 ||
      separation >= Math.abs(other.lane - car.lane);
  })) car.lane = nextLane;
  const tyreGrip = ({S:1.08,H:.94,I:.82,W:.68})[car.compound] ?? 1;
  const speed = target>car.speed
    ? Math.min(target,fullThrottleSpeed(car.speed,dt,grip*tyreGrip))
    : approach(car.speed,target,56*dt);
  car.speed = Math.min(speed, Math.max(0, (gap - 6.5) / dt));
  const distance = car.speed * dt;
  car.progress += distance;
  car.pose = poseAt(car.progress, car.lane);
  car.spin = (car.spin + distance / .3) % (2 * Math.PI);
  car.steer = Math.atan(3.13 * car.pose.curvature);
  if (distance > 0) {
    const remaining = length - wrap(from, length);
    const time = state.elapsed - Math.max(0, 1 - remaining / distance) * dt * 1000;
    return [car, from, car.progress, time, true];
  }
}
