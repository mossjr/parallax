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
