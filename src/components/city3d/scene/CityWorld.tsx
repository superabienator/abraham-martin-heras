"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { CVData } from "@/data/cv-data";
import {
  CITY_HOTSPOTS,
  LEVEL_GEOMETRY,
  NATURE_BOULDER_COORDS,
  NATURE_PINE_COORDS,
  URBAN_PROPS,
  WALL_DECORS,
  WALL_HEIGHT,
  getTerrainHeight,
} from "../level/map-grid";
import {
  createBrickTextureSet,
  createCertAtlasTexture,
  createContactShadowTexture,
  createInteriorFloorTextureSet,
  createKioskAtlasTexture,
  createPlasterTextureSet,
  createPlazaPaverTextureSet,
  createTotemCanvasTexture,
} from "../level/canvas-textures";
import type { HotspotDef, WallKind } from "../level/types";
import { TerrainWorld } from "./TerrainWorld";
import { LivingWorld, type AnimalKind } from "./LivingWorld";
import { BugHuntSystem, type FireBoltRequest } from "./BugHuntSystem";
import { SkyAndAtmosphere, computeNightFactor } from "./SkyAndAtmosphere";
import { DiegeticSignage } from "./DiegeticSignage";

export type UrbanObjectKind = "scooter" | "mailbox" | "clock" | "lamp";

const MODEL_PATHS = [
  "/models/wall_straight.glb",
  "/models/wall_corner.glb",
  "/models/wall_window_shop.glb",
  "/models/wall_window_modern.glb",
  "/models/wall_glass_curtain.glb",
  "/models/doorframe_arch.glb",
  "/models/hero_avatar.glb",
  "/models/npc_barista.glb",
  "/models/cafe_counter.glb",
  "/models/lounge_bar.glb",
  "/models/desk_terminal.glb",
  "/models/kiosk_totem.glb",
  "/models/cert_frame.glb",
  "/models/academy_podium.glb",
  "/models/prop_urban_pack.glb",
  "/models/prop_vehicles_pack.glb",
  "/models/animals_pack.glb",
  "/models/nature_pack.glb",
  "/models/bug_enemy.glb",
  "/models/bridge_arch.glb",
  "/models/wall_decor_pack.glb",
] as const;

for (const p of MODEL_PATHS) {
  useGLTF.preload(p, false, true);
}

export interface MeshPrimitive {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  materialName: string;
  matrix: THREE.Matrix4;
  ownsGeometry?: boolean;
}

function tuneMaterial(mat: THREE.Material, resetBaseWhite = false): THREE.Material {
  if (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial
  ) {
    if (resetBaseWhite) {
      mat.color.set("#FFFFFF");
    }
    if (mat.name.includes("ABS_GLASS")) {
      mat.transparent = true;
      mat.opacity = 0.36;
      mat.depthWrite = false;
      mat.roughness = 0.06;
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.05;
      }
    }
    if (mat instanceof THREE.MeshPhysicalMaterial && mat.clearcoat > 0) {
      mat.clearcoat = Math.max(mat.clearcoat, 0.3);
    }
  }
  return mat;
}

function addBoxProjectedUVs(srcGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = srcGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvArr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny >= nx && ny >= nz) {
      uvArr[i * 2] = x * 0.5;
      uvArr[i * 2 + 1] = z * 0.5;
    } else if (nx >= nz) {
      uvArr[i * 2] = z * 0.5;
      uvArr[i * 2 + 1] = y * 0.5;
    } else {
      uvArr[i * 2] = x * 0.5;
      uvArr[i * 2 + 1] = y * 0.5;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  return geo;
}

export function extractPrimitives(
  root: THREE.Object3D,
  resetBaseWhiteOrMatch: boolean | string = false,
  includeRootMatrix = false
): MeshPrimitive[] {
  if (includeRootMatrix && root.parent) {
    root.parent.updateMatrixWorld(true);
  } else {
    root.updateMatrixWorld(true);
  }
  const refInv =
    includeRootMatrix && root.parent
      ? new THREE.Matrix4().copy(root.parent.matrixWorld).invert()
      : new THREE.Matrix4().copy(root.matrixWorld).invert();
  const list: MeshPrimitive[] = [];

  root.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const localMat = new THREE.Matrix4().multiplyMatrices(
        refInv,
        child.matrixWorld
      );
      const rawMat = Array.isArray(child.material)
        ? child.material[0]
        : child.material;
      const matName = rawMat.name || "";
      const shouldResetWhite =
        resetBaseWhiteOrMatch === true ||
        (typeof resetBaseWhiteOrMatch === "string" &&
          matName.includes(resetBaseWhiteOrMatch));
      const mat = tuneMaterial(rawMat.clone(), shouldResetWhite);
      if (child.geometry.attributes.color) {
        mat.vertexColors = true;
      }
      const needsUv = !child.geometry.attributes.uv;
      const geometry = needsUv ? addBoxProjectedUVs(child.geometry) : child.geometry;
      list.push({
        geometry,
        material: mat,
        materialName: matName,
        matrix: localMat,
        ownsGeometry: needsUv,
      });
    }
  });
  return list;
}

export function disposePrimitives(prims: MeshPrimitive[]) {
  for (const p of prims) {
    if (p.ownsGeometry) p.geometry.dispose();
    p.material.dispose();
  }
}

export function mergeStaticPrimitives(
  prims: MeshPrimitive[],
  keepMaterialMatches: string[] = []
): MeshPrimitive[] {
  const kept: MeshPrimitive[] = [];
  const toMerge: MeshPrimitive[] = [];
  for (const p of prims) {
    const std = p.material as THREE.MeshStandardMaterial;
    const hasEmissive =
      std instanceof THREE.MeshStandardMaterial &&
      std.emissiveIntensity > 0.05 &&
      std.emissive.getHex() !== 0;
    const isKeepMatch = keepMaterialMatches.some((k) => p.materialName.includes(k));
    if (
      p.material.transparent ||
      p.materialName.includes("ABS_GLASS") ||
      p.materialName.includes("GLOW") ||
      p.materialName.includes("Canvas") ||
      Boolean(std.map) ||
      hasEmissive ||
      isKeepMatch
    ) {
      kept.push(p);
    } else {
      toMerge.push(p);
    }
  }
  if (toMerge.length <= 1) {
    return prims;
  }

  let totalVerts = 0;
  let missingNormals = false;

  for (const p of toMerge) {
    const idxAttr = p.geometry.index;
    const posAttr = p.geometry.attributes.position;
    if (!p.geometry.attributes.normal) missingNormals = true;
    totalVerts += idxAttr ? idxAttr.count : posAttr.count;
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const colArr = new Float32Array(totalVerts * 3);
  const tmpCol = new THREE.Color();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const normMat = new THREE.Matrix3();

  let offset = 0;
  for (const p of toMerge) {
    const posAttr = p.geometry.attributes.position;
    const normAttr = p.geometry.attributes.normal;
    const vCol = p.geometry.attributes.color;
    const indexAttr = p.geometry.index;
    const count = indexAttr ? indexAttr.count : posAttr.count;
    const matCol =
      p.material instanceof THREE.MeshStandardMaterial
        ? p.material.color
        : new THREE.Color("#FFFFFF");
    normMat.getNormalMatrix(p.matrix);

    for (let i = 0; i < count; i++) {
      const vi = indexAttr ? indexAttr.getX(i) : i;
      const idx = (offset + i) * 3;
      v.fromBufferAttribute(posAttr, vi).applyMatrix4(p.matrix);
      posArr[idx] = v.x;
      posArr[idx + 1] = v.y;
      posArr[idx + 2] = v.z;

      if (normAttr) {
        n.fromBufferAttribute(normAttr, vi).applyMatrix3(normMat).normalize();
        normArr[idx] = n.x;
        normArr[idx + 1] = n.y;
        normArr[idx + 2] = n.z;
      } else {
        normArr[idx] = 0;
        normArr[idx + 1] = 1;
        normArr[idx + 2] = 0;
      }

      if (vCol) {
        tmpCol.fromBufferAttribute(vCol, vi);
        colArr[idx] = tmpCol.r * matCol.r;
        colArr[idx + 1] = tmpCol.g * matCol.g;
        colArr[idx + 2] = tmpCol.b * matCol.b;
      } else {
        colArr[idx] = matCol.r;
        colArr[idx + 1] = matCol.g;
        colArr[idx + 2] = matCol.b;
      }
    }
    offset += count;
    if (p.ownsGeometry) p.geometry.dispose();
    p.material.dispose();
  }

  const mergedGeo = new THREE.BufferGeometry();
  mergedGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  mergedGeo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
  mergedGeo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  if (missingNormals) mergedGeo.computeVertexNormals();
  mergedGeo.computeBoundingSphere();

  const mergedMat = new THREE.MeshStandardMaterial({
    color: "#FFFFFF",
    vertexColors: true,
    roughness: 0.28,
    metalness: 0.05,
  });

  kept.push({
    geometry: mergedGeo,
    material: mergedMat,
    materialName: "MERGED_OPAQUE_STATIC",
    matrix: new THREE.Matrix4(),
    ownsGeometry: true,
  });
  return kept;
}

export interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale?: number;
  color?: THREE.Color;
}

export function InstancedPrimitives({
  primitives,
  transforms,
  tintMaterialMatch,
  glowMatch,
  glowIntensity,
  lampGlassMatch,
  lampGlassGlow,
  castShadow = false,
  receiveShadow = false,
  onClickInstance,
}: {
  primitives: MeshPrimitive[];
  transforms: InstanceTransform[];
  tintMaterialMatch?: string;
  glowMatch?: string;
  glowIntensity?: number;
  lampGlassMatch?: string;
  lampGlassGlow?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  onClickInstance?: (instanceId: number) => void;
}) {
  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const finalMat = new THREE.Matrix4();

    primitives.forEach((prim, pIdx) => {
      const inst = meshRefs.current[pIdx];
      if (!inst) return;
      const allowTint =
        !tintMaterialMatch || prim.materialName.includes(tintMaterialMatch);
      transforms.forEach((tr, i) => {
        dummy.position.set(tr.x, tr.y, tr.z);
        dummy.rotation.set(0, tr.rotY, 0);
        const s = tr.scale ?? 1;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        finalMat.multiplyMatrices(dummy.matrix, prim.matrix);
        inst.setMatrixAt(i, finalMat);
        if (allowTint && tr.color && inst.setColorAt) {
          inst.setColorAt(i, tr.color);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      if (allowTint && inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingBox();
      inst.computeBoundingSphere();
    });
  }, [primitives, transforms, tintMaterialMatch]);

  if (transforms.length === 0 || primitives.length === 0) return null;

  return (
    <>
      {primitives.map((prim, idx) => {
        const isGlow = Boolean(glowMatch && prim.materialName.includes(glowMatch));
        const isLampGlass = Boolean(
          lampGlassMatch && prim.materialName.includes(lampGlassMatch)
        );
        const lit = Boolean(lampGlassGlow && lampGlassGlow > 0);
        const useCustomMat = isGlow || isLampGlass;
        return (
          <instancedMesh
            key={idx}
            ref={(el) => {
              meshRefs.current[idx] = el;
            }}
            args={[prim.geometry, useCustomMat ? undefined : prim.material, transforms.length]}
            castShadow={castShadow && !prim.material.transparent && !isLampGlass}
            receiveShadow={receiveShadow && !prim.material.transparent && !isLampGlass}
            frustumCulled
            onClick={
              onClickInstance
                ? (e) => {
                    e.stopPropagation();
                    if (typeof e.instanceId === "number") {
                      onClickInstance(e.instanceId);
                    }
                  }
                : undefined
            }
          >
            {isGlow ? (
              <meshStandardMaterial
                color="#FEF08A"
                emissive="#FDE047"
                emissiveIntensity={glowIntensity ?? 0.25}
                roughness={0.18}
                metalness={0}
                toneMapped={false}
              />
            ) : isLampGlass ? (
              <meshStandardMaterial
                color={lit ? "#FEF08A" : "#22D3EE"}
                emissive={lit ? "#FDE047" : "#000000"}
                emissiveIntensity={lit ? (lampGlassGlow ?? 0) * 0.75 : 0}
                roughness={lit ? 0.12 : 0.08}
                transparent
                opacity={lit ? 0.82 : 0.42}
                depthWrite={lit}
                toneMapped={!lit}
              />
            ) : null}
          </instancedMesh>
        );
      })}
    </>
  );
}

function InstancedFloorTiles({
  outdoorTransforms,
  indoorTransforms,
}: {
  outdoorTransforms: InstanceTransform[];
  indoorTransforms: InstanceTransform[];
}) {
  const outRef = useRef<THREE.InstancedMesh>(null);
  const inRef = useRef<THREE.InstancedMesh>(null);
  const { geo, outMat, inMat, texSet } = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.995, 1.995);
    g.rotateX(-Math.PI / 2);
    const plaza = createPlazaPaverTextureSet();
    const interior = createInteriorFloorTextureSet();
    const oMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      map: plaza.map,
      bumpMap: plaza.bumpMap,
      bumpScale: 0.016,
      roughnessMap: plaza.roughnessMap,
      roughness: 0.68,
      metalness: 0.02,
    });
    const iMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      map: interior.map,
      bumpMap: interior.bumpMap,
      bumpScale: 0.014,
      roughness: 0.42,
      metalness: 0.04,
    });
    return { geo: g, outMat: oMat, inMat: iMat, texSet: { plaza, interior } };
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
      outMat.dispose();
      inMat.dispose();
      texSet.plaza.map.dispose();
      texSet.plaza.bumpMap.dispose();
      texSet.plaza.roughnessMap.dispose();
      texSet.interior.map.dispose();
      texSet.interior.bumpMap.dispose();
    };
  }, [geo, outMat, inMat, texSet]);

  useEffect(() => {
    const apply = (inst: THREE.InstancedMesh | null, list: InstanceTransform[]) => {
      if (!inst) return;
      const dummy = new THREE.Object3D();
      list.forEach((tr, i) => {
        dummy.position.set(tr.x, 0.005, tr.z);
        dummy.rotation.set(0, tr.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        if (tr.color && inst.setColorAt) inst.setColorAt(i, tr.color);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
    };
    apply(outRef.current, outdoorTransforms);
    apply(inRef.current, indoorTransforms);
  }, [outdoorTransforms, indoorTransforms]);

  return (
    <>
      <instancedMesh
        ref={outRef}
        args={[geo, outMat, outdoorTransforms.length]}
        receiveShadow
      />
      <instancedMesh
        ref={inRef}
        args={[geo, inMat, indoorTransforms.length]}
        receiveShadow
      />
    </>
  );
}

function MergedAtlasScreensMesh({
  prim,
  atlas,
  spots,
  emissiveIntensity = 0,
  onClickSpot,
}: {
  prim: MeshPrimitive;
  atlas: { texture: THREE.CanvasTexture; cols: number; rows: number };
  spots: { pos: [number, number, number]; rotY: number }[];
  emissiveIntensity?: number;
  onClickSpot: (idx: number) => void;
}) {
  const { geometry, material } = useMemo(() => {
    const template = prim.geometry.index
      ? prim.geometry.toNonIndexed()
      : prim.geometry.clone();
    if (!template.attributes.normal) template.computeVertexNormals();
    const tPos = template.attributes.position;
    const tNorm = template.attributes.normal;
    const tUv = template.attributes.uv;
    const vCount = tPos.count;
    const total = vCount * spots.length;

    const posArr = new Float32Array(total * 3);
    const normArr = new Float32Array(total * 3);
    const uvArr = new Float32Array(total * 2);

    const spotObj = new THREE.Object3D();
    const worldMat = new THREE.Matrix4();
    const normMat = new THREE.Matrix3();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    spots.forEach((spot, idx) => {
      spotObj.position.set(spot.pos[0], spot.pos[1], spot.pos[2]);
      spotObj.rotation.set(0, spot.rotY, 0);
      spotObj.scale.set(1, 1, 1);
      spotObj.updateMatrix();
      worldMat.multiplyMatrices(spotObj.matrix, prim.matrix);
      normMat.getNormalMatrix(worldMat);

      const col = idx % atlas.cols;
      const row = Math.floor(idx / atlas.cols);
      const base = idx * vCount;

      for (let i = 0; i < vCount; i++) {
        v.fromBufferAttribute(tPos, i).applyMatrix4(worldMat);
        n.fromBufferAttribute(tNorm, i).applyMatrix3(normMat).normalize();
        const pIdx = (base + i) * 3;
        posArr[pIdx] = v.x;
        posArr[pIdx + 1] = v.y;
        posArr[pIdx + 2] = v.z;
        normArr[pIdx] = n.x;
        normArr[pIdx + 1] = n.y;
        normArr[pIdx + 2] = n.z;

        const uIdx = (base + i) * 2;
        const u = tUv ? tUv.getX(i) : 0;
        const vv = tUv ? tUv.getY(i) : 0;
        uvArr[uIdx] = (col + u) / atlas.cols;
        uvArr[uIdx + 1] = (row + vv) / atlas.rows;
      }
    });

    template.dispose();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
    geo.computeBoundingSphere();

    const mat = prim.material.clone() as THREE.MeshStandardMaterial;
    mat.map = atlas.texture;
    mat.color.set("#ffffff");
    if (emissiveIntensity > 0) {
      mat.emissive.set("#ffffff");
      mat.emissiveMap = atlas.texture;
      mat.emissiveIntensity = emissiveIntensity;
    }
    mat.needsUpdate = true;

    return { geometry: geo, material: mat };
  }, [prim.geometry, prim.material, prim.matrix, atlas, spots, emissiveIntensity]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  if (spots.length === 0) return null;

  return (
    <mesh
      geometry={geometry}
      material={material}
      onClick={(e) => {
        e.stopPropagation();
        let bestIdx = 0;
        let bestD = Infinity;
        spots.forEach((s, idx) => {
          const d = (e.point.x - s.pos[0]) ** 2 + (e.point.z - s.pos[2]) ** 2;
          if (d < bestD) {
            bestD = d;
            bestIdx = idx;
          }
        });
        onClickSpot(bestIdx);
      }}
    />
  );
}

function MergedStaticModel({
  scene,
  position,
  rotationY = 0,
  scale = 1,
  screenTexture,
  castShadow = false,
  onClick,
}: {
  scene: THREE.Object3D;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  screenTexture?: THREE.CanvasTexture | null;
  castShadow?: boolean;
  onClick?: () => void;
}) {
  const { prims, decomposed } = useMemo(() => {
    const raw = extractPrimitives(scene);
    const merged = mergeStaticPrimitives(raw, ["Screen_Canvas"]);
    const parts = merged.map((p) => {
      let mat = p.material;
      if (screenTexture && p.materialName.includes("Screen_Canvas")) {
        const m = p.material.clone() as THREE.MeshStandardMaterial;
        m.map = screenTexture;
        m.color.set("#ffffff");
        m.emissive.set("#ffffff");
        m.emissiveMap = screenTexture;
        m.emissiveIntensity = 0.25;
        m.needsUpdate = true;
        p.material.dispose();
        mat = m;
      }
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      p.matrix.decompose(pos, quat, scl);
      return {
        ...p,
        material: mat,
        pos: [pos.x, pos.y, pos.z] as [number, number, number],
        quat,
        scl: [scl.x, scl.y, scl.z] as [number, number, number],
      };
    });
    return { prims: parts, decomposed: parts };
  }, [scene, screenTexture]);

  useEffect(() => {
    return () => {
      disposePrimitives(prims);
    };
  }, [prims]);

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
    >
      {decomposed.map((p, idx) => (
        <mesh
          key={idx}
          geometry={p.geometry}
          material={p.material}
          position={p.pos}
          quaternion={p.quat}
          scale={p.scl}
          castShadow={castShadow && !p.material.transparent}
          receiveShadow={!p.material.transparent}
        />
      ))}
    </group>
  );
}

function InstancedRoofs({
  roofs,
  castShadow,
}: {
  roofs: typeof LEVEL_GEOMETRY.roofs;
  castShadow: boolean;
}) {
  const instRef = useRef<THREE.InstancedMesh>(null);
  const { geo, mat, count } = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.28 });
    return { geo: g, mat: m, count: roofs.length * 2 };
  }, [roofs.length]);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    roofs.forEach((roof, i) => {
      dummy.position.set(roof.x, WALL_HEIGHT + 0.14, roof.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(roof.width, 0.24, roof.depth);
      dummy.updateMatrix();
      inst.setMatrixAt(i * 2, dummy.matrix);
      inst.setColorAt(i * 2, color.set(roof.color));

      dummy.position.set(roof.x, WALL_HEIGHT + 0.01, roof.z);
      dummy.scale.set(roof.width + 0.18, 0.1, roof.depth + 0.18);
      dummy.updateMatrix();
      inst.setMatrixAt(i * 2 + 1, dummy.matrix);
      inst.setColorAt(i * 2 + 1, color.set(roof.trimColor));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
  }, [roofs]);

  return (
    <instancedMesh
      ref={instRef}
      args={[geo, mat, count]}
      castShadow={castShadow}
      receiveShadow
      frustumCulled
    />
  );
}

function InstancedContactShadows({ isMobileLite }: { isMobileLite: boolean }) {
  const instRef = useRef<THREE.InstancedMesh>(null);

  const spots = useMemo(() => {
    const list: { x: number; y: number; z: number; r: number }[] = [
      { x: 0, y: 0.015, z: -1.4, r: 0.85 },        // Abraham avatar
      { x: -13.6, y: 0.015, z: -13.2, r: 0.85 }, // Barista
      // Diegetic signposts, lecterns & park arch pillars
      { x: 2.6, y: 0.015, z: 4.2, r: 0.55 },
      { x: 14.2, y: 0.015, z: -2.6, r: 0.55 },
      { x: 27.5, y: getTerrainHeight(27.5, -2.4) + 0.03, z: -2.4, r: 0.55 },
      { x: -8.5, y: 0.015, z: -8.5, r: 0.55 },
      { x: 17.6, y: 0.015, z: -2.35, r: 0.65 },
      { x: 17.6, y: 0.015, z: 2.35, r: 0.65 },
      { x: 1.45, y: 0.015, z: -0.95, r: 0.6 },
      { x: -11.4, y: 0.015, z: -13.6, r: 0.6 },
      { x: 16.2, y: 0.015, z: -7.2, r: 0.6 },
    ];
    for (const p of URBAN_PROPS) {
      if (p.nodeName === "Prop_ParkTree") list.push({ x: p.x, y: 0.015, z: p.z, r: 1.7 });
      else if (p.nodeName === "Prop_BistroTable") list.push({ x: p.x, y: 0.015, z: p.z, r: 1.0 });
      else if (p.nodeName === "Prop_ParkBench") list.push({ x: p.x, y: 0.015, z: p.z, r: 1.1 });
      else if (p.nodeName === "Prop_CityScooter") list.push({ x: p.x, y: 0.015, z: p.z, r: 1.0 });
    }
    const pines = isMobileLite
      ? NATURE_PINE_COORDS.filter((_, i) => i % 2 === 0)
      : NATURE_PINE_COORDS;
    for (const [px, pz, s] of pines) {
      list.push({ x: px, y: getTerrainHeight(px, pz) + 0.03, z: pz, r: 1.55 * s });
    }
    const boulders = isMobileLite
      ? NATURE_BOULDER_COORDS.filter((_, i) => i % 2 === 0)
      : NATURE_BOULDER_COORDS;
    for (const [bx, bz, , s] of boulders) {
      list.push({ x: bx, y: getTerrainHeight(bx, bz) + 0.03, z: bz, r: 1.1 * s });
    }
    return list;
  }, [isMobileLite]);

  const { geo, mat, tex } = useMemo(() => {
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    const t = createContactShadowTexture();
    const m = new THREE.MeshBasicMaterial({
      map: t,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    return { geo: g, mat: m, tex: t };
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    };
  }, [geo, mat, tex]);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    spots.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s.r, 1, s.r);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [spots]);

  return (
    <instancedMesh
      ref={instRef}
      args={[geo, mat, spots.length]}
      frustumCulled={false}
    />
  );
}

function FacadeClockHands({
  timeOfDay,
  onClick,
}: {
  timeOfDay: number;
  onClick: () => void;
}) {
  const hourAngle = -((timeOfDay % 12) / 12) * Math.PI * 2;
  const minuteAngle = -((timeOfDay % 1) * Math.PI * 2);

  return (
    <group
      position={[0.0, 3.35, -9.7]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <mesh position={[0, 0, 0]} rotation={[0, 0, hourAngle]}>
        <boxGeometry args={[0.035, 0.2, 0.025]} />
        <meshBasicMaterial color="#0F172A" />
      </mesh>
      <mesh position={[0, 0, 0.01]} rotation={[0, 0, minuteAngle]}>
        <boxGeometry args={[0.024, 0.28, 0.025]} />
        <meshBasicMaterial color="#EF4444" />
      </mesh>
    </group>
  );
}

interface CityWorldProps {
  cv: CVData;
  language: "es" | "en";
  activeHotspotId: string | null;
  reducedMotion: boolean;
  isMobileLite: boolean;
  timeOfDay: number;
  manualLampsOn: boolean | null;
  fireQueueRef: React.MutableRefObject<FireBoltRequest[]>;
  bugResetNonce: number;
  onBugFixed: (fixedCount: number, totalCount: number) => void;
  onActivateHotspot: (hotspot: HotspotDef) => void;
  onInteractAnimal: (kind: AnimalKind) => void;
  onInteractObject: (kind: UrbanObjectKind) => void;
}

export function CityWorld({
  cv,
  language,
  activeHotspotId,
  reducedMotion,
  isMobileLite,
  timeOfDay,
  manualLampsOn,
  fireQueueRef,
  bugResetNonce,
  onBugFixed,
  onActivateHotspot,
  onInteractAnimal,
  onInteractObject,
}: CityWorldProps) {
  const gWallStraight = useGLTF("/models/wall_straight.glb", false, true);
  const gWallCorner = useGLTF("/models/wall_corner.glb", false, true);
  const gWallShop = useGLTF("/models/wall_window_shop.glb", false, true);
  const gWallModern = useGLTF("/models/wall_window_modern.glb", false, true);
  const gWallGlass = useGLTF("/models/wall_glass_curtain.glb", false, true);
  const gDoorArch = useGLTF("/models/doorframe_arch.glb", false, true);
  const gAvatar = useGLTF("/models/hero_avatar.glb", false, true);
  const gBarista = useGLTF("/models/npc_barista.glb", false, true);
  const gCafeCounter = useGLTF("/models/cafe_counter.glb", false, true);
  const gLoungeBar = useGLTF("/models/lounge_bar.glb", false, true);
  const gDeskTerminal = useGLTF("/models/desk_terminal.glb", false, true);
  const gKioskTotem = useGLTF("/models/kiosk_totem.glb", false, true);
  const gCertFrame = useGLTF("/models/cert_frame.glb", false, true);
  const gAcademyPodium = useGLTF("/models/academy_podium.glb", false, true);
  const gUrbanPack = useGLTF("/models/prop_urban_pack.glb", false, true);
  const gVehiclePack = useGLTF("/models/prop_vehicles_pack.glb", false, true);
  const gWallDecorPack = useGLTF("/models/wall_decor_pack.glb", false, true);

  const wallTextures = useMemo(() => {
    const brick = createBrickTextureSet();
    const plaster = createPlasterTextureSet();
    return { brick, plaster };
  }, []);

  useEffect(() => {
    return () => {
      wallTextures.brick.map.dispose();
      wallTextures.brick.bumpMap.dispose();
      wallTextures.plaster.map.dispose();
      wallTextures.plaster.bumpMap.dispose();
      wallTextures.plaster.roughnessMap.dispose();
    };
  }, [wallTextures]);

  // Split painted ABS_IVORY into Plaster vs Brick primitives & merge static trims
  const archPrims = useMemo(() => {
    const buildSplit = (scene: THREE.Object3D) => {
      const all = extractPrimitives(scene, "ABS_IVORY");
      const plasterBody: MeshPrimitive[] = [];
      const brickBody: MeshPrimitive[] = [];
      const trimParts: MeshPrimitive[] = [];

      for (const p of all) {
        if (p.materialName.includes("ABS_IVORY")) {
          const pMat = p.material.clone() as THREE.MeshStandardMaterial;
          pMat.map = wallTextures.plaster.map;
          pMat.bumpMap = wallTextures.plaster.bumpMap;
          pMat.bumpScale = 0.022;
          pMat.roughnessMap = wallTextures.plaster.roughnessMap;
          pMat.roughness = 0.74;
          pMat.needsUpdate = true;
          plasterBody.push({ ...p, material: pMat });

          const bMat = p.material.clone() as THREE.MeshStandardMaterial;
          bMat.map = wallTextures.brick.map;
          bMat.bumpMap = wallTextures.brick.bumpMap;
          bMat.bumpScale = 0.048;
          bMat.roughness = 0.56;
          bMat.needsUpdate = true;
          brickBody.push({
            ...p,
            material: bMat,
            ownsGeometry: false,
          });

          p.material.dispose();
        } else {
          trimParts.push(p);
        }
      }
      return {
        plasterBody,
        brickBody,
        trimParts: mergeStaticPrimitives(trimParts),
      };
    };

    const glassWallRaw = extractPrimitives(gWallGlass.scene);
    for (const gp of glassWallRaw) {
      if (
        gp.materialName.includes("ABS_WHITE") &&
        gp.material instanceof THREE.MeshStandardMaterial
      ) {
        gp.material.color.set("#BAE6FD");
      }
    }

    return {
      wall_straight: buildSplit(gWallStraight.scene),
      wall_corner: buildSplit(gWallCorner.scene),
      wall_window_shop: buildSplit(gWallShop.scene),
      wall_window_modern: buildSplit(gWallModern.scene),
      doorframe_arch: buildSplit(gDoorArch.scene),
      wall_glass_curtain: mergeStaticPrimitives(glassWallRaw),
    };
  }, [
    gWallStraight.scene,
    gWallCorner.scene,
    gWallShop.scene,
    gWallModern.scene,
    gWallGlass.scene,
    gDoorArch.scene,
    wallTextures,
  ]);

  useEffect(() => {
    return () => {
      disposePrimitives(archPrims.wall_glass_curtain);
      for (const k of [
        "wall_straight",
        "wall_corner",
        "wall_window_shop",
        "wall_window_modern",
        "doorframe_arch",
      ] as const) {
        disposePrimitives(archPrims[k].plasterBody);
        disposePrimitives(archPrims[k].brickBody);
        disposePrimitives(archPrims[k].trimParts);
      }
    };
  }, [archPrims]);

  const propPrims = useMemo(() => {
    const map: Record<string, MeshPrimitive[]> = {};
    for (const pack of [gUrbanPack.scene, gVehiclePack.scene]) {
      for (const child of pack.children) {
        map[child.name] = mergeStaticPrimitives(
          extractPrimitives(child, false, true),
          ["ABS_LAMP_GLOW"]
        );
      }
    }
    return map;
  }, [gUrbanPack.scene, gVehiclePack.scene]);

  useEffect(() => {
    return () => {
      Object.values(propPrims).forEach(disposePrimitives);
    };
  }, [propPrims]);

  const decorPrims = useMemo(() => {
    const map: Record<string, MeshPrimitive[]> = {};
    for (const child of gWallDecorPack.scene.children) {
      map[child.name] = mergeStaticPrimitives(
        extractPrimitives(child, false, true),
        ["ABS_LANTERN_GLOW"]
      );
    }
    return map;
  }, [gWallDecorPack.scene]);

  useEffect(() => {
    return () => {
      Object.values(decorPrims).forEach(disposePrimitives);
    };
  }, [decorPrims]);

  const certPrims = useMemo(() => {
    const all = extractPrimitives(gCertFrame.scene);
    const canvas = all.find((p) => p.materialName.includes("Cert_Canvas")) ?? null;
    const chassis = mergeStaticPrimitives(
      all.filter((p) => !p.materialName.includes("Cert_Canvas"))
    );
    return { chassis, canvas };
  }, [gCertFrame.scene]);

  useEffect(() => {
    return () => {
      disposePrimitives(certPrims.chassis);
      if (certPrims.canvas) disposePrimitives([certPrims.canvas]);
    };
  }, [certPrims]);

  const deskPrims = useMemo(
    () => mergeStaticPrimitives(extractPrimitives(gDeskTerminal.scene)),
    [gDeskTerminal.scene]
  );

  useEffect(() => {
    return () => {
      disposePrimitives(deskPrims);
    };
  }, [deskPrims]);

  const kioskPrims = useMemo(() => {
    const all = extractPrimitives(gKioskTotem.scene);
    const canvas =
      all.find((p) => p.materialName.includes("Screen_Canvas")) ?? null;
    const chassis = mergeStaticPrimitives(
      all.filter((p) => !p.materialName.includes("Screen_Canvas"))
    );
    return { chassis, canvas };
  }, [gKioskTotem.scene]);

  useEffect(() => {
    return () => {
      disposePrimitives(kioskPrims.chassis);
      if (kioskPrims.canvas) disposePrimitives([kioskPrims.canvas]);
    };
  }, [kioskPrims]);

  const wallTransformsGrouped = useMemo(() => {
    const map: Record<
      WallKind,
      { all: InstanceTransform[]; plaster: InstanceTransform[]; brick: InstanceTransform[] }
    > = {
      wall_straight: { all: [], plaster: [], brick: [] },
      wall_window_shop: { all: [], plaster: [], brick: [] },
      wall_window_modern: { all: [], plaster: [], brick: [] },
      wall_glass_curtain: { all: [], plaster: [], brick: [] },
      doorframe_arch: { all: [], plaster: [], brick: [] },
    };
    for (const w of LEVEL_GEOMETRY.walls) {
      const tr: InstanceTransform = {
        x: w.x,
        y: 0,
        z: w.z,
        rotY: w.rotY,
        color: new THREE.Color(w.paintColor),
      };
      map[w.kind].all.push(tr);
      if (w.wallStyle === "brick") map[w.kind].brick.push(tr);
      else map[w.kind].plaster.push(tr);
    }
    return map;
  }, []);

  const cornerTransformsGrouped = useMemo(() => {
    const all: InstanceTransform[] = [];
    const plaster: InstanceTransform[] = [];
    const brick: InstanceTransform[] = [];
    for (const c of LEVEL_GEOMETRY.corners) {
      const tr: InstanceTransform = {
        x: c.x,
        y: 0,
        z: c.z,
        rotY: 0,
        color: new THREE.Color(c.paintColor),
      };
      all.push(tr);
      if (c.wallStyle === "brick") brick.push(tr);
      else plaster.push(tr);
    }
    return { all, plaster, brick };
  }, []);

  const { outdoorFloorTransforms, indoorFloorTransforms } = useMemo(() => {
    const outdoor: InstanceTransform[] = [];
    const indoor: InstanceTransform[] = [];
    const cPlaza = new THREE.Color("#EADBC8");
    const cSidewalk = new THREE.Color("#CFD8E3");
    const cBoulevard = new THREE.Color("#DBE2EA");
    const cParkCorner = new THREE.Color("#D4F4DF");

    const cCafe = new THREE.Color("#E8CFA8");
    const cTech = new THREE.Color("#E2F1F8");
    const cLounge = new THREE.Color("#E5BC8C");
    const cAcademy = new THREE.Color("#DCF2E6");
    const cContact = new THREE.Color("#E5DDFB");

    for (let x = -17; x <= 17; x += 2) {
      for (let z = -17; z <= 17; z += 2) {
        if (x >= -18 && x <= -10 && z >= -18 && z <= -10) {
          indoor.push({ x, y: 0, z, rotY: 0, color: cCafe });
        } else if (x >= -7 && x <= 7 && z >= -18 && z <= -10) {
          indoor.push({ x, y: 0, z, rotY: 0, color: cTech });
        } else if (x >= -18 && x <= -10 && z >= -5 && z <= 5) {
          indoor.push({ x, y: 0, z, rotY: 0, color: cLounge });
        } else if (x >= 10 && x <= 18 && z >= -15 && z <= -5) {
          indoor.push({ x, y: 0, z, rotY: 0, color: cAcademy });
        } else if (x >= -5 && x <= 5 && z >= 10 && z <= 18) {
          indoor.push({ x, y: 0, z, rotY: 0, color: cContact });
        } else {
          let color = cSidewalk;
          if (x >= 10 && x <= 18 && z >= 5 && z <= 17) color = cParkCorner;
          else if (x >= 9 && z >= -4 && z <= 4) color = cBoulevard;
          else if (Math.abs(x) <= 8 && Math.abs(z) <= 8) color = cPlaza;
          outdoor.push({ x, y: 0, z, rotY: 0, color });
        }
      }
    }
    return { outdoorFloorTransforms: outdoor, indoorFloorTransforms: indoor };
  }, []);

  const propTransformsByNode = useMemo(() => {
    const grouped: Record<string, InstanceTransform[]> = {};
    for (const p of URBAN_PROPS) {
      if (p.nodeName === "Prop_MenuBoard") continue;
      if (!grouped[p.nodeName]) grouped[p.nodeName] = [];
      grouped[p.nodeName].push({
        x: p.x,
        y: p.y ?? 0,
        z: p.z,
        rotY: p.rotY ?? 0,
        scale: p.scale ?? 1,
      });
    }
    return grouped;
  }, []);

  const decorTransformsByNode = useMemo(() => {
    const grouped: Record<string, InstanceTransform[]> = {};
    for (const d of WALL_DECORS) {
      if (!grouped[d.nodeName]) grouped[d.nodeName] = [];
      grouped[d.nodeName].push({
        x: d.x,
        y: d.y,
        z: d.z,
        rotY: d.rotY,
        scale: d.scale ?? 1,
      });
    }
    return grouped;
  }, []);

  const { tMenu, kioskAtlas } = useMemo(() => {
    const isEs = language === "es";
    const menuTex = createTotemCanvasTexture({
      badge: isEs ? "CAFÉ BIO · BIENVENIDO" : "BIO CAFÉ · WELCOME",
      title: cv.profile.name,
      lines: [
        ...cv.profile.metrics.map((m) => `${m.value} ${m.label}`),
        "ES · VAL · EN",
      ],
      accentColor: "#0066CC",
    });

    const atlas = createKioskAtlasTexture([
      {
        badge: isEs ? "EXPERIENCIA TECH & IA" : "TECH & AI EXPERIENCE",
        title: cv.timeline[0]?.role ?? "Full Stack AI",
        lines: cv.timeline[0]?.achievements.slice(0, 3) ?? [],
        accentColor: "#06B6D4",
      },
      {
        badge: isEs ? "OPERACIONES & LOGÍSTICA" : "OPERATIONS & LOGISTICS",
        title: "Serveo · Cremonini · Wagons-Lits",
        lines: cv.timeline.slice(2, 6).map((e) => `${e.period}: ${e.role}`),
        accentColor: "#F59E0B",
      },
      {
        badge: isEs ? "ARQUITECTURA BENTO" : "BENTO ARCHITECTURE",
        title: isEs ? "4 Pilares de Impacto" : "4 Business Impact Pillars",
        lines: cv.bentoCategories.map((b) => b.title),
        accentColor: "#7C3AED",
      },
      {
        badge: isEs ? "CONTACTO DIRECTO & CV" : "DIRECT CONTACT & CV",
        title: isEs ? "Disponible para Proyectos" : "Available for Projects",
        lines: cv.profile.socials.map((s) => `${s.label}: ${s.username}`),
        accentColor: "#0066CC",
      },
    ]);

    return { tMenu: menuTex, kioskAtlas: atlas };
  }, [cv, language]);

  useEffect(() => {
    return () => {
      tMenu.dispose();
      kioskAtlas.texture.dispose();
    };
  }, [tMenu, kioskAtlas]);

  const certAtlas = useMemo(
    () => createCertAtlasTexture(cv.certifications),
    [cv.certifications]
  );

  useEffect(() => {
    return () => {
      certAtlas.texture.dispose();
    };
  }, [certAtlas]);

  const certPlacements = useMemo(() => {
    const spots: { pos: [number, number, number]; rotY: number }[] = [];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 5; i++) {
        spots.push({
          pos: [17.78, row === 0 ? 1.55 : 2.6, -13.6 + i * 1.8],
          rotY: -Math.PI / 2,
        });
      }
    }
    for (let i = 0; i < 5; i++) {
      spots.push({
        pos: [11.3 + i * 1.35, i % 2 === 0 ? 1.6 : 2.6, -14.78],
        rotY: 0,
      });
    }
    for (let i = 0; i < 4; i++) {
      spots.push({
        pos: [11.6 + i * 1.6, i % 2 === 0 ? 1.6 : 2.6, -5.22],
        rotY: Math.PI,
      });
    }
    return spots;
  }, []);

  const avatarRef = useRef<THREE.Group>(null);
  const nightFactor = computeNightFactor(timeOfDay);
  const lampsOnIntensity =
    manualLampsOn !== null
      ? manualLampsOn
        ? 2.8
        : 0.1
      : 0.25 + nightFactor * 2.55;

  useFrame(({ clock }) => {
    if (avatarRef.current && !reducedMotion) {
      avatarRef.current.position.y = Math.sin(clock.getElapsedTime() * 1.8) * 0.018;
    }
  });

  const menuBoardNode = useMemo(
    () => gUrbanPack.scene.getObjectByName("Prop_MenuBoard") ?? gUrbanPack.scene,
    [gUrbanPack.scene]
  );

  const hotspotById = useMemo(() => {
    const map: Record<string, HotspotDef> = {};
    for (const hs of CITY_HOTSPOTS) map[hs.id] = hs;
    return map;
  }, []);

  const activeCertSpots = useMemo(
    () => certPlacements.slice(0, cv.certifications.length),
    [certPlacements, cv.certifications.length]
  );

  const certChassisTransforms = useMemo<InstanceTransform[]>(
    () =>
      activeCertSpots.map((spot) => ({
        x: spot.pos[0],
        y: spot.pos[1],
        z: spot.pos[2],
        rotY: spot.rotY,
      })),
    [activeCertSpots]
  );

  const deskInstances = useMemo(
    () => [
      { x: -4.2, y: 0, z: -14.8, rotY: 0, hotspotId: "hs-app-cleaner" },
      { x: 0.0, y: 0, z: -15.4, rotY: 0, hotspotId: "hs-app-pipeline" },
      { x: 4.2, y: 0, z: -14.8, rotY: 0, hotspotId: "hs-app-chat" },
      { x: 0.0, y: 0, z: 14.2, rotY: Math.PI, hotspotId: "hs-contact-hub" },
    ],
    []
  );

  const kioskInstances = useMemo(
    () => [
      {
        x: -12.6,
        y: 0,
        z: -3.2,
        rotY: Math.PI / 2,
        hotspotId: "hs-exp-tech",
      },
      {
        x: -12.6,
        y: 0,
        z: 3.2,
        rotY: Math.PI / 2,
        hotspotId: "hs-exp-ops",
      },
      {
        x: 0.0,
        y: 0,
        z: -12.4,
        rotY: 0,
        hotspotId: "hs-bento-stack",
      },
      {
        x: 2.3,
        y: 0,
        z: 14.2,
        rotY: Math.PI,
        hotspotId: "hs-contact-hub",
      },
    ],
    []
  );

  const kioskSpots = useMemo(
    () =>
      kioskInstances.map((k) => ({
        pos: [k.x, k.y, k.z] as [number, number, number],
        rotY: k.rotY,
      })),
    [kioskInstances]
  );

  return (
    <>
      <SkyAndAtmosphere
        timeOfDay={timeOfDay}
        isMobileLite={isMobileLite}
        reducedMotion={reducedMotion}
      />

      <Environment resolution={64}>
        <Lightformer
          form="rect"
          intensity={1.35 - nightFactor * 0.85}
          position={[8, 12, 8]}
          scale={[14, 14, 1]}
          rotation={[Math.PI / 3, 0, 0]}
          color="#FFF7ED"
        />
        <Lightformer
          form="ring"
          intensity={0.85 - nightFactor * 0.4}
          position={[-10, 8, -10]}
          scale={10}
          color="#E0F2FE"
        />
      </Environment>

      {/* Lightweight Instanced Textured Pavers & Interior Floors */}
      <InstancedFloorTiles
        outdoorTransforms={outdoorFloorTransforms}
        indoorTransforms={indoorFloorTransforms}
      />

      {/* Base ground skirt ending cleanly at x = 17.8 (never enters lake!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.6, -0.09, 0]} receiveShadow>
        <planeGeometry args={[38.8, 42]} />
        <meshStandardMaterial color="#64748B" roughness={0.88} />
      </mesh>

      {/* Soft Radial Contact Shadows (1 instanced draw call) */}
      <InstancedContactShadows isMobileLite={isMobileLite} />

      {/* Airtight Painted Plaster & Brick Diorama Architecture */}
      {(
        [
          "wall_straight",
          "wall_window_shop",
          "wall_window_modern",
          "doorframe_arch",
        ] as const
      ).map((kind) => (
        <React.Fragment key={kind}>
          <InstancedPrimitives
            primitives={archPrims[kind].trimParts}
            transforms={wallTransformsGrouped[kind].all}
            castShadow={!isMobileLite}
            receiveShadow={!isMobileLite}
          />
          <InstancedPrimitives
            primitives={archPrims[kind].plasterBody}
            transforms={wallTransformsGrouped[kind].plaster}
            tintMaterialMatch="ABS_IVORY"
            castShadow={!isMobileLite}
            receiveShadow={!isMobileLite}
          />
          <InstancedPrimitives
            primitives={archPrims[kind].brickBody}
            transforms={wallTransformsGrouped[kind].brick}
            tintMaterialMatch="ABS_IVORY"
            castShadow={!isMobileLite}
            receiveShadow={!isMobileLite}
          />
        </React.Fragment>
      ))}
      <InstancedPrimitives
        primitives={archPrims.wall_glass_curtain}
        transforms={wallTransformsGrouped.wall_glass_curtain.all}
        castShadow={!isMobileLite}
      />
      <InstancedPrimitives
        primitives={archPrims.wall_corner.trimParts}
        transforms={cornerTransformsGrouped.all}
        castShadow={!isMobileLite}
        receiveShadow={!isMobileLite}
      />
      <InstancedPrimitives
        primitives={archPrims.wall_corner.plasterBody}
        transforms={cornerTransformsGrouped.plaster}
        tintMaterialMatch="ABS_IVORY"
        castShadow={!isMobileLite}
        receiveShadow={!isMobileLite}
      />
      <InstancedPrimitives
        primitives={archPrims.wall_corner.brickBody}
        transforms={cornerTransformsGrouped.brick}
        tintMaterialMatch="ABS_IVORY"
        castShadow={!isMobileLite}
        receiveShadow={!isMobileLite}
      />

      {/* Airtight Roofs with Colored Fascia Trims */}
      <InstancedRoofs roofs={LEVEL_GEOMETRY.roofs} castShadow={!isMobileLite} />

      {/* Facade & Roof Decorations + Perimeter Hedges (wall_decor_pack.glb) */}
      {Object.entries(decorTransformsByNode).map(([nodeName, transforms]) => {
        const prims = decorPrims[nodeName];
        if (!prims) return null;
        return (
          <InstancedPrimitives
            key={nodeName}
            primitives={prims}
            transforms={transforms}
            glowMatch={nodeName === "Decor_WallLantern" ? "ABS_LANTERN_GLOW" : undefined}
            glowIntensity={lampsOnIntensity}
            castShadow={!isMobileLite}
            onClickInstance={
              nodeName === "Decor_WallClock"
                ? () => onInteractObject("clock")
                : undefined
            }
          />
        );
      })}
      <FacadeClockHands
        timeOfDay={timeOfDay}
        onClick={() => onInteractObject("clock")}
      />

      {/* Zone 1: Central Plaza & Accessible NW Café Bio */}
      <group ref={avatarRef}>
        <MergedStaticModel
          scene={gAvatar.scene}
          position={[0.0, 0.0, -1.4]}
          rotationY={0}
          castShadow={!isMobileLite}
          onClick={() => onActivateHotspot(hotspotById["hs-avatar-bio"])}
        />
      </group>
      <MergedStaticModel
        scene={gCafeCounter.scene}
        position={[-14.5, 0, -14.8]}
        rotationY={0}
        castShadow={!isMobileLite}
        onClick={() => onActivateHotspot(hotspotById["hs-barista-cafe"])}
      />
      <MergedStaticModel
        scene={gBarista.scene}
        position={[-13.6, 0, -13.2]}
        rotationY={0.35}
        castShadow={!isMobileLite}
        onClick={() => onActivateHotspot(hotspotById["hs-barista-cafe"])}
      />
      <MergedStaticModel
        scene={menuBoardNode}
        position={[-11.2, 0, -9.1]}
        rotationY={0.25}
        screenTexture={tMenu}
        castShadow={!isMobileLite}
        onClick={() => onActivateHotspot(hotspotById["hs-barista-cafe"])}
      />

      {/* Zone 2: West Bistró Carrera & Timeline */}
      <MergedStaticModel
        scene={gLoungeBar.scene}
        position={[-15.0, 0, 0.0]}
        rotationY={Math.PI / 2}
        castShadow={!isMobileLite}
        onClick={() => onActivateHotspot(hotspotById["hs-exp-ops"])}
      />

      {/* Instanced Kiosk Totems + 1 Merged Kiosk Screen Atlas */}
      <InstancedPrimitives
        primitives={kioskPrims.chassis}
        transforms={kioskInstances}
        castShadow={!isMobileLite}
        onClickInstance={(id) => {
          const item = kioskInstances[id];
          if (item) onActivateHotspot(hotspotById[item.hotspotId]);
        }}
      />
      {kioskPrims.canvas && (
        <MergedAtlasScreensMesh
          prim={kioskPrims.canvas}
          atlas={kioskAtlas}
          spots={kioskSpots}
          emissiveIntensity={0.25 + nightFactor * 0.45}
          onClickSpot={(idx) => {
            const item = kioskInstances[idx];
            if (item) onActivateHotspot(hotspotById[item.hotspotId]);
          }}
        />
      )}

      {/* Zone 3 & 5: Instanced Desk Terminals */}
      <InstancedPrimitives
        primitives={deskPrims}
        transforms={deskInstances}
        castShadow={!isMobileLite}
        onClickInstance={(id) => {
          const item = deskInstances[id];
          if (item) onActivateHotspot(hotspotById[item.hotspotId]);
        }}
      />

      {/* Zone 4: NE Academy — PAU +25 Podium + 19 Certificates */}
      <MergedStaticModel
        scene={gAcademyPodium.scene}
        position={[14.2, 0, -10.0]}
        rotationY={-Math.PI / 2}
        castShadow={!isMobileLite}
        onClick={() => onActivateHotspot(hotspotById["hs-pau-podium"])}
      />
      <InstancedPrimitives
        primitives={certPrims.chassis}
        transforms={certChassisTransforms}
        onClickInstance={() => onActivateHotspot(hotspotById["hs-certs-wall"])}
      />
      {certPrims.canvas && (
        <MergedAtlasScreensMesh
          prim={certPrims.canvas}
          atlas={certAtlas}
          spots={activeCertSpots}
          onClickSpot={() => onActivateHotspot(hotspotById["hs-certs-wall"])}
        />
      )}

      {/* Instanced Urban Props & Interactive Objects (Scooter, Mailbox, Streetlamps) */}
      {Object.entries(propTransformsByNode).map(([nodeName, transforms]) => {
        const prims = propPrims[nodeName];
        if (!prims) return null;
        const clickHandler =
          nodeName === "Prop_CityScooter"
            ? () => onInteractObject("scooter")
            : nodeName === "Prop_Mailbox"
              ? () => onInteractObject("mailbox")
              : nodeName === "Prop_StreetLamp"
                ? () => onInteractObject("lamp")
                : undefined;
        return (
          <InstancedPrimitives
            key={nodeName}
            primitives={prims}
            transforms={transforms}
            glowMatch={nodeName === "Prop_StreetLamp" ? "ABS_LAMP_GLOW" : undefined}
            glowIntensity={lampsOnIntensity}
            lampGlassMatch={nodeName === "Prop_StreetLamp" ? "ABS_GLASS_CYAN" : undefined}
            lampGlassGlow={
              nodeName === "Prop_StreetLamp" &&
              (nightFactor > 0.2 || manualLampsOn === true)
                ? lampsOnIntensity
                : 0
            }
            castShadow={!isMobileLite}
            onClickInstance={clickHandler}
          />
        );
      })}

      {/* Zone 6: East Lake, Quay Curb, Arch Bridge, Hills, Animals, Anchored Bunting & Click-Bot Bugs */}
      <TerrainWorld
        isMobileLite={isMobileLite}
        nightFactor={nightFactor}
        reducedMotion={reducedMotion}
      />
      <LivingWorld
        reducedMotion={reducedMotion}
        isMobileLite={isMobileLite}
        onInteractAnimal={onInteractAnimal}
      />
      <BugHuntSystem
        fireQueueRef={fireQueueRef}
        resetNonce={bugResetNonce}
        reducedMotion={reducedMotion}
        onBugFixed={onBugFixed}
      />

      {/* Diegetic Signage: Facade Marquees, Park Arch, Arrow Posts, Stands & Tactile Mats */}
      <DiegeticSignage
        language={language}
        activeHotspotId={activeHotspotId}
        isMobileLite={isMobileLite}
        onActivateHotspot={onActivateHotspot}
      />
    </>
  );
}
