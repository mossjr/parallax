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

### Demo 7, "View from here" (mock-up photographs)

The 15 photographs in `assets/scale/` and the records in `gen/scale_photos.json` are Karan's, copied unchanged from `public/photos/` and `public/photos/photos.json` on `origin/scale` (7ce50f1). Author, licence, licence address, source page, the changes made and the date each was checked are in the records, and are what the card and the enlarged view show. The wording and licence notes are in `docs/SCALE-PHOTOS.md` on that branch (CC BY 2.0 and 3.0, CC BY-SA 2.0 and 4.0, public domain for NASA and one U.S. Army photograph). Nothing on this page was added to them.

### Demo 7, the Mariana Trench cut (data, not an image)

`gen/trench_gebco2020.json`: 112 elevation values read on 18 Dec 2026 from the GEBCO_2020 Grid (GEBCO Compilation Group, 15 arc-second global bathymetry) along 142.592° E, 10.20° N to 12.50° N, through the Open Topo Data public API (opentopodata.org, dataset gebco2020). GEBCO places the grid in the public domain on condition that the source is acknowledged, that it is not used to suggest any official status or endorsement by GEBCO, the IHO or the IOC, and that it is not misrepresented (terms: dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/GEBCO_Grid_terms_of_use.pdf). The values are not smoothed or edited. The credit line the page uses is "GEBCO_2020 Grid". The grid's DOI has not been checked, so it is not quoted. The depth of Challenger Deep, 10,935 m (±6 m at 95%), is NOAA's 2020 submersible result, from the record Karan's data already cites.

No third-party UI kit, component library or stock imagery is used.
