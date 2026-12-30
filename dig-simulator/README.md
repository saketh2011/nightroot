# Auger dig simulator

A free browser simulator for anything that screws itself into dry sand. It estimates depth, forces, motor torque and current, and compares them with real digs. We built it for our NightRoot pod, which is the default setup.

## Run it

Download the whole folder and open `index.html` in a browser. Nothing to install.

Choose a digger and a world at the top. The replay speeds up on long digs, and you can pause it or drag to any moment. To use your own design, choose **Your own** and type in your sizes, weight and motor. Then use **Measure your own sand** lower on the page to set the sand stiffness.

## Use it from code

`sim.js` has no dependencies. It works in Node or in a web page. Settings you leave out use the NightRoot defaults, so set every one that is different for you.

```js
const { simulate, minCleared, minExtra } = require('./sim.js');

const digger = { auger: 50, core: 16, pitch: 25, nose: 80, body: 45, bodyLen: 100, mass: 0.4, stall: 0.6, rpm: 90, target: 20 };
const r = simulate(digger);

console.log(r.why, r.depth);     // why it stopped, and the tip depth in cm
console.log(minCleared(digger)); // least % of sand cleared that still reaches the target
console.log(minExtra(digger));   // least added weight in kg (null if over 40)
```

| `why` | Meaning |
|---|---|
| `done` | Reached the target |
| `torque` | The motor stalled |
| `push` | The auger could not pull any harder |
| `time` | Still digging after 10 minutes |

`r.rows` has every 0.1 s step (the last one is shorter when it reaches the target): time `t`, depth `z`, `torque` (N·cm), `mA`, and the forces in N.

## Settings

| Setting | Unit | Default | Meaning |
|---|---|---|---|
| `auger` | mm | 76 | Outer width of the auger |
| `core` | mm | 30 | Width of the solid center |
| `pitch` | mm | 40 | Distance moved in one turn |
| `nose` | mm | 100 | Length of the nose |
| `shape` | | `'cyl'` | `'cyl'` is a straight center, `'taper'` is a cone |
| `body`, `bodyLen` | mm | 75, 130 | Width and length of the body |
| `fins`, `finWidth`, `finLen` | count, mm, mm | 4, 10, 80 | Fins that stop the body from spinning |
| `mass`, `extra` | kg | 0.8, 0 | Weight, and any added weight |
| `rpm`, `stall` | RPM, N·m | 60, 1 | Motor free speed and stall torque |
| `volts`, `amps`, `idle` | V, A, A | 12, 1.2, 0.06 | Supply voltage, stall current, free current |
| `power` | % | 70 | Motor power |
| `stiffness` | N/cm³ | 0.25 | How hard the sand pushes back, from a push test |
| `cleared` | % | 50 | Sand moved out from under the digger |
| `friction`, `density` | none, kg/m³ | 0.4, 1600 | Sand friction and density |
| `gravity` | Earth = 1 | 1 | Moon is 1/6, Mars is 0.38 |
| `target` | cm | 30 | Tip depth to reach |

## How it works

Resistive force theory: the sand's push on each small piece of the nose grows with depth and depends on the piece's tilt and direction. The coefficients are the generic values from Li, Zhang and Goldman, "A Terradynamics of Legged Locomotion on Granular Media," *Science* 339, 2013 ([arXiv:1303.7065](https://arxiv.org/abs/1303.7065)).

## Tests

`node --test` in this folder checks the published results and the edge cases. It needs Node 18 or newer and nothing else.

## Limits

- **Only for augers in dry, loose sand.** It does not cover scoops, clay, wet soil, crusts or rocks.
- **Not checked against real digs yet.** Use it to compare designs and spot problems, not to claim performance or to design anything people's safety depends on.
- `cleared` is an input, not a prediction. Estimate it by matching real digs.
- Auger pull is a best case, and slip is a straight-line assumption.
- The model assumes the body does not spin. The page shows how much twist the fins can hold, but weak fins do not change the depth.
- Changing gravity does not change the soil. Real lunar soil is clingier and more tightly packed.

`results/` has our simulated digs for the NightRoot pod.
