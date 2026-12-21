import type * as THREE from "three";
import * as T from "three";
import type { FrameInfo, LabelApi, LabelSpec } from "../contracts/app";
import { el } from "../ui/dom";

interface Entry {
  spec: LabelSpec;
  node: HTMLElement;
  visible: boolean;
}

const MAX_LABELS = 40;

/** DOM labels (crisp text) positioned each frame from an anchor the demo supplies, in the same space the active camera renders in. */
export class LabelLayer implements LabelApi {
  readonly root = el("div", { class: "labels", "aria-hidden": "true" });
  private entries = new Map<string, Entry>();
  private v = new T.Vector3();

  set(spec: LabelSpec): void {
    const old = this.entries.get(spec.id);
    if (!old && this.entries.size >= MAX_LABELS) return;
    const node = old?.node ?? el("div", { class: `label kind-${spec.kind}` });
    node.className = `label kind-${spec.kind}`;
    node.textContent = "";
    node.append(...(spec.text ? [el("span", { text: spec.text })] : []));
    node.classList.toggle("is-ring", !spec.text);
    if (spec.detail) node.append(el("small", { text: spec.detail }));
    if (!old) {
      node.style.display = "none";
      this.root.append(node);
    }
    this.entries.set(spec.id, { spec, node, visible: old?.visible ?? false });
  }

  remove(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    e.node.remove();
    this.entries.delete(id);
  }

  clear(): void {
    for (const e of this.entries.values()) e.node.remove();
    this.entries.clear();
  }

  /** `project` is the stage's one mapping from the scene to the picture (it follows the lens, fisheye included): true when the point is in front. */
  update(project: (p: THREE.Vector3, out: THREE.Vector3) => boolean, f: FrameInfo, width: number, height: number, hidden?: (p: THREE.Vector3) => boolean): void {
    for (const e of this.entries.values()) {
      const ok = e.spec.anchor(this.v, f);
      if (e.spec.whatIf) e.node.classList.toggle("is-whatif", ok && e.spec.whatIf(f));
      let show = ok;
      let x = 0;
      let y = 0;
      if (ok) {
        const behindEarth = hidden?.(this.v) === true; // a label on the far side of the globe must not draw through it (PX-16)
        const front = project(this.v, this.v) && !behindEarth;
        show = front && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.05;
        x = (this.v.x * 0.5 + 0.5) * width;
        y = (-this.v.y * 0.5 + 0.5) * height;
      }
      if (show) {
        const ringed = e.spec.kind === "star" || e.spec.kind === "pole";
        const place = !ringed ? "translate(-50%, -100%)" : e.spec.text ? "translate(18px, -50%)" : "translate(-50%, -50%)";
        e.node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${place}`;
        if (!e.visible) e.node.style.display = "";
      } else if (e.visible) e.node.style.display = "none";
      e.visible = show;
    }
  }
}
