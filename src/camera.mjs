export const DRIVING_CAMERAS = Object.freeze(['chase', 'cockpit', 'halo', 'frontwing', 'rear']);

export function carBodyFrame(team, x, groundY, z, heading, suspension) {
  const sign = team === 'mclaren' || team === 'redbull' ? 1 : -1;
  const originY = team === 'mclaren' ? .577 : team === 'redbull' ? .075 : .5;
  return {
    team, x, y: groundY + originY, z, originY, sign,
    heading: heading + (sign < 0 ? Math.PI : 0),
    pitch: suspension.pitch * sign,
    roll: suspension.roll * sign,
  };
}

export function bodyDirection(frame, vector) {
  const [x, y, z] = vector;
  const cp = Math.cos(frame.pitch), sp = Math.sin(frame.pitch);
  const cr = Math.cos(frame.roll), sr = Math.sin(frame.roll);
  const px = cp * x - sp * y, py = sp * x + cp * y;
  const ry = cr * py - sr * z, rz = sr * py + cr * z;
  const ch = Math.cos(frame.heading), sh = Math.sin(frame.heading);
  return [ch * px - sh * rz, ry, sh * px + ch * rz];
}

export function cockpitCamera(frame, mode = 'cockpit') {
  const halo = mode === 'halo';
  let mount;
  if (mode === 'frontwing') {
    const longNose = frame.team === 'mclaren';
    const height = longNose ? .53 : frame.team === 'redbull' ? .48 : .425;
    mount = { forward: longNose ? 2.39 : 1.77, height, left: .22, lookDown: 18, fov: 62 };
  } else if (frame.team === 'mercedes') {
    mount = halo
      ? { forward: -.18, height: 1.17, lookDown: 15, fov: 64 }
      : { forward: .10, height: .79, lookDown: 5, fov: 72 };
  } else if (frame.team === 'mclaren') {
    mount = halo
      ? { forward: .02, height: 1.19, lookDown: 12, fov: 75 }
      : { forward: .13, height: .81, lookDown: 4, fov: 72 };
  } else if (halo && frame.team === 'redbull') {
    mount = { forward: -.17, height: 1.02, lookDown: 15, fov: 57 };
  } else if (halo) {
    mount = { forward: -.35, height: 1.12, lookDown: 8, fov: 75 };
  } else if (['redbull', 'ferrari', 'astonmartin'].includes(frame.team)) {
    mount = { forward: -.10, height: .72, lookDown: 2, fov: 70 };
  } else {
    return null;
  }
  const offset = bodyDirection(frame, [mount.forward * frame.sign, mount.height - frame.originY, -(mount.left || 0) * frame.sign]);
  const eye = [frame.x + offset[0], frame.y + offset[1], frame.z + offset[2]];
  const angle = mount.lookDown * Math.PI / 180;
  const forward = bodyDirection(frame, [Math.cos(angle) * frame.sign, -Math.sin(angle), 0]);
  return {
    eye,
    center: eye.map((value, i) => value + forward[i] * 22),
    up: bodyDirection(frame, [0, 1, 0]),
    fov: mount.fov,
    near: .05,
  };
}
