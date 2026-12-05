import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateMusic } from '../js/music.js';
import { initialState, reduce } from '../js/state.js';

test('starts from an older snapshot and preserves music across prompt changes and stop/start', () => {
  const { music, ...legacy } = initialState();
  const started = reduce(legacy, { type: 'music-play', seed: 0 });
  assert.ok(started.music.playing);
  const changed = reduce(started, { type: 'select', selections: { tone: 'sage_birch' } });
  assert.equal(changed.music.track.selections.tone, 'warm_oak');
  const stopped = reduce(changed, { type: 'music-stop' });
  assert.equal(stopped.music.playing, false);
  const restarted = reduce(stopped, { type: 'music-play', seed: 123 }, started.music.startedAt + 1000);
  assert.deepEqual(restarted.music.track, started.music.track);
  assert.equal(restarted.music.startedAt, started.music.startedAt + 1000);
  assert.deepEqual(reduce(started, { type: 'reset' }).music, music);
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
  const melody = track => track.notes.filter(note => note.level === .17).map(({ beat, pitch }) => ({ beat, pitch }));
  assert.ok(melody(fresh).length > 0);
  assert.notDeepEqual(melody(original), melody(fresh));
  assert.deepEqual(fresh, generateMusic(JSON.parse(JSON.stringify(regenerated.music.track))));
});
