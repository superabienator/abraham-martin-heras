export type ZoneId =
  | "plaza-bio"
  | "experience"
  | "projects-lab"
  | "certifications"
  | "contact"
  | "nature-park";

export type HotspotKind =
  | "avatar-bio"
  | "barista"
  | "timeline"
  | "app-cleaner"
  | "app-pipeline"
  | "app-chat"
  | "bento"
  | "certifications"
  | "pau-podium"
  | "contact"
  | "park-overlook";

export type FaceState = "idle" | "left" | "right" | "interact";

export type WallKind =
  | "wall_straight"
  | "wall_window_shop"
  | "wall_window_modern"
  | "wall_glass_curtain"
  | "doorframe_arch";

export type WallStyle = "brick" | "plaster";

export interface WallSegment {
  x: number;
  z: number;
  kind: WallKind;
  rotY: number;
  zone: ZoneId;
  paintColor: string;
  wallStyle: WallStyle;
}

export interface CornerPillar {
  x: number;
  z: number;
  paintColor: string;
  wallStyle: WallStyle;
}

export interface BuildingRoof {
  x: number;
  z: number;
  width: number;
  depth: number;
  color: string;
  trimColor: string;
}

export interface WallCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface ZoneTeleport {
  id: ZoneId;
  x: number;
  z: number;
  yaw: number;
  color: string;
  labelEs: string;
  labelEn: string;
  shortEs: string;
  shortEn: string;
}

export interface HotspotDef {
  id: string;
  kind: HotspotKind;
  zone: ZoneId;
  x: number;
  z: number;
  radius: number;
  labelEs: string;
  labelEn: string;
  subEs: string;
  subEn: string;
  accent: string;
  entryIndex?: number;
}

export interface PropPlacement {
  model: "urban" | "vehicle" | "nature" | "exhibit";
  nodeName: string;
  x: number;
  y?: number;
  z: number;
  rotY?: number;
  scale?: number;
}

export interface DecorPlacement {
  nodeName:
    | "Decor_WallLantern"
    | "Decor_WallClock"
    | "Decor_ShopSign"
    | "Decor_WindowFlowers"
    | "Decor_WallIvy"
    | "Decor_RoofAC"
    | "Decor_Chimney"
    | "Decor_Skylight"
    | "Decor_HedgeFence";
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale?: number;
}

export interface BugSpawnDef {
  id: string;
  x: number;
  z: number;
  patrolRadius: number;
  speed: number;
  zone: ZoneId;
}

export interface PlayerTelemetry {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  bobPhase: number;
  drawCalls: number;
  triangles: number;
}

export type WorldObjectActionKind =
  | "scooter"
  | "mailbox"
  | "clock"
  | "lamp"
  | "cat";

export interface InteractiveWorldObjectDef {
  id: string;
  kind: WorldObjectActionKind;
  x: number;
  z: number;
  radius: number;
  labelEs: string;
  labelEn: string;
}
