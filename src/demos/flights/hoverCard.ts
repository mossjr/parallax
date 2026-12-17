// Flight paths, round 2, item 3: the small card that follows the pointer over a flight path. Route and flight number, both distances, and the two numbers of the
// current comparison mode with how far each is from its reference. Text only. On a touch screen it holds still and carries a "Show this route" button.
import { fmtKm } from "../../app/units";
import { clear, el } from "../../ui/dom";
import type { CompareMode, RouteCompare } from "./compare";
import { deviationText, keyText } from "./compareView";

export interface HoverCard {
  root: HTMLElement;
  /** Fill and show it for this route; `touch` adds the select button. */
  show(c: RouteCompare, mode: CompareMode, x: number, y: number, touch: boolean): void;
  /** Follow the pointer. */
  move(x: number, y: number): void;
  hide(): void;
  readonly visible: boolean;
  /** The id of the route shown, or null. */
  readonly id: string | null;
}

export function hoverCard(onSelect: (id: string) => void): HoverCard {
  const root = el("div", { class: "fl-hover glass", role: "status", "aria-live": "off", hidden: true });
  let id: string | null = null;
  let w = 220;
  let h = 140;

  const place = (x: number, y: number, touch: boolean): void => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // right and below the pointer; flipped to the other side when it would run off the screen. A touch card sits above the finger.
    let left = x + 16;
    let top = touch ? y - h - 22 : y + 18;
    if (left + w > vw - 8) left = x - w - 16;
    if (top + h > vh - 8) top = y - h - 18;
    root.style.left = `${Math.max(8, left)}px`;
    root.style.top = `${Math.max(8, top)}px`;
  };

  return {
    root,
    get visible() {
      return !root.hidden;
    },
    get id() {
      return id;
    },
    show(c, mode, x, y, touch) {
      id = c.row.record.id;
      clear(root);
      const r = c.row.record;
      const label = mode === "airline-time" ? "Speed needed" : "Time at cruise";
      const dev = mode === "airline-time" ? "Difference from typical cruise" : "Difference from airline time";
      root.append(
        el("div", { class: "fl-hover-title" }, el("strong", { text: `${r.from} → ${r.to}` }), el("span", { text: `${r.flightNumber} · ${r.airline}` })),
        el(
          "dl",
          { class: "fl-hover-grid" },
          el("dt", {}),
          el("dd", { class: "fl-tone-globe", text: "Globe model" }),
          el("dd", { class: "fl-tone-flat", text: "Flat model" }),
          el("dt", { text: "Distance" }),
          el("dd", { text: fmtKm(c.globe.km) }),
          el("dd", { text: fmtKm(c.flat.km) }),
          el("dt", { text: label }),
          el("dd", { text: keyText(mode, c.globe) }),
          el("dd", { text: keyText(mode, c.flat) }),
          el("dt", { text: dev }),
          el("dd", { text: deviationText(mode, c.globe) }),
          el("dd", { text: deviationText(mode, c.flat) }),
        ),
      );
      root.classList.toggle("is-touch", touch);
      if (touch) {
        const b = el("button", { class: "btn btn-secondary fl-hover-select", type: "button", text: "Show this route" });
        b.addEventListener("click", () => onSelect(r.id));
        root.append(b);
      }
      root.hidden = false;
      w = root.offsetWidth || 220;
      h = root.offsetHeight || 140;
      place(x, y, touch);
    },
    move(x, y) {
      if (!root.hidden) place(x, y, root.classList.contains("is-touch"));
    },
    hide() {
      id = null;
      root.hidden = true;
    },
  };
}
