// Methods & sources text for Demo 7, "A sense of scale". First draft by Karan from the sources; Vikram owns the wording. Numbers come from the constants the app uses. Pure data (no DOM, no three.js).
// Not yet listed on the Methods page: add it to scripts/build-methods.ts and the demos list in src/app/methods-render.ts when the demo itself lands, so the page does not link to a demo that is not there.
import type { MethodsBlock } from "../../contracts/app";
import { REFRACTION_NOTE_MAX_HEIGHT_M, SCALE_LAYOUTS, SCALE_STEPS, WIDE_OBJECT_MAX_FRACTION, tourSteps } from "../../core/scale";
import { HORIZON_EARTH_RADIUS_KM } from "../../core/horizon";

export const methods: MethodsBlock = {
  demoId: "scale",
  summary:
    "This demo is a tour of real sizes, from a person to the whole Earth with the Moon beside it. At every step the camera zooms out so the object fills the same share of the picture, and two lines are drawn together: a straight level line, which is the flat model's surface, and the curve of a sphere of radius 6,371 km, which is the globe model's. Nothing else is predicted: the picture shows how far the curve falls away from the line at that scale.",
  globe: [
    {
      text: "On the globe model the surface is a sphere of radius 6,371 km. A straight line touching it directly under the object is the level line; the surface falls away from it by R − √(R² − x²) at a horizontal distance x, which is about x² / 2R when x is small.",
      sources: ["iugg-mean-radius"],
    },
    {
      text: "From a height h above the surface the horizon is the point where the line of sight just touches the sphere. Its distance along the surface is R × acos(R / (R + h)), and the horizon sits by that same angle below eye level. About 3.57 km × √h (h in metres) for small h.",
      sources: ["iugg-mean-radius"],
    },
    {
      text: "Light is treated as straight, so the figures are geometric (k = 0). An optional note shows how much farther the horizon would be with the standard refraction coefficient, for the steps up to 1,000 m, the range the Over the horizon calculator covers.",
      sources: ["refraction-coefficient"],
    },
  ],
  flat: [
    {
      text: "On the flat model the surface of the water is a flat plane, so the level line is straight at every scale. The Flat Earth Wiki explains the horizon as perspective: parallel lines appear to converge, and a distant object shrinks until the eye cannot resolve it.",
      sources: ["fes-wiki-horizon"],
    },
  ],
  params: [
    { label: "Earth radius", unit: "km", default: HORIZON_EARTH_RADIUS_KM, basis: "measured", why: "The IUGG mean radius, the same sphere every demo uses.", sources: ["iugg-mean-radius"] },
    {
      label: "Picture size and how high the object is drawn",
      default: Object.values(SCALE_LAYOUTS).map((l) => `${l.id} ${l.widthPx} x ${l.heightPx} px, object ${l.objectPx} px high`).join("; "),
      basis: "ours",
      why: "The picture is the layout's drawing area, so the figures on a card are for that picture and the card says so (\"in this picture, 1,070 km wide\"). A different layout changes how large the picture is, so the drop of the curve at its edges changes with it.",
    },
    { label: "Widest share a wide object takes", default: WIDE_OBJECT_MAX_FRACTION, basis: "ours", why: "A cited width (the car's and the bus's length, the United States' arc, the Earth and Moon side by side) is shown at most this share of the picture's width, so the frame is widened to fit it. A width that is only the drawing's never changes the frame." },
    { label: "Refraction coefficient k", default: 0, basis: "measured", why: `0 by default, so the cards are a geometric cut. The note uses the standard 1/7 (a horizon about 8% farther) and is offered only up to ${REFRACTION_NOTE_MAX_HEIGHT_M.toLocaleString("en-US")} m.`, sources: ["refraction-coefficient"] },
    {
      label: "Step sizes",
      default: tourSteps(true).map((s) => `${s.label}: ${s.extentM >= 1000 ? `${(s.extentM / 1000).toLocaleString("en-US", { maximumFractionDigits: 2 })} km` : `${s.extentM.toLocaleString("en-US", { maximumFractionDigits: 3 })} m`}`).join("; "),
      basis: "measured",
      why: "Each size is a published figure, read from the page named. Feet and miles are converted exactly (0.3048 m, 1,609.344 m). Heights are measured from the level line under the object; the trench is below it; the airliner, the jump, the line and the station are altitudes above it.",
      sources: SCALE_STEPS.flatMap((s) => s.claimIds)
        .filter((id) => id.startsWith("scale.") || id === "obj.person")
        .map((id) => (id === "obj.person" ? "obj-person" : id.replace(/^scale\./, "scale-").replace(/\./g, "-")))
        .filter((v, i, a) => a.indexOf(v) === i)
        .filter((id) => id !== "scale-karman-80"),
    },
  ],
  maths: {
    plain:
      "Each step's frame is set by its object and the layout: the object fills a set share of the picture's height. The card then says how far the sphere falls below the straight line at the frame's edges, how far the horizon is from the object's top, and how far below eye level it sits, all from the same sphere.",
    formulas: [
      { label: "Drop of the curve below the level line", text: "d = R − √(R² − x²) = x² / (R + √(R² − x²))", where: "x is the horizontal distance from the point where the line touches the sphere; the second form has no rounding error for small x" },
      { label: "Frame", text: "frame height = object size / fill;  frame width = frame height × aspect (the layout's aspect and fill)", where: "if a cited width W would take more than 0.86 of that width, the frame width is W / 0.86 instead. For the contiguous United States the width is the arc's on screen, 2 R sin(W / 2R), and for the Earth and Moon the width of the two together; both take 0.86" },
      { label: "Horizon distance along the surface", text: "s = R · acos( R / (R + h) )", where: "h is the height of the object's top above the surface; the straight sight line is √(2Rh + h²)" },
      { label: "Horizon dip", text: "dip = acos( R / (R + h) )", where: "the same angle as above" },
      { label: "Zoom between steps", text: "frame height(t) = exp( (1 − t) ln H₁ + t ln H₂ )", where: "t runs from 0 to 1: the zoom feels even at every scale" },
      { label: "Two objects of equal height h are hidden from each other beyond", text: "2 R · acos( R / (R + h) )" },
    ],
  },
  cameras: {
    text: "The stage shows drawn silhouettes at true size. A small \"View from here\" gallery shows real photographs taken from about each step's height, each credited. A caption gives the height or altitude and the lens only where the file page or the photographer states them, and says \"not stated\" otherwise. Nothing is drawn over a photograph and no prediction is attached to it. Where no openly licensed photograph was found for a step, the gallery says so instead of showing a stand-in.",
    photoDemo: "scale",
    sources: [],
  },
  limits: [
    "The Earth is smooth: there are no hills, so a mountain is drawn as a height above the level line, and a trench as a depth below it.",
    "Sizes are one example each: one car model, one bus, the tallest known tree (which the park says changes over time), the station's round altitude (it varies by tens of kilometres), the Karman line, which is a convention.",
    "Everest's height is above sea level, and the trench's depth is below it. Sea level is treated as the sphere; the difference between the real mean sea level and a sphere is not modelled.",
    "The refraction note uses one steady coefficient. It is offered only up to 1,000 m, where the values we cite were measured. Higher up there is little air to bend light.",
    "The curve is shown at true scale and the level line is straight; the demo draws no flat-model prediction beyond that line. The last two frames show the Earth and the Moon at the sizes the globe sources give.",
    "A photograph is rarely taken from exactly a step's height: the caption gives the height the source states, which is nearer or further. The photographs come from different places, days, cameras and lenses, and several are cropped or lit very differently, so they are not comparable with one another.",
    "A house is not in the list. The pages that state a typical house height give ranges of several metres, so no single figure could be cited; a double-decker bus of similar height has a published one.",
    "The silhouettes are our own stylised drawings: only the height (or, for the car and the bus, the length) from the source is a measurement, and the widths and shapes are not. The Statue of Liberty, the Eiffel Tower and Burj Khalifa are generic outlines, not copies of any drawing or photograph.",
    "The airliner, Concorde, the balloon and the station are drawn as markers at a readable size, and a caption on each says so (for example \"Aircraft drawn larger than scale, cruising altitude to scale\"): the ring and the marker are the exaggeration, the height they sit at is to scale.",
    "Earlier objects stay on the stage at the current scale, standing to the left of the current one: each keeps its cited height in pixels, so their heights are in the same ratio as the cited heights. Below about 2 pixels an object is a tick or a dot, and only the nearest four are named. They are placed side by side in the order of the tour with a gap in pixels, so the distances between them on the screen mean nothing; a wide object (a mountain) is overlapped by the small things in front of it.",
    "The Mariana Trench is drawn as a sideways cut of one bathymetric profile: the GEBCO_2020 Grid (GEBCO Compilation Group, 2020; 15 arc-second; public domain with acknowledgement; documentation and terms of use at dap.ceda.ac.uk/bodc/gebco/global/gebco_2020), read through the Open Topo Data public API on 18 December 2026 along 142.592 degrees east, the published longitude of Challenger Deep: 112 points, every 0.01 degree of latitude (about 1.1 km) from 10.97 to 11.77 north and every 0.05 degree (about 5.6 km) outside that, from 10.20 to 12.50 north. Nothing is smoothed or edited. The grid cells are about 450 m wide, so the narrow floor of the Deep is smoothed a little: the lowest sample is 10,927 m, 8 m above the cited 10,935 m, which is the depth the label and the mark use. Depth is drawn to scale. The distance along the ground is compressed 8 times so the whole 256 km fits, and the picture says so (a tag, the scale bar, and a second strip that draws the same profile with nothing compressed). The sea surface in the cut follows the globe curve over the same compressed distance. South is on the left. The wall slopes (about 5.8 degrees on the south side and 8.4 degrees on the north, over the 44.5 km either side of the Deep) are computed from the profile and are not a cited figure. The DOI of the 2020 grid has not been checked, so none is given.",
    "The card's figures are for the layout's picture (the card says how wide it is); the one number that depends on the screen is the curve's drop at the picture's edge in pixels, which is worked out for the screen being used.",
  ],
  disagreements: [
    {
      what: "Where the boundary of space is",
      values: [
        { value: "100 km (the FAI's Karman line)", source: "scale-karman" },
        { value: "80 km (argued for in analyses the same page reports)", source: "scale-karman" },
      ],
      chosen: "100 km",
      why: "It is the figure the FAI's own page states. The page says analyses argue for 80 km; it does not say the FAI has changed it.",
    },
    {
      what: "The height of Burj Khalifa",
      values: [
        { value: "828 m (architectural height)", source: "scale-burj" },
        { value: "829.8 m (to the tip)", source: "scale-burj" },
      ],
      chosen: "828 m",
      why: "The page lists both; the architectural height is the one we use for a building's height. The difference is 1.8 m.",
    },
  ],
};
