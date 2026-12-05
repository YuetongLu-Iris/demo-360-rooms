# demo-360-rooms
Dream Home is a four-display experience for NODE Hackathon Track 3. Choose a house type, city, and color tone on the control panel and see the room, taste board, and floor plan update together.

## Run on one laptop

Run `python3 -m http.server 8000` in this directory and open [the venue preview](http://localhost:8000/). No install, build, or API key is needed. The touch experience also works with no internet access. Use the preview links to open each surface in its own browser window. Keep all four windows on the same origin and in the same browser profile for synchronization.

| Page | Venue surface |
| --- | --- |
| `wall.html` | 8640 × 2160, 4:1 projector wall |
| `panel.html` | 3840 × 2160, 16:9 middle touch panel |
| `pool-left.html` | 1600 × 1600, square taste board |
| `pool-right.html` | 1600 × 1600, square floor plan |

The wall needs hardware-accelerated WebGL 2. The panel works by touch or mouse; **Tap to Speak** requires browser speech support and mic permission on localhost or HTTPS. Your browser may use an online speech service, so offline operation and permission failures fall back to touch. Test microphone and the native wall resolution at the venue. Webcam gestures are not part of this version.

## Artwork

`assets/manifest.json` maps prompt IDs to paths relative to `assets/`. Set a `refs` entry for the corresponding taste-board image or a `skyboxes` city entry for a 2:1 equirectangular JPEG or PNG. Leave entries null to use the procedural look. The `models` entries reserve paths for future GLB integration; this prototype does not load models.
