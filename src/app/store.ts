import type { Store } from "../contracts/app";

/**
 * Contract store: set() merges shallowly and applies at once; subscribers hear about it once per microtask, with the value
 * from before the first change in that batch. So several set() calls in one tick give one notification.
 */
export function createStore<T extends object>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<(next: Readonly<T>, prev: Readonly<T>) => void>();
  let pendingPrev: T | null = null;
  return {
    get: () => value,
    set(patch) {
      let changed = false;
      for (const k of Object.keys(patch) as Array<keyof T>) if (value[k] !== patch[k]) changed = true;
      if (!changed) return;
      if (pendingPrev === null) {
        pendingPrev = value;
        queueMicrotask(() => {
          const prev = pendingPrev!;
          pendingPrev = null;
          const next = value;
          listeners.forEach((l) => l(next, prev));
        });
      }
      value = { ...value, ...patch };
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}
