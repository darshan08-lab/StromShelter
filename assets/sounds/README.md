# Sounds

Place sound effects (SFX) and ambient audio loops here (`.ogg`, `.mp3`, or `.wav`).

By default, `js/engine/audio.js` uses **procedural Web Audio API synthesis** for rain ambience, rolling thunder, hearth warmth, footsteps, door latches, and UI clicks so the project runs cleanly offline with zero missing-file errors.

## Optional Drop-In Audio Files
To override procedural sounds with recorded audio files, add files using these names and register them in `js/engine/assets.js`:
- `rain-loop.ogg` — Seamless looping storm rain bed.
- `thunder.wav` — Thunder clap / rolling rumble variation.
- `footstep.wav` — Wet gravel/mud footstep.
- `door-latch.wav` — Heavy shelter door open/close sound.
- `ui-click.wav` — Subtle menu button click.
