# The mini player (the mute bead, grown)

Built on branch `player` (off `main`). Files: `src/ui/player.ts` (the view), `src/styles/player.css`, `src/app/audio.ts` (the music rules and transport), `src/app/mediaSession.ts`, `src/app/settings.ts` (`shuffle`). Tests: `tests/audio-transport.test.ts`, `tests/player.test.ts`, with the stand-ins in `tests/fake-audio.ts`.

## What it is

A short press on the bead mutes or unmutes, exactly as before (a first visit starts muted, with the "Want to listen to the music?" prompt, now with a second line, "Hold for more controls"). A long press (500 ms, mouse or touch) opens the player. While the bead is held a thin ring fills around it, so people learn it; it appears after about 0.1 s, so a quick tap never flashes it. A long press does not also flip the mute: the click that follows the release is swallowed. A press that is dragged more than 10 px, leaves the bead, or is cancelled does nothing. A long press on an already pinned player closes it. The bead's title and `aria-description` read "Click to mute, hold for music controls" ("Click to unmute, ..." while muted).

Other ways in: Shift+Enter, the ContextMenu key, Shift+F10 or a right-click on the bead (Enter and Space still mute; the browser's own context menu never shows over the bead). Keyboard opening moves focus to Play. On a desktop, hovering the bead for about 0.3 s or tabbing onto it also opens it as a "peek" that closes when the pointer or keyboard focus leaves (focus left behind by a mouse click does not hold it open); a long press pins it, and it then stays until Esc, a press outside, or another long press. It uses the side panel's glass, ease and duration; with reduced motion it only fades. (The chevron badge from the first version is gone.)

Inside: track title, "Parallax soundtrack, Kyle Davis" with the licence (CC BY 4.0) as a real link to the licence text (opens in a new tab; shown from the first open, since all the music is CC BY 4.0), a seekable progress bar, shuffle, previous, play/pause, next, the track list, the mute toggle, and the music volume slider. The slider is the same setting as the one in Settings: both call `audio.setVolume("music")`, both save, and the player listens (`audio.onVolumeChange`) so a change made in the Settings sheet shows here.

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

The panel is a labelled toolbar (`role="toolbar"`, "Music player"); every button has a name; shuffle and mute are `aria-pressed`; the list button is `aria-expanded`; the bead is `aria-haspopup`, `aria-expanded` and `aria-controls` the panel, with `aria-keyshortcuts="M Shift+Enter"`; the current row has `aria-current`; the sliders have spoken values ("1:05 of 3:20", "50 percent"); a polite live region announces "Now playing: ...". The closed panel is `inert`. Shortcuts are declared with `aria-keyshortcuts`. Touch targets are 44 px (the bead itself; there is no separate small target any more).

## Media Session

`bindMediaSession` sets the title (the track), artist "Kyle Davis", album "Parallax soundtrack", the play state and the position, and wires play, pause, next track, previous track and seek-to, so the lock screen, the browser media hub and keyboard media keys work. A media key goes through the same player code as a button, so it unmutes if it has to.

## Layout

`.player` is the one fixed 44 px box (bottom-left, `--panel-margin`) that holds the bead, the hold ring and the popover, so the bead's position is unchanged. Order along the bottom: mute bead, then the model bead (12 px right of it), then the Flights player bead. The popover opens above the bead (344 px wide, never wider than the screen).

On a phone demo the bead is at the top and the demo's own controls fill the rest of the screen (the sheet, and in Over the horizon a Globe/Flat switch at the top right), so a long press there opens the player as a compact sheet along the bottom edge over a dimmed screen, and nothing is half covered; tap the dim area, press Esc or use the bead to close it. On the title and menu screens the bead is at the bottom-left and the player opens above it.

## Decisions to confirm

1. A chosen track continues in list order instead of looping. (Alternative: loop the chosen track.)
2. The track list is a section inside the player rather than a separate popover, so it works the same on a phone.
3. The first press of Play, Next, Previous or a list row while muted unmutes.
