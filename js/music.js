import { hidden, output } from './music-model.js';

const tones = {
  warm_oak: { tempo: 72, scale: [0, 2, 4, 5, 7, 9, 11], brightness: .13 },
  terracotta_linen: { tempo: 78, scale: [0, 2, 3, 5, 7, 8, 10], brightness: .19 },
  sage_birch: { tempo: 66, scale: [0, 2, 4, 5, 7, 9, 11], brightness: .08 },
  coastal_sand: { tempo: 70, scale: [0, 2, 4, 5, 7, 9, 11], brightness: .24 },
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
  const { tempo, scale, brightness } = tones[tone] ?? tones.warm_oak;
  const profile = [...`${house}/${city}`].reduce((sum, ch) => (Math.imul(sum, 31) + ch.charCodeAt(0)) >>> 0, 0);
  const random = randomSource(seed ^ profile);
  const tonic = 48 + (profile % 5);
  const pitch = degree => tonic + scale[degree % 7] + 12 * Math.floor(degree / 7);
  const beats = 32;
  const progression = random() < .5 ? [0, 4, 5, 3] : [0, 5, 3, 4];
  const notes = [];
  let previous = 7;
  for (let bar = 0; bar < beats / 4; bar++) {
    const chord = progression[bar % progression.length];
    notes.push({ beat: bar * 4, pitch: pitch(chord) - 12, length: 4, level: .12 });
    for (let beat = 0; beat < 4; beat++) {
      const time = bar * 4 + beat;
      const degree = predict(previous, beat, chord, random);
      if (degree >= 0 && degree < 7) {
        notes.push({ beat: time, pitch: pitch(degree + 7), length: .8 + random() * .5, level: .17 });
      }
      notes.push({ beat: time + .5, pitch: pitch(chord + [0, 4, 2, 4][beat]), length: 1.6, level: .09 });
      previous = Math.max(0, degree);
    }
  }
  return { beats, notes, secondsPerBeat: 60 / (tempo + profile % 5), brightness };
}
