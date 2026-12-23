"""Draws the charts from the CSV files. Usage: python make_charts.py (needs matplotlib)"""
import csv
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.colors import LinearSegmentedColormap

HERE = Path(__file__).parent
INK, SOFT, GRID, BLUE, GREY = "#1b1b19", "#5f5e59", "#e4e3de", "#2a78d6", "#a9a8a2"
plt.rcParams.update({"font.size": 12, "axes.edgecolor": GRID, "text.color": INK, "axes.labelcolor": SOFT,
                     "xtick.color": SOFT, "ytick.color": SOFT, "axes.spines.top": False, "axes.spines.right": False})
load = lambda f: list(csv.DictReader(open(HERE / f)))


def finish(fig, name, title, note):
    fig.text(0.02, 0.965, title, fontsize=16, fontweight="bold", va="top")
    fig.text(0.02, 0.02, "Simulated results, not measurements. " + note, fontsize=10, color=SOFT)
    fig.savefig(HERE / name, dpi=160, facecolor="white")
    plt.close(fig)


# 1. depth by sand and clearing, current nose
runs = [r for r in load("all_runs.csv") if r["nose"].startswith("76 mm (") and int(r["cleared_pct"]) % 10 == 0]
sand = sorted({float(r["stiffness_N_cm3"]) for r in runs}); clear = sorted({int(r["cleared_pct"]) for r in runs})
Z = np.array([[next(float(r["depth_cm"]) for r in runs if float(r["stiffness_N_cm3"]) == s and int(r["cleared_pct"]) == c) for c in clear] for s in sand])
fig, ax = plt.subplots(figsize=(11, 5.6)); fig.subplots_adjust(left=.1, right=.98, top=.86, bottom=.2)
ax.imshow(Z, cmap=LinearSegmentedColormap.from_list("b", ["#e3eefb", "#6da7ec", "#0d366b"]), vmin=10, vmax=48, aspect="auto")
for i, row in enumerate(Z):
    for j, v in enumerate(row):
        ax.text(j, i, f"{v:.0f}", ha="center", va="center", color="white" if v > 28 else INK, fontweight="bold" if v >= 30 else "normal")
ax.set_xticks(np.arange(-.5, len(clear)), minor=True); ax.set_yticks(np.arange(-.5, len(sand)), minor=True)
ax.grid(which="minor", color="white", lw=2); ax.tick_params(which="both", length=0)
ax.set_xticks(range(len(clear)), [f"{c}%" for c in clear]); ax.set_yticks(range(len(sand)), sand)
for s in ax.spines.values(): s.set_visible(False)
ax.set(xlabel="Sand cleared from under the body", ylabel="Sand stiffness (N/cm³)")
finish(fig, "1_depth_by_sand.png", "The current design needs about 90% or more of the sand cleared to reach 30 cm", "Numbers are tip depth in cm. Bold = 30 cm or deeper.")

# 2. what each change does
rows = sorted(load("one_change.csv"), key=lambda r: float(r["depth_cm"]))
v = [float(r["depth_cm"]) for r in rows]
fig, ax = plt.subplots(figsize=(11, 6.6)); fig.subplots_adjust(left=.27, right=.96, top=.88, bottom=.15)
ax.barh(range(len(v)), v, height=.62, color=[GREY if r["change"] == "Current design" else BLUE for r in rows])
for i, x in enumerate(v): ax.text(x + .4, i, f"{x:.1f} cm", va="center", bbox=dict(fc="white", ec="none", pad=1))
ax.axvline(30, color=INK, lw=1.2, ls=(0, (4, 4)), zorder=0); ax.text(29.7, -1.05, "30 cm goal", ha="right", va="center", color=INK)
ax.set_yticks(range(len(v)), [r["change"] for r in rows], color=INK); ax.set(xlim=(0, 36), ylim=(-1.5, len(v) - .4), xlabel="Tip depth where it stalls")
ax.tick_params(length=0); ax.spines["left"].set_visible(False)
finish(fig, "2_what_helps.png", "Clearing sand helps most; a wider auger alone does not", "Each bar changes only what its label says. Start: 50% cleared, stiffness 0.25.")

# 3. added weight needed
w = load("weight_needed.csv")
fig, axes = plt.subplots(1, 2, figsize=(11, 5.4), sharey=True); fig.subplots_adjust(left=.08, right=.97, top=.8, bottom=.2, wspace=.08)
for ax, key, t in zip(axes, ("kg_for_30cm", "kg_for_48cm"), ("Tip at 30 cm (dig test)", "Tip at 48 cm (battery at 30 cm)")):
    for stall, col, name, dy in (("1", BLUE, "current motor", 1.6), ("2", "#0d366b", "motor twice as strong", -3.2)):
        q = [(int(r["cleared_pct"]), float(r[key])) for r in w if r["motor_stall_Nm"] == stall and not r[key].startswith("over")]
        ax.plot(*zip(*q), color=col, lw=2.5, ls="-" if stall == "1" else "--", label=name)
    ax.set_title(t, loc="left", fontsize=13, color=INK); ax.grid(axis="y", color=GRID); ax.set_axisbelow(True)
    ax.set(xlim=(0, 100), ylim=(0, 42), xlabel="Sand cleared from under the body (%)"); ax.tick_params(length=0)
axes[0].set_ylabel("Added weight needed (kg)"); axes[1].legend(frameon=False, loc="upper right")
finish(fig, "3_weight_needed.png", "Getting the battery to 30 cm takes far more push than the dig test", "Sand stiffness 0.25 N/cm³, 76 mm auger. Values over 40 kg are not drawn.")
