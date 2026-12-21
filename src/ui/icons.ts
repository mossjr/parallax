// One icon family: 24px grid, 1.6px round strokes, drawn here as path data and built with createElementNS (no markup strings).
// Aditya's set can replace the paths without touching any caller.

const PATHS: Record<string, string[]> = {
  search: ["M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z", "M16 16l5 5"],
  pin: ["M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z", "M12 12.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z"],
  globe: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M3 12h18", "M12 3c2.6 2.4 4 5.6 4 9s-1.4 6.6-4 9c-2.6-2.4-4-5.6-4-9s1.4-6.6 4-9Z"],
  // our own north-pole-centred azimuthal disc: the rim, one ring, six meridians from the pole, and the pole itself. Not the UN emblem (that is protected).
  flat: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 15.6a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2Z", "M12 3v5.4M12 15.6V21M3 12h5.4M15.6 12H21", "M14.6 5.6l2.2.9.6 2.2-1.9.6-1.6-1.4Z", "M5.6 14.8l2.3.4.5 2.1-1.7 1.3-1.6-1.2Z", "M16 15.8l2.1-.6.8 1.8-1.4 1.2-1.5-.7Z"],
  split: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 3v18", "M3 12h9", "M12 8a4 4 0 0 1 0 8"],
  eye: ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z", "M12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z"],
  wind: ["M3 9h11a3 3 0 1 0-3-3", "M3 15h15a3 3 0 1 1-3 3", "M3 12h7"],
  orbit: ["M12 12.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z", "M4.2 15.5C2.8 13 3.4 9.4 6.6 6.4c3.6-3.4 8.6-4 11-1.6s1.8 7.4-1.8 10.8c-3.4 3.2-7.4 4-9.8 2.4"],
  sparkle: ["M12 3v6M12 15v6M3 12h6M15 12h6"],
  star: ["M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.8l6-.8L12 3.5Z"],
  sun: ["M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z", "M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"],
  swap: ["M7 4 3 8l4 4", "M3 8h14", "M17 20l4-4-4-4", "M21 16H7"],
  plane: ["M21 3 3 11l7.5 2.5L13 21 21 3Z", "M10.5 13.5 21 3"],
  moon: ["M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"],
  clock: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 7v5l3 2"],
  image: ["M4 5h16v14H4Z", "M4 16l4.5-4.5 3.5 3.5 3-3 5 5"],
  sliders: ["M4 7h9M17 7h3M4 17h3M11 17h9", "M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z", "M9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"],
  speaker: ["M4 9.5h3.5L12 6v12l-4.5-3.5H4Z", "M15.5 9a4 4 0 0 1 0 6", "M18 6.5a7.5 7.5 0 0 1 0 11"],
  speakerOff: ["M4 9.5h3.5L12 6v12l-4.5-3.5H4Z", "M15.5 9a4 4 0 0 1 .8 4.6", "M4 3.5l16.5 17"],
  chevronLeft: ["M14.5 6l-6 6 6 6"],
  chevronRight: ["M9.5 6l6 6-6 6"],
  chevronDown: ["M6 9.5l6 6 6-6"],
  chevronUp: ["M6 14.5l6-6 6 6"],
  skipNext: ["M6 5.5v13l9-6.5-9-6.5Z", "M18.5 5.5v13"],
  skipPrev: ["M18 5.5v13l-9-6.5 9-6.5Z", "M5.5 5.5v13"],
  shuffle: ["M3 7h3.2c2.8 0 4.3 1.7 5.8 4.4s3 5.1 6 5.1H20", "M3 17h3.2c1.4 0 2.5-.5 3.4-1.3", "M13.8 8.2C14.8 7.5 15.8 7 17.2 7H20", "M17.5 4.5 20 7l-2.5 2.5", "M17.5 14.5 20 17l-2.5 2.5"],
  list: ["M8.5 6.5H20M8.5 12H20M8.5 17.5H20", "M4 6.5v.01M4 12v.01M4 17.5v.01"],
  close: ["M6 6l12 12M18 6 6 18"],
  play: ["M8 5.5v13l10.5-6.5L8 5.5Z"],
  pause: ["M8 5.5v13M16 5.5v13"],
  compass: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M15.6 8.4l-2 5.2-5.2 2 2-5.2 5.2-2Z"],
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 11v5.5", "M12 7.8v.01"],
  back: ["M10 6l-6 6 6 6", "M4 12h16"],
  fullscreen: ["M4 9V4h5", "M15 4h5v5", "M20 15v5h-5", "M9 20H4v-5"],
  shrink: ["M9 4v5H4", "M20 9h-5V4", "M15 20v-5h5", "M4 15h5v5"],
  expand: ["M14 4h6v6", "M10 20H4v-6", "M20 4l-7 7", "M4 20l7-7"],
  heart: ["M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  settings: ["M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z", "M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"],
};

export const hasIcon = (name: string): boolean => name in PATHS;

export function icon(name: string, size = 20): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.75");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const d of PATHS[name] ?? PATHS["sparkle"]!) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}
