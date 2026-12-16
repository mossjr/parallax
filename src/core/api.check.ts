// Compile-time proof that src/core implements the contract: a missing or mistyped function fails `tsc`.
import type { SkyCoreApi } from "../contracts/core";
import * as core from "./index";

export const _check: SkyCoreApi = core;
