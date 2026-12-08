# Aftermath

A 2D pixel-art zombie-apocalypse platform shooter built with [Phaser 3](https://phaser.io) (v3.90).

**Play:** https://kaloyandimitrov73.github.io/PhaserSpiel/ — or open `Aftermath/index.html` locally (no build step, no server required).

## The game

Alisa has seven days to reach the evac chopper. Fight through four areas, collect coins, and spend them in the safehouse between areas.

| Area | Setting | New threats |
| --- | --- | --- |
| Day 1 — The Outskirts | Forest at dusk | Walkers |
| Day 3 — Downtown | Ruined city in the rain | Runners, acid spitters, spike pits |
| Day 6 — Lab B-7 | Underground lab | Armoured brutes that charge |
| Day 7 — Patient Zero | Rooftop under a blood moon | Boss: leaps, shockwaves, acid volleys, summons |

* **Weapons:** pistol (infinite), shotgun, AK-47, grenades
* **Safehouse upgrades:** max health, +50 % damage, ammo, grenades
* Checkpoints, coin magnet, coyote time and jump buffering, one-way platforms you can drop through
* Progress is saved automatically (Continue from the last area reached)

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Move | A / D or ← / → | Left stick / D-pad |
| Jump | W / ↑ / Space / Z | A |
| Drop through platform | ↓ + Jump | Down + A |
| Shoot | X / J / left click | X / RT |
| Grenade | C / K / right click | B / LT |
| Switch weapon | Q / 1 2 3 / mouse wheel | Y / RB |
| Pause | Esc / P | — |
| Mute | M | — |

On touch screens, on-screen buttons appear automatically.

## Technical notes

* **No image or audio files.** All sprites, tiles, and parallax backdrops are drawn procedurally into canvases at boot (`src/textures.js`), and all sound effects and music are synthesised with the Web Audio API (`src/audio.js`). The whole game is about 1.3 MB, of which 1.2 MB is Phaser itself.
* **Cheap to run.** The game renders at a fixed 480×270 and is upscaled with nearest-neighbour filtering. It uses tilemaps with culling and pooled bullets and projectiles, and enemies outside the view are put to sleep (no physics or AI). Audio is suspended when the tab is hidden, and the game pauses itself when the window loses focus.
* Font: [Silkscreen](https://fonts.google.com/specimen/Silkscreen) by Jason Kottke, SIL Open Font License (`Aftermath/fonts/OFL.txt`).

## Project layout

```
Aftermath/
  index.html          entry point
  lib/phaser.min.js   Phaser 3.90
  fonts/              Silkscreen pixel font (OFL)
  src/
    util.js           constants, save data, menu widgets
    audio.js          Web Audio synthesiser + generative music
    textures.js       procedural pixel art
    levels.js         ASCII level layouts
    entities.js       input, player, enemies, boss AI
    scenes/           Boot, Menu, Game, HUD, Shop, End
    main.js           Phaser config
```

### Editing levels

Levels in `src/levels.js` are written as ASCII segments: `#` ground, `=` one-way platform, `^` spikes, `X` crate, `P` start, `E` exit, `K` checkpoint, `w r s b Z` enemies, `c h a g` pickups.
