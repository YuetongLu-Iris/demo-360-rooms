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
