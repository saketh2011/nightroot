// Run with: node --test
const test = require('node:test'), assert = require('node:assert');
const { simulate, minCleared, minExtra } = require('./sim.js');

test('the NightRoot pod matches the published results', () => {
  const r = simulate({});
  assert.equal(r.why, 'torque');
  assert.equal(r.depth.toFixed(1), '15.9');
  assert.equal(simulate({ cleared: 95, target: 48 }).depth.toFixed(1), '32.0');
  assert.equal(minCleared({}), 94);
  assert.equal(minExtra({}), 10);
});
test('a slow digger is not called stalled', () => {
  assert.equal(simulate({ rpm: 1, pitch: 5, cleared: 100 }).why, 'time');
});
test('a motor too weak to turn the auger is a torque stall', () => {
  assert.equal(simulate({ core: 80, stall: .012, power: 20, target: 8 }).why, 'torque');
});
test('a fast digger stops at the target', () => {
  const r = simulate({ rpm: 900, stall: 50, pitch: 200, target: 15.6, cleared: 100 });
  assert.equal(r.why, 'done');
  assert.equal(r.depth, 15.6);
});
test('no clearing needed gives 0', () => {
  assert.equal(minCleared({ stall: 60, extra: 40, target: 10 }), 0);
});
