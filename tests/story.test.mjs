import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canSkipStoryQuestion } from '../js/story.js';

test('only canvas, film, book and song choices can be skipped', () => {
  for (const kind of ['art', 'film', 'book', 'song']) assert.equal(canSkipStoryQuestion(kind), true, kind);
  for (const kind of ['city', 'lights', 'play', 'star', 'choice', 'more', 'popcorn']) {
    assert.equal(canSkipStoryQuestion(kind), false, kind);
  }
});
