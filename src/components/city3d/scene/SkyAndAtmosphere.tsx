"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createProceduralSkyTexture,
  createSoftGlowSpriteTexture,
} from "../level/canvas-textures";

export function computeNightFactor(timeOfDay: number): number {
  const h = ((timeOfDay % 24) + 24) % 24;
  // Day: 7.5 .. 17.5 -> 0, Sunset: 17.5..20.5 -> 0..1, Night: 20.5..4.5 -> 1, Dawn: 4.5..7.5 -> 1..0
  if (h >= 7.5 && h <= 17.5) return 0;
  if (h > 17.5 && h < 20.5) return (h - 17.5) / 3.0;
  if (h > 4.5 && h < 7.5) return 1 - (h - 4.5) / 3.0;
  return 1;
}

const CLOUD_SEEDS = [
  { x: -18, y: 13.8, z: -26, s: 1.55, speed: 0.32, yaw: 0.2 },
  { x: 2, y: 15.2, z: -24, s: 1.85, speed: 0.25, yaw: -0.3 },
  { x: 20, y: 13.6, z: -23, s: 1.65, speed: 0.29, yaw: 0.5 },
  { x: 40, y: 15.6, z: -19, s: 1.7, speed: 0.24, yaw: -0.2 },
  { x: 56, y: 14.5, z: -8, s: 1.5, speed: 0.28, yaw: 0.7 },
  { x: -12, y: 18.2, z: -9, s: 1.45, speed: 0.34, yaw: -0.5 },
  { x: 10, y: 19.6, z: -4, s: 1.75, speed: 0.27, yaw: 0.1 },
  { x: 32, y: 17.8, z: 2, s: 1.6, speed: 0.31, yaw: 0.4 },
  { x: 52, y: 19.2, z: 8, s: 1.55, speed: 0.26, yaw: -0.6 },
  { x: -20, y: 16.4, z: 12, s: 1.45, speed: 0.3, yaw: 0.3 },
  { x: 4, y: 17.4, z: 20, s: 1.7, speed: 0.28, yaw: -0.4 },
  { x: 26, y: 15.8, z: 22, s: 1.55, speed: 0.33, yaw: 0.6 },
  { x: 46, y: 16.8, z: 21, s: 1.65, speed: 0.25, yaw: -0.1 },
  { x: 16, y: 22.0, z: -14, s: 1.95, speed: 0.21, yaw: 0.35 },
];

function buildCumulusLobeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 9, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colArr = new Float32Array(pos.count * 3);
  const cTop = new THREE.Color("#FFFFFF");
  const cMid = new THREE.Color("#F3F7FC");
  const cBottom = new THREE.Color("#BBD2EB");
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Flatten cumulus underside & puff crown slightly
    const sculptedY = y < 0 ? y * 0.42 : y * 1.06;
    pos.setXYZ(i, x, sculptedY, z);

    const hNorm = Math.max(0, Math.min(1, (sculptedY + 0.42) / 1.48));
    if (hNorm < 0.45) {
      tmp.copy(cBottom).lerp(cMid, hNorm / 0.45);
    } else {
      tmp.copy(cMid).lerp(cTop, (hNorm - 0.45) / 0.55);
    }
    colArr[i * 3] = tmp.r;
    colArr[i * 3 + 1] = tmp.g;
    colArr[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  geo.computeVertexNormals();
  return geo;
}

export function SkyAndAtmosphere({
  timeOfDay,
  isMobileLite,
  reducedMotion,
}: {
  timeOfDay: number;
  isMobileLite: boolean;
  reducedMotion: boolean;
}) {
  const bgColorRef = useRef<THREE.Color>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const skyMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const cloudMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const starMatRef = useRef<THREE.PointsMaterial>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const sunGroupRef = useRef<THREE.Group>(null);
  const moonGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const skyMeshRef = useRef<THREE.Mesh>(null);
  const activeSkyPresetRef = useRef<"day" | "sunset" | "night">("day");

  const cloudSeeds = useMemo(
    () => (isMobileLite ? CLOUD_SEEDS.filter((_, i) => i % 2 === 0) : CLOUD_SEEDS),
    [isMobileLite]
  );

  // 6 asymmetric lobes per cumulus cloud (tall center + shoulders + trailing puffs + back volume)
  const puffOffsets = useMemo(
    () => [
      { dx: 0.0, dy: 0.52, dz: 0.0, sx: 1.38, sy: 1.12, sz: 1.18 },
      { dx: -1.18, dy: 0.06, dz: 0.18, sx: 1.05, sy: 0.82, sz: 0.96 },
      { dx: 1.24, dy: 0.14, dz: -0.14, sx: 1.12, sy: 0.88, sz: 1.02 },
      { dx: -2.05, dy: -0.14, dz: -0.12, sx: 0.78, sy: 0.58, sz: 0.78 },
      { dx: 2.1, dy: -0.12, dz: 0.16, sx: 0.82, sy: 0.62, sz: 0.8 },
      { dx: 0.25, dy: 0.18, dz: -0.82, sx: 1.02, sy: 0.78, sz: 0.88 },
    ],
    []
  );
  const totalPuffs = cloudSeeds.length * puffOffsets.length;

  const {
    skyGeo,
    skyTextures,
    cloudGeo,
    sunGeo,
    sunMat,
    moonGeo,
    moonMat,
    starGeo,
    glowTex,
  } = useMemo(() => {
    const sDomeGeo = new THREE.SphereGeometry(148, 24, 16);
    const sTex = {
      day: createProceduralSkyTexture("day"),
      sunset: createProceduralSkyTexture("sunset"),
      night: createProceduralSkyTexture("night"),
    };

    const cGeo = buildCumulusLobeGeometry();

    const sGeo = new THREE.SphereGeometry(2.6, 16, 12);
    const sMat = new THREE.MeshBasicMaterial({
      color: "#FEF3C7",
      fog: false,
      toneMapped: false,
    });

    const mGeo = new THREE.SphereGeometry(2.0, 16, 12);
    const mMat = new THREE.MeshBasicMaterial({
      color: "#E2E8F0",
      fog: false,
      toneMapped: false,
    });

    const starCount = isMobileLite ? 120 : 240;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const phi = ((i * 137.508) % 360) * (Math.PI / 180);
      const theta = Math.acos(0.18 + ((i * 0.6180339) % 0.8));
      const r = 116;
      positions[i * 3] = 18 + r * Math.sin(theta) * Math.cos(phi);
      positions[i * 3 + 1] = r * Math.cos(theta);
      positions[i * 3 + 2] = r * Math.sin(theta) * Math.sin(phi);
    }
    const stGeo = new THREE.BufferGeometry();
    stGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const gTex = createSoftGlowSpriteTexture();

    return {
      skyGeo: sDomeGeo,
      skyTextures: sTex,
      cloudGeo: cGeo,
      sunGeo: sGeo,
      sunMat: sMat,
      moonGeo: mGeo,
      moonMat: mMat,
      starGeo: stGeo,
      glowTex: gTex,
    };
  }, [isMobileLite]);

  useEffect(() => {
    return () => {
      skyGeo.dispose();
      skyTextures.day.dispose();
      skyTextures.sunset.dispose();
      skyTextures.night.dispose();
      cloudGeo.dispose();
      sunGeo.dispose();
      sunMat.dispose();
      moonGeo.dispose();
      moonMat.dispose();
      starGeo.dispose();
      glowTex.dispose();
    };
  }, [
    skyGeo,
    skyTextures,
    cloudGeo,
    sunGeo,
    sunMat,
    moonGeo,
    moonMat,
    starGeo,
    glowTex,
  ]);

  const colors = useMemo(
    () => ({
      bgDay: new THREE.Color("#60B8F7"),
      bgSunset: new THREE.Color("#F97316"),
      bgNight: new THREE.Color("#0F172A"),

      fogDay: new THREE.Color("#D4ECFF"),
      fogSunset: new THREE.Color("#FCD5A8"),
      fogNight: new THREE.Color("#172033"),

      sunColDay: new THREE.Color("#FFF7E0"),
      sunColSunset: new THREE.Color("#FDBA74"),
      moonCol: new THREE.Color("#93C5FD"),

      cloudDay: new THREE.Color("#FFFFFF"),
      cloudSunset: new THREE.Color("#FED7AA"),
      cloudNight: new THREE.Color("#334155"),
      cloudEmissiveDay: new THREE.Color("#E2E8F0"),
      cloudEmissiveSunset: new THREE.Color("#FB923C"),
      cloudEmissiveNight: new THREE.Color("#1E293B"),

      hemiSkyDay: new THREE.Color("#E6F4FF"),
      hemiSkyNight: new THREE.Color("#475569"),
      hemiGroundDay: new THREE.Color("#9E8F7A"),
      hemiGroundNight: new THREE.Color("#0F172A"),

      skyTintWarm: new THREE.Color("#FFE9CF"),
      skyTintCool: new THREE.Color("#FFFFFF"),

      tmpBg: new THREE.Color(),
      tmpFog: new THREE.Color(),
      tmpCloud: new THREE.Color(),
      tmpCloudEm: new THREE.Color(),
      tmpSkyTint: new THREE.Color(),
    }),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const h = ((timeOfDay % 24) + 24) % 24;
    const nightFactor = computeNightFactor(h);

    const sunsetPeak = Math.exp(-Math.pow((h - 18.8) / 1.4, 2));
    const sunrisePeak = Math.exp(-Math.pow((h - 6.3) / 1.3, 2));
    const golden = Math.min(1, sunsetPeak + sunrisePeak);

    const targetPreset: "day" | "sunset" | "night" =
      nightFactor > 0.65 ? "night" : golden > 0.38 ? "sunset" : "day";

    if (skyMatRef.current) {
      if (activeSkyPresetRef.current !== targetPreset) {
        activeSkyPresetRef.current = targetPreset;
        skyMatRef.current.map = skyTextures[targetPreset];
        skyMatRef.current.needsUpdate = true;
      }
      colors.tmpSkyTint
        .copy(colors.skyTintCool)
        .lerp(colors.skyTintWarm, targetPreset === "day" ? golden * 0.65 : 0);
      skyMatRef.current.color.copy(colors.tmpSkyTint);
    }

    if (skyMeshRef.current && !reducedMotion) {
      skyMeshRef.current.rotation.y = t * 0.0045;
    }

    colors.tmpBg
      .copy(colors.bgDay)
      .lerp(colors.bgSunset, golden * 0.78)
      .lerp(colors.bgNight, nightFactor);
    colors.tmpFog
      .copy(colors.fogDay)
      .lerp(colors.fogSunset, golden * 0.72)
      .lerp(colors.fogNight, nightFactor);

    bgColorRef.current?.copy(colors.tmpBg);
    fogRef.current?.color.copy(colors.tmpFog);

    colors.tmpCloud
      .copy(colors.cloudDay)
      .lerp(colors.cloudSunset, golden * 0.65)
      .lerp(colors.cloudNight, nightFactor);
    colors.tmpCloudEm
      .copy(colors.cloudEmissiveDay)
      .lerp(colors.cloudEmissiveSunset, golden * 0.55)
      .lerp(colors.cloudEmissiveNight, nightFactor);

    if (cloudMatRef.current) {
      cloudMatRef.current.color.copy(colors.tmpCloud);
      cloudMatRef.current.emissive.copy(colors.tmpCloudEm);
    }

    const sunAngle = ((h - 6.0) / 14.0) * Math.PI;
    const sunX = 10 + Math.cos(sunAngle) * 32;
    const sunY = Math.sin(sunAngle) * 36;
    const sunZ = -28;

    if (sunGroupRef.current) {
      sunGroupRef.current.position.set(sunX, sunY, sunZ);
      sunGroupRef.current.visible = sunY > -4;
    }

    const nightHour = h >= 20 ? h - 20 : h + 4;
    const moonAngle = (nightHour / 10.0) * Math.PI;
    const moonX = 8 + Math.cos(moonAngle) * 28;
    const moonY = Math.sin(moonAngle) * 24;
    if (moonGroupRef.current) {
      moonGroupRef.current.position.set(moonX, moonY, -28);
      moonGroupRef.current.visible = moonY > -3 && nightFactor > 0.15;
    }

    if (starMatRef.current) {
      const twinkle = reducedMotion ? 1 : 0.88 + Math.sin(t * 2.1) * 0.12;
      starMatRef.current.opacity =
        Math.max(0, (nightFactor - 0.35) / 0.65) * 0.94 * twinkle;
    }

    if (hemiRef.current) {
      hemiRef.current.color
        .copy(colors.hemiSkyDay)
        .lerp(colors.hemiSkyNight, nightFactor);
      hemiRef.current.groundColor
        .copy(colors.hemiGroundDay)
        .lerp(colors.hemiGroundNight, nightFactor);
      hemiRef.current.intensity = THREE.MathUtils.lerp(0.92, 0.36, nightFactor);
    }

    if (dirRef.current) {
      if (nightFactor < 0.7) {
        dirRef.current.position.set(
          Math.max(-30, Math.min(48, sunX * 0.45)),
          Math.max(12, sunY * 0.45),
          14
        );
        dirRef.current.color
          .copy(colors.sunColDay)
          .lerp(colors.sunColSunset, golden * 0.85);
        dirRef.current.intensity = THREE.MathUtils.lerp(1.32, 0.32, nightFactor);
      } else {
        dirRef.current.position.set(-14, 24, 16);
        dirRef.current.color.copy(colors.moonCol);
        dirRef.current.intensity = 0.48;
      }
    }

    const inst = cloudsRef.current;
    if (inst) {
      const motionT = reducedMotion ? t * 0.1 : t;
      let idx = 0;
      for (const c of cloudSeeds) {
        const span = 104;
        const cx = ((((c.x + 30 + motionT * c.speed) % span) + span) % span) - 30;
        const cosY = Math.cos(c.yaw);
        const sinY = Math.sin(c.yaw);
        for (const p of puffOffsets) {
          const rx = (p.dx * cosY - p.dz * sinY) * c.s;
          const rz = (p.dx * sinY + p.dz * cosY) * c.s;
          dummy.position.set(cx + rx, c.y + p.dy * c.s, c.z + rz);
          dummy.rotation.set(0, c.yaw, 0);
          dummy.scale.set(p.sx * c.s, p.sy * c.s, p.sz * c.s);
          dummy.updateMatrix();
          inst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color ref={bgColorRef} attach="background" args={["#60B8F7"]} />
      <fog ref={fogRef} attach="fog" args={["#D4ECFF", 56, 152]} />

      {/* Procedural Equirectangular Atmospheric Sky Dome */}
      <mesh ref={skyMeshRef} geometry={skyGeo} position={[18, 0, 0]}>
        <meshBasicMaterial
          ref={skyMatRef}
          map={skyTextures.day}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      <hemisphereLight ref={hemiRef} args={["#E6F4FF", "#9E8F7A", 0.92]} />
      <directionalLight
        ref={dirRef}
        position={[18, 26, 14]}
        intensity={1.32}
        color="#FFF7E0"
      />

      <group ref={sunGroupRef}>
        <mesh geometry={sunGeo} material={sunMat} />
        <sprite scale={[14, 14, 1]}>
          <spriteMaterial
            map={glowTex}
            color="#FDE68A"
            transparent
            opacity={0.55}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            fog={false}
          />
        </sprite>
      </group>

      <group ref={moonGroupRef}>
        <mesh geometry={moonGeo} material={moonMat} />
        <sprite scale={[10, 10, 1]}>
          <spriteMaterial
            map={glowTex}
            color="#93C5FD"
            transparent
            opacity={0.45}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            fog={false}
          />
        </sprite>
      </group>

      <points geometry={starGeo}>
        <pointsMaterial
          ref={starMatRef}
          map={glowTex}
          color="#F8FAFC"
          size={1.65}
          transparent
          alphaTest={0.02}
          depthWrite={false}
          opacity={0}
          fog={false}
        />
      </points>

      {/* Sculpted Flat-Bottomed Multi-Lobe Cumulus Clouds (1 instanced draw call) */}
      <instancedMesh
        ref={cloudsRef}
        args={[cloudGeo, undefined, totalPuffs]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          ref={cloudMatRef}
          vertexColors
          color="#FFFFFF"
          emissive="#E2E8F0"
          emissiveIntensity={0.14}
          roughness={0.92}
          metalness={0}
        />
      </instancedMesh>
    </>
  );
}
