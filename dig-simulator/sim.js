// NightRoot digging physics. Resistive force theory (RFT), Li, Zhang & Goldman 2013 (Science 339:1408).
// Units inside: cm, N, N·cm, s. Depth is below the undisturbed sand surface.
function rftZ(b, g) {                       // vertical stress per depth for a plate tilted b, moving at angle g
  const c = Math.cos, s = Math.sin;
  return .206 + .169 * c(2 * b) + .212 * s(2 * b + g) + .358 * s(g) + .055 * s(-2 * b + g);
}
function rftX(b, g) {                       // horizontal stress per depth
  const c = Math.cos, s = Math.sin;
  return -.124 * c(2 * b + g) + .253 * c(g) + .007 * c(-2 * b + g) + .088 * s(2 * b);
}
const G0 = 9.81, FRICTION = .4, K0 = .45, RHO = 1600;
const TIP = 3, FL0 = 1, FL1 = 9, NOSE = 10, BODY = 13, RBODY = 3.75;   // cm along the pod, from the tip

// radius of the solid center of the nose at height h above the tip
function coreR(h, p) {
  const top = p.core / 20;
  if (p.shape === 'taper') return Math.min(top, .2 + (top - .2) * h / NOSE);
  return h < TIP ? .2 + (top - .2) * h / TIP : top;
}
function flightR(h, p) {                    // flights grow over the first half turn
  const R = p.auger / 20, start = .2 + 1.5;
  return h < TIP ? start + (R - start) * Math.max(0, (h - FL0) / (TIP - FL0)) : R;
}

// All forces at one tip depth. Returns N and N·cm.
function forces(zTip, p) {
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
  // fins: vertical plates pushed sideways, 4 of 1 x 8 cm, 2.5 to 10.5 cm above the body's bottom
  let fin = 0;
  for (let y = 2.5; y < 10.5; y += .5) { const z = zs - y - .25; if (z > 0) fin += 4 * .5 * zeta * rftX(Math.PI / 2, 0) * z * (RBODY + .5); }
  return { tip, shelf, side, weight, resist, need, pull, fin, tSkin, tPull: pull > 0 ? arm / pull : 0 };
}

function simulate(p) {
  const out = [], w0 = p.rpm * 2 * Math.PI / 60 * p.power / 100, tMax = p.stall * 100 * p.power / 100;
  const imax = 1200, i0 = 60;
  let z = .5, t = 0, wh = 0, why = 'time';
  const dt = .1;
  while (t < 600) {
    const f = forces(z, p);
    const torque = f.tSkin + f.need * f.tPull, slip = f.pull > 0 ? f.need / f.pull : (f.need > 0 ? 1 : 0);
    const w = w0 * (1 - torque / tMax);
    const row = { t, z, torque, ...f, slip, w, mA: i0 + (imax - i0) * p.power / 100 * Math.min(1, torque / tMax), wh, v: 0 };
    if (slip >= 1) { why = 'push'; out.push(row); break; }
    if (w <= 0) { why = 'torque'; out.push(row); break; }
    row.v = p.pitch / 10 * w / (2 * Math.PI) * (1 - slip);
    out.push(row);
    if (row.v < .02 && z < p.target) { why = f.pull * f.tPull > tMax - f.tSkin ? 'torque' : 'push'; break; }
    if (z >= p.target) { why = 'done'; break; }
    wh += 12 * row.mA / 1000 * p.power / 100 * dt / 3600;
    z += row.v * dt; t += dt;
  }
  return { rows: out, why, depth: z, time: t, wh, torque: Math.max(...out.map(r => r.torque)), mA: Math.max(...out.map(r => r.mA)) };
}
function minCleared(p) {                    // least sand clearing (%) that still reaches the target
  if (simulate({ ...p, cleared: 100 }).why !== 'done') return null;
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
  const tMax = p.stall * 100 * p.power / 100;
  return f.weight + (f.pull > 0 ? Math.max(0, Math.min(f.pull, (tMax - f.tSkin) / f.tPull)) : 0);
}
if (typeof module !== 'undefined') module.exports = { forces, simulate, minCleared, minExtra, available, rftZ, rftX };
