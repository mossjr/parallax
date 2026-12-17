import type { AudioManager } from "../app/audio";
import { SESSION_ARTIST, SESSION_ALBUM } from "../app/mediaSession";
import { startSound } from "../app/soundStart";
import { el } from "./dom";
import { icon } from "./icons";
import { isTyping, mountMuteButton, type MuteButton } from "./muteButton";

// The mute bead, grown into a small media player (design: Kyle's round 3). The bead still mutes with one click. A small chevron on the bead (and hover or
// keyboard focus on a desktop) opens the player: previous, play/pause, next, shuffle, mute, a music volume slider, the track and its credit, a seekable
// progress bar and the list of tracks. Esc or a click elsewhere closes it. It never starts sound by itself: the first sound is always the person's own press.

export interface PlayerOptions {
  saveMuted(muted: boolean): void;
  saveMusic(v01: number): void;
  saveShuffle(on: boolean): void;
  /** The credit link under the track title opens the Credits sheet. */
  openCredits(): void;
  /** Hover opens the player on a desktop. Tests turn it off. Default: when the device has a hover-capable fine pointer. */
  hoverOpens?: boolean;
}

export interface Player {
  readonly root: HTMLElement;
  readonly bead: HTMLButtonElement;
  readonly panel: HTMLElement;
  readonly chevron: HTMLButtonElement;
  isOpen(): boolean;
  open(): void;
  close(): void;
  /** What a play press does: unmute if muted, start the sound if it never started, then play. */
  play(): Promise<void>;
  pause(): void;
  next(): Promise<void>;
  prev(): Promise<void>;
  dispose(): void;
}

export const fmtTime = (s: number): string => {
  const t = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

const HOVER_IN_MS = 280;
const HOVER_OUT_MS = 480;

/** Keyboard focus (not a mouse click's focus). A browser that cannot answer counts as keyboard focus. */
function focusVisible(t: HTMLElement): boolean {
  try {
    return t.matches(":focus-visible");
  } catch {
    return true;
  }
}

export function mountPlayer(host: HTMLElement, audio: AudioManager, o: PlayerOptions): Player {
  const root = el("div", { class: "player", "data-open": "false" });
  host.append(root);
  const bead: MuteButton = mountMuteButton(root, audio, o.saveMuted);

  const panelId = "player-panel";
  const chevron = el("button", { class: "player-chev", type: "button", "aria-label": "Open the music player", "aria-expanded": "false", "aria-controls": panelId }, icon("chevronUp", 14));

  // ---- the track
  const title = el("p", { class: "pl-title" });
  const lic = el("button", { class: "pl-lic", type: "button", "aria-label": "CC BY 4.0 licence. Open the credits." }, "CC BY 4.0");
  const sub = el("p", { class: "pl-sub" });
  const subLine = el("div", { class: "pl-subline" }, sub, lic);
  const status = el("span", { class: "sr-only", role: "status", "aria-live": "polite" });

  // ---- progress
  const seek = el("input", { class: "slider pl-seek", type: "range", min: 0, max: 0, step: 1, value: 0, "aria-label": "Position in the track" });
  const tPos = el("span", { class: "pl-time", text: "0:00" });
  const tDur = el("span", { class: "pl-time", text: "0:00" });
  const progress = el("div", { class: "pl-progress" }, tPos, seek, tDur);

  // ---- transport
  const tbtn = (cls: string, label: string, name: string, size: number, extra: Record<string, string> = {}): HTMLButtonElement =>
    el("button", { class: `pl-btn ${cls}`, type: "button", "aria-label": label, ...extra }, icon(name, size));
  const shuffleBtn = tbtn("pl-shuffle", "Shuffle", "shuffle", 20, { "aria-pressed": "true" });
  const prevBtn = tbtn("pl-prev", "Previous track", "skipPrev", 22, { "aria-keyshortcuts": "Shift+P" });
  const playBtn = tbtn("pl-play", "Play", "play", 26, { "aria-keyshortcuts": "K" });
  const nextBtn = tbtn("pl-next", "Next track", "skipNext", 22, { "aria-keyshortcuts": "Shift+N" });
  const listBtn = tbtn("pl-listbtn", "Track list", "list", 20, { "aria-expanded": "false", "aria-controls": "player-list" });
  const transport = el("div", { class: "pl-transport" }, shuffleBtn, prevBtn, playBtn, nextBtn, listBtn);

  // ---- volume
  const muteBtn = el("button", { class: "pl-btn pl-mute", type: "button", "aria-keyshortcuts": "M" });
  const vol = el("input", { class: "slider pl-vol", type: "range", min: 0, max: 100, step: 1, "aria-label": "Music volume" });
  const volOut = el("span", { class: "slider-out pl-volout" });
  const volume = el("div", { class: "pl-volume" }, muteBtn, vol, volOut);

  // ---- list
  const list = el("div", { class: "pl-list", id: "player-list", role: "group", "aria-label": "Tracks", hidden: true });
  const listNote = el("p", { class: "pl-note", text: "Choosing a track turns shuffle off, and the rest follow in order. Press shuffle to go back." });
  const listWrap = el("div", { class: "pl-listwrap", hidden: true }, list, listNote);

  const panel = el(
    "div",
    { class: "player-panel glass", id: panelId, role: "toolbar", "aria-label": "Music player", "aria-orientation": "horizontal", inert: true },
    el("div", { class: "panel-sheen", "aria-hidden": "true" }),
    el("div", { class: "pl-body" }, el("div", { class: "pl-head" }, title, subLine), progress, transport, volume, listWrap, status),
  );
  root.append(chevron, panel);

  // ---- painting
  const setFill = (input: HTMLInputElement): void => {
    const max = Number(input.max) || 1;
    input.style.setProperty("--fill", `${(Number(input.value) / max) * 100}%`);
  };
  let draggingSeek = false;
  let announced = "";

  const paintProgress = (): void => {
    const { pos, dur } = audio.getProgress();
    seek.disabled = dur <= 0;
    seek.max = String(Math.max(1, Math.floor(dur)));
    if (!draggingSeek) seek.value = String(Math.floor(pos));
    setFill(seek);
    tPos.textContent = fmtTime(Number(seek.value));
    tDur.textContent = dur > 0 ? fmtTime(dur) : "–:––";
    seek.setAttribute("aria-valuetext", dur > 0 ? `${fmtTime(Number(seek.value))} of ${fmtTime(dur)}` : "No track playing");
  };

  const paintMute = (muted: boolean): void => {
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.setAttribute("aria-label", "Mute");
    muteBtn.title = muted ? "Unmute (M)" : "Mute (M)";
    muteBtn.classList.toggle("is-muted", muted);
    muteBtn.replaceChildren(icon(muted ? "speakerOff" : "speaker", 20));
  };

  const paintVolume = (): void => {
    const v = Math.round(audio.getVolume("music") * 100);
    if (document.activeElement !== vol) vol.value = String(v);
    setFill(vol);
    volOut.textContent = String(v);
    vol.setAttribute("aria-valuetext", `${v} percent`);
  };

  const paintList = (): void => {
    const tracks = audio.tracks;
    const cur = audio.nowPlaying;
    if (list.childElementCount !== tracks.length) {
      list.replaceChildren(
        ...tracks.map((t) => {
          const b = el("button", { class: "pl-track", type: "button", "data-id": t.id }, el("span", { class: "pl-track-name", text: t.title }), el("span", { class: "pl-track-state" }));
          b.addEventListener("click", () => void listen(() => audio.playTrack(t.id)));
          return b;
        }),
      );
    }
    for (const b of Array.from(list.children) as HTMLElement[]) {
      const on = cur !== null && b.dataset["id"] === cur.id;
      b.classList.toggle("is-current", on);
      if (on) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
      const t = tracks.find((x) => x.id === b.dataset["id"]);
      b.setAttribute("aria-label", t ? `${t.title}${on ? (audio.isPaused ? ", paused" : ", playing") : ""}` : "Track");
      const st = b.querySelector(".pl-track-state");
      if (st) st.textContent = on ? (audio.isPaused ? "Paused" : "Playing") : "";
    }
    list.hidden = tracks.length === 0;
  };

  const paint = (): void => {
    const t = audio.nowPlaying;
    const playing = audio.isPlaying;
    const has = audio.tracks.length > 0;
    title.textContent = t ? t.title : playing ? "Ambient sound" : "Parallax soundtrack";
    sub.textContent = t ? `${SESSION_ALBUM}, ${t.artist || SESSION_ARTIST}` : playing ? "Generated, no soundtrack file" : "Press play to listen";
    lic.hidden = !t;
    if (t) lic.textContent = t.licence;
    playBtn.replaceChildren(icon(playing ? "pause" : "play", 26));
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    prevBtn.disabled = nextBtn.disabled = !has;
    listBtn.disabled = !has;
    shuffleBtn.setAttribute("aria-pressed", String(audio.shuffle));
    shuffleBtn.classList.toggle("is-on", audio.shuffle);
    shuffleBtn.title = audio.shuffle ? "Shuffle is on" : "Shuffle is off. Press to shuffle.";
    const line = t ? `Now playing: ${t.title}` : "";
    if (line && line !== announced) status.textContent = line;
    announced = line;
    paintList();
    paintProgress();
    paintVolume();
    paintMute(audio.isMuted);
  };

  // ---- doing things
  /** A press on the player is the person's gesture: unmute if needed, start the audio context if it never ran, then do the thing. */
  const listen = async (action: () => void): Promise<void> => {
    if (audio.isMuted) {
      audio.setMuted(false);
      o.saveMuted(false);
    }
    const ok = await startSound(audio);
    if (!ok) {
      audio.setMuted(true);
      o.saveMuted(true);
      return;
    }
    action();
  };
  const play = (): Promise<void> => listen(() => (audio.isPaused ? audio.resume() : undefined));
  const pause = (): void => audio.pause();
  const toggle = (): Promise<void> => (audio.isPlaying ? (pause(), Promise.resolve()) : play());
  const next = (): Promise<void> => listen(() => audio.next());
  const prev = (): Promise<void> => listen(() => audio.prev());

  playBtn.addEventListener("click", () => void toggle());
  nextBtn.addEventListener("click", () => void next());
  prevBtn.addEventListener("click", () => void prev());
  shuffleBtn.addEventListener("click", () => audio.setShuffle(!audio.shuffle));
  muteBtn.addEventListener("click", () => bead.toggle());
  lic.addEventListener("click", () => {
    close();
    o.openCredits();
  });
  listBtn.addEventListener("click", () => {
    const show = Boolean(listWrap.hidden);
    listWrap.hidden = !show;
    listBtn.setAttribute("aria-expanded", String(show));
    listBtn.classList.toggle("is-on", show);
    if (show) (list.querySelector<HTMLElement>(".is-current") ?? list.querySelector<HTMLElement>(".pl-track"))?.scrollIntoView?.({ block: "nearest" });
  });
  vol.addEventListener("input", () => audio.setVolume("music", Number(vol.value) / 100));
  vol.addEventListener("change", () => o.saveMusic(audio.getVolume("music")));
  seek.addEventListener("pointerdown", () => (draggingSeek = true));
  seek.addEventListener("input", () => {
    tPos.textContent = fmtTime(Number(seek.value));
    setFill(seek);
  });
  seek.addEventListener("change", () => {
    audio.seek(Number(seek.value));
    draggingSeek = false;
  });
  addEventListener("pointerup", () => (draggingSeek = false));

  // ---- open and close
  let isOpen = false;
  let pinned = false; // opened with the chevron (stays until Esc, a click elsewhere, or the chevron again); otherwise it is a hover or focus peek
  let inTimer: ReturnType<typeof setTimeout> | undefined;
  let outTimer: ReturnType<typeof setTimeout> | undefined;
  let tick: ReturnType<typeof setInterval> | undefined;
  let peekOff = false;

  const setOpen = (v: boolean): void => {
    if (v === isOpen) return;
    isOpen = v;
    root.dataset["open"] = String(v);
    root.classList.toggle("is-open", v);
    chevron.setAttribute("aria-expanded", String(v));
    chevron.setAttribute("aria-label", v ? "Close the music player" : "Open the music player");
    if (v) panel.removeAttribute("inert");
    else panel.setAttribute("inert", "");
    if (v) {
      paint();
      tick = setInterval(() => {
        paintProgress();
        paintVolume();
      }, 250);
    } else {
      clearInterval(tick);
      pinned = false;
    }
  };
  function open(): void {
    setOpen(true);
  }
  function close(): void {
    clearTimeout(inTimer);
    clearTimeout(outTimer);
    setOpen(false);
  }

  chevron.addEventListener("click", (e) => {
    clearTimeout(inTimer);
    clearTimeout(outTimer);
    if (isOpen && pinned) {
      close();
      return;
    }
    pinned = true;
    setOpen(true);
    if (e.detail === 0) (panel.querySelector<HTMLElement>(".pl-play") ?? panel).focus(); // from the keyboard: into the player
  });

  const canHover = o.hoverOpens ?? (typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches);
  if (canHover) {
    root.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "touch") return;
      clearTimeout(outTimer);
      if (!isOpen) inTimer = setTimeout(() => setOpen(true), HOVER_IN_MS);
    });
    root.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "touch") return;
      clearTimeout(inTimer);
      if (isOpen && !pinned && !root.contains(document.activeElement)) outTimer = setTimeout(() => setOpen(false), HOVER_OUT_MS);
    });
  }
  // keyboard focus on the bead or the chevron peeks the player open, like hover; leaving the player with Tab closes the peek
  root.addEventListener("focusin", (e) => {
    const t = e.target as HTMLElement;
    if (!peekOff && (t === bead.button || t === chevron) && focusVisible(t)) setOpen(true);
  });
  root.addEventListener("focusout", (e) => {
    const to = (e as FocusEvent).relatedTarget as Node | null;
    if (isOpen && !pinned && !(to && root.contains(to))) outTimer = setTimeout(() => setOpen(false), 80);
  });

  const onDown = (e: Event): void => {
    if (isOpen && !root.contains(e.target as Node | null)) close();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && isOpen) {
      const had = root.contains(document.activeElement);
      close();
      if (had) {
        peekOff = true; // focus returning to the chevron must not peek the player open again
        chevron.focus();
        peekOff = false;
      }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;
    const k = e.key;
    if (k === "k" || k === "K") {
      e.preventDefault();
      void toggle();
    } else if (e.shiftKey && (k === "N" || k === "n")) {
      e.preventDefault();
      void next();
    } else if (e.shiftKey && (k === "P" || k === "p")) {
      e.preventDefault();
      void prev();
    } else if (k === " " && panel.contains(e.target as Node | null) && !(e.target as HTMLElement).closest("button, a")) {
      e.preventDefault(); // Space on a slider in the player: play or pause (on a button it presses that button, as always)
      void toggle();
    }
  };
  addEventListener("pointerdown", onDown, true);
  addEventListener("keydown", onKey);

  let savedShuffle = audio.shuffle;
  const offs = [
    audio.onTransport(() => {
      paint();
      if (audio.shuffle !== savedShuffle) {
        savedShuffle = audio.shuffle;
        o.saveShuffle(savedShuffle);
      }
    }),
    audio.onMute(paintMute),
    audio.onVolumeChange((bus) => bus === "music" && paintVolume()),
  ];
  paint();

  return {
    root,
    bead: bead.button,
    panel,
    chevron,
    isOpen: () => isOpen,
    open,
    close,
    play,
    pause,
    next,
    prev,
    dispose() {
      clearTimeout(inTimer);
      clearTimeout(outTimer);
      clearInterval(tick);
      removeEventListener("pointerdown", onDown, true);
      removeEventListener("keydown", onKey);
      for (const off of offs) off();
      bead.dispose();
      root.remove();
    },
  };
}
