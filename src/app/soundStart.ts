import type { AudioApi } from "../contracts/app";

// How sound starts. The mute bead is the only on/off control; Begin and every other button leave sound alone.
//
//  - A first visit is muted, and nothing audio-related is created until the person presses the bead (or M): that press is the browser gesture
//    that lets the audio context run, and the track for the screen they are on fades in.
//  - A visitor who left sound on sees the bead "on" from the first frame, but browsers refuse sound until the page has been interacted with,
//    so the music starts on their first click, tap or key press anywhere (Begin counts). If the context cannot start, the bead shows muted.

/** A fresh read of the state (the compiler would otherwise remember the earlier check). */
const stateOf = (a: AudioApi): AudioApi["state"] => a.state;

/**
 * Starts the audio context and the music for the current screen. Call it inside the gesture (before any await): the context is made and
 * resumed synchronously. Returns true if sound is running afterwards. Does nothing, and does not restart the track, if it already runs.
 */
export async function startSound(audio: AudioApi): Promise<boolean> {
  if (audio.state === "running") return true;
  try {
    await audio.unlock();
  } catch {
    return false;
  }
  return stateOf(audio) === "running"; // read again: unlock() has changed it
}

/** The part of a window the first-gesture listener needs, so it can be tested without a browser. */
export interface GestureTarget {
  addEventListener(type: string, cb: (e: Event) => void, opts?: boolean | AddEventListenerOptions): void;
  removeEventListener(type: string, cb: (e: Event) => void, opts?: boolean | EventListenerOptions): void;
}

const GESTURES = ["click", "keydown", "touchend"] as const;

/**
 * For a returning visitor whose sound was on: begins the music at their first click, tap or key press anywhere. `ignore` lets the bead and
 * the M key (which already do their own starting or muting) pass. If the context cannot start, the bead flips to muted for this visit only
 * (not saved), so the next visit tries again. Returns a function that disarms it.
 */
export function armFirstGesture(audio: AudioApi, target: GestureTarget, ignore: (e: Event) => boolean = () => false): () => void {
  if (audio.isMuted) return () => undefined;
  let armed = true;
  const stop = (): void => {
    if (!armed) return;
    armed = false;
    for (const g of GESTURES) target.removeEventListener(g, fire, true);
  };
  function fire(e: Event): void {
    if (ignore(e)) return;
    if (audio.isMuted) return; // muted again before any gesture: the bead starts it if they ever turn it on
    stop();
    void startSound(audio).then((ok) => {
      if (!ok && !audio.isMuted) audio.setMuted(true);
    });
  }
  for (const g of GESTURES) target.addEventListener(g, fire, true);
  return stop;
}
