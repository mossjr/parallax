import type { SharedState, Store } from "../contracts/app";
import { DISC_MATCH_LAT_DEFAULT_DEG, clampMatchLat } from "../core/disc-scale";

// The disc scale as ONE shared setting (ARCHITECTURE 6.10, D56 and D58).
//   - Persisted: Settings.matchLatDeg (number | null). null = never chosen, so each screen starts from its own default.
//   - Live: state.flat.matchLatDeg, the resolved value. Everything that draws the disc reads it (through the stage, which eases k and gives modules `flatNow()`).
//   - This file is the only writer of settings.matchLatDeg. The first change anywhere (a panel, the Settings sheet, a link) sets it for every screen.
// A screen may declare `defaultMatchLatDeg` in its meta (Flights: 0, the equator; every other screen: 90, the pole). The shell applies it on entering and
// withdraws it on leaving while the setting is null, so with nothing chosen no screen changes from how it was.

export interface DiscScaleIO {
  /** The persisted value (null = never chosen). */
  get(): number | null;
  save(v: number | null): void;
}

export interface DiscScaleBinding {
  /** What the shared setting is now: the persisted value, else this screen's default. */
  resolved(): number;
  /** True once the person has chosen a value (so no screen default applies). */
  chosen(): boolean;
  /** This screen's starting point, 90 unless the screen says otherwise. */
  screenDefault(): number;
  /** The shell on entering a screen (its meta default) and on leaving (undefined). Moves the live value only while nothing is chosen. */
  setScreenDefault(deg: number | undefined): void;
  /** The person's choice: sets the live value and the persisted one, for every screen. */
  choose(deg: number): void;
  /** One click back to this screen's starting point: forgets the choice. */
  reset(): void;
  /** A value for this visit only (a link): the live value moves, nothing is saved. */
  setVisit(deg: number): void;
  /** The persisted value changed behind the binding's back (Settings > Reset all): put the live value right. */
  refresh(): void;
}

export function bindDiscScale(state: Store<SharedState>, io: DiscScaleIO): DiscScaleBinding {
  let screenDefault: number = DISC_MATCH_LAT_DEFAULT_DEG;
  // The store tells its subscribers a moment after set(), batched, so "is this change ours?" cannot be a flag around the call: remember what we last wrote instead.
  let lastApplied: number | undefined;
  const resolved = (): number => {
    const v = io.get();
    return v === null ? screenDefault : clampMatchLat(v);
  };
  const apply = (deg: number): void => {
    lastApplied = deg;
    const cur = state.get().flat;
    if (cur.matchLatDeg === deg) return;
    state.set({ flat: { ...cur, matchLatDeg: deg } });
  };
  apply(resolved());
  // anything that sets state.flat.matchLatDeg (a panel slider, the Settings sheet, a test) is a choice; losing the field (a whole-object reset) re-applies the resolved value
  state.subscribe((n, p) => {
    if (n.flat.matchLatDeg === p.flat.matchLatDeg) return;
    const v = n.flat.matchLatDeg;
    if (v === undefined) apply(resolved());
    else if (v !== lastApplied) io.save(clampMatchLat(v)); // somebody else wrote it (a panel, a test): that is a choice
  });
  return {
    resolved,
    chosen: () => io.get() !== null,
    screenDefault: () => screenDefault,
    setScreenDefault(deg) {
      screenDefault = deg === undefined ? DISC_MATCH_LAT_DEFAULT_DEG : clampMatchLat(deg);
      if (io.get() === null) apply(screenDefault);
    },
    choose(deg) {
      const v = clampMatchLat(deg);
      io.save(v);
      apply(v);
    },
    reset() {
      io.save(null);
      apply(screenDefault);
    },
    setVisit(deg) {
      apply(clampMatchLat(deg));
    },
    refresh() {
      apply(resolved());
    },
  };
}

// One binding for the page, set by main.ts, so a panel control and the Settings sheet reach the same one without threading it through every module.
let active: DiscScaleBinding | null = null;
export const setActiveDiscScale = (b: DiscScaleBinding | null): void => {
  active = b;
};
export const activeDiscScale = (): DiscScaleBinding | null => active;
