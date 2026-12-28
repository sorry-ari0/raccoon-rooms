# Raccoon Rooms

A cozy cartoon life sim that runs in the browser. Play it at https://sorry-ari0.github.io/raccoon-rooms/

Scan your own things into a room, dress up your raccoon, change the records, and walk a street where every house is alive.

## Run it locally

No build step. Serve the folder and open it:

    python3 -m http.server 8000

## What is where

| File | What it does |
| --- | --- |
| `js/raccoon.js` | The raccoon: body, ink and paint, poses, tail physics |
| `js/town.js` | The street, living houses, neighbors and their rooms |
| `js/fun.js` | Skateboard, bottle caps, tunnels, trampolines, gumballs, pigeons |
| `js/ai/` | The camera scanner: finds the thing in each photo (U²-Net-p, Apache-2.0, on TensorFlow.js), lines the photos up, carves the 3D shape |
| `js/social.js` | Other players: who is here, messages, waves |
| `js/fight.js`, `js/bosses.js`, `js/lairs.js` | Boss fights and where they hide |
| `js/sky.js`, `js/atlas.js` | The shared sky, skyline, time of day and weather; the painted map |
| `js/folk.js`, `js/block.js` | People with errands; the dressing on the block and the fair |
| `js/angle.js` | The fishing game |
| `js/world.js` | Indoor rooms, furniture, light, pathfinding |
| `js/sim.js` | What raccoons decide to do, alone and together |
| `js/scan.js` | Photo cut-outs and `.glb` scan files |
| `js/music.js` | The band and the songs |
| `js/main.js` | Camera, touch, panels, saving |

## Notes

- Rooms and photos are saved in the visitor's own browser. Nothing is uploaded.
- Reading photos with Claude, live visits and shared homes only work in the claude.ai version of this page. The code for them stays quiet here.
- Buying and selling is pretend.

## Credits

- [three.js](https://threejs.org), MIT license, in `vendor/`
- Songs, arranged for a synthesized band, no recordings used: The Entertainer (Scott Joplin, 1902), When the Saints Go Marching In (traditional), Can-Can (Jacques Offenbach, 1858), In the Hall of the Mountain King (Edvard Grieg, 1875), Aura Lee (George R. Poulton, 1861), Jingle Bells (James Pierpont, 1857)
