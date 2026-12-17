"""Oracle for the Moon demo's flat-model "Lock the Moon's face to a place" (round 4, section 24 of TEST_PLAN). Stdlib only; reuses the Flights flat-disc maths.
Flat model: the ground is the plane of the azimuthal-equidistant disc about the north pole, disc radius k R colatitude (R = 6371.0088 km, k = sin(c0)/c0 for the matching colatitude c0);
the Moon is a sphere of radius 1,737.4 km at height H above a ground point (default H = 4,828.032 km, the Moon's flat-model default).
With the lock on, the Moon's near-side face (its +x axis in the Moon-fixed frame) points from the Moon's centre at the lock place L (a ground point). An observer O (a ground point) looks at the Moon along
the line from O to the centre. Definitions (the app must print the same numbers):
  theta   = angle at the Moon's centre between the direction to L and the direction to O        ("Angle between your view and the locked face")
  far     = share of the Moon's visible disc that shows far-side surface (surface whose normal n has n.dL < 0 among the visible hemisphere n.dO > 0):
            by projected area (what the eye and a pixel count see)   far_disc = (1 - cos theta) / 2
            by surface area of the visible hemisphere                far_surf = theta / pi
  (the two agree at 0, 90 and 180 degrees and differ between; the readout must say which it prints, Q1 in section 24.)
Usage: python3 lock.py [moon_lat moon_lon [match_lat [height_km]]]   prints the table for the standard places."""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "flights-oracle"))
import oracle as O

PLACES = {"London": (51.50722, -0.1275), "Hervey Bay": (-25.29, 152.84), "Quito": (-0.22, -78.5125), "Calgary": (51.0475, -114.0625), "Perth": (-31.95, 115.86), "Tokyo": (35.68972, 139.69222),
          "Reykjavik": (64.1466, -21.9426), "Nairobi": (-1.2921, 36.8219)}


def ground(p, k):
    x, y = O.disc_xy(p, k); return (x, y, 0.0)


def unit(v):
    n = math.sqrt(sum(c * c for c in v)); return tuple(c / n for c in v)


def angle_deg(M, L, Ob):
    a = unit(tuple(L[i] - M[i] for i in range(3))); b = unit(tuple(Ob[i] - M[i] for i in range(3)))
    d = max(-1.0, min(1.0, sum(a[i] * b[i] for i in range(3)))); return math.degrees(math.acos(d))


def far_disc(theta_deg): return (1 - math.cos(math.radians(theta_deg))) / 2 * 100
def far_surf(theta_deg): return theta_deg / 180 * 100


def table(moon_ll, lock="London", match_lat=0.0, height=4828.032):
    k = O.k_of(90 - match_lat); M = ground(moon_ll, k); M = (M[0], M[1], height); L = ground(PLACES[lock], k)
    print("Moon over lat %.1f lon %.1f at %.0f km, disc scale k = %.4f, lock place %s" % (moon_ll[0], moon_ll[1], height, k, lock))
    print("%-11s %12s %9s %10s %10s" % ("observer", "dist to lock", "theta", "far(disc)", "far(surf)"))
    for name, p in PLACES.items():
        t = angle_deg(M, L, ground(p, k)); d = math.dist(ground(p, k), L)
        print("%-11s %9.0f km %8.2f° %9.1f%% %9.1f%%" % (name, d, t, far_disc(t), far_surf(t)))


if __name__ == "__main__":
    a = [float(x) for x in sys.argv[1:]]
    moon = (a[0], a[1]) if len(a) >= 2 else (10.0, 0.0)
    table(moon, "London", a[2] if len(a) > 2 else 0.0, a[3] if len(a) > 3 else 4828.032)
