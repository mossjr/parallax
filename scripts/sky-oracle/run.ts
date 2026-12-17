// QA oracle runner: calls the real sky core (src/core) for a list of operations read from a JSON file and prints the results as JSON.
// It exists so scripts/sky-oracle/oracle.py can compare the core with independent references (PyEphem, NOAA equations, hand trigonometry).
// Bundle and run:  esbuild scripts/sky-oracle/run.ts --bundle --platform=node --format=esm --outfile=/tmp/run.mjs && node /tmp/run.mjs cases.json
import { readFileSync } from "node:fs";
import {
  discPoint,
  flatParams,
  flatSunViewFor,
  fromDiscPoint,
  fromGlobePoint,
  globePoint,
  gmstDeg,
  greatCircleKm,
  starAltAz,
  subsolarPoint,
  sunAltAz,
  sunDay,
  sunEvents,
  terminator,
} from "../../src/core/index";

type Op = Record<string, any>;
const ops: Op[] = JSON.parse(readFileSync(process.argv[2]!, "utf8"));

const out = ops.map((o) => {
  try {
    return run(o);
  } catch (e) {
    return { error: String(e) };
  }
});

function run(o: Op): unknown {
  switch (o.op) {
    case "sunEvents": {
      const e = sunEvents({ lat: o.lat, lon: o.lon }, o.epochMs);
      return { sunrise: e.sunrise, sunset: e.sunset, solarNoon: e.solarNoon, state: e.state };
    }
    case "sunDay": {
      const d = sunDay({ lat: o.lat, lon: o.lon }, o.startMs, o.hours ?? 24);
      return { sunrise: d.sunrise, sunset: d.sunset, state: d.state, crossings: d.crossings };
    }
    case "sunAltAz":
      return sunAltAz({ lat: o.lat, lon: o.lon }, o.epochMs);
    case "starAltAz":
      return starAltAz(o.ra, o.dec, { lat: o.lat, lon: o.lon }, o.epochMs);
    case "subsolar":
      return subsolarPoint(o.epochMs);
    case "terminator":
      return terminator(o.epochMs, o.n ?? 72);
    case "gmst":
      return { deg: gmstDeg(o.epochMs) };
    case "disc": {
      const p = discPoint(o.lat, o.lon);
      const back = fromDiscPoint(p);
      return { p, back };
    }
    case "globe": {
      const p = globePoint(o.lat, o.lon);
      return { p, back: fromGlobePoint(p) };
    }
    case "gc":
      return { km: greatCircleKm({ lat: o.a[0], lon: o.a[1] }, { lat: o.b[0], lon: o.b[1] }) };
    case "flatSunViewFor":
      return flatSunViewFor({ lat: o.lat, lon: o.lon }, { lat: o.sunLat, lon: o.sunLon }, flatParams(o.params ?? {}));
    default:
      throw new Error("unknown op " + o.op);
  }
}
process.stdout.write(JSON.stringify(out));
