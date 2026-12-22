import { describe, expect, it } from "vitest";
import { dayOfYear, fmtDayOfYear } from "../src/demos/sunrise-sunset/index";

describe("Sunrise & sunset date slider", () => {
  it("counts whole days from 1 January", () => {
    expect(dayOfYear(Date.UTC(2026, 0, 1, 0, 0))).toBe(0);
    expect(dayOfYear(Date.UTC(2026, 0, 1, 23, 59))).toBe(0);
    expect(dayOfYear(Date.UTC(2026, 11, 31, 12))).toBe(364);
    expect(dayOfYear(Date.UTC(2028, 11, 31, 12))).toBe(365);
  });
  it("moving the slider shifts whole days, so the clock time is unchanged", () => {
    const t = Date.UTC(2026, 11, 22, 3, 17);
    const shifted = t + (172 - dayOfYear(t)) * 86_400_000;
    expect(new Date(shifted).getUTCHours()).toBe(3);
    expect(new Date(shifted).getUTCMinutes()).toBe(17);
    expect(dayOfYear(shifted)).toBe(172);
  });
  it("labels the date in the place's time zone", () => {
    const t = Date.UTC(2026, 11, 21, 20, 0); // 22 Dec 6am in Brisbane
    expect(fmtDayOfYear(t, dayOfYear(t), "Australia/Brisbane")).toMatch(/22 Dec/);
  });
});
