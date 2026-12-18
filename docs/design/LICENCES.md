# Design assets: sources and licences

| Asset | Where | Licence | Source |
|---|---|---|---|
| Instrument Serif | `fonts/instrument-serif-400*.woff2` | SIL OFL 1.1 | Fontsource package `@fontsource/instrument-serif` (design by Rodrigo Fuenzalida, Jordan Egstad) |
| Geist (variable) | `fonts/geist-var.woff2` | SIL OFL 1.1 | Fontsource package `@fontsource-variable/geist` (Vercel) |
| Lucide icons | inlined SVG paths in the mock-ups | ISC | `lucide-static` 0.468.0 |
| Land outlines (mock-up art only) | generated SVG | Public domain | Natural Earth 110m land via `world-atlas@2.0.2` |
| Star positions (mock-up art only) | 40 real bright stars (RA, Dec) plus seeded random filler | Facts | The app uses Karan's Yale Bright Star subset |
| `assets/photo-gemini-north.jpg` | the photo card in the star trails mock-up | CC BY 4.0 | "Star Trails Above Gemini North", International Gemini Observatory / NOIRLab / NSF / AURA / T. Matsopoulos. https://commons.wikimedia.org/wiki/File:Star_Trails_Above_Gemini_North_(iotw2506a).jpg . Resized to 900 px wide (147 KB). |
| `assets/photo-eso-sunset.jpg` | the photo card in the sunrise and sunset mock-up | CC BY 4.0 | "Curious distortion of the Sun light over the Pacific Ocean (sunset 3-cc)", P. Horálek / ESO. https://commons.wikimedia.org/wiki/File:Curious_distortion_of_the_Sun_light_over_the_Pacific_Ocean_(sunset_3-cc).jpg . Resized to 900 px wide (11 KB). |
| `assets/sat/*.jpg` | the satellite frames in the Map style page | Public domain | Re-projections made for the mock-ups from "Land shallow topo 2048.jpg" (3840 px thumbnail), NASA Visible Earth, "Blue Marble: Land Surface, Shallow Water and Shaded Topography", Reto Stöckli (NASA Earth Observatory) and Robert Simmon, with MODIS, USGS and others as credited on the file page. https://visibleearth.nasa.gov/view.php?id=57752 and https://commons.wikimedia.org/wiki/File:Land_shallow_topo_2048.jpg . Mock-up only: Karan sources the app's texture. |

Artist, licence and file page of both photos were read from the Wikimedia Commons API (extmetadata), not typed from memory. If the app keeps either photo, the credit shown in the card must stay (photographer, licence, link), and the enlarged view shows the full credit.

### Demo 7, "View from here" (mock-up photos only)

| File | Photo | Author | Licence | Page | Retrieved |
|---|---|---|---|---|---|
| `assets/scale/iss64-limb-western-australia.jpg` | ISS-64, Earth's limb above Western Australia (20 Nov 2020) | NASA | Public domain | commons.wikimedia.org/wiki/File:ISS-64_Earth%27s_limb,_Western_Australia.jpg | 18 Dec 2026 |
| `assets/scale/apollo17-the-blue-marble.jpg` | The Earth seen from Apollo 17 (7 Dec 1972) | NASA / Apollo 17 crew | Public domain | commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg | 18 Dec 2026 |
| `assets/scale/dscovr-epic-earth.jpg` | The Moon crossing in front of Earth, DSCOVR EPIC (2015) | NASA, DSCOVR EPIC team | Public domain | commons.wikimedia.org/wiki/File:Globe_epc_2015198_lrg.jpg | 18 Dec 2026 |

Read from the Wikimedia Commons API (extmetadata). Shrunk to 640 to 720 px wide. These show the design only; the real photo list, with every stated altitude confirmed, is Karan's. The 29,400 km for the Apollo photo is on the Commons page and is not yet confirmed against NASA.

No third-party UI kit, component library or stock imagery is used.
