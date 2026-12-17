# The mini player (the mute bead, grown)

Built on branch `player` (off `main`). Files: `src/ui/player.ts` (the view), `src/styles/player.css`, `src/app/audio.ts` (the music rules and transport), `src/app/mediaSession.ts`, `src/app/settings.ts` (`shuffle`). Tests: `tests/audio-transport.test.ts`, `tests/player.test.ts`, with the stand-ins in `tests/fake-audio.ts`.

## What it is

One click on the bead still mutes, exactly as before (a first visit starts muted, with the "Want to listen to the music?" prompt). A small chevron badge on the bead's top-right rim opens the player. On a desktop, hovering the bead for about 0.3 s or tabbing onto it also opens it (a "peek": it closes when the pointer or focus leaves). On touch, the chevron is the way in. Esc, a press outside, or the chevron again closes it. It uses the side panel's glass, ease and duration; with reduced motion it only fades.

Inside: track title, "Parallax soundtrack, Kyle Davis" with the licence (CC BY 4.0) as a link that opens Credits, a seekable progress bar, shuffle, previous, play/pause, next, the track list, the mute toggle, and the music volume slider. The slider is the same setting as the one in Settings: both call `audio.setVolume("music")`, both save, and the player listens (`audio.onVolumeChange`) so a change made in the Settings sheet shows here.

## The music rules

- Shuffle on (the default, remembered): the title loops Main Title. Demos shuffle the other 11 tracks, hand over with the 1.5 s cross-fade, and do not repeat a track until all have played.
- Choosing a track (the list, or Next/Previous on the title screen) turns shuffle off. That track plays on, then the rest in list order (wrapping), whatever the screen. Main Title does not loop while a chosen track plays on. Shuffle on again goes back to the screen's rules: a track that suits the screen is kept, one that does not is replaced.
- Next in a demo with shuffle on is the next of the shuffle (shuffle stays on). Previous goes back through what played, or restarts the track after 3 seconds.
- Pause is not mute. A paused player stays paused across screens and resumes where it was (if the screen changed to one the track does not suit, the screen's own track starts). Mute is the master gain only, as before.
- Never autoplay. Nothing creates an audio context or element until a press. Pressing Play, Next, Previous or a list row while muted unmutes (and saves it), because the person plainly wants to hear it. If the browser refuses, the player goes back to muted.
- Remembered: volume, shuffle, mute. Not remembered: paused.

## Keys

M mute (as before), K play/pause, Shift+N next, Shift+P previous, Space on a slider inside the player plays/pauses (on a button it presses the button), Esc closes. None fire while typing in a field or with Ctrl, Cmd or Alt held.

## Accessibility

The panel is a labelled toolbar (`role="toolbar"`, "Music player"); every button has a name; shuffle and mute are `aria-pressed`; the list button is `aria-expanded`; the chevron is `aria-expanded` with `aria-controls`; the current row has `aria-current`; the sliders have spoken values ("1:05 of 3:20", "50 percent"); a polite live region announces "Now playing: ...". The closed panel is `inert`. Shortcuts are declared with `aria-keyshortcuts`. Touch targets are 44 px (the chevron badge is 24 px with its hit area reaching 8 px further up and right).

## Media Session

`bindMediaSession` sets the title (the track), artist "Kyle Davis", album "Parallax soundtrack", the play state and the position, and wires play, pause, next track, previous track and seek-to, so the lock screen, the browser media hub and keyboard media keys work. A media key goes through the same player code as a button, so it unmutes if it has to.

## Layout

`.player` is the one fixed 44 px box (bottom-left, `--panel-margin`) that holds the bead, the chevron and the popover, so the bead's position is unchanged. Order along the bottom: mute bead, then the model bead (12 px right of it), then the Flights player bead. The popover opens above the bead (344 px wide, never wider than the screen).

On a phone, a demo moves the bead to the top-left (as before). The player then drops down from the bead instead, in a compact spacing, so it stays above the bottom sheet and does not cover the sheet's own back and collapse beads on a 375 by 667 screen (it ends at the sheet's top edge). On the title and menu screens the bead is at the bottom-left and the player opens above it.

## Decisions to confirm

1. A chosen track continues in list order instead of looping. (Alternative: loop the chosen track.)
2. The track list is a section inside the player rather than a separate popover, so it works the same on a phone.
3. The first press of Play, Next, Previous or a list row while muted unmutes.
