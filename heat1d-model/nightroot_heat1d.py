"""NightRoot: how cold does lunar soil get at each depth?

Uses heat1d, the lunar soil model from Hayne et al. (2017).
Run:  python nightroot_heat1d.py
Makes: nightroot_heat1d.csv and nightroot_heat1d.png
"""
import copy
import csv
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from heat1d import Configurator, Model, planets

HERE = Path(__file__).parent

# ---- Settings you can change ----
LATITUDE_DEG = 0                                   # 0 = lunar equator
DEPTHS_CM = [0, 5, 12, 20, 30, 35, 48, 80, 100]
PLOT_CM = [0, 12, 30, 48]


def make_moon(albedo=None):
    """The Moon with the soil settings published in Hayne et al. (2017)."""
    moon = copy.deepcopy(planets.Moon)
    moon.H = 0.06                       # paper's value; the package default is 0.07 m
    if albedo is not None:              # how much sunlight the ground reflects
        scale = albedo / moon.albedo
        moon.albedo = albedo
        moon.albedoCoef = [c * scale for c in moon.albedoCoef]
    return moon


def run(lat_deg, planet):
    """Run one lunar day. b=30 makes the grid deep enough for Apollo's probes."""
    config = Configurator(solver="crank-nicolson", m=20, b=30)
    model = Model(planet=planet, lat=np.deg2rad(lat_deg), ndays=1, config=config)
    model.run()
    return model


def at_depth(model, depth_cm):
    """Temperature over time (K) at one depth."""
    z_cm = model.profile.z * 100
    if depth_cm > z_cm[-1]:
        raise ValueError(f"{depth_cm} cm is below the grid ({z_cm[-1]:.0f} cm)")
    return np.array([np.interp(depth_cm, z_cm, row) for row in model.T])


def day_mean(model, temps):
    """Average over the lunar day (time steps are not evenly spaced)."""
    dt = np.diff(model.lt)
    return float(np.sum((temps[1:] + temps[:-1]) / 2 * dt) / dt.sum())


# ---- 1. Check the model against Apollo before trusting it ----
print("CHECK AGAINST APOLLO (pass = within 5 K)")
mare = make_moon(albedo=0.06)  # the Apollo sites are darker than average
all_ok = True
for site, lat, depth, measured in [("Apollo 15", 26, 0, 211), ("Apollo 15", 26, 83, 252),
                                   ("Apollo 17", 20, 0, 216), ("Apollo 17", 20, 13, 256)]:
    m = run(lat, mare)
    got = day_mean(m, at_depth(m, depth))
    ok = abs(got - measured) <= 5
    all_ok &= ok
    print(f"  {site}, {depth:>2} cm: model {got:.1f} K, measured {measured} K  {'PASS' if ok else 'FAIL'}")
if not all_ok:
    raise SystemExit("Model does not match Apollo. Do not use the results.")

# ---- 2. NightRoot's depths ----
moon = run(LATITUDE_DEG, make_moon())
print(f"\nTEMPERATURE BY DEPTH at latitude {LATITUDE_DEG}")
print(f"{'depth':>8} {'coldest':>18} {'average':>9} {'hottest':>9} {'swing':>8}")
rows = []
for d in DEPTHS_CM:
    t = at_depth(moon, d)
    lo, mean, hi = t.min(), day_mean(moon, t), t.max()
    print(f"{d:>5} cm {lo:7.1f} K ({lo - 273.15:6.1f} C) {mean:7.1f} K {hi:7.1f} K {hi - lo:6.1f} K")
    rows.append([d] + [round(float(v), 1) for v in (lo, lo - 273.15, mean, hi, hi - lo)])

with open(HERE / "nightroot_heat1d.csv", "w", newline="") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["depth_cm", "coldest_K", "coldest_C", "average_K", "hottest_K", "swing_K"])
    w.writerows(rows)

# ---- 3. Chart ----
fig, ax = plt.subplots(figsize=(9, 5))
for d, color in zip(PLOT_CM, ["#9a9a9a", "#e08a1e", "#1f6fb2", "#14375e"]):
    ax.plot(moon.lt, at_depth(moon, d) - 273.15, color=color, lw=2,
            label="Surface" if d == 0 else f"{d} cm deep")
ax.axvspan(6, 18, color="black", alpha=0.07, lw=0)
ax.text(12, 105, "lunar night (about 14 Earth days)", ha="center")
ax.set(xlim=(0, 24), xticks=[0, 6, 12, 18, 24],
       xticklabels=["Noon", "Sunset", "Midnight", "Sunrise", "Noon"],
       ylabel="Temperature (°C)", title="Lunar soil temperature by depth (heat1d)")
ax.grid(alpha=0.25)
ax.legend(loc="center left", bbox_to_anchor=(1, 0.5), frameon=False)
fig.tight_layout()
fig.savefig(HERE / "nightroot_heat1d.png", dpi=160)
print("\nSaved nightroot_heat1d.csv and nightroot_heat1d.png")
