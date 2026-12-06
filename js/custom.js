import { option, prompts } from './prompts.js';

export const CUSTOM_LIMIT = 120;
export const EMPTY_CUSTOM = Object.freeze({ house: '', city: '', tone: '', note: '' });
const fields = ['house', 'city', 'tone'];
export const sanitizePreference = text => typeof text === 'string'
  ? Array.from(text.replace(/\s+/gu, ' ').replace(/\p{Cc}/gu, '').trim()).slice(0, CUSTOM_LIMIT).join('').trimEnd()
  : '';

export function samePreferences(a, b) {
  return Boolean(a && b && prompts.every(({ key }) => a.selections[key] === b.selections[key])
    && Object.keys(EMPTY_CUSTOM).every(key => (a.custom?.[key] ?? '') === (b.custom?.[key] ?? ''))
    && a.customNoteScope === b.customNoteScope
    && JSON.stringify(a.customNoteFields) === JSON.stringify(b.customNoteFields));
}

const explicitShells = [
  [/\b(?:villa|palace|mansion|estate)\b/i, 'mansion'],
  [/\b(?:penthouse|condo|apartment|studio flat)\b/i, 'condo'],
  [/\b(?:loft|town\s?house|treehouse|tree house)\b/i, 'townhouse_loft'],
  [/\b(?:cabin|cottage|single[ -]family)\b/i, 'single_family'],
];
const shells = [
  ...explicitShells,
  [/\b(?:minimalist|modern)\b/i, 'condo'],
  [/\b(?:cozy|botanical|plants?)\b/i, 'single_family'],
];
export function preferredHouse(state) {
  const wording = state.custom?.house || (state.customNoteFields ? '' : parseDreamPrompt(state.custom?.note).house);
  return shells.find(([pattern]) => pattern.test(wording))?.[1] ?? state.selections.house;
}

const views = [
  [/\b(?:paris|london)\b/i, 'old-town', ['#a8cce6', '#f4ded2'], '#b4c1a5', '#fff1e0'],
  [/\b(?:kyoto|temples?)\b/i, 'temple', ['#b1cff0', '#f7dce7'], '#a9be96', '#fff2ea'],
  [/\bseoul\b/i, 'metro', ['#a6cbea', '#f5e6ed'], '#a7b7c3', '#fff3ec'],
  [/\b(?:ocean|beach|coast(?:al)?|island|maui|sea)\b/i, 'coast', ['#95d2ea', '#faf0ce'], '#92c7ce', '#fff3d5'],
  [/\b(?:mountains?|alps|snow|lake|lakeside)\b/i, 'mountain', ['#a9c9ed', '#e9eff5'], '#aac9cc', '#f5f5ff'],
  [/\b(?:forest(?![ -]+green\b)|woods|garden|tree\s?house)\b/i, 'forest', ['#acd1de', '#e4edca'], '#a6bf91', '#f8f3d8'],
  [/\b(?:desert|canyon|sunset)\b/i, 'desert', ['#b8c9e5', '#ffd8ac'], '#e1b389', '#ffe8c8'],
];
const viewNotes = {
  'old-town': 'Low rooftops and soft daylight.', temple: 'Layered roofs under a pastel sky.',
  metro: 'A modern skyline in cool daylight.', coast: 'Open water, bright skies, and a low coastline.',
  mountain: 'Layered peaks and cool light on the horizon.', forest: 'A treeline in soft green daylight.',
  desert: 'Warm rock silhouettes and a sunlit horizon.',
};

const hues = [
  [/\b(?:lavender|lilac|purple)\b/i, '#b39ad7'],
  [/\b(?:forest[ -]+green|sage|emerald|forest|green)\b/i, '#76a485'],
  [/\b(?:blush|rose|pink)\b/i, '#d98da9'],
  [/\b(?:coral|peach|terracotta|terra cotta)\b/i, '#d48c72'],
  [/\b(?:navy|cobalt|sky(?:[ -]+blue)?|blue)\b/i, '#7098c9'],
  [/\b(?:gold|amber|mustard|yellow)\b/i, '#d4aa57'],
  [/\b(?:cream|ivory|white)\b/i, '#e3d9bd'],
];
const finishes = [
  [/\b(?:birch|oak|warm oak)\b/i, '#d8bc93'],
  [/\b(?:walnut|cedar)\b/i, '#be936d'],
  [/\bmarble\b/i, '#d9dce0'],
  [/\bconcrete\b/i, '#c0c1bd'],
];
const specialty = [
  ['studio', 'Work Studio', /\b(?:studio(?!\s+(?:apartment|flat)\b)|office|workspace|work space)\b/i],
  ['library', 'Library', /\b(?:library|study)\b/i],
  ['gym', 'Gym', /\b(?:gym|yoga|fitness)\b/i],
  ['music', 'Music Room', /\bmusic room\b/i],
  ['patio', 'Patio / Garden', /\b(?:patio|garden|terrace)\b/i],
  ['pool', 'Pool', /\bpool\b/i],
  ['dining', 'Dining', /\bdining\b/i],
  ['kitchen', 'Kitchen', /\bkitchen\b/i],
  ['living', 'Living Room', /\bliving room\b/i],
];
const furniture = [
  ['desk', 'Desk', /\b(?:desks?|monitor|work studio|office|workspace)\b/i],
  ['piano', 'Piano', /\bpiano\b/i],
  ['fireplace', 'Fireplace', /\bfireplace\b/i],
  ['books', 'Bookshelves', /\b(?:bookshelf|bookshelves|library)\b/i],
  ['plants', 'Indoor Plants', /\b(?:plants?|indoor trees?|garden|botanical)\b/i],
  ['pool', 'Pool', /\bpool\b/i],
  ['vinyl', 'Record Player', /\b(?:vinyl|record player)\b/i],
  ['espresso', 'Espresso Bar', /\b(?:espresso|coffee bar)\b/i],
  ['aquarium', 'Aquarium', /\b(?:fish|fish tank|aquarium)\b/i],
  ['cinema', 'Home Theater', /\b(?:cinema|home theat(?:er|re)|tv)\b/i],
  ['gym', 'Exercise Equipment', /\b(?:gym|yoga|fitness)\b/i],
];
const pets = [
  ['dog', 'Dog', /\b(?:dogs?|pupp(?:y|ies)|retrievers?|corgis?)\b/i],
  ['cat', 'Cat', /\b(?:cats?|kittens?)\b/i],
  ['fish', 'Fish', /\b(?:fish|aquarium)\b/i],
  ['bird', 'Bird', /\bbirds?\b/i],
];
const numbers = 'zero one two three four five six seven eight nine ten'.split(' ');
const bedroomWords = 'bedrooms?|beds?';
const bathroomWords = 'bathrooms?|baths?';
const roomCount = noun => new RegExp(`\\b(\\d+|${numbers.join('|')})[ -]+(?:${noun})\\b`, 'i');
function count(text, noun) {
  const match = text.match(roomCount(noun));
  return match ? Math.min(10, numbers.includes(match[1].toLowerCase()) ? numbers.indexOf(match[1].toLowerCase()) : Number(match[1])) : null;
}
const collect = (list, text) => list.filter(([, , pattern]) => pattern.test(text)).map(([id, label]) => ({ id, label }));
const colorModifiers = /\b(?:warm|cool|pastel|linen|velvet)\b/gi;
const suiteCount = roomCount(`${bedroomWords}|${bathroomWords}`);
const locationStops = [
  suiteCount, colorModifiers,
  ...[...hues, ...finishes].map(([pattern]) => pattern),
  ...[...specialty, ...furniture, ...pets].map(([, , pattern]) => pattern),
];

function promptLocation(text) {
  const locations = /\b(in|near|overlooking|view of)\s+([\p{L}][\p{L}\p{M}\d'’ .-]*?)(?=\s+(?:with|and|featuring|include|plus)\b|[,;.!?&]|$)/giu;
  for (let match; (match = locations.exec(text));) {
    const candidate = match[2];
    const start = match.index + match[0].length - candidate.length;
    const residence = match[1].toLowerCase() === 'in'
      && candidate.match(/^an?\s+(.+?)(?=\s+(?:in|near|overlooking|view of)\s|$)/i)?.[1];
    if (residence && (residence.search(suiteCount) === 0 || explicitShells.some(([pattern]) => pattern.test(residence)))) {
      locations.lastIndex = start;
      continue;
    }
    if (!/^(?:the\s+)?(?:house|room|home|kitchen|bedroom|living room)\b/i.test(candidate)
      && !/^(?:a\s+|the\s+)?forest[ -]+green\b/i.test(candidate)) {
      let end = candidate.length;
      for (const pattern of locationStops) {
        const index = candidate.search(pattern);
        if (index > 0 && !/^(?:a|an|the)\s+$/i.test(candidate.slice(0, index))) end = Math.min(end, index);
      }
      const city = candidate.slice(0, end).replace(/\s+(?:a|an|the)\s*$/i, '').trim();
      return { city, description: text.slice(0, start) + ' ' + text.slice(start + city.length) };
    }
  }
  const scenery = views.map(([pattern]) => text.match(pattern)).find(Boolean);
  if (scenery && /\btree\s?house\b/i.test(scenery[0])) return { city: scenery[0], description: text };
  return scenery
    ? { city: scenery[0], description: text.slice(0, scenery.index) + ' ' + text.slice(scenery.index + scenery[0].length) }
    : { city: '', description: text };
}

export function parseDreamPrompt(value) {
  const text = sanitizePreference(value);
  const { city, description } = promptLocation(text);
  const colors = [...hues, ...finishes].map(([pattern]) => description.match(pattern)?.[0]).filter(Boolean);
  const modifiers = description.match(colorModifiers) ?? [];
  const tone = [...new Set([...modifiers, ...colors])].join(' ');
  const opening = text.split(/[,;]|\s+(?=in\b|near\b|overlooking\b|with\b|and\b)/i)[0]
    .replace(/^(?:i\s+(?:really\s+)?(?:want|would like|prefer)\s+(?:like\s+)?)?(?:a[n]?\s+)?/i, '').trim();
  const explicit = explicitShells.map(([pattern]) => description.match(pattern)?.[0]).find(Boolean);
  const house = explicit
    ? explicitShells.some(([pattern]) => pattern.test(opening)) ? opening : explicit
    : shells.some(([pattern]) => pattern.test(opening)) ? opening : '';
  const rooms = collect(specialty, description);
  const props = collect(furniture, description);
  if (rooms.some(r => r.id === 'studio') && !props.some(p => p.id === 'desk')) props.unshift({ id: 'desk', label: 'Desk' });
  if (rooms.some(r => r.id === 'music') && !props.some(p => p.id === 'piano')) props.push({ id: 'piano', label: 'Piano' });
  if (rooms.some(r => r.id === 'library') && !props.some(p => p.id === 'books')) props.push({ id: 'books', label: 'Bookshelves' });
  const bedrooms = count(description, bedroomWords);
  const bathrooms = count(description, bathroomWords);
  return { text, house, city, tone, bedrooms, bathrooms, rooms, props, pets: collect(pets, description) };
}

export const hasCustomExtras = spec => Boolean(spec.rooms.length || spec.props.length || spec.pets.length
  || spec.bedrooms !== null || spec.bathrooms !== null);

export function promptPreferenceFields(spec, scope) {
  const values = Object.fromEntries(fields.filter(key => spec[key]).map(key => [key, spec[key]]));
  const keys = Object.keys(values);
  if (!hasCustomExtras(spec) && fields.includes(scope) && (!keys.length || (keys.length === 1 && keys[0] === scope))) {
    values[scope] = spec.text;
  }
  return values;
}

export function savedCustomPreferences(state) {
  const custom = { ...EMPTY_CUSTOM, ...state.custom };
  if (!state.customNoteFields) {
    const parsed = promptPreferenceFields(parseDreamPrompt(custom.note));
    for (const key of fields) custom[key] ||= parsed[key] ?? '';
  }
  const noteFields = state.customNoteFields ?? fields.filter(key => custom[key]);
  const noteScope = custom.note ? state.customNoteScope ?? noteFields[0] ?? 'house' : null;
  return { custom, noteFields, noteScope };
}

export function suiteLabel({ bedrooms, bathrooms }) {
  return [bedrooms !== null && `${bedrooms} Bed`, bathrooms !== null && `${bathrooms} Bath`].filter(Boolean).join(' · ');
}
export function promptTags(spec) {
  const labels = [suiteLabel(spec), ...[...spec.rooms, ...spec.props, ...spec.pets].map(p => p.label), spec.city, spec.tone];
  return [...new Set(labels.filter(Boolean))];
}

const rgb = hex => hex.slice(1).match(/../g).map(channel => parseInt(channel, 16));
const hex = channels => '#' + channels.map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
function blend(a, b, weight) {
  const target = rgb(b);
  return hex(rgb(a).map((v, i) => v + (target[i] - v) * weight));
}
function tint(text) {
  let hash = 0;
  for (const char of text) hash = (Math.imul(31, hash) + char.codePointAt(0)) >>> 0;
  return hues[hash % hues.length][1];
}
function customPalette(base, words, fallbackWords) {
  if (!words) return fallbackWords
    ? base.map((color, i) => i === 3 ? blend(color, tint(fallbackWords), .24) : color)
    : base;
  const colors = hues.filter(([test]) => test.test(words)).map(([, color]) => color);
  const floor = finishes.find(([test]) => test.test(words))?.[1] ?? base[1];
  const linen = /\blinen\b/i.test(words);
  const velvet = /\bvelvet\b/i.test(words);
  const warm = /\bwarm\b/i.test(words);
  const cool = /\bcool\b/i.test(words);
  const pastel = /\bpastel\b/i.test(words);
  const neutral = cool ? '#f5f7ff' : warm ? '#fff0d9' : '#fff8eb';
  const climate = cool ? '#edf4ff' : warm ? '#fff0d3' : base[4];
  if (!colors.length && floor === base[1] && !linen && !velvet && !warm && !cool && !pastel) {
    return base.map((color, i) => i === 3 ? blend(color, tint(words), .24) : color);
  }
  const mood = colors.reduce((a, b, i) => blend(a, b, 1 / (i + 1)), colors[0] ?? base[2]);
  const trim = colors.at(-1) ?? mood;
  return [
    blend(neutral, mood, pastel ? .14 : .24),
    blend(floor, neutral, .12),
    blend(mood, neutral, linen ? .57 : velvet ? .25 : pastel ? .53 : .33),
    blend(trim, neutral, pastel ? .38 : .2),
    blend(climate, mood, .06),
  ];
}

export function interpretCustomPreferences(state) {
  const { selections } = state;
  const { custom } = savedCustomPreferences(state);
  const spec = parseDreamPrompt(custom?.note);
  const house = sanitizePreference(custom.house);
  const city = sanitizePreference(custom.city);
  const tone = sanitizePreference(custom.tone);
  const note = spec.text;
  const houseBase = option('house', preferredHouse(state));
  const cityBase = option('city', selections.city);
  const toneBase = option('tone', selections.tone);
  const existingCity = prompts.find(p => p.key === 'city').options.find(o =>
    [o.label, ...o.aliases].some(alias => city.toLowerCase() === alias.toLowerCase()));
  const [, scene, sky, ground, light] = views.find(([pattern]) => pattern.test(city)) ?? [];
  const fallback = [!shells.some(([pattern]) => pattern.test(house)) && house, !scene && !existingCity && city, note].filter(Boolean).join(' ');
  return {
    spec: { ...spec, house, city, tone }, note,
    house: { ...houseBase, label: house || houseBase.label, custom: Boolean(house), botanical: /\b(?:botanical|plants?|tree\s?house|garden)\b/i.test(house + ' ' + note) },
    city: { ...(existingCity ?? cityBase), label: city || cityBase.label, custom: Boolean(city),
      ...(scene ? { scene, sky, ground, light, note: viewNotes[scene] } : city && !existingCity ? { note: 'A procedural backdrop for your chosen view.' } : {}) },
    tone: { ...toneBase, label: tone || toneBase.label, custom: Boolean(tone),
      note: tone ? 'A daylight palette inspired by your materials and colors.' : toneBase.note,
      colors: customPalette(toneBase.colors, tone, fallback) },
  };
}
