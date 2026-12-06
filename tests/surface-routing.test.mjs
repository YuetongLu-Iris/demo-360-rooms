import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<head>\s*<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, 'the inline router must run before the preview renders');

function redirects(search) {
  const calls = [];
  runInNewContext(script, { URLSearchParams, location: { search, replace: target => calls.push(target) } });
  return calls;
}

test('the NODE surface values route to their respective standalone displays', () => {
  for (const [surface, page] of Object.entries({
    'projector-wall': 'wall.html', 'table-1': 'blank.html', 'table-2': 'blank.html',
    panel: 'panel.html', control: 'panel.html',
  })) {
    assert.deepEqual(redirects(`?surface=${surface}`), [`./${page}`]);
  }
});

test('routing drops surface but preserves all other parameters', () => {
  const input = '?room=demo+room&surface=projector-wall&projection=cylindrical&tag=one&tag=two&surface=ignored';
  assert.deepEqual(redirects(input), ['./wall.html?room=demo+room&projection=cylindrical&tag=one&tag=two']);
});

test('the preview remains available without a recognized surface', () => {
  for (const search of ['', '?room=demo', '?surface=', '?surface=unknown', '?surface=constructor']) {
    assert.deepEqual(redirects(search), []);
  }
});

test('only the projector wall and control panel are embedded or linked in the preview', () => {
  const surfaces = tag => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*data-surface="([^"]+)"`, 'g'))].map(match => match[1]);
  assert.deepEqual(surfaces('iframe'), ['./wall.html', './panel.html']);
  assert.deepEqual(surfaces('a'), ['./wall.html', './panel.html']);
});

test('the unused display page has no visible content or external resources', () => {
  const blank = readFileSync(new URL('../blank.html', import.meta.url), 'utf8');
  assert.match(blank, /<body>\s*<\/body>/);
  assert.doesNotMatch(blank, /<script\b|\b(?:src|href)=/);
});
