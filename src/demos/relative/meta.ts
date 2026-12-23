import type { DemoMeta } from "../../contracts/app";

export const meta: DemoMeta = {
  id: "relative",
  title: "Relative to\u2026",
  blurb: "Pick what holds still: the Sun, the stars, the Earth, you or the Moon. The same moment is redrawn from there, with the angles of the Earth's tilt, the Moon's orbit and the Sun's height drawn as arcs.",
  order: 10,
  icon: "sparkle",
  // its own scene and arcs; there are no photographs
  photoDemo: null,
  status: "ready",
  // the scene is the module's own (no pin, no fly-to); the place for the You frame is a control inside the You section
  usesLocation: false,
};
