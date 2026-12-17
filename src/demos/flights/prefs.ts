// What the flight player remembers between visits: whether it is folded into its bead. One small key of its own, so the Settings store and its Reset are untouched.
const KEY = "parallax:flights:v1";

export interface FlightPrefs {
  /** The player is folded into the plane bead (bottom left, next to the mute bead). */
  playerCollapsed: boolean;
}
export const DEFAULT_PREFS: Readonly<FlightPrefs> = Object.freeze({ playerCollapsed: false });

export function parsePrefs(raw: string | null): FlightPrefs {
  if (!raw) return { ...DEFAULT_PREFS };
  try {
    const o = JSON.parse(raw) as unknown;
    if (typeof o !== "object" || o === null) return { ...DEFAULT_PREFS };
    const c = (o as Record<string, unknown>)["playerCollapsed"];
    return { playerCollapsed: typeof c === "boolean" ? c : DEFAULT_PREFS.playerCollapsed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function loadPrefs(): FlightPrefs {
  try {
    return parsePrefs(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_PREFS }; // storage blocked: the player simply starts open each time
  }
}

export function savePrefs(p: FlightPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ playerCollapsed: p.playerCollapsed }));
  } catch {
    /* private mode or full: not worth a message */
  }
}
