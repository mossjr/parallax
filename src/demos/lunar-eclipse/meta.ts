import type { DemoMeta } from "../../contracts/app";

export const meta: DemoMeta = {
  id: "lunar-eclipse",
  title: "The lunar eclipse",
  blurb: "Take a real eclipse from NASA's catalogue and see the same moment from several places, beside what each model predicts and real photographs.",
  order: 6,
  icon: "moon",
  // it has its own card: each photograph shows the eclipse and place it states, with what the geometry gives for that place
  photoDemo: null,
  status: "ready",
  // the observers are this demo's own list (up to four), not the one Place of the other demos: no Place search, no pin, no fly-to
  usesLocation: false,
};
