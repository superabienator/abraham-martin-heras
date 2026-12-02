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

  // Procedural textured & vertex-colored East Park Terrain with organic elliptical sand shoreline
  const { terrainGeo, terrainMat } = useMemo(() => {
    const width = 44.5; // X: 17.5 .. 62
    const depth = 52; // Z: -26 .. +26
    const segX = isMobileLite ? 32 : 42;
    const segZ = isMobileLite ? 26 : 32;
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(17.5 + width / 2, 0, 0);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cMeadow = new THREE.Color("#4ADE80");
    const cHill = new THREE.Color("#22C55E");
    const cPeak = new THREE.Color("#15803D");
    const cSand = new THREE.Color("#F3D89B");
    const cDampShore = new THREE.Color("#C7B284");
    const cBed = new THREE.Color("#0369A1");
    const cPath = new THREE.Color("#E2DDD3");
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = x < 18.0 ? -0.02 : getVisualGroundHeight(x, z);
      pos.setY(i, y);

      const lakeDist = Math.hypot(
        (x - LAKE_CENTER_X) / LAKE_RX,
        (z - LAKE_CENTER_Z) / LAKE_RZ
      );

      if (y < WATER_LEVEL - 0.04) {
        tmp.copy(cBed);
      } else if (lakeDist < 1.32 && y < 0.35 && x > 18.0) {
        if (y < 0.02) {
          tmp.copy(cDampShore).lerp(cSand, Math.max(0, (y - WATER_LEVEL) / 0.26));
        } else {
          const shoreBlend = Math.max(
            0,
            Math.min(1, (lakeDist - 1.02) / 0.3)
          );
          tmp.copy(cSand).lerp(cMeadow, shoreBlend);
        }
      } else {
        if (y > 2.2) {
          tmp.copy(cHill).lerp(cPeak, Math.min(1, (y - 2.2) / 2.2));
        } else {
          tmp.copy(cMeadow).lerp(cHill, Math.min(1, Math.max(0, y / 2.2)));
        }
        if (x >= 25.5 && x <= 48.0) {
          const pathTargetZ = x <= 32 ? 0 : -6.0 * Math.min(1, (x - 32) / 15.5);
          const d = Math.abs(z - pathTargetZ);
          if (d < 2.0) {
            const blend = Math.max(0, 1 - d / 2.0) * 0.78;
            tmp.lerp(cPath, blend);
          }
        }
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: parkTex.map,
      bumpMap: parkTex.bumpMap,
      bumpScale: 0.04,
      roughnessMap: parkTex.roughnessMap,
      roughness: 0.88,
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

  return (
    <>
      <mesh geometry={terrainGeo} material={terrainMat} receiveShadow />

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
