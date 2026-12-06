# demo-360-rooms
Dream Home is a four-display experience for NODE Hackathon Track 3. Use the cards for inspiration or type or say your own design on any step. Try “Work studio in Kyoto, 5 bedrooms, 5 bathrooms, warm sage, a dog and a piano” and watch the wall, taste board, and floor plan update together.

The offline procedural generator recognizes room counts (up to 10 bedrooms and 10 bathrooms), room types, furniture, pets, places, materials, and colors. It keeps your original description and uses the closest scene and palette it can render. The floor plan can show more suites than the walkable 3D shell; the wall uses suite doors to suggest those additional rooms.

## Run on one laptop

Run `python3 server.py` in this directory and open [the venue preview](http://localhost:8000/). No install, build, internet connection, or API key is needed for touch. Use the preview links to open each surface in its own browser window.

| Page | Venue surface |
| --- | --- |
| `wall.html` | 8640 × 2160, 4:1 projector wall |
| `panel.html` | 3840 × 2160, 16:9 middle touch panel |
| `pool-left.html` | 1600 × 1600, square taste board |
| `pool-right.html` | 1600 × 1600, square floor plan |

## Run on multiple computers

Start `python3 server.py` on one computer only. Connect all computers to the same trusted LAN and open the printed LAN URL for each display. If clients cannot connect, allow TCP port 8000 in the server computer's firewall and check that the network permits connections between devices. The pages can be opened at different times: the server holds the current session in memory until it exits. Add the same `?room=demo` query to the preview or display URLs to use a separate session.

For static hosting (including `python3 -m http.server 8000`), synchronization falls back to tabs or windows on the same origin and browser profile. Static hosting alone does not synchronize separate computers.

The wall needs hardware-accelerated WebGL 2. The panel works by touch or mouse; **Tap to Speak** requires browser speech support and mic permission on localhost or HTTPS. Use localhost for the panel on the server computer, or HTTPS for voice on a remote panel. Your browser may use an online speech service, so offline operation and permission failures fall back to touch. Test the microphone and the native wall resolution at the venue. Webcam gestures are not part of this version.

## AI soundtrack

Use **Start Music** on the panel at any stage. In the venue preview, click **Enable Sound** on the embedded wall to opt in. On the standalone wall, click **Enable Sound** if the browser blocks autoplay. Changing the house, city, or tone updates the instrument, tempo and key, or harmony and rhythm, respectively. If music is playing, it crossfades to the new soundtrack; if it is stopped, it stays quiet. **Regenerate Music** makes another variation for the current settings. Resetting the experience turns music off. If using the preview alongside the real wall, enable sound only on the display connected to the speakers.

Music is generated locally with a small neural network trained on original melodies and played with Web Audio synthesis. It needs no keys, downloads, or internet access. Run `python3 train_music.py` only if you want to retrain the bundled model.

## Artwork

`assets/manifest.json` maps prompt IDs to paths relative to `assets/`. Set a `refs` entry for the corresponding taste-board image or a `skyboxes` city entry for a 2:1 equirectangular JPEG or PNG. Leave entries null to use the procedural look. The `models` entries reserve paths for future GLB integration; this prototype does not load models.
