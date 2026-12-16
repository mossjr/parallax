# Generates tests/fixtures/reference.json: independent reference values from PyEphem (XEphem's algorithms, VSOP87 sun), used by the unit
# tests to check the TypeScript sky maths. Run in a venv:  pip install ephem && python scripts/make-reference.py
# Atmospheric pressure is set to 0 so every altitude is geometric (the TS code works in geometric altitude too); sunrise/sunset use the
# standard -0:34 horizon with the upper limb, i.e. the same -0.833 degree threshold as the TypeScript.
import json, math, datetime as dt
import ephem

PLACES = {
    "Hervey Bay": (-25.2882, 152.8531, "Australia/Brisbane", 10),
    "Sydney": (-33.8688, 151.2093, "Australia/Sydney", 11),
    "London": (51.5074, -0.1278, "Europe/London", 0),
    "Quito": (-0.1807, -78.4678, "America/Guayaquil", -5),
    "Santiago": (-33.4489, -70.6693, "America/Santiago", -3),
    "Reykjavik": (64.1466, -21.9426, "Atlantic/Reykjavik", 0),
    "Cape Town": (-33.9249, 18.4241, "Africa/Johannesburg", 2),
    "New York": (40.7128, -74.0060, "America/New_York", -5),
}
STARS = {  # name: (HR, ra J2000 deg, dec J2000 deg) from the catalogue file, so the TS and Python read the same numbers
}
catalogue = json.load(open("src/core/data/stars.json"))
for hr in (424, 7228, 2491, 4730, 5340, 7001, 2061, 5459, 1713, 7557):
    i = catalogue["hr"].index(hr)
    STARS[catalogue["names"].get(str(hr), str(hr))] = (hr, catalogue["ra"][i], catalogue["dec"][i])

def observer(lat, lon, when):
    o = ephem.Observer()
    o.lat, o.lon = str(lat), str(lon)
    o.elevation = 0
    o.pressure = 0
    o.date = when
    return o

INSTANTS = [dt.datetime(2026, 12, 14, 0, 30), dt.datetime(2026, 12, 14, 6, 0), dt.datetime(2026, 12, 14, 12, 0), dt.datetime(2026, 12, 14, 18, 45),
            dt.datetime(2026, 6, 21, 3, 15), dt.datetime(2026, 3, 20, 20, 0), dt.datetime(2024, 9, 22, 9, 0), dt.datetime(2030, 1, 1, 0, 0)]

out = {"generator": f"PyEphem {ephem.__version__}", "sun": [], "stars": [], "sunDays": [], "subsolar": []}
for pname, (lat, lon, tz, off) in PLACES.items():
    for when in INSTANTS:
        o = observer(lat, lon, when)
        s = ephem.Sun(o)
        out["sun"].append({"place": pname, "lat": lat, "lon": lon, "utc": when.isoformat() + "Z", "altitude": math.degrees(s.alt), "azimuth": math.degrees(s.az)})
        for sname, (hr, ra, dec) in STARS.items():
            b = ephem.FixedBody()
            b._ra, b._dec, b._epoch = math.radians(ra), math.radians(dec), ephem.J2000
            b.compute(o)
            out["stars"].append({"place": pname, "lat": lat, "lon": lon, "utc": when.isoformat() + "Z", "star": sname, "hr": hr, "ra": ra, "dec": dec, "altitude": math.degrees(b.alt), "azimuth": math.degrees(b.az)})

# sunrise / sunset: for each place, a handful of days. The 24 hour window starts at "mean local midnight" for the place's longitude
# (00:00 UTC minus lon/15 hours, rounded to the minute), which avoids any time-zone or daylight-saving question in the comparison.
DAYS = [dt.date(2026, 12, 14), dt.date(2026, 6, 21), dt.date(2026, 3, 20), dt.date(2026, 9, 23), dt.date(2026, 1, 15)]
def offset(place, day):
    return 0
for pname, (lat, lon, tz, _off) in PLACES.items():
    for d in DAYS:
        off = round(lon * 4) / 60  # hours
        start = dt.datetime(d.year, d.month, d.day) - dt.timedelta(hours=off)
        o = observer(lat, lon, start)
        o.horizon = "-0:34"
        sun = ephem.Sun()
        rec = {"place": pname, "lat": lat, "lon": lon, "windowStartUtc": start.isoformat() + "Z", "meanLocalOffsetHours": off, "sunrise": None, "sunset": None, "transit": None}
        end = ephem.Date(start + dt.timedelta(hours=24))
        try:
            r = o.next_rising(sun)
            if r < end: rec["sunrise"] = r.datetime().isoformat() + "Z"
        except (ephem.AlwaysUpError, ephem.NeverUpError):
            pass
        o.date = start
        try:
            s = o.next_setting(sun)
            if s < end: rec["sunset"] = s.datetime().isoformat() + "Z"
        except (ephem.AlwaysUpError, ephem.NeverUpError):
            pass
        o.date = start
        t = o.next_transit(sun)
        if t < end: rec["transit"] = t.datetime().isoformat() + "Z"
        out["sunDays"].append(rec)

for when in INSTANTS:
    sun = ephem.Sun(when)  # geocentric apparent
    gst = ephem.Observer(); gst.date = when
    sidereal = math.degrees(gst.sidereal_time())  # local sidereal at lon 0 = Greenwich apparent? (mean sidereal in PyEphem)
    lon = math.degrees(sun.g_ra) - sidereal
    lon = (lon + 180) % 360 - 180
    out["subsolar"].append({"utc": when.isoformat() + "Z", "lat": math.degrees(sun.g_dec), "lon": lon, "raDeg": math.degrees(sun.g_ra), "decDeg": math.degrees(sun.g_dec)})

json.dump(out, open("src/core/fixtures/reference.json", "w"), separators=(",", ":"))
print({k: len(v) if isinstance(v, list) else v for k, v in out.items()})
