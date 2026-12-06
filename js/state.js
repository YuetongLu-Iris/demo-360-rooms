import { EMPTY_CUSTOM, parseDreamPrompt, preferredHouse, sanitizePreference } from './custom.js';
import { cameraPosition, roomForPosition, walk } from './navigation.js';
import { option, prompts, rooms } from './prompts.js';
import { matchTranscript } from './voice.js';
export function initialState(now = Date.now()) {
  return { phase: 'attract', step: 0, selections: Object.fromEntries(prompts.map(p => [p.key, p.options[0].id])), custom: { ...EMPTY_CUSTOM }, room: 'living', autoPan: true, fixedAngle: false, position: null, yaw: 0, pitch: 0, panStart: now, music: { playing: false, track: null } };
}
export function cameraYaw(state, now) {
  return state.yaw + (state.autoPan && !state.fixedAngle ? Math.max(0, now - state.panStart) * .000055 : 0);
}
export function cameraInputKey({ room, yaw, pitch, autoPan, panStart, fixedAngle, position }) {
  return JSON.stringify([room, yaw, pitch, autoPan, panStart, Boolean(fixedAngle), position?.x, position?.z]);
}
const boundPitch = value => Math.max(-.75, Math.min(.75, value));
function musicTrack(state, seed) {
  const custom = state.custom;
  const spec = parseDreamPrompt(custom?.note);
  const matched = matchTranscript(spec.text);
  return { seed, selections: {
    house: preferredHouse(state),
    city: matchTranscript(custom?.city || spec.city).city ?? matched.city ?? state.selections.city,
    tone: matchTranscript(custom?.tone || spec.tone).tone ?? matched.tone ?? state.selections.tone,
  } };
}
function updateMusic(state, now) {
  const currentTrack = state.music?.track;
  if (!currentTrack) return state;
  const track = musicTrack(state, (currentTrack.seed + 1) >>> 0);
  if (prompts.every(({ key }) => currentTrack.selections[key] === track.selections[key])) return state;
  return { ...state, music: { ...state.music, track, startedAt: state.music.playing ? now : null } };
}
export function reduce(state, action, now = Date.now()) {
  switch (action.type) {
    case 'start': return { ...state, phase: 'choose', step: 0 };
    case 'select':
    case 'custom': {
      const next = { ...state.selections };
      const custom = { ...EMPTY_CUSTOM, ...state.custom };
      for (const p of prompts) {
        const value = action.selections?.[p.key];
        if (option(p.key, value)) {
          next[p.key] = value;
          custom[p.key] = '';
        }
      }
      if (action.type === 'custom' && Object.hasOwn(EMPTY_CUSTOM, action.key)) {
        custom[action.key] = sanitizePreference(action.text);
        if (action.key === 'note') {
          Object.assign(custom, { house: '', city: '', tone: '' });
          const spec = parseDreamPrompt(custom.note);
          const categories = ['house', 'city', 'tone'].filter(key => spec[key]);
          const features = spec.rooms.length || spec.props.length || spec.pets.length || spec.bedrooms !== null || spec.bathrooms !== null;
          if (!features && ['house', 'city', 'tone'].includes(action.scope)
            && (!categories.length || (categories.length === 1 && categories[0] === action.scope))) custom[action.scope] = custom.note;
        }
      }
      const updated = updateMusic({ ...state, phase: 'choose', selections: next, custom }, now);
      return preferredHouse(updated) === preferredHouse(state) ? updated : { ...updated, position: null };
    }
    case 'step': return { ...state, phase: 'choose', step: state.phase === 'reveal' ? prompts.length - 1 : Math.min(prompts.length - 1, Math.max(0, state.step + action.delta)) };
    case 'reveal': return { ...state, phase: 'reveal', step: prompts.length - 1 };
    case 'room': return Object.hasOwn(rooms, action.room) ? {
      ...state, room: action.room, position: null, yaw: state.fixedAngle ? state.yaw : 0,
      pitch: state.fixedAngle ? state.pitch : 0, panStart: now + 4000,
    } : state;
    case 'turn': return { ...state, yaw: cameraYaw(state, now) + (action.yaw ?? 0), pitch: boundPitch(state.pitch + (action.pitch ?? 0)), panStart: now + 4000 };
    case 'fixed-angle': return { ...state, yaw: cameraYaw(state, now), fixedAngle: !state.fixedAngle, panStart: now + 4000 };
    case 'navigate': {
      const heading = cameraYaw(state, now);
      const yaw = heading + (state.fixedAngle ? 0 : action.yaw);
      const house = preferredHouse(state);
      const position = walk(house, cameraPosition(state, heading), yaw, action.strafe, action.forward, action.dt);
      return {
        ...state, yaw, position, room: roomForPosition(house, position.x), panStart: now + 4000,
        pitch: state.fixedAngle ? state.pitch : boundPitch(state.pitch + action.pitch),
      };
    }
    case 'pan': return { ...state, yaw: cameraYaw(state, now), autoPan: !state.autoPan, panStart: now };
    case 'music-play': {
      if (state.music?.playing) return state;
      const track = musicTrack(state, state.music?.track?.seed ?? action.seed);
      return { ...state, music: { playing: true, startedAt: now, track } };
    }
    case 'music-stop':
      return { ...state, music: { ...state.music, playing: false } };
    case 'music-regenerate': {
      const seed = action.seed === state.music?.track?.seed ? (action.seed + 1) >>> 0 : action.seed;
      const playing = state.music?.playing ?? false;
      return { ...state, music: { playing, startedAt: playing ? now : null, track: musicTrack(state, seed) } };
    }
    case 'reset': return initialState(now);
    default: return state;
  }
}
