import type { AudioManager } from "./audio";

// The Media Session API: the track on the lock screen, in the browser's media hub and on keyboard media keys, and the same five actions the
// player has. Nothing here starts sound: a media key or a lock-screen press is the listener's own gesture, and goes through the player.

export const SESSION_ARTIST = "Kyle Davis";
export const SESSION_ALBUM = "Parallax soundtrack";

export interface SessionActions {
  play(): void;
  pause(): void;
  next(): void;
  prev(): void;
}

/** The part of `navigator` this needs, so it can be tested without a browser. */
export interface SessionHost {
  mediaSession?: {
    metadata: unknown;
    playbackState: "none" | "paused" | "playing";
    setActionHandler(action: string, handler: ((d?: { seekTime?: number }) => void) | null): void;
    setPositionState?(s?: { duration: number; position: number; playbackRate?: number }): void;
  };
}
type MetaCtor = new (init: { title: string; artist: string; album: string; artwork?: { src: string; sizes: string; type: string }[] }) => unknown;

/**
 * Keeps the session in step with the audio. Returns a function that stops listening and clears the handlers.
 * `Meta` is MediaMetadata in a browser; the test passes a stand-in.
 */
export function bindMediaSession(audio: AudioManager, act: SessionActions, host: SessionHost = navigator as unknown as SessionHost, Meta: MetaCtor | undefined = (globalThis as { MediaMetadata?: MetaCtor }).MediaMetadata): () => void {
  const ms = host.mediaSession;
  if (!ms) return () => undefined;
  const paint = (): void => {
    const t = audio.nowPlaying;
    ms.metadata = t && Meta ? new Meta({ title: t.title, artist: SESSION_ARTIST, album: SESSION_ALBUM }) : null;
    ms.playbackState = t ? (audio.isPaused ? "paused" : "playing") : "none";
    const { pos, dur } = audio.getProgress();
    if (t && dur > 0) {
      try {
        ms.setPositionState?.({ duration: dur, position: Math.min(pos, dur), playbackRate: 1 });
      } catch {
        /* some browsers refuse a position past the end */
      }
    }
  };
  const handlers: [string, ((d?: { seekTime?: number }) => void) | null][] = [
    ["play", () => act.play()],
    ["pause", () => act.pause()],
    ["nexttrack", () => act.next()],
    ["previoustrack", () => act.prev()],
    ["seekto", (d) => typeof d?.seekTime === "number" && audio.seek(d.seekTime)],
  ];
  for (const [name, fn] of handlers) {
    try {
      ms.setActionHandler(name, fn);
    } catch {
      /* an action this browser does not know */
    }
  }
  const off = audio.onTransport(paint);
  paint();
  return () => {
    off();
    for (const [name] of handlers) {
      try {
        ms.setActionHandler(name, null);
      } catch {
        /* ignore */
      }
    }
    ms.metadata = null;
  };
}
