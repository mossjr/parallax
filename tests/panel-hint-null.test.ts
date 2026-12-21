// @vitest-environment jsdom
// A reason under a readout that no longer applies must go away when the map changes (Siddharth's stale-on-switch check): hint null removes the small print.
import { describe, expect, it } from "vitest";
import { Panel } from "../src/ui/panel";

const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

describe("panel readout hints", () => {
  it("a hint set for one map is removed again by hint: null, and a readout's own first hint is replaced, not stacked", async () => {
    const panel = new Panel("t");
    document.body.append(panel.root);
    panel.mount([{ id: "s", title: "S", icon: "sliders", defaultOpen: true, controls: [{ type: "readout", id: "r", label: "R", value: "…" }] }]);
    const hints = (): string[] => [...panel.root.querySelectorAll("#s .hint, .hint")].map((h) => h.textContent ?? "");
    expect(hints()).toEqual([]);
    panel.update("r", { value: "x", hint: "The sources say nothing here." });
    await frame();
    expect(hints()).toEqual(["The sources say nothing here."]);
    panel.update("r", { hint: "Another reason." });
    await frame();
    expect(hints()).toEqual(["Another reason."]);
    panel.update("r", { value: "5", hint: null });
    await frame();
    expect(hints()).toEqual([]);
    panel.update("r", { value: "6", hint: null }); // nothing to remove: no error
    await frame();
    expect(hints()).toEqual([]);
  });
});
