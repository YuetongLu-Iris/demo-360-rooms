const I = [0, 4, 7];
const i = [0, 3, 7];
const seventh = [0, 4, 7, 10];
const minor7 = [0, 3, 7, 10];
const major9 = [0, 4, 7, 11, 14];
const sus = [0, 2, 7, 12];
const fifth = [0, 7, 12];
const pop = [[0, I], [7, I], [9, i], [5, I]];
const minor = [[0, i], [8, I], [3, I], [10, I]];
const shuffle = [[0, seventh], [0, seventh], [5, seventh], [0, seventh], [7, seventh], [5, seventh], [0, seventh], [7, seventh]];

export const moreStyles = {
  classical: { bpm: 88, tonic: 60, meter: 3, lead: 'piano', comp: 'pluck', progression: [[0, I], [4, i], [5, I], [7, seventh]],
    hits: [0, 1, 2], bass: [0], melody: [0, .5, 1.5, 2], drums: [], arpeggio: true, sustain: .95 },
  cinematic: { bpm: 76, tonic: 50, meter: 4, lead: 'strings', comp: 'brass', progression: minor,
    hits: [0, 2], bass: [0, 2], melody: [0, 1.5, 3], drums: [0, 3], kicks: [0], sustain: 1.65 },
  ambient: { bpm: 63, tonic: 56, meter: 4, lead: 'flute', comp: 'strings', progression: [[0, sus], [5, major9], [0, sus], [9, minor7]],
    hits: [0], bass: [0], melody: [0, 2.5], drums: [], sustain: 2.5 },
  house: { bpm: 122, tonic: 53, meter: 4, lead: 'synth', comp: 'pluck', progression: minor,
    hits: [.5, 1.5, 2.5, 3.5], bass: [.5, 1.5, 2.5, 3.5], melody: [0, .75, 1.5, 2.5, 3.25], drums: [.5, 1.5, 2.5, 3.5], kicks: [0, 1, 2, 3], staccato: true },
  techno: { bpm: 130, tonic: 48, meter: 4, lead: 'pulse', comp: 'synth', progression: [[0, i], [0, i], [1, I], [0, i]],
    hits: [0, 1.75, 3.5], bass: [0, .75, 1.5, 2, 3.25], melody: [.5, 1.25, 2.25, 3.5], drums: [.5, 1.25, 2.5, 3.75], kicks: [0, 1, 2, 3], staccato: true },
  rock: { bpm: 112, tonic: 52, meter: 4, lead: 'electric', comp: 'electric',
    progression: [[0, fifth], [3, fifth], [5, fifth], [7, fifth]],
    hits: [0, .5, 2, 2.5, 3.5], bass: [0, .5, 1, 2, 2.5, 3], melody: [0, 1.5, 2, 3.5], drums: [1, 3], kicks: [0, 2.5], staccato: true },
  folk: { bpm: 88, tonic: 55, meter: 4, lead: 'nylon', comp: 'pluck', progression: [[0, I], [5, I], [9, i], [7, I]],
    hits: [.5, 1.5, 2.5, 3.5], bass: [0, 2], melody: [0, .5, 2, 3], drums: [], arpeggio: true },
  reggae: { bpm: 77, tonic: 55, meter: 4, lead: 'organ', comp: 'electric', progression: [[0, I], [10, I], [5, I], [0, I]],
    hits: [.5, 1.5, 2.5, 3.5], bass: [0, 1.75, 3], melody: [.75, 2, 3.25], drums: [2, 3.5], kicks: [2], staccato: true },
  salsa: { bpm: 111, tonic: 57, meter: 4, lead: 'brass', comp: 'piano', progression: [[0, i], [5, i], [7, seventh], [0, minor7]],
    hits: [.5, 1.5, 2.5, 3.5], bass: [1.5, 3], melody: [0, 1.5, 2.5, 3.5], drums: [0, 1.5, 3], alternate: [1, 2], arpeggio: true },
  hip_hop: { bpm: 88, tonic: 51, meter: 4, lead: 'mallet', comp: 'rhodes', progression: [[0, minor7], [8, major9], [5, minor7], [7, seventh]],
    hits: [.12, 2, 3.63], bass: [0, 1.63, 2.75], melody: [.5, 1.62, 3.12], drums: [1.06, 2.5, 3.06], kicks: [0, 1.75, 2.5] },
  funk: { bpm: 104, tonic: 52, meter: 4, lead: 'brass', comp: 'electric', progression: [[0, seventh], [0, seventh], [5, seventh], [7, seventh]],
    hits: [.25, 1.5, 2.75, 3.5], bass: [0, .75, 1.5, 2, 2.75, 3.5], melody: [.25, 1.25, 2.5, 3.75], drums: [1, 2.25, 3], kicks: [0, 2, 3.5], staccato: true },
  blues: { bpm: 89, tonic: 55, meter: 4, lead: 'electric', comp: 'organ', progression: shuffle,
    hits: [0, 1.67, 2, 3.67], bass: [0, .67, 1, 1.67, 2, 2.67, 3, 3.67], melody: [0, .67, 1.67, 2.67], drums: [1, 3], kicks: [0, 2], staccato: true },
  chiptune: { bpm: 138, tonic: 60, meter: 4, lead: 'pulse', comp: 'pulse', progression: pop,
    hits: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], bass: [0, 1, 2, 3], melody: [0, .5, 1.25, 2, 2.5, 3.25], drums: [1, 3], arpeggio: true, staccato: true },
  synthwave: { bpm: 95, tonic: 55, meter: 4, lead: 'synth', comp: 'strings', progression: minor,
    hits: [0, 2], bass: [0, .5, 1, 1.5, 2, 2.5, 3, 3.5], melody: [.5, 1.5, 2, 3.5], drums: [1, 3], kicks: [0, 2], sustain: 1.3 },
  gospel: { bpm: 86, tonic: 58, meter: 4, lead: 'organ', comp: 'piano',
    progression: [[0, major9], [5, major9], [6, [0, 3, 6, 9]], [7, seventh]],
    hits: [0, .75, 2, 3.5], bass: [0, 1, 2.5, 3.5], melody: [0, 1, 2.5, 3.5], drums: [1, 3], kicks: [0, 2], sustain: 1.15 },
  kpop: { bpm: 111, tonic: 57, meter: 4, lead: 'synth', comp: 'mallet', progression: [[9, i], [5, I], [0, I], [7, I]],
    hits: [0, .75, 2, 3.25], bass: [0, 1.5, 2, 3], melody: [0, .5, 1.5, 2.75, 3.25], drums: [1, 2.5, 3], kicks: [0, 2, 3.5] },
  flamenco: { bpm: 108, tonic: 52, meter: 4, lead: 'nylon', comp: 'nylon', progression: [[5, i], [3, I], [1, I], [0, I]],
    hits: [.25, 1, 1.75, 2.5, 3.25], bass: [0, 2.5], melody: [0, .5, 1.75, 2.25, 3], drums: [0, 1.5, 2.5, 3.25], staccato: true },
  celtic: { bpm: 220, tonic: 62, meter: 6, noteUnit: 8, lead: 'flute', comp: 'nylon',
    progression: [[0, I], [5, I], [7, I], [0, I]],
    hits: [0, 3], bass: [0, 3], melody: [0, 1, 2, 3, 4, 5], drums: [0, 3], sustain: .82 },
  maqam: { bpm: 88, tonic: 57, meter: 4, lead: 'pluck', comp: 'nylon', progression: [[0, I], [1, I], [0, I], [5, i]],
    hits: [0, 1.5, 3], bass: [0, 2], melody: [0, .5, 1.25, 2.5, 3], drums: [0, 1.5, 2.5, 3.5], scale: [0, 1, 4, 5, 7, 8, 10], arpeggio: true },
  pop: { bpm: 105, tonic: 60, meter: 4, lead: 'synth', comp: 'piano', progression: pop,
    hits: [0, 1.5, 2.5], bass: [0, 1.5, 3], melody: [0, .5, 2, 2.75, 3.5], drums: [1, 3], kicks: [0, 2.5] },
};
