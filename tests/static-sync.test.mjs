import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { initialState, reduce } from '../js/state.js';
import { readStaticMessage, startStaticSync, staticTopics } from '../js/static-sync.js';

const deployment = 'https://example.test/dream-home/';
const origin = 'device-a';
const snapshot = (version, state = initialState()) => ({ origin, version, state });
const wire = value => Buffer.from(JSON.stringify(value));

test('static room topics isolate different deployments and room IDs', () => {
  const normal = staticTopics(deployment, 'default');
  assert.notEqual(normal.state, staticTopics(deployment, 'other').state);
  assert.notEqual(normal.state, staticTopics('https://example.test/another-app/', 'default').state);
  assert.notEqual(normal.state, normal.walk);
  assert.ok(!Object.values(normal).some(topic => /[#+]/.test(topic)));
});

test('static sync rejects corrupt or oversized snapshots and accepts the turntable song and story state', () => {
  const song = reduce(initialState(), { type: 'taste', kind: 'song', value: { title: 'Song', preview: 'https://example.test/preview.mp3' } });
  const playing = reduce(song, { type: 'story', patch: { playing: true } });
  assert.deepEqual(readStaticMessage('state', wire(snapshot(3, playing))), snapshot(3, playing));
  const stopped = reduce(playing, { type: 'story', patch: { playing: false } });
  assert.deepEqual(readStaticMessage('state', wire(snapshot(4, stopped))), snapshot(4, stopped));
  assert.equal(readStaticMessage('walk', wire(snapshot(2, { ...playing, position: { x: '1', z: 2 } }))), null);
  assert.equal(readStaticMessage('state', wire(snapshot(1, { ...playing, step: 99 }))), null);
  assert.equal(readStaticMessage('state', wire(snapshot(Number.MAX_SAFE_INTEGER))), null);
  assert.equal(readStaticMessage('pose', wire({ origin, revision: 1, room: 'constructor' })), null);
  assert.equal(readStaticMessage('state', Buffer.from('{')), null);
  assert.equal(readStaticMessage('state', Buffer.alloc(8193)), null);
});

test('a surviving broker sends current motion without retention and checkpoints the latest state for late joins', async () => {
  const clients = [];
  const received = [];
  const room = 'demo';
  const topics = staticTopics(deployment, room);
  const relay = startStaticSync({
    deployment, room, onState: next => received.push(next), onPose() {},
    connectClient() {
      const client = new EventEmitter();
      client.log = [];
      client.publish = (...args) => client.log.push(args);
      client.subscribe = (requested, done) => {
        done(null, Object.entries(requested).map(([topic, { qos }]) => ({ topic, qos })));
      };
      client.end = () => { client.connected = false; };
      clients.push(client);
      return client;
    },
  });
  try {
    const [blocked, online] = clients;
    online.connected = true;
    online.emit('connect');
    const saved = { ...snapshot(9), origin: 'other-device' };
    online.emit('message', topics.state, wire(saved));
    assert.deepEqual(received, [saved]);
    await delay(340);
    relay.publishState(snapshot(10));
    relay.publishState(snapshot(11), true);
    relay.publishState(snapshot(12), true);
    await delay(45);
    const [topic, data, options] = online.log.at(-1);
    assert.equal(topic, topics.walk);
    assert.equal(JSON.parse(data).version, 12);
    assert.deepEqual(options, { qos: 0 });
    await delay(300);
    assert.deepEqual(blocked.log, []);
    assert.deepEqual(online.log.map(([topic, payload, options]) => [topic, JSON.parse(payload).version, !!options.retain]),
      [[topics.state, 10, true], [topics.walk, 12, false], [topics.state, 12, true]]);
    assert.equal(online.log.at(-1)[2].properties.messageExpiryInterval, 7200);
  } finally {
    relay.close();
  }
});
