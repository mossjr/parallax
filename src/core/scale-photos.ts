// Demo 7, "A sense of scale": the "View from here" gallery. Which photograph belongs to which step, what its caption may say, and what to show when there is none.
// Pure (no three, no DOM). The photographs themselves are in public/photos/ and credited in photos.json like every other demo's.
import type { PhotoRecord, ScalePhotoInfo } from "../contracts/core";
import { scaleStepById } from "./scale";

/** What the gallery says for a step that has no openly licensed photograph: no stand-in is shown. */
export const NO_PHOTO_TEXT = "No openly licensed photo found yet";

export type ScalePhoto = PhotoRecord & { demo: "scale"; scale: ScalePhotoInfo };
export const isScalePhoto = (p: PhotoRecord): p is ScalePhoto => p.demo === "scale" && p.scale !== undefined;

/** How far a photo's stated height is from the step's own size, as a ratio on a log scale (0 = the same, larger = further); Infinity where the source states none. */
function distanceFromStep(p: ScalePhoto): number {
  const step = scaleStepById(p.scale.stepId);
  const from = p.scale.viewFromM ?? p.scale.depthM;
  if (!step || from === undefined) return Infinity;
  return Math.abs(Math.log(from / step.extentM));
}

/** The photographs for a step: those whose stated height is nearest the step's own size first, those with no stated height after them, the manifest's order within a tie. */
export function photosForStep(photos: readonly PhotoRecord[], stepId: string): ScalePhoto[] {
  return photos
    .filter(isScalePhoto)
    .filter((p) => p.scale.stepId === stepId)
    .map((p, i) => ({ p, i, d: distanceFromStep(p) }))
    .sort((a, b) => (a.d === b.d ? a.i - b.i : a.d - b.d))
    .map((x) => x.p);
}

export interface Gallery {
  stepId: string;
  photos: ScalePhoto[];
  empty: boolean;
  /** Shown instead of a photograph when there is none; null when there is at least one. */
  message: string | null;
}
export function galleryFor(photos: readonly PhotoRecord[], stepId: string): Gallery {
  const list = photosForStep(photos, stepId);
  return { stepId, photos: list, empty: list.length === 0, message: list.length === 0 ? NO_PHOTO_TEXT : null };
}

/** The step ids that have no photograph at all. */
export function stepsWithoutPhotos(photos: readonly PhotoRecord[], stepIds: readonly string[]): string[] {
  const have = new Set(photos.filter(isScalePhoto).map((p) => p.scale.stepId));
  return stepIds.filter((id) => !have.has(id));
}

export interface ViewFacts {
  /** "Taken from about 1.6 m, standing (the file page's words)", or "Height not stated by the source". */
  fromText: string;
  /** "Lens: not stated", or the focal length or field of view the source gives. */
  lensText: string;
  /** What the picture looks at, from the file page; null if the page says nothing. */
  looking: string | null;
  /** The stated height or depth, metres, if any. */
  statedM: number | null;
  /** The stated height over the step's own size: 1 means the photo was taken from the step's height. null where no height is stated. */
  ratioToStep: number | null;
  /** The gallery's own wording for this photo (from scale.title, description, alt and taken); every one is required of a record by scripts/check-credits.ts. */
  title: string;
  description: string;
  alt: string;
  /** When and where it was taken, as the file page or NASA's caption gives it. */
  taken: string;
  /** The 720 px copy for the corner gallery, and the full file for the enlarged view (paths under /photos/). */
  thumbFile: string;
  fullFile: string;
}

/** What a caption may state about a photo: only what the source states, and "not stated" otherwise. Nothing is predicted or drawn over the picture. */
export function viewFacts(p: ScalePhoto): ViewFacts {
  const s = p.scale;
  const stated = s.viewFromM ?? s.depthM ?? null;
  const step = scaleStepById(s.stepId);
  const lens = s.lensFocalMm !== undefined ? `Lens: ${s.lensFocalMm} mm (stated by the source)` : s.fovDeg !== undefined ? `Field of view: ${s.fovDeg}\u00b0 (stated by the source)` : "Lens: not stated";
  return {
    fromText: s.viewFromStated !== undefined ? `${s.depthM !== undefined ? "Taken at" : "Taken from"} ${s.viewFromStated}` : "Height not stated by the source",
    lensText: lens,
    looking: s.looking ?? null,
    statedM: stated,
    ratioToStep: stated !== null && step ? stated / step.extentM : null,
    title: s.title ?? p.id,
    description: s.description ?? p.caption,
    alt: s.alt ?? p.caption,
    taken: s.taken ?? "Date and place not stated",
    thumbFile: s.thumbFile ?? p.file,
    fullFile: p.file,
  };
}
