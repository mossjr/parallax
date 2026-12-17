// The soundtrack as one zip: the twelve tracks with nice file names and ID3 tags, plus a LICENSE.txt.
//
// This file has no imports, so the browser (the "Download the soundtrack" buttons) and the Node script (scripts/build-soundtrack.ts, which
// writes the same zip to release/) share it and make byte-identical archives. Nothing here is a second copy of the music: the tracks are
// read from public/audio and only the tags and the zip wrapper are new.

export const ALBUM = "Parallax Space Simulator (Original Soundtrack)";
export const ARTIST = "Kyle Davis";
export const LICENCE_NAME = "CC BY 4.0";
export const LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/";
export const ZIP_NAME = "Parallax Space Simulator (Original Soundtrack).zip";

export interface TrackInput {
  title: string;
  /** The mp3 bytes as stored in public/audio. */
  data: Uint8Array;
}

export interface ZipEntry {
  name: string;
  /** Written in this order, as one file. */
  parts: Uint8Array[];
}

const enc = new TextEncoder();

/** "01 - Main Title.mp3": two digits, then the title with anything a file system dislikes removed. */
export function trackFileName(n: number, title: string): string {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim() || "Track";
  return `${String(n).padStart(2, "0")} - ${clean}.mp3`;
}

export function licenceText(): string {
  return [
    ALBUM,
    `by ${ARTIST}`,
    "",
    `Copyright (c) ${ARTIST}. Licensed under the Creative Commons Attribution 4.0 International licence (${LICENCE_NAME}).`,
    "",
    "You are free to:",
    "  - Share: copy and redistribute the music in any medium or format.",
    "  - Adapt: remix, transform and build on the music, for any purpose, even commercially.",
    "",
    "Under these terms:",
    `  - Attribution: credit "${ARTIST}", give a link to the licence, and say if you made changes.`,
    "  - No additional restrictions: you may not add legal terms or technology that stop others doing what the licence allows.",
    "",
    "A credit that does the job:",
    `  "${ALBUM}" by ${ARTIST}, ${LICENCE_NAME} (${LICENCE_URL})`,
    "",
    `The full licence text: ${LICENCE_URL}legalcode`,
    "",
    "The music was made for Parallax, a sky lab by Kyle Davis (A Serious Goose Media app).",
    "",
  ].join("\r\n");
}

// ---- ID3 -----------------------------------------------------------------------------------------------------------------------------

function u32be(n: number): Uint8Array {
  return Uint8Array.of((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
}

/** A text frame (ID3v2.3, UTF-16 with a byte order mark, so any title is safe). */
function textFrame(id: string, text: string): Uint8Array {
  const body = new Uint8Array(1 + 2 + text.length * 2);
  body[0] = 1; // UTF-16 with BOM
  body[1] = 0xff;
  body[2] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    body[3 + i * 2] = c & 255;
    body[4 + i * 2] = c >> 8;
  }
  return frame(id, body);
}

/** A URL frame (always Latin-1). */
function urlFrame(id: string, url: string): Uint8Array {
  return frame(id, Uint8Array.from(Array.from(url, (c) => c.charCodeAt(0) & 255)));
}

function frame(id: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(10 + body.length);
  out.set(enc.encode(id), 0);
  out.set(u32be(body.length), 4); // v2.3: a plain big-endian size
  out.set(body, 10);
  return out;
}

export interface TagFields {
  title: string;
  track: number;
  of: number;
}

/** The ID3v2.3 tag for one track: title, artist, album artist, album, track number, copyright and the licence link. */
export function id3Tag(f: TagFields): Uint8Array {
  const frames = [
    textFrame("TIT2", f.title),
    textFrame("TPE1", ARTIST),
    textFrame("TPE2", ARTIST),
    textFrame("TALB", ALBUM),
    textFrame("TRCK", `${f.track}/${f.of}`),
    textFrame("TCOP", `${LICENCE_NAME}, ${ARTIST}`),
    urlFrame("WCOP", LICENCE_URL),
  ];
  const size = frames.reduce((n, x) => n + x.length, 0);
  const out = new Uint8Array(10 + size);
  out.set([0x49, 0x44, 0x33, 3, 0, 0], 0); // "ID3", v2.3.0, no flags
  out.set([(size >>> 21) & 127, (size >>> 14) & 127, (size >>> 7) & 127, size & 127], 6); // sync-safe size of what follows
  let at = 10;
  for (const x of frames) {
    out.set(x, at);
    at += x.length;
  }
  return out;
}

/** The audio without any ID3v2 header at the front or ID3v1 block at the end, so the tag we write is the only one. */
export function stripId3(bytes: Uint8Array): Uint8Array {
  let start = 0;
  let end = bytes.length;
  if (end >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const size = ((bytes[6]! & 127) << 21) | ((bytes[7]! & 127) << 14) | ((bytes[8]! & 127) << 7) | (bytes[9]! & 127);
    start = Math.min(end, 10 + size + (bytes[5]! & 0x10 ? 10 : 0));
  }
  if (end - start >= 128 && bytes[end - 128] === 0x54 && bytes[end - 127] === 0x41 && bytes[end - 126] === 0x47) end -= 128;
  return bytes.subarray(start, end);
}

// ---- zip -----------------------------------------------------------------------------------------------------------------------------

let table: Uint32Array | null = null;
function crcTable(): Uint32Array {
  if (table) return table;
  table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

export function crc32(parts: readonly Uint8Array[]): number {
  const t = crcTable();
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = t[(c ^ p[i]!) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// A fixed stamp (1 January 2026), so the same music always gives the same zip.
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const DOS_TIME = 0;

function u16le(n: number): number[] {
  return [n & 255, (n >>> 8) & 255];
}
function u32le(n: number): number[] {
  return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
}

/** A zip with every entry stored (mp3 does not compress), returned as pieces to hand to a Blob or a file write. */
export function buildZip(entries: readonly ZipEntry[]): Uint8Array[] {
  const out: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const size = e.parts.reduce((n, p) => n + p.length, 0);
    const crc = crc32(e.parts);
    const fixed = [...u16le(20), ...u16le(0x0800), ...u16le(0), ...u16le(DOS_TIME), ...u16le(DOS_DATE), ...u32le(crc), ...u32le(size), ...u32le(size), ...u16le(name.length), ...u16le(0)];
    const local = new Uint8Array(30 + name.length);
    local.set([0x50, 0x4b, 0x03, 0x04, ...fixed], 0);
    local.set(name, 30);
    out.push(local, ...e.parts);
    const dir = new Uint8Array(46 + name.length);
    // signature, version made by (20, MS-DOS), version needed, flags, method, time, date, crc, sizes, name length, extra, comment, disk, attrs, offset
    dir.set([0x50, 0x4b, 0x01, 0x02, ...u16le(20), ...fixed, ...u16le(0), ...u16le(0), ...u16le(0), ...u32le(0), ...u32le(offset)], 0);
    dir.set(name, 46);
    central.push(dir);
    offset += local.length + size;
  }
  const dirSize = central.reduce((n, d) => n + d.length, 0);
  const end = Uint8Array.of(0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0, ...u16le(entries.length), ...u16le(entries.length), ...u32le(dirSize), ...u32le(offset), 0, 0);
  return [...out, ...central, end];
}

/** The whole soundtrack, in the order given: tagged tracks numbered 01.., then LICENSE.txt. */
export function soundtrackEntries(tracks: readonly TrackInput[]): ZipEntry[] {
  const entries: ZipEntry[] = tracks.map((t, i) => ({
    name: trackFileName(i + 1, t.title),
    parts: [id3Tag({ title: t.title, track: i + 1, of: tracks.length }), stripId3(t.data)],
  }));
  entries.push({ name: "LICENSE.txt", parts: [enc.encode(licenceText())] });
  return entries;
}

export function soundtrackZip(tracks: readonly TrackInput[]): Uint8Array[] {
  return buildZip(soundtrackEntries(tracks));
}
