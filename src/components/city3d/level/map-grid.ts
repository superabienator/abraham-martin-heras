import type {
  BugSpawnDef,
  BuildingRoof,
  CircleCollider,
  CornerPillar,
  DecorPlacement,
  HotspotDef,
  InteractiveWorldObjectDef,
  PropPlacement,
  WallCollider,
  WallKind,
  WallSegment,
  WallStyle,
  ZoneId,
  ZoneTeleport,
} from "./types";
import type { SurfaceKind } from "../audio/SoundEngine";

export const CELL_SIZE = 2.0;
export const PLAYER_EYE_HEIGHT = 1.58;
export const PLAYER_RADIUS = 0.34;
export const WALL_HEIGHT = 3.8;

// Expanded ~3x world bounds: West City [-19.4..18] + Arch Bridge [18..26] + East Nature Park [26..57]
export const WORLD_MIN_X = -19.4;
export const WORLD_MAX_X = 56.5;
export const WORLD_MIN_Z = -19.4;
export const WORLD_MAX_Z = 19.4;

// Lake & Bridge constants (shared between terrain heightfield, water mesh, bridge GLB & collision)
export const BRIDGE_MIN_X = 18.0;
export const BRIDGE_MAX_X = 26.0;
export const BRIDGE_CENTER_X = 22.0;
export const BRIDGE_HALF_WIDTH_Z = 2.05;
export const BRIDGE_ARCH_PEAK = 0.95;

export const LAKE_CENTER_X = 22.0;
export const LAKE_CENTER_Z = 0.0;
export const LAKE_RX = 4.25;
export const LAKE_RZ = 14.5;
export const WATER_LEVEL = -0.24;

export const DOCK_BOUNDS = {
  minX: 23.6,
  maxX: 27.6,
  minZ: 5.5,
  maxZ: 7.8,
  deckY: 0.44,
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Analytical continuous terrain heightfield (matches bridge_arch.glb, wooden dock, lake bed, and park hills).
 */
export function getTerrainHeight(x: number, z: number): number {
  if (
    x >= BRIDGE_MIN_X &&
    x <= BRIDGE_MAX_X &&
    Math.abs(z) <= BRIDGE_HALF_WIDTH_Z
  ) {
    const norm = (x - BRIDGE_CENTER_X) / 4.0;
    return BRIDGE_ARCH_PEAK * Math.max(0, 1 - norm * norm);
  }

  if (
    x >= DOCK_BOUNDS.minX &&
    x <= DOCK_BOUNDS.maxX &&
    z >= DOCK_BOUNDS.minZ &&
    z <= DOCK_BOUNDS.maxZ
  ) {
    return DOCK_BOUNDS.deckY;
  }

  if (x <= 18.0) {
    return 0.0;
  }

  const dxLake = (x - LAKE_CENTER_X) / LAKE_RX;
  const dzLake = (z - LAKE_CENTER_Z) / LAKE_RZ;
  const lakeDist = Math.hypot(dxLake, dzLake);
  const lakeCarve =
    lakeDist < 1.15 ? (1.0 - smoothstep(0.62, 1.15, lakeDist)) * 1.12 : 0.0;

  const parkBlend = smoothstep(24.5, 30.0, x);
  const hillOverlook =
    3.1 *
    Math.exp(-((x - 48.0) * (x - 48.0) / 72 + (z + 6.5) * (z + 6.5) / 56));
  const hillSouth =
    2.3 *
    Math.exp(-((x - 46.5) * (x - 46.5) / 68 + (z - 11.5) * (z - 11.5) / 48));
  const meadowWave =
    0.32 * Math.sin((x - 28.0) * 0.22) * Math.cos(z * 0.22) * parkBlend;

  const eastRim = smoothstep(52.5, 59.5, x) * 4.4;
  const sideRim =
    smoothstep(15.5, 21.5, Math.abs(z)) * smoothstep(23.0, 29.0, x) * 3.2;

  const rawHeight =
    (hillOverlook + hillSouth + meadowWave + eastRim + sideRim) * parkBlend -
    lakeCarve;

  const bridgeEndFade = Math.min(1, Math.hypot(x - 26.0, z) / 3.5);
  if (x >= 25.0 && x <= 29.0 && Math.abs(z) <= 3.5 && lakeCarve === 0) {
    return rawHeight * bridgeEndFade;
  }
  return rawHeight;
}

export function isLakeWater(x: number, z: number): boolean {
  if (
    x >= BRIDGE_MIN_X &&
    x <= BRIDGE_MAX_X &&
    Math.abs(z) <= BRIDGE_HALF_WIDTH_Z
  ) {
    return false;
  }
  if (
    x >= DOCK_BOUNDS.minX &&
    x <= DOCK_BOUNDS.maxX &&
    z >= DOCK_BOUNDS.minZ &&
    z <= DOCK_BOUNDS.maxZ
  ) {
    return false;
  }
  return getTerrainHeight(x, z) < WATER_LEVEL + 0.05;
}

export function getSurfaceKindAt(x: number, z: number): SurfaceKind {
  if (
    x >= BRIDGE_MIN_X &&
    x <= BRIDGE_MAX_X &&
    Math.abs(z) <= BRIDGE_HALF_WIDTH_Z
  ) {
    return "wood";
  }
  if (
    x >= DOCK_BOUNDS.minX &&
    x <= DOCK_BOUNDS.maxX &&
    z >= DOCK_BOUNDS.minZ &&
    z <= DOCK_BOUNDS.maxZ
  ) {
    return "wood";
  }
  if (x <= 18.2) {
    return "stone";
  }
  const dxLake = (x - LAKE_CENTER_X) / LAKE_RX;
  const dzLake = (z - LAKE_CENTER_Z) / LAKE_RZ;
  const lakeDist = Math.hypot(dxLake, dzLake);
  if (lakeDist < 1.32) {
    return "sand";
  }
  return "grass";
}

export const ZONE_TELEPORTS: Record<ZoneId, ZoneTeleport> = {
  "plaza-bio": {
    id: "plaza-bio",
    x: 0.0,
    z: 4.5,
    yaw: 0.0,
    color: "#0066CC",
    labelEs: "1. Plaza Central & Café Bio (Bio)",
    labelEn: "1. Central Plaza & Bio Café (Bio)",
    shortEs: "Plaza / Bio",
    shortEn: "Plaza / Bio",
  },
  experience: {
    id: "experience",
    x: -7.5,
    z: 0.0,
    yaw: Math.PI / 2,
    color: "#F59E0B",
    labelEs: "2. Bistró Carrera & Trayectoria (Experiencia)",
    labelEn: "2. Career Bistro & Timeline (Experience)",
    shortEs: "Experiencia",
    shortEn: "Experience",
  },
  "projects-lab": {
    id: "projects-lab",
    x: 0.0,
    z: -7.5,
    yaw: 0.0,
    color: "#06B6D4",
    labelEs: "3. Tech Hub IA (Playground en Vivo)",
    labelEn: "3. AI Tech Hub (Live Playground)",
    shortEs: "Proyectos",
    shortEn: "Projects",
  },
  certifications: {
    id: "certifications",
    x: 8.2,
    z: -10.0,
    yaw: -Math.PI / 2,
    color: "#10B981",
    labelEs: "4. Academia Moderna (19 Certificados)",
    labelEn: "4. Modern Academy (19 Certificates)",
    shortEs: "Formación",
    shortEn: "Certs",
  },
  contact: {
    id: "contact",
    x: 0.0,
    z: 7.5,
    yaw: Math.PI,
    color: "#7C3AED",
    labelEs: "5. Estudio de Contacto & CV ATS",
    labelEn: "5. Contact Studio & ATS CV",
    shortEs: "Contacto",
    shortEn: "Contact",
  },
  "nature-park": {
    id: "nature-park",
    x: 17.5,
    z: 0.0,
    yaw: -Math.PI / 2,
    color: "#22C55E",
    labelEs: "6. Puente, Lago & Colinas (Parque Natural)",
    labelEn: "6. Arch Bridge, Lake & Hills (Nature Park)",
    shortEs: "Parque / Lago",
    shortEn: "Lake Park",
  },
};

export function getZoneAtPosition(x: number, z: number): ZoneId {
  if (x >= 17.0) return "nature-park";
  if (x <= -9.5 && z <= -9.5) return "plaza-bio";
  if (x <= -7.0 && z >= -5.5 && z <= 5.5) return "experience";
  if (x >= 7.0 && z <= -4.5 && z >= -15.5) return "certifications";
  if (z <= -7.0 && x >= -6.9 && x <= 6.9) return "projects-lab";
  if (z >= 7.0 && x >= -5.5 && x <= 5.5) return "contact";
  return "plaza-bio";
}

// Single source of truth for East Park trees & boulders (shared between TerrainWorld & collisions)
export const NATURE_PINE_COORDS: [number, number, number][] = [
  [30.5, -15.5, 1.05],
  [37.5, -14.5, 1.15],
  [45.0, -14.2, 0.95],
  [52.8, -12.0, 1.2],
  [54.5, -3.5, 1.1],
  [53.5, 4.5, 1.0],
  [52.0, 12.5, 1.15],
  [44.5, 16.0, 1.05],
  [35.5, 15.8, 0.95],
  [27.8, -16.2, 0.95],
  [27.8, 16.2, 1.0],
  // Relocated away from Overlook platform (47.5,-6) and footpath (26..47.5, 0..-6)
  [35.5, -7.8, 0.96],
  [41.5, 8.8, 1.04],
];

export const NATURE_BOULDER_COORDS: [number, number, number, number][] = [
  [28.2, -7.2, 0.3, 0.9],
  [28.5, 9.5, 1.2, 0.85],
  [36.5, -10.5, 0.7, 1.0],
  [42.2, -9.8, 2.1, 0.85],
  [43.2, 10.2, 0.4, 0.95],
  [51.5, -1.5, 1.8, 1.05],
];

// Keep all lily pads inside the water ellipse (center x=22, rx=3.6, rz=12.2)
export const NATURE_LILY_COORDS: [number, number, number][] = [
  [20.2, -5.2, 0.3],
  [21.6, -7.0, 1.6],
  [23.2, -9.2, 0.9],
  [20.4, 5.2, 2.1],
  [22.4, 6.8, 0.5],
  [21.4, 10.2, 1.4],
  [23.4, -4.4, 2.7],
];

export const NATURE_REED_COORDS: [number, number, number][] = [
  [18.8, -7.8, 0.2],
  [19.5, -11.2, 1.1],
  [24.4, -11.4, 0.5],
  [25.6, -5.2, 2.0],
  [25.4, 4.2, 0.9],
  [24.2, 11.2, 1.7],
  [19.2, 11.0, 0.4],
  [18.6, 7.6, 2.4],
];

export const URBAN_PROPS: PropPlacement[] = [
  // Central Plaza bistro terrace & greenery
  { model: "urban", nodeName: "Prop_BistroTable", x: -4.2, z: 1.5 },
  { model: "urban", nodeName: "Prop_CafeUmbrella", x: -4.2, z: 1.5 },
  { model: "urban", nodeName: "Prop_CafeChair", x: -5.1, z: 1.5, rotY: Math.PI / 2 },
  { model: "urban", nodeName: "Prop_CafeChair", x: -3.3, z: 1.5, rotY: -Math.PI / 2 },

  { model: "urban", nodeName: "Prop_BistroTable", x: 4.2, z: 1.5 },
  { model: "urban", nodeName: "Prop_CafeUmbrella", x: 4.2, z: 1.5 },
  { model: "urban", nodeName: "Prop_CafeChair", x: 3.3, z: 1.5, rotY: Math.PI / 2 },
  { model: "urban", nodeName: "Prop_CafeChair", x: 5.1, z: 1.5, rotY: -Math.PI / 2 },

  // NW Café Bio terrace & interior table
  { model: "urban", nodeName: "Prop_BistroTable", x: -16.0, z: -12.0 },
  { model: "urban", nodeName: "Prop_CafeChair", x: -16.8, z: -12.0, rotY: Math.PI / 2 },
  { model: "urban", nodeName: "Prop_BistroTable", x: -11.5, z: -7.6 },
  { model: "urban", nodeName: "Prop_CafeUmbrella", x: -11.5, z: -7.6 },
  { model: "urban", nodeName: "Prop_MenuBoard", x: -11.2, z: -9.1, rotY: 0.25 },

  // Plaza benches & trash bins (removed isolated bin from NW alley)
  { model: "urban", nodeName: "Prop_ParkBench", x: -4.4, z: 5.8, rotY: Math.PI },
  { model: "urban", nodeName: "Prop_ParkBench", x: 4.4, z: 5.8, rotY: Math.PI },
  { model: "urban", nodeName: "Prop_TrashBin", x: 5.8, z: 5.8 },
  { model: "urban", nodeName: "Prop_TrashBin", x: -5.8, z: 5.8 },

  // Plaza corner trees
  { model: "urban", nodeName: "Prop_ParkTree", x: -6.4, z: -4.8 },
  { model: "urban", nodeName: "Prop_ParkTree", x: 6.4, z: -4.8 },
  { model: "urban", nodeName: "Prop_ParkTree", x: -6.4, z: 6.4 },
  { model: "urban", nodeName: "Prop_ParkTree", x: 6.4, z: 6.4 },

  // Planter boxes & potted plants around facades
  { model: "urban", nodeName: "Prop_PlanterBox", x: -2.8, z: -8.5 },
  { model: "urban", nodeName: "Prop_PlanterBox", x: 2.8, z: -8.5 },
  { model: "urban", nodeName: "Prop_PottedPlant", x: -1.8, z: -9.0 },
  { model: "urban", nodeName: "Prop_PottedPlant", x: 1.8, z: -9.0 },
  { model: "urban", nodeName: "Prop_PottedPlant", x: 9.0, z: -7.8 },
  { model: "urban", nodeName: "Prop_PottedPlant", x: 9.0, z: -12.2 },

  // Street lamps & traffic light (moved west lamp out of BISTRÓ CARRERA label & traffic light to bridge boulevard)
  { model: "vehicle", nodeName: "Prop_StreetLamp", x: -6.8, z: -3.2 },
  { model: "vehicle", nodeName: "Prop_StreetLamp", x: 6.4, z: -1.6 },
  { model: "vehicle", nodeName: "Prop_StreetLamp", x: -6.4, z: 3.6 },
  { model: "vehicle", nodeName: "Prop_StreetLamp", x: 6.4, z: 3.6 },
  { model: "vehicle", nodeName: "Prop_StreetLamp", x: 15.8, z: -3.2 },
  { model: "vehicle", nodeName: "Prop_StreetLamp", x: 15.8, z: 3.2 },

  // SW Open Urban Patio (X: -18..-10, Z: +8..+16)
  { model: "vehicle", nodeName: "Prop_CityScooter", x: -12.2, z: 10.2, rotY: 0.55 },
  { model: "vehicle", nodeName: "Prop_TrafficLight", x: 16.0, z: 4.4, rotY: Math.PI },
  { model: "urban", nodeName: "Prop_LogisticsCrate", x: -16.4, z: 10.6, rotY: 0.2 },
  { model: "urban", nodeName: "Prop_LogisticsCrate", x: -15.6, z: 11.4, rotY: -0.35 },
  { model: "urban", nodeName: "Prop_ParkBench", x: -13.5, z: 14.5, rotY: 0 },
  { model: "urban", nodeName: "Prop_ParkTree", x: -16.0, z: 15.2 },

  // SE Parkside Mini-Park (X: +10..+17, Z: +6..+15)
  { model: "urban", nodeName: "Prop_ParkTree", x: 14.5, z: 12.5 },
  { model: "urban", nodeName: "Prop_ParkBench", x: 13.0, z: 8.5, rotY: -Math.PI / 2 },
  { model: "urban", nodeName: "Prop_PlanterBox", x: 11.2, z: 6.2 },
  { model: "urban", nodeName: "Prop_PottedPlant", x: 15.5, z: 6.2 },

  // South Contact Studio exterior
  { model: "urban", nodeName: "Prop_Mailbox", x: -2.6, z: 8.8, rotY: Math.PI },
  { model: "urban", nodeName: "Prop_PottedPlant", x: 2.6, z: 8.8 },
];

export const WALL_DECORS: DecorPlacement[] = [
  // Wall Lanterns flanking building entrances
  { nodeName: "Decor_WallLantern", x: -14.1, y: 2.35, z: -9.82, rotY: 0 },
  { nodeName: "Decor_WallLantern", x: -11.9, y: 2.35, z: -9.82, rotY: 0 },
  { nodeName: "Decor_WallLantern", x: -1.1, y: 2.35, z: -9.82, rotY: 0 },
  { nodeName: "Decor_WallLantern", x: 1.1, y: 2.35, z: -9.82, rotY: 0 },
  { nodeName: "Decor_WallLantern", x: -9.82, y: 2.35, z: -1.1, rotY: Math.PI / 2 },
  { nodeName: "Decor_WallLantern", x: -9.82, y: 2.35, z: 1.1, rotY: Math.PI / 2 },
  { nodeName: "Decor_WallLantern", x: 9.82, y: 2.35, z: -11.1, rotY: -Math.PI / 2 },
  { nodeName: "Decor_WallLantern", x: 9.82, y: 2.35, z: -8.9, rotY: -Math.PI / 2 },
  { nodeName: "Decor_WallLantern", x: -1.1, y: 2.35, z: 9.82, rotY: Math.PI },
  { nodeName: "Decor_WallLantern", x: 1.1, y: 2.35, z: 9.82, rotY: Math.PI },

  // Facade Clock above Tech Hub entrance
  { nodeName: "Decor_WallClock", x: 0.0, y: 3.35, z: -9.82, rotY: 0 },

  // Hanging Shop Signs
  { nodeName: "Decor_ShopSign", x: -10.8, y: 2.65, z: -9.82, rotY: 0 },
  { nodeName: "Decor_ShopSign", x: -9.82, y: 2.65, z: 2.2, rotY: Math.PI / 2 },

  // Window Flower Boxes
  { nodeName: "Decor_WindowFlowers", x: -15.0, y: 1.05, z: -9.8, rotY: 0 },
  { nodeName: "Decor_WindowFlowers", x: -11.0, y: 1.05, z: -9.8, rotY: 0 },
  { nodeName: "Decor_WindowFlowers", x: -9.8, y: 1.05, z: -2.0, rotY: Math.PI / 2 },
  { nodeName: "Decor_WindowFlowers", x: -9.8, y: 1.05, z: 2.0, rotY: Math.PI / 2 },
  { nodeName: "Decor_WindowFlowers", x: -2.0, y: 1.05, z: 9.8, rotY: Math.PI },
  { nodeName: "Decor_WindowFlowers", x: 2.0, y: 1.05, z: 9.8, rotY: Math.PI },

  // Climbing Wall Ivy
  { nodeName: "Decor_WallIvy", x: -17.0, y: 1.85, z: -9.82, rotY: 0 },
  { nodeName: "Decor_WallIvy", x: 9.82, y: 1.85, z: -6.5, rotY: -Math.PI / 2 },
  { nodeName: "Decor_WallIvy", x: 14.0, y: 1.85, z: -4.82, rotY: 0 },
  { nodeName: "Decor_WallIvy", x: -4.2, y: 1.85, z: 9.82, rotY: Math.PI },

  // Rooftop Details (for cenital & skyline silhouette)
  { nodeName: "Decor_Skylight", x: 0.0, y: WALL_HEIGHT + 0.25, z: -14.0, rotY: 0 },
  { nodeName: "Decor_RoofAC", x: 4.5, y: WALL_HEIGHT + 0.25, z: -15.0, rotY: 0 },
  { nodeName: "Decor_Chimney", x: -15.8, y: WALL_HEIGHT + 0.25, z: -15.8, rotY: 0 },
  { nodeName: "Decor_Chimney", x: -15.5, y: WALL_HEIGHT + 0.25, z: 2.5, rotY: 0 },
  { nodeName: "Decor_Skylight", x: 14.0, y: WALL_HEIGHT + 0.25, z: -10.0, rotY: Math.PI / 2 },
  { nodeName: "Decor_RoofAC", x: 2.6, y: WALL_HEIGHT + 0.25, z: 15.2, rotY: Math.PI },

  // Perimeter Hedge Fences framing the city edges (no abrupt void drops!)
  ...Array.from({ length: 19 }, (_, i) => ({
    nodeName: "Decor_HedgeFence" as const,
    x: -18 + i * 2,
    y: 0,
    z: -19.5,
    rotY: 0,
  })),
  ...Array.from({ length: 19 }, (_, i) => ({
    nodeName: "Decor_HedgeFence" as const,
    x: -18 + i * 2,
    y: 0,
    z: 19.5,
    rotY: Math.PI,
  })),
  ...Array.from({ length: 19 }, (_, i) => ({
    nodeName: "Decor_HedgeFence" as const,
    x: -19.5,
    y: 0,
    z: -18 + i * 2,
    rotY: Math.PI / 2,
  })),
];

interface BuildingSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  zone: ZoneId;
  paintColor: string;
  wallStyle: WallStyle;
  roofColor: string;
  trimColor: string;
  north: (x: number) => WallKind;
  south: (x: number) => WallKind;
  west: (z: number) => WallKind;
  east: (z: number) => WallKind;
}

const PROP_RADII: Record<string, number> = {
  Prop_BistroTable: 0.52,
  Prop_CafeUmbrella: 0.2,
  Prop_CafeChair: 0.34,
  Prop_ParkBench: 0.65,
  Prop_TrashBin: 0.32,
  Prop_ParkTree: 0.55,
  Prop_PlanterBox: 0.55,
  Prop_PottedPlant: 0.32,
  Prop_MenuBoard: 0.42,
  Prop_StreetLamp: 0.24,
  Prop_CityScooter: 0.62,
  Prop_TrafficLight: 0.28,
  Prop_LogisticsCrate: 0.46,
  Prop_Mailbox: 0.32,
};

function buildAirtightCity(): {
  walls: WallSegment[];
  corners: CornerPillar[];
  roofs: BuildingRoof[];
  wallColliders: WallCollider[];
  propColliders: CircleCollider[];
} {
  const walls: WallSegment[] = [];
  const corners: CornerPillar[] = [];
  const roofs: BuildingRoof[] = [];
  const wallColliders: WallCollider[] = [];
  const propColliders: CircleCollider[] = [];

  const addSeg = (
    x: number,
    z: number,
    kind: WallKind,
    rotY: number,
    zone: ZoneId,
    paintColor: string,
    wallStyle: WallStyle,
    horizontalAlongX: boolean
  ) => {
    walls.push({ x, z, kind, rotY, zone, paintColor, wallStyle });
    const halfThick = 0.22;
    if (kind === "doorframe_arch") {
      if (horizontalAlongX) {
        wallColliders.push({ minX: x - 1.0, maxX: x - 0.72, minZ: z - halfThick, maxZ: z + halfThick });
        wallColliders.push({ minX: x + 0.72, maxX: x + 1.0, minZ: z - halfThick, maxZ: z + halfThick });
      } else {
        wallColliders.push({ minX: x - halfThick, maxX: x + halfThick, minZ: z - 1.0, maxZ: z - 0.72 });
        wallColliders.push({ minX: x - halfThick, maxX: x + halfThick, minZ: z + 0.72, maxZ: z + 1.0 });
      }
      return;
    }

    if (horizontalAlongX) {
      wallColliders.push({ minX: x - 1.0, maxX: x + 1.0, minZ: z - halfThick, maxZ: z + halfThick });
    } else {
      wallColliders.push({ minX: x - halfThick, maxX: x + halfThick, minZ: z - 1.0, maxZ: z + 1.0 });
    }
  };

  const addBuilding = (b: BuildingSpec) => {
    for (let x = b.minX + 1; x <= b.maxX - 1; x += 2) {
      addSeg(x, b.minZ, b.north(x), Math.PI, b.zone, b.paintColor, b.wallStyle, true);
      addSeg(x, b.maxZ, b.south(x), 0, b.zone, b.paintColor, b.wallStyle, true);
    }
    for (let z = b.minZ + 1; z <= b.maxZ - 1; z += 2) {
      addSeg(b.minX, z, b.west(z), -Math.PI / 2, b.zone, b.paintColor, b.wallStyle, false);
      addSeg(b.maxX, z, b.east(z), Math.PI / 2, b.zone, b.paintColor, b.wallStyle, false);
    }
    const cornerPts: [number, number][] = [
      [b.minX, b.minZ],
      [b.maxX, b.minZ],
      [b.minX, b.maxZ],
      [b.maxX, b.maxZ],
    ];
    for (const [cx, cz] of cornerPts) {
      corners.push({ x: cx, z: cz, paintColor: b.paintColor, wallStyle: b.wallStyle });
      wallColliders.push({
        minX: cx - 0.24,
        maxX: cx + 0.24,
        minZ: cz - 0.24,
        maxZ: cz + 0.24,
      });
    }
    roofs.push({
      x: (b.minX + b.maxX) / 2,
      z: (b.minZ + b.maxZ) / 2,
      width: b.maxX - b.minX + 0.65,
      depth: b.maxZ - b.minZ + 0.65,
      color: b.roofColor,
      trimColor: b.trimColor,
    });
  };

  // 1. NW Café Bio (sky-blue painted plaster)
  addBuilding({
    minX: -18,
    maxX: -10,
    minZ: -18,
    maxZ: -10,
    zone: "plaza-bio",
    paintColor: "#78C2F4",
    wallStyle: "plaster",
    roofColor: "#005EB8",
    trimColor: "#F59E0B",
    north: () => "wall_window_modern",
    south: (x) => (x === -13 ? "doorframe_arch" : "wall_window_shop"),
    west: () => "wall_straight",
    east: (z) => (z === -13 ? "doorframe_arch" : "wall_window_shop"),
  });

  // 2. North Tech Hub (crisp architectural cyan-blue plaster + glass)
  addBuilding({
    minX: -7,
    maxX: 7,
    minZ: -18,
    maxZ: -10,
    zone: "projects-lab",
    paintColor: "#A5D8F3",
    wallStyle: "plaster",
    roofColor: "#0284C7",
    trimColor: "#06B6D4",
    north: (x) => (Math.abs(x) <= 2 ? "wall_window_modern" : "wall_straight"),
    south: (x) =>
      x === 0
        ? "doorframe_arch"
        : Math.abs(x) === 6
          ? "wall_window_modern"
          : "wall_glass_curtain",
    west: () => "wall_glass_curtain",
    east: () => "wall_glass_curtain",
  });

  // 3. West Bistró Carrera & Timeline (warm terracotta brick)
  addBuilding({
    minX: -18,
    maxX: -10,
    minZ: -5,
    maxZ: 5,
    zone: "experience",
    paintColor: "#EA945E",
    wallStyle: "brick",
    roofColor: "#C84B31",
    trimColor: "#F59E0B",
    north: () => "wall_window_modern",
    south: () => "wall_window_modern",
    west: (z) => (Math.abs(z) <= 2 ? "wall_window_modern" : "wall_straight"),
    east: (z) => (z === 0 ? "doorframe_arch" : "wall_window_shop"),
  });

  // 4. NE Academia Moderna (fresh sage-mint plaster)
  addBuilding({
    minX: 10,
    maxX: 18,
    minZ: -15,
    maxZ: -5,
    zone: "certifications",
    paintColor: "#6EE0B0",
    wallStyle: "plaster",
    roofColor: "#059669",
    trimColor: "#34D399",
    north: () => "wall_straight",
    south: () => "wall_window_modern",
    west: (z) => (z === -10 ? "doorframe_arch" : "wall_window_modern"),
    east: () => "wall_straight",
  });

  // 5. South Contact Studio (vibrant lavender-stone brick)
  addBuilding({
    minX: -5,
    maxX: 5,
    minZ: 10,
    maxZ: 18,
    zone: "contact",
    paintColor: "#B7A6F6",
    wallStyle: "brick",
    roofColor: "#4F46E5",
    trimColor: "#A78BFA",
    north: (x) => (x === 0 ? "doorframe_arch" : "wall_window_modern"),
    south: () => "wall_window_modern",
    west: () => "wall_window_modern",
    east: () => "wall_window_modern",
  });

  // Solid interior furniture boxes
  wallColliders.push(
    { minX: -15.7, maxX: -13.3, minZ: -15.3, maxZ: -14.2 }, // cafe_counter
    { minX: -15.6, maxX: -14.4, minZ: -1.2, maxZ: 1.2 },    // lounge_bar
    { minX: 13.7, maxX: 14.7, minZ: -10.6, maxZ: -9.4 }     // academy_podium
  );

  // Circle colliders for ALL urban props
  for (const p of URBAN_PROPS) {
    const r = PROP_RADII[p.nodeName] ?? 0.4;
    propColliders.push({ x: p.x, z: p.z, r });
  }
  // Desk terminals, kiosk totems, characters
  propColliders.push(
    { x: -4.2, z: -14.8, r: 0.85 },
    { x: 0.0, z: -15.4, r: 0.85 },
    { x: 4.2, z: -14.8, r: 0.85 },
    { x: 0.0, z: 14.2, r: 0.85 },
    { x: -12.6, z: -3.2, r: 0.52 },
    { x: -12.6, z: 3.2, r: 0.52 },
    { x: 0.0, z: -12.4, r: 0.52 },
    { x: 2.3, z: 14.2, r: 0.52 },
    { x: 0.0, z: -1.4, r: 0.48 },   // Abraham avatar
    { x: -13.6, z: -13.2, r: 0.45 } // NPC Barista
  );
  // East Park trees & boulders
  for (const [px, pz] of NATURE_PINE_COORDS) {
    propColliders.push({ x: px, z: pz, r: 0.55 });
  }
  for (const [bx, bz, , scale] of NATURE_BOULDER_COORDS) {
    propColliders.push({ x: bx, z: bz, r: 0.6 * scale });
  }

  // Diegetic signposts, Park entrance arch posts, and Mirador telescope/stand
  propColliders.push(
    { x: 2.6, z: 4.2, r: 0.28 },    // Plaza fingerpost
    { x: 14.2, z: -2.6, r: 0.28 },  // East boulevard fingerpost
    { x: 27.5, z: -2.4, r: 0.28 },  // Park trailhead fingerpost
    { x: -8.5, z: -8.5, r: 0.28 },  // NW Café terrace fingerpost
    { x: 17.6, z: -2.35, r: 0.26 }, // Park wooden arch north pillar
    { x: 17.6, z: 2.35, r: 0.26 },  // Park wooden arch south pillar
    { x: 48.6, z: -6.0, r: 0.34 },  // Mirador panoramic stand & telescope
    { x: 1.45, z: -0.95, r: 0.32 }  // Plaza Abraham welcome lectern
  );

  return { walls, corners, roofs, wallColliders, propColliders };
}

export const INTERACTIVE_WORLD_OBJECTS: InteractiveWorldObjectDef[] = [
  {
    id: "obj-scooter",
    kind: "scooter",
    x: -12.2,
    z: 10.2,
    radius: 2.6,
    labelEs: "Scooter Urbano · Tocar claxon",
    labelEn: "City Scooter · Honk horn",
  },
  {
    id: "obj-mailbox",
    kind: "mailbox",
    x: -2.6,
    z: 8.8,
    radius: 2.5,
    labelEs: "Buzón Postal · Abrir Contacto",
    labelEn: "Postbox · Open Contact",
  },
  {
    id: "obj-clock",
    kind: "clock",
    x: 0.0,
    z: -9.7,
    radius: 3.4,
    labelEs: "Reloj de Fachada · Adelantar +3h",
    labelEn: "Facade Clock · Advance +3h",
  },
  {
    id: "obj-cat-cafe",
    kind: "cat",
    x: -12.8,
    z: -7.2,
    radius: 2.5,
    labelEs: "Gato Michi · Acariciar",
    labelEn: "Michi the Cat · Pet",
  },
  {
    id: "obj-cat-town",
    kind: "cat",
    x: 2.1,
    z: 9.4,
    radius: 2.5,
    labelEs: "Gato del Barrio · Acariciar",
    labelEn: "Neighborhood Cat · Pet",
  },
  {
    id: "obj-lamp-nw",
    kind: "lamp",
    x: -6.8,
    z: -3.2,
    radius: 2.4,
    labelEs: "Farola · Encender / Apagar",
    labelEn: "Streetlamp · Toggle light",
  },
  {
    id: "obj-lamp-ne",
    kind: "lamp",
    x: 6.4,
    z: -1.6,
    radius: 2.4,
    labelEs: "Farola · Encender / Apagar",
    labelEn: "Streetlamp · Toggle light",
  },
  {
    id: "obj-lamp-bridge-n",
    kind: "lamp",
    x: 15.8,
    z: -3.2,
    radius: 2.4,
    labelEs: "Farola del Puente · Encender / Apagar",
    labelEn: "Bridge Lamp · Toggle light",
  },
];

export const LEVEL_GEOMETRY = buildAirtightCity();

// Hotspots placed cleanly in front of furniture/counters so floor rings never clip into solids
export const CITY_HOTSPOTS: HotspotDef[] = [
  {
    id: "hs-avatar-bio",
    kind: "avatar-bio",
    zone: "plaza-bio",
    x: 0.0,
    z: -0.1,
    radius: 3.5,
    labelEs: "Abraham Martín Heras · Perfil Ejecutivo",
    labelEn: "Abraham Martín Heras · Executive Profile",
    subEs: "Bio, 4 métricas clave e idiomas (ES / VAL / EN)",
    subEn: "Bio, 4 key metrics & languages (ES / VAL / EN)",
    accent: "#0066CC",
  },
  {
    id: "hs-barista-cafe",
    kind: "barista",
    zone: "plaza-bio",
    x: -12.6,
    z: -12.2,
    radius: 3.5,
    labelEs: "Café Bio · Guía de la Ciudad 3D",
    labelEn: "Bio Café · 3D City Tour Guide",
    subEs: "Descubre las 6 zonas o salta rápido al mapa",
    subEn: "Explore the 6 zones or fast-travel",
    accent: "#F59E0B",
  },
  {
    id: "hs-exp-tech",
    kind: "timeline",
    zone: "experience",
    x: -11.4,
    z: -3.2,
    radius: 3.2,
    labelEs: "Experiencia · Full Stack AI & Automatización",
    labelEn: "Experience · Full Stack AI & Automation",
    subEs: "Next.js, Python, n8n, Playwright y Vibe Coding",
    subEn: "Next.js, Python, n8n, Playwright & Vibe Coding",
    accent: "#06B6D4",
    entryIndex: 0,
  },
  {
    id: "hs-exp-ops",
    kind: "timeline",
    zone: "experience",
    x: -13.2,
    z: 0.0,
    radius: 3.6,
    labelEs: "Bistró Carrera · Supervisión Operativa (Serveo)",
    labelEn: "Career Bistro · Operations Leadership (Serveo)",
    subEs: "Trayectoria completa: Wagons-Lits, Cremonini y Serveo",
    subEn: "Full timeline: Wagons-Lits, Cremonini & Serveo",
    accent: "#F59E0B",
    entryIndex: 3,
  },
  {
    id: "hs-app-cleaner",
    kind: "app-cleaner",
    zone: "projects-lab",
    x: -4.2,
    z: -13.4,
    radius: 3.2,
    labelEs: "Terminal 1 · Smart Data Cleaner (Ofimática IA)",
    labelEn: "Terminal 1 · Smart Data Cleaner (AI Office)",
    subEs: "Limpia Excel/CSV caóticos en vivo",
    subEn: "Clean messy Excel/CSV spreadsheets live",
    accent: "#10B981",
  },
  {
    id: "hs-app-pipeline",
    kind: "app-pipeline",
    zone: "projects-lab",
    x: 0.0,
    z: -14.0,
    radius: 3.2,
    labelEs: "Terminal 2 · Workflow Pipeline Simulator",
    labelEn: "Terminal 2 · Workflow Pipeline Simulator",
    subEs: "Simula flujos n8n + Playwright + IA en vivo",
    subEn: "Simulate n8n + Playwright + AI pipelines live",
    accent: "#06B6D4",
  },
  {
    id: "hs-app-chat",
    kind: "app-chat",
    zone: "projects-lab",
    x: 4.2,
    z: -13.4,
    radius: 3.2,
    labelEs: "Terminal 3 · Ask My CV (Agente Gemini)",
    labelEn: "Terminal 3 · Ask My CV (Gemini Agent)",
    subEs: "Conversa con el asistente IA sobre el perfil",
    subEn: "Chat with the AI assistant about my profile",
    accent: "#7C3AED",
  },
  {
    id: "hs-bento-stack",
    kind: "bento",
    zone: "projects-lab",
    x: 0.0,
    z: -11.4,
    radius: 3.0,
    labelEs: "Tótem · Arquitectura Bento (4 Pilares)",
    labelEn: "Totem · Bento Architecture (4 Pillars)",
    subEs: "IA, Automatización, Full Stack y Ciberseguridad",
    subEn: "AI, Automation, Full Stack & Cybersecurity",
    accent: "#06B6D4",
  },
  {
    id: "hs-pau-podium",
    kind: "pau-podium",
    zone: "certifications",
    x: 12.6,
    z: -10.0,
    radius: 3.5,
    labelEs: "Podio Académico · PAU +25 (8,80) & Trofeos",
    labelEn: "Academic Podium · PAU +25 (8.80 GPA)",
    subEs: "Ver las 19 certificaciones oficiales verificadas",
    subEn: "View all 19 verified official certifications",
    accent: "#10B981",
  },
  {
    id: "hs-certs-wall",
    kind: "certifications",
    zone: "certifications",
    x: 16.0,
    z: -10.0,
    radius: 3.6,
    labelEs: "Muro de Formación · 19 Certificados Oficiales",
    labelEn: "Academy Wall · 19 Official Certificates",
    subEs: "Google Cybersecurity 260h, Python 260h, Google AI...",
    subEn: "Google Cybersecurity 260h, Python 260h, Google AI...",
    accent: "#10B981",
  },
  {
    id: "hs-contact-hub",
    kind: "contact",
    zone: "contact",
    x: 0.0,
    z: 12.7,
    radius: 3.6,
    labelEs: "Oficina de Contacto & CV PDF ATS",
    labelEn: "Contact Office & ATS PDF Resume",
    subEs: "GitHub, LinkedIn, Email y descarga de CV",
    subEn: "GitHub, LinkedIn, Email & printable CV",
    accent: "#7C3AED",
  },
  {
    id: "hs-park-overlook",
    kind: "park-overlook",
    zone: "nature-park",
    x: 47.5,
    z: -6.0,
    radius: 4.2,
    labelEs: "Mirador del Lago · Visión & Arquitectura 3D",
    labelEn: "Lake Overlook · Vision & 3D Architecture",
    subEs: "Resumen del proyecto, Bug Hunt y teletransporte rápido",
    subEn: "Project overview, Bug Hunt & fast-travel",
    accent: "#22C55E",
  },
];

export const BUG_SPAWNS: BugSpawnDef[] = [
  { id: "bug-1", x: -2.8, z: 3.0, patrolRadius: 0.9, speed: 1.5, zone: "plaza-bio" },
  { id: "bug-2", x: 3.2, z: -3.2, patrolRadius: 1.0, speed: 1.7, zone: "plaza-bio" },
  { id: "bug-3", x: -13.0, z: -16.2, patrolRadius: 0.7, speed: 1.3, zone: "plaza-bio" },
  { id: "bug-4", x: -12.6, z: 2.2, patrolRadius: 0.65, speed: 1.5, zone: "experience" },
  { id: "bug-5", x: -13.2, z: 12.6, patrolRadius: 0.9, speed: 1.5, zone: "experience" },
  { id: "bug-6", x: -3.2, z: -12.2, patrolRadius: 0.65, speed: 1.7, zone: "projects-lab" },
  { id: "bug-7", x: 3.4, z: -12.2, patrolRadius: 0.65, speed: 1.7, zone: "projects-lab" },
  { id: "bug-8", x: 13.0, z: -12.8, patrolRadius: 0.75, speed: 1.4, zone: "certifications" },
  { id: "bug-9", x: 12.6, z: 10.8, patrolRadius: 0.9, speed: 1.5, zone: "contact" },
  { id: "bug-10", x: 22.0, z: 0.0, patrolRadius: 0.4, speed: 1.2, zone: "nature-park" },
  { id: "bug-11", x: 37.0, z: 4.5, patrolRadius: 1.4, speed: 1.6, zone: "nature-park" },
  { id: "bug-12", x: 43.2, z: -4.2, patrolRadius: 1.2, speed: 1.5, zone: "nature-park" },
];
