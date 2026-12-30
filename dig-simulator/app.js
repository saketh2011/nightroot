// Page code for the dig simulator. All the physics is in sim.js.
{
const $ = id => document.getElementById(id), D = { ...DEFAULTS };
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const f1 = v => v.toFixed(1);
const WORLDS = { earth: 1, moon: 1 / 6, mars: .38 };

// The last two are made-up examples to start from, not real products.
const presets = [
  ['NightRoot pod', 'Our lunar night pod', {}],
  ['Sensor probe', 'Small example', { auger: 40, core: 14, pitch: 20, nose: 60, body: 36, bodyLen: 90, fins: 3, finWidth: 8, finLen: 40, mass: .25, rpm: 100, stall: .4, volts: 6, amps: 1.5, idle: .08, power: 100, target: 15 }],
  ['Ground anchor', 'Large example', { auger: 150, core: 30, pitch: 70, nose: 200, body: 30, bodyLen: 600, fins: 0, mass: 4, rpm: 20, stall: 60, volts: 24, amps: 15, idle: .8, power: 100, target: 70 }],
];
const OWN = presets.length;               // index of the "your own" card

let P = { ...D }, base = { auger: D.auger, core: D.core, shape: D.shape }, R;
let active = 0, own = null, noses = [];
let playing = true, clock = 0, rate = 1, spin = 0, last = 0, dirty = true;

// ---- results, remembered so the cards, the summary and the nose list share work ----
const memo = new Map();
function cached(kind, p, fn) {
  const k = kind + JSON.stringify({ ...D, ...p });
  if (!memo.has(k)) { if (memo.size > 600) memo.clear(); memo.set(k, fn(p)); }
  return memo.get(k);
}
const outcome = p => cached('o', p, q => { const r = simulate(q); return { why: r.why, depth: r.depth, time: r.time }; });
const leastCleared = p => cached('c', p, minCleared), leastExtra = p => cached('e', p, minExtra);

// Slow work runs in small steps after the page has updated. A newer change cancels it.
let job = 0, timer;
function later(steps) {
  const id = ++job; clearTimeout(timer);
  const next = () => { if (id !== job || !steps.length) return; steps.shift()(); timer = setTimeout(next); };
  timer = setTimeout(next, 120);
}

// ---- controls ----
const F = [
  ['cleared', 'Sand cleared from under the body', 0, 100, 1, v => v + '%', 'Unknown until you test. At 0% the sand has nowhere to go.'],
  ['stiffness', 'Sand stiffness', .1, 1, .01, v => v.toFixed(2) + ' N/cm³', 'Loose grains are about 0.2 to 0.25, packed about 0.35 to 0.5.'],
  ['extra', 'Added weight', 0, 20, .5, v => v + ' kg'],
];
const G = [
  ['Nose', [['auger', 'Auger width (mm)', 10, 400], ['core', 'Center width (mm)', 4, 390], ['pitch', 'Pitch (mm)', 5, 300], ['nose', 'Length (mm)', 20, 600]]],
  ['Body', [['body', 'Width (mm)', 5, 400], ['bodyLen', 'Length (mm)', 10, 2000], ['mass', 'Weight (kg)', .01, 200]]],
  ['Fins', [['fins', 'How many', 0, 12, 1], ['finWidth', 'Width (mm)', 1, 200], ['finLen', 'Length (mm)', 5, 1000]]],
  ['Motor', [['stall', 'Stall torque (N·m)', .01, 1000], ['rpm', 'Free speed (RPM)', 1, 1000], ['power', 'Power (%)', 10, 100], ['volts', 'Voltage (V)', 1, 400], ['amps', 'Stall current (A)', .05, 200], ['idle', 'Free current (A)', 0, 50]]],
  ['Goal', [['target', 'Tip depth (cm)', 5, 150]]],
];
const fields = G.flatMap(([, fs]) => fs);

$('ctl').innerHTML = '<div class="f"><label for="pick">Nose</label><select id="pick"></select></div>' + F.map(([k, n, a, b, s, , h]) =>
  `<div class="f"><label for="${k}">${n}</label><output id="o-${k}" for="${k}"></output><input type="range" id="${k}" min="${a}" max="${b}" step="${s}">${h ? `<small>${h}</small>` : ''}</div>`).join('');
$('ctl2').innerHTML = G.map(([t, fs]) => `<fieldset class="g"><legend>${t}</legend>${fs.map(([k, n, a, b, s]) =>
  `<label for="${k}">${n}<input type="number" id="${k}" min="${a}" max="${b}" step="${s || 'any'}" inputmode="decimal" required></label>`).join('')}${
  t === 'Nose' ? '<label for="shape">Center shape<select id="shape"><option value="cyl">Straight</option><option value="taper">Cone</option></select></label>' : ''}</fieldset>`).join('');
$('pods').innerHTML = [...presets, ['Your own', '']].map(([n, s], i) =>
  `<button class="pod" data-i="${i}" aria-pressed="false"><canvas aria-hidden="true"></canvas><span><b>${n}</b><span class="sub">${s}</span><span class="res"></span></span></button>`).join('');
$('nums').innerHTML = ['Tip depth', 'Time', 'Motor torque', 'Motor current', 'Fins can hold'].map(n => `<div><dt>${n}</dt><dd></dd></div>`).join('');
const cards = [...$('pods').children], nums = [...$('nums').querySelectorAll('dd')];

function setNoses() {
  base = { auger: P.auger, core: P.core, shape: P.shape };
  const b = base.auger, w = m => Math.round(b * m), wide = a => ({ auger: a, core: Math.max(base.core, b - 2), shape: 'taper' });
  noses = [[`${b} mm (yours)`, { ...base }], [`${w(1.05)} mm`, { ...base, auger: w(1.05) }], [`${w(1.12)} mm`, { ...base, auger: w(1.12) }], [`${b} mm, wide center`, wide(b)], [`${w(1.12)} mm, wide center`, wide(w(1.12))]];
  $('pick').innerHTML = noses.map(([n], i) => `<option value="${i}">${n}</option>`).join('');
}
const noseIndex = () => noses.findIndex(([, q]) => q.auger === P.auger && q.core === P.core && q.shape === P.shape);

function sync() {
  for (const [k, , , , , f] of F) { $(k).value = P[k]; $('o-' + k).textContent = f(P[k]); }
  for (const [k] of fields) if (document.activeElement !== $(k)) $(k).value = P[k];
  $('shape').value = P.shape; $('pick').value = noseIndex();
  for (const w in WORLDS) $(w).setAttribute('aria-pressed', P.gravity === WORLDS[w]);
}
const setup = i => ({ ...D, ...(i === OWN ? own : presets[i][2]), gravity: P.gravity, stiffness: P.stiffness });
function load(i) {
  if (i === OWN) {
    $('more').open = true;
    if (!own) { own = { ...P }; }         // start from whatever is loaded now
  }
  P = setup(i); active = i; setNoses(); note(); sync(); run();
}
function changed() { active = OWN; own = { ...P }; note(); sync(); run(); }   // a size or motor value was edited
function note() {
  const bad = fields.find(([k]) => !$(k).checkValidity() && document.activeElement === $(k));
  $('note').textContent = bad ? `${bad[1].replace(/ \(.*/, '')} must be ${bad[4] ? 'a whole number ' : ''}from ${bad[2]} to ${bad[3]}. Still using ${P[bad[0]]}.`
    : P.core >= P.auger ? 'The center is as wide as the auger, so there is no blade to pull it down.' : '';
}

// ---- run ----
function run() {
  R = simulate(P);
  const ok = R.why === 'done', slow = R.why === 'time', v = $('verdict');
  v.className = ok ? 'good' : 'bad';
  v.textContent = ok ? `Reaches ${P.target} cm in ${R.time.toFixed(0)} s` : slow ? `Only ${f1(R.depth)} cm deep after 10 minutes` : `Stalls at ${f1(R.depth)} cm`;
  const l = R.rows.at(-1), big = l.shelf >= l.tip && l.shelf >= l.side ? 'the flat bottom of the body' : l.tip >= l.side ? 'the center of the nose' : 'rubbing along the body';
  const reason = ok ? '' : slow ? 'It is still moving, but too slowly to finish. Try a faster motor or a longer pitch.'
    : `Most of the push back comes from ${big}, and ${R.why === 'torque' ? 'the motor has no torque left' : 'the auger cannot pull any harder'}.`;
  $('why').textContent = reason;
  rate = [1, 2, 5, 10, 20, 50].find(q => R.time / q <= 14) || 50;   // long digs replay faster
  clock = still ? R.time : 0; playing = !still; dirty = true;
  charts(); real(); paintCards(); paintNoses();
  const p = { ...P }, steps = [];
  if (!slow) steps.push(() => {
    const c = leastCleared(p);
    if (ok) { $('why').textContent = c === 0 ? 'It would still get there with none of the sand cleared.' : `It would still get there with as little as ${c}% of the sand cleared.`; return; }
    const e = leastExtra(p);
    $('why').textContent = `${reason} To reach ${p.target} cm it needs ${c === null ? 'more than clearing alone' : `at least ${c}% of the sand cleared`}${e === null ? '.' : `, or about ${e} kg of added weight.`}`;
  });
  cards.forEach((_, i) => { if (i !== active && (i !== OWN || own)) steps.push(() => { outcome(setup(i)); paintCards(); }); });
  noses.forEach(([, q]) => { steps.push(() => { outcome({ ...p, ...q }); paintNoses(); }); steps.push(() => { leastCleared({ ...p, ...q }); paintNoses(); }); });
  later(steps);
}
const known = (kind, p) => memo.get(kind + JSON.stringify({ ...D, ...p }));

function paintCards() {
  cards.forEach((c, i) => {
    const on = i === active, empty = i === OWN && !own, p = on ? P : empty ? null : setup(i), r = on ? R : p && known('o', p), el = c.querySelector('.res');
    c.setAttribute('aria-pressed', on);
    if (i === OWN) c.querySelector('.sub').textContent = empty ? 'Type in your sizes, weight and motor' : `${own.auger} mm auger`;
    el.className = 'res' + (r ? r.why === 'done' ? ' ok' : ' no' : '');
    el.textContent = empty ? '' : !r ? 'Working…' : r.why === 'done' ? `Reaches ${p.target} cm` : r.why === 'time' ? `Too slow for ${p.target} cm` : `Stalls at ${f1(r.depth)} of ${p.target} cm`;
    thumb(c.querySelector('canvas'), p || setup(0), empty);
  });
}
function paintNoses() {
  const now = noseIndex(), box = $('cmp');
  if (box.children.length !== noses.length) box.innerHTML = noses.map((_, i) => `<button class="n" data-i="${i}"><b></b><span class="bar"><i></i></span><span></span></button>`).join('');
  noses.forEach(([n, q], i) => {
    const b = box.children[i], p = { ...P, ...q }, r = known('o', p), c = known('c', p), hit = r && r.why === 'done', bar = b.querySelector('i');
    b.setAttribute('aria-pressed', i === now); b.children[0].textContent = n;
    bar.style.width = r ? Math.min(100, r.depth / P.target * 100) + '%' : 0; bar.className = hit ? 'hit' : '';
    b.children[2].innerHTML = r ? `<b>${f1(Math.min(r.depth, P.target))} cm</b>${hit ? ', <span class="ok">reaches target</span>' : ''}<br>${c === undefined ? 'Working…' : c === null ? 'cannot reach it by clearing alone' : `needs ${c}% cleared`}` : 'Working…';
  });
}

// ---- real dig ----
function pts() { return $('data').value.split('\n').map(l => (l.match(/\d*\.?\d+/g) || []).map(Number)).filter(q => q.length > 1).map(q => [q[0], q[1]]).sort((a, b) => a[0] - b[0]); }
const depthAt = (r, t) => r.rows[Math.min(r.rows.length - 1, Math.max(0, Math.round(t / .1)))].z;
const miss = (p, d) => { const r = simulate({ ...p, target: Math.max(60, P.target * 1.5) }); return d.reduce((s, [t, z]) => s + Math.abs(depthAt(r, t) - z), 0) / d.length; };
function real(msg) {
  const d = pts(); $('fit').disabled = d.length < 3; $('clr').disabled = !$('data').value;
  if (d.length < 3) { $('rout').textContent = 'Add at least three readings.'; $('rnote').textContent = 'The average gap between the simulator and your dig will show here.'; return; }
  const m = miss(P, d);
  $('rout').textContent = msg || `On average, the simulator is ${f1(m)} cm away from your readings.`;
  $('rnote').textContent = msg ? `After that change, the average gap is ${f1(m)} cm.` : 'Find the best match changes only the sand cleared setting, because nobody can measure that directly.';
}
$('fit').onclick = () => {
  const d = pts(); let best = [1e9, 0];
  for (let c = 0; c <= 100; c++) { const m = miss({ ...P, cleared: c }, d); if (m < best[0] - 1e-6) best = [m, c]; }
  P.cleared = best[1]; sync(); run();
  real(best[0] > 3 ? `Closest is ${best[1]}% cleared, but it still doesn't fit well. Check the sand, weight and motor settings.` : `Your dig fits best with ${best[1]}% of the sand cleared.`);
};
const save = () => { try { localStorage.setItem('nightroot-dig', $('data').value); } catch {} };
$('data').addEventListener('input', () => { save(); charts(); real(); });
$('clr').onclick = () => { $('data').value = ''; save(); charts(); real(); };

// ---- charts ----
const PADL = 44, PADR = 10, PADT = 24, PADB = 42, CH = 300;
function ticks(m) { const r = m / 4, p = 10 ** Math.floor(Math.log10(r)), k = [1, 2, 5, 10].find(q => q * p >= r) * p, o = []; for (let v = 0; v <= m * 1.001; v += k) o.push(v); return o; }
function plot(id, xm, ym, lx, ly, series, extra, read) {
  const s = $(id), W = s.clientWidth; if (!W) return;
  const X = v => PADL + v / xm * (W - PADL - PADR), Y = v => CH - PADB - v / ym * (CH - PADB - PADT);
  s.setAttribute('viewBox', `0 0 ${W} ${CH}`);
  s.innerHTML = `<clipPath id="k${id}"><rect x="${PADL}" y="${PADT}" width="${W - PADL - PADR}" height="${CH - PADB - PADT}"/></clipPath>`
    + ticks(ym).map(v => `<line class="grid" x1="${PADL}" x2="${W - PADR}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${PADL - 8}" y="${Y(v) + 4}" text-anchor="end">${+v.toFixed(2)}</text>`).join('')
    + ticks(xm).map(v => `<text x="${X(v)}" y="${CH - PADB + 18}" text-anchor="middle">${+v.toFixed(2)}</text>`).join('')
    + `<text x="${W - PADR}" y="${CH - 4}" text-anchor="end">${lx}</text><text x="0" y="12">${ly}</text>`
    + series.map(([q, col]) => `<polyline clip-path="url(#k${id})" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" points="${q.map(([a, c]) => X(a).toFixed(1) + ',' + Y(c).toFixed(1)).join(' ')}"/>`).join('')
    + extra(X, Y, W) + '<g class="cross"></g>';
  const cross = s.querySelector('.cross'), box = s.parentNode;
  s.onpointermove = e => {
    const x = Math.min(xm, Math.max(0, (e.clientX - s.getBoundingClientRect().left - PADL) / (W - PADL - PADR) * xm)), { at, dots, text } = read(x);
    let tip = box.querySelector('.tip'); if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; box.append(tip); }
    cross.innerHTML = `<line x1="${X(at)}" x2="${X(at)}" y1="${PADT}" y2="${Y(0)}" stroke="var(--edge)"/>` + dots.filter(([v]) => v <= ym).map(([v, c]) => `<circle cx="${X(at)}" cy="${Y(v)}" r="4" fill="${c}" stroke="var(--card)" stroke-width="2"/>`).join('');
    tip.innerHTML = text; tip.style.left = Math.max(0, X(at) + 12 + tip.offsetWidth > W ? X(at) - 12 - tip.offsetWidth : X(at) + 12) + 'px';
  };
  s.onpointerleave = () => { cross.innerHTML = ''; box.querySelector('.tip')?.remove(); };
  box.querySelector('.tip')?.remove();
}
const key = (c, n, dot) => `<span><i class="${dot ? 'dot' : ''}" style="background:${c}"></i>${n}</span>`;
const dash = (x1, x2, y1, y2) => `<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="var(--edge)" stroke-dasharray="4 4"/>`;
function charts() {
  const zm = Math.max(P.target * 1.25, R.depth * 1.5), zs = Array.from({ length: 100 }, (_, i) => (i + 1) * zm / 100), fs = zs.map(z => forces(z, P));
  const a = fs.map((f, i) => [zs[i], available(f, P)]), r = fs.map((f, i) => [zs[i], f.resist]);
  const ym = Math.max(1, Math.max(...a.map(v => v[1])) * 1.35), stop = R.rows.at(-1), stalled = R.why === 'torque' || R.why === 'push';
  plot('c1', zm, ym, 'Tip depth (cm)', 'Newtons', [[a, 'var(--down)'], [r, 'var(--up)']],
    (X, Y) => dash(X(P.target), X(P.target), PADT, Y(0)) + `<text x="${X(P.target) + 6}" y="${PADT + 10}">target</text>` + (stalled ? `<circle cx="${X(stop.z)}" cy="${Y(Math.min(ym, stop.resist))}" r="5" fill="var(--ink)" stroke="var(--card)" stroke-width="2"/>` : ''),
    x => { const i = Math.min(99, Math.max(0, Math.round(x / zm * 100) - 1)); return { at: zs[i], dots: [[a[i][1], 'var(--down)'], [r[i][1], 'var(--up)']], text: `${f1(zs[i])} cm deep<br>${f1(a[i][1])} N down<br>${f1(r[i][1])} N pushing back` }; });
  $('l1').innerHTML = key('var(--down)', 'Downward force') + key('var(--up)', 'Sand pushing back') + (stalled ? key('var(--ink)', 'Stalls here', 1) : '');
  const d = pts(), tm = Math.max(2, R.time * 1.08, ...d.map(q => q[0] * 1.05)), dm = Math.max(P.target, R.depth, ...d.map(q => q[1])) * 1.15;
  const step = Math.max(1, Math.floor(R.rows.length / 400)), line = R.rows.filter((_, i) => i % step === 0 || i === R.rows.length - 1).map(q => [q.t, q.z]);
  plot('c2', tm, dm, 'Seconds', 'Tip depth (cm)', [[line, 'var(--down)']],
    (X, Y, W) => dash(X(0), X(tm), Y(P.target), Y(P.target)) + `<text x="${W - PADR}" y="${Y(P.target) - 7}" text-anchor="end">target</text>` + d.map(([t, z]) => `<circle cx="${X(t)}" cy="${Y(z)}" r="5" fill="var(--up)" stroke="var(--card)" stroke-width="2"/>`).join(''),
    x => { const q = R.rows[Math.min(R.rows.length - 1, Math.round(x / .1))]; return { at: q.t, dots: [[q.z, 'var(--down)']], text: `${f1(q.t)} s<br>${f1(q.z)} cm deep` }; });
  $('l2').innerHTML = key('var(--down)', 'Simulated') + (d.length ? key('var(--up)', 'Your readings', 1) : '');
  const n = Math.min(12, R.rows.length), pick = Array.from({ length: n }, (_, i) => R.rows[Math.round(i * (R.rows.length - 1) / Math.max(1, n - 1))]);
  $('table').innerHTML = '<table><thead><tr><th>Time (s)</th><th>Tip depth (cm)</th><th>Available down (N)</th><th>Pushing back (N)</th><th>Torque (N·m)</th><th>Current (mA)</th></tr></thead><tbody>'
    + pick.map(q => `<tr>${[f1(q.t), f1(q.z), f1(available(q, P)), f1(q.resist), (q.torque / 100).toFixed(2), q.mA.toFixed(0)].map(v => `<td>${v}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
}

// ---- drawing ----
const metal = (g, x0, x1, a, b, c) => { const m = g.createLinearGradient(x0, 0, x1, 0); m.addColorStop(0, a); m.addColorStop(.32, b); m.addColorStop(1, c); return m; };
// Draws a digger to scale. k is pixels per cm, y(h) is the height on screen of a point h cm above the tip.
function drawPod(g, p, cx, k, y, spin) {
  const N = p.nose / 10, B = p.bodyLen / 10, L = N + B, rb = p.body / 20 * k, fw = p.finWidth / 10 * k, fl = Math.min(p.finLen / 10, B), f0 = N + Math.min(2.5, (B - fl) / 2);
  if (p.fins) for (const s of [-1, 1]) {
    g.fillStyle = s < 0 ? '#a3a9b1' : '#7b828b'; g.beginPath(); g.moveTo(cx + s * rb, y(f0)); g.lineTo(cx + s * (rb + fw), y(f0 + fl * .12)); g.lineTo(cx + s * (rb + fw), y(f0 + fl * .94)); g.lineTo(cx + s * rb, y(f0 + fl)); g.fill();
  }
  const cap = Math.min(B * .12, rb / k * .5) * k, round = Math.min(cap, rb) * .6;
  g.fillStyle = metal(g, cx - rb, cx + rb, '#b9bec5', '#fbfcfd', '#838a94'); g.fillRect(cx - rb, y(L) + cap, 2 * rb, B * k - cap);
  g.fillStyle = metal(g, cx - rb, cx + rb, '#3b4048', '#6a717c', '#23272d'); g.beginPath(); g.roundRect(cx - rb, y(L), 2 * rb, cap, [round, round, 0, 0]); g.fill();
  g.fillStyle = 'rgba(30,35,42,.28)'; g.fillRect(cx - rb, y(N) - Math.max(1, cap * .28), 2 * rb, Math.max(1, cap * .28));
  // solid center of the nose
  g.fillStyle = metal(g, cx - p.core / 20 * k, cx + p.core / 20 * k, '#cf2f66', '#ff9dbd', '#8a1140'); g.beginPath();
  for (let i = 0; i <= 40; i++) g.lineTo(cx - coreR(N * i / 40, p) * k, y(N * i / 40));
  for (let i = 40; i >= 0; i--) g.lineTo(cx + coreR(N * i / 40, p) * k, y(N * i / 40));
  g.fill();
  // flights: front half of a right-hand helix, turning clockwise from above
  const pt = p.pitch / 10, dh = Math.min(N * .008, pt / 40);
  for (const front of [0, 1]) for (let h = N * .1; h < N * .9; h += dh) {
    const a = 2 * Math.PI * h / pt - spin, s = Math.sin(a); if ((s > 0) !== !!front) continue;
    const r = flightR(h, p), c = coreR(h, p), x = -Math.cos(a); if (r <= c || (!front && Math.abs(x) * r < c)) continue;
    const thick = Math.min(N * .03, pt * .09) * k;
    g.strokeStyle = front ? '#cf1f5b' : '#75103a'; g.lineWidth = thick; g.beginPath(); g.moveTo(cx + x * c * k, y(h)); g.lineTo(cx + x * r * k, y(h)); g.stroke();
    if (front) { const a2 = a + 2 * Math.PI * dh * 1.12 / pt; g.strokeStyle = '#ff86ae'; g.beginPath(); g.moveTo(cx + x * r * k, y(h)); g.lineTo(cx - Math.cos(a2) * r * k, y(h + dh * 1.12)); g.stroke(); }
  }
}
function fitCanvas(c) { const W = c.clientWidth, H = c.clientHeight, q = devicePixelRatio || 1, w = Math.round(W * q), h = Math.round(H * q); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); return [g, W, H]; }
function thumb(c, p, ghost) {
  const [g, W, H] = fitCanvas(c), L = (p.nose + p.bodyLen) / 10, wide = Math.max(p.auger, p.body + (p.fins ? 2 * p.finWidth : 0)) / 10, k = Math.min((H - 4) / L, (W - 4) / wide);
  g.clearRect(0, 0, W, H); g.globalAlpha = ghost ? .3 : 1; drawPod(g, p, W / 2, k, h => H / 2 + L * k / 2 - h * k, .6); g.globalAlpha = 1;
}

const cv = $('cv'); let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, grain = Array.from({ length: 2600 }, () => [rnd(), rnd(), rnd()]);
const LOOK = {
  earth: { sky: ['#c3dbe8', '#e9f1f4'], soil: ['#dcb772', '#b98a45'] },
  moon: { sky: ['#07080b', '#14161b'], soil: ['#b4b3b0', '#7d7c7a'] },
  mars: { sky: ['#d3ab8b', '#efdac6'], soil: ['#c67d50', '#94542f'] },
};
function draw(now) {
  requestAnimationFrame(draw);
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (playing) { clock = Math.min(R.time, clock + dt * rate); dirty = true; }
  if (!dirty) return; dirty = false;
  const end = clock >= R.time - 1e-6, row = end ? R.rows.at(-1) : R.rows[Math.min(R.rows.length - 1, Math.floor(clock / .1 + 1e-6))];
  if (playing && !end) spin += row.w * dt * Math.min(rate, 2);
  if (end) playing = false;
  [f1(row.z) + ' cm', Math.min(clock, R.time).toFixed(0) + ' s', (row.torque / 100).toFixed(2) + ' N·m', row.mA < 2000 ? row.mA.toFixed(0) + ' mA' : (row.mA / 1000).toFixed(1) + ' A', P.fins ? (row.fin / 100).toFixed(2) + ' N·m' : 'No fins'].forEach((t, i) => { nums[i].textContent = t; });
  $('play').textContent = playing ? 'Pause' : end ? 'Dig again' : 'Play';
  if (document.activeElement !== $('scrub') || playing) $('scrub').value = R.time ? clock / R.time * 1000 : 1000;
  $('scrub').setAttribute('aria-valuetext', `${clock.toFixed(0)} of ${R.time.toFixed(0)} seconds`);
  $('clock').textContent = `${clock.toFixed(0)} / ${R.time.toFixed(0)} s${rate > 1 ? ` at ${rate}×` : ''}`;

  const [g, W, H] = fitCanvas(cv), world = P.gravity === 1 / 6 ? 'moon' : P.gravity === .38 ? 'mars' : 'earth', look = LOOK[world];
  const N = P.nose / 10, L = N + P.bodyLen / 10, below = Math.max(P.target * 1.22, R.depth * 1.12, 8), above = L * 1.16;
  const k = Math.min(H / (above + below), W * .5 / Math.max(P.auger / 10, P.body / 10 + P.finWidth / 5)), sy = Math.max(k * above, H - below * k), cx = W * .5, Y = z => sy + z * k;
  const grad = (a, b, [c, d]) => { const m = g.createLinearGradient(0, a, 0, b); m.addColorStop(0, c); m.addColorStop(1, d); return m; };
  g.fillStyle = grad(0, sy, look.sky); g.fillRect(0, 0, W, sy);
  if (world === 'moon') for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${.25 + grain[i][2] * .7})`; g.fillRect(grain[i][0] * W, grain[i][1] * sy * .94, 1 + grain[i][2], 1 + grain[i][2]); }
  g.fillStyle = grad(sy, H, look.soil); g.fillRect(0, sy, W, H - sy);
  for (const [a, b, c] of grain) { g.fillStyle = c > .5 ? 'rgba(40,25,8,.2)' : 'rgba(255,248,232,.2)'; const s = .8 + (c * 2 % 1) * 1.5; g.fillRect(a * W, sy + 3 + b * (H - sy), s, s); }
  g.fillStyle = 'rgba(40,25,8,.25)'; g.fillRect(0, sy, W, 1);

  const tip = row.z, y = h => Y(tip - h), ra = P.auger / 20 * k, rb = P.body / 20 * k, fw = P.fins ? P.finWidth / 10 * k : 0, hole = Math.max(ra, rb);
  if (tip > N) { g.fillStyle = 'rgba(40,25,5,.26)'; g.fillRect(cx - hole - 2, sy, 2 * hole + 4, Y(tip - N) - sy); }
  const pile = Math.min(hole * .7, tip * .13 * k); g.fillStyle = look.soil[0];
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * hole, sy + 1); g.quadraticCurveTo(cx + s * (hole + pile * .6), sy - pile * 1.7, cx + s * (hole + pile * 4), sy + 1); g.fill(); }
  // power cable
  g.strokeStyle = world === 'moon' ? '#747b86' : '#2a2d33'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, y(L) + 1); g.bezierCurveTo(cx, y(L) - .16 * L * k, cx + W * .16, y(L) - .1 * L * k, W + 10, Math.min(sy - 14, y(L * .55))); g.stroke();
  drawPod(g, P, cx, k, y, spin);

  // depth ruler and target
  const ink = '#14233f'; g.textBaseline = 'middle'; g.font = '500 13px Archivo,system-ui,sans-serif';
  const zs = [1, 2, 5, 10, 20, 50].find(q => q * k >= 40) || 50; g.fillStyle = ink;
  for (let z = zs; Y(z) < H - 8; z += zs) { if (Math.abs(z - P.target) * k < 22) continue; g.fillRect(0, Y(z) - .5, 10, 1); g.fillText(z + ' cm', 16, Y(z)); }
  const chip = (x, yc, t, bg, fg, align) => { g.font = '600 13px Archivo,system-ui,sans-serif'; const w = g.measureText(t).width + 16, x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; g.fillStyle = bg; g.beginPath(); g.roundRect(x0, yc - 13, w, 26, 6); g.fill(); g.fillStyle = fg; g.fillText(t, x0 + 8, yc + 1); return w; };
  g.strokeStyle = ink; g.lineWidth = 1.5; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(0, Y(P.target)); g.lineTo(W, Y(P.target)); g.stroke(); g.setLineDash([]);
  chip(10, Y(P.target), `Target ${P.target} cm`, ink, '#fff');

  // force arrows
  const arrow = (x, y0, len, col) => { const s = Math.sign(len); g.strokeStyle = g.fillStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + len - s * 8); g.stroke(); g.beginPath(); g.moveTo(x - 8, y0 + len - s * 9); g.lineTo(x + 8, y0 + len - s * 9); g.lineTo(x, y0 + len + s * 2); g.fill(); };
  const sc = v => Math.max(14, Math.min(.2 * H, Math.sqrt(v) * H / 98)), force = v => (v < 10 ? f1(v) : v.toFixed(0)) + ' N';
  const dn = Math.min(row.resist, available(row, P)) || row.weight, off = Math.max(ra, rb + fw) + 18, by = y(N * .9), white = 'rgba(255,255,255,.94)';
  const la = sc(row.resist), lb = sc(dn);
  if (row.resist > .05) { arrow(cx + off, by, -la, '#b3164a'); chip(cx + off + 14, by - la / 2, force(row.resist) + ' up', white, '#b3164a'); }
  arrow(cx - off, by - lb, lb, '#2c5a85'); chip(cx - off - 14, by - lb / 2, force(dn) + ' down', white, '#2c5a85', 'right');
  if (end && R.why !== 'done') chip(cx, Math.min(H - 18, y(0) + 24), R.why === 'time' ? 'Stopped after 10 minutes' : `Stalled at ${f1(R.depth)} cm`, '#b3164a', '#fff', 'center');
}

// ---- events ----
for (const [k] of F) $(k).addEventListener('input', e => { P[k] = +e.target.value; if (active === OWN) own = { ...P }; sync(); run(); });
for (const [k] of fields) $(k).addEventListener('input', e => {
  if (!e.target.checkValidity()) return note();
  P[k] = +e.target.value; if (k === 'auger' || k === 'core') setNoses(); changed();
});
$('ctl2').addEventListener('focusout', () => setTimeout(() => { sync(); note(); }));
$('shape').onchange = e => { P.shape = e.target.value; setNoses(); changed(); };
const useNose = i => { Object.assign(P, noses[i][1]); if (active === OWN) own = { ...P }; sync(); note(); run(); };
$('pick').onchange = e => useNose(+e.target.value);
const toLab = () => $('lab').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
$('cmp').onclick = e => { const b = e.target.closest('button'); if (b) { useNose(+b.dataset.i); toLab(); } };
$('pods').onclick = e => { const b = e.target.closest('button'); if (b) load(+b.dataset.i); };
for (const w in WORLDS) $(w).onclick = () => { P.gravity = WORLDS[w]; sync(); run(); };
$('play').onclick = () => { if (!playing && clock >= R.time - 1e-6) clock = 0; playing = !playing; dirty = true; };
$('scrub').addEventListener('input', e => { playing = false; clock = e.target.value / 1000 * R.time; dirty = true; });
$('reset').onclick = () => { P = { ...D }; own = null; $('more').open = false; load(0); };

function cal() {
  const w = +$('dw').value, d = +$('dd').value, m = +$('dk').value, z = m * 9.81 / (Math.PI * w * w / 4 * d), ok = isFinite(z) && z > 0;
  $('calr').innerHTML = ok ? `<b>Stiffness: ${z.toFixed(2)} N/cm³.</b> ${z < .1 || z > 1 ? `The simulator covers 0.1 to 1, so it will use ${z < .1 ? '0.1' : '1'}.` : '<small>The numbers filled in to start are examples.</small>'}` : '<b>Fill in all three numbers.</b>';
  $('use').disabled = !ok; return z;
}
for (const i of ['dw', 'dd', 'dk']) $(i).addEventListener('input', cal);
$('use').onclick = () => { P.stiffness = Math.min(1, Math.max(.1, +cal().toFixed(2))); if (active === OWN) own = { ...P }; sync(); run(); toLab(); };

try { $('data').value = localStorage.getItem('nightroot-dig') || ''; } catch {}
load(0); cal();
new ResizeObserver(charts).observe($('c1'));
new ResizeObserver(() => { dirty = true; }).observe(cv);
document.fonts?.ready.then(() => { dirty = true; });
requestAnimationFrame(draw);
}
