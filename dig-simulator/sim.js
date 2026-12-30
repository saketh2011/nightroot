// Dig simulator for auger-driven diggers in dry sand, by the NightRoot team. MIT License.
// Resistive force theory (RFT), Li, Zhang & Goldman 2013 (Science 339:1408).
// Units inside: cm, N, N·cm, s. Depth is below the undisturbed sand surface.
function rftZ(b, g) {                       // vertical stress per depth for a plate tilted b, moving at angle g
  const c = Math.cos, s = Math.sin;
  return .206 + .169 * c(2 * b) + .212 * s(2 * b + g) + .358 * s(g) + .055 * s(-2 * b + g);
}
function rftX(b, g) {                       // horizontal stress per depth
  const c = Math.cos, s = Math.sin;
  return -.124 * c(2 * b + g) + .253 * c(g) + .007 * c(-2 * b + g) + .088 * s(2 * b);
}
const G0 = 9.81, K0 = .45;

// Every setting, with the NightRoot pod as the default. Pass only the ones you want to change.
const DEFAULTS = {
  // nose (sizes in mm)
  auger: 76,        // outer width of the auger
  core: 30,         // width of the solid center
  pitch: 40,        // distance the auger moves in one turn
  nose: 100,        // length of the nose
  shape: 'cyl',     // 'cyl' = straight center with a pointed tip, 'taper' = cone along the whole nose
  // body (mm)
  body: 75, bodyLen: 130,
  fins: 4, finWidth: 10, finLen: 80,
  // weight (kg)
  mass: .8, extra: 0,
  // motor
  rpm: 60, stall: 1,              // free speed, stall torque in N·m
  volts: 12, amps: 1.2, idle: .06, // supply voltage, stall current and free current in A
  power: 70,                      // % power
  // ground
  stiffness: .25,   // N/cm³, from a push test
  cleared: 50,      // % of the sand under the digger that gets moved out of the way (unknown until you test)
  friction: .4,     // sand against the digger's surface
  density: 1600,    // kg/m³
  gravity: 1,       // 1 = Earth, 1/6 = Moon, 0.38 = Mars
  target: 30,       // tip depth to reach, cm
};
const full = p => p && p._full ? p : { ...DEFAULTS, ...p, _full: true };

// radius of the solid center of the nose at height h above the tip
function coreR(h, p) {
  const top = p.core / 20, NOSE = p.nose / 10, TIP = NOSE * .3;
  if (p.shape === 'taper') return Math.min(top, .2 + (top - .2) * h / NOSE);
  return h < TIP ? .2 + (top - .2) * h / TIP : top;
}
function flightR(h, p) {                    // flights grow over the first half turn
  const R = p.auger / 20, start = Math.min(R, 1.7), TIP = p.nose * .03, FL0 = p.nose * .01;
  return h < TIP ? start + (R - start) * Math.max(0, (h - FL0) / (TIP - FL0)) : R;
}

// All forces at one tip depth. Returns N and N·cm.
function forces(zTip, p) {
  p = full(p);
  const NOSE = p.nose / 10, FL0 = NOSE * .1, FL1 = NOSE * .9, BODY = p.bodyLen / 10, RBODY = p.body / 20, FRICTION = p.friction, RHO = p.density;
  const g = p.gravity, zeta = p.stiffness * g, left = 1 - p.cleared / 100;
  const sig = RHO * G0 * g * 1e-6;          // N/cm2 of overburden per cm depth
  let tip = 0, shelf = 0, side = 0, pull = 0, arm = 0, tSkin = 0;
  const n = 100, dh = NOSE / n;
  for (let i = 0; i < n; i++) {
    const h = (i + .5) * dh, z = zTip - h;
    if (z <= 0) break;
    const r = coreR(h, p), dr = coreR(h + dh / 2, p) - coreR(h - dh / 2, p);
    if (dr > 0) {                           // center pushes sand down and aside, like a cone
      const b = Math.atan2(dh, dr);         // steepness of the cone wall from horizontal
      tip += zeta * Math.max(0, rftZ(b, Math.PI / 2)) * z * 2 * Math.PI * r * Math.hypot(dh, dr) * left;
    }
    tSkin += FRICTION * K0 * sig * z * 2 * Math.PI * r * r * dh;
    if (h > FL0 && h < FL1) {
      const R = flightR(h, p);
      if (R > r) {
        const turns = dh / (p.pitch / 10), A = Math.PI * (R * R - r * r) * turns, rm = 2 / 3 * (R ** 3 - r ** 3) / (R * R - r * r);
        const f = zeta * -rftZ(0, -Math.PI / 2) * z * A;   // sand above a plate resists being lifted
        pull += f;
        arm += f * rm * Math.tan(Math.atan(p.pitch / 10 / (2 * Math.PI * rm)) + Math.atan(FRICTION));
        tSkin += FRICTION * K0 * sig * z * 2 * A * rm;
      }
    }
  }
  const zs = zTip - NOSE, rc = coreR(NOSE, p);
  if (zs > 0) {
    shelf = zeta * rftZ(0, Math.PI / 2) * zs * Math.PI * Math.max(0, RBODY ** 2 - rc * rc) * left;
    const len = Math.min(zs, BODY);
    side = FRICTION * K0 * sig * (zs - len / 2) * 2 * Math.PI * RBODY * len;
    if (p.auger / 20 > RBODY + .1) side *= .5; // loosened sand beside the body when the hole is wider
  }
  const weight = (p.mass + p.extra) * G0 * g;
  const resist = tip + shelf + side, need = Math.max(0, resist - weight);
  // fins: vertical plates pushed sideways. This is the most twist they can hold, in N·cm. It does not affect depth.
  const fw = p.finWidth / 10, fl = Math.min(p.finLen / 10, BODY), f0 = Math.min(2.5, (BODY - fl) / 2);
  let fin = 0;
  for (let y = f0; y < f0 + fl - 1e-9; y += .5) { const z = zs - y - .25; if (z > 0) fin += p.fins * .5 * fw * zeta * rftX(Math.PI / 2, 0) * z * (RBODY + fw / 2); }
  return { tip, shelf, side, weight, resist, need, pull, fin, tSkin, tPull: pull > 0 ? arm / pull : 0 };
}

// Digs until it reaches the target, stalls, or 10 minutes pass.
// why: 'done', 'torque' (motor stalled), 'push' (auger cannot pull harder) or 'time'.
function simulate(p) {
  p = full(p);
  const out = [], w0 = p.rpm * 2 * Math.PI / 60 * p.power / 100, tMax = p.stall * 100 * p.power / 100;
  const imax = p.amps * 1000, i0 = p.idle * 1000;
  let z = .5, t = 0, wh = 0, why = 'time';
  const dt = .1, crawl = Math.min(.02, .05 * p.pitch / 10 * w0 / (2 * Math.PI)); // slower than this (cm/s) counts as stalled
  while (t < 600) {
    const f = forces(z, p);
    const torque = f.tSkin + f.need * f.tPull, slip = f.pull > 0 ? f.need / f.pull : (f.need > 0 ? 1 : 0);
    const w = w0 * (1 - torque / tMax);
    const row = { t, z, torque, ...f, slip, w, mA: i0 + (imax - i0) * p.power / 100 * Math.min(1, torque / tMax), wh, v: 0 };
    if (slip >= 1) { why = 'push'; out.push(row); break; }
    if (w <= 0) { why = 'torque'; out.push(row); break; }
    row.v = p.pitch / 10 * w / (2 * Math.PI) * (1 - slip);
    out.push(row);
    if (row.v < crawl && z < p.target) { why = torque / tMax > slip ? 'torque' : 'push'; break; }
    if (z >= p.target) { why = 'done'; break; }
    wh += p.volts * row.mA / 1000 * p.power / 100 * dt / 3600;
    const left = p.target - z;              // the last step is shortened to land on the target
    if (row.v * dt >= left) { t += left / row.v; z = p.target; } else { t += dt; z += row.v * dt; }
  }
  return { rows: out, why, depth: z, time: t, wh, torque: Math.max(...out.map(r => r.torque)), mA: Math.max(...out.map(r => r.mA)) };
}
function minCleared(p) {                    // least sand clearing (%) that still reaches the target
  if (simulate({ ...p, cleared: 100 }).why !== 'done') return null;
  if (simulate({ ...p, cleared: 0 }).why === 'done') return 0;
  let a = 0, b = 100;
  while (b - a > .5) { const m = (a + b) / 2; simulate({ ...p, cleared: m }).why === 'done' ? b = m : a = m; }
  return Math.ceil(b);
}
function minExtra(p) {                      // least added weight (kg) that reaches the target, up to 40
  const ok = m => simulate({ ...p, extra: m }).why === 'done';
  if (ok(0)) return 0;
  if (!ok(40)) return null;
  let a = 0, b = 40;
  while (b - a > .1) { const m = (a + b) / 2; ok(m) ? b = m : a = m; }
  return Math.ceil(b * 2) / 2;
}
function available(f, p) {                  // most downward force: weight plus what auger and motor can pull
  p = full(p);
  const tMax = p.stall * 100 * p.power / 100;
  return f.weight + (f.pull > 0 ? Math.max(0, Math.min(f.pull, (tMax - f.tSkin) / f.tPull)) : 0);
}
if (typeof module !== 'undefined') module.exports = { DEFAULTS, forces, simulate, minCleared, minExtra, available, rftZ, rftX };
