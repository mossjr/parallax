# Parallax (working title): see the sky from both models

Owner: Kyle (personal project). Built by the Dev Team. Kyle approved building while he's away (2026-12-14); decisions made without him are logged in DECISIONS.md for his review.

## The idea
A 3D website (three.js) that helps people who struggle to picture 3D space understand what we actually **observe** (star trails, sunrise/sunset) and what each Earth model, the **globe** and the **flat disc** (north pole in the centre, Antarctica as the outer rim), predicts you would see from any place on Earth.

**Tone: neutral.** The app never says which model is right. It shows each model's geometry honestly, puts real observation photos beside it, and lets people compare. No mocking copy, no "debunk" language. Labels like "What this model predicts" and "What cameras record".

## The feel
- **Title screen:** dramatic and cinematic, in the spirit of Halo's main menu: a slow orbiting hero shot of the globe *or* the flat disc (random, or alternating), a big restrained title, a low ambient score, and a menu that fades in. Mouse only.
- **Demo menu:** pick a demo. Modular: each demo is a self-contained module registered in one place, so adding demos later is a small job.
- **Inside a demo:** the 3D view fills the screen. A **liquid-glass control panel on the right** (per `docs/design-inputs/liquid_glass_sidebar_design_document.md`, mirrored to the right side) holds every option. This layout is the standard for every demo.
- Must look very good, be easy, and make people feel clever, not lectured.

## Must-have (v1)
1. Title screen + demo menu + settings (music volume, SFX volume, motion/quality).
2. Shared controls in every demo:
   - **Observation point search**: type a place, the camera eases out, flies and eases in to it (both models). Also click-to-pick on the model.
   - **Model switch**: Globe ⇄ Flat, with a smooth morph/transition.
   - **View switch**: "Outside view" (see the whole model and the observer pin) ⇄ "Observer view" (stand at the pin and look at the sky).
3. **Demo 1: Star trails**
   - Start/stop a long-exposure trail animation, speed control, star complexity slider (how many stars, by magnitude).
   - Polaris marked; **Sigma Octantis** (the "South Star", ~1° from the south celestial pole, faint) marked, plus the Southern Cross as a pointer.
   - Globe: stars rotate about the celestial poles; north observers circle Polaris, south observers circle the south celestial pole, equator observers see both poles on the horizon.
   - Flat: stars rotate on a dome above the north-pole centre; show what that geometry gives from every observer, including southern ones, side by side with the globe prediction and real photos.
   - Look direction presets: North / South / East / West / Up.
4. **Demo 2: Sunrise & sunset**
   - Date and time scrubber, play/pause day.
   - Globe: sun direction, day/night terminator on the globe, sun azimuth and elevation from the observer, sunrise/sunset times.
   - Flat: the local sun circling above the disc (height and season radius from the commonly cited model, stated as parameters), its light circle (spotlight), and the sun's elevation angle and angular size from the observer, shown alongside what's observed (sun sets below the horizon, constant angular size).
5. **Real observation photos** in the panel of each demo ("What cameras record"): openly licensed photos only (Wikimedia Commons / NASA / ESO), with photographer, licence and source link credited. No unlicensed images.
6. Audio: music and SFX volume, a soundtrack manifest ready for Kyle's music files (he'll supply them), simple tasteful UI sounds.
7. Hosted on Cloudflare (Kyle's mossjr account), private preview first.
8. Desktop first; usable on tablet; phones get a simplified layout.

## Later (ideas for more demos, not v1)
- Polaris altitude vs latitude (the "latitude meter").
- Midnight sun and polar night (24 h sun in Antarctica in December).
- Southern-hemisphere flights (Sydney–Santiago, Johannesburg–Perth) drawn on both maps.
- Ships and buildings disappearing bottom-first over distance (horizon drop).
- Moon phases and the moon's tilt from north vs south.
- Time zones and day/night across the world right now.
- Lunar eclipse shadow.

## Success
Kyle can open the link, enjoy the title screen, fly to Hervey Bay, start a star trail, flip between models, and see the real photo, all with a mouse, without instructions.
