import { soundtrackZip, ZIP_NAME } from "./soundtrack-zip";

// "Download the soundtrack": fetches the twelve tracks the page already serves, tags them and wraps them in a zip, all in the browser.
// A single built zip cannot sit in the site's static assets (Cloudflare allows 25 MiB a file; the tracks come to about 35), so it is made
// on click, from the one copy of the music in public/audio. Nothing is uploaded, and no new address is contacted (same origin only).

export interface SoundtrackSource {
  title: string;
  file: string;
}

/** About how big the download is, in MB. A test keeps this honest against the files in public/audio. */
export const SOUNDTRACK_MB = 39;
export const SOUNDTRACK_LABEL = "Download the soundtrack";

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

/** The zip as a Blob. Throws if any track cannot be fetched or does not look like an mp3 (a failed download must never save a broken zip). */
export async function buildSoundtrackBlob(
  tracks: readonly SoundtrackSource[],
  onProgress: (done: number, total: number) => void = () => undefined,
  fetcher: Fetcher = (url) => fetch(url),
): Promise<Blob> {
  if (tracks.length === 0) throw new Error("no tracks listed");
  const inputs: { title: string; data: Uint8Array }[] = [];
  onProgress(0, tracks.length);
  for (const t of tracks) {
    if (!/^[\w.-]+$/.test(t.file) || t.file.includes("..")) throw new Error(`bad file name: ${t.file}`);
    const res = await fetcher(`audio/${t.file}`);
    if (!res.ok) throw new Error(`${t.file}: HTTP ${res.status}`);
    const data = new Uint8Array(await res.arrayBuffer());
    if (data.length < 10_000 || !looksLikeMp3(data)) throw new Error(`${t.file}: not an mp3`);
    inputs.push({ title: t.title, data });
    onProgress(inputs.length, tracks.length);
  }
  return new Blob(soundtrackZip(inputs) as BlobPart[], { type: "application/zip" });
}

function looksLikeMp3(b: Uint8Array): boolean {
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true; // ID3 tag first
  return b[0] === 0xff && (b[1]! & 0xe0) === 0xe0; // or an MPEG frame
}

/** Hands the blob to the browser as a file download. */
export function saveBlob(blob: Blob, name: string = ZIP_NAME): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

let busy = false;

/** One download at a time: a second click while one is running does nothing. report() gets plain-language progress for a toast or a status line. */
export async function downloadSoundtrack(tracks: readonly SoundtrackSource[], report: (text: string, kind: "progress" | "done" | "error") => void): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const blob = await buildSoundtrackBlob(tracks, (done, total) => report(`Preparing the soundtrack: ${done} of ${total}`, "progress"));
    saveBlob(blob);
    report("Soundtrack saved to your downloads.", "done");
  } catch {
    report("The soundtrack could not be prepared. Check your connection and try again.", "error");
  } finally {
    busy = false;
  }
}
