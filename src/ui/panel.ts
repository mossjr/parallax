import type { Control, Disposable, PanelHandle, PanelSection } from "../contracts/app";
import { clear, el, nextId } from "./dom";
import { icon } from "./icons";
import { trackMap } from "./marks";

type Patch = {
  value?: string | number | boolean;
  label?: string;
  disabled?: boolean;
  /** Take the whole control out of the panel (and out of the tab order) without rebuilding it. */
  hidden?: boolean;
  /** A readout row whose flat body is not stated (Aditya, flat-states): the row keeps its label, the value says "This model doesn't say" in quieter type with a hollow dot. */
  none?: boolean;
  /** Replace the small print under the control. */
  /** null takes the small print away (a reason that no longer applies must not stay under the control). */
  hint?: string | null;
  /** A hairline sweeps along the top of the control while something it asked for is loading. */
  busy?: boolean;
  /** A small "Try again" style button under the hint; null removes it. */
  action?: { label: string; onClick: () => void } | null;
};

interface Bound {
  control: Control;
  root: HTMLElement;
  apply(patch: Patch): void;
  dispose?: () => void;
}

interface SectionView {
  data: PanelSection;
  root: HTMLElement;
  header: HTMLButtonElement;
  body: HTMLElement;
  bead: HTMLButtonElement;
  open: boolean;
}

const fmtDefault = (v: number): string => String(v);

/** Renders PanelSection[] (the declarative contract) into the right-hand liquid-glass panel. Text only goes in through textContent. */
export class Panel implements PanelHandle {
  readonly root: HTMLElement;
  private rail: HTMLElement;
  private bodyEl: HTMLElement;
  private titleEl: HTMLElement;
  private toggleBtn: HTMLButtonElement;
  private backBtn: HTMLButtonElement;
  private sections = new Map<string, SectionView>();
  private order: string[] = [];
  private bound = new Map<string, Bound>();
  private pending = new Map<string, Patch>();
  private raf = 0;
  private collapsed = false;
  private openState = new Map<string, boolean>();
  private disposables: Disposable[] = [];
  onCollapseChange: ((collapsed: boolean) => void) | null = null;

  /** `footerExtra` sits under the studio line (the shell passes the Support link; the panel itself knows nothing about it). */
  constructor(title = "Controls", footerExtra?: HTMLElement) {
    this.titleEl = el("h2", { class: "panel-title", text: title });
    this.backBtn = el("button", { class: "bead bead-small panel-back", type: "button", "aria-label": "Back to the menu" }, icon("back", 18));
    this.backBtn.hidden = true;
    this.toggleBtn = el("button", { class: "bead bead-small", type: "button", "aria-label": "Collapse controls", "aria-expanded": "true", "aria-controls": "panel-body" });
    this.toggleBtn.append(icon("chevronRight", 18));
    this.toggleBtn.addEventListener("click", () => this.setCollapsed(!this.collapsed));
    this.rail = el("div", { class: "panel-rail", role: "toolbar", "aria-label": "Control sections", "aria-orientation": "vertical" });
    this.bodyEl = el("div", { class: "panel-body", id: "panel-body" });
    // a soft fade at the bottom edge while there is more below
    const more = (): void => {
      this.bodyEl.classList.toggle("has-more", this.bodyEl.scrollHeight - this.bodyEl.scrollTop - this.bodyEl.clientHeight > 6);
    };
    this.bodyEl.addEventListener("scroll", more, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(more);
      ro.observe(this.bodyEl);
      new MutationObserver(more).observe(this.bodyEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    }
    this.root = el(
      "aside",
      { class: "panel glass", "aria-label": "Controls" },
      el("div", { class: "panel-sheen", "aria-hidden": "true" }),
      el("header", { class: "panel-head" }, this.backBtn, this.titleEl, this.toggleBtn),
      this.rail,
      this.bodyEl,
      el("footer", { class: "panel-foot" }, el("span", { text: "A Serious Goose Media app" }), footerExtra),
    );
  }

  setTitle(t: string): void {
    this.titleEl.textContent = t;
  }

  /** Puts a back arrow at the left of the header. */
  setBack(onBack: () => void): void {
    this.backBtn.hidden = false;
    this.backBtn.addEventListener("click", onBack);
  }

  get isCollapsed(): boolean {
    return this.collapsed;
  }

  setCollapsed(c: boolean): void {
    this.collapsed = c;
    this.root.classList.toggle("is-collapsed", c);
    this.toggleBtn.setAttribute("aria-expanded", String(!c));
    this.toggleBtn.setAttribute("aria-label", c ? "Expand controls" : "Collapse controls");
    this.bodyEl.toggleAttribute("inert", c);
    this.onCollapseChange?.(c);
    if (!c) requestAnimationFrame(() => this.layoutAll());
  }

  /** Replace everything on the panel (used when a demo starts or ends). */
  mount(sections: PanelSection[]): void {
    this.teardown();
    this.order = sections.map((s) => s.id);
    let primaries = 0;
    for (const s of sections) {
      for (const c of s.controls) if (c.type === "button" && c.variant === "primary") primaries++;
      this.addSection(s);
    }
    if (primaries > 1) console.warn(`Panel: ${primaries} primary buttons on one panel; the contract allows one.`);
    requestAnimationFrame(() => this.layoutAll());
  }

  clearAll(): void {
    this.teardown();
    this.order = [];
  }

  private teardown(): void {
    for (const b of this.bound.values()) b.dispose?.();
    for (const d of this.disposables) d.dispose();
    this.bound.clear();
    this.disposables = [];
    this.sections.clear();
    clear(this.bodyEl);
    clear(this.rail);
  }

  private addSection(s: PanelSection, before?: HTMLElement): SectionView {
    const prevOpen = this.openState.get(s.id);
    const open = prevOpen ?? (s.defaultOpen ?? false);
    const headerId = nextId("ps-h");
    const bodyId = nextId("ps-b");
    const header = el("button", { class: "section-head", type: "button", id: headerId, "aria-expanded": String(open), "aria-controls": bodyId }, icon(s.icon, 18), el("span", { class: "section-title", text: s.title }), icon("chevronDown", 16));
    const body = el("div", { class: "section-body", id: bodyId, role: "region", "aria-labelledby": headerId });
    if (!open) body.setAttribute("hidden", "");
    const root = el("section", { class: "section", "data-section": s.id }, header, body);
    if (s.collapsible === false) header.classList.add("is-fixed");
    const bead = el("button", { class: "bead", type: "button", "aria-label": s.title, title: s.title }, icon(s.icon, 20));
    const view: SectionView = { data: s, root, header, body, bead, open };
    header.addEventListener("click", () => {
      if (s.collapsible === false) return;
      this.toggleSection(s.id, !view.open);
    });
    bead.addEventListener("click", () => {
      this.setCollapsed(false);
      this.toggleSection(s.id, true);
      requestAnimationFrame(() => root.scrollIntoView({ block: "nearest", behavior: "auto" }));
    });
    for (const c of s.controls) {
      const b = this.build(c);
      this.bound.set(c.id, b);
      body.append(b.root);
    }
    if (before) {
      this.bodyEl.insertBefore(root, before);
    } else {
      this.bodyEl.append(root);
      this.rail.append(bead);
    }
    this.sections.set(s.id, view);
    return view;
  }

  setSectionOpen(id: string, open: boolean): void {
    this.toggleSection(id, open);
  }

  private toggleSection(id: string, open: boolean): void {
    const v = this.sections.get(id);
    if (!v) return;
    v.open = open;
    this.openState.set(id, open);
    v.header.setAttribute("aria-expanded", String(open));
    v.body.toggleAttribute("hidden", !open);
    v.root.classList.toggle("is-open", open);
    if (open) requestAnimationFrame(() => this.layoutAll());
    v.data.onToggle?.(open);
  }

  // ---- PanelHandle

  update(controlId: string, patch: Patch): void {
    const prev = this.pending.get(controlId);
    this.pending.set(controlId, { ...prev, ...patch });
    if (!this.raf) this.raf = requestAnimationFrame(() => this.flush());
  }

  private flush(): void {
    this.raf = 0;
    for (const [id, patch] of this.pending) {
      const b = this.bound.get(id);
      if (!b) continue;
      b.apply(patch);
      this.applyCommon(b.root, patch);
    }
    this.pending.clear();
  }

  private applyCommon(root: HTMLElement, p: Patch): void {
    if (p.hidden !== undefined) {
      root.hidden = p.hidden;
      requestAnimationFrame(() => this.layoutAll());
    }
    if (p.busy !== undefined) root.classList.toggle("is-busy", p.busy);
    if (p.none !== undefined) root.classList.toggle("is-none", p.none);
    // a readout whose value is the plain "This model doesn't say" takes the quiet row (Aditya, flat-states): no screen has to remember to ask
    else if (typeof p.value === "string" && root.classList.contains("readout")) root.classList.toggle("is-none", p.value === "This model doesn\u2019t say");
    if (p.hint === null) root.querySelector<HTMLElement>(":scope > .hint")?.remove();
    else if (p.hint !== undefined) {
      let h = root.querySelector<HTMLElement>(":scope > .hint");
      if (!h) {
        h = el("p", { class: "hint" });
        root.append(h);
      }
      h.textContent = p.hint;
    }
    if (p.action !== undefined) {
      root.querySelector(":scope > .hint-action")?.remove();
      if (p.action) {
        const a = p.action;
        const btn = el("button", { class: "btn btn-ghost hint-action", type: "button", text: a.label });
        btn.addEventListener("click", () => a.onClick());
        root.append(btn);
      }
    }
  }

  replaceSection(section: PanelSection): void {
    const old = this.sections.get(section.id);
    if (!old) return;
    for (const c of old.data.controls) {
      this.bound.get(c.id)?.dispose?.();
      this.bound.delete(c.id);
    }
    const next = old.root.nextElementSibling as HTMLElement | null;
    old.root.remove();
    old.bead.remove();
    this.sections.delete(section.id);
    const v = this.addSection(section, next ?? undefined);
    // keep the bead in the same place on the rail
    const idx = this.order.indexOf(section.id);
    const beads = [...this.rail.children];
    if (idx >= 0 && idx < beads.length) this.rail.insertBefore(v.bead, beads[idx] ?? null);
    else this.rail.append(v.bead);
    v.root.classList.toggle("is-open", v.open);
    requestAnimationFrame(() => this.layoutAll());
  }

  // ---- layout of the sliding pills (needs real sizes)

  private layoutFns = new Set<() => void>();
  private layoutAll(): void {
    this.layoutFns.forEach((f) => f());
  }

  // ---- controls

  private build(c: Control): Bound {
    switch (c.type) {
      case "segmented":
        return this.segmented(c);
      case "slider":
        return this.slider(c);
      case "toggle":
        return this.toggle(c);
      case "button":
        return this.button(c);
      case "datetime":
        return this.datetime(c);
      case "readout":
        return this.readout(c);
      case "note":
        return this.note(c);
      case "custom":
        return this.custom(c);
      case "place":
        return this.placePicker(c);
    }
  }

  /** Set by the shell: mounts the place-search combobox (it needs the core, which the panel does not know about). */
  mountPlaceSearch: ((host: HTMLElement, o: { current(): string; onChange(cb: () => void): () => void; onChoose(p: import("../contracts/core").Place): void; chosenText(p: import("../contracts/core").Place): string }) => Disposable) | null = null;

  private placePicker(c: Extract<Control, { type: "place" }>): Bound {
    const listeners = new Set<() => void>();
    let name = c.value?.name ?? "Choose a place";
    const shown = el("span", { class: "place-now", text: name });
    const root = el("div", { class: "field place-picker", role: "group", "aria-label": c.label }, el("div", { class: "field-label" }, el("span", { text: c.label }), shown));
    const buttons: { b: HTMLButtonElement; p: import("../contracts/core").Place }[] = [];
    const paint = (): void => {
      for (const { b, p } of buttons) b.setAttribute("aria-pressed", String(p.name === name));
    };
    if (c.presets?.length) {
      const row = el("div", { class: "chips" });
      for (const p of c.presets) {
        const b = el("button", { class: "chip-btn place-chip", type: "button", "aria-pressed": "false", text: p.name });
        b.addEventListener("click", () => c.onChange(p));
        buttons.push({ b, p });
        row.append(b);
      }
      root.append(row);
    }
    const host = el("div", { class: "custom" });
    root.append(host);
    const search = this.mountPlaceSearch?.(host, {
      current: () => name,
      onChange: (cb) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      onChoose: (p) => c.onChange(p),
      chosenText: (p) => `${c.label}: ${p.name}.`,
    });
    if (c.hint) root.append(el("p", { class: "hint", text: c.hint }));
    paint();
    const apply = (p: Patch): void => {
      if (typeof p.value === "string") {
        name = p.value;
        shown.textContent = name;
        paint();
        for (const l of listeners) l();
      }
      if (p.disabled !== undefined) {
        root.querySelectorAll("button, input").forEach((x) => ((x as HTMLButtonElement).disabled = !!p.disabled));
      }
    };
    if (c.disabled) apply({ disabled: true });
    return { control: c, root, apply, dispose: () => search?.dispose() };
  }

  private field(c: Control, input: HTMLElement, extra?: HTMLElement): { root: HTMLElement; hintEl: HTMLElement | null } {
    const hintEl = c.hint ? el("p", { class: "hint", id: nextId("hint"), text: c.hint }) : null;
    if (hintEl) input.setAttribute("aria-describedby", hintEl.id);
    const root = el("div", { class: "field" }, extra, input, hintEl);
    return { root, hintEl };
  }

  private segmented(c: Extract<Control, { type: "segmented" }>): Bound {
    let value = c.value;
    const group = el("div", { class: "seg", role: "radiogroup", "aria-label": c.label });
    const pill = el("span", { class: "seg-pill", "aria-hidden": "true" });
    group.append(pill);
    const buttons = c.options.map((o) => {
      const b = el("button", { class: "seg-opt", type: "button", role: "radio", "data-value": o.value, "aria-checked": "false" }, o.icon && icon(o.icon, 16), el("span", { text: o.label }));
      b.addEventListener("click", () => select(o.value, true));
      return b;
    });
    group.append(...buttons);
    // The pill is placed by CSS alone: the options are equal columns, so it is one column wide (--n columns) and shifts by whole
    // widths of itself (--i). Nothing is measured, so it cannot be wrong after a collapse, a resize, a font load or a hidden section.
    group.style.setProperty("--n", String(c.options.length));
    const paint = () => {
      buttons.forEach((b) => {
        const on = b.dataset.value === value;
        b.setAttribute("aria-checked", String(on));
        b.tabIndex = on ? 0 : -1;
      });
      group.style.setProperty("--i", String(Math.max(0, c.options.findIndex((o) => o.value === value))));
    };
    const select = (v: string, user: boolean) => {
      if (v === value) return;
      value = v;
      paint();
      if (user) c.onChange(v);
    };
    group.addEventListener("keydown", (e) => {
      const i = c.options.findIndex((o) => o.value === value);
      let n = -1;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % c.options.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + c.options.length) % c.options.length;
      if (n >= 0) {
        e.preventDefault();
        select(c.options[n]!.value, true);
        buttons[n]!.focus();
      }
    });
    paint();
    const segLabel = el("div", { class: "field-label", text: c.label });
    const { root } = this.field(c, group, segLabel);
    const apply = (p: Patch) => {
      if (typeof p.value === "string") select(p.value, false);
      if (p.label !== undefined) { segLabel.textContent = p.label; group.setAttribute("aria-label", p.label); }
      if (p.disabled !== undefined) buttons.forEach((b) => (b.disabled = !!p.disabled));
    };
    if (c.disabled) apply({ disabled: true });
    return { control: c, root, apply };
  }

  private slider(c: Extract<Control, { type: "slider" }>): Bound {
    if (c.marks && c.marks.length >= 2) return this.markedSlider(c, c.marks);
    const fmt = c.format ?? fmtDefault;
    const id = nextId("sl");
    const out = el("output", { class: "slider-out", for: id, text: fmt(c.value) });
    const input = el("input", { class: "slider", type: "range", id, min: c.min, max: c.max, step: c.step, "aria-valuetext": fmt(c.value) });
    input.value = String(c.value);
    const paint = () => {
      const v = Number(input.value);
      const f = (v - c.min) / (c.max - c.min || 1);
      input.style.setProperty("--fill", `${Math.max(0, Math.min(1, f)) * 100}%`);
      out.textContent = fmt(v);
      input.setAttribute("aria-valuetext", fmt(v));
    };
    input.addEventListener("input", () => {
      paint();
      c.onChange(Number(input.value));
    });
    paint();
    const label = el("label", { class: "field-label", for: id }, el("span", { text: c.label }), out);
    const { root } = this.field(c, input, label);
    const apply = (p: Patch) => {
      if (typeof p.value === "number") {
        input.value = String(p.value);
        paint();
      }
      if (p.disabled !== undefined) input.disabled = !!p.disabled;
    };
    if (c.disabled) input.disabled = true;
    return { control: c, root, apply };
  }

  /**
   * A slider with labelled marks on the track (the lens). The marks are equally spaced when `marksEvenly` is set, with the value running
   * piecewise-linearly between them, so a narrow telephoto end is not crushed against the left. The thumb sticks to a mark within
   * `snapWithin` value units or a few pixels (Alt held bypasses it). Arrow keys step by 1, PageUp and PageDown jump between marks, and each
   * mark's label is a button that jumps straight to it. `format` gives the live readout, shown on its own line under the track.
   */
  private markedSlider(c: Extract<Control, { type: "slider" }>, marksIn: NonNullable<Extract<Control, { type: "slider" }>["marks"]>): Bound {
    const marks = [...marksIn].sort((a, b) => a.value - b.value);
    const n = marks.length;
    const evenly = !!c.marksEvenly;
    const fmt = c.format ?? fmtDefault;
    const id = nextId("sl");
    const STEPS = 1000;
    const clampV = (v: number): number => Math.max(c.min, Math.min(c.max, v));
    const track = trackMap(marks, c.min, c.max, evenly);
    const toPos = track.toPos;
    const fromPos = track.fromPos;
    let value = clampV(c.value);
    let alt = false;
    const out = el("output", { class: "slider-out", for: id });
    const readout = el("p", { class: "slider-readout", "aria-hidden": "true" });
    const input = el("input", { class: "slider", type: "range", id, min: 0, max: STEPS, step: 1 });
    const tickRow = el("div", { class: "slider-ticks", role: "group", "aria-label": `${c.label} marks` });
    const ticks = marks.map((m) => {
      const pos0 = toPos(m.value);
      const t = el("button", { class: `slider-tick${m.emphasis ? " is-emph" : ""}${pos0 <= 0 ? " is-first" : ""}${pos0 >= 1 ? " is-last" : ""}`, type: "button", title: m.detail ?? m.label, "aria-label": m.detail ?? m.label }, el("span", { class: "slider-tick-text", text: m.label }));
      t.style.setProperty("--p", String(toPos(m.value)));
      t.addEventListener("click", () => set(m.value, true));
      tickRow.append(t);
      return t;
    });
    const paint = (): void => {
      const pos = toPos(value);
      input.value = String(Math.round(pos * STEPS));
      input.style.setProperty("--fill", `${pos * 100}%`);
      out.textContent = c.shortFormat ? c.shortFormat(value) : `${Math.round(value)}\u00b0`;
      readout.textContent = fmt(value);
      input.setAttribute("aria-valuetext", fmt(value));
      const on = marks.findIndex((m) => Math.abs(m.value - value) < (c.max - c.min) * 0.003);
      ticks.forEach((t, i) => t.classList.toggle("is-on", i === on));
    };
    const set = (v: number, fire: boolean): void => {
      value = clampV(v);
      paint();
      if (fire) c.onChange(value);
    };
    const snap = (v: number): number => (alt ? v : track.snap(v, c.snapWithin, 7, input.getBoundingClientRect().width || 280) ?? v);
    input.addEventListener("pointerdown", (e) => (alt = e.altKey));
    input.addEventListener("pointermove", (e) => (alt = e.altKey));
    input.addEventListener("input", () => set(snap(fromPos(Number(input.value) / STEPS)), true));
    input.addEventListener("keydown", (e) => {
      alt = e.altKey;
      const k = e.key;
      let next: number | null = null;
      if (k === "ArrowLeft" || k === "ArrowDown") next = value - c.step * (e.shiftKey ? 10 : 1);
      else if (k === "ArrowRight" || k === "ArrowUp") next = value + c.step * (e.shiftKey ? 10 : 1);
      else if (k === "PageUp" || k === "PageDown") {
        const up = k === "PageUp";
        const cand = up ? marks.find((m) => m.value > value + 0.5) : [...marks].reverse().find((m) => m.value < value - 0.5);
        next = cand ? cand.value : up ? marks[n - 1]!.value : marks[0]!.value;
      } else if (k === "Home") next = marks[0]!.value;
      else if (k === "End") next = marks[n - 1]!.value;
      if (next === null) return;
      e.preventDefault();
      set(next, true);
    });
    const label = el("label", { class: "field-label", for: id }, el("span", { text: c.label }), out);
    const wrap = el("div", { class: "slider-marked" }, input, tickRow, readout);
    const { root } = this.field(c, wrap, label);
    paint();
    // Mark labels that would run into each other are hidden (the tick and its button stay): the default and the two ends win, then the rest in order.
    const declutter = (): void => {
      if (tickRow.getBoundingClientRect().width < 40) return;
      const order = ticks.map((_t, i) => i).sort((a, b) => rank(ticks[a]!) - rank(ticks[b]!) || a - b);
      const kept: DOMRect[] = [];
      for (const i of order) {
        const t = ticks[i]!;
        t.classList.remove("is-crowded");
        const r = t.getBoundingClientRect();
        if (kept.some((k) => r.left < k.right + 6 && r.right > k.left - 6)) t.classList.add("is-crowded");
        else kept.push(r);
      }
    };
    const rank = (t: HTMLElement): number => (t.classList.contains("is-emph") ? 0 : t.classList.contains("is-first") || t.classList.contains("is-last") ? 1 : 2);
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(declutter).observe(tickRow);
    const apply = (p: Patch) => {
      if (typeof p.value === "number") set(p.value, false);
      if (p.disabled !== undefined) input.disabled = !!p.disabled;
    };
    if (c.disabled) input.disabled = true;
    return { control: c, root, apply };
  }

  private toggle(c: Extract<Control, { type: "toggle" }>): Bound {
    let value = c.value;
    const id = nextId("tg");
    const btn = el("button", { class: "switch", type: "button", role: "switch", id, "aria-checked": String(value) }, el("span", { class: "switch-knob", "aria-hidden": "true" }));
    const labelEl = el("label", { class: "toggle-label", for: id, text: c.label });
    btn.addEventListener("click", () => {
      value = !value;
      btn.setAttribute("aria-checked", String(value));
      c.onChange(value);
    });
    const hintEl = c.hint ? el("p", { class: "hint", id: nextId("hint"), text: c.hint }) : null;
    if (hintEl) btn.setAttribute("aria-describedby", hintEl.id);
    const root = el("div", { class: "field field-row" }, labelEl, btn, hintEl);
    const apply = (p: Patch) => {
      if (typeof p.value === "boolean") {
        value = p.value;
        btn.setAttribute("aria-checked", String(value));
      }
      if (p.disabled !== undefined) btn.disabled = !!p.disabled;
    };
    if (c.disabled) btn.disabled = true;
    return { control: c, root, apply };
  }

  private button(c: Extract<Control, { type: "button" }>): Bound {
    const text = el("span", { text: c.label });
    const btn = el("button", { class: `btn btn-${c.variant}`, type: "button" }, c.icon && icon(c.icon, 18), text);
    btn.addEventListener("click", () => c.onClick());
    const hintEl = c.hint ? el("p", { class: "hint", id: nextId("hint"), text: c.hint }) : null;
    if (hintEl) btn.setAttribute("aria-describedby", hintEl.id);
    const root = el("div", { class: "field" }, btn, hintEl);
    const apply = (p: Patch) => {
      if (p.label !== undefined) text.textContent = p.label;
      if (p.disabled !== undefined) btn.disabled = !!p.disabled;
    };
    if (c.disabled) btn.disabled = true;
    return { control: c, root, apply };
  }

  private datetime(c: Extract<Control, { type: "datetime" }>): Bound {
    // Date and time of day are edited in the place's own zone (c.timeZone), so a Brisbane sunset reads as Brisbane time.
    const zone = c.timeZone;
    const dateId = nextId("dt");
    const timeId = nextId("tm");
    const date = el("input", { class: "input", type: "date", id: dateId, "aria-label": `${c.label}, date` });
    const out = el("output", { class: "slider-out", for: timeId });
    const time = el("input", { class: "slider", type: "range", id: timeId, min: 0, max: 1439, step: 1, "aria-label": `${c.label}, time of day` });
    let value = c.value;
    const paint = () => {
      const p = zonedParts(value, zone);
      date.value = `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
      const mins = p.h * 60 + p.mi;
      time.value = String(mins);
      time.style.setProperty("--fill", `${(mins / 1439) * 100}%`);
      out.textContent = `${pad(p.h)}:${pad(p.mi)}`;
    };
    const commit = () => {
      const [y, mo, d] = date.value.split("-").map(Number);
      if (!y || !mo || !d) return;
      const mins = Number(time.value);
      value = fromZoned(y, mo, d, Math.floor(mins / 60), mins % 60, zone);
      paint();
      c.onChange(value);
    };
    date.addEventListener("change", commit);
    time.addEventListener("input", commit);
    paint();
    const label = el("div", { class: "field-label" }, el("span", { text: c.label }), out);
    const hintEl = c.hint ? el("p", { class: "hint", text: c.hint }) : null;
    const root = el("div", { class: "field" }, label, date, time, hintEl);
    const apply = (p: Patch) => {
      if (typeof p.value === "number") {
        value = p.value;
        paint();
      }
      if (p.disabled !== undefined) date.disabled = time.disabled = !!p.disabled;
    };
    return { control: c, root, apply };
  }

  private readout(c: Extract<Control, { type: "readout" }>): Bound {
    const val = el("span", { class: "readout-val", text: c.value });
    const unit = el("span", { class: "readout-unit", text: c.unit ?? "" });
    const lab = el("span", { class: "readout-label", text: c.label });
    const root = el("div", { class: `readout tone-${c.tone ?? "default"}`, role: "group" }, el("span", { class: "tone-dot", "aria-hidden": "true" }), lab, el("span", { class: "readout-right" }, val, unit));
    const apply = (p: Patch) => {
      if (p.value !== undefined) val.textContent = String(p.value);
      if (p.label !== undefined) lab.textContent = p.label;
    };
    return { control: c, root, apply };
  }

  private note(c: Extract<Control, { type: "note" }>): Bound {
    const p = el("p", { class: "note", text: c.text });
    return { control: c, root: p, apply: (x) => void (x.value !== undefined && (p.textContent = String(x.value))) };
  }

  private custom(c: Extract<Control, { type: "custom" }>): Bound {
    const host = el("div", { class: "custom" });
    const d = c.mount(host);
    return { control: c, root: host, apply: () => {}, dispose: () => d.dispose() };
  }
}

// ---- time-zone helpers (Intl only, no library)

const pad = (n: number): string => String(n).padStart(2, "0");

export function zonedParts(epochMs: number, timeZone?: string): { y: number; mo: number; d: number; h: number; mi: number } {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(epochMs))) if (p.type !== "literal") o[p.type] = Number(p.value);
  return { y: o["year"]!, mo: o["month"]!, d: o["day"]!, h: o["hour"]! % 24, mi: o["minute"]! };
}

/** Epoch ms of a wall-clock time in a zone. Two passes handle zones whose offset differs at that date. */
export function fromZoned(y: number, mo: number, d: number, h: number, mi: number, timeZone?: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(t, timeZone);
    const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
    t += guess - asUtc;
  }
  return t;
}
