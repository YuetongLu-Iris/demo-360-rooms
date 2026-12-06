import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recommendMusic } from '../js/music-director.js';
import { generateMusic, patches } from '../js/music.js';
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
