import type { Control, SharedState, Store } from "../contracts/app";
import type { FlatModelId } from "../contracts/core";
import { FLAT_MODULE_BODIES, flatSupport, type FlatBody, type FlatModuleId, type FlatSupport } from "../core/flat-model-support";
import { parseFlatModel } from "../core/flat-models";
import { METHODS_FLAT_MAPS_HREF } from "../ui/flatMapControl";
import { el } from "../ui/dom";

/**
 * Round 2 (ARCHITECTURE 6.11.9, D71): a screen shows a flat value only where the sources let it. `flatSupport(model, body)` is the gate:
 *   stated     the prediction, as now, no label;
 *   what-if    the prediction with a "What if" note (our construction, never the model's claim);
 *   not-stated no number, nothing drawn, and the line "This model doesn't say" with the reason, in place of the flat prediction.
 * Every demo that calls flatSun*, flatMoon*, flatStar* or flatAxes goes through this file (a source-scan test holds it to that).
 */

export const SAYS_NOTHING = "This model doesn\u2019t say";

/** The model the state asks for (an unset or unknown name is the monopole). */
export const modelOfState = (s: { flat: { model?: unknown } }): FlatModelId => parseFlatModel(s.flat.model);

export interface Gate {
  model: FlatModelId;
  body: FlatBody;
  support: FlatSupport;
  /** True where the value may be shown and drawn (stated or what-if). */
  shows: boolean;
  /** True where it carries the What-if note. */
  whatIf: boolean;
}

export function gateOf(model: FlatModelId | unknown, body: FlatBody): Gate {
  const support = flatSupport(model, body);
  return { model: parseFlatModel(model), body, support, shows: support.status !== "not-stated", whatIf: support.status === "what-if" };
}

/** The gate for the state's current model. */
export const gateNow = (s: { flat: { model?: unknown } }, body: FlatBody): Gate => gateOf(s.flat.model, body);

/** The reason a value is not shown, for a hint or a card: the matrix's own sentence. */
export const whyNot = (g: Gate): string => (g.support.status === "not-stated" ? g.support.why : "");

const NAME: Readonly<Record<FlatBody, string>> = Object.freeze({
  map: "the map",
  distances: "distances",
  sun: "the Sun",
  moon: "the Moon",
  "moon-face": "the Moon\u2019s face",
  stars: "the stars",
  "lit-area": "the lit area",
  "eclipse-shadow": "the eclipse shadow",
});
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const list = (xs: string[]): string => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** What the note under a screen's predictions says, for a model and the bodies the screen reads (pure: the tests read it). The monopole has none: today's panels already say what they assume. */
export interface FlatNote {
  whatIf: { bodies: FlatBody[]; rule: string } | null;
  notStated: { body: FlatBody; why: string }[];
}

export function flatNote(model: FlatModelId | unknown, bodies: readonly FlatBody[]): FlatNote {
  const id = parseFlatModel(model);
  const out: FlatNote = { whatIf: null, notStated: [] };
  if (id === "monopole") return out;
  const wi: FlatBody[] = [];
  let rule = "";
  for (const b of bodies) {
    if (b === "map") continue; // the stage chip says the map is a what-if
    const s = flatSupport(id, b);
    if (s.status === "what-if") {
      wi.push(b);
      rule = rule || s.label;
    } else if (s.status === "not-stated") out.notStated.push({ body: b, why: s.why });
  }
  if (wi.length > 0) out.whatIf = { bodies: wi, rule };
  return out;
}

/** The bodies a module reads from the flat side. */
export const bodiesOf = (m: FlatModuleId): readonly FlatBody[] => FLAT_MODULE_BODIES[m];

/** The note cards for a model and the bodies a screen reads (null on the monopole and where every cell is stated). */
export const flatNoteCard = (model: FlatModelId | unknown, bodies: readonly FlatBody[]): HTMLElement | null => card(flatNote(model, bodies));

function card(n: FlatNote): HTMLElement | null {
  if (!n.whatIf && n.notStated.length === 0) return null;
  const root = el("div", { class: "fm-notes" });
  if (n.whatIf) {
    root.append(
      el(
        "div",
        { class: "fm-pred is-whatif", role: "group", "aria-label": "What if" },
        el("div", { class: "fm-pred-head" }, el("span", { class: "fm-pred-title", text: "Flat model predicts" }), el("span", { class: "fm-chip is-whatif", text: "What if" })),
        el("p", { class: "fm-why", text: `No source gives where ${list(n.whatIf.bodies.map((b) => NAME[b]))} would be on this map. This is one reading we built so you can compare: each body above the ground point that is under it on the globe. It is our construction, not the model\u2019s claim.` }),
        el("a", { class: "link-quiet fm-more", href: METHODS_FLAT_MAPS_HREF, text: "How this construction is built" }),
      ),
    );
  }
  if (n.notStated.length > 0) {
    const none = el("div", { class: "fm-pred is-none", role: "group", "aria-label": SAYS_NOTHING });
    none.append(el("div", { class: "fm-pred-head" }, el("span", { class: "fm-pred-title", text: "Flat model predicts" }), el("span", { class: "fm-chip is-none", text: "Doesn\u2019t say" })), el("p", { class: "fm-none", text: `${SAYS_NOTHING}.` }));
    for (const x of n.notStated) none.append(el("p", { class: "fm-why", text: `${cap(NAME[x.body])}: ${x.why}` }));
    none.append(el("a", { class: "link-quiet fm-more", href: METHODS_FLAT_MAPS_HREF, text: "What the source covers" }));
    root.append(none);
  }
  return root;
}

/**
 * The note control a screen puts in its predictions section: nothing on the monopole; on another map the What-if card and the "This model doesn't say" card for the
 * bodies the screen reads. Follows the shared setting; the stage chip and pill carry the map's own label.
 */
export function flatNoteControl(state: Store<SharedState>, moduleId: FlatModuleId, bodies: readonly FlatBody[] = bodiesOf(moduleId)): Control {
  return {
    type: "custom",
    id: "fm-notes",
    label: "What the flat map says",
    mount(host) {
      const holder = el("div", {});
      host.append(holder);
      const paint = (): void => {
        const c = card(flatNote(state.get().flat.model, bodies));
        holder.replaceChildren(...(c ? [c] : []));
      };
      paint();
      const off = state.subscribe((n, p) => {
        if (n.flat.model !== p.flat.model) paint();
      });
      return { dispose: () => off() };
    },
  };
}
