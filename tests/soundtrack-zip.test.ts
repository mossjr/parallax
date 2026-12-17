import { readFileSync } from "node:fs";
import { crc32 as nodeCrc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ALBUM, ARTIST, buildZip, crc32, id3Tag, licenceText, soundtrackEntries, soundtrackZip, stripId3, trackFileName, ZIP_NAME } from "../src/app/soundtrack-zip";
import { buildSoundtrackBlob, SOUNDTRACK_MB, type Fetcher } from "../src/app/soundtrack";

const join = (parts: readonly Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const dec = new TextDecoder();

// a small independent zip reader (central directory), so the writer is checked against something that did not write it
function readZip(zip: Uint8Array): { name: string; method: number; crc: number; data: Uint8Array }[] {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const eocd = zip.length - 22;
  expect(v.getUint32(eocd, true)).toBe(0x06054b50);
  const count = v.getUint16(eocd + 10, true);
  let at = v.getUint32(eocd + 16, true);
  const out = [];
  for (let i = 0; i < count; i++) {
    expect(v.getUint32(at, true)).toBe(0x02014b50);
    const method = v.getUint16(at + 10, true);
    const crc = v.getUint32(at + 16, true);
    const size = v.getUint32(at + 24, true);
    expect(v.getUint32(at + 20, true)).toBe(size);
    const nameLen = v.getUint16(at + 28, true);
    const local = v.getUint32(at + 42, true);
    const name = dec.decode(zip.subarray(at + 46, at + 46 + nameLen));
    expect(v.getUint32(local, true)).toBe(0x04034b50);
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    out.push({ name, method, crc, data: zip.subarray(start, start + size) });
    at += 46 + nameLen;
  }
  return out;
}

/** The text frames and the licence link in an ID3v2.3 tag. */
function readTag(tag: Uint8Array): { size: number; frames: Record<string, string> } {
  expect(dec.decode(tag.subarray(0, 3))).toBe("ID3");
  expect([tag[3], tag[4], tag[5]]).toEqual([3, 0, 0]);
  const size = (tag[6]! << 21) | (tag[7]! << 14) | (tag[8]! << 7) | tag[9]!;
  const frames: Record<string, string> = {};
  let at = 10;
  while (at < 10 + size) {
    const id = dec.decode(tag.subarray(at, at + 4));
    const len = new DataView(tag.buffer, tag.byteOffset + at + 4, 4).getUint32(0);
    const body = tag.subarray(at + 10, at + 10 + len);
    frames[id] = id.startsWith("T") ? new TextDecoder("utf-16le").decode(body.subarray(3)) : dec.decode(body);
    at += 10 + len;
  }
  expect(at).toBe(10 + size);
  return { size, frames };
}

describe("file names", () => {
  it("numbers with two digits and keeps the title", () => {
    expect(trackFileName(1, "Main Title")).toBe("01 - Main Title.mp3");
    expect(trackFileName(12, "The Void")).toBe("12 - The Void.mp3");
  });
  it("removes what a file system dislikes", () => {
    expect(trackFileName(3, 'A/B: "C"?')).toBe("03 - A B C.mp3");
    expect(trackFileName(4, "   ")).toBe("04 - Track.mp3");
  });
  it("the zip itself is named without the old typo", () => {
    expect(ZIP_NAME).toBe("Parallax Space Simulator (Original Soundtrack).zip");
    expect(ALBUM).not.toMatch(/SImulator/);
  });
});

describe("ID3 tag", () => {
  it("carries title, artist, album artist, album, track number, copyright and the licence link", () => {
    const { frames } = readTag(id3Tag({ title: "Cosmic Hum", track: 4, of: 12 }));
    expect(frames).toMatchObject({
      TIT2: "Cosmic Hum",
      TPE1: "Kyle Davis",
      TPE2: "Kyle Davis",
      TALB: "Parallax Space Simulator (Original Soundtrack)",
      TRCK: "4/12",
      TCOP: "CC BY 4.0, Kyle Davis",
    });
    expect(frames["WCOP"]).toBe("https://creativecommons.org/licenses/by/4.0/");
  });
  it("keeps accented titles intact", () => {
    expect(readTag(id3Tag({ title: "Müller \u2014 Étude", track: 1, of: 1 })).frames["TIT2"]).toBe("Müller \u2014 Étude");
  });
  it("strips an old ID3v2 header and an ID3v1 block, and nothing else", () => {
    const audio = Uint8Array.of(0xff, 0xfb, 0x90, 0x00, 1, 2, 3, 4);
    const old = new Uint8Array(10 + 20);
    old.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 20]);
    const v1 = new Uint8Array(128);
    v1.set([0x54, 0x41, 0x47]);
    expect(Array.from(stripId3(join([old, audio, v1])))).toEqual(Array.from(audio));
    expect(Array.from(stripId3(audio))).toEqual(Array.from(audio));
  });
});

describe("zip writer", () => {
  it("crc32 agrees with zlib across pieces", () => {
    const a = enc("hello "), b = enc("world");
    expect(crc32([a, b])).toBe(nodeCrc32(Buffer.from("hello world")));
    expect(crc32([])).toBe(0);
  });
  it("round-trips entries in order, stored, with correct checksums and UTF-8 names", () => {
    const zip = join(buildZip([{ name: "01 - Étude.mp3", parts: [enc("abc"), enc("def")] }, { name: "LICENSE.txt", parts: [enc("")] }]));
    const files = readZip(zip);
    expect(files.map((f) => f.name)).toEqual(["01 - Étude.mp3", "LICENSE.txt"]);
    expect(files.every((f) => f.method === 0)).toBe(true);
    expect(dec.decode(files[0]!.data)).toBe("abcdef");
    expect(files[0]!.crc).toBe(nodeCrc32(Buffer.from("abcdef")));
    expect(files[1]!.data.length).toBe(0);
  });
  it("is the same bytes every time", () => {
    const t = [{ title: "A", data: Uint8Array.of(0xff, 0xfb, 1, 2, 3) }];
    expect(Array.from(join(soundtrackZip(t)))).toEqual(Array.from(join(soundtrackZip(t))));
  });
  it("the licence file names the licence, the author and the link", () => {
    const t = licenceText();
    expect(t).toContain("Creative Commons Attribution 4.0");
    expect(t).toContain(ARTIST);
    expect(t).toContain("https://creativecommons.org/licenses/by/4.0/");
  });
});

function enc(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

describe("the real soundtrack", () => {
  const manifest = JSON.parse(readFileSync("public/audio/soundtrack.json", "utf8")) as { tracks: { id: string; title: string; file: string; artist: string; licence: string }[] };
  const inputs = manifest.tracks.map((t) => ({ title: t.title, data: new Uint8Array(readFileSync(`public/audio/${t.file}`)) }));
  const zip = join(soundtrackZip(inputs));
  const files = readZip(zip);

  it("holds every track, numbered in manifest order with the title track first, then LICENSE.txt", () => {
    expect(manifest.tracks[0]!.id).toBe("main-title");
    expect(files).toHaveLength(manifest.tracks.length + 1);
    expect(files[0]!.name).toBe("01 - Main Title.mp3");
    expect(files.at(-1)!.name).toBe("LICENSE.txt");
    expect(new Set(files.map((f) => f.name)).size).toBe(files.length);
    for (const f of files.slice(0, -1)) expect(f.name).toMatch(/^\d\d - .+\.mp3$/);
  });
  it("each track is its tag followed by the untouched audio", () => {
    files.slice(0, -1).forEach((f, i) => {
      const src = stripId3(inputs[i]!.data);
      const tagLen = f.data.length - src.length;
      const { frames } = readTag(f.data.subarray(0, tagLen));
      expect(frames["TIT2"]).toBe(inputs[i]!.title);
      expect(frames["TRCK"]).toBe(`${i + 1}/${inputs.length}`);
      expect(Buffer.compare(Buffer.from(f.data.subarray(tagLen)), Buffer.from(src))).toBe(0);
      expect(f.crc).toBe(nodeCrc32(Buffer.from(f.data)));
    });
  });
  it("is the size the button promises", () => {
    expect(Math.round(zip.length / 1e6)).toBe(SOUNDTRACK_MB);
  });
  it("the manifest credits Kyle Davis under CC BY 4.0 on every track", () => {
    for (const t of manifest.tracks) {
      expect(t.artist).toBe("Kyle Davis");
      expect(t.licence).toMatch(/CC BY 4\.0/);
    }
  });
  it("entries can be listed without building the zip", () => {
    expect(soundtrackEntries(inputs).map((e) => e.name)).toEqual(files.map((f) => f.name));
  });
});

describe("the browser download", () => {
  const mp3 = (): Uint8Array => {
    const b = new Uint8Array(20_000);
    b.set([0xff, 0xfb, 0x90, 0x00]);
    return b;
  };
  const ok: Fetcher = async () => ({ ok: true, status: 200, arrayBuffer: async () => mp3().buffer as ArrayBuffer });

  it("fetches each track from audio/, reports progress, and returns a zip", async () => {
    const urls: string[] = [];
    const seen: string[] = [];
    const blob = await buildSoundtrackBlob(
      [{ title: "One", file: "one.mp3" }, { title: "Two", file: "two.mp3" }],
      (d, t) => seen.push(`${d}/${t}`),
      async (u) => {
        urls.push(u);
        return ok(u);
      },
    );
    expect(urls).toEqual(["audio/one.mp3", "audio/two.mp3"]);
    expect(seen).toEqual(["0/2", "1/2", "2/2"]);
    expect(blob.type).toBe("application/zip");
    expect(readZip(new Uint8Array(await blob.arrayBuffer())).map((f) => f.name)).toEqual(["01 - One.mp3", "02 - Two.mp3", "LICENSE.txt"]);
  });
  it("fails, rather than save a broken zip, on a missing, empty or non-mp3 track", async () => {
    const notFound: Fetcher = async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
    const html: Fetcher = async () => ({ ok: true, status: 200, arrayBuffer: async () => enc("<!doctype html>".repeat(2000)).buffer as ArrayBuffer });
    const tiny: Fetcher = async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(10) });
    for (const f of [notFound, html, tiny]) await expect(buildSoundtrackBlob([{ title: "X", file: "x.mp3" }], undefined, f)).rejects.toThrow();
  });
  it("refuses a file name that is a path or URL, and an empty list", async () => {
    for (const file of ["../x.mp3", "a/b.mp3", "https://e.example/x.mp3"]) await expect(buildSoundtrackBlob([{ title: "X", file }], undefined, ok)).rejects.toThrow();
    await expect(buildSoundtrackBlob([], undefined, ok)).rejects.toThrow();
  });
});
