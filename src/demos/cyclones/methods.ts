// Methods & sources text for Demo 8, "Spinning air". First draft by Karan from the sources and the code; Vikram owns the wording (ARCHITECTURE 6.12). Numbers come from the constants the app uses. Pure data.
// Listed on the Methods page (scripts/build-methods.ts, METHODS_DEMOS in src/app/methods-render.ts); tests/cyclone-methods-page.test.ts reads the built page.
import type { MethodsBlock } from "../../contracts/app";
import { OMEGA_RAD_S, SIDEREAL_DAY_S, TC_MIN_LATITUDE_DEG, TC_MIN_LATITUDE_FROM_SOURCES_DEG, inertialPeriodHours } from "../../core/cyclone";
import { SEED_LIFE } from "../../core/air";
import { cycEntryId } from "../../core/cyclone-sources";
import { STORMS } from "../../core/cyclone-storms";

const c = cycEntryId;
const fixed = (x: number, d = 2): string => x.toFixed(d);

export const methods: MethodsBlock = {
  demoId: "cyclones",
  summary:
    "This demo shows a thin layer of air on a spinning globe. You spin the globe by hand and watch the air lag and swirl, then switch to Earth's own rate and drop a low-pressure centre to see which way the air turns on each side of the equator. It draws a toy: it shows what the Coriolis effect does to moving air, at sizes chosen so you can see them, and it is not a weather model.",
  globe: [
    {
      text: "On the globe model the ground turns once per sidereal day, eastward, and the air is carried along only by friction with the ground. Air that moves relative to the ground is turned to the right in the Northern Hemisphere and to the left in the Southern, and the effect is zero on the equator. NOAA's Hurricane Research Division says the force \"deflects movement of air to the right coming from the Northern hemisphere and to the left coming from the Southern hemisphere\", and that it is \"zero at the equator\".",
      sources: [c("cyclone.coriolis.noaa"), c("cyclone.coriolis.zero")],
    },
    {
      text: "The observed rule: tropical cyclones turn counter-clockwise in the Northern Hemisphere and clockwise in the Southern. NOAA and the Australian Bureau of Meteorology both say so, and the demo's four recorded storms agree (Katrina and Haiyan counter-clockwise, Yasi and Catarina clockwise).",
      sources: [c("cyclone.rotation.noaa"), c("cyclone.rotation.bom")],
    },
    {
      text: "No storm forms near the equator, where the effect is smallest. NOAA gives \"at least 300 miles\" from it, and the Bureau says cyclones do not typically form \"within about 500 km of the equator\". The demo uses 5 degrees of latitude and does not let you seed a storm closer than that.",
      sources: [c("cyclone.equator.noaa"), c("cyclone.equator.bom")],
    },
  ],
  flat: [
    {
      text: "On the flat model the Earth is a disc that is not turning. The Flat Earth Society's wiki says the stars move relative to a fixed Earth and that the Earth is not rotating, so with no turn there is no Coriolis term: the demo's default on the disc is air that runs into a low and out again with no preferred spin. The wiki also accepts the observed directions (\"generally true\") and gives a different cause in words: Kelvin waves, a strong easterly current at the equator (the Equatorial Counter Current) between westerly currents to its north and south, and oppositely rotating vortexes made by friction. It gives no equation, speed or latitude rule, so the demo shows that account as stated and does not calculate it; the air it draws on the disc is ours.",
      sources: [c("cyclone.flat.stationary"), c("cyclone.flat.notrotating"), c("cyclone.flat.directions"), c("cyclone.flat.cause"), c("cyclone.flat.counter"), c("cyclone.flat.vortex")],
    },
    {
      text: "A second, labelled \"What if\" setting turns the disc about its centre once a sidereal day, counter-clockwise seen from above. No source says the disc turns; the setting shows what the same rotating-frame physics gives on a disc: the Coriolis term is the same everywhere, so every storm on it turns the same way, whatever its place. On the bi-polar and wrap-around maps no source gives a rotation centre or a flow, so no air is drawn there.",
      sources: [c("cyclone.flat.stationary")],
    },
    {
      text: "The observed spin by hemisphere and the recorded storm tracks are observations, so they are shown on every map; they are not a prediction of any model.",
      sources: [c("cyclone.rotation.noaa"), c("cyclone.rotation.bom")],
    },
  ],
  params: [
    { label: "Spin rate of the Earth in Simulate reality", unit: "rad/s", default: OMEGA_RAD_S, basis: "measured", why: `One turn per sidereal day (${SIDEREAL_DAY_S.toLocaleString("en-US")} s). The picture runs faster than real time by a stated factor, so a day takes a few seconds.`, sources: ["globe-sidereal-day"] },
    { label: "Smallest latitude for a storm", unit: "degrees", default: TC_MIN_LATITUDE_DEG, basis: "commonly-cited", why: `The sources give distances, not an angle: 300 miles is ${fixed(TC_MIN_LATITUDE_FROM_SOURCES_DEG.noaa)} degrees of latitude and 500 km is ${fixed(TC_MIN_LATITUDE_FROM_SOURCES_DEG.bom)}. 5 degrees rounds both up. Closer than that, a seed is refused.`, sources: [c("cyclone.equator.noaa"), c("cyclone.equator.bom")] },
    { label: "Width of the storm seed (the toy size)", unit: "radians of arc", default: 0.1, basis: "ours", why: "About 640 km on the real Earth's scale, drawn larger than the core of a real storm so it can be seen. A narrower seed would spin the same way, with fewer parcels inside it." },
    { label: "Wind the seed is sized for", unit: "Omega x R", default: 0.1, basis: "ours", why: "A strong but plainly visible wind, about 46 m/s in the real Earth's units. The seed's depth is set so a balanced wind of this size would blow at 20 degrees of latitude; at other latitudes the same seed gives a different wind." },
    { label: "How long a seed lives (sim days)", default: `${SEED_LIFE.rampDays} to build, ${SEED_LIFE.holdDays} steady, ${SEED_LIFE.fillDays} to fill`, basis: "ours", why: "Chosen so a spin has time to form. The fill time shortens as the Coriolis effect gets weaker, so a seed near the equator fills almost at once and no vortex forms." },
    { label: "Friction between the air and the ground", unit: "per second, in units of Omega", default: 0.9, basis: "ours", why: "Drags the air toward the ground's own motion. A stronger value makes the air follow the ground more closely; a weaker one lets it slosh for longer." },
    { label: "Storm tracks", default: STORMS.map((s) => `${s.name} ${s.track.length} points`).join("; "), basis: "measured", why: "Six-hourly positions copied from the agencies' best-track files (NHC HURDAT2 for Katrina; IBTrACS for Haiyan, Yasi and Catarina), with winds as recorded. Tests compare every point with the raw lines.", sources: ["cy-hurdat2", "cy-ibtracs"] },
    { label: "Storm winds shown", default: "the one-minute average, with the regional ten-minute figure beside it", basis: "measured", why: "The US centres (NHC, JTWC) average the wind over one minute; the Japanese, Australian and Fijian centres over ten minutes, so their numbers are lower for the same storm.", sources: ["cy-ibtracs"] },
  ],
  maths: {
    plain:
      "Each parcel of air is a point on a sphere with a velocity relative to the ground. The ground turns, so the parcel's path relative to the ground curves: that is the Coriolis effect, and it is exactly a turn of the velocity about the local vertical at a rate f. The Reference control only moves the camera: in the Space view the globe turns in front of you, and the air is still drawn as it moves over the ground, so the storms look the same in both views, as weather satellites see them.",
    formulas: [
      { label: "Coriolis parameter", text: "f = 2 Ω sin(latitude)", where: `Ω is the ground's spin, ${OMEGA_RAD_S.toExponential(4)} rad/s for the Earth; f is positive in the north (the air turns right), negative in the south, zero on the equator` },
      { label: "Motion of a parcel in the ground's frame", text: "dw/dt = −f (p × w) − γ w − (dΩ/dt × p) − ∇Φ", where: "p is the parcel's position (a unit vector), w its velocity relative to the ground, γ the friction, dΩ/dt the change of the spin while you spin the globe, Φ the storm seed's pressure bowl. The first term is exact: it turns w about p" },
      { label: "Inertial circle", text: "T = π / (Ω sin(latitude)),  radius r = U / |f|", where: `air moving at speed U and left to itself runs a circle of this period; for the Earth it is about 12 h / sin(latitude) (${fixed(inertialPeriodHours(30), 1)} h at 30°, ${fixed(inertialPeriodHours(90), 1)} h at a pole); no circle on the equator` },
      { label: "Storm seed", text: "Φ(d) = −D exp(−d² / 2r₀²),  inward acceleration = D (d / r₀²) exp(−d² / 2r₀²)", where: "d is the great-circle distance from the centre, r₀ the seed's width; the pull is largest at d = r₀" },
      { label: "Balanced wind round a low", text: "V² / r₀ + f V = D e^(−1/2) / r₀", where: "the wind at which the pull toward the centre is balanced by the turn and the outward push of the curved path; it is what sets the seed's depth D" },
      { label: "Spin measured round a seed", text: "L = mean of c · (p × w) over parcels within 3 r₀ of the centre c", where: "positive means counter-clockwise seen from above the surface; the readout compares its sign with the rule" },
    ],
  },
  cameras: {
    text: "A gallery shows real satellite pictures of the four storms, from NASA and NOAA, each with its date, instrument and credit. Seen from above, the northern storms (Katrina, Haiyan) turn counter-clockwise and the southern ones (Yasi, Catarina) clockwise.",
    photoDemo: "cyclones",
    sources: [c("cyclone.katrina.peak"), c("cyclone.katrina.landfall"), c("cyclone.yasi.landfall")],
  },
  limits: [
    "The air is a thin layer of tracer parcels, not a full model of the atmosphere: it has no temperature, moisture, heat release, ocean, land or pressure field except the one seed's bowl, so it shows the turning and not how a real storm strengthens.",
    "The curved path's outward push along the surface (the part of the centrifugal force that points toward the equator) is taken to be cancelled by the planet's shape and a background pressure, as in standard treatments, so air at rest stays at rest. A test switches this off to check that the two views agree.",
    "The storm seed is a smooth Gaussian bowl drawn larger than a real storm's core, with a fixed life; it is placed on a recorded track for the presets, but the air is the model's, not the storm's own. Only the track and the winds are the agencies'.",
    "Two storms' winds are quoted as one-minute and ten-minute averages from different centres; they are different measurements, not a disagreement about the storm.",
    "Catarina is unnamed in the best-track record (IBTrACS lists it only by number); the name is the Brazilian state it struck, as NASA's own text says.",
    "On the flat model the disc's air is our construction on a stated starting point: the wiki says the Earth does not turn and gives a cause for the spin in words, but no way to calculate either, so the air flow drawn is ours and the turning disc is a labelled what-if.",
  ],
  disagreements: [
    {
      what: "How far from the equator a storm can form",
      values: [
        { value: `at least 300 miles (${fixed(TC_MIN_LATITUDE_FROM_SOURCES_DEG.noaa)} degrees of latitude), NOAA`, source: c("cyclone.equator.noaa") },
        { value: `typically not within about 500 km (${fixed(TC_MIN_LATITUDE_FROM_SOURCES_DEG.bom)} degrees), Bureau of Meteorology`, source: c("cyclone.equator.bom") },
      ],
      chosen: "5 degrees",
      why: "It is just above both, and the two sources agree to within 0.2 degrees. It is a rounding, not a choice between them.",
    },
    {
      what: "What causes the spin of a cyclone",
      values: [
        { value: "the Coriolis effect of the turning Earth, which turns moving air right in the north and left in the south", source: c("cyclone.rotation.noaa") },
        { value: "Kelvin waves and an easterly current at the equator, with no Coriolis effect needed (the wiki's account, in words)", source: c("cyclone.flat.cause") },
      ],
      chosen: "each model's own account, on its own side",
      why: "The demo calculates only the Coriolis account because it is the only one with an equation. The wiki's account is shown as stated and not simulated. Both agree on the directions observed.",
    },
  ],
};
