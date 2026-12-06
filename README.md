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

On static HTTPS hosting such as GitHub Pages, the app uses public MQTT-over-WebSocket demo brokers (HiveMQ on TCP 8884 and Eclipse Mosquitto on TCP 8081) to sync separate devices. Open the same deployment URL and use the same `?room=demo` value on every display, or omit it everywhere to share the default room. The last design and camera state are retained for up to two hours for late arrivals. This is a public demo transport, not a private or authenticated room: don't enter sensitive information. If both broker ports are blocked or the relays are unavailable, only tabs within the same browser sync. For a trusted venue LAN, prefer `python3 server.py` so prompts and controls stay on the local network.

The wall needs hardware-accelerated WebGL 2. The panel works by touch or mouse; **Tap to Speak** requires browser speech support and mic permission on localhost or HTTPS. Use localhost for the panel on the server computer, or HTTPS for voice on a remote panel. Your browser may use an online speech service, so offline operation and permission failures fall back to touch. Test the microphone and the native wall resolution at the venue. Webcam gestures are not part of this version.

## Turntable

Choose a song during Aura’s story and select **Play it**. If the song has a preview, it plays through the venue preview on one laptop or through the standalone wall computer in a multi-display setup. After **Play it**, use **Stop song** or **Start song** on the control panel. The standalone control panel does not play the song itself.

The city and turning on the lights are required. Use **Skip** directly below the choices on the canvas, song, movie, and book questions. Use **Back** beside **Record** to return to the previous selection, keeping the choices made before that question. Aura uses the browser’s speech synthesis on the control panel in both the venue preview and multi-display setup. Keep sound enabled on the panel computer; if the browser cannot speak, the prompts still appear as text.

For an unattended wall, check that Chrome’s **Site settings → Sound** is set to **Allow** for the site. That setting prevents muting but does not override autoplay restrictions. To guarantee playback without a click on the wall, launch the venue’s Chrome kiosk with `--autoplay-policy=no-user-gesture-required`.

## Artwork

`assets/manifest.json` maps prompt IDs to paths relative to `assets/`. Set a `refs` entry for the corresponding taste-board image or a `skyboxes` city entry for a 2:1 equirectangular JPEG or PNG. Leave entries null to use the procedural look. The `models` entries reserve paths for future GLB integration; this prototype does not load models.
