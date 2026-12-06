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

const clips = new Map(Object.entries(auraLines).map(([id, line]) => [
  line, new URL(`../assets/narration/${id}.mp3`, import.meta.url).href,
]));

export function auraClip(line) {
  return clips.get(line);
}

export function createAuraNarrator(synth, Utterance, audio) {
  let stopLine = () => {};
  const cancel = () => stopLine();
  function speak(text, onDone) {
    cancel();
    if (!text) { onDone(); return; }

    let active = true, timer, utterance;
    const duration = Math.max(4000, text.length * 85);
    const clearSpeech = () => {
      if (!utterance) return false;
      utterance.onstart = utterance.onend = utterance.onerror = null;
      utterance = null;
      return true;
    };
    const cleanup = () => {
      active = false;
      clearTimeout(timer);
      audio.onended = audio.onerror = null;
      stopLine = () => {};
    };
    stopLine = () => {
      cleanup();
      audio.pause();
      if (clearSpeech()) synth.cancel();
    };
    const done = () => {
      if (!active) return;
      cleanup();
      onDone();
    };
    const clip = auraClip(text);
    const playClip = () => {
      if (!active) return;
      clearTimeout(timer);
      if (clearSpeech()) synth.cancel();
      if (!clip) { done(); return; }
      timer = setTimeout(() => { audio.pause(); done(); }, duration);
      audio.src = clip;
      audio.onended = audio.onerror = done;
      audio.play().catch(done);
    };
    const voices = synth?.getVoices?.() || [];
    if (!synth || typeof Utterance !== 'function' || (!voices.length && clip)) { playClip(); return; }
    utterance = new Utterance(text);
    utterance.lang = 'en-US';
    utterance.rate = .95;
    const voice = ['Samantha', 'Ava', 'Google US English'].map(name => voices.find(v => v.name.includes(name))).find(Boolean)
      || voices.find(v => v.lang === 'en-US');
    if (voice) utterance.voice = voice;
    utterance.onstart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (clearSpeech()) synth.cancel(); done(); }, duration);
    };
    utterance.onend = () => { clearSpeech(); done(); };
    utterance.onerror = playClip;
    timer = setTimeout(playClip, 1500);
    try { synth.speak(utterance); } catch { playClip(); }
  }
  return { speak, cancel };
}
