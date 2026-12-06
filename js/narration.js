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
