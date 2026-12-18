// "Wilson mode": a toggle that swaps the Moon's texture for a painted volleyball. Nothing explains it, by design.
// This file is only the setting (remembered per device) and the picture's address. The picture is original artwork, the same size and the same map
// (equirectangular, centred on the near side, top toward the north pole) as the Moon's own, so it inherits the Moon's orientation maths.

export const WILSON_KEY = "parallax:moon-face:wilson:v1";
export const WILSON_TEXTURE_URL = "/moon/wilson-1024.jpg";

export interface WilsonStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Only the exact stored value "1" means on; anything else (missing, damaged, an old format) is off. */
export const parseWilson = (raw: string | null): boolean => raw === "1";

function defaultStore(): WilsonStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // storage blocked: the toggle still works for this visit
  }
}

export function loadWilson(store: WilsonStore | null = defaultStore()): boolean {
  try {
    return parseWilson(store ? store.getItem(WILSON_KEY) : null);
  } catch {
    return false;
  }
}

/** On is stored as "1"; off removes the key, so the default leaves nothing behind. */
export function saveWilson(on: boolean, store: WilsonStore | null = defaultStore()): void {
  try {
    if (!store) return;
    if (on) store.setItem(WILSON_KEY, "1");
    else store.removeItem(WILSON_KEY);
  } catch {
    // a full or blocked store is not an error worth showing
  }
}
