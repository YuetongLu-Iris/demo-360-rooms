export const prompts = [
  { key: 'house', title: 'What type of house?', intro: 'Choose the kind of place you’d love to call home.', options: [
    { id: 'single_family', label: 'Single Family House', mark: '⌂', note: 'A relaxed home with a garden patio.', aliases: ['single family', 'detached house', 'family house', 'house with a garden'] },
    { id: 'mansion', label: 'Mansion', mark: '◇', note: 'A grand great room with tall windows.', aliases: ['mansion', 'estate', 'villa'] },
    { id: 'condo', label: 'Condo', mark: '▦', note: 'Clean lines and an uninterrupted city view.', aliases: ['condo', 'condominium', 'apartment'] },
    { id: 'townhouse_loft', label: 'Loft / Townhouse', mark: '▤', note: 'A narrow, open interior with exposed beams.', aliases: ['loft', 'townhouse', 'town house'] },
  ] },
  { key: 'city', title: 'What city do you want to live in?', intro: 'Give your windows a view worth waking up for.', options: [
    { id: 'san_francisco', label: 'San Francisco', mark: 'SF', note: 'Bay light, green hills, and the Golden Gate.', aliases: ['san francisco', 'san fran', 'bay area', 'golden gate', 'sf'], sky: ['#9acde4', '#f3dfb9'], ground: '#8caa8b', light: '#fff1d5' },
    { id: 'tokyo', label: 'Tokyo', mark: 'TYO', note: 'A pastel skyline under a clean morning sky.', aliases: ['tokyo', 'japan'], sky: ['#a4c5ed', '#f4d9de'], ground: '#abbcc0', light: '#fff1ed' },
    { id: 'lisbon', label: 'Lisbon', mark: 'LIS', note: 'Terracotta roofs and warm river light.', aliases: ['lisbon', 'lisboa', 'portugal'], sky: ['#9acfe7', '#ffddb0'], ground: '#d2a17f', light: '#ffe7bc' },
    { id: 'new_york', label: 'New York', mark: 'NYC', note: 'A Manhattan skyline above a green park.', aliases: ['new york', 'new york city', 'nyc', 'manhattan'], sky: ['#a2ccec', '#e7ede6'], ground: '#98aa8a', light: '#f7f3e2' },
  ] },
  { key: 'tone', title: 'What color tone do you prefer?', intro: 'Set the mood with a palette of materials and textiles.', options: [
    { id: 'warm_oak', label: 'Warm Oak & Cream', note: 'Honeyed wood, oat textiles, and soft cream.', aliases: ['warm oak', 'oak', 'cream'], colors: ['#f8e8d1','#c99463','#e4b98b','#a96040','#fff0d5'] },
    { id: 'terracotta_linen', label: 'Terracotta & Linen', note: 'Sun-baked clay with natural linen.', aliases: ['terracotta', 'terra cotta', 'clay', 'linen'], colors: ['#fae3d7','#ce9c83','#edb497','#b85743','#ffe9d2'] },
    { id: 'sage_birch', label: 'Sage & Soft Birch', note: 'Garden greens with pale birch.', aliases: ['sage', 'birch', 'soft green'], colors: ['#e6ead9','#d8bc8e','#acb788','#637d60','#fff8e5'] },
    { id: 'coastal_sand', label: 'Coastal Sand & Sky', note: 'Soft sand and airy sea blues.', aliases: ['coastal', 'sand', 'sky blue', 'beach'], colors: ['#f4ebd9','#d9b89b','#a8c8d1','#5b8596','#fff5db'] },
  ] },
];
export const option = (key, id) => prompts.find(p => p.key === key)?.options.find(o => o.id === id);
export const rooms = { living: 'Living Room', bedroom: 'Bedroom', kitchen: 'Kitchen' };
export const houses = {
  single_family: { width: 26, depth: 9, height: 3.7, patio: 2.1, spans: [0.31, 0.69] },
  mansion: { width: 32, depth: 11, height: 5.3, patio: 2.5, spans: [0.29, 0.71] },
  condo: { width: 23, depth: 7.5, height: 3.3, patio: 0.9, spans: [0.30, 0.70] },
  townhouse_loft: { width: 20, depth: 10, height: 4.6, patio: 1.6, spans: [0.33, 0.68] },
};
export function roomBounds(house, room) {
  const { width, spans } = houses[house];
  const edges = [0, ...spans, 1];
  const i = ['bedroom', 'living', 'kitchen'].indexOf(room);
  return [edges[i], edges[i + 1]].map(n => width * (n - 0.5));
}
