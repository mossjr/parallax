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
