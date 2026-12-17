"""Independent oracle for Parallax Demo 5, "Over the horizon" (stdlib only, exact spherical geometry, no small-angle shortcuts).
Model: a smooth sphere of radius R; terrestrial refraction is the usual effective-radius trick, Re = R / (1 - k).
  eye height h above the water, target base on the water at surface distance D (arc length on the true sphere), target height H.
Globe side:
  horizon (tangent) distance along the sightline  t = sqrt(h (2 Re + h));  horizon arc a = Re * acos(Re / (Re + h))   [dip = acos(Re/(Re+h))]
  hidden height of a target at arc D beyond the horizon:  beta = D/Re - acos(Re/(Re+h));  hidden = Re * (1/cos(beta) - 1)  (capped to [0, H])
Flat side (plane at eye height h, straight sightlines, no refraction term in the geometry): nothing is hidden by geometry;
  base depression below the eye  atan(h / D), top elevation  atan((H - h) / D), angular height of the target = atan2(H, D') difference,
  visible if its angular height >= the resolving limit (1 arcminute, cited by the app)."""
import math
R = 6371.0088e3
def Re(k, R=R): return R / (1 - k)
def dip_deg(h, k=0.0): return math.degrees(math.acos(Re(k) / (Re(k) + h)))
def horizon_arc_km(h, k=0.0): return Re(k) * math.acos(Re(k) / (Re(k) + h)) / 1e3
def hidden_m(h, D_m, H, k=0.0):
    r = Re(k); beta = D_m / r - math.acos(r / (r + h))
    if beta <= 0: return 0.0
    if beta >= math.pi / 2: return H
    return min(H, r * (1 / math.cos(beta) - 1))
def flat_angles_deg(h, D_m, H):
    base = -math.degrees(math.atan2(h, D_m)); top = math.degrees(math.atan2(H - h, D_m)); return base, top, top - base
def seen_arcmin_globe(h, D_m, H, k=0.0):
    vis = H - hidden_m(h, D_m, H, k)
    if vis <= 0: return 0.0
    # angle subtended at the eye by the visible part: from the line of sight tangent/ base to the top; use straight-line chord geometry in the eye frame
    r = Re(k); th = D_m / r
    def elev(z):  # elevation angle (deg) of a point at height z above the surface at arc D, as seen from the eye at height h (straight in Re frame)
        px, py = (r + z) * math.sin(th), (r + z) * math.cos(th) - (r + h)
        return math.degrees(math.atan2(py, px))
    top = elev(H); base = elev(hidden_m(h, D_m, H, k))
    return (top - base) * 60
if __name__ == "__main__":
    print("check vs rule of thumb (km, h in m): 3.57*sqrt(h) no refraction, 3.86*sqrt(h) standard (k=1/7, 7/6 R); app k presets 0, 0.13, 0.143, 0.25")
    for h in (1.7, 2, 10, 100, 1000):
        print("  h=%6.1f m  k=0: %.3f (3.57sqrt=%.3f)  k=.13: %.3f  k=1/7: %.3f (3.86sqrt=%.3f)  k=.25: %.3f   dip(k=0)=%.4f deg" % (h, horizon_arc_km(h), 3.57*math.sqrt(h), horizon_arc_km(h,.13), horizon_arc_km(h,1/7), 3.86*math.sqrt(h), horizon_arc_km(h,.25), dip_deg(h)))
    print("\nhidden height of a target (m), eye 1.7 m (person standing), k=0 / 0.13 / 0.25:")
    for D in (5e3, 10e3, 20e3, 40e3):
        print("  D=%5.0f km: %8.2f %8.2f %8.2f" % (D/1e3, hidden_m(1.7,D,1e6), hidden_m(1.7,D,1e6,.13), hidden_m(1.7,D,1e6,.25)))
    print("\nexample cases (eye h, distance, object H; hidden m k=0 / k=.13 / k=.25 ; visible = H - hidden):")
    cases = [("person 1.8 m, eye 1.7, 8 km", 1.7, 8e3, 1.8), ("sailboat mast 15 m, eye 1.7, 20 km", 1.7, 20e3, 15), ("lighthouse 40 m, eye 2, 30 km", 2, 30e3, 40),
             ("container ship 60 m, eye 2, 40 km", 2, 40e3, 60), ("Willis-like 442 m, eye 2, 80 km", 2, 80e3, 442), ("CN-Tower-like 553 m, eye 2, 100 km", 2, 100e3, 553), ("wind turbine 150 m, eye 2, 50 km", 2, 50e3, 150)]
    for n, h, D, H in cases:
        print("  %-38s hidden %8.2f / %8.2f / %8.2f   (of %g m)" % (n, hidden_m(h,D,H), hidden_m(h,D,H,.13), hidden_m(h,D,H,.25), H))
    print("\nflat model: where does a 1.8 m person drop under 1 arcminute? D = 1.8 / tan(1') =", round(1.8/math.tan(math.radians(1/60))/1e3, 3), "km; a 553 m tower:", round(553/math.tan(math.radians(1/60))/1e3, 1), "km; 1 arcmin visual acuity limit (the app cites it).")
    print("lens FOV (36 mm full frame, 2*atan(18/f)): " + ", ".join("%d mm = %.3f deg" % (f, 2*math.degrees(math.atan(18/f))) for f in (50, 200, 400, 1000, 3000)))
    print("float32 ULP at 6371 km from Earth centre: %.3f m (so mm-scale hidden heights need an eye-relative double frame)" % (2**(math.floor(math.log2(6.371e6)) - 23)))
