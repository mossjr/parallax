# Flight data (Demo 4): what each field is, and where it came from

Everything here was read from a named page on the date given. Nothing is from memory. A route that could not be cited is not shipped.

## public/data/airports.json

- Built by `node --dns-result-order=ipv4first scripts/build-airports.ts` from OurAirports `airports.csv` (https://davidmegginson.github.io/ourairports-data/airports.csv).
- Licence: "All data is released to the Public Domain, and comes with no guarantee of accuracy or fitness for use" (https://ourairports.com/data/, read 2026-12-17).
- Kept: `large_airport` or `medium_airport`, `scheduled_service = yes`, with an IATA code. 3,244 airports (1,146 large). Coordinates rounded to 0.001 degree (about 100 m).
- Row: `[iata, name, city, country, lat, lon, size]`; `size` is L or M and is used only to rank search results.
- Credit line: "Airport data: OurAirports (public domain)".

## public/data/routes.json

One record per direction (scheduled times differ by direction). Fields, as in `RouteRecord` (src/contracts/core.ts):

| Field | Meaning |
|---|---|
| `blockMin` | Airportia's "Scheduled Duration" for that flight number: the timetable's departure-to-arrival time, gate to gate as published. |
| `blockSource` | The Airportia flight page, the date it was read, and the exact wording used. |
| `airborneMin` | Not filled for any record. No source read gives wheels-up to wheels-down times. |
| `typicalMin`, `typicalSource` | Extra to the contract. Airportia's "Typical Duration": the median flight time of recent flights that landed. Airportia's flight pages list actual departure and arrival times, so this is typical actual departure-to-arrival time, not wheels-up to wheels-down. Airportia does not define it further. |
| `period` | The sources do not state a season, so it says "As listed on 17 Dec 2026". |

### Airline cross-check (2026-12-17, Arjun's request)

Where an airline's own page gives a flight time for the route, `airlineCheck` holds it, with the page and the exact words, and the difference from Airportia's scheduled time (`blockMin` minus the airline's figure). These are general route figures on airline marketing pages ("approximately 12 hours and 20 minutes"), not dated timetables, so a gap of 5 to 25 minutes is expected and is not an error in either.

| Route | Airportia scheduled | Airline's own page | Difference |
|---|---|---|---|
| QF27 SYD-SCL | 12 h 30 | Qantas 12 h 20 | +10 min |
| QF63 SYD-JNB | 14 h 30 | Qantas 14 h 40 | -10 min |
| QF11 SYD-LAX | 13 h 45 | Qantas 13 h 45 | 0 |
| QF12 LAX-SYD | 15 h 00 | Qantas 15 h 25 | -25 min |
| LA804 MEL-SCL | 12 h 55 | LATAM 12 h 45 | +10 min |
| LA800 AKL-SCL | 11 h 05 | LATAM 11 h | +5 min |
| BA175 LHR-JFK | 8 h 00 | British Airways "around 8 hours" | 0 (rounded) |

Not checked (no airline page that gives a time could be read): LA810, LA809, LA805, QF28, QF64, QF66, SA281, JJ8058, JJ8059, BA182, JL15, JL16. Reasons: the Qantas timetable page is a search form; the LATAM and SAA pages for these directions returned 404 or could not be fetched; SAA's published schedule PDF dates from September 2025; JAL's schedule page for JL15/JL16 is the 2020 Haneda launch page (northern summer times, so not comparable with a December time); British Airways' timetable page returned no times to a fetch. Qantas also publishes a Perth-Johannesburg time (11 h 15, the same as SA281's 11 h 15) but for Qantas's own flight, so it is not counted as a check of SA281.

How the Methods page should describe the times: "typical scheduled time, source and date checked", then, for the seven above, "the airline's own page says X".

Airportia is a third-party aggregator. Its figures move day to day (LA810's typical time read 12 h 5 min and 12 h 10 min within one afternoon), so each is a snapshot.

Skipped, with the reason:

- LA801 Santiago to Auckland: its page says "Scheduled Duration 12:20" and "the timetable allows 12 h 35 min" in the same page.
- LA800 from Sydney: it stops in Auckland, so only the nonstop Auckland to Santiago leg is listed.
- QF28 has no typical time on its page, so it has a scheduled time only.
- No route is listed for which no nonstop flight number was found.

## Distances used to check the maths

Air Miles Calculator (https://www.airmilescalculator.com/distance/syd-to-scl/ and eight more of the same form), read 2026-12-17: it prints a haversine and a Vincenty figure and the airport coordinates it used. They are in `src/core/flights.test.ts`. GCMap could not be reached from the build machine, so it is not used.

## Cruise speed

Default 900 km/h, slider 600 to 1,000. See `CRUISE_REFERENCES` in `src/core/flights.ts` (Airbus A350 and Boeing 787 cruise Mach 0.85; ISA speed of sound at 11 km is 295.07 m/s, so 902.9 km/h; Dash 8-400 maximum cruise 667 km/h).


## Round 2: the typical cruise speed of each route's aircraft (2026-12-17, 6.4.10)

Code: `src/core/flight-cruise.ts` (types, `routeCruise`, `cruiseBand`), `src/core/flight-pairs.ts` (D45 and D46 arithmetic); data: `aircraft` on every record in `public/data/routes.json`. Tests: `tests/flight-cruise.test.ts`.

**Aircraft type per flight.** The aircraft a public flight-information page listed for that flight when read (a single status header or schedule row; airlines swap types, so it is a typical, not a promise). Airportia's flight-status header "Aircraft:" for 17 flights; Flightradar24's schedule table "Aircraft type code" for QF27 (B789) and JL15 (A35K), where Airportia's header was blank. Registrations are not kept.

| Flights | Type listed |
|---|---|
| LA810, LA809, LA804, LA805, LA800, JJ8059, JJ8058, QF27, QF28 | Boeing 787-9 |
| QF63, QF64, QF11, QF12 | Airbus A380-800 |
| JL15, JL16 | Airbus A350-1000 |
| BA175, BA182 | Boeing 777-200 |
| QF66 | Airbus A330-200 |
| SA281 | Airbus A340-300 |

**Cruise Mach per type** (km/h is our arithmetic: Mach x 295.07 m/s x 3.6, a true airspeed at 11 km in standard air):

| Type | Mach | km/h | Source (read 2026-12-17) |
|---|---|---|---|
| 787-9 | 0.85 | 902.9 | Boeing product table (787-8: "Cruising speed Mach 0.85") and the 787 airport-planning document (787-10 chart "MACH 0.85 CRUISE"); no 787-9 page we could read states it alone, so the -9 takes the figure of the two models either side |
| A380-800 | 0.85 | 902.9 | Airbus A380 Facts and Figures, Dec 2021: "It offers a cruise Mach number of M 0.85" |
| A350-1000 | 0.85 | 902.9 | Airbus A350 Family Facts and Figures, Jan 2026: Cruise Mach 0.85 |
| 777-200 | 0.84 | 892.3 | Boeing 777 Design Highlights: "Flying at Mach 0.84" (the family) |
| A330-200 | 0.82 | 871.0 | Airbus A330 Family Facts and Figures, Nov 2025: Cruise Mach 0.82, in a table whose engine is the Trent 7000 (the neo); SKYbrary's A330-200 table says Mach 0.81 (TAS 470 kts): listed as a disagreement, Airbus's used |
| A340-300 | 0.82 | 871.0 | SKYbrary indicative performance data (Cruise TAS 490 kts, MACH 0.82): no Airbus page for the type could be read |

The chart band is the lowest to the highest of these among the listed routes: 871.0 to 902.9 km/h. A record with no `aircraft` (none today) uses the general figure, Mach 0.85 rounded to 900 km/h, and its row says "General figure".

Checked in `tests/flight-cruise.test.ts`: the identity tX/T = vX/c with a different c per route (1e-9); the validator drops an unknown type or an uncited listing; 8 of the 9 city pairs, and 18 of the 19 flights, have a return flight (AKL to SCL has none); the two directions of a route differ on the globe model alone by 8% to 26% of their mean (the design note's "8% to 27%": the largest is 26.3%).

Not done here: the "Time not spent at cruise" and "Both directions averaged" controls are in core (`flight-pairs.ts`, tested) and not yet in the panel; their Methods rows go in when the controls do.


## Round 3: each path measured on each model, the 2 x 2 (core: `src/core/flight-traced.ts`, tests: `tests/flight-traced.test.ts`)

`routeMeasures(a, b, matchLatDeg)` returns all four numbers; `flatRouteOnGlobe` and `globeRouteOnDisc` return one traced length with its sample count and the change on the last doubling.

| | measured on the globe | measured on the flat disc |
|---|---|---|
| Globe route (great circle) | haversine, as now | the same great circle drawn on the disc (azimuthal equidistant, scale k from the matching ring), arc length: "traced" |
| Flat route (straight line on the disc) | the disc line mapped back to the sphere, sphere length: "traced" | the chord at scale k, as now |

Sampling: equal steps along the great circle (resp. the chord), starting at 256 points and doubling until the length changes by 0.01% or less (`CONVERGENCE_TOLERANCE`, a tenth of the 0.1% asked for); in practice 512 points. A polyline never exceeds its curve, so the sums approach from below. Checked against an independent integration (3-D vectors, analytic derivatives, Simpson, 20,000 intervals) to 0.03% on all 19 routes at six matching latitudes (0, 45, -30, 60, 90, -60). The 256-point paths the demo draws (`flightRoute`) agree with the traced figures to 0.1%.

Always true (tested, 19 routes x 6 latitudes): flat route traced on the globe >= great circle (it is a path on the sphere); globe route traced on the disc >= the straight line. Exact cases tested: along one meridian the traced great circle is k x the great circle and the traced flat line is the great circle itself; a route over the pole; a short east-west hop at the matching latitude is the same length in all four cells (shared ring circumference), and away from it scales by k c / sin c (shrunk poleward of the ring, stretched south of it).

At the equator ring (k = 2/pi), km:

| Route | Globe route on globe | Flat route traced on globe (extra) | Globe route traced on disc (extra) | Flat route on disc |
|---|---|---|---|---|
| SYD to SCL | 11,340 | 23,587 (+108.0%) | 25,107 (+53.6%) | 16,347 |
| MEL to SCL | 11,296 | 24,955 (+120.9%) | 27,236 (+61.0%) | 16,920 |
| AKL to SCL | 9,653 | 19,036 (+97.2%) | 19,635 (+31.8%) | 14,902 |
| SYD to JNB | 11,024 | 20,257 (+83.8%) | 20,726 (+38.8%) | 14,933 |
| PER to JNB | 8,310 | 12,832 (+54.4%) | 13,615 (+16.6%) | 11,681 |
| JNB to GRU | 7,439 | 10,159 (+36.6%) | 10,966 (+11.2%) | 9,862 |
| LHR to JFK | 5,540 | 5,573 (+0.6%) | 3,787 (+0.6%) | 3,765 |
| LAX to HND | 8,812 | 8,975 (+1.8%) | 6,193 (+2.0%) | 6,071 |
| SYD to LAX | 12,061 | 13,494 (+11.9%) | 11,219 (+16.2%) | 9,656 |

Geometry only: the traced figures use no time, speed, wind or routing. The times and speeds in the comparison keep using each model's own route distance.
