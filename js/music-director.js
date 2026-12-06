const playHouseFor = /\s+for\b/;
const contextualGenre = (name, aliases) => new RegExp([
  `\\b(?:${aliases})\\b`,
  `^${name}$`,
  `(?<=\\b(?:put on|listen to|music|song|genre|soundtrack|in the style of)[\\s:=]+(?:some\\s+)?)\\b${name}\\b`,
  name === 'house'
    ? `(?<=(?<!\\b(?:a|an|the)\\s+)\\bplay\\s+)\\bhouse\\b(?!${playHouseFor.source})|(?<=\\bplay(?:\\s*[:=][\\s:=]*(?:some\\s+)?|\\s+some\\s+))\\bhouse\\b`
    : `(?<=\\bplay[\\s:=]+(?:some\\s+)?)\\b${name}\\b`,
  `\\b${name}(?=(?:[ -]+style)?\\s+(?:music|song|genre|soundtrack|track)s?\\b)`,
].join('|'));

const styles = [
  ['swing', 'Broadway Swing Jazz', /\b(?:broadway|swing|jazz(?:y)?|bebop)\b/],
  ['musette', 'Parisian Musette Waltz', /\b(?:musette|waltz)\b/],
  ['city_pop', 'Tokyo City Pop', /\b(?:city[ -]pop|citypop)\b/],
  ['neo_soul', 'West Coast Neo-Soul', /\b(?:neo[ -]soul|west coast chill|r[ &-]+b|rhythm and blues|soul(?:ful)?)\b/],
  ['bossa', 'Coastal Bossa Nova', /\b(?:bossa(?: nova)?)\b/],
  ['lofi', 'Lo-Fi Lounge', /\b(?:lo[ -]?fi|chillhop)\b/],
  ['fado', 'Lisbon Acoustic Fado', /\bfado\b/],
  ['classical', 'Chamber Classical', /\b(?:classical|baroque|chamber music|sonata)\b/],
  ['cinematic', 'Cinematic Orchestra', /\b(?:cinematic|orchestr(?:a|al)|symphonic|film score|soundtrack score)\b/],
  ['ambient', 'Ambient Soundscape', /\b(?:ambient|drone music|new age|soundscape)\b/],
  ['house', 'Deep House', contextualGenre('house', 'deep house|progressive house|tech house|edm|electro house')],
  ['techno', 'Minimal Techno', /\b(?:techno|trance|industrial electronic)\b/],
  ['rock', 'Instrumental Rock', /\b(?:hard rock|indie rock|classic rock|rock(?: and roll)?(?! garden)|metal|punk|grunge)\b/],
  ['folk', 'Acoustic Folk & Country', contextualGenre('country', 'folk|bluegrass|americana|folk rock|country western')],
  ['reggae', 'Roots Reggae', /\b(?:reggae|rocksteady|ska|dub reggae)\b/],
  ['salsa', 'Latin Salsa', /\b(?:salsa|mambo|latin jazz|latin(?: music)?|tropical latin)\b/],
  ['hip_hop', 'Hip-Hop Beats', /\b(?:hip[ -]hop|boom bap|rap|trap beats?)\b/],
  ['funk', 'Pocket Funk', /\b(?:funk(?:y)?|disco|funk rock)\b/],
  ['blues', 'Blues Shuffle', /\b(?:blues(?:y)?|boogie|delta blues)\b/],
  ['chiptune', 'Chiptune Arcade', /\b(?:chiptune|8[ -]bit|16[ -]bit|retro game)\b/],
  ['synthwave', 'Retro Synthwave', /\b(?:synthwave|retrowave|outrun|synth[ -]pop|80s pop)\b/],
  ['gospel', 'Gospel Keys', /\b(?:gospel|spirituals|worship music)\b/],
  ['kpop', 'K-Pop Instrumental', /\b(?:k[ -]?pop|korean pop)\b/],
  ['flamenco', 'Flamenco Guitar', /\b(?:flamenco|rumba flamenca)\b/],
  ['celtic', 'Celtic Jig', /\b(?:celtic|irish jig|folk jig|scottish reel)\b/],
  ['maqam', 'Middle Eastern Modal', /\b(?:middle[ -]eastern|arabic music|maqam|oud music)\b/],
  ['pop', 'Melodic Pop', contextualGenre('pop', 'indie pop|dream pop')],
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
  ['lofi', 'London', /\blondon\b/],
  ['flamenco', 'Andalusia', /\b(?:andalusia|sevill[ae]|granada)\b/],
  ['salsa', 'Havana', /\b(?:havana|cuba)\b/],
  ['celtic', 'Ireland', /\b(?:ireland|dublin)\b/],
  ['kpop', 'Seoul', /\b(?:seoul|south korea)\b/],
  ['maqam', 'Cairo', /\b(?:cairo|egypt|beirut)\b/],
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
  [/\b(?:sad|wistful|melanchol(?:y|ic)|lonely|bittersweet)\b/, [-2, -3, 0, 1], 'wistful'],
  [/\b(?:epic|heroic|majestic|triumphant|dramatic)\b/, [2, 1, 0, -3], 'dramatic'],
  [/\b(?:spooky|eerie|haunted|ominous|unsettling|mysterious)\b/, [-1, -3, -2, -1], 'eerie'],
  [/\b(?:festive|celebrat(?:e|ion|ory)|joyful|happy|playful)\b/, [2, 3, 1, -1], 'festive'],
  [/\b(?:ethereal|floating|otherworldly|weightless)\b/, [-2, 0, -2, -1], 'ethereal'],
  [/\b(?:sultry|smoky|sensual)\b/, [-1, 0, 1, 2], 'smoky'],
  [/\b(?:nostalgic|retro|vintage)\b/, [-1, 0, 2, 1], 'nostalgic'],
];
const settings = [
  ['bossa', /\b(?:beach|poolside|tropical) (?:party|bar|vacation)\b/, [1, 2, 1, -1], 'beach gathering'],
  ['lofi', /\b(?:rain(?:y|fall)?|stormy|drizzle)\b/, [-1, -1, 0, 2], 'rainy atmosphere'],
  ['classical', /\b(?:reading|studying|study session|library|fireplace|fireside)\b/, [-2, 0, 2, 2], 'quiet focus'],
  ['synthwave', /\b(?:19)?80s\b|\b(?:neon lights|arcade night)\b/, [1, 1, -1, -1], '’80s atmosphere'],
  ['ambient', /\b(?:meditat(?:e|ion)|yoga|sleep|spa|stargazing)\b/, [-3, 0, 0, 0], 'unhurried atmosphere'],
  ['cinematic', /\b(?:grand entrance|movie premiere|gala|mountain vista)\b/, [1, 1, 0, -2], 'dramatic setting'],
  ['funk', /\b(?:dance floor|roller rink|dance party)\b/, [2, 2, 0, -1], 'dance-floor energy'],
];
const instruments = [
  ['rhodes', 'electric piano', /\b(?:rhodes|electric piano)\b/],
  ['reed', 'accordion', /\baccordion\b/],
  ['nylon', 'acoustic guitar', /\b(?:nylon(?:[ -]string)?|acoustic|solo) guitar\b|\b(?:banjo|mandolin|oud|ukulele)\b|^guitar$/],
  ['electric', 'electric guitar', /\b(?:electric guitar|guitar riffs?)\b/],
  ['strings', 'strings', /\b(?:strings|violin|cello|fiddle|quartet)\b/],
  ['piano', 'piano', /\b(?:solo piano|piano (?:music|lead|melody|accompaniment))\b|^piano$/],
  ['flute', 'flute', /\b(?:flute|tin whistle|panpipes?)\b/],
  ['brass', 'brass', /\b(?:trumpet|sax(?:ophone)?|trombone|brass)\b/],
  ['organ', 'organ', /\b(?:hammond|organ)\b/],
  ['pluck', 'harp', /\b(?:harp|koto|zither|sitar)\b/],
  ['synth', 'synth', /\b(?:synth(?:esizer)?|analog synth|synth leads?)\b/],
  ['mallet', 'mallets', /\b(?:bells?|marimba|vibraphone|xylophone|kalimba)\b/],
];

const near = (left, right) => {
  if (Math.abs(left.length - right.length) > 1 || left[0] !== right[0]) return false;
  const index = [...left].findIndex((char, i) => char !== right[i]);
  if (index < 0) return true;
  return left.slice(index + 1) === right.slice(index + 1)
    || left.slice(index) === right.slice(index + 1) || left.slice(index + 1) === right.slice(index)
    || (left[index] === right[index + 1] && left[index + 1] === right[index] && left.slice(index + 2) === right.slice(index + 2));
};
const fuzzyStyles = [
  ['musette', 'musette'], ['classical', 'classical'], ['baroque', 'classical'], ['ambient', 'ambient'],
  ['techno', 'techno'], ['reggae', 'reggae'], ['chiptune', 'chiptune'], ['synthwave', 'synthwave'],
  ['flamenco', 'flamenco'], ['orchestral', 'cinematic'], ['cinematic', 'cinematic'], ['bluegrass', 'folk'],
];
const fuzzyMoods = [
  ['energetic', 0], ['peaceful', 1], ['romantic', 2], ['melancholy', 6], ['dramatic', 7],
  ['mysterious', 8], ['festive', 9], ['ethereal', 10], ['nostalgic', 12],
];

function matches(text, entries, mention = 'findIndex') {
  const found = entries.flatMap(([id, name, pattern]) => [...text.matchAll(new RegExp(pattern, 'g'))]
    .map(match => ({ id, name, cue: match[0], start: match.index, end: match.index + match[0].length })));
  return found.sort((a, b) => b.cue.length - a.cue.length).reduce((result, match) => {
    if (!result.some(other => match.start < other.end && other.start < match.end)) result.push(match);
    return result;
  }, []).sort((a, b) => a.start - b.start).filter((match, index, all) => all[mention](other => other.id === match.id) === index);
}

export function musicCues(prompt = '') {
  const text = prompt.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[‐‑–—]/g, '-').trim();
  const tokens = text.match(/[a-z]{5,}/g) ?? [];
  const genres = matches(text, styles, 'findLastIndex');
  const feelings = moods.filter(([pattern]) => pattern.test(text));
  if (!genres.length) {
    for (const [word, id] of fuzzyStyles) {
      const cue = tokens.find(token => near(token, word));
      if (cue) genres.push({ id, name: styles.find(style => style[0] === id)[1], cue });
    }
  }
  for (const [word, index] of fuzzyMoods) {
    if (!feelings.includes(moods[index]) && tokens.some(token => near(token, word))) feelings.push(moods[index]);
  }
  return {
    genres, voices: matches(text, instruments), moods: feelings,
    settings: settings.filter(([, pattern]) => pattern.test(text)),
    location: locations.find(([, , pattern]) => pattern.test(text)),
    requested: text.match(new RegExp(`(?:^play(?!\\s+house${playHouseFor.source})\\s+|\\b(?:in the style of|(?:music|soundtrack) like|(?:genre|soundtrack|music|play)\\s*[:=])\\s*)(.+)`))?.[1],
  };
}

export function recommendMusic({ house, city, tone, cityText, toneText, houseText, prompt, designPrompt, allowPromptLocation = true, clearedMusicPrompts = [] }) {
  const primary = musicCues(clearedMusicPrompts.includes(prompt) ? '' : prompt);
  const contexts = [designPrompt, houseText, cityText, toneText]
    .filter(text => text && !clearedMusicPrompts.includes(text)).map(musicCues);
  const genres = [primary, ...contexts].find(cues => cues.genres.length)?.genres ?? [];
  const voices = [primary, ...contexts].find(cues => cues.voices.length)?.voices ?? [];
  const feelings = [...new Set([primary, ...contexts].flatMap(cues => cues.moods))];
  const scenes = settings.filter(scene => [primary, ...contexts].some(cues => cues.settings.includes(scene)));
  const location = musicCues(cityText).location ?? (allowPromptLocation ? primary.location : undefined)
    ?? musicCues(city?.replaceAll('_', ' ')).location;
  const coast = location?.[0] === 'lofi' && tone === 'coastal_sand';
  const style = genres.at(-1);
  const blend = genres.at(-2);
  const id = style?.id ?? scenes[0]?.[0] ?? (coast ? 'bossa' : location?.[0]) ?? 'lofi';
  const [, name] = styles.find(([key]) => key === id);
  const palette = palettes[tone] ?? palettes.warm_oak;
  const home = houses[house] ?? houses.single_family;
  const color = /\b(?:cool|lavender|mint|pastel)\b/i.test(toneText ?? '') ? -1 : 0;
  const offsets = [...feelings.map(([, changes]) => changes), ...scenes.map(([, , changes]) => changes)];
  const [energy, valence, warmth, intimacy] = home.slice(0, 4)
    .map((value, i) => Math.max(-5, Math.min(6, offsets.reduce((sum, changes) => sum + changes[i], value + palette[i] + (i === 2 ? color : 0)))));
  const requested = primary.requested ?? contexts.find(cues => cues.requested)?.requested;
  const unknownRequest = requested && !(primary.requested ? primary.genres.length : style);
  const origin = unknownRequest ? `Closest fit for “${requested.slice(0, 42)}”`
    : style ? `Requested: ${genres.slice(-2).map(genre => genre.cue).join(' + ')}`
    : scenes[0]?.[3] ?? (coast ? 'Your coastal palette' : location?.[1] ?? 'Your dream home');
  const labels = [...new Set([...feelings.map(([, , label]) => label), ...scenes.slice(style ? 0 : 1).map(([, , , label]) => label)])];
  const [voice, accent] = voices;
  return {
    id, name: blend ? `${name} × ${blend.name}` : name, blend: blend?.id ?? null,
    instrument: voice?.id ?? null, accent: accent?.id ?? null, mood: { energy, valence, warmth, intimacy },
    reason: `${origin} · ${[...new Set([...labels.slice(0, 3), color ? 'cool' : palette[4], home[4]])].join(', ')} arrangement${voice ? ` with ${voice.name}${accent ? ` and ${accent.name}` : ''}` : ''}`,
  };
}
