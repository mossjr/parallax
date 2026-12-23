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

/** For a label: true while the flat map is showing and the body is a What-if on it (the label turns dashed and says "what if"; the ring follows). */
export const whatIfLabel =
  (body: FlatBody) =>
  (f: { morph: number; state: { flat: { model?: unknown } } }): boolean =>
    f.morph >= 0.5 && flatSupport(parseFlatModel(f.state.flat.model), body).status === "what-if";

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
  "cyclone-cause": "the cause of the spin",
  "air-stationary": "the air on a disc that is not turning",
  "air-spinning": "the air on a disc that turns",
  "sun-season": "the Sun\u2019s path through the year",
  "moon-tilt": "the tilt of the Moon\u2019s path",
  "moon-axis": "the Moon\u2019s axis",
  "eclipse-rarity": "why eclipses are rare",
  "fall-cause": "why things fall",
  "air-stays": "why the air stays",
  "spin-push": "the push from a turning disc",
});
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const lower1 = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

/* ------------------------------------------------------------------ the state rows (Aditya, docs/design/flat-states.html) */

/** What a row of the state block says about a body on this map: a construction of ours (What if), a stated rule with a part that is ours (Ours), or nothing (Doesn't say). */
export type FlatRowState = "stated" | "what-if" | "ours" | "none";
export interface FlatRow {
  state: FlatRowState;
  body: FlatBody;
  /** The bold lead: "The Sun\u2019s position". */
  title: string;
  /** The sentence after it, from the matrix's own `why` / `label` / `notStated`. */
  text: string;
}

const TITLE_WHATIF: Readonly<Partial<Record<FlatBody, string>>> = { sun: "The Sun\u2019s position", moon: "The Moon\u2019s position", stars: "Star paths" };
const TITLE_NONE: Readonly<Partial<Record<FlatBody, string>>> = {
  sun: "The Sun",
  moon: "The Moon",
  "moon-face": "The Moon\u2019s face",
  "lit-area": "Where the light reaches",
  "eclipse-shadow": "The Earth\u2019s shadow on the Moon",
  stars: "The stars",
};
/** The stated part of a rule that also has a part of ours, in words (claims `flat.bipolar.centres.*`, Zetetes 1918): shown as a Stated row above its Ours row. */
const STATED_LINE: Readonly<Partial<Record<FlatModelId, Partial<Record<FlatBody, { title: string; text: string }>>>>> = {
  bipolar: { stars: { title: "The two centres", text: "the stars of the north turn about the north centre, those of the south about the south centre." } },
};
const OURS_TITLE: Readonly<Partial<Record<FlatBody, string>>> = { stars: "The stars\u2019 height", sun: "The Sun\u2019s height", moon: "The Moon\u2019s height", map: "The map\u2019s scale" };

/** The rows for a model and the bodies a screen reads, in the screen's own order. None on the monopole (its panels already say what they assume). */
export function flatRows(model: FlatModelId | unknown, bodies: readonly FlatBody[]): FlatRow[] {
  const id = parseFlatModel(model);
  if (id === "monopole") return [];
  const rows: FlatRow[] = [];
  for (const b of bodies) {
    if (b === "map") continue; // the stage chip says the map is a what-if (D67)
    const s = flatSupport(id, b);
    if (s.status === "what-if") {
      rows.push({ state: "what-if", body: b, title: TITLE_WHATIF[b] ?? cap(NAME[b]), text: `no source gives it. Shown as ${s.label}. Our construction, not the model\u2019s claim.` });
    } else if (s.status === "not-stated") {
      rows.push({ state: "none", body: b, title: TITLE_NONE[b] ?? cap(NAME[b]), text: lower1(s.why) });
    } else if (s.notStated) {
      const st = STATED_LINE[id]?.[b];
      if (st) rows.push({ state: "stated", body: b, title: st.title, text: st.text });
      rows.push({ state: "ours", body: b, title: OURS_TITLE[b] ?? cap(NAME[b]), text: `no source gives one: ${s.notStated}. Set in the flat model\u2019s own parameters.` });
    }
  }
  return rows;
}

const CHIP: Readonly<Record<FlatRowState, { cls: string; text: string }>> = {
  stated: { cls: "is-stated", text: "Stated" },
  "what-if": { cls: "is-whatif", text: "What if" },
  ours: { cls: "is-ours", text: "Ours" },
  none: { cls: "is-none", text: "Doesn\u2019t say" },
};

/** One .fm-state block: first child of a section body (the markup contract at the top of docs/design/flat-states.css). null where there is nothing to say. */
export function flatStateBlock(model: FlatModelId | unknown, bodies: readonly FlatBody[]): HTMLElement | null {
  const rows = flatRows(model, bodies);
  if (rows.length === 0) return null;
  const ul = el("ul", {});
  for (const r of rows) {
    ul.append(el("li", { class: "fm-state-row" }, el("span", { class: `fm-chip ${CHIP[r.state].cls}`, text: CHIP[r.state].text }), el("span", {}, el("b", { text: `${r.title}:` }), ` ${r.text}`)));
  }
  return el("div", { class: "fm-state", role: "group", "aria-label": "What this map\u2019s sources say here" }, ul, el("a", { class: "link-quiet fm-more", href: METHODS_FLAT_MAPS_HREF, text: "What each source covers" }));
}

/** Kept for the screens that name it: the block for a model and bodies (null where nothing is to be said). */
export const flatNoteCard = flatStateBlock;

/**
 * The stage's one notice (.fm-st-note) for the bodies a screen does not draw on this map: "The Sun and where its light reaches: this model doesn't say, so neither is drawn."
 * The wording follows Aditya's design; the Moon's face alone has no notice (the inset's own card says it).
 */
export function stageNotice(model: FlatModelId | unknown, bodies: readonly FlatBody[]): string | null {
  const id = parseFlatModel(model);
  if (id === "monopole") return null;
  const none = new Set(bodies.filter((b) => b !== "map" && flatSupport(id, b).status === "not-stated"));
  const SAYS = "this model doesn\u2019t say";
  // the Earth's shadow, with or without the Sun and the Moon
  if (none.has("sun") && none.has("moon") && none.has("eclipse-shadow")) return `The Sun, the Moon and the Earth\u2019s shadow: ${SAYS}, so none is drawn.`;
  if (none.has("eclipse-shadow") && !none.has("sun") && !none.has("moon")) return `The Earth\u2019s shadow on the Moon: ${SAYS}, so none is drawn.`;
  if (none.has("sun") && none.has("lit-area")) return `The Sun and where its light reaches: ${SAYS}, so neither is drawn.`;
  if (none.has("lit-area") && !none.has("sun")) return `Where the light reaches: ${SAYS}, so no lit area or terminator is drawn.`;
  if (none.has("moon") && none.has("moon-face")) return `The Moon and its face: ${SAYS}, so neither is drawn.`;
  if (none.has("sun")) return `The Sun: ${SAYS}, so it is not drawn.`;
  if (none.has("moon")) return `The Moon: ${SAYS}, so it is not drawn.`;
  return null;
}

/** The bodies a screen reads, in the screen's order. */
export const bodiesOf = (m: FlatModuleId): readonly FlatBody[] => FLAT_MODULE_BODIES[m];

/** What is said about a screen on a map, as data (the older shape, kept for the tests). */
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
    if (b === "map") continue;
    const s = flatSupport(id, b);
    if (s.status === "what-if") {
      wi.push(b);
      rule = rule || s.label;
    } else if (s.status === "not-stated") out.notStated.push({ body: b, why: s.why });
  }
  if (wi.length > 0) out.whatIf = { bodies: wi, rule };
  return out;
}

/**
 * The state block as a panel control: the FIRST control of the section that carries a screen's flat predictions. Nothing on the monopole; on another map one row per body that is
 * What if, Ours or Doesn't say. Follows the shared setting.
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
        const c = flatStateBlock(state.get().flat.model, bodies);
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

/* ------------------------------------------------------------------ parameter sections that would feed a prediction that is not there */

/**
 * A parameter section whose sliders feed a prediction the map does not have is replaced by one line, not greyed out (Aditya: "a disabled control invites the question why";
 * the settings are kept, so switching back restores them). `rules(model)` says which control ids to hide and the line to show in their place (null: show them all).
 */
export interface UnusedRule {
  hide: readonly string[];
  line: string | null;
}

const KEPT = "Your settings are kept for the other maps.";
const mapWord = (id: FlatModelId): string => (id === "bipolar" ? "Bi-polar" : id === "periodic" ? "Pac-Man" : id === "plane" ? "plane" : "monopole");

/** Sunrise and sunset, "Flat model: the sun": the Sun's sliders feed nothing where the Sun is not placed; the light radius feeds nothing where no lit area is stated. */
export function sunParamsRule(id: FlatModelId): UnusedRule {
  if (flatSupport(id, "sun").status !== "not-stated") {
    return flatSupport(id, "lit-area").status === "not-stated"
      ? { hide: ["p-light-r"], line: `Light radius is not used by the ${mapWord(id)} map: no source gives a lit area, so there is no circle of light to size. ${KEPT}` }
      : { hide: [], line: null };
  }
  return { hide: ["params-note", "p-sun-h", "p-sun-d", "p-light-r", "p-reset"], line: `Not used by the ${mapWord(id)} map: no source gives the Sun\u2019s hour-by-hour path or a lit area, so there is nothing to adjust. ${KEPT}` };
}

/** Moon face, "Flat model: the Moon": nothing to set where the Moon is not placed; only the face choice drops where no face is stated. */
export function moonParamsRule(id: FlatModelId): UnusedRule {
  if (flatSupport(id, "moon").status === "not-stated") {
    return { hide: ["params-note", "p-moon-h", "p-moon-d", "p-moon-magnify", "p-moon-face", "p-moon-reset"], line: `Not used by the ${mapWord(id)} map: no source places the Moon, so there is nothing to adjust. ${KEPT}` };
  }
  if (flatSupport(id, "moon-face").status === "not-stated") return { hide: ["p-moon-face"], line: `Which way the face points is not used by the ${mapWord(id)} map: no source gives a face rule here. ${KEPT}` };
  return { hide: [], line: null };
}

/** Moon face, "Scale and face": the lock is a What-if made for the monopole's centre, which these maps do not have. Wilson mode still works. */
export function moonLockRule(id: FlatModelId): UnusedRule {
  if (flatSupport(id, "moon-face").status !== "not-stated") return { hide: [], line: null };
  return {
    hide: ["lock-note", "face-lock", "lock-place", "lock-angle", "lock-far"],
    line: "Not used by this map: no source gives the Moon\u2019s face here, so there is nothing to lock. The lock is a What if made for the monopole\u2019s centre, which this map doesn\u2019t have. Wilson mode still works.",
  };
}

/** The unused-line control: a paragraph that follows the shared setting and hides the listed controls through the panel. */
export function unusedLineControl(state: Store<SharedState>, panel: { update(id: string, p: { hidden?: boolean }): void }, id: string, rules: (model: FlatModelId) => UnusedRule, allIds: readonly string[]): Control {
  return {
    type: "custom",
    id,
    label: "Not used by this map",
    mount(host) {
      const p = el("p", { class: "note fm-unused", hidden: "" });
      host.append(p);
      const apply = (): void => {
        const r = rules(parseFlatModel(state.get().flat.model));
        p.hidden = r.line === null;
        p.textContent = r.line ?? "";
        const hide = new Set(r.hide);
        for (const cid of allIds) panel.update(cid, { hidden: hide.has(cid) });
      };
      requestAnimationFrame(apply);
      apply();
      const off = state.subscribe((n, pr) => {
        if (n.flat.model !== pr.flat.model) apply();
      });
      return { dispose: () => off() };
    },
  };
}
