"""NightRoot: how much battery does burying the pod save over one lunar night?

Compares the same warm battery section (75 mm wide, 130 mm long) in two places:
  BURIED  : its center 30 cm deep, losing heat to soil and up the cable
  SURFACE : wrapped in multilayer insulation (MLI), losing heat to cold space
Soil temperatures and properties come from heat1d (Hayne et al. 2017).
Run:  python nightroot_mass.py      (keep it beside nightroot_heat1d.py)
"""
import copy

import numpy as np
from heat1d import Configurator, Model, planets
from heat1d.properties import heatCapacity, thermCond

# ---- Assumptions: change these ----
DIAMETER, LENGTH, DEPTH = 0.075, 0.130, 0.30        # m; depth of battery center
HOLD_C = [0, -10, -20]                               # coldest the battery may get
MLI = {"good": 0.02, "typical": 0.03, "poor": 0.05}  # insulation effective emittance
USABLE_WH_PER_KG = 200 * 0.8 * 0.8                   # cell x packaging x depth of discharge
CABLES = {"5 x 18 AWG copper (prototype wire)": 5 * 0.823e-6,
          "5 x 28 AWG copper (thin flight wire)": 5 * 0.081e-6}   # copper area, m2
POD_KG = [0.5, 0.8, 1.2]                             # extra hardware the pod adds (guesses)
USD_PER_KG = 1.2e6
COPPER_K, SIGMA = 400.0, 5.67e-8


def lunar_night():
    moon = copy.deepcopy(planets.Moon)
    moon.H = 0.06
    m = Model(planet=moon, lat=0, ndays=1,
              config=Configurator(solver="crank-nicolson", m=20, b=30))
    m.run()
    sunset, sunrise = np.searchsorted(m.lt, [6, 18])
    seconds = (m.lt - m.lt[sunset]) * moon.day / 24
    return moon, m.profile.z, seconds[sunset:sunrise + 1], m.T[sunset:sunrise + 1]


def buried_heat(night, hold_k, h=0.0025, k_factor=1.0):
    """Heat (Wh) lost to the soil in one night: 2D model around the cylinder."""
    moon, z1d, t1d, T1d = night
    r = (np.arange(int(0.35 / h)) + 0.5) * h
    z = (np.arange(int(0.75 / h)) + 0.5) * h
    T = np.repeat(np.interp(z, z1d, T1d[0])[:, None], r.size, axis=1)
    rho = moon.rhod - (moon.rhod - moon.rhos) * np.exp(-z / moon.H)
    kc = moon.kd - (moon.kd - moon.ks) * (moon.rhod - rho) / (moon.rhod - moon.rhos)
    rho, kc = rho[:, None], kc[:, None] * k_factor
    can = (np.abs(z - DEPTH) < LENGTH / 2)[:, None] & (r < DIAMETER / 2)[None, :]
    vol = 2 * np.pi * r * h * h
    a_side = 2 * np.pi * (r[:-1] + h / 2) * h
    a_top = 2 * np.pi * r * h
    dt = 0.15 * h * h / 1.2e-8 / k_factor
    steps = int(np.ceil(t1d[-1] / dt)); dt = t1d[-1] / steps
    joules = 0.0
    for i in range(steps):
        T[can] = hold_k
        k = thermCond(kc, T)
        cp = heatCapacity(moon, T)
        q = np.zeros_like(T)
        fr = 0.5 * (k[:, 1:] + k[:, :-1]) * (T[:, :-1] - T[:, 1:]) / h * a_side
        q[:, 1:] += fr; q[:, :-1] -= fr
        fz = 0.5 * (k[1:] + k[:-1]) * (T[:-1] - T[1:]) / h * a_top
        q[1:] += fz; q[:-1] -= fz
        q[0] += k[0] * (np.interp(i * dt, t1d, T1d[:, 0]) - T[0]) / (h / 2) * a_top
        joules += max(0.0, -q[can].sum()) * dt
        T += dt * q / (rho * cp * vol)
    return joules / 3600


def cable_heat(night, hold_k, area):
    """Heat (Wh) conducted up bare copper to the surface (worst case)."""
    _, _, t, T = night
    watts = COPPER_K * area / (DEPTH - LENGTH / 2) * np.maximum(hold_k - T[:, 0], 0)
    return np.sum((watts[1:] + watts[:-1]) / 2 * np.diff(t)) / 3600


def surface_heat(night, hold_k, emittance):
    """Heat (Wh) radiated through MLI. Its surroundings are about as cold as the ground."""
    _, _, t, T = night
    area = np.pi * DIAMETER * LENGTH + 2 * np.pi * (DIAMETER / 2) ** 2
    watts = emittance * SIGMA * area * (hold_k**4 - 0.5 * T[:, 0] ** 4)  # sees half ground, half sky
    return np.sum((watts[1:] + watts[:-1]) / 2 * np.diff(t)) / 3600


if __name__ == "__main__":
    night = lunar_night()
    print(f"Night length: {night[2][-1] / 3600:.0f} hours; usable battery {USABLE_WH_PER_KG:.0f} Wh/kg")
    for c in HOLD_C:
        hold = c + 273.15
        soil = buried_heat(night, hold)
        print(f"\n=== Battery kept at {c} C or warmer ===")
        print(f"Buried, soil loss: {soil:.0f} Wh")
        for cable, area in CABLES.items():
            wire = cable_heat(night, hold, area)
            print(f"  + {cable}: {wire:.0f} Wh -> total {soil + wire:.0f} Wh = {(soil + wire) / USABLE_WH_PER_KG:.2f} kg battery")
        best = soil + wire                             # thin wire
        for name, e in MLI.items():
            s = surface_heat(night, hold, e)
            gross = (s - best) / USABLE_WH_PER_KG
            nets = ", ".join(f"{gross - p:+.1f}" for p in POD_KG)
            print(f"Surface, {name} MLI: {s:.0f} Wh = {s / USABLE_WH_PER_KG:.2f} kg | battery saved {gross:+.2f} kg"
                  f" | net after pod of {POD_KG} kg: {nets}")
