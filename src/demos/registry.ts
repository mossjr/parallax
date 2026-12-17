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

export const demos: DemoEntry[] = [
  { meta: starTrailsMeta, load: () => import('./star-trails') },
  { meta: sunriseMeta, load: () => import('./sunrise-sunset') },
  { meta: moonFaceMeta, load: () => import('./moon-face') },
  // Coming soon: listed on the menu, never opened (the shell checks meta.status), so there is no module to load yet.
  { meta: flightsMeta, load: () => Promise.reject(new Error('Flight paths is not built yet')) },
];

export const demoById = (id: string): DemoEntry | undefined => demos.find((d) => d.meta.id === id);
