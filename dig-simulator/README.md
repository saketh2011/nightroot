# NightRoot dig simulator

A browser simulator of our pod screwing itself into sand. It estimates depth, forces, motor torque and current, and compares them with real digs.

## Run it

Download this folder and open `index.html` in a browser. Nothing to install.

## Files

- `sim.js`: the physics
- `index.html`: the page, drawing and charts

## How it works

Resistive force theory: the sand's push on each small piece of the nose grows with depth and depends on the piece's tilt and direction. The coefficients are the generic values from Li, Zhang and Goldman, "A Terradynamics of Legged Locomotion on Granular Media," *Science* 339, 2013 ([arXiv:1303.7065](https://arxiv.org/abs/1303.7065)).

## Limits

- "Sand cleared from under the body" is an input, not a prediction. We estimate it by matching real digs.
- Auger pull is a best case, and slip is a straight-line assumption.
- Moon mode changes gravity only.
- Salt crusts and rocks are not modeled.
- Until it has been checked against real digs, use it to spot problems, not to claim performance.
