import { EMPTY_CUSTOM, hasCustomExtras, parseDreamPrompt, preferredHouse, promptPreferenceFields, sanitizePreference, savedCustomPreferences } from './custom.js';
import { cameraPosition, roomForPosition, walk } from './navigation.js';
import { musicCues, recommendMusic } from './music-director.js';
import { option, prompts, rooms } from './prompts.js';
import { matchTranscript } from './voice.js';
export function initialState(now = Date.now()) {
  return { phase: 'attract', step: 0, selections: Object.fromEntries(prompts.map(p => [p.key, p.options[0].id])), custom: { ...EMPTY_CUSTOM }, customNoteFields: [], room: 'living', autoPan: true, fixedAngle: false, position: null, yaw: 0, pitch: 0, panStart: now, music: { playing: false, track: null } };
}
export function cameraYaw(state, now) {
  return state.yaw + (state.autoPan && !state.fixedAngle ? Math.max(0, now - state.panStart) * .000055 : 0);
}
export function cameraInputKey({ room, yaw, pitch, autoPan, panStart, fixedAngle, position }) {
  return JSON.stringify([room, yaw, pitch, autoPan, panStart, Boolean(fixedAngle), position?.x, position?.z]);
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
        const hasMusicCues = Boolean(cues.genres.length || cues.voices.length || cues.moods.length || cues.settings.length || cues.requested);
        const directMusic = cues.genres.length || cues.voices.length || cues.requested || /\b(?:music|soundtrack|playlist)\b/i.test(spec.text)
          || cues.moods.some(([pattern]) => spec.text.toLowerCase().match(pattern)?.[0] === spec.text.toLowerCase());
        const musicalSetting = spec.city.toLowerCase() === 'sunset' && /\bat sunset\b/i.test(spec.text);
        const roomDescription = /\brooms?$/i.test(spec.text.split(/[,;]|\s+(?:with|in|at|for|by)\b/i)[0].trim());
        const musicOnly = hasMusicCues && directMusic && !roomDescription && !spec.house && (!spec.city || musicalSetting) && !spec.tone
          && !hasCustomExtras({ ...spec, props: spec.props.filter(prop => prop.id !== 'piano'
            || !cues.voices.some(voice => voice.id === 'piano' || voice.id === 'rhodes')) });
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
    case 'reset': return initialState(now);
    default: return state;
  }
}
