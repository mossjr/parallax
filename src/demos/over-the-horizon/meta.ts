import type { DemoMeta } from "../../contracts/app";

export const meta: DemoMeta = {
  id: "over-the-horizon",
  title: "Over the horizon",
  blurb: "Put a target on the water, move it away, and compare how much each model says you can still see.",
  order: 5,
  icon: "eye",
  // it has its own card with the photographs and what each model predicts for them, so the shared photo card is not used
  photoDemo: null,
  status: "ready",
  // a controlled scene: no place on Earth, so no Place search, no pin and no fly-to
  usesLocation: false,
  // the Model switch gets "Side by side" first
  compareModels: true,
};
