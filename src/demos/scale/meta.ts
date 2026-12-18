import type { DemoMeta } from "../../contracts/app";

export const meta: DemoMeta = {
  id: "scale",
  title: "A sense of scale",
  blurb: "A tour of real sizes, from a person to the whole Earth with the Moon beside it, each drawn to scale beside a level line and the curve of a sphere.",
  order: 7,
  icon: "orbit",
  // it has its own "View from here" gallery, so the shared photo card is not used
  photoDemo: null,
  // "soon" until the demo is usable end to end (the shell does not open a "soon" demo)
  status: "ready",
  // a controlled scene: no place on Earth, so no Place search, no pin and no fly-to
  usesLocation: false,
  // the Model switch gets "Side by side" first, as in Over the horizon
  compareModels: true,
};
