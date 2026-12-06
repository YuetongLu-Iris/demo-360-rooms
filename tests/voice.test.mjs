import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchTranscript } from '../js/voice.js';

test('does not infer a color tone from "dream"', () => {
  assert.deepEqual(matchTranscript('My dream home is in Tokyo'), { city: 'tokyo' });
  assert.deepEqual(matchTranscript('cream'), { tone: 'warm_oak' });
});

test('keeps multi-prompt matches and longer one-edit typos', () => {
  assert.deepEqual(matchTranscript('A sunny condo in Lisbon with terracotta tones'), {
    house: 'condo', city: 'lisbon', tone: 'terracotta_linen',
  });
  assert.deepEqual(matchTranscript('A manson in Lisbón'), { house: 'mansion', city: 'lisbon' });
});
