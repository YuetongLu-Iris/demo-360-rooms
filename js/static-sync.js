import { connect } from '../vendor/mqtt.esm.js';
import { EMPTY_CUSTOM, sanitizePreference } from './custom.js';
import { houses, option, prompts, rooms } from './prompts.js';

const brokers = ['wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const liveInterval = 40;
const checkpointInterval = 300;
const stateTTL = 2 * 60 * 60;
const maxMessageSize = 8_192;
const preferenceKeys = prompts.map(({ key }) => key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = Number.isFinite;
const revision = value => Number.isSafeInteger(value) && value >= 0;
const clientID = value => typeof value === 'string' && /^[a-z0-9-]{1,64}$/i.test(value);
const safeID = value => value == null || (typeof value === 'string' && !Object.hasOwn(Object.prototype, value));
const selections = value => record(value)
  && preferenceKeys.every(key => typeof value[key] === 'string' && option(key, value[key]));

function validMusic(music) {
  if (!record(music) || typeof music.playing !== 'boolean') return false;
  if (music.track === null) return !music.playing;
  const { track } = music;
  return record(track) && revision(track.seed) && selections(track.selections) && record(track.direction)
    && ['id', 'blend', 'instrument', 'accent'].every(key => safeID(track.direction[key]))
    && record(track.direction.mood)
    && ['energy', 'valence', 'warmth', 'intimacy'].every(key => finite(track.direction.mood[key]) && Math.abs(track.direction.mood[key]) <= 8)
    && (!music.playing || finite(music.startedAt));
}

export function readStaticMessage(kind, bytes) {
  if (bytes.length > maxMessageSize) return null;
  let message;
  try { message = JSON.parse(bytes.toString()); } catch { return null; }
  if (!record(message) || !clientID(message.origin)) return null;
  if (kind === 'pose') {
    return revision(message.revision) && typeof message.house === 'string' && Object.hasOwn(houses, message.house)
      && typeof message.room === 'string' && Object.hasOwn(rooms, message.room)
      && [message.x, message.z, message.yaw].every(finite) && typeof message.preview === 'boolean'
      && typeof message.inputKey === 'string' && message.inputKey.length <= 256
      ? { origin: message.origin, revision: message.revision, house: message.house, room: message.room,
        x: message.x, z: message.z, yaw: message.yaw, preview: message.preview, inputKey: message.inputKey } : null;
  }
  if (kind !== 'state' && kind !== 'walk') return null;
  const { state } = message;
  if (!revision(message.version) || message.version > (Date.now() + 86_400_000) * 1000
    || !record(state) || !['attract', 'choose', 'reveal'].includes(state.phase)
    || !revision(state.step) || state.step >= prompts.length || !selections(state.selections)
    || typeof state.room !== 'string' || !Object.hasOwn(rooms, state.room)
    || typeof state.autoPan !== 'boolean' || typeof state.fixedAngle !== 'boolean'
    || ![state.yaw, state.pitch, state.panStart].every(finite) || Math.abs(state.pitch) > .75
    || (state.position !== null && (!record(state.position) || !finite(state.position.x) || !finite(state.position.z)))
    || !record(state.custom) || !Object.keys(EMPTY_CUSTOM).every(key => state.custom[key] === sanitizePreference(state.custom[key]))
    || !Array.isArray(state.customNoteFields) || !state.customNoteFields.every(key => preferenceKeys.includes(key))
    || (state.customNoteScope != null && !preferenceKeys.includes(state.customNoteScope))
    || (state.musicPrompt != null && state.musicPrompt !== sanitizePreference(state.musicPrompt))
    || (state.clearedMusicPrompts != null && (!Array.isArray(state.clearedMusicPrompts)
      || !state.clearedMusicPrompts.every(text => text === sanitizePreference(text))))
    || (state.music != null && !validMusic(state.music))) return null;
  return { version: message.version, origin: message.origin, state };
}

export function staticTopics(deployment, room) {
  const base = `dream-home/v1/${encodeURIComponent(deployment)}/${room}`;
  return Object.fromEntries(['state', 'walk', 'pose'].map(kind => [kind, `${base}/${kind}`]));
}

export function startStaticSync({ deployment, room, onState, onPose, connectClient = connect }) {
  const topics = staticTopics(deployment, room);
  const messageTypes = new Map(Object.entries(topics).map(([kind, topic]) => [topic, kind]));
  const clients = new Set();
  const hydrationTimers = new Map();
  let newest;
  let pendingWalk;
  let liveTimer;
  let checkpointTimer;
  const connected = new Set();
  const sent = new WeakMap();

  const retained = { qos: 1, retain: true, properties: { messageExpiryInterval: stateTTL } };
  function retain(client, message) {
    client.publish(topics.state, JSON.stringify(message), retained);
    sent.set(client, message);
  }
  function broadcast(kind, message) {
    if (!connected.size) return;
    if (kind === 'state') for (const client of connected) retain(client, message);
    else {
      const bytes = JSON.stringify(message);
      for (const client of connected) client.publish(topics[kind], bytes, { qos: 0 });
    }
  }
  function checkpoint() {
    clearTimeout(checkpointTimer);
    checkpointTimer = undefined;
    if (newest) broadcast('state', newest);
  }
  function flushWalk() {
    liveTimer = undefined;
    if (pendingWalk) broadcast('walk', pendingWalk);
    pendingWalk = undefined;
  }
  function isLater(a, b) {
    return !b || a.version > b.version || (a.version === b.version && a.origin > b.origin);
  }
  for (const broker of brokers) {
    const client = connectClient(broker, {
      protocolVersion: 5, clean: true, reconnectPeriod: 3_000, connectTimeout: 5_000, queueQoSZero: false, resubscribe: false,
    });
    clients.add(client);
    client.on('error', () => {});
    client.on('close', () => {
      connected.delete(client);
      clearTimeout(hydrationTimers.get(client));
      hydrationTimers.delete(client);
      sent.delete(client);
    });
    client.on('connect', () => {
      client.subscribe({ [topics.state]: { qos: 1 }, [topics.walk]: { qos: 0 }, [topics.pose]: { qos: 0 } }, (error, granted) => {
        if (error || granted?.length !== 3 || granted.some(entry => entry.qos > 1) || !client.connected) return;
        hydrationTimers.set(client, setTimeout(() => {
          hydrationTimers.delete(client);
          if (!client.connected) return;
          connected.add(client);
          if (newest && newest !== sent.get(client)) retain(client, newest);
        }, 300));
      });
    });
    client.on('message', (topic, bytes) => {
      const kind = messageTypes.get(topic);
      const message = readStaticMessage(kind, bytes);
      if (!message) return;
      if (kind === 'pose') onPose(message);
      else {
        if (newest && isLater(message, newest)) {
          newest = undefined;
          pendingWalk = undefined;
        }
        onState(message);
      }
    });
  }
  return {
    publishState(next, moving = false) {
      newest = next;
      if (moving) {
        pendingWalk = next;
        liveTimer ??= setTimeout(flushWalk, liveInterval);
        checkpointTimer ??= setTimeout(checkpoint, checkpointInterval);
      } else {
        pendingWalk = undefined;
        checkpoint();
      }
    },
    publishPose: pose => broadcast('pose', pose),
    close() {
      clearTimeout(liveTimer);
      clearTimeout(checkpointTimer);
      for (const timer of hydrationTimers.values()) clearTimeout(timer);
      hydrationTimers.clear();
      connected.clear();
      for (const client of clients) client.end(true);
    },
  };
}
