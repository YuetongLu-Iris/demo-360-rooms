import { houses, roomBounds } from './prompts.js';

export function roomCenter(house, room) {
  const [left, right] = roomBounds(house, room);
  return (left + right) / 2;
}
export function layout(house) {
  const { depth } = houses[house];
  const rich = house === 'mansion';
  const family = house === 'single_family';
  const beds = roomCenter(house, 'bedroom');
  const kitchen = roomCenter(house, 'kitchen');
  return [
    { type: 'sofa', room: 'living', x: -.3, z: depth * .18, w: rich ? 4.35 : 3.15, d: 1.05 },
    { type: 'coffee', room: 'living', x: -.2, z: -.4, w: rich ? 2.15 : 1.55, d: .78 },
    { type: 'chair', room: 'living', x: roomBounds(house, 'living')[1] * .67, z: -.6, w: .92, d: .94 },
    { type: rich ? 'chair' : 'plant', room: 'living', x: roomBounds(house, 'living')[0] * .72, z: -depth * .28, w: .82, d: .82 },
    { type: 'bed', room: 'bedroom', x: beds, z: depth * .17, w: rich ? 2.5 : 1.85, d: 2.28 },
    { type: 'side', room: 'bedroom', x: beds + (rich ? 1.67 : 1.34), z: depth * .26, w: .66, d: .55 },
    { type: 'side', room: 'bedroom', x: beds - (rich ? 1.67 : 1.34), z: depth * .26, w: .66, d: .55 },
    { type: 'bench', room: 'bedroom', x: beds, z: -depth * .26, w: 1.7, d: .62 },
    { type: 'counter', room: 'kitchen', x: kitchen, z: depth / 2 - .48, w: rich ? 5.2 : 4, d: .8 },
    { type: 'dining', room: 'kitchen', x: kitchen, z: -depth * .18, w: family || rich ? 2.5 : 1.7, d: 1.05 },
    { type: 'plant', room: 'kitchen', x: kitchen + 1.9, z: -depth * .35, w: .64, d: .64 },
  ];
}

const roomIcons = { bed: 'bed', bath: 'bath', studio: 'desk', library: 'books', gym: 'gym', music: 'piano', patio: 'plants', pool: 'pool', dining: 'dining' };
export function generatedPlan(house, spec) {
  const { width, depth } = houses[house];
  const studio = spec.rooms.some(room => room.id === 'studio');
  const main = {
    living: 'Living Room', kitchen: 'Kitchen',
    bedroom: spec.bedrooms > 0 ? 'Bed 1' : studio ? 'Work Studio' : spec.bedrooms === 0 ? 'Flex Room' : 'Bedroom',
  };
  const extras = [];
  for (let i = 2; i <= spec.bedrooms; i++) extras.push({ id: 'bed', label: `Bed ${i}` });
  for (let i = 1; i <= spec.bathrooms; i++) extras.push({ id: 'bath', label: `Bath ${i}` });
  extras.push(...spec.rooms.filter(({ id }) => !['living', 'kitchen'].includes(id) && !(id === 'studio' && main.bedroom === 'Work Studio')));
  const columns = Math.min(5, extras.length);
  const rowHeight = 2.65;
  const roomWidth = width / Math.max(1, columns);
  const rows = Math.ceil(extras.length / Math.max(1, columns));
  const rooms = extras.map(({ id, label }, i) => ({
    id, label, icon: roomIcons[id], x: (i % columns) * roomWidth - width / 2, z: depth / 2 + 1.15 + Math.floor(i / columns) * (rowHeight + .75),
    w: roomWidth, d: rowHeight,
  }));
  return { main, rooms, extraDepth: rows ? 1.15 + (rowHeight + .75) * rows : 0 };
}

export function customFeatures(house, spec) {
  const { depth, patio } = houses[house];
  const studio = spec.rooms.some(room => room.id === 'studio');
  const kitchen = roomCenter(house, 'kitchen');
  const bedroom = roomCenter(house, 'bedroom');
  const [left, right] = roomBounds(house, 'living');
  const placement = {
    desk: [studio ? bedroom : left * .54, -depth * .31, 1.65, .7],
    piano: [right * .61, -depth * .3, 1.55, 1.05],
    fireplace: [left * .52, depth * .5 - .32, 1.5, .5],
    books: [bedroom + 1.35, depth * .5 - .28, 1.25, .45],
    plants: [left * .79, -depth * .4, .65, .65],
    pool: [0, -depth * .5 - patio * .53, 3.5, patio * .68],
    vinyl: [right * .68, depth * .32, .9, .45],
    espresso: [kitchen + 1.42, -depth * .37, 1.15, .57],
    aquarium: [left * .64, depth * .3, 1.05, .47],
    cinema: [0, -depth * .34, 1.95, .45],
    gym: [bedroom - 1.65, -depth * .22, .95, 1.3],
  };
  return spec.props.map(({ id, label }) => {
    const [x, z, w, d] = placement[id];
    return { id, label, x, z, w, d };
  });
}

export function petPositions(house, spec) {
  const { depth } = houses[house];
  const [left] = roomBounds(house, 'living');
  const positions = { dog: [.9, .28], cat: [.45, depth * .18], fish: [left * .64, depth * .3], bird: [-1.3, -depth * .38] };
  return spec.pets.map(pet => {
    const [x, z] = positions[pet.id];
    return { ...pet, x, z };
  });
}
