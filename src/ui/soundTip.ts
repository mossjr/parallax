import { el } from "./dom";

// The first-visit prompt: a small glass bubble beside the mute bead saying "Want to listen to the music?". Shown once per device, about
// 1.5 s after load, only while sound is muted; it goes after about 6 s or on any click or key press, and never returns.

export const TIP_KEY = "parallax:sound-tip:v1";
export const TIP_TEXT = "Want to listen to the music?";
/** The second line: how to reach the player. */
export const TIP_HINT = "Hold for more controls";

type KV = Pick<Storage, "getItem" | "setItem">;

export interface TipOptions {
  isMuted(): boolean;
  storage: KV | null;
  show(text: string): void;
  hide(): void;
  /** Calls back on any click, tap or key press; returns a function that stops listening. */
  onInput(cb: () => void): () => void;
  delayMs?: number;
  showMs?: number;
}

function seen(s: KV | null): boolean {
  try {
    return s?.getItem(TIP_KEY) != null;
  } catch {
    return true; // storage blocked: we cannot remember it was shown, so do not show it at all rather than on every load
  }
}

/** Schedules the prompt. Returns a function that cancels it. The "shown" flag is written when the prompt appears, not when it goes. */
export function startSoundTip(o: TipOptions): () => void {
  if (seen(o.storage) || !o.isMuted()) return () => undefined;
  let shown = false;
  let offInput: () => void = () => undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  const finish = (): void => {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    offInput();
    offInput = () => undefined;
    if (shown) {
      shown = false;
      o.hide();
    }
  };
  const showTimer = setTimeout(() => {
    if (!o.isMuted()) return; // they turned sound on in the first second and a half
    try {
      o.storage?.setItem(TIP_KEY, "1");
    } catch {
      /* ignore */
    }
    shown = true;
    o.show(TIP_TEXT);
    offInput = o.onInput(finish);
    hideTimer = setTimeout(finish, o.showMs ?? 6000);
  }, o.delayMs ?? 1500);
  return finish;
}

/**
 * Puts the bubble on the page. The live region exists (empty) from the start, so a screen reader announces the text when it is filled in.
 * It takes no pointer events and has no close button.
 */
export function mountSoundTip(host: HTMLElement, isMuted: () => boolean): () => void {
  const bubble = el("div", { class: "mute-bubble", role: "status", "aria-live": "polite" });
  host.append(bubble);
  let storage: KV | null = null;
  try {
    storage = localStorage;
  } catch {
    storage = null;
  }
  const events = ["pointerdown", "keydown", "touchstart"] as const;
  const cancel = startSoundTip({
    isMuted,
    storage,
    show: (t) => bubble.replaceChildren(el("span", { class: "mute-bubble-line", text: t }), el("span", { class: "mute-bubble-hint", text: TIP_HINT })),
    hide: () => bubble.replaceChildren(),
    onInput: (cb) => {
      for (const e of events) addEventListener(e, cb, true);
      return () => {
        for (const e of events) removeEventListener(e, cb, true);
      };
    },
  });
  return () => {
    cancel();
    bubble.remove();
  };
}
