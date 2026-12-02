"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { BUG_SPAWNS, getTerrainHeight } from "../level/map-grid";
import { disposePrimitives, extractPrimitives } from "./CityWorld";
import { soundEngine } from "../audio/SoundEngine";

export interface FireBoltRequest {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
}

interface ActiveBolt {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

interface ActiveSpark {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export function BugHuntSystem({
  fireQueueRef,
  resetNonce,
  reducedMotion,
  onBugFixed,
}: {
  fireQueueRef: React.MutableRefObject<FireBoltRequest[]>;
  resetNonce: number;
  reducedMotion: boolean;
  onBugFixed: (fixedCount: number, totalCount: number) => void;
}) {
  const gBug = useGLTF("/models/bug_enemy.glb", false, true);
  const bugPrims = useMemo(() => extractPrimitives(gBug.scene), [gBug.scene]);

  useEffect(() => {
    return () => {
      disposePrimitives(bugPrims);
    };
  }, [bugPrims]);

  const bugMeshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const boltInstRef = useRef<THREE.InstancedMesh>(null);
  const sparkInstRef = useRef<THREE.InstancedMesh>(null);

  const { boltGeo, boltMat, sparkGeo, sparkMat } = useMemo(() => {
    const bGeo = new THREE.SphereGeometry(0.11, 8, 6);
    bGeo.scale(1, 1, 2.4);
    const bMat = new THREE.MeshBasicMaterial({ color: "#22D3EE" });
    const sGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const sMat = new THREE.MeshBasicMaterial({ color: "#10B981" });
    return { boltGeo: bGeo, boltMat: bMat, sparkGeo: sGeo, sparkMat: sMat };
  }, []);

  useEffect(() => {
    return () => {
      boltGeo.dispose();
      boltMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
    };
  }, [boltGeo, boltMat, sparkGeo, sparkMat]);

  const MAX_BOLTS = 8;
  const MAX_SPARKS = 24;

  const fixedFlagsRef = useRef<boolean[]>(BUG_SPAWNS.map(() => false));
  const bugPositionsRef = useRef<THREE.Vector3[]>(
    BUG_SPAWNS.map((b) => new THREE.Vector3(b.x, getTerrainHeight(b.x, b.z), b.z))
  );
  const boltsRef = useRef<ActiveBolt[]>(
    Array.from({ length: MAX_BOLTS }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
    }))
  );
  const sparksRef = useRef<ActiveSpark[]>(
    Array.from({ length: MAX_SPARKS }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.45,
    }))
  );

  useEffect(() => {
    fixedFlagsRef.current = BUG_SPAWNS.map(() => false);
    onBugFixed(0, BUG_SPAWNS.length);
  }, [resetNonce, onBugFixed]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const finalMat = useMemo(() => new THREE.Matrix4(), []);
  const lookTarget = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();
    const moveMult = reducedMotion ? 0.15 : 1.0;

    // 1. Drain newly fired bolts
    while (fireQueueRef.current.length > 0) {
      const req = fireQueueRef.current.shift();
      if (!req) break;
      soundEngine.playLaserBolt();
      const slot = boltsRef.current.find((b) => !b.active) ?? boltsRef.current[0];
      slot.active = true;
      slot.pos.set(req.ox, req.oy, req.oz);
      slot.vel.set(req.dx, req.dy, req.dz).normalize().multiplyScalar(32.0);
      slot.life = 1.3;
    }

    // 2. Update Bug patrol positions & hide fixed bugs
    for (let i = 0; i < BUG_SPAWNS.length; i++) {
      const sp = BUG_SPAWNS[i];
      const isFixed = fixedFlagsRef.current[i];

      if (isFixed) {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0, 0, 0);
      } else {
        const ang = t * sp.speed * moveMult + i * 1.1;
        const bx = sp.x + Math.cos(ang) * sp.patrolRadius;
        const bz = sp.z + Math.sin(ang) * sp.patrolRadius;
        const hop = Math.abs(Math.sin(t * 4.5 * moveMult + i)) * 0.14;
        const deckLift = sp.id === "bug-10" ? 0.08 : 0;
        const by = getTerrainHeight(bx, bz) + hop + deckLift;
        bugPositionsRef.current[i].set(bx, by + 0.34, bz);

        const dx = -Math.sin(ang) * sp.patrolRadius;
        const dz = Math.cos(ang) * sp.patrolRadius;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, Math.atan2(dx, dz), 0);
        dummy.scale.set(1.05, 1.05, 1.05);
      }

      dummy.updateMatrix();
      for (let p = 0; p < bugPrims.length; p++) {
        const inst = bugMeshRefs.current[p];
        if (!inst) continue;
        finalMat.multiplyMatrices(dummy.matrix, bugPrims[p].matrix);
        inst.setMatrixAt(i, finalMat);
      }
    }
    for (let p = 0; p < bugPrims.length; p++) {
      const inst = bugMeshRefs.current[p];
      if (inst) inst.instanceMatrix.needsUpdate = true;
    }

    // 3. Advance Code Bolts & detect hits against alive bugs
    const boltInst = boltInstRef.current;
    for (let bIdx = 0; bIdx < MAX_BOLTS; bIdx++) {
      const bolt = boltsRef.current[bIdx];
      if (bolt.active) {
        bolt.pos.addScaledVector(bolt.vel, dt);
        bolt.life -= dt;
        if (bolt.life <= 0) {
          bolt.active = false;
        } else {
          for (let i = 0; i < BUG_SPAWNS.length; i++) {
            if (fixedFlagsRef.current[i]) continue;
            if (bolt.pos.distanceToSquared(bugPositionsRef.current[i]) < 0.92 * 0.92) {
              fixedFlagsRef.current[i] = true;
              bolt.active = false;
              const fixedNow = fixedFlagsRef.current.filter(Boolean).length;
              onBugFixed(fixedNow, BUG_SPAWNS.length);
              soundEngine.playBugFixed(fixedNow === BUG_SPAWNS.length);

              // Spawn 8 emerald sparks at hit point
              let spawned = 0;
              for (const spark of sparksRef.current) {
                if (!spark.active && spawned < 8) {
                  spark.active = true;
                  spark.pos.copy(bugPositionsRef.current[i]);
                  const phi = (spawned / 8) * Math.PI * 2;
                  spark.vel.set(Math.cos(phi) * 3.4, 2.4 + (spawned % 3) * 0.8, Math.sin(phi) * 3.4);
                  spark.life = 0.45;
                  spark.maxLife = 0.45;
                  spawned++;
                }
              }
              break;
            }
          }
        }
      }

      if (boltInst) {
        if (bolt.active) {
          dummy.position.copy(bolt.pos);
          lookTarget.copy(bolt.pos).add(bolt.vel);
          dummy.lookAt(lookTarget);
          dummy.scale.set(1, 1, 1);
        } else {
          dummy.position.set(0, -50, 0);
          dummy.scale.set(0, 0, 0);
        }
        dummy.updateMatrix();
        boltInst.setMatrixAt(bIdx, dummy.matrix);
      }
    }
    if (boltInst) boltInst.instanceMatrix.needsUpdate = true;

    // 4. Advance Emerald "FIXED" Sparks
    const sparkInst = sparkInstRef.current;
    for (let sIdx = 0; sIdx < MAX_SPARKS; sIdx++) {
      const spk = sparksRef.current[sIdx];
      if (spk.active) {
        spk.vel.y -= 9.5 * dt;
        spk.pos.addScaledVector(spk.vel, dt);
        spk.life -= dt;
        if (spk.life <= 0) spk.active = false;
      }
      if (sparkInst) {
        if (spk.active) {
          const s = Math.max(0.01, spk.life / spk.maxLife);
          dummy.position.copy(spk.pos);
          dummy.rotation.set(t * 6 + sIdx, t * 5, 0);
          dummy.scale.set(s, s, s);
        } else {
          dummy.position.set(0, -50, 0);
          dummy.scale.set(0, 0, 0);
        }
        dummy.updateMatrix();
        sparkInst.setMatrixAt(sIdx, dummy.matrix);
      }
    }
    if (sparkInst) sparkInst.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      {bugPrims.map((prim, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            bugMeshRefs.current[idx] = el;
          }}
          args={[prim.geometry, prim.material, BUG_SPAWNS.length]}
          frustumCulled={false}
        />
      ))}
      <instancedMesh
        ref={boltInstRef}
        args={[boltGeo, boltMat, MAX_BOLTS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={sparkInstRef}
        args={[sparkGeo, sparkMat, MAX_SPARKS]}
        frustumCulled={false}
      />
    </>
  );
}
