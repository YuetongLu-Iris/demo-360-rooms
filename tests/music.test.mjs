import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recommendMusic } from '../js/music-director.js';
import { generateMusic, melodyModelDegree, patches } from '../js/music.js';
import { prompts } from '../js/prompts.js';
import { initialState, reduce } from '../js/state.js';

test('starts from an older snapshot and changes the soundtrack for each preset while playing', () => {
  const { music, ...legacy } = initialState();
  const started = reduce(legacy, { type: 'music-play', seed: 0 }, 100);
  assert.ok(started.music.playing);
  for (const { key, options } of prompts) {
    const id = options[1].id;
    const changed = reduce(started, { type: 'select', selections: { [key]: id } }, 200);
    assert.equal(changed.music.track.selections[key], id);
    assert.notEqual(changed.music.track.seed, started.music.track.seed);
    assert.equal(changed.music.startedAt, 200);
    assert.strictEqual(reduce(changed, { type: 'select', selections: { [key]: id } }, 300).music, changed.music);
  }
  const stopped = reduce(started, { type: 'music-stop' });
  assert.equal(stopped.music.playing, false);
  const changedWhileStopped = reduce(stopped, { type: 'select', selections: { tone: 'sage_birch' } });
  assert.equal(changedWhileStopped.music.playing, false);
  const restarted = reduce(changedWhileStopped, { type: 'music-play', seed: 123 }, started.music.startedAt + 1000);
  assert.deepEqual(restarted.music.track, changedWhileStopped.music.track);
  assert.equal(restarted.music.track.selections.tone, 'sage_birch');
  assert.equal(restarted.music.startedAt, started.music.startedAt + 1000);
  assert.deepEqual(reduce(started, { type: 'reset' }).music, music);
});

test('Begin preserves the welcome soundtrack and playback position but restarting a journey does not', () => {
  const welcome = reduce(initialState(0), { type: 'custom', key: 'note', scope: 'city', text: 'play jazz' }, 50);
  const playing = reduce(welcome, { type: 'music-play', seed: 7 }, 100);
  const resetForBegin = { type: 'reset', keepWelcomeMusic: true };
  const began = reduce(reduce(playing, resetForBegin, 200), { type: 'start' }, 200);
  assert.equal(began.phase, 'choose');
  assert.strictEqual(began.music, playing.music);
  assert.equal(began.musicPrompt, 'play jazz');
  assert.deepEqual(reduce(began, resetForBegin, 300), initialState(300));
  assert.deepEqual(reduce(playing, { type: 'reset' }, 300), initialState(300));
});

test('uses recognized custom design settings but does not restart for furniture-only changes', () => {
  const started = reduce(initialState(), { type: 'music-play', seed: 1 }, 100);
  const describe = (state, text, now) => reduce(state, { type: 'custom', key: 'note', scope: 'house', text }, now);
  const customized = describe(started, 'A villa in Lisbon with sage birch and a piano', 200);
  assert.deepEqual(customized.music.track.selections, { house: 'mansion', city: 'lisbon', tone: 'sage_birch' });
  assert.equal(customized.music.startedAt, 200);
  const changedFurniture = describe(customized, 'A villa in Lisbon with sage birch and a desk', 300);
  assert.strictEqual(changedFurniture.music, customized.music);
  const preset = reduce(changedFurniture, { type: 'select', selections: { city: 'tokyo' } }, 400);
  assert.match(preset.custom.note, /Lisbon/);
  assert.deepEqual(preset.music.track.selections, { house: 'mansion', city: 'tokyo', tone: 'sage_birch' });
  assert.equal(preset.music.startedAt, 400);
});

test('house arrangements, city tempos and keys, and palette settings distinguish every option', () => {
  const { selections } = initialState();
  const signatures = {
    house: track => [track.room, track.brightness, track.notes.some(note => note.part === 'pad')],
    city: track => [track.secondsPerBeat, track.notes[0].pitch],
    tone: track => [track.brightness, track.secondsPerBeat],
  };
  for (const { key, options } of prompts) {
    const profiles = options.map(({ id }) => signatures[key](generateMusic({ seed: 1, selections: { ...selections, [key]: id } })));
    assert.equal(new Set(profiles.map(profile => JSON.stringify(profile))).size, options.length, key);
  }
});

test('city profiles arrange distinct harmonies, meters, rhythms and lead timbres', () => {
  const { selections } = initialState();
  const cities = [
    ['New York', 'swing', 4, 'piano'], ['Paris', 'musette', 3, 'reed'],
    ['Tokyo', 'city_pop', 4, 'rhodes'], ['Los Angeles', 'neo_soul', 4, 'rhodes'],
    ['Miami', 'bossa', 4, 'nylon'], ['Lisbon', 'fado', 4, 'nylon'], ['San Francisco', 'lofi', 4, 'rhodes'],
  ];
  const meters = [];
  for (const [cityText, id, meter, lead] of cities) {
    const direction = recommendMusic({ ...selections, cityText });
    assert.equal(direction.id, id);
    assert.match(direction.reason, /arrangement/);
    const song = generateMusic({ seed: 1, selections, direction });
    assert.equal(song.meter, meter);
    assert.equal(song.beats, 8 * meter);
    assert.equal(song.leadVoice, lead);
    assert.ok(patches[lead].partials.length >= 4);
    meters.push(song.secondsPerBeat);
    const bass = song.notes.filter(note => note.part === 'bass' && note.beat < meter);
    if (id === 'swing') {
      assert.deepEqual(bass.map(note => note.beat), [0, 1, 2, 3]);
      const roots = [0, 4, 8].map(beat => song.notes.find(note => note.part === 'bass' && note.beat === beat).pitch % 12);
      assert.deepEqual(roots.map(pitch => (pitch - roots[2] + 12) % 12), [2, 7, 0]);
    }
    if (id === 'musette') assert.deepEqual(bass.map(note => note.beat), [0]);
  }
  assert.equal(new Set(meters).size, cities.length);
});

test('the music director responds to prompt-only genre, mood and instrument requests without losing the design', () => {
  const started = reduce(initialState(), { type: 'music-play', seed: 2 }, 100);
  const paris = reduce(started, { type: 'custom', key: 'note', scope: 'city', text: 'a villa in Paris with a piano' }, 200);
  assert.equal(paris.music.track.direction.id, 'musette');
  const changed = reduce(paris, { type: 'custom', key: 'note', scope: 'city', text: 'calm bossa nova with solo piano at night' }, 300);
  assert.deepEqual(changed.custom, paris.custom);
  assert.equal(changed.music.track.direction.id, 'bossa');
  assert.equal(changed.music.track.direction.instrument, 'piano');
  assert.ok(changed.music.track.direction.mood.energy < paris.music.track.direction.mood.energy);
  assert.match(changed.music.track.direction.reason, /calm, after dark/);
  assert.equal(changed.music.startedAt, 300);
  const stopped = reduce(changed, { type: 'music-stop' });
  const cleared = reduce(stopped, { type: 'clear-custom', key: 'music' }, 400);
  assert.equal(cleared.music.track.direction.id, 'musette');
  assert.equal(cleared.music.playing, false);
});

test('a sky blue prompt with a piano selects the coastal soundtrack', () => {
  const started = reduce(initialState(), { type: 'music-play', seed: 1 }, 100);
  const updated = reduce(started, { type: 'custom', key: 'note', scope: 'tone', text: 'sky blue and a piano' }, 200);
  assert.equal(updated.custom.tone, 'sky blue');
  assert.equal(updated.music.track.selections.tone, 'coastal_sand');
  assert.equal(updated.music.startedAt, 200);
});

test('broad free-form prompts change the arrangement and explain their cues', () => {
  const { selections } = initialState();
  const library = [
    ['baroque chamber music', 'classical'], ['epic film score with cello', 'cinematic'],
    ['ethereal ambiant', 'ambient'], ['deep house', 'house'], ['minimal techno', 'techno'],
    ['indie rock with electric guitar', 'rock'], ['bluegrass with banjo', 'folk'], ['roots reggae', 'reggae'],
    ['salsa from Havana', 'salsa'], ['boom bap hip-hop', 'hip_hop'], ['funky dance floor', 'funk'],
    ['delta blues', 'blues'], ['retro game chiptune', 'chiptune'], ['gospel organ', 'gospel'], ['K-pop', 'kpop'],
    ['flamenco guitar', 'flamenco'], ['Irish jig with tin whistle', 'celtic'], ['Cairo maqam', 'maqam'],
    ['’80s neon lights with bells', 'synthwave'], ['rainy night in London', 'lofi'], ['beach party', 'bossa'],
    ['reading by the fireplace', 'classical'], ['indie pop', 'pop'],
  ];
  const scores = new Set();
  for (const [prompt, id] of library) {
    const direction = recommendMusic({ ...selections, prompt });
    assert.equal(direction.id, id, prompt);
    const score = generateMusic({ seed: 6, selections, direction });
    const groove = score.notes.filter(note => note.beat < score.meter && note.part !== 'melody');
    scores.add(JSON.stringify([score.meter, score.secondsPerBeat, score.leadVoice, groove]));
    assert.ok(score.notes.every(note => Number.isFinite(note.pitch) && (note.voice === 'brush' || patches[note.voice])));
    if (id === 'celtic') assert.deepEqual([score.meter, score.noteUnit], [6, 8]);
    if (id === 'house') assert.equal(groove.filter(note => note.voice === 'kick').length, 4);
  }
  assert.ok(scores.size >= 20);
  assert.match(recommendMusic({ ...selections, prompt: 'music: vapor chamber at sunrise' }).reason, /Closest fit for “vapor chamber at sunrise”/);
  assert.match(recommendMusic({ ...selections, prompt: 'play vapor chamber', designPrompt: 'a loft with lo-fi' }).reason, /Closest fit for “vapor chamber”/);
  const mixed = recommendMusic({ ...selections, prompt: 'jazzy lo-fi with electric piano and flute' });
  assert.deepEqual([mixed.id, mixed.blend, mixed.instrument, mixed.accent], ['lofi', 'swing', 'rhodes', 'flute']);
  assert.match(mixed.reason, /jazzy \+ lo-fi.*electric piano and flute/);
  const score = generateMusic({ seed: 6, selections, direction: mixed });
  assert.ok(score.notes.some(note => note.voice === 'flute' && note.part === 'accent'));
  assert.notEqual(score.secondsPerBeat, generateMusic({ seed: 6, selections }).secondsPerBeat);
});

test('the director reads individual custom fields as well as the shared note', () => {
  let state = reduce(initialState(), { type: 'custom', key: 'house', text: 'a loft for reading' });
  state = reduce(state, { type: 'custom', key: 'city', text: 'rainy night in London' });
  state = reduce(state, { type: 'custom', key: 'tone', text: 'cool, ethereal and mysterious' });
  state = reduce(state, { type: 'music-play', seed: 4 });
  assert.match(state.music.track.direction.reason, /rainy atmosphere.*after dark.*eerie/);
  assert.ok(state.music.track.direction.mood.energy < 0);
});

test('ambiguous genre names match in musical context without taking over design phrases', () => {
  const { selections } = initialState();
  for (const [prompt, id] of [
    ['play house', 'house'], ['music: pop', 'pop'], ['genre: country', 'folk'],
    ['country-style music', 'folk'], ['put on some house', 'house'], ['a pop song', 'pop'],
  ]) {
    const direction = recommendMusic({ ...selections, prompt });
    assert.equal(direction.id, id, prompt);
    assert.match(direction.reason, /^Requested:/);
  }
  for (const prompt of ['a house in the country', 'a pop of color', 'a country-style kitchen']) {
    assert.equal(recommendMusic({ ...selections, prompt }).id, 'lofi', prompt);
  }
});

test('the last mention of a repeated genre determines style priority', () => {
  const { selections } = initialState();
  const direction = recommendMusic({ ...selections, prompt: 'jazz, then lo-fi, then jazz' });
  assert.equal(direction.id, 'swing');
  assert.equal(direction.blend, 'lofi');
  assert.match(direction.reason, /^Requested: lo-fi \+ jazz/);
});

test('play house noun phrases are saved as designs without requesting Deep House', () => {
  const playing = reduce(initialState(), { type: 'music-play', seed: 7 });
  for (const text of ['a play house for my kids', 'a play house', 'the play house', 'play house for my kids']) {
    const updated = reduce(playing, { type: 'custom', key: 'note', scope: 'house', text });
    assert.equal(updated.custom.house, text);
    assert.equal(updated.custom.note, text);
    assert.equal(updated.musicPrompt, null);
    assert.equal(updated.music.track.direction.id, 'lofi');
    assert.doesNotMatch(updated.music.track.direction.reason, /Closest fit|Requested:/);
  }
  const explicit = reduce(playing, { type: 'custom', key: 'note', scope: 'house', text: 'play house' });
  assert.equal(explicit.musicPrompt, 'play house');
  assert.equal(explicit.music.track.direction.id, 'house');
});

test('a sunset cue in a standalone genre request leaves the saved home and extras intact', () => {
  const describe = (state, text) => reduce(state, { type: 'custom', key: 'note', scope: 'house', text });
  const home = describe(initialState(), 'a villa in Paris with 4 bedrooms and a dog');
  const playing = reduce(home, { type: 'music-play', seed: 7 });
  const updated = describe(playing, 'bossa nova at sunset');
  assert.deepEqual(updated.custom, home.custom);
  assert.equal(updated.music.track.direction.id, 'bossa');
  assert.match(updated.music.track.direction.reason, /golden hour/);
});

test('explicit music commands leave the saved design and its room details intact', () => {
  const describe = (state, text) => reduce(state, { type: 'custom', key: 'note', scope: 'house', text });
  const home = describe(initialState(), 'A glass villa in Kyoto with three bedrooms and a cat');
  const playing = reduce(home, { type: 'music-play', seed: 7 });
  for (const text of ['Play jazz throughout the room', 'Play jazz in the living room', 'Music: jazz in Paris']) {
    const updated = describe(playing, text);
    assert.deepEqual(updated.custom, home.custom);
    assert.deepEqual(updated.customNoteFields, home.customNoteFields);
    assert.equal(updated.customNoteScope, home.customNoteScope);
    assert.equal(updated.musicPrompt, text);
    assert.equal(updated.music.track.direction.id, 'swing');
  }
});

test('a retro game room is saved as a design and can inspire chiptune', () => {
  const playing = reduce(initialState(), { type: 'music-play', seed: 7 });
  const text = 'a retro game room';
  const updated = reduce(playing, { type: 'custom', key: 'note', scope: 'house', text });
  assert.equal(updated.custom.house, text);
  assert.equal(updated.custom.note, text);
  assert.equal(updated.musicPrompt, null);
  assert.equal(updated.music.track.direction.id, 'chiptune');
});

test('applying a palette keeps a standalone genre while adapting the arrangement', () => {
  const state = reduce(initialState(), { type: 'music-play', seed: 7 });
  const bossa = reduce(state, { type: 'custom', key: 'note', scope: 'tone', text: 'bossa nova' });
  const updated = reduce(bossa, { type: 'custom', key: 'note', scope: 'tone', text: 'sage birch' });
  assert.equal(updated.musicPrompt, 'bossa nova');
  assert.equal(updated.custom.tone, 'sage birch');
  assert.equal(updated.music.track.direction.id, 'bossa');
  assert.notEqual(updated.music.track.direction.mood.energy, bossa.music.track.direction.mood.energy);
});

test('clearing mixed soundtrack cues keeps the palette and the saved home', () => {
  const playing = reduce(initialState(), { type: 'music-play', seed: 7 });
  const home = reduce(playing, { type: 'custom', key: 'note', scope: 'house', text: 'a villa in Paris with four bedrooms and a dog' });
  const text = 'sage birch with jazz music';
  const apply = state => reduce(state, { type: 'custom', key: 'note', scope: 'tone', text });
  const mixed = apply(home);
  assert.equal(mixed.musicPrompt, text);
  assert.equal(mixed.music.track.direction.id, 'swing');
  const cleared = reduce(mixed, { type: 'clear-custom', key: 'music' });
  assert.deepEqual(cleared.custom, mixed.custom);
  assert.equal(cleared.music.track.selections.tone, 'sage_birch');
  assert.equal(cleared.music.track.direction.id, 'musette');
  const restarted = reduce(reduce(cleared, { type: 'music-stop' }), { type: 'music-play', seed: 7 });
  assert.equal(restarted.music.track.direction.id, 'musette');
  assert.equal(apply(restarted).music.track.direction.id, 'swing');
});

test('applying and clearing a standalone soundtrack prompt keep the home revealed', () => {
  const revealed = reduce(initialState(), { type: 'reveal' });
  const playing = reduce(revealed, { type: 'music-play', seed: 1 });
  const applied = reduce(playing, { type: 'custom', key: 'note', scope: 'tone', text: 'bossa nova' });
  assert.equal(applied.phase, 'reveal');
  assert.equal(applied.music.track.direction.id, 'bossa');
  const cleared = reduce(applied, { type: 'clear-custom', key: 'music' });
  assert.equal(cleared.phase, 'reveal');
  assert.equal(cleared.music.track.direction.id, 'lofi');
});

test('regenerates a different melody, sharing a deterministic track across displays', () => {
  const state = initialState();
  const first = reduce(state, { type: 'music-regenerate', seed: 17 });
  assert.equal(first.music.playing, false);
  const playing = reduce(first, { type: 'music-play', seed: 21 });
  const regenerated = reduce(playing, { type: 'music-regenerate', seed: 17 });
  assert.ok(regenerated.music.playing);
  const original = generateMusic(playing.music.track);
  const fresh = generateMusic(regenerated.music.track);
  assert.deepEqual(regenerated.music.track.direction, playing.music.track.direction);
  const melody = track => track.notes.filter(note => note.part === 'melody').map(({ beat, pitch }) => ({ beat, pitch }));
  assert.ok(melody(fresh).length > 0);
  assert.notDeepEqual(melody(original), melody(fresh));
  assert.deepEqual(fresh, generateMusic(JSON.parse(JSON.stringify(regenerated.music.track))));
});

test('melody model chord conditioning uses trained scale degrees, not bar positions', () => {
  assert.deepEqual([0, 5, 7, 9].map(melodyModelDegree), [0, 3, 4, 5]);
  assert.deepEqual([2, 4].map(melodyModelDegree), [undefined, undefined]);
});
