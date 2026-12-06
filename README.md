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

The wall fills the browser viewport; it does not make a laptop window 4:1. Use the Venue Preview to see a 4:1 frame on a laptop, or open the wall fullscreen on a projector output configured for 4:1. The wall automatically uses cylindrical projection at viewport ratios of 2.2:1 and wider (on supported WebGL 2 hardware). Compare the two modes with `wall.html?projection=perspective` and `wall.html?projection=cylindrical`.

## Run on multiple computers

Start `python3 server.py` on one computer only. Connect all computers to the same trusted LAN and open the printed LAN URL for each display. If clients cannot connect, allow TCP port 8000 in the server computer's firewall and check that the network permits connections between devices. The pages can be opened at different times: the server holds the current session in memory until it exits. Add the same `?room=demo` query to the preview or display URLs to use a separate session.

On static HTTPS hosting such as GitHub Pages, the app uses public MQTT-over-WebSocket demo brokers (HiveMQ on TCP 8884 and Eclipse Mosquitto on TCP 8081) to sync separate devices. Open the same deployment URL and use the same `?room=demo` value on every display, or omit it everywhere to share the default room. The last design and camera state are retained for up to two hours for late arrivals. This is a public demo transport, not a private or authenticated room: don't enter sensitive information. If both broker ports are blocked or the relays are unavailable, only tabs within the same browser sync. For a trusted venue LAN, prefer `python3 server.py` so prompts and controls stay on the local network.

The wall needs hardware-accelerated WebGL 2. The panel works by touch or mouse; **Tap to Speak** requires browser speech support and mic permission on localhost or HTTPS. Use localhost for the panel on the server computer, or HTTPS for voice on a remote panel. Your browser may use an online speech service, so offline operation and permission failures fall back to touch. Test the microphone and the native wall resolution at the venue. Webcam gestures are not part of this version.

## AI soundtrack

Use **Start Music** on the panel at any stage. The panel names the style and explains why it was picked. In the venue preview, click **Enable Sound** on the embedded wall to opt in. On the standalone wall, click **Enable Sound** if the browser blocks autoplay. Changing the house, city, palette or a musical cue crossfades to the new soundtrack; stopped music stays quiet. **Regenerate Music** makes a new variation in the same style. Resetting turns music off. If using the preview alongside the real wall, enable sound only on the display connected to the speakers.

The local music director pairs New York with Broadway swing jazz, Paris with musette waltz, Tokyo with city pop, Los Angeles with neo-soul, Miami and coastal settings with bossa nova, Lisbon with acoustic fado, and San Francisco with lo-fi. House type and palette shape the register, tempo, and warmth. Use the same prompt bar to guide the sound, for example **“a loft in New York with upbeat swing”** or **“a villa in Paris at golden hour with solo piano.”** Explicit genres override the location; moods and instruments adapt the arrangement.

The director reads free-form house, location, and palette descriptions, not just the preset cards. Try **“jazzy lo-fi with electric piano,” “a rainy night in London,” “’80s synthwave with bells,”** or **“an epic cinematic score with strings and brass.”** The library includes classical, ambient, rock, folk, reggae, salsa, hip-hop, funk, blues, house, techno, chiptune, gospel, K-pop, flamenco, Celtic and Middle Eastern-inspired arrangements. The last named style sets the groove; another named style can contribute tempo and instrumental accents. If an explicitly requested style is unfamiliar, the director picks the closest arrangement it can make from the other cues and labels it as an approximation.

The soundtrack is composed and synthesized locally with Web Audio. City pop and lo-fi use the bundled neural melody model trained on original melodies, constrained to the arrangement’s chords. No keys, downloads, or internet access are needed. Run `python3 train_music.py` only if you want to retrain the model.

## Artwork

`assets/manifest.json` maps prompt IDs to paths relative to `assets/`. Set a `refs` entry for the corresponding taste-board image or a `skyboxes` city entry for a 2:1 equirectangular JPEG or PNG. Leave entries null to use the procedural look. The `models` entries reserve paths for future GLB integration; this prototype does not load models.
