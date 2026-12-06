import { preferredHouse } from './custom.js';
import { roomCenter } from './layout.js';
import { houses, roomBounds } from './prompts.js';

export const DOOR_HALF_WIDTH = 1.1;
const CLEARANCE = .45;
const DOOR_LIMIT = DOOR_HALF_WIDTH - .2;
const MAX_TRAVEL_STEPS = 128;
const FOLLOW_EPSILON = .012;
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const bound = (v, limit, fallback = 0) => typeof v === 'number' && !Number.isNaN(v) ? clamp(v, -limit, limit) : fallback;
const withinPartition = (x, wall) => x > wall - CLEARANCE && x < wall + CLEARANCE;
const ease = (delta, fraction) => fraction > 0 && Math.abs(delta) <= FOLLOW_EPSILON ? delta : delta * fraction;
export const angleDelta = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

function boundedPosition(house, { x, z }, fallback) {
  const { width, depth } = houses[house];
  return { x: bound(x, width / 2 - CLEARANCE, fallback?.x), z: bound(z, depth / 2 - CLEARANCE, fallback?.z) };
}

export function cameraPosition(state, yaw, house = preferredHouse(state)) {
  if (state.position && house === preferredHouse(state)) return boundedPosition(house, state.position);
  return {
    x: roomCenter(house, state.room) + Math.sin(yaw) * .37,
    z: houses[house].depth * (state.room === 'living' ? .25 : .16) + Math.cos(yaw) * .43,
  };
}

export function roomForPosition(house, x) {
  const [left, right] = roomBounds(house, 'living');
  if (x < left) return 'bedroom';
  if (x > right) return 'kitchen';
  return 'living';
}

export function travel(house, from, dx, dz) {
  let { x, z } = boundedPosition(house, from);
  const to = boundedPosition(house, { x: x + dx, z: z + dz }, { x, z });
  dx = to.x - x;
  dz = to.z - z;
  const { width, depth } = houses[house];
  const partitions = roomBounds(house, 'living');
  const steps = Math.min(MAX_TRAVEL_STEPS, Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / .2)));
  let freeX = true;
  let freeZ = true;
  for (let i = 0; i < steps; i++) {
    const desiredX = freeX && i === steps - 1 ? to.x : clamp(x + dx / steps, -width / 2 + CLEARANCE, width / 2 - CLEARANCE);
    const desiredZ = freeZ && i === steps - 1 ? to.z : clamp(z + dz / steps, -depth / 2 + CLEARANCE, depth / 2 - CLEARANCE);
    let nextX = desiredX;
    let nextZ = desiredZ;
    for (const wall of partitions) {
      if (Math.abs(nextZ) > DOOR_LIMIT) {
        if (x <= wall - CLEARANCE) nextX = Math.min(nextX, wall - CLEARANCE);
        else if (x >= wall + CLEARANCE) nextX = Math.max(nextX, wall + CLEARANCE);
      }
      if (withinPartition(nextX, wall)) nextZ = clamp(nextZ, -DOOR_LIMIT, DOOR_LIMIT);
    }
    freeX &&= nextX === desiredX;
    freeZ &&= nextZ === desiredZ;
    x = nextX;
    z = nextZ;
  }
  return { x, z };
}

export function walk(house, position, yaw, strafe, forward, dt) {
  const magnitude = Math.hypot(strafe, forward);
  if (magnitude <= .07) return position;
  const step = 3.8 * Math.min(Math.max(dt, 0), .065) / Math.max(1, magnitude);
  return travel(house, position,
    (Math.cos(yaw) * strafe - Math.sin(yaw) * forward) * step,
    (-Math.sin(yaw) * strafe - Math.cos(yaw) * forward) * step);
}

export function followPosition(house, from, to, fraction) {
  from = boundedPosition(house, from);
  to = boundedPosition(house, to, from);
  if (from.x !== to.x) {
    const right = from.x < to.x;
    const partitions = roomBounds(house, 'living');
    if (!right) partitions.reverse();
    for (const wall of partitions) {
      if (right ? from.x < wall && to.x >= wall : from.x > wall && to.x <= wall) {
        const z = from.z + (to.z - from.z) * (wall - from.x) / (to.x - from.x);
        if (Math.abs(z) > DOOR_LIMIT || (!withinPartition(from.x, wall) && Math.abs(from.z) > DOOR_LIMIT)) {
          to = { x: wall + (right ? 1 : -1) * CLEARANCE, z: clamp(z, -DOOR_LIMIT + .05, DOOR_LIMIT - .05) };
        }
        break;
      }
    }
  }
  const dx = ease(to.x - from.x, fraction);
  const dz = ease(to.z - from.z, fraction);
  return travel(house, from, dx, dz);
}
