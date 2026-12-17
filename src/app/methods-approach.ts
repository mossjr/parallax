// "Methods & sources", section 1: how we built Parallax and how to read the page. Owner of the wording: Vikram. Plain English, neutral,
// no mockery of either model. Pure data (no DOM): the in-app /methods route and the static HTML page are both generated from it.

export const METHODS_FEEDBACK_EMAIL = "info@seriousgoosemedia.com";

/** Bump when anyone reviews the page. Shown as "Last reviewed". Siddharth's test fails if it is older than the newest change to any methods file. */
export const METHODS_LAST_REVIEWED = "2026-12-17";

export const METHODS_TITLE = "Methods & sources";

export const METHODS_INTRO =
  "Parallax puts two models of the Earth side by side, the globe and the flat disc, and shows what each one predicts next to real photographs. This page says exactly how each simulation is built and where every number comes from, so you can check our work.";

export interface ApproachItem {
  /** The principle, in a few words. */
  heading: string;
  /** One to three short sentences. */
  text: string;
}

export const APPROACH: readonly ApproachItem[] = Object.freeze([
  {
    heading: "We model what each model itself states.",
    text: "Each model is built from its own published description, using its own rules. Both are drawn by the same code, with the same camera and the same measuring tools. Only the geometry differs.",
  },
  {
    heading: "Where a model gives no number, we use its most commonly cited figure.",
    text: "We say so beside the number, show where it comes from, and make it adjustable. Every adjustable figure is in Model parameters with its default and its range.",
  },
  {
    heading: "We don't tune either model to fit or to miss an observation.",
    text: "When we had to make a choice ourselves, it is marked \"ours\" on this page, with the reason and what changes if you move it.",
  },
  {
    heading: "Observations are real photographs.",
    text: "Each one is credited to the person who took it, with the place and time where we know them.",
  },
  {
    heading: "We don't tell you which model is right.",
    text: "The app shows what the globe model predicts, what the flat model predicts, and what cameras record. What you conclude is up to you.",
  },
]);

/** How to read the "basis" label next to each parameter. */
export const BASIS_LABELS = Object.freeze({
  "stated-by-model": { label: "Stated by the model", text: "A number the model itself publishes." },
  "commonly-cited": { label: "Most commonly cited", text: "The model gives no single number, so this is the figure its supporters most often give. Adjustable." },
  ours: { label: "Ours", text: "A choice we had to make. We say why, and it is adjustable." },
  measured: { label: "Measured", text: "Taken from an ephemeris, a catalogue or a published measurement." },
} as const);

/** Headings for the per-demo sections, in order. */
export const METHODS_SECTION_HEADINGS = Object.freeze({
  globe: "What the globe model states",
  flat: "What the flat model states",
  params: "The numbers we used",
  maths: "How we work it out",
  formulas: "Show the maths",
  cameras: "What cameras record",
  limits: "What we leave out or simplify",
  disagreements: "Where sources differ",
} as const);
