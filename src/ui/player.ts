import type { AudioManager } from "../app/audio";
import { SESSION_ARTIST, SESSION_ALBUM } from "../app/mediaSession";
import { startSound } from "../app/soundStart";
import { el } from "./dom";
import { icon } from "./icons";
import { isTyping, mountMuteButton, type MuteButton } from "./muteButton";

// The mute bead, grown into a small media player (design: Kyle's round 3). A short press on the bead still mutes. A long press (500 ms, mouse or touch, with a ring
// that fills as you hold), Shift+Enter, the ContextMenu key or a right-click opens the player; so does hovering the bead, or tabbing onto it, on a desktop: previous,
// play/pause, next, shuffle, mute, a music volume slider, the track and its credit, a seekable progress bar and the list of tracks. Esc or a press elsewhere closes it.
// It never starts sound by itself: the first sound is always the person's own press.

export interface PlayerOptions {
  saveMuted(muted: boolean): void;
  saveMusic(v01: number): void;
  saveShuffle(on: boolean): void;
  /** Hover opens the player on a desktop. Tests turn it off. Default: when the device has a hover-capable fine pointer. */
  hoverOpens?: boolean;
}

export interface Player {
  readonly root: HTMLElement;
  readonly bead: HTMLButtonElement;
  readonly panel: HTMLElement;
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
/** A press on the bead held this long opens the player instead of muting. */
export const LONG_PRESS_MS = 500;
/** The licence text the "CC BY 4.0" link under the track goes to. */
export const CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/";
/** A finger or mouse that moves further than this during the press is a drag, not a press. */
const HOLD_SLOP_PX = 10;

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

  // ---- the track
  const title = el("p", { class: "pl-title" });
  const lic = el("a", { class: "pl-lic", href: CC_BY_URL, target: "_blank", rel: "noopener noreferrer", "aria-label": "CC BY 4.0 licence (opens in a new tab)" }, "CC BY 4.0");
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
  const ring = el("span", { class: "player-ring", "aria-hidden": "true" });
  {
    // a thin ring that fills around the bead while it is held (500 ms), so the long press can be learned
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 52 52");
    const c = document.createElementNS(NS, "circle");
    for (const [k, v] of [["cx", "26"], ["cy", "26"], ["r", "25"], ["transform", "rotate(-90 26 26)"]] as const) c.setAttribute(k, v);
    svg.append(c);
    ring.append(svg);
  }
  root.append(ring, panel);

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
    sub.textContent = t ? `${SESSION_ALBUM}, ${t.artist || SESSION_ARTIST}` : playing ? "Generated, no soundtrack file" : `Music by ${SESSION_ARTIST}. Press play`;
    lic.hidden = playing && !t; // the licence link is there before the first play too: all the music is CC BY 4.0
    lic.textContent = t ? t.licence : "CC BY 4.0";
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
  lic.addEventListener("click", () => close()); // the link opens in a new tab; the player does not stay open over this one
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
  let pinned = false; // opened by a long press (or Shift+Enter, the ContextMenu key, a right-click): stays until Esc, a press elsewhere, or another long press; otherwise it is a hover or focus peek
  let inTimer: ReturnType<typeof setTimeout> | undefined;
  let outTimer: ReturnType<typeof setTimeout> | undefined;
  let tick: ReturnType<typeof setInterval> | undefined;
  let peekOff = false;

  const setOpen = (v: boolean): void => {
    if (v === isOpen) return;
    isOpen = v;
    root.dataset["open"] = String(v);
    root.classList.toggle("is-open", v);
    bead.button.setAttribute("aria-expanded", String(v));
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
  /** The deliberate way in: a long press, Shift+Enter, the ContextMenu key or a right-click. Opens and pins; on a pinned player it closes again. */
  const toggleFromBead = (fromKeyboard: boolean): void => {
    clearTimeout(inTimer);
    clearTimeout(outTimer);
    if (isOpen && pinned) {
      close();
      return;
    }
    pinned = true;
    setOpen(true);
    if (fromKeyboard) (panel.querySelector<HTMLElement>(".pl-play") ?? panel).focus(); // from the keyboard: into the player
  };

  // ---- the long press on the bead. A short press is the bead's own click (mute); a press held for LONG_PRESS_MS opens the player and then does NOT mute on release.
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let holdFrom: { x: number; y: number } | null = null;
  let longFired = false;
  let eatClick = false;
  let keyOpenAt = -1000;
  const endHold = (): void => {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    holdFrom = null;
    root.classList.remove("is-holding");
  };
  let holdStart = 0;
  const fireLong = (): void => {
    longFired = true;
    endHold();
    toggleFromBead(false);
  };
  bead.button.addEventListener("pointerdown", (e) => {
    endHold();
    longFired = false;
    if (e.button !== 0 || !e.isPrimary) return;
    holdFrom = { x: e.clientX, y: e.clientY };
    holdStart = e.timeStamp;
    root.classList.add("is-holding"); // the ring fills over LONG_PRESS_MS
    holdTimer = setTimeout(fireLong, LONG_PRESS_MS);
  });
  bead.button.addEventListener("pointermove", (e) => {
    if (holdFrom && Math.hypot(e.clientX - holdFrom.x, e.clientY - holdFrom.y) > HOLD_SLOP_PX) endHold(); // a drag off the bead is not a press
  });
  bead.button.addEventListener("pointerup", (e) => {
    // The page's own timestamps decide, not only the timer: under load the 500 ms timer can run a frame after the release, and a hold of 500 ms or more is a long press either way.
    if (holdTimer !== undefined && !longFired && e.timeStamp - holdStart >= LONG_PRESS_MS) fireLong();
    endHold();
    if (longFired) {
      eatClick = true; // the click that follows this release must not flip the mute
      setTimeout(() => (eatClick = false), 400);
    }
  });
  for (const t of ["pointercancel", "pointerleave"] as const) bead.button.addEventListener(t, () => endHold());
  // capture phase on the wrapper, so this runs before the bead's own click handler
  root.addEventListener(
    "click",
    (e) => {
      if (eatClick && bead.button.contains(e.target as Node | null)) {
        eatClick = false;
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  bead.button.addEventListener("contextmenu", (e) => {
    e.preventDefault(); // right-click, the ContextMenu key, and a phone's own long-press menu: never the browser's menu over our bead
    if (longFired || Date.now() - keyOpenAt < 400) return; // our long press (or the key) has just opened it: do not toggle it back
    toggleFromBead(false);
  });
  bead.button.addEventListener("keydown", (e) => {
    const shiftEnter = e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
    const menuKey = e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey);
    if (shiftEnter || menuKey) {
      e.preventDefault(); // plain Enter and Space still press the bead (mute)
      keyOpenAt = Date.now();
      toggleFromBead(true);
    }
  });
  bead.button.setAttribute("aria-haspopup", "true");
  bead.button.setAttribute("aria-controls", panelId);
  bead.button.setAttribute("aria-expanded", "false");
  bead.button.setAttribute("aria-keyshortcuts", "M Shift+Enter");
  const describeBead = (muted: boolean): void => {
    const t = `Click to ${muted ? "unmute" : "mute"}, hold for music controls`;
    bead.button.title = `${t} (M)`;
    bead.button.setAttribute("aria-description", t);
  };

  /** Focus that came from the keyboard keeps a peek open when the pointer leaves; focus left by a mouse click does not. */
  const keyboardInside = (): boolean => {
    const a = document.activeElement as HTMLElement | null;
    return a !== null && root.contains(a) && focusVisible(a);
  };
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
      if (isOpen && !pinned && !keyboardInside()) outTimer = setTimeout(() => setOpen(false), HOVER_OUT_MS);
    });
  }
  // keyboard focus on the bead peeks the player open, like hover; leaving the player with Tab closes the peek
  root.addEventListener("focusin", (e) => {
    const t = e.target as HTMLElement;
    if (!peekOff && t === bead.button && focusVisible(t)) setOpen(true);
  });
  root.addEventListener("focusout", (e) => {
    const to = (e as FocusEvent).relatedTarget as Node | null;
    if (isOpen && !pinned && !(to && root.contains(to))) outTimer = setTimeout(() => setOpen(false), 80);
  });

  const onDown = (e: Event): void => {
    if (isOpen && (!root.contains(e.target as Node | null) || e.target === root)) close(); // e.target === root is the phone's dim area behind the sheet
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && isOpen) {
      const had = root.contains(document.activeElement);
      close();
      if (had) {
        peekOff = true; // focus returning to the bead must not peek the player open again
        bead.button.focus();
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
    audio.onMute(describeBead), // after the bead's own handler, so this wording is the one that stays
    audio.onVolumeChange((bus) => bus === "music" && paintVolume()),
  ];
  describeBead(audio.isMuted);
  paint();

  return {
    root,
    bead: bead.button,
    panel,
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
