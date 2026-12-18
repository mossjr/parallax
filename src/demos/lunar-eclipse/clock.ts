import { el, nextId } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { utcClock, type Chip } from "./model";

// The eclipse's clock bar: play and pause, a scrubber over the eclipse (30 minutes before P1 to 30 minutes after P4), the speed, and the contact chips.
// A chip's label is the contact's name and NASA's published time (UT); a click moves the clock to OUR computed time for that contact, so the stage the picture
// shows is the stage the chip names. The difference between the two is in the chip's title and in the contact table.

export const SPEEDS: readonly number[] = [60, 300, 900, 3600];
export const SPEED_LABELS: Record<number, string> = { 60: "1 min/s", 300: "5 min/s", 900: "15 min/s", 3600: "1 h/s" };

export interface ClockDeps {
  onPlay(): void;
  onScrub(frac: number): void;
  onSpeed(secPerSec: number): void;
  onChip(c: Chip): void;
}

export interface ClockView {
  readonly root: HTMLElement;
  setChips(chips: readonly Chip[]): void;
  /** Called every frame; writes only what changed. */
  update(p: { epochMs: number; fromMs: number; toMs: number; playing: boolean; rate: number; stageText: string; activeChip: string | null }): void;
  setNote(text: string): void;
}

export function clockBar(d: ClockDeps): ClockView {
  const play = el("button", { class: "btn btn-primary ec-play", type: "button", "aria-label": "Play the eclipse" }) as HTMLButtonElement;
  const playIcon = el("span", { class: "ec-play-icon", "aria-hidden": "true" }, icon("play", 16));
  const playLabel = el("span", { class: "ec-play-label", text: "Play" });
  play.append(playIcon, playLabel);
  const scrubId = nextId("ec-scrub");
  const scrub = el("input", { class: "slider ec-scrub", id: scrubId, type: "range", min: "0", max: "1000", step: "1", value: "0", "aria-label": "Eclipse clock" }) as HTMLInputElement;
  const now = el("span", { class: "ec-now", "aria-live": "off" });
  const stage = el("strong", { class: "ec-stage-now", "aria-live": "polite" });
  const speed = el("div", { class: "ec-speed", role: "group", "aria-label": "Playback speed" });
  const speedBtns = SPEEDS.map((s) => {
    const b = el("button", { class: "ec-speed-btn", type: "button", "aria-pressed": "false", text: SPEED_LABELS[s] ?? `${s}x` }) as HTMLButtonElement;
    b.addEventListener("click", () => d.onSpeed(s));
    speed.append(b);
    return b;
  });
  const chipsRow = el("div", { class: "ec-chips", role: "group", "aria-label": "Jump to a contact" });
  const note = el("p", { class: "ec-note", hidden: true });
  const root = el("section", { class: "ec-clock glass", "aria-label": "Eclipse clock" }, el("div", { class: "ec-clock-row" }, play, scrub), el("div", { class: "ec-clock-meta" }, now, stage, speed), chipsRow, note);
  play.addEventListener("click", () => d.onPlay());
  scrub.addEventListener("input", () => d.onScrub(Number(scrub.value) / 1000));
  const chipBtns = new Map<string, HTMLButtonElement>();
  const last: Record<string, string> = {};
  const set = (k: string, node: HTMLElement, text: string): void => {
    if (last[k] !== text) {
      last[k] = text;
      node.textContent = text;
    }
  };
  return {
    root,
    setChips(chips) {
      chipsRow.replaceChildren();
      chipBtns.clear();
      for (const c of chips) {
        const diff = c.nasaMs !== null && c.computedMs !== null ? Math.round((c.computedMs - c.nasaMs) / 1000) : null;
        const b = el("button", { class: "ec-chip", type: "button", "data-chip": c.key, "aria-pressed": "false" }) as HTMLButtonElement;
        b.append(el("span", { class: "ec-chip-code", text: c.key === "Greatest" ? "Max" : c.key }), el("span", { class: "ec-chip-time", text: c.nasaMs !== null ? utcClock(c.nasaMs) : "n/a" }));
        b.setAttribute("aria-label", `${c.name}, NASA ${c.nasaMs !== null ? utcClock(c.nasaMs) : "none"} UT. Go to it.`);
        b.title = `${c.name}\nNASA (published): ${c.nasaMs !== null ? utcClock(c.nasaMs) : "none"} UT\nOurs (computed): ${c.computedMs !== null ? utcClock(c.computedMs) : "none"} UT${diff !== null ? ` (${diff >= 0 ? "+" : "\u2212"}${Math.abs(diff)} s)` : ""}`;
        b.disabled = c.computedMs === null;
        b.addEventListener("click", () => d.onChip(c));
        chipsRow.append(b);
        chipBtns.set(c.key, b);
      }
    },
    update(p) {
      const span = Math.max(1, p.toMs - p.fromMs);
      const v = String(Math.round(Math.min(1, Math.max(0, (p.epochMs - p.fromMs) / span)) * 1000));
      if (scrub.value !== v && document.activeElement !== scrub) scrub.value = v;
      set("now", now, `${utcClock(p.epochMs)} UT`);
      set("stage", stage, p.stageText);
      if (last["play"] !== String(p.playing)) {
        last["play"] = String(p.playing);
        play.setAttribute("aria-label", p.playing ? "Pause the eclipse" : "Play the eclipse");
        playIcon.replaceChildren(icon(p.playing ? "pause" : "play", 16));
      }
      set("playlabel", playLabel, p.playing ? "Pause" : "Play");
      speedBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(SPEEDS[i] === p.rate)));
      for (const [k, b] of chipBtns) b.setAttribute("aria-pressed", String(k === p.activeChip));
    },
    setNote(text) {
      note.hidden = !text;
      note.textContent = text;
    },
  };
}
