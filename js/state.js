import { EMPTY_CUSTOM, hasCustomExtras, parseDreamPrompt, preferredHouse, promptPreferenceFields, sanitizePreference, savedCustomPreferences } from './custom.js';
import { cinematicYawMode } from './dreamspace.js';
import { cameraPosition, roomForPosition, walk } from './navigation.js';
import { musicCues, recommendMusic } from './music-director.js';
import { option, prompts, rooms } from './prompts.js';
import { matchTranscript } from './voice.js';
export function initialState(now = Date.now()) {
  return { phase: 'attract', step: 0, selections: Object.fromEntries(prompts.map(p => [p.key, p.options[0].id])), custom: { ...EMPTY_CUSTOM }, customNoteFields: [], room: 'living', autoPan: true, fixedAngle: false, position: null, yaw: 0, pitch: 0, panStart: now, music: { playing: false, track: null } };
}
export function requestedTurntablePreview(state) {
  return state.story?.playing ? state.tastes?.song?.preview : undefined;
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
function musicTrack(state, seed) {
  const { custom } = savedCustomPreferences(state);
  const selections = {
    house: preferredHouse(state),
    city: matchTranscript(custom.city).city ?? state.selections.city,
    tone: matchTranscript(custom.tone).tone ?? state.selections.tone,
  };
  const prompt = state.musicPrompt ?? custom.note;
  return { seed, selections, direction: recommendMusic({
    ...selections, cityText: custom.city, toneText: custom.tone, houseText: custom.house, prompt,
    designPrompt: state.musicPrompt ? custom.note : '',
    clearedMusicPrompts: state.clearedMusicPrompts,
    allowPromptLocation: Boolean(custom.city || !parseDreamPrompt(prompt).city),
  }) };
}
function updateMusic(state, now) {
  const currentTrack = state.music?.track;
  if (!currentTrack) return state;
  const track = musicTrack(state, (currentTrack.seed + 1) >>> 0);
  if (prompts.every(({ key }) => currentTrack.selections[key] === track.selections[key])
    && JSON.stringify(currentTrack.direction) === JSON.stringify(track.direction)) return state;
  return { ...state, music: { ...state.music, track, startedAt: state.music.playing ? now : null } };
}
export function reduce(state, action, now = Date.now()) {
  const next = reduceAction(state, action, now);
  if (cinematicYawMode(state) && !cinematicYawMode(next) && next.panStart < now) {
    return { ...next, panStart: now };
  }
  return next;
}
function reduceAction(state, action, now) {
  switch (action.type) {
    case 'start': return { ...state, phase: 'choose', step: 0 };
    case 'select':
    case 'custom':
    case 'clear-custom': {
      const next = { ...state.selections };
      const { custom, noteFields, noteScope } = savedCustomPreferences(state);
      let customNoteFields = noteFields;
      let customNoteScope = noteScope;
      let musicPrompt = state.musicPrompt ?? null;
      let clearedMusicPrompts = state.clearedMusicPrompts ?? [];
      let phase = 'choose';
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
        musicPrompt = null;
      } else if (action.type === 'clear-custom' && action.key === 'music') {
        if (musicPrompt && Object.values(custom).includes(musicPrompt)) clearedMusicPrompts = [...clearedMusicPrompts, musicPrompt];
        musicPrompt = null;
        phase = state.phase;
      } else if (action.type === 'custom' && action.key === 'note') {
        const spec = parseDreamPrompt(action.text);
        clearedMusicPrompts = clearedMusicPrompts.filter(text => text !== spec.text);
        const cues = musicCues(spec.text);
        const musicCommand = cues.requested && /^(?:play\b|(?:genre|soundtrack|music)\s*[:=])/i.test(spec.text);
        const hasMusicCues = Boolean(cues.genres.length || cues.voices.length || cues.moods.length || cues.settings.length || cues.requested);
        const directMusic = cues.genres.length || cues.voices.length || cues.requested || /\b(?:music|soundtrack|playlist)\b/i.test(spec.text)
          || cues.moods.some(([pattern]) => spec.text.toLowerCase().match(pattern)?.[0] === spec.text.toLowerCase());
        const musicalSetting = spec.city.toLowerCase() === 'sunset' && /\bat sunset\b/i.test(spec.text);
        const roomDescription = /\brooms?$/i.test(spec.text.split(/[,;]|\s+(?:with|in|at|for|by)\b/i)[0].trim());
        const musicOnly = musicCommand || (hasMusicCues && directMusic && !roomDescription && !spec.house && (!spec.city || musicalSetting) && !spec.tone
          && !hasCustomExtras({ ...spec, props: spec.props.filter(prop => prop.id !== 'piano'
            || !cues.voices.some(voice => voice.id === 'piano' || voice.id === 'rhodes')) }));
        if (musicOnly) {
          musicPrompt = spec.text;
          phase = state.phase;
        } else {
          const patch = promptPreferenceFields(spec, action.scope);
          const replacing = noteScope !== null && action.scope === noteScope;
          if (replacing) for (const key of customNoteFields) custom[key] = '';
          Object.assign(custom, patch);
          if (replacing || hasCustomExtras(spec) || !hasCustomExtras(parseDreamPrompt(custom.note))) {
            custom.note = spec.text;
            customNoteFields = Object.keys(patch);
            customNoteScope = action.scope;
            if (cues.genres.length || cues.voices.length || cues.requested) musicPrompt = null;
          } else {
            for (const key of Object.keys(patch)) separate(key);
            if (hasMusicCues && (!musicPrompt || cues.genres.length || cues.voices.length || cues.requested)) musicPrompt = spec.text;
          }
        }
      } else if (action.type !== 'select' && Object.hasOwn(EMPTY_CUSTOM, action.key)) {
        custom[action.key] = action.type === 'custom' ? sanitizePreference(action.text) : '';
        separate(action.key);
      }
      if (!customNoteFields.length && !hasCustomExtras(parseDreamPrompt(custom.note))) custom.note = '';
      if (!custom.note) customNoteScope = null;
      clearedMusicPrompts = clearedMusicPrompts.filter(text => Object.values(custom).includes(text));
      const updated = updateMusic({ ...state, phase, selections: next, custom, customNoteFields, customNoteScope, musicPrompt, clearedMusicPrompts }, now);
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
    case 'reset': {
      const next = initialState(now);
      return action.keepWelcomeMusic && state.phase === 'attract' && state.music?.playing
        ? { ...next, music: state.music, musicPrompt: state.musicPrompt }
        : next;
    }
    default: return state;
  }
}
