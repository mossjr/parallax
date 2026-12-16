/**
 * TEMPLATE for a new demo. Copy this folder, rename it, then add one line to ../registry.ts.
 * It compiles against the contracts, so it doubles as the contract's smoke test.
 *
 * Checklist for a new demo:
 *  1. meta.ts       (id, title, blurb, order, icon, photoDemo)  - imported eagerly by the registry, keep it tiny
 *  2. index.ts      (this file)                                 - lazy chunk, default-exports the DemoModule
 *  3. registry.ts   (one line)
 *  4. Everything you create goes through ctx.scope; everything you show on the panel is a PanelSection.
 *  5. No allocation in update(). No DOM outside ctx.panel / ctx.labels. No fetch except to /data or /photos.
 */
import type { DemoModule, DemoInstance, DemoContext, FrameInfo, PanelSection } from '../../contracts/app';
import { meta } from './meta';

function create(ctx: DemoContext): DemoInstance {
  let exposure = 0;

  const sections = (): PanelSection[] => [
    {
      id: 'template',
      title: 'Template',
      icon: 'sparkle',
      defaultOpen: true,
      controls: [
        {
          id: 'speed',
          type: 'slider',
          label: 'Speed',
          min: 1,
          max: 100,
          step: 1,
          value: 10,
          format: (v) => `${v}x`,
          onChange: (v) => ctx.state.set({ time: { ...ctx.state.get().time, rateSecPerSec: v * 60 } }),
        },
        { id: 'elapsed', type: 'readout', label: 'Elapsed', value: '0 min' },
      ],
    },
  ];

  return {
    sections,
    async enter() {
      /* load data with ctx.signal; build objects with ctx.scope.add(ctx.stage.layers.skyGlobe, mesh) */
    },
    update(f: FrameInfo) {
      exposure += f.simDt;
      ctx.panel.update('elapsed', { value: `${Math.round(exposure / 60)} min` });
    },
    exit() {},
    dispose() {},
  };
}

const demo: DemoModule = { meta, create };
export default demo;
