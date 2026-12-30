# NightRoot: lunar soil temperature model

How cold does lunar soil get at the depth of our pod, and how much heating energy does burying a battery save?

We use [heat1d](https://github.com/phayne/heat1d), the lunar soil model by Paul Hayne (Hayne et al., 2017, [doi:10.1002/2017JE005387](https://doi.org/10.1002/2017JE005387)). We did not write heat1d. The scripts here run it for our design.

## Run it

Needs Python 3.9 or newer and Git. In PowerShell, from this folder:

```powershell
python -m venv venv
.\venv\Scripts\python -m pip install -r requirements.txt
.\venv\Scripts\python nightroot_heat1d.py
.\venv\Scripts\python nightroot_mass.py
```

On Mac or Linux, use `python3 -m venv venv` and then `venv/bin/python` in place of `.\venv\Scripts\python`.

Do not use `pip install heat1d`. That version is out of date.

## Results

`nightroot_heat1d.py` first checks the model against four Apollo 15 and 17 temperatures. All four agree within 5 K. At the lunar equator:

| Depth | Coldest | Day-night swing |
|---|---|---|
| Surface | -181 °C | 297 °C |
| 12 cm | -32 °C | 29 °C |
| 30 cm | -18 °C | 1.7 °C |
| 48 cm | -17 °C | 0.1 °C |

![Soil temperature by depth](nightroot_heat1d.png)

`nightroot_mass.py` compares a buried battery with an insulated one on the surface over one 354-hour night. For a battery that tolerates -20 °C, with a thin cable, burying it cuts heating energy from 96 to 37 Wh (about 60%, or 42 to 77% depending on the insulation).

## Limits

- These are model estimates, not measurements.
- The temperature model has undisturbed soil with no pod in it.
- With typical insulation, the current design does not save mass overall once the pod's own estimated weight is counted.
- Insulation quality, battery energy and pod weight are assumptions. They are listed at the top of `nightroot_mass.py`.
