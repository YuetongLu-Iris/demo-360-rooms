import { EMPTY_CUSTOM, hasCustomExtras, parseDreamPrompt, preferredHouse, promptPreferenceFields, sanitizePreference, savedCustomPreferences } from './custom.js';
import { cinematicYawMode } from './dreamspace.js';
import { cameraPosition, roomForPosition, walk } from './navigation.js';
import { option, prompts, rooms } from './prompts.js';
export function initialState(now = Date.now()) {
  return { phase: 'attract', step: 0, selections: Object.fromEntries(prompts.map(p => [p.key, p.options[0].id])), custom: { ...EMPTY_CUSTOM }, customNoteFields: [], room: 'living', autoPan: true, fixedAngle: false, position: null, yaw: 0, pitch: 0, panStart: now };
}
export function cameraYaw(state, now) {
  const panning = state.autoPan && !state.fixedAngle && !cinematicYawMode(state);
  return state.yaw + (panning ? Math.max(0, now - state.panStart) * .000055 : 0);
}
export function cameraInputKey(state) {
  const { room, yaw, pitch, autoPan, panStart, fixedAngle, position } = state;
  return JSON.stringify([room, yaw, pitch, autoPan, panStart, Boolean(fixedAngle), position?.x, position?.z, cinematicYawMode(state)]);
}
const boundPitch = value => Math.max(-.75, Math.min(.75, value));
export function reduce(state, action, now = Date.now()) {
  const next = reduceAction(state, action, now);
  const restoresRoomQuestion = action.type === 'restore-story' && next.phase === 'reveal';
  if (!restoresRoomQuestion && cinematicYawMode(state) && !cinematicYawMode(next) && next.panStart < now) {
    return { ...next, panStart: now };
  }
  return next;
}
function reduceAction(state, action, now) {
  switch (action.type) {
    case 'start': return { ...state, phase: 'choose', step: 0 };
    case 'restart-story': return { ...initialState(now), phase: 'choose' };
    case 'restore-story': {
      const { checkpoint } = action;
      const next = { ...state, aura: '', auraQ: null };
      for (const key of ['phase', 'step', 'dreamCity', 'selections', 'custom', 'customNoteFields', 'customNoteScope', 'tastes', 'story', 'routine']) {
        if (Object.hasOwn(checkpoint, key)) next[key] = checkpoint[key];
        else delete next[key];
      }
      if (next.story) {
        const story = { ...next.story };
        delete story.playing;
        const song = next.tastes?.song, currentSong = state.tastes?.song;
        if (song && currentSong && ['q', 'title', 'by', 'preview'].every(key => song[key] === currentSong[key])
          && typeof state.story?.playing === 'boolean') story.playing = state.story.playing;
        next.story = story;
      }
      return next;
    }
    case 'select':
    case 'custom':
    case 'clear-custom': {
      const next = { ...state.selections };
      const { custom, noteFields, noteScope } = savedCustomPreferences(state);
      let customNoteFields = noteFields;
      let customNoteScope = noteScope;
      const separate = key => { customNoteFields = customNoteFields.filter(field => field !== key); };
      for (const p of prompts) {
        const value = action.selections?.[p.key];
        if (option(p.key, value)) {
          next[p.key] = value;
          custom[p.key] = '';
          separate(p.key);
        }
      }
      if (action.type === 'clear-custom' && action.key === 'note') {
        for (const key of customNoteFields) custom[key] = '';
        customNoteFields = [];
        custom.note = '';
      } else if (action.type === 'custom' && action.key === 'note') {
        const spec = parseDreamPrompt(action.text);
        const patch = promptPreferenceFields(spec, action.scope);
        const replacing = noteScope !== null && action.scope === noteScope;
        if (replacing) for (const key of customNoteFields) custom[key] = '';
        Object.assign(custom, patch);
        if (replacing || hasCustomExtras(spec) || !hasCustomExtras(parseDreamPrompt(custom.note))) {
          custom.note = spec.text;
          customNoteFields = Object.keys(patch);
          customNoteScope = action.scope;
        } else {
          for (const key of Object.keys(patch)) separate(key);
        }
      } else if (action.type !== 'select' && Object.hasOwn(EMPTY_CUSTOM, action.key)) {
        custom[action.key] = action.type === 'custom' ? sanitizePreference(action.text) : '';
        separate(action.key);
      }
      if (!customNoteFields.length && !hasCustomExtras(parseDreamPrompt(custom.note))) custom.note = '';
      if (!custom.note) customNoteScope = null;
      const updated = { ...state, phase: 'choose', selections: next, custom, customNoteFields, customNoteScope };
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
    case 'story': { // the Christmas story beats: lights, record playing, star, movie night, popcorn, reading, ending
      const keys = ['lights', 'playing', 'star', 'movie', 'popcorn', 'reading', 'ending'], patch = {};
      for (const k of keys) if (typeof action.patch?.[k] === 'boolean') patch[k] = action.patch[k];
      return { ...state, story: { ...(state.story ?? {}), ...patch } };
    }
    case 'dreamCity': return { ...state, dreamCity: ['paris', 'ny', 'tokyo', 'amalfi'].includes(action.value) ? action.value : null };
    case 'taste': {
      if (!['film', 'song', 'book', 'art', 'word'].includes(action.kind)) return state;
      const value = Object.fromEntries(['q', 'title', 'by', 'art', 'preview']
        .map(key => [key, typeof action.value?.[key] === 'string' ? action.value[key].slice(0, 400) : ''])
        .filter(([, text]) => text));
      return { ...state, tastes: { ...(state.tastes ?? {}), [action.kind]: value } };
    }
    case 'time': {
      // morning, day, afternoon ('sunset' is an alias), night; 'default' clears it back to the neutral look
      if (action.value === 'default') { const { timeOfDay, ...rest } = state; return rest; }
      const value = action.value === 'sunset' ? 'afternoon' : action.value;
      return ['morning', 'day', 'afternoon', 'night'].includes(value) ? { ...state, timeOfDay: value } : state;
    }
    case 'routine': {
      const step = Number.isInteger(action.step) && action.step >= 0 && action.step <= 6 ? action.step : 0;
      const drink = ['coffee', 'matcha', 'tea', 'water'].includes(action.drink) ? action.drink : state.routine?.drink;
      return { ...state, routine: step ? { step, drink } : null };
    }
    case 'aura': {
      // Aura's current question: text in state.aura (string, as before) and its options in state.auraQ
      const text = typeof action.text === 'string' ? action.text.slice(0, 200) : '';
      const options = Array.isArray(action.options) ? action.options.slice(0, 6)
        .map(o => ({ id: String(o?.id ?? '').slice(0, 40), label: String(o?.label ?? '').slice(0, 60) })).filter(o => o.id && o.label) : [];
      const kind = typeof action.kind === 'string' ? action.kind.slice(0, 20) : '';
      return { ...state, aura: text, auraQ: options.length || kind ? { kind, step: Number(action.step) || 0, options, chosen: null } : null };
    }
    case 'aura-pick': return state.auraQ ? { ...state, auraQ: { ...state.auraQ, chosen: String(action.id ?? '').slice(0, 40) || null } } : state;
    case 'reset': return initialState(now);
    default: return state;
  }
}
