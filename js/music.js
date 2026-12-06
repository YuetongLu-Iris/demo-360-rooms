import { hidden, output } from './music-model.js';

const houses = {
  single_family: { wave: 'triangle', harmonic: 2, mix: .12, attack: .045, length: .95, register: 0 },
  mansion: { wave: 'sine', harmonic: 2, mix: .17, attack: .2, length: 1.85, register: -12 },
  condo: { wave: 'sine', harmonic: 3, mix: .39, attack: .018, length: .48, register: 12 },
  townhouse_loft: { wave: 'sawtooth', harmonic: 1, mix: .68, attack: .03, length: .7, register: 0 },
};
const cities = {
  san_francisco: { tempo: 72, tonic: 48 },
  tokyo: { tempo: 60, tonic: 53 },
  lisbon: { tempo: 85, tonic: 50 },
  new_york: { tempo: 98, tonic: 55 },
};
const tones = {
  warm_oak: { scale: [0, 2, 4, 5, 7, 9, 11], rhythm: [[.5, 0], [1.5, 4], [2.5, 2], [3.5, 4]] },
  terracotta_linen: { scale: [0, 2, 3, 5, 7, 8, 10], rhythm: [[0, 0], [.75, 4], [1.5, 2], [2.25, 4], [3, 2]] },
  sage_birch: { scale: [0, 2, 3, 5, 7, 9, 10], rhythm: [[0, 2], [2, 4]] },
  coastal_sand: { scale: [0, 2, 4, 5, 7, 9, 10], rhythm: [[.5, 0], [1.25, 4], [2, 7], [2.75, 4], [3.5, 7]] },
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

export function generateMusic({ seed, selections }) {
  const { house, city, tone } = selections;
  const patch = houses[house] ?? houses.single_family;
  const { tempo, tonic } = cities[city] ?? cities.san_francisco;
  const { scale, rhythm } = tones[tone] ?? tones.warm_oak;
  const profile = [...`${house}/${city}/${tone}`].reduce((sum, ch) => (Math.imul(sum, 31) + ch.charCodeAt(0)) >>> 0, 0);
  const random = randomSource(seed ^ profile);
  const pitch = degree => tonic + scale[degree % 7] + 12 * Math.floor(degree / 7);
  const beats = 32;
  const progression = random() < .5 ? [0, 4, 5, 3] : [0, 5, 3, 4];
  const notes = [];
  let previous = 7;
  for (let bar = 0; bar < beats / 4; bar++) {
    const chord = progression[bar % progression.length];
    const start = bar * 4;
    notes.push({ beat: start, pitch: pitch(chord) - 12, length: 4, level: .12 });
    for (const [offset, degree] of rhythm) {
      notes.push({ beat: start + offset, pitch: pitch(chord + degree), length: 1.4, level: .09 });
    }
    for (let beat = 0; beat < 4; beat++) {
      const degree = predict(previous, beat, chord, random);
      if (degree >= 0 && degree < 7) {
        notes.push({ beat: start + beat, pitch: pitch(degree + 7) + patch.register,
          length: patch.length * (.85 + random() * .3), level: .17, lead: true });
      }
      previous = Math.max(0, degree);
    }
  }
  return { beats, notes, secondsPerBeat: 60 / tempo, patch };
}
