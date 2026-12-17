# Third-party material

Parallax's own code is MIT (see `LICENSE`, which covers the source code of this repository only). Everything below keeps its own licence and credit, and the music in `public/audio` is by Kyle Davis under CC BY 4.0 (see `public/audio/LICENSE.md`). The in-app Credits screen shows the same credits.

## Software (dependencies)
| Package | Licence |
|---|---|
| three.js | MIT |
| topojson-client | ISC |
| world-atlas (Natural Earth coastlines, see Data) | ISC (package); the data is public domain |
| Vite, Vitest, TypeScript (build and test tools, not shipped) | MIT / MIT / Apache-2.0 |

## Fonts (self-hosted, SIL Open Font License 1.1)
- Instrument Serif (Instrument).
- Geist (Vercel).

## Data
- **Star positions**: Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren, 1991), via the Astronomical Data Center / CDS (catalogue V/50). Freely distributed, credited. Subset to magnitude 6, J2000, in `public/data/stars.json`.
- **Coastlines**: Natural Earth (public domain), via the world-atlas package.
- **Place search**: Open-Meteo geocoding API (https://open-meteo.com), which uses GeoNames data, licensed CC BY 4.0. The page sends the text you type to Open-Meteo, and nothing else.
- **Observed size of the Sun**: NASA Sun Fact Sheet (NSSDCA), https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html (a published figure, cited, not a copied file).

## Imagery
- **Satellite map** (`public/earth/blue-marble.jpg`): Blue Marble: Next Generation with Topography and Bathymetry, July 2004, NASA Earth Observatory. NASA content is generally not subject to copyright in the United States; see the NASA Images and Media Usage Guidelines (https://www.nasa.gov/nasa-brand-center/images-and-media/). Resampled to 4096x2048 and recompressed; colours unchanged; metadata removed. NASA does not endorse this project.
- **Photographs** (`public/photos/`): each file keeps its author's licence. Resized and recompressed; camera metadata removed; no other changes. The details are also in `public/photos/photos.json`.

| File | Author | Licence | Source |
|---|---|---|---|
| trails-paranal-both-poles.jpg | ESO/Stéphane Guisard | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Trailing_stars_above_Paranal.jpg |
| trails-paranal-equator.jpg | R. Wesson/ESO | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Celestial_equator_above_Paranal_(img_2189-cc).jpg |
| trails-polaris-45n.jpg | Kevin Hadley | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Star_trails_Polaris.JPG |
| trails-maunakea-polaris.jpg | International Gemini Observatory/NOIRLab/NSF/AURA/T. Matsopoulos | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Star_Trails_Above_Gemini_North_(iotw2506a).jpg |
| trails-atacama-south-pole.jpg | A. Duro/ESO | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:All_In_A_Spin_Star_trail.jpg |
| trails-crux-taranaki.jpg | Dave Young from New Zealand | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Star_trails_of_the_crux_and_pointer_stars_(12019407863).jpg |
| sunset-hervey-bay.jpg | Greg Schechter from San Francisco, USA | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Hervey_Bay_Sunset_-_Flickr_-_GregTheBusker.jpg |
| sunset-urangan-pier.jpg | MCAspire | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:UranganPierSunset.JPG |
| sunset-la-silla-pacific.jpg | P. Horálek/ESO | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Curious_distortion_of_the_Sun_light_over_the_Pacific_Ocean_(sunset_3-cc).jpg |
| moon-nz-2009.jpg | Dave Young from New Zealand | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Luna_-_waxing_gibbous_moon_(3779922157).jpg |
| moon-nz-2013.jpg | Dave Young from New Zealand | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Luna_-_28.05.13_(8866076262).jpg |
| moon-sussex-2025.jpg | sagesolar | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Moon_resting_in_a_pale_blue_sky.jpg |
| moon-canada-2004.jpg | Martin Cathrae from Charlottetown, PE, Canada | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Moon_-_Flickr_-_Martin_Cathrae.jpg |

Licence texts: CC BY 4.0 https://creativecommons.org/licenses/by/4.0, CC BY 3.0 https://creativecommons.org/licenses/by/3.0, CC BY 2.0 https://creativecommons.org/licenses/by/2.0, CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0, CC BY-SA 2.0 https://creativecommons.org/licenses/by-sa/2.0.

**Share-alike note:** `trails-polaris-45n.jpg` is CC BY-SA 3.0 and `moon-canada-2004.jpg` is CC BY-SA 2.0. If you redistribute or adapt those photographs, keep them under the same licence. That condition applies to those photographs only, not to the code.

- **Moon map** (`public/moon/moon-color.jpg`): NASA's Scientific Visualization Studio, CGI Moon Kit (SVS 4720). Visualizer: Ernie Wright (USRA). Scientist: Noah Petro (NASA/GSFC). Data: Lunar Reconnaissance Orbiter Camera (LROC) wide-angle mosaic, Arizona State University; LOLA laser altimeter albedo for the polar fill. https://science.nasa.gov/svs/cgi-moon-kit/ . NASA content is generally not subject to copyright in the United States (NASA Images and Media Usage Guidelines). The picture is unmodified (metadata removed). The source page says the map is optimised for aesthetics, not science. NASA does not endorse this project.

## Music
Original music by **Kyle Davis**, licensed **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0). Credit: "Music by Kyle Davis, from Parallax". Free to use, share and adapt, including commercially, with credit. Details in `public/audio/LICENSE.md`.
