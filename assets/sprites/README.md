# Sprites

Place character, structure, prop, and animated spritesheet files here (SVG or PNG recommended).

## Included Starter Sprites
- `player.svg` — Playable survivor with hooded rain parka and brass lantern.
- `shelter.svg` — Reinforced timber-and-steel Strom Shelter cabin.
- `crate.svg` — Weather-worn supply crate prop.

## Adding New Sprites
1. Add your image or spritesheet file to this folder.
2. Register it in `js/engine/assets.js` (and `assets/data/manifest.json` for reference).
3. Use `spriteRenderer.drawFrame(...)` for grid-based spritesheets or `spriteRenderer.draw(...)` for single sprites.
