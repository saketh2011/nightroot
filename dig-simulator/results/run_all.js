// Runs every simulated dig and writes the CSV files. Usage: node run_all.js
const fs = require('fs'), path = require('path');
const { simulate, minExtra } = require('../sim.js');
const BASE = { auger: 76, core: 30, pitch: 40, shape: 'cyl', power: 70, rpm: 60, stall: 1, mass: .8, extra: 0, stiffness: .25, cleared: 50, gravity: 1, target: 48 };
const NOSES = { '76 mm (current)': {}, '80 mm': { auger: 80 }, '85 mm': { auger: 85 }, '76 mm wide center': { core: 74, shape: 'taper' }, '85 mm wide center': { auger: 85, core: 74, shape: 'taper' } };
const save = (f, rows) => fs.writeFileSync(path.join(__dirname, f), [Object.keys(rows[0]), ...rows.map(r => Object.values(r))].map(r => r.join(',')).join('\n') + '\n');
function dig(p) {                              // one run aimed at 48 cm; also reports when it passed 30 cm
  const r = simulate(p), at30 = r.rows.find(q => q.z >= 30), ok = r.why === 'done';
  return { depth_cm: Math.min(r.depth, p.target).toFixed(1), reached_30cm: at30 ? 'yes' : 'no', seconds_to_30cm: at30 ? at30.t.toFixed(1) : '', reached_48cm: ok ? 'yes' : 'no',
    stopped_by: ok ? 'target' : r.why === 'torque' ? 'motor torque' : 'auger pull', peak_torque_Nm: (r.torque / 100).toFixed(2), peak_current_mA: r.mA.toFixed(0) };
}
const all = [];
for (const [nose, n] of Object.entries(NOSES)) for (const stiffness of [.15, .2, .25, .35, .5]) for (let cleared = 0; cleared <= 100; cleared += 5)
  all.push({ nose, stiffness_N_cm3: stiffness, cleared_pct: cleared, ...dig({ ...BASE, ...n, stiffness, cleared }) });
save('all_runs.csv', all);
save('one_change.csv', [['Packed sand (0.5)', { stiffness: .5 }], ['No sand cleared', { cleared: 0 }], ['85 mm auger', { auger: 85 }], ['Wide-center nose', { core: 74, shape: 'taper' }], ['Current design', {}], ['Full motor power', { power: 100 }], ['Motor twice as strong', { stall: 2 }], ['75% of sand cleared', { cleared: 75 }], ['5 kg added', { extra: 5 }], ['5 kg + stronger motor', { extra: 5, stall: 2 }], ['75% cleared + stronger motor', { cleared: 75, stall: 2 }], ['95% of sand cleared', { cleared: 95 }]].map(([change, c]) => ({ change, ...dig({ ...BASE, ...c }) })));
const w = [];
for (const stall of [1, 2]) for (let cleared = 0; cleared <= 100; cleared += 10) { const f = t => minExtra({ ...BASE, stall, cleared, target: t }) ?? 'over 40'; w.push({ motor_stall_Nm: stall, cleared_pct: cleared, kg_for_30cm: f(30), kg_for_48cm: f(48) }); }
save('weight_needed.csv', w);
console.log(all.length + ' digs saved');
