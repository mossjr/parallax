import type { DemoMeta } from "../../contracts/app";

export const meta: DemoMeta = {
  id: "flyoff",
  title: "Why don't we fly off?",
  blurb: "Change the spin, the gravity and the size of a planet and see what the numbers give: the push from the turn, why things move along with the ground, and why the air stays and thins.",
  order: 9,
  icon: "orbit",
  // its own picture and readouts; there are no photographs
  photoDemo: null,
  status: "ready",
  // a drawn cutaway with its own latitude choices: no place on Earth, so no Place search, no pin and no fly-to
  usesLocation: false,
};
