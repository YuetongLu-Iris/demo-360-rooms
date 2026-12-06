const styles = [
  ['swing', 'Broadway Swing Jazz', /\b(?:broadway|swing|jazz)\b/],
  ['musette', 'Parisian Musette Waltz', /\b(?:musette|waltz)\b/],
  ['city_pop', 'Tokyo City Pop', /\b(?:city[ -]pop|citypop)\b/],
  ['neo_soul', 'West Coast Neo-Soul', /\b(?:neo[ -]soul|west coast chill|r&b)\b/],
  ['bossa', 'Coastal Bossa Nova', /\b(?:bossa(?: nova)?)\b/],
  ['lofi', 'Lo-Fi Lounge', /\b(?:lo[ -]?fi|chillhop)\b/],
  ['fado', 'Lisbon Acoustic Fado', /\bfado\b/],
];

const locations = [
  ['swing', 'New York', /\b(?:new york|nyc|manhattan)\b/],
  ['musette', 'Paris', /\bparis\b/],
  ['city_pop', 'Tokyo', /\b(?:tokyo|japan)\b/],
  ['city_pop', 'Kyoto', /\bkyoto\b/],
  ['neo_soul', 'Los Angeles', /^(?:la|l\.a\.?)(?:$|\s+(?:at|by|during)\b)|\b(?:los angeles|hollywood)\b/],
  ['bossa', 'the coast', /\b(?:miami|rio|beach|coastal?|ocean|maui)\b/],
  ['fado', 'Lisbon', /\b(?:lisbon|lisboa|portugal)\b/],
  ['lofi', 'San Francisco', /\b(?:san francisco|bay area)\b/],
];
const palettes = {
  warm_oak: [0, 1, 2, 1, 'warm'],
  terracotta_linen: [1, 1, 2, 0, 'sunlit'],
  sage_birch: [-1, 0, 0, 1, 'gentle'],
  coastal_sand: [0, 2, -1, 0, 'airy'],
};
const houses = {
  single_family: [0, 0, 0, 1, 'homey'],
  mansion: [1, 1, 0, -1, 'grand'],
  condo: [-1, 0, 0, 2, 'intimate'],
  townhouse_loft: [1, 0, -1, 0, 'open'],
};
const moods = [
  [/\b(?:upbeat|energetic|lively|party)\b/, [2, 1, 0, -1], 'upbeat'],
  [/\b(?:calm|peaceful|relax(?:ed|ing)?|serene|mellow|quiet)\b/, [-2, 0, 0, 1], 'calm'],
  [/\b(?:romantic|dreamy|cozy|cosy|intimate)\b/, [-1, 0, 2, 2], 'intimate'],
  [/\b(?:night(?:time)?|moonlit|dim lighting|after dark)\b/, [-1, -1, 0, 1], 'after dark'],
  [/\b(?:sunset|golden hour)\b/, [-1, 1, 2, 0], 'golden hour'],
  [/\b(?:sunrise|daylight|bright lighting)\b/, [1, 1, -1, 0], 'daylight'],
];
const instruments = [
  ['rhodes', /\b(?:rhodes|electric piano)\b/],
  ['reed', /\baccordion\b/],
  ['nylon', /\b(?:nylon(?:[ -]string)?|acoustic) guitar\b|^(?:solo )?guitar$/],
  ['strings', /\b(?:strings|violin|cello)\b/],
  ['piano', /\b(?:solo piano|piano (?:music|lead|melody|accompaniment))\b|^piano$/],
];

export function musicCues(prompt = '') {
  const text = prompt.toLowerCase().trim();
  return {
    style: styles.find(([, , pattern]) => pattern.test(text)),
    instrument: instruments.find(([, pattern]) => pattern.test(text))?.[0] ?? null,
    moods: moods.filter(([pattern]) => pattern.test(text)),
  };
}

export function recommendMusic({ house, city, tone, cityText, toneText, prompt }) {
  const { style, instrument, moods } = musicCues(prompt);
  const location = locations.find(([, , pattern]) => pattern.test((cityText ?? '').toLowerCase().trim()))
    ?? locations.find(([, , pattern]) => pattern.test((city ?? '').replaceAll('_', ' ')));
  const coast = location?.[0] === 'lofi' && tone === 'coastal_sand';
  const id = style?.[0] ?? (coast ? 'bossa' : location?.[0]) ?? 'lofi';
  const [, name] = styles.find(([key]) => key === id);
  const palette = palettes[tone] ?? palettes.warm_oak;
  const home = houses[house] ?? houses.single_family;
  const color = /\b(?:cool|lavender|mint|pastel)\b/i.test(toneText ?? '') ? -1 : 0;
  const [energy, valence, warmth, intimacy] = home.slice(0, 4)
    .map((value, i) => moods.reduce((sum, [, changes]) => sum + changes[i], value + palette[i] + (i === 2 ? color : 0)));
  const origin = style ? 'Your music request' : coast ? 'Your coastal palette' : location?.[1] ?? 'Your dream home';
  const voice = { piano: 'piano lead', rhodes: 'electric piano lead', reed: 'accordion lead', nylon: 'nylon guitar lead', strings: 'strings lead' }[instrument];
  return {
    id, name, instrument, mood: { energy, valence, warmth, intimacy },
    reason: `${origin} · ${[...new Set([...moods.map(([, , name]) => name), color ? 'cool' : palette[4], home[4]])].join(', ')} arrangement${voice ? ` with ${voice}` : ''}`,
  };
}
