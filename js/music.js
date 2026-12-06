import { hidden, output } from './music-model.js';
import { recommendMusic } from './music-director.js';
import { moreStyles } from './music-styles.js';

const maj9 = [0, 4, 7, 11, 14];
const min7 = [0, 3, 7, 10];
const min = [0, 3, 7];
const dom7 = [0, 4, 7, 10];
const major = [0, 4, 7];
const turnaround = [[2, min7], [7, dom7], [0, maj9], [9, dom7], [2, min7], [7, dom7], [0, maj9], [0, maj9]];
const sunset = [[0, maj9], [9, min7], [2, min7], [7, dom7]];
const styles = {
  ...moreStyles,
  swing: { bpm: 112, tonic: 58, meter: 4, lead: 'piano', comp: 'piano', progression: turnaround,
    hits: [0, 1.67, 2.67], bass: [0, 1, 2, 3], melody: [0, .67, 1.67, 2, 3.67], drums: [1, 2.67, 3] },
  musette: { bpm: 115, tonic: 60, meter: 3, lead: 'reed', comp: 'reed',
    progression: [[0, major], [5, major], [7, dom7], [0, major]],
    hits: [1, 2], bass: [0], melody: [0, .5, 1, 2.5], drums: [] },
  city_pop: { bpm: 100, tonic: 53, meter: 4, lead: 'rhodes', comp: 'rhodes',
    progression: [[5, maj9], [4, min7], [9, dom7], [2, min7], [7, dom7], [0, maj9], [2, min7], [7, dom7]],
    hits: [0, .75, 2, 3.5], bass: [0, 1.5, 2, 3.5], melody: [.5, 1.5, 2.75, 3.5], drums: [1, 3, 3.5] },
  neo_soul: { bpm: 82, tonic: 56, meter: 4, lead: 'rhodes', comp: 'rhodes',
    progression: [[9, min7], [5, maj9], [2, min7], [4, dom7]],
    hits: [.25, 1.75, 3.25], bass: [0, 2.25, 3.5], melody: [.75, 1.5, 2.5, 3.25], drums: [1.07, 2.57, 3.07] },
  bossa: { bpm: 94, tonic: 57, meter: 4, lead: 'nylon', comp: 'nylon', progression: sunset,
    hits: [0, 1.5, 2.5, 3.5], bass: [0, 2, 3.5], melody: [.5, 1.5, 3, 3.5], drums: [0, 1.5, 3] },
  lofi: { bpm: 72, tonic: 60, meter: 4, lead: 'rhodes', comp: 'piano', progression: sunset,
    hits: [0, 2.07], bass: [0, 2.5], melody: [.5, 1.5, 3], drums: [1.06, 3.06] },
  fado: { bpm: 80, tonic: 62, meter: 4, lead: 'nylon', comp: 'nylon',
    progression: [[0, min], [5, min], [7, dom7], [0, min]],
    hits: [.5, 1.5, 2.5, 3.5], bass: [0, 2], melody: [0, 1, 2.5, 3.5], drums: [] },
};

export const patches = {
  piano: { attack: .009, partials: [[1, .65], [2, .21], [3.01, .09], [4.02, .05]] },
  rhodes: { attack: .018, partials: [[1, .78], [2, .11], [3, .065], [7, .045]] },
  reed: { attack: .047, partials: [[1, .44], [1.004, .21], [2, .17], [3, .12], [5, .06]] },
  nylon: { attack: .007, partials: [[1, .48], [2, .29], [3, .15], [4, .08]] },
  strings: { attack: .16, partials: [[1, .41], [.996, .21], [2, .2], [3, .11], [4, .07]] },
  bass: { attack: .016, partials: [[1, .8], [2, .17], [3, .03]] },
  electric: { attack: .008, partials: [[1, .5], [2, .12], [3, .24], [5, .1], [7, .04]] },
  flute: { attack: .074, sustain: true, partials: [[1, .88], [2, .08], [3, .03], [4, .01]] },
  brass: { attack: .033, sustain: true, partials: [[1, .49], [2, .25], [3, .16], [4, .075], [6, .025]] },
  organ: { attack: .023, sustain: true, partials: [[1, .54], [2, .26], [3, .12], [4, .08]] },
  pluck: { attack: .006, partials: [[1, .55], [2, .18], [3, .12], [4, .1], [5, .05]] },
  synth: { attack: .027, partials: [[1, .45], [1.005, .24], [2, .18], [3, .09], [4, .04]] },
  pulse: { attack: .007, sustain: true, partials: [[1, .64], [3, .2], [5, .105], [7, .055]] },
  mallet: { attack: .007, partials: [[1, .82], [2.76, .12], [4, .045], [5.4, .015]] },
  kick: { attack: .006, partials: [[1, .91], [2.15, .07], [3.7, .02]] },
};

function randomSource(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let value = Math.imul(seed ^ seed >>> 15, seed | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function predict(previous, beat, chord, random) {
  const layer = hidden.map(row => Math.tanh(row[previous] + row[8 + beat] + row[12 + chord]));
  const weights = output.map(row => Math.exp(row.reduce((sum, w, i) => sum + w * layer[i], 0) * .82));
  let sample = random() * weights.reduce((sum, w) => sum + w, 0);
  return weights.findIndex(weight => (sample -= weight) < 0);
}

export const melodyModelDegree = root => ({ 0: 0, 5: 3, 7: 4, 9: 5 }[root]);

export function generateMusic({ seed, selections, direction = recommendMusic(selections) }) {
  const { id, mood, instrument, blend, accent } = direction;
  const style = styles[id] ?? styles.lofi;
  const { bpm, meter, noteUnit = 4, tonic, lead, comp, progression, hits, bass, melody, drums } = style;
  const influence = styles[blend];
  const { house } = selections;
  const random = randomSource(seed);
  const pulse = influence ? bpm * .78 + influence.bpm * noteUnit / (influence.noteUnit ?? 4) * .22 : bpm;
  const secondsPerBeat = 60 / Math.max(48, pulse + 4 * mood.energy);
  const register = house === 'condo' ? -12 : house === 'mansion' ? 12 : 0;
  const brightness = Math.max(.5, Math.min(1.2, 1 - mood.warmth * .08 + mood.valence * .03));
  const room = Math.max(.025, .085 - mood.intimacy * .012);
  const leadVoice = instrument ?? lead;
  const accentVoice = accent ?? influence?.lead;
  const beats = 8 * meter;
  const notes = [];
  const add = (beat, pitch, length, level, voice, part) => notes.push({ beat, pitch, length, level, voice, part });
  let previous = 7;
  const neural = id === 'city_pop' || id === 'lofi';
  const motif = melody.map(() => Math.floor(random() * 7));
  for (let bar = 0; bar < 8; bar++) {
    const [root, chord] = progression[bar % progression.length];
    const modelDegree = neural ? melodyModelDegree(root) : undefined;
    const [nextRoot] = progression[(bar + 1) % progression.length];
    const start = bar * meter;
    const low = tonic - 24 + root;
    for (const [i, offset] of bass.entries()) {
      const approach = tonic - 24 + nextRoot - 1;
      const pitch = id === 'swing' && i === 3 ? approach : low + (i % 2 ? chord[2] : i ? chord[1] : 0);
      add(start + offset, pitch, style.staccato ? .45 : id === 'swing' ? .78 : 1.25, .13, 'bass', 'bass');
    }
    for (const [index, offset] of hits.entries()) {
      const voicing = style.arpeggio ? [chord[(index + bar) % chord.length]] : chord.slice(1);
      for (const interval of voicing) {
        add(start + offset, tonic + root + interval - 12, style.staccato ? .24 : style.sustain ?? (id === 'musette' ? .68 : .56),
          style.arpeggio ? .079 : .055, comp, 'harmony');
      }
    }
    if (house === 'mansion') {
      for (const interval of chord.slice(1, 4)) add(start, tonic + root + interval - 12, meter, .026, 'strings', 'pad');
    }
    for (const [i, offset] of melody.entries()) {
      const degree = modelDegree === undefined
        ? motif[i] + (bar % 4 === 3 ? 1 : 0)
        : predict(previous, Math.floor(offset), modelDegree, random);
      previous = Math.max(0, degree);
      if ((degree === 7 || (mood.energy < 0 && i % 2 === 1)) && i > 0) continue;
      const intervals = style.scale && i % 2 ? style.scale : chord;
      const interval = intervals[Math.max(0, degree) % intervals.length];
      const pitch = tonic + (root + interval) % 12 + register;
      add(start + offset, pitch, style.staccato ? .38 : style.sustain ?? (leadVoice === 'strings' ? 1.2 : id === 'musette' ? .86 : .67),
        .105 + random() * .032, leadVoice, 'melody');
    }
    if (accentVoice && bar % 2 === 1) {
      const offset = influence ? influence.melody.at(-1) / influence.meter * meter : meter - .75;
      const interval = influence?.progression[bar % influence.progression.length][1].find(note => note === chord[1] || note === 7) ?? chord[2];
      add(start + offset, tonic + root + interval, .52, .067, accentVoice, 'accent');
    }
    const alternate = style.alternate ?? (id === 'bossa' ? [1, 2] : drums);
    const percussion = bar % 2 ? alternate : drums;
    for (const [i, offset] of percussion.entries()) {
      add(start + offset, 0, .24, (i % 2 === 0 ? .033 : .022) * (mood.energy < 0 ? .65 : 1), 'brush', 'percussion');
    }
    for (const offset of style.kicks ?? []) {
      add(start + offset, 31, .36, mood.energy < 0 ? .072 : .105, 'kick', 'percussion');
    }
  }
  return { beats, meter, noteUnit, notes, secondsPerBeat, leadVoice, brightness, room };
}
