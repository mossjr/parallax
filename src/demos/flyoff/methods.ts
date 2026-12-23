// Methods & sources text for Demo 9, "Why don't we fly off?" (ARCHITECTURE 6.13; the data notes are docs/FLYOFF-DATA.md). Numbers come from the constants the app uses, so page and app cannot disagree.
// Listed on the Methods page (scripts/build-methods.ts, METHODS_DEMOS in src/app/methods-render.ts); tests/flyoff-methods-page.test.ts reads the built page.
// Strictly neutral: what each model's own sources state, quoted from them; what we computed from what; and what we chose.
import type { MethodsBlock } from "../../contracts/app";
import { foEntryId } from "../../core/flyoff-sources";
import { ASSUMED_GRIP_MU, EARTH, EARTH_MEASURED_G, EARTH_OMEGA, MARKED_HEIGHTS_M, SIDEREAL_DAY_S, criticalDayS, criticalSpinMultiple, spinPush, surfaceGravity } from "../../core/flyoff";
import { heightAtPressureFraction } from "../../core/flyoff-atmosphere";
import { AIR_MOLAR_MASS } from "../../core/air-column";

const f = foEntryId;
const km = (m: number | null): string => (m === null ? "none" : (m / 1000).toFixed(1));
const halving = (frac: number): number => heightAtPressureFraction(frac)!;
const h1 = halving(0.5), h2 = halving(0.25), h3 = halving(0.125), h4 = halving(0.0625);
const eqPush = spinPush(EARTH, EARTH_OMEGA, 0).outward;
const pull = surfaceGravity(EARTH);

export const methods: MethodsBlock = {
  demoId: "flyoff",
  summary:
    "This demo asks why a spinning Earth does not throw us, or the air, into space. On the globe model it computes the push from the spin against the planet's own pull, how an object keeps the ground's speed whatever the ground does, and why air thins with height without escaping. On the flat model it shows what that model's own sources state about why things fall and why the air stays, and says plainly where they say nothing. It does not weigh one account against the other.",
  globe: [
    {
      text: `The Earth is taken as a sphere of equatorial radius ${(EARTH.radiusM / 1000).toLocaleString("en-US")} km with the WGS 84 gravitational constant GM = 3.986004418e14 m^3/s^2, turning once per sidereal day (${SIDEREAL_DAY_S.toLocaleString("en-US")} s). NASA's Earth Fact Sheet gives the same GM to five digits. The planet's own pull at its surface is GM / R^2 = ${pull.toFixed(4)} m/s^2.`,
      sources: [f("flyoff.gm"), f("flyoff.gm.nasa")],
    },
    {
      text: `A thing carried round by the ground is pushed straight away from the axis by omega^2 R cos(latitude): ${eqPush.toFixed(5)} m/s^2 at the equator today, about 1 in ${Math.round(pull / eqPush)} of the planet's pull, and nothing at the poles. The U.S. Standard Atmosphere says the same split: the gravity we feel in a frame fixed to the Earth is the gravitational attraction plus the centrifugal force of the rotating frame.`,
      sources: [f("flyoff.us76.resultant")],
    },
    {
      text: `The push is measured against the planet's own pull (${pull.toFixed(3)} m/s^2), not against the ${EARTH_MEASURED_G.equator.toFixed(3)} m/s^2 a scale at the equator reads, because the scale's figure already has the push taken out (it would count the spin twice). NASA's figures for the measured surface acceleration are ${EARTH_MEASURED_G.equator.toFixed(3)} at the equator, ${EARTH_MEASURED_G.pole.toFixed(3)} at the poles and ${EARTH_MEASURED_G.mean.toFixed(3)} m/s^2 on average; about two thirds of the difference is the spin and the rest is the Earth's bulge, and the demo shows the spin's part only.`,
      sources: [f("flyoff.g.equator")],
    },
    {
      text: `The push would equal the pull, and loose things at the equator would just float, when the day is ${(criticalDayS(EARTH) / 60).toFixed(1)} minutes long: ${criticalSpinMultiple(EARTH).toFixed(1)} times today's rate. This follows from GM and R alone. The slider's range reaches it (it goes to 20 times today) so the sum can be seen to work; a real planet spun that fast would change shape first.`,
      sources: [f("flyoff.gm")],
    },
    {
      text: "Moving: a thing that shares the ground's motion keeps it. Seen from the ground, a ball thrown straight up comes straight back (about a millimetre west at the equator for a 10 m/s throw, from the same turn that deflects storms), and a drink poured in an aircraft cabin falls into the cup. We feel changes of speed, not speed; the ground's turn changes our direction so gently that its acceleration is a few hundredths of a metre per second squared, against about 3 for a car pulling away. The Space and Earth views are one calculation drawn two ways.",
      sources: [f("flyoff.car"), f("flyoff.sun.speed"), f("flyoff.sun.distance")],
    },
    {
      text: "The air: pressure at a height is the weight of the air above it, so it falls with height while gravity weakens only slowly (97 percent of its surface value at 100 km). The real curve is the U.S. Standard Atmosphere 1976: seven layers of temperature to 86 km, the Standard's own tabulated values from 86 to 100 km. The Standard itself stops treating the air as in hydrostatic balance above 86 km.",
      sources: [f("flyoff.us76.constants"), f("flyoff.us76.layers"), f("flyoff.us76.composition"), f("flyoff.us76.sealevel"), f("flyoff.us76.rows"), f("flyoff.us76.hydrostatic")],
    },
    {
      text: "The toy air is one gas at one temperature, drawn as moving molecules that fall back to the ground. How fast a molecule goes at a temperature, and so how likely it is to be fast enough to leave, uses the Boltzmann and Avogadro constants. At Earth's gravity and 288 K the chance that a molecule launched from the ground ever leaves is about 1 in 10^328.",
      sources: [f("flyoff.k"), f("flyoff.na"), f("flyoff.escape")],
    },
  ],
  flat: [
    {
      text: "On the Flat Earth Society's wiki the Earth is not turning: the stars move relative to a fixed Earth, and the mechanical gyroscope is used as evidence that the Earth is not rotating. So on this model there is no spin to push anything off, and the demo draws no push, unless you choose the labelled what-if below.",
      sources: [f("flyoff.flat.stationary"), f("flyoff.flat.gyro")],
    },
    {
      text: "Why things fall: the wiki states the Earth and the observable universe accelerate upward at 9.8 m/s^2, and that this produces what is called gravity. It says objects have weight because of this acceleration, that a falling object reaches terminal velocity when its upward acceleration equals the Earth's, and that as the Earth pushes you upward you move at the same speed as the Earth, as in a car. It also describes the Davis model, an infinite plane exerting a finite gravitational pull.",
      sources: [f("flyoff.flat.ua"), f("flyoff.flat.ua.word"), f("flyoff.flat.ua.weight"), f("flyoff.flat.terminal"), f("flyoff.flat.ua.moving"), f("flyoff.flat.davis")],
    },
    {
      text: "Weight by latitude: the wiki says weights vary by a fraction of one percent between the poles and the equator and attributes the variation to factors other than gravity (a buoyancy related to pressure, humidity, air viscosity and temperature). It states the round-earth account of the lighter weight at the equator, the spin's centrifugal effect and the bulge's extra mass.",
      sources: [f("flyoff.flat.weight"), f("flyoff.flat.buoyancy"), f("flyoff.flat.rotation")],
    },
    {
      text: "Why the air stays: the wiki states that air pressure is greater near sea level and lesser at higher altitudes. For a finite flat Earth it says the atmosphere must be contained, and offers a Greater Ice Wall, a Dark Energy Field (streams of Dark Energy at the edge of the world), and a natural fall of pressure at the edge (the Lip Hypothesis). If the Earth is eternal, it says, the atmosphere needs no containing. The demo shows these as stated and does not draw a toy for them: no source gives numbers.",
      sources: [f("flyoff.flat.pressure"), f("flyoff.flat.contain"), f("flyoff.flat.contain.def"), f("flyoff.flat.contain.lip"), f("flyoff.flat.infinite")],
    },
    {
      text: `A second setting, labelled "What if" and offered only on the monopole and the infinite plane (the maps with a disc whose size and centre are defined), turns the disc about its centre once per sidereal day. No source says the disc turns. The setting shows what the same arithmetic gives for a turning disc: a push along the ground, away from the centre, growing with the distance (omega^2 r), and none of it lifting. The grip it needs is judged against a friction coefficient of ${ASSUMED_GRIP_MU}, our choice from the printed band.`,
      sources: [f("flyoff.mu"), f("flyoff.flat.stationary")],
    },
  ],
  params: [
    { label: "The planet", default: `radius ${(EARTH.radiusM / 1000).toLocaleString("en-US")} km, GM 3.986004418e14 m^3/s^2`, basis: "measured", why: "WGS 84 equatorial radius and gravitational constant. The Gravity slider scales the mass (0.1 to 10 times), the Planet size slider the radius (0.25 to 4 times)." },
    { label: "Spin (today)", unit: "rad/s", default: EARTH_OMEGA, min: 0, max: 20 * EARTH_OMEGA, basis: "measured", why: `One turn per sidereal day, ${SIDEREAL_DAY_S.toLocaleString("en-US")} s. The slider runs from 0 to 20 times today so the lift-off rate (${criticalSpinMultiple(EARTH).toFixed(1)} times) can be reached; the same value can be set as a day length.` },
    { label: "The push at the equator today", unit: "m/s^2", default: eqPush, basis: "measured", why: "omega^2 R, computed from the two constants above; it is not read off a scale." },
    { label: "The critical day", unit: "minutes", default: criticalDayS(EARTH) / 60, basis: "measured", why: "2 pi sqrt(R^3 / GM): the day length at which the push at the equator equals the planet's pull." },
    { label: "Throw speed (the ball)", unit: "m/s", default: 10, min: 3, max: 30, basis: "ours", why: "A plain toss. The landing shift grows as the cube of it (about 1 mm at 10 m/s)." },
    { label: "Aircraft cabin speed", unit: "m/s", default: 250, basis: "commonly-cited", why: "900 km/h, a typical airliner cruise; any steady speed gives the same drawing." },
    { label: "Sea level and the layers of the air", default: "101,325 Pa; 288.15 K; seven layers to 86 km", basis: "measured", why: "U.S. Standard Atmosphere 1976, Table 2 and Table 4. A standard day, not today's weather." },
    { label: "Height of the Karman line", unit: "km", default: MARKED_HEIGHTS_M.karmanLine / 1000, basis: "commonly-cited", why: "A convention for where space begins, marked on the graph; it is not a physical edge." },
    { label: "Molar mass of the toy air", unit: "g/mol", default: AIR_MOLAR_MASS, basis: "measured", why: "Dry sea-level air (the Standard's 28.964). The toy uses one gas at one temperature, 288.15 K by default, adjustable." },
    { label: "Friction coefficient for the flat what-if", default: ASSUMED_GRIP_MU, basis: "ours", why: "Printed tables give 0.6 to 0.8 for asphalt and dry ground and 0.4 to 0.6 for concrete and soil; 0.6 is the low end of the first. It sets only the day length at which things at the rim begin to slide." },
    { label: "Where the first halving of the air pressure falls", unit: "km", default: km(h1), basis: "measured", why: `On the Standard Atmosphere the pressure halves at ${km(h1)} km, falls to a quarter at ${km(h2)} km, an eighth at ${km(h3)} km and a sixteenth at ${km(h4)} km: the first halving takes ${km(h1)} km, then ${km(h2 - h1)}, ${km(h3 - h2)} and ${km(h4 - h3)} km, because the air's temperature changes with height. An isothermal toy at 288 K halves every 5.8 km.` },
    { label: "Disc scale on the flat what-if", default: "the Disc scale control", basis: "ours", why: "No flat-model source states the disc's size; the rim distance follows the Disc scale you set." },
  ],
  maths: {
    plain:
      "Everything on the globe side is arithmetic on a sphere that turns: the push from the spin, the planet's own pull, the speed of the ground, the weight of the air above a height, and the speeds of molecules. The Moving scene is computed in the non-turning frame and drawn again with the ground's motion taken away; the two views are one calculation.",
    formulas: [
      { label: "Speed of the ground", text: "v = Ω R cos φ", where: "Ω is the spin rate, R the radius, φ the latitude." },
      { label: "The push from the spin", text: "a = Ω² R cos φ  (straight away from the axis); its part straight up is Ω² R cos² φ", where: "Compared with g_N = GM / R², the planet's own pull, not the reading of a scale." },
      { label: "The share the spin cancels at the equator", text: "Ω² R³ / GM = (T_c / T)²", where: "T is the day length, T_c the critical day below; 0.346 percent for the Earth, about 1 in 290." },
      { label: "The critical day", text: "T_c = 2π √(R³ / GM)", where: "Loose things at the equator float when the day is this long or shorter; 84.5 minutes for the Earth." },
      { label: "Where things lift off", text: "cos φ ≥ Ω_c / Ω", where: "Ω_c is the critical rate. Above it, within this latitude of the equator; the pole never." },
      { label: "Gravity with height", text: "g(h) = g₀ (R_m / (R_m + h))²", where: "R_m is the Earth's mean radius, 6,371.0088 km, and g₀ = 9.80665 m/s²." },
      { label: "A ball thrown up", text: "flight time t = 2u / g_eff; landing shift (4/3) Ω cos φ u³ / g_eff², westward", where: "u is the throw speed, g_eff the pull less the push's upward part." },
      { label: "Pressure in a layer", text: "p = p_b (T_b / (T_b + L (H − H_b)))^(g₀ M / (R* L)),  or  p_b exp(−g₀ M (H − H_b) / (R* T_b)) if L = 0", where: "The Standard's own layer formulas with geopotential height H; the values are those of the Standard's Table 4." },
      { label: "Scale height of the toy air", text: "H = k T / (m g)", where: "m is the mass of one molecule, from the molar mass and the Avogadro constant; the pressure halves every H ln 2 (5.8 km at 288 K)." },
      { label: "The chance a molecule leaves (the Jeans parameter)", text: "about exp(−λ), λ = G M m / (R k T)", where: "A rough measure of the fast tail of the speeds; 1 in 10^328 for Earth air today." },
      { label: "The push on a turning disc", text: "a = Ω² r  (along the ground, away from the centre)", where: "r is the distance from the centre; the flat what-if only." },
      { label: "When things at the rim begin to slide", text: "T = 2π √(r / (μ g))", where: `μ is the grip, ${ASSUMED_GRIP_MU} here (ours).` },
    ],
  },
  cameras: {
    text: "This demo has no photographs: it is arithmetic and drawings. What is measured is the surface acceleration of the Earth (9.780 m/s^2 at the equator, 9.832 at the poles), the speed of the Earth round the Sun, the Standard Atmosphere's pressures, and the acceleration of a car; each is cited. The picture of a ball or a drink is a drawing of the arithmetic, not a record.",
    photoDemo: null,
    sources: [f("flyoff.g.equator"), f("flyoff.us76.sealevel")],
  },
  limits: [
    "The toy planet is a rigid sphere. A real planet spun fast enough to lift loose things would change shape first: the bulge would grow, and water and air would go before rock. The slider shows what the push would do to loose things on a sphere, not a prediction of the planet's shape.",
    "Lift-off is drawn as a small scripted rise of the people, labelled as what the numbers say, not as a simulation of anything falling.",
    "The Earth is not a perfect sphere: it bulges at the equator, and about a third of the difference between the pole's and the equator's gravity is the bulge, not the spin. The demo shows the spin's part only.",
    "The toy air is one gas at one temperature with no wind, no weather and no layers, and its molecules do not collide with each other. The real curve (the Standard Atmosphere) is a standard day, not today's weather.",
    "The picture of the toy air is time-lapse: it runs much faster than real time, by a stated factor, so that molecules can be seen to rise and fall.",
    "The Moving scene draws horizontal and vertical distances at different scales (a 2 s toss is hundreds of metres wide and a few metres tall), and says so on the picture.",
    "The 1 mm westward shift of a thrown ball is the real turn of the Earth under it, computed in the non-turning frame; it is too small to see on any ordinary throw.",
    "On the flat model the demo draws only what its sources state. They state an upward acceleration instead of gravity, containment of the atmosphere, and that the Earth does not turn; they give no numbers for the air's behaviour, so none are drawn. The turning disc is our construction, labelled What if.",
  ],
  disagreements: [
    {
      what: "How big the push from the spin is, as a share of gravity at the equator",
      values: [
        { value: `${EARTH_MEASURED_G.equator.toFixed(3)} m/s^2 is what a scale reads at the equator (NASA): it already has the spin's push taken out`, source: f("flyoff.g.equator") },
        { value: `${pull.toFixed(4)} m/s^2 is the planet's own pull, GM / R^2 (WGS 84 and NASA agree on GM)`, source: f("flyoff.gm") },
      ],
      chosen: "the planet's own pull, so the share is 0.346 percent = 1 in 289",
      why: "The scale's reading already has the push subtracted, so using it would count the spin twice. The two figures give 0.346 and 0.347 percent: the same 'about 1 in 290'.",
    },
    {
      what: "Why things fall and why we stay on the ground",
      values: [
        { value: "the planet's gravity pulls things toward its centre, and its own pull is compared with the spin's push in this demo", source: f("flyoff.us76.resultant") },
        { value: "the Earth accelerates upward at 9.8 m/s^2, which produces what is called gravity (the wiki's account, as stated)", source: f("flyoff.flat.ua") },
      ],
      chosen: "each model's own account, on its own side",
      why: "The demo calculates only the globe account, because it is the one with an equation to compute. The wiki's account is shown as stated, with no numbers added.",
    },
    {
      what: "The friction coefficient for the flat what-if",
      values: [
        { value: "0.6 to 0.8 for asphalt and dry ground, 0.4 to 0.6 for concrete and soil, 0.8 to 1.0 for rubber on asphalt (one printed table; others differ)", source: f("flyoff.mu") },
      ],
      chosen: `${ASSUMED_GRIP_MU}`,
      why: "Printed tables disagree with each other, so the band, not one figure, is the point. The value only sets the day length at which things at the rim begin to slide.",
    },
  ],
};
