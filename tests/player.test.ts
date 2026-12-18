// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioManager } from "../src/app/audio";
import { bindMediaSession, SESSION_ALBUM, SESSION_ARTIST, type SessionHost } from "../src/app/mediaSession";
import { LONG_PRESS_MS, fmtTime, mountPlayer, type Player, type PlayerOptions } from "../src/ui/player";
import { FakeAudio, FakeContext, TRACKS, elements } from "./fake-audio";

// The mini player (the mute bead grown): what it shows, what each control does, how it opens and closes, the keys, and the Media Session.
// No sound: the audio element and context are stand-ins, and the master is left however the test puts it.

let audio: AudioManager;
let player: Player;
let opts: { saveMuted: ReturnType<typeof vi.fn>; saveMusic: ReturnType<typeof vi.fn>; saveShuffle: ReturnType<typeof vi.fn> };

const flush = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(20);
};
const q = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
const click = (el: Element): void => {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
};
const key = (k: string, init: KeyboardEventInit = {}, target: EventTarget = document.body): KeyboardEvent => {
  const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
};
const pointer = (type: string, target: Element, pointerType = "mouse"): void => {
  const e = new Event(type, { bubbles: type !== "pointerenter" && type !== "pointerleave" });
  Object.defineProperty(e, "pointerType", { value: pointerType });
  target.dispatchEvent(e);
};

function mount(over: Partial<PlayerOptions> = {}): void {
  document.body.innerHTML = "";
  audio = new AudioManager();
  audio.setMuted(true); // a first visit
  opts = { saveMuted: vi.fn(), saveMusic: vi.fn(), saveShuffle: vi.fn() };
  player = mountPlayer(document.body, audio, { ...opts, hoverOpens: false, ...over } as PlayerOptions);
}

beforeEach(() => {
  vi.useFakeTimers();
  elements.length = 0;
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: true, json: () => Promise.resolve({ version: 1, tracks: TRACKS }) }));
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeContext;
});
afterEach(() => {
  player?.dispose();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const press = (type: string, target: Element, init: { pointerType?: string; x?: number; y?: number; button?: number } = {}): void => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(e, { pointerType: { value: init.pointerType ?? "mouse" }, button: { value: init.button ?? 0 }, isPrimary: { value: true }, clientX: { value: init.x ?? 0 }, clientY: { value: init.y ?? 0 }, timeStamp: { value: performance.now() } });
  target.dispatchEvent(e);
};
/** A press on the bead that is held for `ms`, then released (and the click a browser sends after a release). */
const hold = (ms: number, pointerType = "mouse", clickAfter = true): void => {
  const bead = q("#mute-toggle");
  press("pointerdown", bead, { pointerType });
  vi.advanceTimersByTime(ms);
  press("pointerup", bead, { pointerType });
  if (clickAfter) click(bead);
};
const longPress = (): void => hold(LONG_PRESS_MS);

describe("the bead: a short press mutes, a long press opens", () => {
  beforeEach(() => mount());
  it("the bead is still the mute button, with its id, and it starts closed and described", () => {
    const bead = q<HTMLButtonElement>("#mute-toggle");
    expect(bead.getAttribute("aria-label")).toBe("Mute");
    expect(bead.getAttribute("aria-pressed")).toBe("true"); // first visit: muted
    expect(bead.getAttribute("aria-expanded")).toBe("false");
    expect(bead.getAttribute("aria-controls")).toBe("player-panel");
    expect(bead.getAttribute("aria-keyshortcuts")).toBe("M Shift+Enter");
    expect(document.querySelector(".player-chev")).toBeNull(); // the chevron is gone
    expect(player.isOpen()).toBe(false);
    expect(q("#player-panel").hasAttribute("inert")).toBe(true); // out of the tab order while closed
  });
  it("says how to use it: click to mute (or unmute), hold for music controls", async () => {
    const bead = q<HTMLButtonElement>("#mute-toggle");
    expect(bead.title).toBe("Click to unmute, hold for music controls (M)"); // a first visit is muted
    expect(bead.getAttribute("aria-description")).toBe("Click to unmute, hold for music controls");
    audio.setMuted(false);
    expect(bead.title).toBe("Click to mute, hold for music controls (M)");
    expect(bead.getAttribute("aria-description")).toBe("Click to mute, hold for music controls");
  });
  it("a short press (mouse) only mutes or unmutes: it never opens the player, and the ring does not stay", async () => {
    hold(200);
    await flush();
    expect(audio.isMuted).toBe(false); // first visit is muted, so this unmuted it (and started the sound)
    expect(opts.saveMuted).toHaveBeenLastCalledWith(false);
    expect(player.isOpen()).toBe(false);
    expect(q(".player").classList.contains("is-holding")).toBe(false);
    hold(120);
    expect(audio.isMuted).toBe(true);
    expect(opts.saveMuted).toHaveBeenLastCalledWith(true);
    expect(player.isOpen()).toBe(false);
  });
  it("a short press with touch is the same", async () => {
    hold(250, "touch");
    await flush();
    expect(audio.isMuted).toBe(false);
    expect(player.isOpen()).toBe(false);
  });
  it("a long press (mouse) opens the player and does NOT flip the mute, even though the release sends a click", () => {
    longPress();
    expect(player.isOpen()).toBe(true);
    expect(audio.isMuted).toBe(true); // unchanged
    expect(opts.saveMuted).not.toHaveBeenCalled();
    expect(q("#mute-toggle").getAttribute("aria-expanded")).toBe("true");
  });
  it("a long press with touch does the same", () => {
    hold(LONG_PRESS_MS, "touch");
    expect(player.isOpen()).toBe(true);
    expect(audio.isMuted).toBe(true);
    expect(opts.saveMuted).not.toHaveBeenCalled();
  });
  it("the threshold is 500 ms: 480 ms is still a short press, 500 ms is long", async () => {
    expect(LONG_PRESS_MS).toBe(500);
    hold(LONG_PRESS_MS - 20);
    await flush();
    expect(player.isOpen()).toBe(false);
    expect(audio.isMuted).toBe(false);
    audio.setMuted(true);
    hold(LONG_PRESS_MS);
    expect(player.isOpen()).toBe(true);
  });
  it("a release that reaches the page late still counts by the page's own timestamps: held 500 ms or more by timestamp, with the timer not yet run, opens and does not mute (PL-1)", async () => {
    const bead = q("#mute-toggle");
    const down = performance.now();
    press("pointerdown", bead);
    // the 500 ms timer has not run (a busy frame); the release carries a timestamp 518 ms after the press
    const up = new Event("pointerup", { bubbles: true, cancelable: true });
    Object.defineProperties(up, { pointerType: { value: "mouse" }, button: { value: 0 }, isPrimary: { value: true }, clientX: { value: 0 }, clientY: { value: 0 }, timeStamp: { value: down + 518 } });
    bead.dispatchEvent(up);
    click(bead);
    await flush();
    expect(player.isOpen()).toBe(true);
    expect(audio.isMuted).toBe(true); // unchanged
    expect(opts.saveMuted).not.toHaveBeenCalled();
  });
  it("and by timestamp 495 ms is still a short press", async () => {
    const bead = q("#mute-toggle");
    const down = performance.now();
    press("pointerdown", bead);
    const up = new Event("pointerup", { bubbles: true, cancelable: true });
    Object.defineProperties(up, { pointerType: { value: "mouse" }, button: { value: 0 }, isPrimary: { value: true }, clientX: { value: 0 }, clientY: { value: 0 }, timeStamp: { value: down + 495 } });
    bead.dispatchEvent(up);
    click(bead);
    await flush();
    expect(player.isOpen()).toBe(false);
    expect(audio.isMuted).toBe(false);
  });
  it("the ring fills while the bead is held, and goes when it is released or the press is dragged away", () => {
    const bead = q("#mute-toggle");
    press("pointerdown", bead);
    expect(q(".player").classList.contains("is-holding")).toBe(true);
    expect(document.querySelector(".player-ring circle")).not.toBeNull();
    vi.advanceTimersByTime(300);
    press("pointerup", bead);
    expect(q(".player").classList.contains("is-holding")).toBe(false);
    press("pointerdown", bead, { x: 10, y: 10 });
    press("pointermove", bead, { x: 40, y: 10 }); // dragged 30 px: not a press
    expect(q(".player").classList.contains("is-holding")).toBe(false);
    vi.advanceTimersByTime(700);
    expect(player.isOpen()).toBe(false);
  });
  it("a small wobble of the finger (under 10 px) is still a press", () => {
    const bead = q("#mute-toggle");
    press("pointerdown", bead, { pointerType: "touch", x: 10, y: 10 });
    press("pointermove", bead, { pointerType: "touch", x: 14, y: 13 });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(player.isOpen()).toBe(true);
  });
  it("leaving the bead, or the browser cancelling the touch, cancels the press", () => {
    const bead = q("#mute-toggle");
    press("pointerdown", bead);
    press("pointerleave", bead);
    vi.advanceTimersByTime(700);
    expect(player.isOpen()).toBe(false);
    press("pointerdown", bead, { pointerType: "touch" });
    press("pointercancel", bead, { pointerType: "touch" });
    vi.advanceTimersByTime(700);
    expect(player.isOpen()).toBe(false);
  });
  it("only the primary button counts: a right-button press does not start the hold", () => {
    press("pointerdown", q("#mute-toggle"), { button: 2 });
    vi.advanceTimersByTime(700);
    expect(player.isOpen()).toBe(false);
  });
  it("a long press on an open (pinned) player closes it; the next short press mutes again as usual", async () => {
    longPress();
    expect(player.isOpen()).toBe(true);
    longPress();
    expect(player.isOpen()).toBe(false);
    hold(100);
    await flush();
    expect(audio.isMuted).toBe(false);
  });
  it("the click that follows a long press is eaten even when it lands on the icon inside the bead, as a real click does", () => {
    const bead = q("#mute-toggle");
    press("pointerdown", bead);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    press("pointerup", bead);
    click(bead.querySelector("svg")!);
    expect(audio.isMuted).toBe(true);
    expect(opts.saveMuted).not.toHaveBeenCalled();
  });
  it("the click that follows a long press is eaten once and not later", async () => {
    longPress();
    vi.advanceTimersByTime(1000); // well past the click that never came
    click(q("#mute-toggle")); // a later keyboard-style click
    await flush();
    expect(audio.isMuted).toBe(false);
  });
});

describe("the keyboard and the context menu", () => {
  beforeEach(() => mount());
  it("Enter and Space on the bead press it: they mute", async () => {
    const bead = q("#mute-toggle");
    const e = key("Enter", {}, bead);
    expect(e.defaultPrevented).toBe(false); // left to the button, which sends a click
    click(bead);
    await flush();
    expect(audio.isMuted).toBe(false);
    expect(player.isOpen()).toBe(false);
  });
  it("Shift+Enter opens the player (and not a mute), with focus inside it", () => {
    const e = key("Enter", { shiftKey: true }, q("#mute-toggle"));
    expect(e.defaultPrevented).toBe(true); // so the button does not also click
    expect(player.isOpen()).toBe(true);
    expect(audio.isMuted).toBe(true);
    expect(document.activeElement).toBe(q(".pl-play"));
  });
  it("the ContextMenu key and Shift+F10 open it too, and the browser's own menu is suppressed", () => {
    const e = key("ContextMenu", {}, q("#mute-toggle"));
    expect(e.defaultPrevented).toBe(true);
    expect(player.isOpen()).toBe(true);
    // the contextmenu event some browsers send right after must not toggle it shut again
    const ctx = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    q("#mute-toggle").dispatchEvent(ctx);
    expect(ctx.defaultPrevented).toBe(true);
    expect(player.isOpen()).toBe(true);
    key("Escape");
    key("F10", { shiftKey: true }, q("#mute-toggle"));
    expect(player.isOpen()).toBe(true);
  });
  it("a right-click opens it (and does not mute); a second right-click closes it", () => {
    const open = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
    q("#mute-toggle").dispatchEvent(open);
    expect(open.defaultPrevented).toBe(true);
    expect(player.isOpen()).toBe(true);
    expect(audio.isMuted).toBe(true);
    vi.advanceTimersByTime(1000);
    q("#mute-toggle").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    expect(player.isOpen()).toBe(false);
  });
  it("the phone's own long-press menu (contextmenu after our long press) does not toggle the player back", () => {
    const bead = q("#mute-toggle");
    press("pointerdown", bead, { pointerType: "touch" });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(player.isOpen()).toBe(true);
    const ctx = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    bead.dispatchEvent(ctx);
    expect(ctx.defaultPrevented).toBe(true);
    expect(player.isOpen()).toBe(true);
  });
  it("Esc closes it, and puts focus back on the bead if it was inside", () => {
    key("Enter", { shiftKey: true }, q("#mute-toggle"));
    expect(document.activeElement).toBe(q(".pl-play"));
    key("Escape");
    expect(player.isOpen()).toBe(false);
    expect(document.activeElement).toBe(q("#mute-toggle"));
  });
  it("a press outside closes it; a press inside does not", () => {
    longPress();
    pointer("pointerdown", q(".pl-title"));
    expect(player.isOpen()).toBe(true);
    pointer("pointerdown", document.body);
    expect(player.isOpen()).toBe(false);
  });
  it("a press on the player's own wrapper (the dim area behind the phone sheet) closes it", () => {
    longPress();
    pointer("pointerdown", q(".player"));
    expect(player.isOpen()).toBe(false);
  });
});

describe("hover and focus peek (desktop)", () => {
  beforeEach(() => mount({ hoverOpens: true }));
  it("hovering the bead opens the player after a short pause, and leaving closes it", () => {
    pointer("pointerenter", q(".player"));
    vi.advanceTimersByTime(100);
    expect(player.isOpen()).toBe(false); // not on a flick of the mouse
    vi.advanceTimersByTime(300);
    expect(player.isOpen()).toBe(true);
    pointer("pointerleave", q(".player"));
    vi.advanceTimersByTime(700);
    expect(player.isOpen()).toBe(false);
  });
  it("a player opened by a long press stays open when the pointer leaves", () => {
    longPress();
    pointer("pointerleave", q(".player"));
    vi.advanceTimersByTime(2000);
    expect(player.isOpen()).toBe(true);
  });
  it("touch does not hover-open it", () => {
    pointer("pointerenter", q(".player"), "touch");
    vi.advanceTimersByTime(1000);
    expect(player.isOpen()).toBe(false);
  });
  it("keyboard focus on the bead peeks it open, and tabbing out of the player closes the peek", () => {
    const real = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, s: string) {
      return s === ":focus-visible" ? true : real.call(this, s); // jsdom has no :focus-visible; say it is keyboard focus
    });
    q<HTMLElement>("#mute-toggle").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(player.isOpen()).toBe(true);
    q<HTMLElement>(".pl-play").dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: document.body }));
    vi.advanceTimersByTime(200);
    expect(player.isOpen()).toBe(false);
  });
});

describe("playing, with no autoplay", () => {
  beforeEach(() => mount());
  it("nothing plays on its own: no context, no audio element, the button says Play, and the title invites a press", async () => {
    await flush();
    expect(audio.state).toBe("locked");
    expect(elements).toHaveLength(0);
    expect(q(".pl-play").getAttribute("aria-label")).toBe("Play");
    expect(q(".pl-sub").textContent).toBe("Music by Kyle Davis. Press play");
    expect(q<HTMLElement>("a.pl-lic").hidden).toBe(false); // the licence link is there before anything has played
  });
  it("Play from a first visit (muted, never started) unmutes, saves it, starts the sound and the title's track, and the button becomes Pause", async () => {
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
    expect(audio.state).toBe("running");
    expect(audio.isMuted).toBe(false);
    expect(opts.saveMuted).toHaveBeenCalledWith(false);
    expect(audio.nowPlaying?.id).toBe("main-title");
    expect(q(".pl-play").getAttribute("aria-label")).toBe("Pause");
    expect(q(".pl-title").textContent).toBe("Main Title");
    expect(q(".pl-sub").textContent).toBe(`${SESSION_ALBUM}, ${SESSION_ARTIST}`);
  });
  it("Pause pauses, leaves mute alone, and Play resumes", async () => {
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
    click(q(".pl-play"));
    expect(audio.isPaused).toBe(true);
    expect(audio.isMuted).toBe(false);
    expect(q(".pl-play").getAttribute("aria-label")).toBe("Play");
    click(q(".pl-play"));
    await flush();
    expect(audio.isPaused).toBe(false);
    expect(q(".pl-play").getAttribute("aria-label")).toBe("Pause");
  });
  it("if the browser refuses the sound, the player goes back to muted instead of pretending", async () => {
    (window as unknown as { AudioContext: unknown }).AudioContext = undefined;
    click(q(".pl-play"));
    await flush();
    expect(audio.isMuted).toBe(true);
    expect(opts.saveMuted).toHaveBeenLastCalledWith(true);
  });
  it("the licence is a real link to the CC BY 4.0 text, opening in a new tab (and the player closes)", async () => {
    audio.playScene("title");
    longPress();
    click(q(".pl-play"));
    await flush();
    const lic = q<HTMLAnchorElement>("a.pl-lic");
    expect(lic.hidden).toBe(false);
    expect(lic.textContent).toBe("CC BY 4.0");
    expect(lic.getAttribute("href")).toBe("https://creativecommons.org/licenses/by/4.0/");
    expect(lic.target).toBe("_blank");
    expect(lic.rel).toContain("noopener");
    lic.addEventListener("click", (e) => e.preventDefault()); // jsdom: do not navigate
    click(lic);
    expect(player.isOpen()).toBe(false);
  });
});

describe("next, previous, shuffle and the track list", () => {
  beforeEach(async () => {
    mount();
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
  });
  it("the list holds every track, marks the one playing, and choosing one plays it and turns shuffle off", async () => {
    const rows = document.querySelectorAll<HTMLElement>(".pl-track");
    expect(rows).toHaveLength(TRACKS.length);
    expect(q(".pl-track.is-current").textContent).toContain("Main Title");
    expect(q(".pl-track.is-current").getAttribute("aria-current")).toBe("true");
    click(rows[3]!);
    await flush();
    expect(audio.nowPlaying?.id).toBe("cosmic-hum");
    expect(audio.shuffle).toBe(false);
    expect(opts.saveShuffle).toHaveBeenLastCalledWith(false);
    expect(q(".pl-track.is-current").textContent).toContain("Cosmic Hum");
  });
  it("the list button toggles the list and says so", () => {
    const b = q<HTMLButtonElement>(".pl-listbtn");
    expect(q(".pl-listwrap").hidden).toBe(true);
    click(b);
    expect(q(".pl-listwrap").hidden).toBe(false);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    click(b);
    expect(b.getAttribute("aria-expanded")).toBe("false");
  });
  it("next and previous work from the buttons; shuffle is a toggle that is saved", async () => {
    click(q(".pl-next"));
    await flush();
    expect(audio.nowPlaying?.id).toBe("alpha");
    click(q(".pl-prev"));
    await flush();
    expect(audio.nowPlaying?.id).toBe("main-title");
    const sh = q<HTMLButtonElement>(".pl-shuffle");
    expect(sh.getAttribute("aria-pressed")).toBe("false"); // next on the title turned it off
    click(sh);
    expect(sh.getAttribute("aria-pressed")).toBe("true");
    expect(opts.saveShuffle).toHaveBeenLastCalledWith(true);
  });
});

describe("the progress bar", () => {
  beforeEach(async () => {
    mount();
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
  });
  it("shows the length and the position, with a spoken value, and seeks when it is changed", () => {
    const seek = q<HTMLInputElement>(".pl-seek");
    expect(seek.max).toBe("200");
    expect(q(".pl-time:last-child").textContent).toBe("3:20");
    seek.value = "65";
    seek.dispatchEvent(new Event("input", { bubbles: true }));
    seek.dispatchEvent(new Event("change", { bubbles: true }));
    expect(audio.getProgress().pos).toBe(65);
    audio.seek(65);
    longPress();
    vi.advanceTimersByTime(300);
    expect(seek.getAttribute("aria-valuetext")).toBe("1:05 of 3:20");
    expect(seek.getAttribute("aria-label")).toBe("Position in the track");
  });
  it("formats times as m:ss", () => {
    expect(fmtTime(0)).toBe("0:00");
    expect(fmtTime(65.9)).toBe("1:05");
    expect(fmtTime(NaN)).toBe("0:00");
  });
});

describe("the volume, shared with Settings", () => {
  beforeEach(() => mount());
  it("the slider sets the music volume as it moves and saves when it is let go", () => {
    const vol = q<HTMLInputElement>(".pl-vol");
    vol.value = "80";
    vol.dispatchEvent(new Event("input", { bubbles: true }));
    expect(audio.getVolume("music")).toBe(0.8);
    expect(opts.saveMusic).not.toHaveBeenCalled();
    vol.dispatchEvent(new Event("change", { bubbles: true }));
    expect(opts.saveMusic).toHaveBeenCalledWith(0.8);
    expect(vol.getAttribute("aria-valuetext")).toBe("80 percent");
  });
  it("a change made elsewhere (the Settings sheet's slider) shows here", () => {
    audio.setVolume("music", 0.2);
    expect(q<HTMLInputElement>(".pl-vol").value).toBe("20");
    expect(q(".pl-volout").textContent).toBe("20");
  });
  it("the mute button in the player is the bead's mute: same state, both ways", () => {
    const m = q<HTMLButtonElement>(".pl-mute");
    expect(m.getAttribute("aria-pressed")).toBe("true");
    audio.setMuted(false);
    expect(m.getAttribute("aria-pressed")).toBe("false");
    expect(q("#mute-toggle").getAttribute("aria-pressed")).toBe("false");
    click(m);
    expect(audio.isMuted).toBe(true);
  });
});

describe("the keyboard", () => {
  beforeEach(async () => {
    mount();
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
  });
  it("K plays and pauses", async () => {
    expect(key("k").defaultPrevented).toBe(true);
    expect(audio.isPaused).toBe(true);
    key("K");
    await flush();
    expect(audio.isPaused).toBe(false);
    expect(audio.isPlaying).toBe(true);
  });
  it("Shift+N is next and Shift+P is previous", async () => {
    key("N", { shiftKey: true });
    await flush();
    expect(audio.nowPlaying?.id).toBe("alpha");
    key("P", { shiftKey: true });
    await flush();
    expect(audio.nowPlaying?.id).toBe("main-title");
  });
  it("plain N and P do nothing, and nothing fires while typing, or with Ctrl, Cmd or Alt held", async () => {
    key("n");
    key("p");
    expect(audio.nowPlaying?.id).toBe("main-title");
    const input = document.createElement("input");
    input.type = "text";
    document.body.append(input);
    key("k", {}, input);
    expect(audio.isPaused).toBe(false);
    key("k", { ctrlKey: true });
    key("k", { metaKey: true });
    key("k", { altKey: true });
    expect(audio.isPaused).toBe(false);
    input.remove();
  });
  it("Space on a slider in the player plays or pauses; Space on a button is left to the button", () => {
    longPress();
    const sp = key(" ", {}, q(".pl-seek"));
    expect(sp.defaultPrevented).toBe(true);
    expect(audio.isPaused).toBe(true);
    const onBtn = key(" ", {}, q(".pl-next"));
    expect(onBtn.defaultPrevented).toBe(false);
  });
  it("M still mutes from anywhere that is not a text field", () => {
    audio.setMuted(false);
    key("m");
    expect(audio.isMuted).toBe(true);
  });
});

describe("accessibility", () => {
  it("a labelled toolbar, every control named, the shortcuts declared, sliders with spoken values", () => {
    mount();
    const panel = q("#player-panel");
    expect(panel.getAttribute("role")).toBe("toolbar");
    expect(panel.getAttribute("aria-label")).toBe("Music player");
    for (const b of Array.from(panel.querySelectorAll("button")).filter((x) => !x.classList.contains("pl-track"))) {
      expect(b.getAttribute("aria-label") ?? b.textContent, b.className).toBeTruthy();
    }
    expect(q(".pl-play").getAttribute("aria-keyshortcuts")).toBe("K");
    expect(q(".pl-next").getAttribute("aria-keyshortcuts")).toBe("Shift+N");
    expect(q(".pl-prev").getAttribute("aria-keyshortcuts")).toBe("Shift+P");
    expect(q(".pl-vol").getAttribute("aria-label")).toBe("Music volume");
    expect(q(".pl-vol").getAttribute("aria-valuetext")).toBe("50 percent");
    expect(q("[role=status]").classList.contains("sr-only")).toBe(true);
  });
  it("the live region announces the track when it changes", async () => {
    mount();
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
    expect(q(".player-panel [role=status]").textContent).toBe("Now playing: Main Title");
  });
});

describe("the Media Session", () => {
  class Meta {
    constructor(public init: { title: string; artist: string; album: string }) {}
  }
  function fakeHost() {
    const handlers = new Map<string, ((d?: { seekTime?: number }) => void) | null>();
    const ms = { metadata: null as unknown, playbackState: "none" as "none" | "paused" | "playing", setActionHandler: (a: string, h: ((d?: { seekTime?: number }) => void) | null) => void handlers.set(a, h), setPositionState: vi.fn() };
    return { host: { mediaSession: ms } as SessionHost, ms, handlers };
  }
  it("shows the track (title, Kyle Davis, Parallax soundtrack), the play state and the position", async () => {
    mount();
    const { host, ms } = fakeHost();
    const act = { play: vi.fn(), pause: vi.fn(), next: vi.fn(), prev: vi.fn() };
    bindMediaSession(audio, act, host, Meta);
    expect(ms.metadata).toBeNull();
    expect(ms.playbackState).toBe("none");
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
    expect((ms.metadata as Meta).init).toEqual({ title: "Main Title", artist: "Kyle Davis", album: "Parallax soundtrack" });
    expect(ms.playbackState).toBe("playing");
    expect(ms.setPositionState).toHaveBeenCalledWith({ duration: 200, position: 0, playbackRate: 1 });
    audio.pause();
    expect(ms.playbackState).toBe("paused");
  });
  it("the five actions are wired: play, pause, next, previous, seek", async () => {
    mount();
    const { host, handlers } = fakeHost();
    const act = { play: vi.fn(), pause: vi.fn(), next: vi.fn(), prev: vi.fn() };
    bindMediaSession(audio, act, host, Meta);
    audio.playScene("title");
    click(q(".pl-play"));
    await flush();
    handlers.get("play")!();
    handlers.get("pause")!();
    handlers.get("nexttrack")!();
    handlers.get("previoustrack")!();
    expect(act.play).toHaveBeenCalledTimes(1);
    expect(act.pause).toHaveBeenCalledTimes(1);
    expect(act.next).toHaveBeenCalledTimes(1);
    expect(act.prev).toHaveBeenCalledTimes(1);
    handlers.get("seekto")!({ seekTime: 90 });
    expect(audio.getProgress().pos).toBe(90);
  });
  it("does nothing, and does not throw, where there is no Media Session; unbinding clears the handlers", () => {
    mount();
    expect(() => bindMediaSession(audio, { play() {}, pause() {}, next() {}, prev() {} }, {} as SessionHost, Meta)()).not.toThrow();
    const { host, handlers, ms } = fakeHost();
    const off = bindMediaSession(audio, { play() {}, pause() {}, next() {}, prev() {} }, host, Meta);
    off();
    expect(handlers.get("play")).toBeNull();
    expect(ms.metadata).toBeNull();
  });
});
