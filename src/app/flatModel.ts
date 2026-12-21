import type { SharedState, Store } from "../contracts/app";
import type { FlatModelId } from "../contracts/core";
import { DEFAULT_FLAT_MODEL, parseFlatModel } from "../core/flat-models";

// The flat model as ONE shared setting (ARCHITECTURE 6.11, D60). The same pattern as the disc scale (discScale.ts), simpler because it always has a value:
//   - Persisted: Settings.flatModel ("monopole" by default).
//   - Live: state.flat.model, undefined for the monopole (every existing caller and golden test reads undefined as the monopole disc).
//   - This file is the only writer of settings.flatModel. The first change anywhere (a panel, the Settings sheet, a ?model= link) moves every screen.
// The globe model never reads it.

export interface FlatModelIO {
  get(): FlatModelId;
  save(v: FlatModelId): void;
}

export interface FlatModelBinding {
  /** The flat model now (the live value). */
  current(): FlatModelId;
  /** The person's choice: sets the live value and the persisted one, for every screen. */
  choose(id: FlatModelId): void;
  /** A value for this visit only (a ?model= link): the live value moves, nothing is saved. */
  setVisit(id: FlatModelId): void;
  /** The persisted value changed behind the binding's back (Settings > Reset all): put the live value right. */
  refresh(): void;
}

export const liveModel = (id: FlatModelId): FlatModelId | undefined => (id === DEFAULT_FLAT_MODEL ? undefined : id);

export function bindFlatModel(state: Store<SharedState>, io: FlatModelIO): FlatModelBinding {
  let lastApplied: FlatModelId | undefined = undefined;
  const apply = (id: FlatModelId): void => {
    lastApplied = id;
    const cur = state.get().flat;
    const live = liveModel(id);
    if (cur.model === live) return;
    state.set({ flat: { ...cur, model: live } });
  };
  apply(io.get());
  // anything that sets state.flat.model (a panel control, the Settings sheet, a test) is a choice; a whole-object reset that drops the field re-applies the saved value
  state.subscribe((n, p) => {
    if (n.flat.model === p.flat.model) return;
    const id = parseFlatModel(n.flat.model);
    if (n.flat.model === undefined && lastApplied !== DEFAULT_FLAT_MODEL) apply(io.get());
    else if (id !== lastApplied) {
      lastApplied = id;
      io.save(id);
    }
  });
  return {
    current: () => parseFlatModel(state.get().flat.model),
    choose(id) {
      const v = parseFlatModel(id);
      io.save(v);
      apply(v);
    },
    setVisit(id) {
      apply(parseFlatModel(id));
    },
    refresh() {
      apply(io.get());
    },
  };
}

let active: FlatModelBinding | null = null;
export const setActiveFlatModel = (b: FlatModelBinding | null): void => {
  active = b;
};
export const activeFlatModel = (): FlatModelBinding | null => active;
