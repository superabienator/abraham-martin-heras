"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  BRIDGE_CENTER_X,
  DOCK_BOUNDS,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RX,
  LAKE_RZ,
  NATURE_BOULDER_COORDS,
  NATURE_LILY_COORDS,
  NATURE_PINE_COORDS,
  NATURE_REED_COORDS,
  WATER_LEVEL,
  getTerrainHeight,
} from "../level/map-grid";
import {
  createParkTerrainTextureSet,
  createStoneMasonryTextureSet,
  createWaterTextureSet,
  fbm2d,
} from "../level/canvas-textures";
import {
  InstancedPrimitives,
  disposePrimitives,
  extractPrimitives,
  mergeStaticPrimitives,
  type InstanceTransform,
  type MeshPrimitive,
} from "./CityWorld";

function getVisualGroundHeight(x: number, z: number): number {
  const dx = (x - LAKE_CENTER_X) / LAKE_RX;
  const dz = (z - LAKE_CENTER_Z) / LAKE_RZ;
  const lakeDist = Math.hypot(dx, dz);

  if (x >= 17.8 && x <= 26.6 && Math.abs(z) <= 2.6) {
    if (lakeDist < 1.1) {
      return -0.95 * (1 - Math.min(1, lakeDist / 1.1));
    }
    return 0.0;
  }
  if (
    x >= DOCK_BOUNDS.minX - 0.5 &&
    x <= DOCK_BOUNDS.maxX + 0.5 &&
    z >= DOCK_BOUNDS.minZ - 0.5 &&
    z <= DOCK_BOUNDS.maxZ + 0.5
  ) {
    return -0.82;
  }

  return getTerrainHeight(x, z);
}

function buildSubdividedLakeGeometry(
  rx: number,
  rz: number,
  rings = 16,
  segs = 44
): THREE.BufferGeometry {
  // Polar elliptical grid: center vertex (0) + rings * segs vertices
  const vertCount = 1 + rings * segs;
  const posArr = new Float32Array(vertCount * 3);
  const normArr = new Float32Array(vertCount * 3);
  const uvArr = new Float32Array(vertCount * 2);
  const colArr = new Float32Array(vertCount * 3);

  const cShallow = new THREE.Color("#67E8F9");
  const cMid = new THREE.Color("#06B6D4");
  const cDeep = new THREE.Color("#0284C7");
  const tmp = new THREE.Color();

  // Center vertex
  posArr[0] = 0;
  posArr[1] = 0;
  posArr[2] = 0;
  normArr[1] = 1;
  uvArr[0] = 0.5;
  uvArr[1] = 0.5;
  colArr[0] = cDeep.r;
  colArr[1] = cDeep.g;
  colArr[2] = cDeep.b;

  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    if (frac < 0.55) {
      tmp.copy(cDeep).lerp(cMid, frac / 0.55);
    } else {
      tmp.copy(cMid).lerp(cShallow, (frac - 0.55) / 0.45);
    }

    for (let s = 0; s < segs; s++) {
      const idx = 1 + (r - 1) * segs + s;
      const theta = (s / segs) * Math.PI * 2;
      const cx = Math.cos(theta) * frac;
      const cz = Math.sin(theta) * frac;

      posArr[idx * 3] = cx * rx;
      posArr[idx * 3 + 1] = 0;
      posArr[idx * 3 + 2] = cz * rz;

      normArr[idx * 3] = 0;
      normArr[idx * 3 + 1] = 1;
      normArr[idx * 3 + 2] = 0;

      uvArr[idx * 2] = cx * 0.5 + 0.5;
      uvArr[idx * 2 + 1] = cz * 0.5 + 0.5;

      colArr[idx * 3] = tmp.r;
      colArr[idx * 3 + 1] = tmp.g;
      colArr[idx * 3 + 2] = tmp.b;
    }
  }

  const indices: number[] = [];
  // Inner fan
  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    indices.push(0, 1 + next, 1 + s);
  }
  // Ring quads
  for (let r = 1; r < rings; r++) {
    const row0 = 1 + (r - 1) * segs;
    const row1 = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      const a = row0 + s;
      const b = row0 + next;
      const c = row1 + s;
      const d = row1 + next;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export function TerrainWorld({
  isMobileLite,
  nightFactor,
  reducedMotion = false,
}: {
  isMobileLite: boolean;
  nightFactor: number;
  reducedMotion?: boolean;
}) {
  const gNature = useGLTF("/models/nature_pack.glb", false, true);
  const gBridge = useGLTF("/models/bridge_arch.glb", false, true);

  const naturePrims = useMemo(() => {
    const map: Record<string, MeshPrimitive[]> = {};
    for (const child of gNature.scene.children) {
      map[child.name] = mergeStaticPrimitives(extractPrimitives(child, false, true));
    }
    return map;
  }, [gNature.scene]);

  useEffect(() => {
    return () => {
      Object.values(naturePrims).forEach(disposePrimitives);
    };
  }, [naturePrims]);

  const bridgePrims = useMemo(
    () => mergeStaticPrimitives(extractPrimitives(gBridge.scene)),
    [gBridge.scene]
  );

  useEffect(() => {
    return () => {
      disposePrimitives(bridgePrims);
    };
  }, [bridgePrims]);

  const bridgeTransforms = useMemo<InstanceTransform[]>(
    () => [{ x: BRIDGE_CENTER_X, y: 0, z: 0, rotY: 0 }],
    []
  );

  const dockTransforms = useMemo<InstanceTransform[]>(
    () => [
      {
        x: (DOCK_BOUNDS.minX + DOCK_BOUNDS.maxX) / 2,
        y: 0,
        z: (DOCK_BOUNDS.minZ + DOCK_BOUNDS.maxZ) / 2,
        rotY: 0,
      },
    ],
    []
  );

  const pineTransforms = useMemo<InstanceTransform[]>(() => {
    const list = isMobileLite
      ? NATURE_PINE_COORDS.filter((_, i) => i % 2 === 0)
      : NATURE_PINE_COORDS;
    return list.map(([x, z, scale], i) => ({
      x,
      y: getVisualGroundHeight(x, z) - 0.08,
      z,
      rotY: i * 0.85,
      scale,
    }));
  }, [isMobileLite]);

  const boulderTransforms = useMemo<InstanceTransform[]>(() => {
    const list = isMobileLite
      ? NATURE_BOULDER_COORDS.filter((_, i) => i % 2 === 0)
      : NATURE_BOULDER_COORDS;
    return list.map(([x, z, rotY, scale]) => ({
      x,
      y: getVisualGroundHeight(x, z) - 0.14,
      z,
      rotY,
      scale,
    }));
  }, [isMobileLite]);

  const reedTransforms = useMemo<InstanceTransform[]>(() => {
    const list = isMobileLite
      ? NATURE_REED_COORDS.filter((_, i) => i % 2 === 0)
      : NATURE_REED_COORDS;
    return list.map(([x, z, rotY]) => ({
      x,
      y: Math.max(WATER_LEVEL - 0.15, getVisualGroundHeight(x, z) - 0.05),
      z,
      rotY,
    }));
  }, [isMobileLite]);

  const lilyTransforms = useMemo<InstanceTransform[]>(() => {
    const list = isMobileLite
      ? NATURE_LILY_COORDS.filter((_, i) => i % 2 === 0)
      : NATURE_LILY_COORDS;
    return list.map(([x, z, rotY]) => ({
      x,
      y: WATER_LEVEL + 0.015,
      z,
      rotY,
    }));
  }, [isMobileLite]);

  const parkTex = useMemo(() => createParkTerrainTextureSet(), []);
  const stoneTex = useMemo(() => createStoneMasonryTextureSet(), []);

  useEffect(() => {
    return () => {
      parkTex.map.dispose();
      parkTex.bumpMap.dispose();
      parkTex.roughnessMap.dispose();
      stoneTex.map.dispose();
      stoneTex.bumpMap.dispose();
    };
  }, [parkTex, stoneTex]);

  // Procedural textured & vertex-colored East Park Terrain with earthy slopes, dirt path & damp shoreline
  const { terrainGeo, terrainMat } = useMemo(() => {
    const width = 44.5; // X: 17.5 .. 62
    const depth = 52; // Z: -26 .. +26
    const segX = isMobileLite ? 32 : 52;
    const segZ = isMobileLite ? 26 : 38;
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(17.5 + width / 2, 0, 0);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = x < 18.0 ? -0.02 : getVisualGroundHeight(x, z);
      pos.setY(i, y);
    }
    // Compute normals BEFORE coloring so hill slopes get natural exposed loam & warm rock
    geo.computeVertexNormals();

    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cMeadowSun = new THREE.Color("#6B9E4D");
    const cMeadowMid = new THREE.Color("#4E8544");
    const cHillLush = new THREE.Color("#3D6E3D");
    const cLoam = new THREE.Color("#9C6B42");
    const cRock = new THREE.Color("#847566");
    const cSand = new THREE.Color("#E2C48A");
    const cDampShore = new THREE.Color("#8B704F");
    const cBed = new THREE.Color("#075985");
    const cPathWarm = new THREE.Color("#BA8654");
    const cPathCenter = new THREE.Color("#9B6A3F");
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const slope = Math.max(0, 1 - Math.max(0, norm.getY(i)));
      const patch = fbm2d(x * 0.14 + 4.2, z * 0.14 + 7.1, 16);

      const lakeDist = Math.hypot(
        (x - LAKE_CENTER_X) / LAKE_RX,
        (z - LAKE_CENTER_Z) / LAKE_RZ
      );

      if (y < WATER_LEVEL - 0.04) {
        tmp.copy(cBed);
      } else if (lakeDist < 1.34 && y < 0.36 && x > 18.0) {
        if (y < 0.03) {
          tmp
            .copy(cDampShore)
            .lerp(cSand, Math.max(0, (y - WATER_LEVEL) / 0.27));
        } else {
          const shoreBlend = Math.max(
            0,
            Math.min(1, (lakeDist - 1.02) / 0.32)
          );
          tmp.copy(cSand).lerp(cMeadowSun, shoreBlend);
        }
      } else {
        // Organic botanical meadow variation
        if (y > 2.2) {
          tmp.copy(cMeadowMid).lerp(cHillLush, Math.min(1, (y - 2.2) / 2.2));
        } else {
          tmp.copy(cMeadowMid).lerp(cMeadowSun, patch);
        }

        // Exposed clay/loam & warm stone on steeper hillsides
        if (slope > 0.075 && x > 26.0) {
          const soilMix = Math.min(0.88, ((slope - 0.075) / 0.22) * 0.85 + patch * 0.15);
          tmp.lerp(cLoam, soilMix);
          if (slope > 0.2) {
            tmp.lerp(cRock, Math.min(0.65, (slope - 0.2) / 0.22));
          }
        }

        // Winding earthy footpath from Arch Bridge to Mirador Overlook
        if (x >= 25.5 && x <= 47.6) {
          const basePathZ =
            x <= 32 ? 0 : -6.0 * Math.min(1, (x - 32) / 15.5);
          const wiggle = Math.sin(x * 0.42) * 0.32 + (patch - 0.5) * 0.45;
          const d = Math.abs(z - (basePathZ + wiggle));
          if (d < 2.1) {
            const centerFactor = Math.max(0, 1 - d / 2.1);
            const dirtTone = tmp.clone().copy(cPathWarm).lerp(cPathCenter, centerFactor * 0.65);
            tmp.lerp(dirtTone, Math.min(0.92, centerFactor * 1.15));
          }
        }
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: parkTex.map,
      bumpMap: parkTex.bumpMap,
      bumpScale: 0.065,
      roughnessMap: parkTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
    });

    return { terrainGeo: geo, terrainMat: mat };
  }, [isMobileLite, parkTex]);

  useEffect(() => {
    return () => {
      terrainGeo.dispose();
      terrainMat.dispose();
    };
  }, [terrainGeo, terrainMat]);

  // Stepping stones along the footpath from Bridge exit to Mirador Overlook (1 instanced draw call)
  const stonesRef = useRef<THREE.InstancedMesh>(null);
  const { stoneGeo, stoneMat, stoneTransforms } = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.42, 0.48, 0.09, 9);
    const m = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.025,
      color: "#E2E8F0",
      roughness: 0.75,
    });
    const list: { x: number; y: number; z: number; rotY: number; sx: number; sz: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const x = 27.2 + i * 1.58;
      const pathZ = x <= 32 ? 0 : -6.0 * Math.min(1, (x - 32) / 15.5);
      const zig = (i % 2 === 0 ? 1 : -1) * 0.34;
      const z = pathZ + zig;
      list.push({
        x,
        y: getTerrainHeight(x, z) + 0.02,
        z,
        rotY: i * 0.7,
        sx: 0.85 + (i % 3) * 0.14,
        sz: 0.68 + ((i + 1) % 3) * 0.12,
      });
    }
    return { stoneGeo: g, stoneMat: m, stoneTransforms: list };
  }, [stoneTex]);

  useEffect(() => {
    return () => {
      stoneGeo.dispose();
      stoneMat.dispose();
    };
  }, [stoneGeo, stoneMat]);

  useEffect(() => {
    const inst = stonesRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    stoneTransforms.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.sx, 1, s.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [stoneTransforms]);

  // Multi-Layer Lake Water (Depth vertex-colored wave grid + NormalMap + Caustic Bed + Shoreline Foam)
  const waterRef = useRef<THREE.Mesh>(null);
  const waterMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const foamRef = useRef<THREE.Mesh>(null);
  const foamMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const { waterGeo, foamGeo, causticBedGeo, waterTex } = useMemo(() => {
    const wGeo = buildSubdividedLakeGeometry(
      LAKE_RX * 1.04,
      LAKE_RZ * 1.03,
      isMobileLite ? 8 : 11,
      isMobileLite ? 24 : 30
    );
    const fGeo = new THREE.RingGeometry(0.92, 1.03, 30);
    fGeo.rotateX(-Math.PI / 2);
    fGeo.scale(LAKE_RX * 1.04, 1, LAKE_RZ * 1.03);

    const cGeo = new THREE.CircleGeometry(1, 24);
    cGeo.rotateX(-Math.PI / 2);
    cGeo.scale(LAKE_RX * 0.9, 1, LAKE_RZ * 0.9);

    const tex = createWaterTextureSet();
    return { waterGeo: wGeo, foamGeo: fGeo, causticBedGeo: cGeo, waterTex: tex };
  }, [isMobileLite]);

  useEffect(() => {
    return () => {
      waterGeo.dispose();
      foamGeo.dispose();
      causticBedGeo.dispose();
      waterTex.normalMap.dispose();
      waterTex.causticMap.dispose();
      waterTex.foamMap.dispose();
    };
  }, [waterGeo, foamGeo, causticBedGeo, waterTex]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();

    if (waterRef.current) {
      waterRef.current.position.y =
        WATER_LEVEL + Math.sin(t * 1.6) * 0.014;
    }

    // Gentle live wave displacement on lake surface vertices (skip if reducedMotion)
    const waterMesh = waterRef.current;
    if (!reducedMotion && !isMobileLite && waterMesh) {
      const pos = waterMesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 1; i < pos.count; i++) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        const wave =
          Math.sin(px * 0.9 + t * 1.9) * 0.012 +
          Math.cos(pz * 0.65 - t * 1.5) * 0.012;
        pos.setY(i, wave);
      }
      pos.needsUpdate = true;
    }

    const mat = waterMatRef.current;
    if (mat) {
      mat.emissiveIntensity = 0.22 + nightFactor * 0.14;
      if (mat.normalMap) {
        mat.normalMap.offset.x = (mat.normalMap.offset.x + dt * 0.032) % 1;
        mat.normalMap.offset.y = (mat.normalMap.offset.y + dt * 0.022) % 1;
      }
      if (mat.emissiveMap) {
        mat.emissiveMap.offset.x = (mat.emissiveMap.offset.x - dt * 0.024 + 1) % 1;
        mat.emissiveMap.offset.y = (mat.emissiveMap.offset.y + dt * 0.018) % 1;
      }
    }

    if (foamRef.current) {
      const pulse = 1 + Math.sin(t * 1.8) * 0.008;
      foamRef.current.scale.set(pulse, 1, pulse);
    }
    if (foamMatRef.current?.map) {
      foamMatRef.current.map.offset.x = (foamMatRef.current.map.offset.x + dt * 0.045) % 1;
    }
  });

  // Stone lakeside curb/quay along west shore (1 instanced draw call for both north & south segments)
  const curbRef = useRef<THREE.InstancedMesh>(null);
  const { curbGeo, curbMat } = useMemo(() => {
    const g = new THREE.BoxGeometry(0.48, 0.65, 13.0);
    const m = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.025,
      color: "#CBD5E1",
      roughness: 0.72,
    });
    return { curbGeo: g, curbMat: m };
  }, [stoneTex]);

  useEffect(() => {
    return () => {
      curbGeo.dispose();
      curbMat.dispose();
    };
  }, [curbGeo, curbMat]);

  useEffect(() => {
    const inst = curbRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    [-8.6, 8.6].forEach((z, idx) => {
      dummy.position.set(17.85, -0.22, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  const overlookY = useMemo(() => getTerrainHeight(47.5, -6.0), []);

  // Instanced Grass Tufts & Earthy Pebbles (2 lightweight instanced draw calls)
  const tuftsRef = useRef<THREE.InstancedMesh>(null);
  const pebblesRef = useRef<THREE.InstancedMesh>(null);

  const {
    tuftGeo,
    tuftMat,
    tuftPlacements,
    pebbleGeo,
    pebbleMat,
    pebblePlacements,
  } = useMemo(() => {
    // 2 crossed upright triangles/planes for stylized meadow tufts (4 tris per tuft)
    const p1 = new THREE.PlaneGeometry(0.32, 0.24);
    p1.translate(0, 0.11, 0);
    const p2 = new THREE.PlaneGeometry(0.32, 0.24);
    p2.rotateY(Math.PI / 2);
    p2.translate(0, 0.11, 0);

    const g1 = p1.toNonIndexed();
    const g2 = p2.toNonIndexed();
    const c1 = g1.attributes.position.count;
    const c2 = g2.attributes.position.count;
    const posArr = new Float32Array((c1 + c2) * 3);
    const normArr = new Float32Array((c1 + c2) * 3);
    posArr.set(g1.attributes.position.array as Float32Array, 0);
    posArr.set(g2.attributes.position.array as Float32Array, c1 * 3);
    normArr.set(g1.attributes.normal.array as Float32Array, 0);
    normArr.set(g2.attributes.normal.array as Float32Array, c1 * 3);
    p1.dispose();
    p2.dispose();
    g1.dispose();
    g2.dispose();

    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    tGeo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
    tGeo.computeBoundingSphere();

    const tMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      roughness: 0.88,
      side: THREE.DoubleSide,
    });

    const tPalette = ["#5C9249", "#6EA052", "#4B7F41", "#78A458"];
    const tList: { x: number; y: number; z: number; rotY: number; scale: number; color: string }[] = [];
    const targetTufts = isMobileLite ? 42 : 84;
    for (let i = 0; i < 160 && tList.length < targetTufts; i++) {
      const h1 = ((Math.sin(i * 12.9898 + 4.1414) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 78.233 + 9.213) * 19341.123) % 1 + 1) % 1;
      const x = 26.8 + h1 * 25.5;
      const z = -16.5 + h2 * 33.0;
      const lakeDist = Math.hypot(
        (x - LAKE_CENTER_X) / LAKE_RX,
        (z - LAKE_CENTER_Z) / LAKE_RZ
      );
      if (lakeDist < 1.18) continue;
      if (Math.hypot(x - 47.5, z + 6.0) < 3.2) continue;
      const y = getVisualGroundHeight(x, z);
      if (y < WATER_LEVEL + 0.14) continue;
      tList.push({
        x,
        y: y - 0.015,
        z,
        rotY: h1 * Math.PI * 2,
        scale: 0.78 + h2 * 0.55,
        color: tPalette[i % tPalette.length],
      });
    }

    const pbGeo = new THREE.IcosahedronGeometry(0.11, 0);
    const pbMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      roughness: 0.86,
    });
    const pbPalette = ["#A89A89", "#8E806F", "#BEB09C", "#7C7062"];
    const pbList: {
      x: number;
      y: number;
      z: number;
      rotY: number;
      sx: number;
      sy: number;
      sz: number;
      color: string;
    }[] = [];
    const targetPebbles = isMobileLite ? 28 : 56;
    for (let i = 0; i < targetPebbles; i++) {
      const isShore = i % 3 === 0;
      let x = 30;
      let z = 0;
      if (isShore) {
        const ang = (i / targetPebbles) * Math.PI * 2;
        const rMult = 1.07 + (i % 4) * 0.05;
        x = LAKE_CENTER_X + Math.cos(ang) * LAKE_RX * rMult;
        z = LAKE_CENTER_Z + Math.sin(ang) * LAKE_RZ * rMult;
        if (x < 18.5 || (Math.abs(z) < 2.6 && x < 26.5)) continue;
      } else {
        const u = (i * 0.6180339) % 1;
        x = 26.5 + u * 20.5;
        const pathZ = x <= 32 ? 0 : -6.0 * Math.min(1, (x - 32) / 15.5);
        const side = i % 2 === 0 ? 1 : -1;
        z = pathZ + side * (1.1 + (i % 5) * 0.24);
      }
      const y = getVisualGroundHeight(x, z);
      pbList.push({
        x,
        y: y - 0.01,
        z,
        rotY: i * 1.1,
        sx: 0.9 + (i % 3) * 0.35,
        sy: 0.45 + (i % 2) * 0.18,
        sz: 0.78 + ((i + 1) % 3) * 0.28,
        color: pbPalette[i % pbPalette.length],
      });
    }

    return {
      tuftGeo: tGeo,
      tuftMat: tMat,
      tuftPlacements: tList,
      pebbleGeo: pbGeo,
      pebbleMat: pbMat,
      pebblePlacements: pbList,
    };
  }, [isMobileLite]);

  useEffect(() => {
    return () => {
      tuftGeo.dispose();
      tuftMat.dispose();
      pebbleGeo.dispose();
      pebbleMat.dispose();
    };
  }, [tuftGeo, tuftMat, pebbleGeo, pebbleMat]);

  useEffect(() => {
    const tInst = tuftsRef.current;
    if (tInst) {
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      tuftPlacements.forEach((t, idx) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        tInst.setMatrixAt(idx, dummy.matrix);
        tInst.setColorAt(idx, col.set(t.color));
      });
      tInst.instanceMatrix.needsUpdate = true;
      if (tInst.instanceColor) tInst.instanceColor.needsUpdate = true;
      tInst.computeBoundingSphere();
    }

    const pInst = pebblesRef.current;
    if (pInst) {
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      pebblePlacements.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        pInst.setMatrixAt(idx, dummy.matrix);
        pInst.setColorAt(idx, col.set(p.color));
      });
      pInst.instanceMatrix.needsUpdate = true;
      if (pInst.instanceColor) pInst.instanceColor.needsUpdate = true;
      pInst.computeBoundingSphere();
    }
  }, [tuftPlacements, pebblePlacements]);

  return (
    <>
      <mesh geometry={terrainGeo} material={terrainMat} receiveShadow />

      {/* Instanced Botanical Grass Tufts & Earthy Trail/Shore Pebbles */}
      {tuftPlacements.length > 0 && (
        <instancedMesh
          ref={tuftsRef}
          args={[tuftGeo, tuftMat, tuftPlacements.length]}
        />
      )}
      {pebblePlacements.length > 0 && (
        <instancedMesh
          ref={pebblesRef}
          args={[pebbleGeo, pebbleMat, pebblePlacements.length]}
        />
      )}

      {/* Instanced Stepping Stones along Park Footpath */}
      <instancedMesh
        ref={stonesRef}
        args={[stoneGeo, stoneMat, stoneTransforms.length]}
        receiveShadow
      />

      {/* West Lakefront Stone Quay Curb (1 instanced draw call) */}
      <instancedMesh
        ref={curbRef}
        args={[curbGeo, curbMat, 2]}
        castShadow={!isMobileLite}
        receiveShadow
      />

      {/* Submerged Lakebed Caustics Layer */}
      <mesh
        geometry={causticBedGeo}
        position={[LAKE_CENTER_X, WATER_LEVEL - 0.34, LAKE_CENTER_Z]}
      >
        <meshBasicMaterial
          map={waterTex.causticMap}
          color="#38BDF8"
          transparent
          opacity={0.34}
          depthWrite={false}
        />
      </mesh>

      {/* Main Animated Lake Surface */}
      <mesh
        ref={waterRef}
        geometry={waterGeo}
        position={[LAKE_CENTER_X, WATER_LEVEL, LAKE_CENTER_Z]}
        receiveShadow
      >
        <meshPhysicalMaterial
          ref={waterMatRef}
          vertexColors
          color="#FFFFFF"
          emissive="#38BDF8"
          emissiveMap={waterTex.causticMap}
          emissiveIntensity={0.22}
          roughness={0.12}
          metalness={0.04}
          clearcoat={0.92}
          clearcoatRoughness={0.07}
          ior={1.333}
          normalMap={waterTex.normalMap}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          transparent
          opacity={0.86}
        />
      </mesh>

      {/* Animated Shoreline Foam Ring */}
      <mesh
        ref={foamRef}
        geometry={foamGeo}
        position={[LAKE_CENTER_X, WATER_LEVEL + 0.015, LAKE_CENTER_Z]}
      >
        <meshBasicMaterial
          ref={foamMatRef}
          map={waterTex.foamMap}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </mesh>

      {/* Deeply embedded Overlook stone plinth on Mirador Hill (1 draw call, zero overhang) */}
      <mesh position={[47.5, overlookY - 0.5, -6.0]} receiveShadow>
        <cylinderGeometry args={[2.12, 2.75, 1.38, 16]} />
        <meshStandardMaterial
          map={stoneTex.map}
          bumpMap={stoneTex.bumpMap}
          bumpScale={0.03}
          color="#CBD5E1"
          roughness={0.68}
        />
      </mesh>

      {/* Arch Bridge */}
      <InstancedPrimitives
        primitives={bridgePrims}
        transforms={bridgeTransforms}
        castShadow={!isMobileLite}
        receiveShadow
      />

      {/* Wooden Dock */}
      {naturePrims.Nature_WoodenDock && (
        <InstancedPrimitives
          primitives={naturePrims.Nature_WoodenDock}
          transforms={dockTransforms}
          castShadow={!isMobileLite}
          receiveShadow
        />
      )}

      {/* Instanced Nature Assets */}
      {naturePrims.Nature_PineTree && (
        <InstancedPrimitives
          primitives={naturePrims.Nature_PineTree}
          transforms={pineTransforms}
          castShadow={!isMobileLite}
        />
      )}
      {naturePrims.Nature_Boulder && (
        <InstancedPrimitives
          primitives={naturePrims.Nature_Boulder}
          transforms={boulderTransforms}
          castShadow={!isMobileLite}
          receiveShadow
        />
      )}
      {naturePrims.Nature_Reeds && (
        <InstancedPrimitives
          primitives={naturePrims.Nature_Reeds}
          transforms={reedTransforms}
        />
      )}
      {naturePrims.Nature_LilyPad && (
        <InstancedPrimitives
          primitives={naturePrims.Nature_LilyPad}
          transforms={lilyTransforms}
        />
      )}
    </>
  );
}
