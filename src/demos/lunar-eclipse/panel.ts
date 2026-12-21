// Demo 6: the panel's sections. Pure layout and wording: every number and every action comes in through `EclipsePanelDeps`, so the sections can be redesigned
// without touching the module's state, the scene or core. The cards (readout, contact table, selenelion numbers, the flat model's statements, the table across
// eclipses, the photographs) are built by cards.ts and handed in as elements to mount; restyle them with the `ec-*` classes in lunar-eclipse.css.
// Control ids other code writes to with panel.update: "ec-truescale" (its label flips between "Show true scale" and "Cancel").
import type { PanelSection } from "../../contracts/app";
import type { Place } from "../../contracts/core";
import { ENLARGEMENT_RANGE } from "../../core/eclipse";
import { DANJON_RANGE, DANJON_WORDS } from "./model";

export interface EclipsePanelDeps {
  /** The values the controls open at (the module's state when the panel is built). Enlargement is a fraction, 0 to 0.02; the slider shows per cent. */
  enlargement: number;
  danjon: number;
  edgeLine: boolean;
  /** The shared disc scale control (ARCHITECTURE 6.10): the flat model's map scale, an assumption, the same in every demo that draws the disc. */
  discSection: PanelSection;
  /** The flat-map selector (ARCHITECTURE 6.11): the map the flat Sun and Moon are put on. */
  flatMapSection: PanelSection;
  /** Elements the module keeps up to date; mount them where the design puts them. */
  pickerHost: HTMLElement;
  readoutRoot: HTMLElement;
  contactHost: HTMLElement;
  selenelionNote: HTMLElement;
  selenelionRoot: HTMLElement;
  flatRoot: HTMLElement;
  /** The flat model's section opens on any map but the monopole: it carries the state block (Aditya, flat-states). */
  flatOpen: boolean;
  acrossHost: HTMLElement;
  photosRoot: HTMLElement;
  /** Fills the host with the observer chips (preset places, on or off) and the "four at most" note. Call it each time the section mounts. */
  mountObservers(host: HTMLElement): void;
  addPlace(p: Place): void;
  setEnlargement(fraction: number): void;
  setDanjon(v: number): void;
  setEdgeLine(on: boolean): void;
  toggleTrueScale(): void;
  showSelenelion(kind: "margin" | "deepest"): void;
}

export function buildSections(d: EclipsePanelDeps): PanelSection[] {
  return [
    {
      id: "ec-eclipse",
      title: "Eclipse",
      icon: "moon",
      defaultOpen: true,
      controls: [
        { type: "custom", id: "ec-pick", label: "Eclipse", mount(h) { h.append(d.pickerHost); return { dispose() {} }; } },
        { type: "custom", id: "ec-readout", label: "Now", mount(h) { h.append(d.readoutRoot); return { dispose() {} }; } },
      ],
    },
    {
      id: "ec-observers",
      title: "Who is watching",
      icon: "eye",
      collapsible: true,
      defaultOpen: true,
      controls: [
        { type: "custom", id: "ec-obs-list", label: "Observers", mount(h) { d.mountObservers(h); return { dispose() {} }; } },
        { type: "place", id: "ec-add-place", label: "Add a place", value: null, onChange: d.addPlace, hint: "Up to four observers at once." },
      ],
    },
    {
      id: "ec-contacts",
      title: "Contact times",
      icon: "clock",
      collapsible: true,
      defaultOpen: false,
      controls: [{ type: "custom", id: "ec-contact-table", label: "Contacts", mount(h) { h.append(d.contactHost); return { dispose() {} }; } }],
    },
    {
      id: "ec-shadow",
      title: "Shadow and colour",
      icon: "sliders",
      collapsible: true,
      defaultOpen: true,
      controls: [
        {
          type: "slider", id: "ec-enl", label: "Allow for the Earth's atmosphere", hint: "The Earth's shadow is enlarged by this share for its air. NASA uses 1% (Danjon's rule). 0% is the bare geometric shadow, 2% an older convention.",
          min: ENLARGEMENT_RANGE.min * 100, max: ENLARGEMENT_RANGE.max * 100, step: 0.1, value: d.enlargement * 100,
          format: (v) => `${v.toFixed(1)}%`, shortFormat: (v) => `${v.toFixed(1)}%`,
          marks: [{ value: 0, label: "0%" }, { value: 1, label: "1%", emphasis: true }, { value: 2, label: "2%" }],
          snapWithin: 0.08,
          onChange: (v) => d.setEnlargement(v / 100),
        },
        {
          type: "slider", id: "ec-danjon", label: "Colour of totality (illustration)", hint: "How dark and red totality looks depends on the Earth's air at that eclipse and is not predicted. This draws the Danjon scale at the value you choose; it changes no number.",
          min: DANJON_RANGE.min, max: DANJON_RANGE.max, step: DANJON_RANGE.step, value: d.danjon,
          format: (v) => `L = ${v.toFixed(1)}: ${DANJON_WORDS[Math.min(4, Math.round(v))]}`, shortFormat: (v) => `L = ${v.toFixed(1)}`,
          marks: [0, 1, 2, 3, 4].map((m) => ({ value: m, label: String(m), emphasis: m === DANJON_RANGE.default })),
          snapWithin: 0.1,
          onChange: (v) => d.setDanjon(v),
        },
        { type: "toggle", id: "ec-edge", label: "Draw the umbra's edge as a line", value: d.edgeLine, hint: "A circle about 2.7 Moon diameters across, drawn over each Moon so the curve of the shadow's edge can be read.", onChange: (v) => d.setEdgeLine(v) },
        { type: "button", id: "ec-truescale", label: "Show true scale", variant: "secondary", icon: "expand", onClick: d.toggleTrueScale, hint: "Moves the Moon out to its real distance, with the cones at their real length, then back." },
        { type: "note", id: "ec-footnote", label: "", text: "Penumbra shading is an approximation. The colour of totality is an illustration of the Danjon scale." },
      ],
    },
    {
      id: "ec-selenelion",
      title: "Selenelion",
      icon: "sun",
      collapsible: true,
      defaultOpen: false,
      controls: [
        { type: "note", id: "ec-sel-intro", label: "", text: "A selenelion is an eclipsed Moon and the Sun both above the horizon at once. Refraction lifts each by about 34 arc-minutes at the horizon, which makes it possible." },
        { type: "button", id: "ec-sel-margin", label: "Selenelion: Sun and eclipsed Moon both up", variant: "secondary", onClick: () => d.showSelenelion("margin") },
        { type: "button", id: "ec-sel-deep", label: "Deepest eclipse with both up", variant: "ghost", onClick: () => d.showSelenelion("deepest"), hint: "At high latitude, where the Sun skims the horizon for hours." },
        { type: "custom", id: "ec-sel-card", label: "Selenelion numbers", mount(h) { h.append(d.selenelionNote, d.selenelionRoot); return { dispose() {} }; } },
      ],
    },
    {
      id: "ec-flat",
      title: "The flat model",
      icon: "flat",
      collapsible: true,
      defaultOpen: d.flatOpen,
      controls: [{ type: "custom", id: "ec-flat-card", label: "What the flat model states", mount(h) { h.append(d.flatRoot); return { dispose() {} }; } }],
    },
    d.discSection,
    d.flatMapSection,
    {
      id: "ec-across",
      title: "Shadow edge across eclipses",
      icon: "sliders",
      collapsible: true,
      defaultOpen: false,
      controls: [{ type: "custom", id: "ec-across-card", label: "Across eclipses", mount(h) { h.append(d.acrossHost); return { dispose() {} }; } }],
    },
    {
      id: "ec-photos",
      title: "What cameras record",
      icon: "image",
      collapsible: true,
      defaultOpen: true,
      controls: [{ type: "custom", id: "ec-photo-card", label: "Photographs", mount(h) { h.append(d.photosRoot); return { dispose() {} }; } }],
    },
  ];
}
