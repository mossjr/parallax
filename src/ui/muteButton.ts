import type { AudioApi } from "../contracts/app";
import { startSound } from "../app/soundStart";
import { el } from "./dom";
import { icon } from "./icons";

export interface MuteButton {
  readonly button: HTMLButtonElement;
  /** The same thing a click on the bead does: mute, or unmute and start the sound. */
  toggle(): void;
  dispose(): void;
}

/** True when a key press belongs to something the person is typing into. */
export function isTyping(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  if (t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return true;
  if (t instanceof HTMLInputElement) return !["range", "checkbox", "radio", "button", "submit"].includes(t.type);
  return false;
}

/**
 * The global mute, and the ONLY on/off control for sound: one glass bead, bottom left, on every screen. Mounted once on the page body, so it survives screen and demo changes.
 * It toggles the master mute only; the music and sound-effect sliders keep their values. M does the same from anywhere that is not a text field.
 */
export function mountMuteButton(host: HTMLElement, audio: AudioApi, save: (muted: boolean) => void): MuteButton {
  const button = el("button", {
    class: "bead mute-bead",
    type: "button",
    id: "mute-toggle",
    title: "Mute (M)",
    "aria-label": "Mute",
    "aria-keyshortcuts": "M",
  });
  const paint = (muted: boolean): void => {
    button.setAttribute("aria-pressed", String(muted));
    button.classList.toggle("is-muted", muted);
    button.title = muted ? "Unmute (M)" : "Mute (M)";
    button.replaceChildren(icon(muted ? "speakerOff" : "speaker", 20));
  };
  const toggle = (): void => {
    const next = !audio.isMuted;
    audio.setMuted(next);
    save(next);
    if (next) return;
    // Unmuting is the browser gesture: start the audio (the track for this screen fades in), or fall back to muted if the browser refuses.
    void startSound(audio).then((ok) => {
      if (ok) audio.sfx("toggle"); // a small confirmation when sound comes back; nothing when it goes
      else {
        audio.setMuted(true);
        save(true);
      }
    });
  };
  button.addEventListener("click", toggle);
  const onKey = (e: KeyboardEvent): void => {
    if ((e.key !== "m" && e.key !== "M") || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;
    e.preventDefault();
    toggle();
  };
  addEventListener("keydown", onKey);
  const off = audio.onMute(paint);
  paint(audio.isMuted);
  host.append(button);
  return {
    button,
    toggle,
    dispose() {
      removeEventListener("keydown", onKey);
      off();
      button.remove();
    },
  };
}
