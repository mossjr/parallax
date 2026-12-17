import type { DemoMeta } from "../../contracts/app";

// Demo 4, not built yet: the menu shows it as a "Coming soon" card that cannot be opened. When it ships, set status to "ready"
// and give the registry a real `load`.
export const meta: DemoMeta = {
  id: "flights",
  title: "Flight paths",
  blurb: "Pick a flight and compare its path, distance and time on the globe and on the flat disc.",
  order: 4,
  icon: "plane",
  photoDemo: null,
  status: "soon",
};
