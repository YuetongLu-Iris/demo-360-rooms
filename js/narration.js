export const auraLines = {
  city: 'Where shall I take you?',
  welcome: 'Welcome home. It is dark in here…',
  lights: 'Shall we turn on the lights?',
  ready: 'Your room is ready.',
  art: 'An artist or artwork you love?',
  canvas: 'On your canvas.',
  song: 'A song for tonight?',
  play: 'Put the record on the turntable?',
  playing: 'Now playing.',
  star: 'One last touch for the tree.',
  christmas: 'Now it feels like Christmas.',
  choice: 'Watch a movie, or read a book?',
  film: 'Which film tonight?',
  popcorn: 'Popcorn?',
  movie: 'Movie night.',
  book: 'Which book tonight?',
  chapter: 'A quiet chapter by the lamp.',
  moreBook: 'And a book?',
  moreMovie: 'And a movie?',
  drink: 'What will you drink?',
  farewell: 'Merry Christmas. This home is yours.',
  farewellParis: 'Merry Christmas. This home in Paris is yours.',
  farewellNewYork: 'Merry Christmas. This home in New York is yours.',
  farewellTokyo: 'Merry Christmas. This home in Tokyo is yours.',
  farewellAmalfi: 'Merry Christmas. This home in Amalfi is yours.',
};

export function createAuraNarrator(synth, Utterance) {
  let voice = null;
  const pickVoice = () => {
    const vs = synth?.getVoices?.() || [];
    voice = ['Samantha', 'Ava', 'Google US English'].map(n => vs.find(v => v.name.includes(n))).find(Boolean) || vs.find(v => v.lang === 'en-US') || null;
  };
  if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }

  let stopLine;
  const cancel = () => stopLine?.();
  function speak(text, onDone) {
    cancel();
    if (!text || !synth || typeof Utterance !== 'function') { onDone(); return; }

    const utterance = new Utterance(text);
    utterance.lang = 'en-US';
    utterance.rate = .95;
    if (voice) utterance.voice = voice;
    let active = true;
    const cleanup = () => {
      active = false;
      clearTimeout(timer);
      utterance.onend = utterance.onerror = null;
      stopLine = undefined;
    };
    const done = () => {
      if (!active) return;
      cleanup();
      onDone();
    };
    stopLine = () => { cleanup(); synth.cancel(); };
    utterance.onend = utterance.onerror = done;
    const timer = setTimeout(() => {
      stopLine();
      onDone();
    }, Math.max(4000, text.length * 85));
    try { synth.speak(utterance); } catch { done(); }
  }
  return { speak, cancel };
}
