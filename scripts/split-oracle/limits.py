"""Independent expected values for the Over the horizon draggable divider (docs/ARCHITECTURE.md 6.6.11). Written from the spec text, not from split.ts.
  python3 limits.py H [H ...]     for each stage height H (CSS px, the views + gap + strips area): free height, minimum per part, default strip height,
                                  the views' share limits (%), the default share (%), and the key-press sequence Up,Up,Down,Home,End as aria-valuenow percentages.
Spec: free = H - 12; each part keeps at least max(20% of free, 120 px) but never more than 40% of free; the strips' minimum is min(that, default strip height);
default strip height = min(170, round(0.26 H)) if H > 420, else 84 if H > 300, else 64; Up/Down move 5 points; Home = lowest share, End = highest."""
import sys
def default_strip(H): return min(170, round(H * 0.26)) if H > 420 else (84 if H > 300 else 64)
def limits(H):
    free = H - 12; mn = min(max(0.2 * free, 120), 0.4 * free); smin = min(mn, default_strip(H))
    return free, mn, smin, mn / free * 100, (1 - smin / free) * 100
for a in sys.argv[1:]:
    H = float(a); free, mn, smin, lo, hi = limits(H); dflt = (H - default_strip(H) - 12) / free * 100
    cur = dflt; seq = []
    for k in ("Up", "Up", "Down", "Home", "End"):
        cur = max(lo, cur - 5) if k == "Up" else min(hi, cur + 5) if k == "Down" else lo if k == "Home" else hi; seq.append(round(cur))
    print("H=%g free=%g min part=%.1f px strip min=%.1f px | views share %.1f..%.1f%% default %.1f%% | keys Up,Up,Down,Home,End -> %s" % (H, free, mn, smin, lo, hi, dflt, seq))
