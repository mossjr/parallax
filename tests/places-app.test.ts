import { describe, expect, it } from "vitest";
import { HERVEY_BAY, quickPlaceAt, quickPlaceGroups, toPlace } from "../src/app/places";
import { QUICK_PLACES, findQuickPlace } from "../src/core/places";

describe("app quick places: one list for every demo", () => {
  it("groups in Kyle's order and keeps every entry once", () => {
    const g = quickPlaceGroups();
    expect(g.map((x) => x.label)).toEqual(["Poles & equator", "Cities", "Observatories"]);
    expect(g.flatMap((x) => x.places.map((p) => p.quick.id))).toEqual(QUICK_PLACES.map((q) => q.id));
  });

  it("Hervey Bay is the start place, at the listed coordinates", () => {
    const q = findQuickPlace("hervey-bay")!;
    expect(HERVEY_BAY.name).toBe("Hervey Bay");
    expect(HERVEY_BAY.lat).toBe(q.lat);
    expect(HERVEY_BAY.lon).toBe(q.lon);
    expect(quickPlaceAt(HERVEY_BAY.lat, HERVEY_BAY.lon)?.id).toBe("hervey-bay");
  });

  it("splits a label into a short name and the rest", () => {
    expect(toPlace(findQuickPlace("calgary")!)).toMatchObject({ name: "Calgary", region: "Alberta, Canada" });
    expect(toPlace(findQuickPlace("south-pole")!)).toMatchObject({ name: "South Pole", region: "Amundsen–Scott Station" });
    expect(toPlace(findQuickPlace("quito")!)).toMatchObject({ name: "Quito", region: "Ecuador (equator)" });
    expect(toPlace(findQuickPlace("north-pole")!).name).toBe("North Pole");
  });

  it("the poles are the geographic ones", () => {
    expect(toPlace(findQuickPlace("north-pole")!).lat).toBe(90);
    expect(toPlace(findQuickPlace("south-pole")!).lat).toBe(-90);
  });
});
