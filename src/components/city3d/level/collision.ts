import {
  BRIDGE_HALF_WIDTH_Z,
  BRIDGE_MAX_X,
  BRIDGE_MIN_X,
  CITY_HOTSPOTS,
  INTERACTIVE_WORLD_OBJECTS,
  LEVEL_GEOMETRY,
  PLAYER_RADIUS,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  getTerrainHeight,
  isLakeWater,
} from "./map-grid";
import type {
  CircleCollider,
  HotspotDef,
  InteractiveWorldObjectDef,
  WallCollider,
} from "./types";

function hitsColliderList(
  x: number,
  z: number,
  radius: number,
  list: WallCollider[]
): boolean {
  for (const box of list) {
    const closestX = Math.max(box.minX, Math.min(x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < radius * radius) {
      return true;
    }
  }
  return false;
}

function hitsCircleColliders(
  x: number,
  z: number,
  radius: number,
  list: CircleCollider[]
): boolean {
  for (const c of list) {
    const minDist = radius + c.r;
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < minDist * minDist) {
      return true;
    }
  }
  return false;
}

function isPointClear(x: number, z: number, radius = PLAYER_RADIUS): boolean {
  if (
    x < WORLD_MIN_X + radius ||
    x > WORLD_MAX_X - radius ||
    z < WORLD_MIN_Z + radius ||
    z > WORLD_MAX_Z - radius
  ) {
    return false;
  }

  // Keep player on the bridge deck while crossing [18..26]
  if (x > BRIDGE_MIN_X + 0.3 && x < BRIDGE_MAX_X - 0.3) {
    if (
      Math.abs(z) <= BRIDGE_HALF_WIDTH_Z + 0.25 &&
      Math.abs(z) > BRIDGE_HALF_WIDTH_Z - 0.38
    ) {
      return false;
    }
  }

  if (isLakeWater(x, z)) {
    return false;
  }

  if (getTerrainHeight(x, z) > 4.2) {
    return false;
  }

  if (hitsColliderList(x, z, radius, LEVEL_GEOMETRY.wallColliders)) {
    return false;
  }
  if (hitsCircleColliders(x, z, radius, LEVEL_GEOMETRY.propColliders)) {
    return false;
  }

  return true;
}

/**
 * Resolves 2D circle-against-AABB + circle prop + water/slope collisions with smooth X/Z sliding.
 */
export function resolvePlayerMovement(
  curX: number,
  curZ: number,
  nextX: number,
  nextZ: number
): { x: number; z: number } {
  let finalX = curX;
  let finalZ = curZ;

  if (isPointClear(nextX, finalZ)) {
    finalX = nextX;
  }
  if (isPointClear(finalX, nextZ)) {
    finalZ = nextZ;
  }

  return { x: finalX, z: finalZ };
}

/**
 * Selects the best interactive exhibit near the player, favoring what the player is facing.
 */
export function findTargetHotspot(
  px: number,
  pz: number,
  lookDirX: number,
  lookDirZ: number
): HotspotDef | null {
  let best: HotspotDef | null = null;
  let bestScore = Infinity;

  for (const hs of CITY_HOTSPOTS) {
    const dx = hs.x - px;
    const dz = hs.z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist > hs.radius) continue;

    let dot = 1;
    if (dist > 0.25) {
      dot = (dx / dist) * lookDirX + (dz / dist) * lookDirZ;
    }
    if (dot < 0.2 && dist > 1.5) continue;

    const anglePenalty = (1 - Math.max(-1, dot)) * 1.3;
    const score = dist + anglePenalty;
    if (score < bestScore) {
      bestScore = score;
      best = hs;
    }
  }

  return best;
}

export function findTargetWorldObject(
  px: number,
  pz: number,
  lookDirX: number,
  lookDirZ: number
): InteractiveWorldObjectDef | null {
  let best: InteractiveWorldObjectDef | null = null;
  let bestScore = Infinity;

  for (const obj of INTERACTIVE_WORLD_OBJECTS) {
    const dx = obj.x - px;
    const dz = obj.z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist > obj.radius) continue;

    let dot = 1;
    if (dist > 0.25) {
      dot = (dx / dist) * lookDirX + (dz / dist) * lookDirZ;
    }
    if (dot < 0.35 && dist > 1.2) continue;

    const score = dist + (1 - Math.max(-1, dot)) * 1.4;
    if (score < bestScore) {
      bestScore = score;
      best = obj;
    }
  }

  return best;
}
