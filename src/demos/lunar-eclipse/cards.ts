import type { PhotoRecord } from "../../contracts/core";
import type { SourceId } from "../../contracts/app";
import { SOURCE_ENTRIES } from "../../core/sources";
import type { SelenelionNumbers } from "../../core/selenelion";
import { moonView } from "../../core/moon";
import { LUNAR_ECLIPSES, contactMs, greatestMs } from "../../core/eclipses";
import { formatDistance } from "../../core/units";
import { currentUnits } from "../../app/units";
import { flatNoteCard, gateOf } from "../../app/flatGate";
import { clear, el, safeLink } from "../../ui/dom";
import { icon } from "../../ui/icons";
import {
  STAGE_TEXT, durationText, flatPositions, localClock, photoPrediction, photosFor, shadowReadout, totalityDuration, umbraAcrossEclipses, utcClock,
  type Chip, type Observer, type PhotoPrediction,
} from "./model";
import type { LunarEclipse } from "../../core/eclipses";
import type { FlatParams } from "../../contracts/core";

// Panel cards for the lunar eclipse. Every string goes in through textContent (el does that), so nothing from a data file can become markup.

const photoUrl = (p: PhotoRecord): string => `/photos/${p.file.split("/").map(encodeURIComponent).join("/")}`;
const signed = (n: number, digits = 0): string => `${n >= 0 ? "+" : "\u2212"}${Math.abs(n).toFixed(digits)}`;
const deg = (n: number, d = 1): string => `${n.toFixed(d)}\u00b0`;

function table(head: readonly string[], rows: readonly (readonly string[])[], caption: string): HTMLElement {
  const t = el("table", { class: "ec-table" }, el("caption", { class: "sr-only", text: caption }));
  const tr = el("tr");
  for (const h of head) tr.append(el("th", { scope: "col", text: h }));
  t.append(el("thead", {}, tr));
  const body = el("tbody");
  for (const r of rows) {
    const row = el("tr");
    r.forEach((c, i) => row.append(i === 0 ? el("th", { scope: "row", text: c }) : el("td", { text: c })));
    body.append(row);
  }
  t.append(body);
  return el("div", { class: "ec-scroll", tabindex: "0", role: "region", "aria-label": caption }, t);
}

/* ------------------------------------------------------------------ readout */

export interface ReadoutCard {
  root: HTMLElement;
  set(e: LunarEclipse, epochMs: number, enlargement: number): void;
  /** On the flat model the stage, magnitudes and duration are the globe model's cone geometry, which the flat model does not state: the numbers give way to a plain sentence. */
  setFlat(flat: boolean): void;
}

export function readoutCard(): ReadoutCard {
  const dl = el("dl", { class: "ec-readout" });
  const rows = new Map<string, HTMLElement>();
  for (const [k, label] of [["stage", "Stage"], ["umbral", "Umbral magnitude"], ["penumbral", "Penumbral magnitude"], ["width", "Umbra's width at the Moon"], ["totality", "Duration of totality"]] as const) {
    const dd = el("dd");
    rows.set(k, dd);
    dl.append(el("div", { class: "ec-readout-row" }, el("dt", { text: label }), dd));
  }
  const note = el("p", { class: "hint", text: "The straight-looking edge of the shadow on the Moon is an arc of a circle that wide. Penumbra shading is an approximation. The Earth's shadow is enlarged by 1% for its air, as NASA does; the Methods page lists the other conventions." });
  const flatNote = el("p", { class: "ec-none", text: "The flat model's sources give no stage, magnitude or duration for an eclipse, so none is shown here. NASA's published contact times are in the clock below and in Contact times." });
  flatNote.hidden = true;
  const root = el("div", { class: "ec-card" }, dl, flatNote, note);
  const last = new Map<string, string>();
  const put = (k: string, v: string): void => {
    if (last.get(k) === v) return;
    last.set(k, v);
    rows.get(k)!.textContent = v;
  };
  let cacheKey = "";
  let tot = "";
  return {
    root,
    set(e, epochMs, enlargement) {
      const r = shadowReadout(epochMs, enlargement, e.deltaTSeconds);
      put("stage", STAGE_TEXT[r.stage]);
      put("umbral", r.umbralMagnitude.toFixed(3));
      put("penumbral", r.penumbralMagnitude.toFixed(3));
      put("width", `${r.umbraMoonDiameters.toFixed(2)} Moon diameters across (${formatDistance(r.umbraRadiusKm, currentUnits(), 0)} radius)`);
      const key = `${e.id}|${enlargement}`;
      if (key !== cacheKey) {
        cacheKey = key;
        const d = totalityDuration(e, enlargement);
        tot = d.nasaSeconds === null ? "None: the Moon is not wholly inside the umbra" : `${durationText(d.nasaSeconds)} (NASA)${d.computedSeconds !== null ? `, ${durationText(d.computedSeconds)} computed` : ""}`;
      }
      put("totality", tot);
    },
    setFlat(flat) {
      dl.hidden = flat;
      note.hidden = flat;
      flatNote.hidden = !flat;
    },
  };
}

/* ------------------------------------------------------------------ contacts: NASA beside ours */

export function contactTable(chips: readonly Chip[]): HTMLElement {
  const rows = chips.map((c) => {
    const diff = c.nasaMs !== null && c.computedMs !== null ? Math.round((c.computedMs - c.nasaMs) / 1000) : null;
    return [c.name, c.nasaMs !== null ? utcClock(c.nasaMs) : "none", c.computedMs !== null ? utcClock(c.computedMs) : "none", diff === null ? "" : `${signed(diff)} s`];
  });
  return el("div", { class: "ec-card" }, table(["Contact", "NASA (UT)", "Ours (UT)", "Ours minus NASA"], rows, "Contact times: NASA's published values beside ours"), el("p", { class: "hint", text: "NASA's times use Danjon's 1% enlargement. At 0% and 2% ours move by about a minute either way; the Methods page prints the three." }));
}

/* ------------------------------------------------------------------ across eclipses */

export function acrossEclipsesCard(observers: readonly Observer[], enlargement: number): HTMLElement {
  const widths = new Map(umbraAcrossEclipses(enlargement).map((x) => [x.id, x.moonDiameters]));
  const head = ["Eclipse", "Umbra, Moon diameters", ...observers.map((o) => `Moon altitude, ${o.name}`)];
  const rows = LUNAR_ECLIPSES.map((e) => {
    const t = contactMs(e, "U2") ?? greatestMs(e);
    return [e.id, (widths.get(e.id) ?? 0).toFixed(2), ...observers.map((o) => `${moonView({ lat: o.lat, lon: o.lon }, t).altDeg.toFixed(0)}\u00b0`)];
  });
  return el(
    "div",
    { class: "ec-card" },
    table(head, rows, "The umbra's width in Moon diameters for each catalogued eclipse, and the Moon's altitude at the start of totality (U2, or greatest eclipse when there is none)"),
    el("p", { class: "hint", text: "The umbra is narrower where the Moon is farther away, from about 2.6 to 2.8 Moon diameters across. Altitude is at U2 (greatest eclipse when the eclipse is not total)." }),
  );
}

/* ------------------------------------------------------------------ selenelion */

export interface SelenelionCard {
  root: HTMLElement;
  show(n: SelenelionNumbers | null, label: string): void;
}

export function selenelionCard(): SelenelionCard {
  const head = el("p", { class: "ec-sel-head" });
  const body = el("div", { class: "ec-sel-body" });
  const root = el("div", { class: "ec-card" }, head, body);
  root.hidden = true;
  const limbRows = (l: SelenelionNumbers["sun"]): string[] => [deg(l.trueCentreAltDeg, 2), `${l.refractionArcmin.toFixed(1)}\u2032`, `${l.semiDiameterArcmin.toFixed(1)}\u2032`, deg(l.apparentLimbAltDeg, 2)];
  return {
    root,
    show(n, label) {
      root.hidden = !n;
      if (!n) return;
      head.textContent = `${label}: ${n.selenelion ? "the Sun and the eclipsed Moon are both above the horizon" : "not a selenelion at this moment"}.`;
      clear(body);
      body.append(
        table(
          ["", "Altitude of the centre", "Refraction", "Semi-diameter", "Top of the disc, as seen"],
          [["Sun", ...limbRows(n.sun)], ["Moon", ...limbRows(n.moon)]],
          "True and apparent altitudes of the Sun and the Moon at the selenelion place",
        ),
        el("p", { class: "hint", text: `Refraction lifts a body at the horizon by about 34\u2032. The Moon's parallax (${n.moonParallaxArcmin.toFixed(0)}\u2032 here) lowers it. The Moon's centre altitude already includes the parallax. Standard air (1010 hPa, 10 \u00b0C), a sea-level horizon, no dip.` }),
      );
    },
  };
}

/* ------------------------------------------------------------------ flat model */

export interface FlatCard {
  root: HTMLElement;
  positions: HTMLElement;
  setPositions(e: LunarEclipse, chips: readonly Chip[], observers: readonly Observer[], flat: FlatParams): void;
}

export function flatCard(claims: readonly { text: string; sources: readonly SourceId[] }[]): FlatCard {
  const list = el("ul", { class: "ec-claims" });
  const seen = new Set<string>();
  const srcs = el("ul", { class: "ec-sources" });
  for (const c of claims) {
    list.append(el("li", { text: c.text }));
    for (const id of c.sources) {
      const s = SOURCE_ENTRIES[id];
      if (!s || seen.has(id)) continue;
      seen.add(id);
      srcs.append(el("li", {}, safeLink(s.url, s.title), ` (${s.publisher}, read ${s.retrieved})`));
    }
  }
  const none = el("p", { class: "ec-none", text: "The flat model's sources give no size, height or path for the body that eclipses the Moon, so no shadow is drawn. What can be computed is where the flat model puts its own Sun and Moon at each published time, below." });
  const positions = el("div", { class: "ec-flatpos" });
  const root = el("div", { class: "ec-card" }, el("p", { class: "ec-flat-head", text: "What the flat model states" }), list, none, el("details", { class: "ec-flat-src" }, el("summary", { text: "Sources" }), srcs), positions);
  return {
    root,
    positions,
    setPositions(e, chips, observers, flat) {
      clear(positions);
      // D71: the Sun and the Moon are shown only where the map's sources (or our labelled what-if) place them; the eclipse shadow nowhere
      const gSun = gateOf(flat.model, "sun");
      const gMoon = gateOf(flat.model, "moon");
      const notes = flatNoteCard(flat.model, ["sun", "moon", "eclipse-shadow"]);
      if (notes) positions.append(notes);
      if (!gSun.shows || !gMoon.shows) return; // the card above says why: no Sun and Moon positions, so no table
      const rows: string[][] = [];
      for (const c of chips) {
        const t = c.nasaMs;
        if (t === null) continue;
        for (const o of observers) {
          const f = flatPositions(o, t, flat);
          if (!f) continue;
          rows.push([`${c.key === "Greatest" ? "Max" : c.key}, ${o.name}`, `${localClock(t, o.timezone)}`, `${deg(f.sunAltDeg, 0)} / ${deg(f.sunAzDeg, 0)}`, `${deg(f.moonAltDeg, 0)} / ${deg(f.moonAzDeg, 0)}`, deg(f.sunMoonDeg, 0)]);
        }
      }
      positions.append(
        el("p", { class: "ec-flat-head", text: "The flat model's Sun and Moon at NASA's published times" }),
        table(["Contact, observer", "Local time", "Sun: altitude / azimuth", "Moon: altitude / azimuth", "Sun to Moon"], rows, `Where the flat model's Sun and Moon are at the published contact times of ${e.id}`),
      );
    },
  };
}

/* ------------------------------------------------------------------ photographs */

export interface PhotoCard {
  root: HTMLElement;
  setEclipse(id: string): void;
  refresh(): void;
}

export function eclipsePhotoCard(all: readonly PhotoRecord[], initialEclipse: string, enlargement: () => number, tzOf: (lat: number, lon: number) => string | null): PhotoCard {
  let i = 0;
  let eclipseId = initialEclipse;
  let ordered: PhotoRecord[] = [];
  let mine = 0;
  const reorder = (): void => {
    const g = photosFor(all, eclipseId);
    ordered = g.ordered;
    mine = g.count;
    i = 0;
  };
  const img = el("img", { alt: "", loading: "lazy", decoding: "async", width: "900", height: "900" });
  const badge = el("span", { class: "photo-badge", text: "Observed" });
  const prev = el("button", { class: "photo-step", type: "button", "aria-label": "Previous photo" }, icon("chevronLeft", 14));
  const next = el("button", { class: "photo-step", type: "button", "aria-label": "Next photo" }, icon("chevronRight", 14));
  const label = el("span", { class: "photo-label" });
  const pager = el("div", { class: "photo-pager", role: "group", "aria-label": "Photos" }, prev, label, next);
  const frame = el("div", { class: "photo-frame" }, img, badge, pager);
  const cap = el("p", { class: "photo-cap" });
  const pred = el("div", { class: "photo-pred" });
  const credit = el("p", { class: "photo-credit" });
  const card = el("figure", { class: "photo-card" }, frame, el("figcaption", { class: "photo-meta" }, cap, pred, credit));
  const which = el("p", { class: "hint", "aria-live": "polite" });
  const empty = el("p", { class: "note", text: "No photographs are listed for this demo yet." });
  const root = el("div", { class: "ec-photos" }, which, card, empty);
  const predText = (pr: PhotoPrediction): string =>
    `For the eclipse of ${pr.eclipse.id} at ${pr.place}, the globe model puts the Moon ${pr.moonUp ? `${Math.abs(pr.moonAltDeg).toFixed(0)}\u00b0 above the horizon (azimuth ${pr.moonAzDeg.toFixed(0)}\u00b0)` : `${Math.abs(pr.moonAltDeg).toFixed(0)}\u00b0 below the horizon`} at greatest eclipse${pr.localTime ? `, ${pr.localTime} local` : ""}; the stage is ${STAGE_TEXT[pr.stage].toLowerCase()} and the umbra is ${pr.umbraMoonDiameters.toFixed(2)} Moon diameters across.`;
  const paint = (): void => {
    const p = ordered[i];
    card.hidden = !p;
    empty.hidden = !!p;
    which.hidden = !p;
    if (!p) return;
    which.textContent = mine > 0 ? `${mine} photograph${mine === 1 ? "" : "s"} of this eclipse${ordered.length > mine ? ", then the others" : ""}.` : "No openly licensed photograph of this eclipse has been listed yet. The photographs of other eclipses follow.";
    img.src = photoUrl(p);
    img.alt = p.caption;
    cap.textContent = p.place ? `${p.caption} (${p.place})` : p.caption;
    clear(credit);
    credit.append(`${p.author} \u00b7 `, safeLink(p.licenceUrl, p.licence), " \u00b7 ", safeLink(p.sourceUrl, "Source"));
    label.textContent = `${i + 1} of ${ordered.length}`;
    prev.disabled = next.disabled = ordered.length < 2;
    pager.hidden = ordered.length < 2;
    clear(pred);
    const pr = photoPrediction(p, enlargement(), tzOf);
    pred.append(el("p", { class: "hint", text: pr ? predText(pr) : "The file page does not state both the eclipse and the place, so no prediction is made for this photograph." }));
  };
  prev.addEventListener("click", () => { i = (i - 1 + ordered.length) % ordered.length; paint(); });
  next.addEventListener("click", () => { i = (i + 1) % ordered.length; paint(); });
  reorder();
  paint();
  return {
    root,
    setEclipse(id) {
      eclipseId = id;
      reorder();
      paint();
    },
    refresh: paint,
  };
}
