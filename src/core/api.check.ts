// Compile-time proof that src/core implements the contract: a missing or mistyped function fails `tsc`.
import type { LensApi, MoonCoreApi, SkyCoreApi } from "../contracts/core";
import type { FlightsCoreApi } from "./flights-types";
import * as core from "./index";

export const _check: SkyCoreApi = core;
// SkyCoreApi extends MoonCoreApi, so the line above already covers the Moon; this one is explicit so a future split cannot lose it.
export const _checkMoon: MoonCoreApi = core;
export const _checkLens: LensApi = core;
export const _checkFlights: FlightsCoreApi = core;
