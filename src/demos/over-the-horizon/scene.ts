// Demo 5 scene: STUB (Karan). Vikram replaces this file wholesale with the real renderer (design 6.6.3 to 6.6.5); index.ts only uses the API below.
// The stub draws nothing on the canvas. It keeps the last input so the module, the panel and the tests work end to end before the picture exists.
import type { DisposableScope, FrameInfo, StageApi } from "../../contracts/app";
import type { HorizonView } from "../../core/horizon";
import type { ViewMode } from "./model";

/** Everything the picture needs, from one place: the HorizonView is the same object the readout card uses, so the two cannot disagree. */
export interface SceneInput {
  view: HorizonView;
  objectId: string;
  /** Horizontal field of view of each panel, degrees. */
  lensHFovDeg: number;
  /** 1, 10, 100, 1000 or "fit": vertical scale of the profile strip (the strip must print it whenever it is not 1). */
  exaggeration: number | "fit";
  /** Draw a thin dashed line in each panel where the other model would cut the target. */
  showOtherCut: boolean;
  /** Two panels (both), or one. */
  mode: ViewMode;
}

export interface SceneAttach {
  stage: StageApi;
  /** A positioned div above the canvas and below the panel (pointer-events none). The profile strip and the angular ruler live here. */
  overlayRoot: HTMLElement;
  scope: DisposableScope;
}

export class HorizonScene {
  input: SceneInput | null = null;
  attached = false;
  /** Width in CSS pixels of one panel (the readout card uses it for "N pixels tall at this lens"). */
  panelWidthPx(): number {
    return typeof window === "undefined" ? 720 : Math.max(240, Math.round(window.innerWidth * (this.input?.mode === "both" ? 0.31 : 0.62)));
  }
  /** Called once on enter. Create the insets with stage.addInset (stage.setMainPassEnabled(false) first) and register cleanup on scope. */
  attach(a: SceneAttach): void {
    this.attached = true;
    void a;
  }
  /** Called whenever a control, the lens or the sail-away distance changes. Cheap; rebuild matrices here, not per frame. */
  setInput(i: SceneInput): void {
    this.input = i;
  }
  /** Every frame. No allocation. */
  update(f: FrameInfo): void {
    void f;
  }
  dispose(): void {
    this.attached = false;
  }
}
