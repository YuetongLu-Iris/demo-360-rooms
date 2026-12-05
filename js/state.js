import { option, prompts, rooms } from './prompts.js';
export function initialState(now = Date.now()) {
  return { phase: 'attract', step: 0, selections: Object.fromEntries(prompts.map(p => [p.key, p.options[0].id])), room: 'living', autoPan: true, yaw: 0, pitch: 0, panStart: now, music: { playing: false, track: null } };
}
export function cameraYaw(state, now) {
  return state.yaw + (state.autoPan ? Math.max(0, now - state.panStart) * .000055 : 0);
}
export function cameraInputKey({ room, yaw, pitch, autoPan, panStart }) {
  return JSON.stringify([room, yaw, pitch, autoPan, panStart]);
}
export function reduce(state, action, now = Date.now()) {
  switch (action.type) {
    case 'start': return { ...state, phase: 'choose', step: 0 };
    case 'select': {
      const next = { ...state.selections };
      for (const p of prompts) {
        const value = action.selections?.[p.key];
        if (option(p.key, value)) next[p.key] = value;
      }
      return { ...state, phase: 'choose', selections: next };
    }
    case 'step': return { ...state, phase: 'choose', step: state.phase === 'reveal' ? prompts.length - 1 : Math.min(prompts.length - 1, Math.max(0, state.step + action.delta)) };
    case 'reveal': return { ...state, phase: 'reveal', step: prompts.length - 1 };
    case 'room': return Object.hasOwn(rooms, action.room) ? { ...state, room: action.room, yaw: 0, pitch: 0, panStart: now + 4000 } : state;
    case 'turn': return { ...state, yaw: cameraYaw(state, now) + (action.yaw ?? 0), pitch: Math.max(-0.4, Math.min(0.4, state.pitch + (action.pitch ?? 0))), panStart: now + 4000 };
    case 'pan': return { ...state, yaw: cameraYaw(state, now), autoPan: !state.autoPan, panStart: now };
    case 'music-play':
      return state.music?.playing ? state : { ...state, music: { playing: true, startedAt: now, track: state.music?.track ?? { seed: action.seed, selections: state.selections } } };
    case 'music-stop':
      return { ...state, music: { ...state.music, playing: false } };
    case 'music-regenerate': {
      const seed = action.seed === state.music?.track?.seed ? (action.seed + 1) >>> 0 : action.seed;
      const playing = state.music?.playing ?? false;
      return { ...state, music: { playing, startedAt: playing ? now : null, track: { seed, selections: state.selections } } };
    }
    case 'reset': return initialState(now);
    default: return state;
  }
}
