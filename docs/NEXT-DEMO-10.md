# Demo 10 (proposed): "Relative to…"

Status: **APPROVED by Kyle 2026-12-23 (plan, name, schematic default with a True scale switch). Pre-approved to ship on Siddharth PASS.** Starts after Demo 9 (Why don't we fly off?) ships.
Kyle's request (2026-12-23): one module covering the angles: the Sun, the Earth's tilt relative to its orbit, the tilt of the Moon, and so on. The user switches the frame of reference ("relative to this, this is that") and explores the angles and the geometry of how the objects move. Includes a flat-Earth version.

## The idea
A 3D scene with the Sun, the Earth, the Moon and the far stars, and a **"Relative to" selector** that changes what stays still. Each angle is drawn as a labelled arc that the user can toggle, and every figure is cited.

## Frames ("Relative to")
| Frame | What holds still | What you see move |
|---|---|---|
| **The Sun** | Sun and orbit plane (the ecliptic) | Earth goes round once a year. Its axis keeps pointing at the same star (near Polaris) all year, so each hemisphere leans toward, then away from, the Sun: the seasons. |
| **The stars** | Distant stars, Earth at the centre | The Sun appears to circle the Earth along the ecliptic once a year, tilted 23.44° to the sky's equator. |
| **The Earth** | The ground (rotating with Earth) | Sun, Moon and stars sweep round daily. The Sun's path creeps north and south over the year (declination ±23.44°). |
| **You** | Your horizon at a chosen place | Sky dome. Noon Sun height = 90° − latitude + declination. Links to Sunrise & sunset and the Analemma. |
| **The Moon** | The Moon | Earth hangs almost still in the Moon's sky (tidal locking). The Moon's own axis is tilted only 1.54° to the ecliptic. |

Switching frames eases the camera over about 0.5 s using the existing reference-frame mechanism (Star trails, Moon face, Spinning air). With reduced motion on, the switch is instant.

## Angles (toggle each; arcs with labels)
- **Earth's axial tilt:** 23.44° to the orbit's axis.
- **The ecliptic against the celestial equator:** the same 23.44°, seen from the stars.
- **Moon's orbit tilted 5.14° to the ecliptic:** the nodes. This is why there isn't an eclipse every month.
- **Moon's orbit against Earth's equator:** ranges from 18.3° to 28.6° over the 18.6-year nodal cycle.
- **Moon's axis:** tilted 1.54° to the ecliptic.
- **Earth's orbit eccentricity:** 0.0167, with perihelion in early January. It is not the cause of the seasons.
- **Today's Sun declination, and the noon Sun angle** at the chosen place.

## Controls
- **Time:** a scrubber with three spans: a day, a year, and 18.6 years for the Moon's nodes.
- **Playback:** a speed control and pause.
- **Scale:** **Schematic** (default) or **True scale**. In true scale the Sun is about 109 Earths wide and 23,500 Earth radii away, so everything is tiny. A note says what is exaggerated.
- **Guided presets:** "Why seasons", "Why not an eclipse every month", "Why we always see one face of the Moon", "Why the noon Sun is higher in summer".

## Flat-Earth version (neutral, R1/R2 rules)
- The Sun and Moon circle above the disc using the same flat models and Disc scale already in Parallax.
- Each circuit's radius moves between the tropics over the year, and the readouts give height and radius.
- Frames: **the disc**, **the Sun**, **You** (the angle to the Sun from a place).
- Where flat sources give no figure, the module says "This model doesn't say". This covers the Moon's 5° tilt, the Moon's axis and why eclipses are rare. Where a source does state something, it is quoted and cited.
- Pac-Man and Bi-polar follow the existing doesn't-say gating.
- No commentary, as elsewhere.

## Suggested owners
- **Vikram:** ARCHITECTURE 6.14. Scene and frames, reusing the core's Sun/Moon/Earth positions, and the arc component.
- **Karan:** `docs/RELATIVE-DATA.md` and a core module for the angles. Citations: IAU/IERS obliquity, the JPL/Meeus lunar elements, and the flat sources.
- **Aditya:** layout and the arc/label style, phone first.
- **Rohan:** build.
- **Siddharth:** an oracle (frames agree, angles to 0.01°, node cycle, declination).
- **Kabir:** review.
