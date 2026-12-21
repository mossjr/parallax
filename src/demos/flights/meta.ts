import type { DemoMeta } from "../../contracts/app";

export const meta: DemoMeta = {
  id: "flights",
  title: "Flight paths",
  blurb: "Pick a flight and compare its path, distance and time on the globe and on the flat disc.",
  order: 4,
  icon: "plane",
  photoDemo: null,
  status: "ready",
  // seen from outside only, with no place on Earth: the panel has no Place search and no View switch, and the pin is hidden
  usesLocation: false,
  // the shared disc scale (ARCHITECTURE 6.10, D58): until the person chooses one, this screen starts at the equator, as it always has
  defaultMatchLatDeg: 0,
};
