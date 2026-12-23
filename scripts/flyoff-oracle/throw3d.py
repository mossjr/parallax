import math
GM = 3.986004418e14; A = 6378137.0; OM = 2 * math.pi / 86164.0905


def throw3d(v0, lat_deg, g_mode="central", dt=2e-4):
    """Inertial-frame 3D integration. Ground at latitude lat on a sphere of radius A turning at OM about z. Throw straight up (local vertical) at v0 relative to the ground.
    Returns (flight time, east offset of the landing point from the hand in m, + = east, north offset)."""
    la = math.radians(lat_deg)
    p = [A * math.cos(la), 0.0, A * math.sin(la)]
    up = [math.cos(la), 0.0, math.sin(la)]
    vgr = [0.0, OM * A * math.cos(la), 0.0]
    v = [vgr[i] + v0 * up[i] for i in range(3)]
    t = 0.0

    def acc(q):
        r = math.sqrt(sum(c * c for c in q)); return [-GM * c / r ** 3 for c in q]
    while True:
        a1 = acc(p)
        k2 = acc([p[i] + 0.5 * dt * v[i] for i in range(3)])
        k3 = acc([p[i] + 0.5 * dt * (v[i] + 0.5 * dt * a1[i]) for i in range(3)])
        k4 = acc([p[i] + dt * (v[i] + 0.5 * dt * k2[i]) for i in range(3)])
        p = [p[i] + dt * v[i] + dt * dt / 6 * (a1[i] + k2[i] + k3[i]) for i in range(3)]
        v = [v[i] + dt / 6 * (a1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) for i in range(3)]
        t += dt
        if math.sqrt(sum(c * c for c in p)) <= A and t > 0.01:
            break
    # hand position at time t
    c, s = math.cos(OM * t), math.sin(OM * t)
    hand = [A * math.cos(la) * c, A * math.cos(la) * s, A * math.sin(la)]
    east = [-s, c, 0.0]
    north = [-math.sin(la) * c, -math.sin(la) * s, math.cos(la)]
    d = [p[i] - hand[i] for i in range(3)]
    return t, sum(d[i] * east[i] for i in range(3)), sum(d[i] * north[i] for i in range(3))


if __name__ == "__main__":
    for v0, lat in ((10, 0), (10, 33.87), (10, 60), (30, 0), (3, 0), (30, 33.87)):
        t, e, n = throw3d(v0, lat)
        print(f"v0 {v0} lat {lat}: flight {t:.3f} s, east {e * 1000:.4f} mm, north {n * 1000:.4f} mm")
