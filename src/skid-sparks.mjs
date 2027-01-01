// Particle parameters and Canvas strokes from the approved skid-sparks demo.
const STEP = 1 / 120;
const TIME_EPSILON = 1e-8;
const BRAKE_HOLD = .1;
export const SPARK_LIFETIME_MS = 825;

export function createSkidSparks() {
  let time = 0, hold = 0, debt = 0, remainder = 0, seed = 3;
  let particles = [];

  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function reset() {
    time = hold = debt = remainder = 0;
    seed = 3;
    particles.length = 0;
  }

  function spawn() {
    const contact = rand() < .57;
    const high = !contact && rand() < .16;
    const hot = rand(), jet = Math.sin(time * 42) * .065;
    particles.push({
      x: -1.68 - rand() * .18,
      y: .012 + rand() * .018,
      z: jet + (rand() - .5) * .22,
      vx: contact ? -(.7 + rand() * 4) : -(3 + rand() * 14),
      vy: high ? 4 + rand() * 3.9 : .12 + rand() ** 2 * 2.4,
      vz: (rand() - .5) * (high ? 5.4 : 3.7),
      life: contact ? .045 + rand() * .09 : .09 + rand() ** 2 * (high ? .73 : .36),
      heat: hot,
      w: .5 + rand() ** 2 * 1.1,
      age: 0,
      bounces: 0
    });
  }

  function advance(dt, speed, heavyBrake, recordedEmission) {
    const braking = heavyBrake && speed >= 310;
    // Drop any time accumulated before a release or a speed threshold crossing.
    if (!braking) hold = 0;
    remainder += dt;
    while (remainder + TIME_EPSILON >= STEP) {
      remainder -= STEP;
      time += STEP;
      if (braking) hold += STEP;
      if (recordedEmission ?? (braking && hold + TIME_EPSILON >= BRAKE_HOLD)) {
        const pulse = (.5 + .5 * Math.sin(time * 22 + .85 * Math.sin(time * 11))) ** 2;
        debt += STEP * (590 + 1750 * pulse);
        while (debt >= 1) {
          spawn();
          debt--;
        }
      }
      let alive = 0;
      for (const p of particles) {
        p.age += STEP;
        p.x += p.vx * STEP;
        p.z += p.vz * STEP;
        p.y += p.vy * STEP;
        p.vy -= 17 * STEP;
        if (p.y < .009) {
          p.y = .009;
          p.vy = Math.abs(p.vy) * .27;
          p.bounces++;
          if (p.bounces === 1) p.vz += (rand() - .5) * .65;
        }
        if (p.age < p.life) particles[alive++] = p;
      }
      particles.length = alive;
    }
  }

  function paint(ctx, m, x, ground, z, heading) {
    const {width, height} = ctx.canvas;
    const cosine = Math.cos(heading), sine = Math.sin(heading);
    function project(px, py, pz) {
      const X = x + cosine * px - sine * pz;
      const Y = ground + py;
      const Z = z + sine * px + cosine * pz;
      const w = m[3] * X + m[7] * Y + m[11] * Z + m[15];
      return [
        (1 + (m[0] * X + m[4] * Y + m[8] * Z + m[12]) / w) * width * .5,
        (1 - (m[1] * X + m[5] * Y + m[9] * Z + m[13]) / w) * height * .5,
        w
      ];
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of particles) {
      const tip = project(p.x, p.y, p.z);
      const delay = .004 + .010 * p.heat;
      const tail = project(p.x - delay * p.vx, Math.max(.01, p.y - delay * p.vy), p.z - delay * p.vz);
      if (tip[2] < .3 || tail[2] < .3) continue;
      const life = Math.max(0, 1 - p.age / p.life);
      const heat = Math.min(1, .28 + .76 * life + .16 * p.heat);
      ctx.strokeStyle = `rgba(255,${Math.round(75 + 171 * heat)},${Math.round(16 + 201 * heat ** 2)},${.22 + .73 * life})`;
      ctx.lineWidth = Math.min(3, p.w * 11 / tip[2]);
      ctx.beginPath();
      ctx.moveTo(tail[0], tail[1]);
      ctx.lineTo(tip[0], tip[1]);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  return {reset, advance, paint, get emitting() { return hold + TIME_EPSILON >= BRAKE_HOLD; }, get active() { return particles.length > 0; }};
}

export function createSkidSparksLayer(scene) {
  const sparks = createSkidSparks();
  let layer, ctx;

  function hide() {
    if (layer) layer.hidden = true;
  }

  return {
    advance: sparks.advance,
    get emitting() { return sparks.emitting; },
    reset() {
      sparks.reset();
      hide();
    },
    draw(matrix, x, ground, z, heading) {
      if (!sparks.active) {
        hide();
        return;
      }
      if (!layer) {
        layer = document.createElement('canvas');
        layer.setAttribute('aria-hidden', 'true');
        Object.assign(layer.style, {
          position: 'fixed', inset: '0', width: '100%', height: '100%',
          pointerEvents: 'none', mixBlendMode: 'plus-lighter'
        });
        scene.after(layer);
        ctx = layer.getContext('2d');
      }
      if (layer.width !== scene.width || layer.height !== scene.height) {
        layer.width = scene.width;
        layer.height = scene.height;
      }
      layer.hidden = false;
      ctx.clearRect(0, 0, layer.width, layer.height);
      sparks.paint(ctx, matrix, x, ground(), z, heading);
    }
  };
}
