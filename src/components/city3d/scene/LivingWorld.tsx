"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { WATER_LEVEL, getTerrainHeight } from "../level/map-grid";
import {
  disposePrimitives,
  extractPrimitives,
  type MeshPrimitive,
} from "./CityWorld";

export type AnimalKind = "dog" | "cat" | "duck" | "deer";

interface AnimatedInstancedGroupProps {
  primitives: MeshPrimitive[];
  count: number;
  updateInstance: (
    index: number,
    time: number,
    dummy: THREE.Object3D,
    boost: number
  ) => void;
  boostUntilRef?: React.MutableRefObject<number[]>;
  onClickIndex?: (idx: number) => void;
}

function AnimatedInstancedGroup({
  primitives,
  count,
  updateInstance,
  boostUntilRef,
  onClickIndex,
}: AnimatedInstancedGroupProps) {
  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const finalMat = useMemo(() => new THREE.Matrix4(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const nowMs = performance.now();
    for (let i = 0; i < count; i++) {
      const until = boostUntilRef?.current[i] ?? 0;
      const boost = until > nowMs ? Math.sin(((until - nowMs) / 700) * Math.PI) : 0;
      updateInstance(i, t, dummy, boost);
      dummy.updateMatrix();
      for (let p = 0; p < primitives.length; p++) {
        const inst = meshRefs.current[p];
        if (!inst) continue;
        finalMat.multiplyMatrices(dummy.matrix, primitives[p].matrix);
        inst.setMatrixAt(i, finalMat);
      }
    }
    for (let p = 0; p < primitives.length; p++) {
      const inst = meshRefs.current[p];
      if (inst) inst.instanceMatrix.needsUpdate = true;
    }
  });

  if (count === 0) return null;

  return (
    <>
      {primitives.map((prim, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          args={[prim.geometry, prim.material, count]}
          frustumCulled={false}
          onClick={
            onClickIndex
              ? (e) => {
                  e.stopPropagation();
                  if (typeof e.instanceId === "number") {
                    onClickIndex(e.instanceId);
                  }
                }
              : undefined
          }
        />
      ))}
    </>
  );
}

const BUNTING_COLORS = [
  "#0066CC",
  "#F59E0B",
  "#10B981",
  "#06B6D4",
  "#EC4899",
  "#7C3AED",
];

const BUNTING_SPANS = [
  // 1. Anchored cleanly between Café Bio SE corner (-10, -10) and Tech Hub SW corner (-7, -10)
  { ax: -10.0, az: -10.0, bx: -7.0, bz: -10.0, y: 3.45, sag: 0.28 },
  // 2. Anchored cleanly between Tech Hub SE corner (7, -10) and Academy NW corner (10, -10)
  { ax: 7.0, az: -10.0, bx: 10.0, bz: -10.0, y: 3.45, sag: 0.28 },
  // 3. Anchored cleanly between East Boulevard North Lamp (15.8, -3.2) and South Lamp (15.8, 3.2)
  { ax: 15.8, az: -3.2, bx: 15.8, bz: 3.2, y: 3.25, sag: 0.34 },
];

export function LivingWorld({
  reducedMotion,
  isMobileLite,
  onInteractAnimal,
}: {
  reducedMotion: boolean;
  isMobileLite: boolean;
  onInteractAnimal: (kind: AnimalKind) => void;
}) {
  const gAnimals = useGLTF("/models/animals_pack.glb", false, true);
  const gNature = useGLTF("/models/nature_pack.glb", false, true);

  const dogBoostRef = useRef<number[]>([0, 0]);
  const catBoostRef = useRef<number[]>([0, 0]);
  const duckBoostRef = useRef<number[]>([0, 0, 0, 0]);
  const deerBoostRef = useRef<number[]>([0, 0]);

  const animalPrims = useMemo(() => {
    const map: Record<string, MeshPrimitive[]> = {};
    for (const child of gAnimals.scene.children) {
      map[child.name] = extractPrimitives(child, false, true);
    }
    return map;
  }, [gAnimals.scene]);

  useEffect(() => {
    return () => {
      Object.values(animalPrims).forEach(disposePrimitives);
    };
  }, [animalPrims]);

  const duckPrims = useMemo(() => {
    const node = gNature.scene.getObjectByName("Nature_Duck");
    return node ? extractPrimitives(node, false, true) : [];
  }, [gNature.scene]);

  useEffect(() => {
    return () => {
      disposePrimitives(duckPrims);
    };
  }, [duckPrims]);

  // Catenary cables + anchored colored pennants (1 draw call for pennants + 1 merged cable geometry)
  const pennantRef = useRef<THREE.InstancedMesh>(null);
  const { pennantGeo, pennantMat, pennantCount, mergedCableGeo, cableMat } = useMemo(() => {
    const geo = new THREE.ConeGeometry(0.14, 0.3, 4);
    geo.rotateX(Math.PI);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.35 });

    const cMat = new THREE.MeshStandardMaterial({ color: "#1E293B", roughness: 0.5 });
    const cGeos = BUNTING_SPANS.map((span) => {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const x = THREE.MathUtils.lerp(span.ax, span.bx, u);
        const z = THREE.MathUtils.lerp(span.az, span.bz, u);
        const y = span.y - Math.sin(u * Math.PI) * span.sag;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(curve, 10, 0.02, 5, false);
    });

    // Merge all 3 cable geometries into 1 BufferGeometry
    const nonIdx = cGeos.map((g) => (g.index ? g.toNonIndexed() : g));
    let totalVerts = 0;
    for (const g of nonIdx) totalVerts += g.attributes.position.count;
    const posArr = new Float32Array(totalVerts * 3);
    const normArr = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of nonIdx) {
      const p = g.attributes.position;
      const n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        posArr[(offset + i) * 3] = p.getX(i);
        posArr[(offset + i) * 3 + 1] = p.getY(i);
        posArr[(offset + i) * 3 + 2] = p.getZ(i);
        normArr[(offset + i) * 3] = n.getX(i);
        normArr[(offset + i) * 3 + 1] = n.getY(i);
        normArr[(offset + i) * 3 + 2] = n.getZ(i);
      }
      offset += p.count;
      g.dispose();
    }
    cGeos.forEach((g) => g.dispose());

    const mergedCable = new THREE.BufferGeometry();
    mergedCable.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    mergedCable.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
    mergedCable.computeBoundingSphere();

    return {
      pennantGeo: geo,
      pennantMat: mat,
      pennantCount: 24,
      mergedCableGeo: mergedCable,
      cableMat: cMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      pennantGeo.dispose();
      pennantMat.dispose();
      cableMat.dispose();
      mergedCableGeo.dispose();
    };
  }, [pennantGeo, pennantMat, cableMat, mergedCableGeo]);

  useEffect(() => {
    const inst = pennantRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;
    for (const span of BUNTING_SPANS) {
      const perLine = 8;
      for (let i = 0; i < perLine && idx < pennantCount; i++) {
        const u = (i + 0.5) / perLine;
        const x = THREE.MathUtils.lerp(span.ax, span.bx, u);
        const z = THREE.MathUtils.lerp(span.az, span.bz, u);
        const cableY = span.y - Math.sin(u * Math.PI) * span.sag;
        // Cone top sits directly on the catenary cable (height 0.3 -> center 0.14 below cable)
        dummy.position.set(x, cableY - 0.14, z);
        dummy.rotation.set(0, Math.atan2(span.bx - span.ax, span.bz - span.az), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        color.set(BUNTING_COLORS[idx % BUNTING_COLORS.length]);
        inst.setColorAt(idx, color);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [pennantCount]);

  const speedMult = reducedMotion ? 0.08 : 1.0;

  return (
    <>
      <mesh geometry={mergedCableGeo} material={cableMat} />
      <instancedMesh
        ref={pennantRef}
        args={[pennantGeo, pennantMat, pennantCount]}
        frustumCulled={false}
      />

      {/* 2 Animated Stylized Dogs (click to pet/jump!) */}
      {animalPrims.Animal_Dog && (
        <AnimatedInstancedGroup
          primitives={animalPrims.Animal_Dog}
          count={2}
          boostUntilRef={dogBoostRef}
          onClickIndex={(i) => {
            dogBoostRef.current[i] = performance.now() + 700;
            onInteractAnimal("dog");
          }}
          updateInstance={(i, t, dummy, boost) => {
            const ang = t * 0.42 * speedMult + i * Math.PI;
            const cx = i === 0 ? 12.2 : 39.5;
            const cz = i === 0 ? 9.5 : 5.5;
            const rx = i === 0 ? 1.8 : 2.8;
            const rz = i === 0 ? 2.0 : 2.4;
            const x = cx + Math.cos(ang) * rx;
            const z = cz + Math.sin(ang) * rz;
            const dx = -Math.sin(ang) * rx;
            const dz = Math.cos(ang) * rz;
            const bounce = Math.abs(Math.sin(t * 7.0 * speedMult + i)) * 0.06;
            dummy.position.set(x, getTerrainHeight(x, z) + bounce + boost * 0.55, z);
            dummy.rotation.set(0, Math.atan2(dx, dz) + boost * Math.PI * 2, 0);
            dummy.scale.set(1, 1, 1);
          }}
        />
      )}

      {/* 2 Stylized Cats (click to purr/hop!) */}
      {animalPrims.Animal_Cat && (
        <AnimatedInstancedGroup
          primitives={animalPrims.Animal_Cat}
          count={2}
          boostUntilRef={catBoostRef}
          onClickIndex={(i) => {
            catBoostRef.current[i] = performance.now() + 700;
            onInteractAnimal("cat");
          }}
          updateInstance={(i, t, dummy, boost) => {
            const x = i === 0 ? -12.8 : 2.1;
            const z = i === 0 ? -7.2 : 9.4;
            const bob = Math.sin(t * 2.2 * speedMult + i * 2) * 0.02;
            dummy.position.set(x, Math.max(0, bob) + boost * 0.45, z);
            dummy.rotation.set(
              0,
              (i === 0 ? 0.5 : -2.6) + Math.sin(t * 1.1 * speedMult) * 0.25,
              0
            );
            dummy.scale.set(1, 1, 1);
          }}
        />
      )}

      {/* 4 Swimming Ducks on the Lake (click to quack/spin!) */}
      {duckPrims.length > 0 && (
        <AnimatedInstancedGroup
          primitives={duckPrims}
          count={isMobileLite ? 2 : 4}
          boostUntilRef={duckBoostRef}
          onClickIndex={(i) => {
            duckBoostRef.current[i] = performance.now() + 700;
            onInteractAnimal("duck");
          }}
          updateInstance={(i, t, dummy, boost) => {
            const ang = t * (0.32 + i * 0.05) * speedMult + i * 1.6;
            const cx = 22.0 + (i % 2 === 0 ? -0.5 : 0.7);
            const cz = i < 2 ? -6.8 : 7.2;
            const rx = 1.5;
            const rz = 2.2;
            const x = cx + Math.cos(ang) * rx;
            const z = cz + Math.sin(ang) * rz;
            const dx = -Math.sin(ang) * rx;
            const dz = Math.cos(ang) * rz;
            const bob = Math.sin(t * 3.0 * speedMult + i) * 0.025;
            dummy.position.set(x, WATER_LEVEL + 0.01 + bob + boost * 0.35, z);
            dummy.rotation.set(0, Math.atan2(dx, dz) + boost * Math.PI * 2, 0);
            dummy.scale.set(1.15, 1.15, 1.15);
          }}
        />
      )}

      {/* Circling Bluebirds over Plaza & Lake */}
      {animalPrims.Animal_Bird && (
        <AnimatedInstancedGroup
          primitives={animalPrims.Animal_Bird}
          count={isMobileLite ? 2 : 4}
          updateInstance={(i, t, dummy) => {
            const ang = t * (0.34 + i * 0.04) * speedMult + i * 1.57;
            const cx = i < 2 ? 0.0 : 28.0;
            const cz = i < 2 ? 0.0 : -1.0;
            const r = i < 2 ? 9.0 : 11.0;
            const x = cx + Math.cos(ang) * r;
            const z = cz + Math.sin(ang) * r;
            const dx = -Math.sin(ang) * r;
            const dz = Math.cos(ang) * r;
            const y = 7.4 + Math.sin(t * 1.8 * speedMult + i) * 0.65 + (i % 2) * 1.1;
            dummy.position.set(x, y, z);
            dummy.rotation.set(0, Math.atan2(dx, dz), 0.22);
            dummy.scale.set(1.6, 1.6, 1.6);
          }}
        />
      )}

      {/* 2 Grazing Deer on the Park Hills (click to greet!) */}
      {animalPrims.Animal_Deer && (
        <AnimatedInstancedGroup
          primitives={animalPrims.Animal_Deer}
          count={2}
          boostUntilRef={deerBoostRef}
          onClickIndex={(i) => {
            deerBoostRef.current[i] = performance.now() + 700;
            onInteractAnimal("deer");
          }}
          updateInstance={(i, t, dummy, boost) => {
            const ang = t * 0.16 * speedMult + i * Math.PI;
            const cx = i === 0 ? 44.5 : 44.5;
            const cz = i === 0 ? -10.2 : 10.5;
            const x = cx + Math.cos(ang) * 2.4;
            const z = cz + Math.sin(ang) * 2.0;
            const dx = -Math.sin(ang) * 2.4;
            const dz = Math.cos(ang) * 2.0;
            dummy.position.set(x, getTerrainHeight(x, z) + boost * 0.45, z);
            dummy.rotation.set(0, Math.atan2(dx, dz), 0);
            dummy.scale.set(1, 1, 1);
          }}
        />
      )}
    </>
  );
}
