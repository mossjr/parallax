// The draggable divider between the observer views (top) and the side-profile strips (bottom). Pure maths and storage only; scene.ts owns the element.
//
// The split is a fraction of the free height (the stage height minus the fixed gap): the share the VIEWS take. null means "the default split".
// A user-set value is clamped so each part keeps at least max(20% of the free height, 120 px), but never more than 40% of it on a very short stage.

export const SPLIT_KEY = "parallax:over-the-horizon:split:v1";
/** Gap between the views and the strips, CSS px. */
export const SPLIT_GAP_PX = 12;
/** Height of the grab target, CSS px, used only until the element is measured (scene.css makes it 32, or 40 on a coarse pointer). */
export const SPLIT_HANDLE_PX = 32;
/** Arrow-key step, as a share of the free height. */
export const SPLIT_STEP = 0.05;

/** The default strip height the scene used before the divider could move (kept so the first screen does not change). */
export function defaultStripH(availH: number): number {
  return availH > 420 ? Math.min(170, Math.round(availH * 0.26)) : availH > 300 ? 84 : 64;
}

/** Free height to share between views and strips. */
export const freeHeight = (availH: number): number => Math.max(1, availH - SPLIT_GAP_PX);

/** The smallest height either part may be given, CSS px. */
export function minPartPx(availH: number): number {
  const total = freeHeight(availH);
  return Math.min(Math.max(0.2 * total, 120), 0.4 * total);
}

/** The smallest the strips may be: the common minimum, or the default strip height where that is smaller (so the default is always inside the limits). */
export const minStripPx = (availH: number): number => Math.min(minPartPx(availH), defaultStripH(availH));

/** The views' height for a given split (null = default), CSS px. */
export function viewHeightFor(availH: number, frac: number | null): number {
  const total = freeHeight(availH);
  if (frac === null) return Math.max(100, availH - defaultStripH(availH) - SPLIT_GAP_PX);
  return Math.min(total - minStripPx(availH), Math.max(minPartPx(availH), frac * total));
}

/** The views' share of the free height for a given split, 0..1 (what aria-valuenow reports, times 100). */
export const shareFor = (availH: number, frac: number | null): number => viewHeightFor(availH, frac) / freeHeight(availH);

/** The split that puts the divider's centre at pointer position yPx (CSS px from the top of the views). */
export const fracFromPointer = (availH: number, yFromViewsTopPx: number, grabOffsetPx = 0): number =>
  (yFromViewsTopPx - SPLIT_GAP_PX / 2 - grabOffsetPx) / freeHeight(availH);

/** The allowed range of the views' share, 0..1. */
export function shareLimits(availH: number): { min: number; max: number } {
  const total = freeHeight(availH);
  return { min: minPartPx(availH) / total, max: 1 - minStripPx(availH) / total };
}

/** The split after a key press, or null when the key is not ours. Up moves the divider up (views shrink), Down moves it down. */
export function splitAfterKey(availH: number, frac: number | null, key: string): number | null {
  const { min, max } = shareLimits(availH);
  const cur = shareFor(availH, frac);
  switch (key) {
    case "ArrowUp":
      return Math.max(min, cur - SPLIT_STEP);
    case "ArrowDown":
      return Math.min(max, cur + SPLIT_STEP);
    case "Home":
      return min;
    case "End":
      return max;
    default:
      return null;
  }
}

/** Reads a stored split; anything that is not a number from 0.05 to 0.95 is ignored (storage can be edited or blocked). */
export function parseSplit(raw: string | null): number | null {
  if (raw === null) return null;
  const v = Number(raw);
  return Number.isFinite(v) && v >= 0.05 && v <= 0.95 ? v : null;
}

export interface SplitStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function loadSplit(store: SplitStore | null = defaultStore()): number | null {
  try {
    return store ? parseSplit(store.getItem(SPLIT_KEY)) : null;
  } catch {
    return null;
  }
}

/** null clears the stored value (back to the default split). */
export function saveSplit(frac: number | null, store: SplitStore | null = defaultStore()): void {
  try {
    if (!store) return;
    if (frac === null) store.removeItem(SPLIT_KEY);
    else store.setItem(SPLIT_KEY, frac.toFixed(4));
  } catch {
    /* storage blocked or full: the split simply is not remembered */
  }
}

function defaultStore(): SplitStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
