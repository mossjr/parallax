import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FlightScene, segDist, type BackgroundRoute } from "../src/demos/flights/scene";
import { parsePrefs } from "../src/demos/flights/prefs";

describe("distance from a point to a segment, in pixels", () => {
  it("perpendicular, along the end, and for a degenerate segment", () => {
    expect(segDist(5, 3, 0, 0, 10, 0)).toBeCloseTo(3, 9);
    expect(segDist(-4, 3, 0, 0, 10, 0)).toBeCloseTo(5, 9);
    expect(segDist(13, 4, 0, 0, 10, 0)).toBeCloseTo(5, 9);
    expect(segDist(3, 4, 0, 0, 0, 0)).toBeCloseTo(5, 9);
  });
});

// two routes along the equator and along 40 N, as lat/lon samples
const line = (lat: number, lon0: number, lon1: number, n = 65) => Array.from({ length: n }, (_, i) => ({ lat, lon: lon0 + ((lon1 - lon0) * i) / (n - 1) }));
const bg: BackgroundRoute[] = [
  { id: "eq", globePath: line(0, -30, 30), flatPath: line(0, -30, 30) },
  { id: "n40", globePath: line(40, -30, 30), flatPath: line(40, -30, 30) },
];

describe("picking a flight path on the screen", () => {
  // an orthographic stand-in for the camera: x = lon, y = -lat, in "pixels" (the pick only needs a function from a scene point to the screen)
  const scene = new FlightScene();
  scene.setRoute({ lat: 0, lon: 0 }, { lat: 0, lon: 10 }, { globePath: line(0, 0, 10), flatPath: line(0, 0, 10) }, 0, "eq");
  scene.setBackground(bg);
  const project = (p: { x: number; y: number; z: number }, out: { x: number; y: number }): boolean => {
    out.x = 400 + p.x * 300;
    out.y = 300 - p.y * 300;
    return p.z > 0; // the near side only
  };
  const never = (): boolean => false;
  const at = (lat: number, lon: number): { x: number; y: number } => {
    const o = { x: 0, y: 0 };
    const la = (lat * Math.PI) / 180;
    const lo = (lon * Math.PI) / 180;
    project({ x: Math.cos(la) * Math.sin(lo), y: Math.sin(la), z: Math.cos(la) * Math.cos(lo) }, o);
    return o;
  };

  it("finds the chosen route when the pointer is within the tolerance, and says which (its id)", () => {
    const p = at(0, 10);
    const hit = scene.pick(p.x, p.y + 3, 6, 0, 1, project as never, never);
    expect(hit?.id).toBe("eq");
    expect(hit!.distPx).toBeLessThan(6);
  });
  it("round 3: every other route is ignored, even right on its line", () => {
    const q = at(40, -10); // on the faint route "n40", which is not the chosen one
    expect(scene.pick(q.x, q.y, 6, 0, 1, project as never, never)).toBeNull();
    expect(scene.pick(q.x + 2, q.y - 2, 16, 0, 1, project as never, never)).toBeNull();
  });
  it("finds nothing farther than the tolerance, and a bigger tolerance (touch) finds what a mouse's misses", () => {
    const p = at(20, 0); // far from the chosen line
    expect(scene.pick(p.x, p.y, 6, 0, 1, project as never, never)).toBeNull();
    const near = at(0, 10);
    expect(scene.pick(near.x, near.y + 12, 6, 0, 1, project as never, never)).toBeNull();
    expect(scene.pick(near.x, near.y + 12, 16, 0, 1, project as never, never)?.id).toBe("eq");
  });
  it("a route chosen later takes over the hover: the pick answers with the new route's id and its line", () => {
    const other = new FlightScene();
    other.setRoute({ lat: 40, lon: -30 }, { lat: 40, lon: 30 }, { globePath: line(40, -30, 30), flatPath: line(40, -30, 30) }, 0, "n40");
    const q = at(40, -10);
    expect(other.pick(q.x + 2, q.y - 2, 6, 0, 1, project as never, never)?.id).toBe("n40");
    const p = at(0, 10);
    expect(other.pick(p.x, p.y, 6, 0, 1, project as never, never)).toBeNull();
  });
  it("cannot pick a line through the globe: a hidden point does not count", () => {
    const p = at(0, 10);
    expect(scene.pick(p.x, p.y, 6, 0, 1, project as never, () => true)).toBeNull();
  });
  it("hover dims the others and lights its own lines; null puts everything back", () => {
    expect(scene.hovered).toBeNull();
    scene.setHover("eq");
    expect(scene.hovered).toBe("eq");
    scene.setHover(null);
    expect(scene.hovered).toBeNull();
  });
});

describe("what the player remembers", () => {
  it("defaults to open, and reads only a real boolean", () => {
    expect(parsePrefs(null)).toEqual({ playerCollapsed: false });
    expect(parsePrefs("not json")).toEqual({ playerCollapsed: false });
    expect(parsePrefs('{"playerCollapsed":true}')).toEqual({ playerCollapsed: true });
    expect(parsePrefs('{"playerCollapsed":"yes"}')).toEqual({ playerCollapsed: false });
    expect(parsePrefs("[1]")).toEqual({ playerCollapsed: false });
  });
});

describe("the wiring (source checks: the DOM and WebGL are not in this test run)", () => {
  const index = readFileSync("src/demos/flights/index.ts", "utf8");
  const ui = readFileSync("src/demos/flights/ui.ts", "utf8");
  const card = readFileSync("src/demos/flights/hoverCard.ts", "utf8");
  const css = readFileSync("src/demos/flights/flights.css", "utf8");
  it("the player folds with F (not while typing), keeps its own storage key, and is inert while folded", () => {
    expect(index).toMatch(/e\.key !== "f" && e\.key !== "F"/);
    expect(index).toMatch(/isTyping\(e\.target\)/);
    expect(ui).toMatch(/setAttribute\("inert", ""\)/);
    expect(ui).toMatch(/aria-keyshortcuts/);
    expect(readFileSync("src/demos/flights/prefs.ts", "utf8")).toMatch(/parallax:flights:v1/);
  });
  it("the player bead sits in the fourth slot, after the mute, model and full screen beads, and uses the panel's timing", () => {
    expect(css).toMatch(/\.fl-bead \{[^}]*left: calc\(var\(--panel-margin\) \+ \(var\(--bead\) \+ 12px\) \* 3\)/);
    expect(css).toMatch(/var\(--d-panel\)/);
  });
  it("a tap shows the card with a button, a click chooses the route, and a drag does neither", () => {
    expect(index).toMatch(/ptr\.type === "touch"/);
    expect(index).toMatch(/ptr\.moved/);
    expect(index).toMatch(/10 : 6/);
    expect(card).toMatch(/Show this route/);
  });
  it("shows the card's text as text, with no verdicts", () => {
    expect(card).not.toMatch(/innerHTML/);
    expect(card).not.toMatch(/\b(impossible|fake|hoax|lies?|lying|proves?|debunk|wrong)\b/i);
  });
});
