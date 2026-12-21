import type { Control, PanelSection, SharedState, Store } from "../contracts/app";
import type { FlatModelId } from "../contracts/core";
import type { FlatModelBinding } from "../app/flatModel";
import { FLAT_MODEL_IDS, parseFlatModel } from "../core/flat-models";
import { METHODS_HREF } from "../app/credits";
import { el, nextId } from "./dom";
import { flatMapSvg } from "./flatMapIcons";

/**
 * The flat-map selector (ARCHITECTURE 6.11, design docs/design/flat-map.html): one shared setting, four radio cards.
 *   - `flatMapSection`: the panel section "Flat map" for the screens that draw on the chosen map (meta.flatMaps).
 *   - `buildFlatMapRow`: the Settings sheet's row (View group, after Default lens).
 * Both read and write the same value through the binding (app/flatModel.ts), so they stay in step. Text only through textContent; the drawings are parsed static SVG.
 */

export const FLAT_MAP_TITLE = "Flat map";
const ONLY_FLAT = "Used by the flat model only. The globe model does not depend on it.";
/** Round 1: only Flight paths draws on the chosen map. Said plainly, so a person never wonders why another demo still shows the disc. */
export const FLAT_MAP_INTRO =
  "The flat model has more than one published map. This picks the one the flat side uses. It does not change the globe model. Flight paths uses it; the other demos still draw the monopole disc.";
/** The Methods page's section on the flat maps. (A test pins this to the page's own id; importing it here would put the whole Methods text in the app bundle.) */
export const FLAT_MAPS_ANCHOR = "flat-maps";
export const METHODS_FLAT_MAPS_HREF = `${METHODS_HREF}#${FLAT_MAPS_ANCHOR}`;

/** The standing layout line under the cards (D67): while a map no source lays out is chosen, it says so, with the way to Methods. Empty for the monopole. */
export function buildLayoutLine(): { root: HTMLElement; paint(id: FlatModelId): void } {
  const chip = el("span", { class: "fm-chip is-whatif", text: "What if" });
  const text = el("span", {});
  const root = el("p", { class: "fm-layout", hidden: "" }, chip, text);
  return {
    root,
    paint(id) {
      const wi = FLAT_MAP_WHAT_IF[id];
      root.hidden = wi === null;
      if (wi === null) return;
      text.textContent = `No source gives this layout: ${wi.layout}. `;
      text.append(el("a", { class: "link-quiet", href: METHODS_FLAT_MAPS_HREF, text: "Methods" }));
    },
  };
}

export interface FlatMapOption {
  id: FlatModelId;
  name: string;
  line: string;
  /** The header's short value, and the stage pill's name for the map. */
  short: string;
}

/** The four maps, in the design's order and words (Aditya; the names and one-liners are hers until Karan's research text replaces them). */
export const FLAT_MAP_OPTIONS: readonly FlatMapOption[] = Object.freeze([
  { id: "monopole", name: "Monopole disc", line: "North Pole at the centre. The map used so far.", short: "Monopole disc" },
  { id: "bipolar", name: "Bi-polar", line: "A north and a south centre. The layout is a what if.", short: "Bi-polar" },
  { id: "periodic", name: "\u201cPac-Man\u201d rectangle", line: "East\u2013west wraps around. The rectangle is a what if.", short: "\u201cPac-Man\u201d rectangle" },
  { id: "plane", name: "Infinite plane", line: "No rim; the plane goes on. The map is a what if.", short: "Infinite plane" },
]);

export const flatMapName = (id: FlatModelId): string => FLAT_MAP_OPTIONS.find((o) => o.id === id)?.short ?? "Monopole disc";

/** The "What if" chip on the stage (D67): a layout no source states is itself a what-if. The monopole shows none. */
export const FLAT_MAP_WHAT_IF: Readonly<Record<FlatModelId, { chip: string; layout: string; detail: string } | null>> = Object.freeze({
  monopole: null,
  bipolar: { chip: "What if: two-disc layout", layout: "two-disc layout", detail: "Two centres are in the sources; the layout of the two discs is our construction." },
  periodic: { chip: "What if: periodic rectangle", layout: "periodic rectangle", detail: "No source draws a rectangle. Nesbit\u2019s own shape is a diamond. This is our construction." },
  plane: { chip: "What if: no rim", layout: "no rim", detail: "Only one sentence in the sources says the plane is infinite. The map drawn here is our construction." },
});

/** The radio group: four cards, arrow keys move and select (a radio group), the selected one has a ring and a filled dot so it never depends on colour. */
export function buildFlatMapGroup(current: () => FlatModelId, choose: (id: FlatModelId) => void, label: string, grid = false): { root: HTMLElement; paint(): void } {
  const root = el("div", { class: `fm-group${grid ? " is-grid" : ""}`, role: "radiogroup", "aria-label": label, id: nextId("fm-g") });
  const btns = FLAT_MAP_OPTIONS.map((o) => {
    const svg = flatMapSvg("thumb", o.id, 48);
    svg.setAttribute("class", "fm-thumb");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const b = el(
      "button",
      { class: "fm-opt", type: "button", role: "radio", "aria-checked": "false", tabindex: "-1" },
      svg as unknown as HTMLElement,
      el("span", { class: "fm-text" }, el("span", { class: "fm-name", text: o.name }), el("span", { class: "fm-line", text: o.line })),
      el("span", { class: "fm-radio", "aria-hidden": "true" }),
    );
    b.addEventListener("click", () => choose(o.id));
    root.append(b);
    return b;
  });
  const paint = (): void => {
    const cur = current();
    btns.forEach((b, i) => {
      const on = FLAT_MAP_OPTIONS[i]!.id === cur;
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
  };
  root.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    const d = k === "ArrowRight" || k === "ArrowDown" ? 1 : k === "ArrowLeft" || k === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = FLAT_MODEL_IDS.indexOf(current());
    const n = FLAT_MAP_OPTIONS[(i + d + FLAT_MAP_OPTIONS.length) % FLAT_MAP_OPTIONS.length]!;
    choose(n.id);
    btns[FLAT_MAP_OPTIONS.indexOf(n)]!.focus();
  });
  paint();
  return { root, paint };
}

/** The panel section "Flat map". Folded by default and after the demo's own parameters; the header carries the map's name (Clay) and its icon when it is not the monopole. */
export function flatMapSection(state: Store<SharedState>, binding: FlatModelBinding | null, o: { defaultOpen?: boolean } = {}): PanelSection {
  const current = (): FlatModelId => parseFlatModel(state.get().flat.model);
  const controls: Control[] = [
    {
      type: "custom",
      id: "fm-only",
      label: "Used by",
      mount(h) {
        h.append(el("p", { class: "ds-only", text: ONLY_FLAT }));
        return { dispose() {} };
      },
    },
    {
      type: "custom",
      id: "fm-group",
      label: FLAT_MAP_TITLE,
      mount(host) {
        const g = buildFlatMapGroup(current, (id) => binding?.choose(id), FLAT_MAP_TITLE);
        const layout = buildLayoutLine();
        host.append(g.root, layout.root, el("p", { class: "ds-only", text: FLAT_MAP_INTRO }));
        const paint = (): void => {
          g.paint();
          const id = current();
          layout.paint(id);
          const head = host.closest(".section")?.querySelector<HTMLElement>(".section-head");
          if (head) {
            let v = head.querySelector<HTMLElement>(".section-value");
            if (!v) {
              v = el("span", { class: "section-value" });
              head.insertBefore(v, head.lastElementChild);
            }
            v.textContent = flatMapName(id);
            v.classList.toggle("is-changed", id !== "monopole");
            // the header's icon follows the choice
            const first = head.firstElementChild;
            if (first && first.tagName.toLowerCase() === "svg") {
              const icon = flatMapSvg("icon", id, 18);
              icon.setAttribute("class", "fm-icon");
              first.replaceWith(icon);
            }
          }
        };
        const off = state.subscribe((n, p) => {
          if (n.flat.model !== p.flat.model) paint();
        });
        requestAnimationFrame(paint);
        paint();
        return { dispose: () => off() };
      },
    },
  ];
  return { id: "flat-map", title: FLAT_MAP_TITLE, icon: "flat", collapsible: true, defaultOpen: o.defaultOpen ?? false, controls };
}

/** The Settings sheet's row: the same four cards, two columns from 480 px, one column on a phone. */
export function buildFlatMapRow(state: Store<SharedState>, binding: FlatModelBinding): { root: HTMLElement; dispose(): void } {
  const nameId = nextId("st-r");
  const current = (): FlatModelId => parseFlatModel(state.get().flat.model);
  const g = buildFlatMapGroup(current, (id) => binding.choose(id), FLAT_MAP_TITLE, true);
  const layout = buildLayoutLine();
  const root = el(
    "div",
    { class: "st-row is-stacked" },
    el("div", { class: "st-label" }, el("span", { class: "st-name", id: nameId, text: FLAT_MAP_TITLE }), el("span", { class: "st-hint", text: `${FLAT_MAP_INTRO} The same setting as the Flat map section in each demo.` })),
    g.root,
    layout.root,
  );
  g.root.setAttribute("aria-labelledby", nameId);
  g.root.removeAttribute("aria-label");
  const paintAll = (): void => {
    g.paint();
    layout.paint(current());
  };
  paintAll();
  const off = state.subscribe((n, p) => {
    if (n.flat.model !== p.flat.model) paintAll();
  });
  root.addEventListener("focusin", paintAll);
  return {
    root,
    dispose() {
      off();
      root.remove();
    },
  };
}
