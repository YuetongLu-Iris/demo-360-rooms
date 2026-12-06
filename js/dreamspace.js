// The dream home is ONE room, built from the Gemini reference photos (window wall with the city in the middle, canvas
// on the left wall, bookshelf on the right wall, sideboard + turntable under the middle window, sofa and tables in front).
// The teammate's joystick and look pad still move the shared position in condo metres (23 m x 7.5 m); this maps it
// into the room so walking and looking keep working. The floor plan on the right pool draws the same room.
import { option } from './prompts.js';

export const DS = { X0: -3.6, X1: 3.6, Z0: -3, Z1: 4.2 };
const map = (v, pairs) => {
  for (const [[a0, a1], [b0, b1]] of pairs) if (v <= a1) return b0 + (Math.max(v, a0) - a0) / (a1 - a0) * (b1 - b0);
  const [[a0, a1], [b0, b1]] = pairs.at(-1); return b0 + (Math.min(v, a1) - a0) / (a1 - a0) * (b1 - b0);
};
// default standing point (condo living room, z = 1.875) lands at the photo's camera: front centre, whole room in view
export const toDream = (x, z) => ({ x: map(x, [[[-4.6, 4.6], [-3.2, 3.2]]]), z: map(z, [[[-3.75, 1.875], [-2.4, 3.45]], [[1.875, 3.75], [3.45, 3.85]]]) });

export function dreamRoomCity(state) {
  const custom = (state.custom?.city || '').toLowerCase();
  const pool = custom || (option('city', state.selections?.city)?.label || '').toLowerCase();
  if (/paris|france/.test(pool)) return 'paris';
  if (/new york|nyc|manhattan|brooklyn/.test(pool) || (!custom && state.selections?.city === 'new_york')) return 'ny';
  if (/tokyo|japan/.test(pool) || (!custom && state.selections?.city === 'tokyo')) return 'tokyo';
  if (/amalfi|positano|italy|coast/.test(pool)) return 'amalfi';
  return null;
}

export function cinematicYawMode(state) {
  if (state.phase !== 'reveal' || !dreamRoomCity(state)) return null;
  if (state.story?.ending) return 'finale';
  const asking = state.auraQ?.options?.length && !state.auraQ.chosen;
  if (asking || (state.story && !state.position && !state.yaw)) return 'guided';
  return null;
}

export function dreamCameraYaw(state, heading, time) {
  const mode = cinematicYawMode(state);
  if (mode === 'finale') return heading + Math.sin(time / 1000 * .15) * .05;
  if (mode === 'guided') {
    return heading + Math.sin(time / 1000 * .22) * .1;
  }
  return heading;
}
