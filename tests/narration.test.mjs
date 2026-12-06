import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { auraClip, auraLines } from '../js/narration.js';

test('Aura has local audio for every built-in line and uses no clip for a dynamic reply', async () => {
  for (const line of Object.values(auraLines)) {
    const source = new URL(auraClip(line));
    const audio = await readFile(source);
    assert.equal(audio.subarray(0, 3).toString(), 'ID3', line);
    assert.ok(audio.length > 1000, line);
  }
  assert.equal(auraClip('A reply composed during the conversation.'), undefined);
});
