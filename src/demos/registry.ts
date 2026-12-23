/**
 * The ONLY place demos are listed. Adding a demo = one entry here.
 * `meta` is imported eagerly (the menu needs it); the demo code itself is a lazy chunk.
 * The template is deliberately not registered.
 */
import type { DemoEntry } from '../contracts/app';
import { meta as starTrailsMeta } from './star-trails/meta';
import { meta as sunriseMeta } from './sunrise-sunset/meta';
import { meta as moonFaceMeta } from './moon-face/meta';
import { meta as flightsMeta } from './flights/meta';
import { meta as horizonMeta } from './over-the-horizon/meta';
import { meta as eclipseMeta } from './lunar-eclipse/meta';
import { meta as scaleMeta } from './scale/meta';
import { meta as cyclonesMeta } from './cyclones/meta';
import { meta as flyoffMeta } from './flyoff/meta';
import { meta as relativeMeta } from './relative/meta';

export const demos: DemoEntry[] = [
  { meta: starTrailsMeta, load: () => import('./star-trails') },
  { meta: sunriseMeta, load: () => import('./sunrise-sunset') },
  { meta: moonFaceMeta, load: () => import('./moon-face') },
  { meta: flightsMeta, load: () => import('./flights') },
  { meta: horizonMeta, load: () => import('./over-the-horizon') },
  { meta: eclipseMeta, load: () => import('./lunar-eclipse') },
  { meta: scaleMeta, load: () => import('./scale') },
  { meta: cyclonesMeta, load: () => import('./cyclones') },
  { meta: flyoffMeta, load: () => import('./flyoff') },
  { meta: relativeMeta, load: () => import('./relative') },
];

export const demoById = (id: string): DemoEntry | undefined => demos.find((d) => d.meta.id === id);
