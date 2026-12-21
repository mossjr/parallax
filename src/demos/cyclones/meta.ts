import type { DemoMeta } from "../../contracts/app";

export const meta: DemoMeta = {
  id: "cyclones",
  title: "Spinning air",
  blurb: "Spin a globe by hand and watch the air lag and swirl, then let it turn at the Earth's rate and see which way a storm turns.",
  order: 8,
  icon: "wind",
  // it has its own gallery card (satellite images of the storms on record, each with the way it turns)
  photoDemo: null,
  status: "ready",
  // an outside view of the ground only: no place on Earth, so no Place search, no pin and no View switch
  usesLocation: false,
};
