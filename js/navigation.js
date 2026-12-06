import { roomCenter } from './layout.js';
import { houses, roomBounds } from './prompts.js';

export const DOOR_HALF_WIDTH = 1.1;
const CLEARANCE = .45;
const DOOR_LIMIT = DOOR_HALF_WIDTH - .2;
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
export const angleDelta = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export function cameraPosition(state, yaw, house = state.selections.house) {
  if (state.position && house === state.selections.house) return state.position;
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

export function travel(house, { x, z }, dx, dz) {
  const { width, depth } = houses[house];
  const partitions = roomBounds(house, 'living');
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / .2));
  for (let i = 0; i < steps; i++) {
    let nextX = clamp(x + dx / steps, -width / 2 + CLEARANCE, width / 2 - CLEARANCE);
    let nextZ = clamp(z + dz / steps, -depth / 2 + CLEARANCE, depth / 2 - CLEARANCE);
    for (const wall of partitions) {
      if (Math.abs(nextZ) > DOOR_LIMIT) {
        if (x <= wall - CLEARANCE) nextX = Math.min(nextX, wall - CLEARANCE);
        else if (x >= wall + CLEARANCE) nextX = Math.max(nextX, wall + CLEARANCE);
      }
      if (Math.abs(nextX - wall) < CLEARANCE) nextZ = clamp(nextZ, -DOOR_LIMIT, DOOR_LIMIT);
    }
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
  if (from.x !== to.x) {
    const right = from.x < to.x;
    const partitions = roomBounds(house, 'living');
    if (!right) partitions.reverse();
    for (const wall of partitions) {
      if (right ? from.x < wall && to.x >= wall : from.x > wall && to.x <= wall) {
        const z = from.z + (to.z - from.z) * (wall - from.x) / (to.x - from.x);
        if (Math.abs(z) > DOOR_LIMIT || (Math.abs(from.x - wall) >= CLEARANCE && Math.abs(from.z) > DOOR_LIMIT)) {
          to = { x: wall + (right ? 1 : -1) * CLEARANCE, z: clamp(z, -DOOR_LIMIT + .05, DOOR_LIMIT - .05) };
        }
        break;
      }
    }
  }
  const dx = (to.x - from.x) * fraction;
  const dz = (to.z - from.z) * fraction;
  return travel(house, from, dx, dz);
}
