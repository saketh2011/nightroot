# Simulation results

**These are simulated results, not measurements.** They come from 525 simulated digs in `../sim.js`, and have not been checked against real digs yet.

Starting settings: 76 mm auger, 40 mm pitch, 0.8 kg pod (a guess), 70% motor power, 1.0 N·m stall torque (from a similar motor), 50% of the sand cleared (unknown), sand stiffness 0.25 N/cm³.

## Findings

1. The current design stalls with its tip at 15.9 cm at the starting settings, short of the 30 cm goal.
2. With the current motor and no added weight, it needs about 90% or more of the sand under the body to be cleared to reach 30 cm. The exact amount depends on the sand.
3. Making the auger wider does not help on its own. The model does not predict whether a wider auger clears sand better.
4. None of the 525 digs reached 48 cm, the tip depth that puts the battery at 30 cm. Those runs had no added weight and the current motor.

## What each change does

| Change | Tip depth | Reaches 30 cm |
|---|---|---|
| 95% of sand cleared | 32.0 cm | yes |
| 75% cleared + stronger motor | 29.2 cm | no |
| 5 kg + stronger motor | 28.7 cm | no |
| 5 kg added | 23.4 cm | no |
| Motor twice as strong | 21.0 cm | no |
| 75% of sand cleared | 20.5 cm | no |
| Full motor power | 18.3 cm | no |
| Current design | 15.9 cm | no |
| Wide-center nose | 15.6 cm | no |
| 85 mm auger | 15.4 cm | no |
| Packed sand (0.5) | 12.8 cm | no |
| No sand cleared | 12.5 cm | no |

![What helps](2_what_helps.png)

## Depth by sand type

![Depth by sand](1_depth_by_sand.png)

## Added weight needed

![Weight needed](3_weight_needed.png)

## Files

- `all_runs.csv`: 525 digs (5 noses × 5 sands × 21 clearing levels)
- `one_change.csv`: what each change does
- `weight_needed.csv`: added weight for 30 cm and 48 cm
- `run_all.js`: makes the CSV files (`node run_all.js`)
- `make_charts.py`: makes the charts (`python make_charts.py`)
