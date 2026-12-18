"""Demo 7, the Mariana Trench cross-section: one cited bathymetric profile, simplified only by sampling.

SOURCE
  GEBCO_2020 Grid (GEBCO Compilation Group, 2020), 15 arc-second global bathymetry, public domain with acknowledgement.
  Documentation: https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/GEBCO_2020_Grid_documentation.pdf
  Terms of use:  https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/GEBCO_Grid_terms_of_use.pdf
  The DOI of the 2020 grid has not been checked, so it is not quoted here.
  Read through the Open Topo Data public API (https://www.opentopodata.org/datasets/gebco2020/), which interpolates the grid, on 2026-12-18.
HOW THE PROFILE WAS MADE
  A north-south line along longitude 142.592 E (the published longitude of Challenger Deep, 11.3733 N 142.5917 E),
  sampled every 0.01 degree of latitude (about 1.1 km) between 10.97 N and 11.77 N, and every 0.05 degree (about 5.6 km) outside that, 10.20 N to 12.50 N.
  112 points. Nothing was smoothed or edited. The lowest sample, 10,927 m at 11.37 N, sits 8 m above the cited depth.
  The deepest point itself is NOAA's 10,935 m (+/- 6 m at 95%), from the 2020 submersible dives (NOAA repository record noaa/33477, which Karan's data cites); the marker uses that figure.
  GEBCO's grid cells are about 450 m wide, so the narrow floor of the Deep is smoothed a little.
WHY A NORTH-SOUTH LINE
  At this longitude the trench axis runs east-west (a 0.1 degree grid around the Deep shows the deepest cell in every column at 11.37 N), so a north-south line cuts across it.
  The two sides are not alike: the south side (the Pacific plate side) is 6.4 km deep 44 km from the Deep, the north side 4.3 km.
"""
import json
import math
import os

_HERE = os.path.dirname(os.path.abspath(__file__))
LON = 142.592
LAT_DEEP = 11.37
KM_PER_DEG = 6371.0088 * math.pi / 180.0          # 111.195 km on the sphere used everywhere else in the demo
CITED_DEPTH_M = 10935.0
CITED_PM_M = 6.0


def _load():
    pts = json.load(open(os.path.join(_HERE, 'trench_gebco2020.json')))
    # (km north of the deep, depth in metres below sea level); south is negative, so south draws on the left
    return [((la - LAT_DEEP) * KM_PER_DEG, -el) for la, el in pts]


PROFILE = _load()
SPAN_KM = (PROFILE[0][0], PROFILE[-1][0])


def depth_at(km):
    """linear interpolation along the profile; None outside it"""
    if km < PROFILE[0][0] or km > PROFILE[-1][0]: return None
    for (x0, d0), (x1, d1) in zip(PROFILE, PROFILE[1:]):
        if x0 <= km <= x1:
            return d0 + (d1 - d0) * (km - x0) / (x1 - x0)
    return None


def wall_slopes(km=44.5):
    """mean slope in degrees from the Deep to 'km' away, south then north (true, no compression); computed from the profile"""
    deep = depth_at(0.0)
    out = []
    for sign in (-1, 1):
        d = depth_at(sign * km)
        out.append(math.degrees(math.atan2(deep - d, km * 1000.0)))
    return out


if __name__ == '__main__':
    print(len(PROFILE), 'points', 'span km', [round(v, 1) for v in SPAN_KM])
    print('deepest sample', max(PROFILE, key=lambda p: p[1]))
    print('wall slopes (S, N) deg', [round(v, 1) for v in wall_slopes()])
