"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createSoftGlowSpriteTexture } from "../level/canvas-textures";

export function computeNightFactor(timeOfDay: number): number {
  const h = ((timeOfDay % 24) + 24) % 24;
  // Day: 7.5 .. 17.5 -> 0, Sunset: 17.5..20.5 -> 0..1, Night: 20.5..4.5 -> 1, Dawn: 4.5..7.5 -> 1..0
  if (h >= 7.5 && h <= 17.5) return 0;
  if (h > 17.5 && h < 20.5) return (h - 17.5) / 3.0;
  if (h > 4.5 && h < 7.5) return 1 - (h - 4.5) / 3.0;
  return 1;
}

const CLOUD_SEEDS = [
  { x: -14, y: 12.8, z: -22, s: 1.5, speed: 0.34 },
  { x: 4, y: 14.2, z: -20, s: 1.7, speed: 0.28 },
  { x: 22, y: 13.0, z: -21, s: 1.55, speed: 0.32 },
  { x: 42, y: 14.5, z: -16, s: 1.5, speed: 0.26 },
  { x: -6, y: 17.0, z: -6, s: 1.4, speed: 0.3 },
  { x: 18, y: 18.0, z: -2, s: 1.6, speed: 0.27 },
  { x: 40, y: 15.8, z: 4, s: 1.45, speed: 0.33 },
  { x: 10, y: 16.8, z: 16, s: 1.55, speed: 0.29 },
];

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
  const cloudMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const starMatRef = useRef<THREE.PointsMaterial>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const sunGroupRef = useRef<THREE.Group>(null);
  const moonGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const skyMeshRef = useRef<THREE.Mesh>(null);

  const cloudSeeds = useMemo(
    () => (isMobileLite ? CLOUD_SEEDS.filter((_, i) => i % 2 === 0) : CLOUD_SEEDS),
    [isMobileLite]
  );
  const puffsPerCloud = 3;
  const totalPuffs = cloudSeeds.length * puffsPerCloud;

  const {
    skyGeo,
    skyMat,
    cloudGeo,
    sunGeo,
    sunMat,
    moonGeo,
    moonMat,
    starGeo,
    glowTex,
  } = useMemo(() => {
    const sDomeGeo = new THREE.SphereGeometry(148, 16, 10);
    const sPos = sDomeGeo.attributes.position;
    const sColors = new Float32Array(sPos.count * 3);
    sDomeGeo.setAttribute("color", new THREE.BufferAttribute(sColors, 3));
    const sDomeMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    const cGeo = new THREE.SphereGeometry(1.4, 8, 6);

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

    const starCount = isMobileLite ? 110 : 220;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const phi = ((i * 137.508) % 360) * (Math.PI / 180);
      const theta = Math.acos(0.18 + ((i * 0.6180339) % 0.8));
      const r = 112;
      positions[i * 3] = 18 + r * Math.sin(theta) * Math.cos(phi);
      positions[i * 3 + 1] = r * Math.cos(theta);
      positions[i * 3 + 2] = r * Math.sin(theta) * Math.sin(phi);
    }
    const stGeo = new THREE.BufferGeometry();
    stGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const gTex = createSoftGlowSpriteTexture();

    return {
      skyGeo: sDomeGeo,
      skyMat: sDomeMat,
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
      skyMat.dispose();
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
    skyMat,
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
      zenithDay: new THREE.Color("#2563EB"),
      midDay: new THREE.Color("#60B8F7"),
      horizonDay: new THREE.Color("#D8F1FF"),

      zenithSunset: new THREE.Color("#4338CA"),
      midSunset: new THREE.Color("#F97316"),
      horizonSunset: new THREE.Color("#FDE68A"),

      zenithNight: new THREE.Color("#04091A"),
      midNight: new THREE.Color("#0F172A"),
      horizonNight: new THREE.Color("#1E293B"),

      fogDay: new THREE.Color("#CBE8FF"),
      fogSunset: new THREE.Color("#FDBA74"),
      fogNight: new THREE.Color("#1E293B"),

      sunColDay: new THREE.Color("#FFFBEB"),
      sunColSunset: new THREE.Color("#FDBA74"),
      moonCol: new THREE.Color("#93C5FD"),

      cloudDay: new THREE.Color("#FFFFFF"),
      cloudSunset: new THREE.Color("#FED7AA"),
      cloudNight: new THREE.Color("#334155"),
      cloudEmissiveDay: new THREE.Color("#E2E8F0"),
      cloudEmissiveSunset: new THREE.Color("#FB923C"),
      cloudEmissiveNight: new THREE.Color("#1E293B"),

      hemiSkyDay: new THREE.Color("#F0F9FF"),
      hemiSkyNight: new THREE.Color("#475569"),
      hemiGroundDay: new THREE.Color("#94A3B8"),
      hemiGroundNight: new THREE.Color("#0F172A"),

      tmpZenith: new THREE.Color(),
      tmpMid: new THREE.Color(),
      tmpHorizon: new THREE.Color(),
      tmpVertex: new THREE.Color(),
      tmpFog: new THREE.Color(),
      tmpCloud: new THREE.Color(),
      tmpCloudEm: new THREE.Color(),
    }),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const lastSkySignatureRef = useRef("");
  const puffOffsets = useMemo(
    () => [
      { dx: -1.45, dy: -0.15, dz: 0.1, sx: 1.0, sy: 0.72, sz: 0.88 },
      { dx: 0.0, dy: 0.35, dz: 0.0, sx: 1.35, sy: 0.92, sz: 1.0 },
      { dx: 1.5, dy: -0.1, dz: -0.15, sx: 1.05, sy: 0.75, sz: 0.9 },
    ],
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const h = ((timeOfDay % 24) + 24) % 24;
    const nightFactor = computeNightFactor(h);

    const sunsetPeak = Math.exp(-Math.pow((h - 18.8) / 1.4, 2));
    const sunrisePeak = Math.exp(-Math.pow((h - 6.3) / 1.3, 2));
    const golden = Math.min(1, sunsetPeak + sunrisePeak);

    // 3-band Sky Dome vertex color gradient (only re-uploaded when time changes noticeably)
    const skySig = `${nightFactor.toFixed(3)}_${golden.toFixed(3)}`;
    const skyMesh = skyMeshRef.current;
    if (skySig !== lastSkySignatureRef.current && skyMesh) {
      lastSkySignatureRef.current = skySig;
      colors.tmpZenith
        .copy(colors.zenithDay)
        .lerp(colors.zenithSunset, golden * 0.8)
        .lerp(colors.zenithNight, nightFactor);
      colors.tmpMid
        .copy(colors.midDay)
        .lerp(colors.midSunset, golden * 0.82)
        .lerp(colors.midNight, nightFactor);
      colors.tmpHorizon
        .copy(colors.horizonDay)
        .lerp(colors.horizonSunset, golden * 0.78)
        .lerp(colors.horizonNight, nightFactor);

      const posAttr = skyMesh.geometry.attributes.position as THREE.BufferAttribute;
      const colAttr = skyMesh.geometry.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const ny = Math.max(0, Math.min(1, posAttr.getY(i) / 148));
        if (ny < 0.35) {
          colors.tmpVertex.copy(colors.tmpHorizon).lerp(colors.tmpMid, ny / 0.35);
        } else {
          colors.tmpVertex
            .copy(colors.tmpMid)
            .lerp(colors.tmpZenith, (ny - 0.35) / 0.65);
        }
        colAttr.setXYZ(i, colors.tmpVertex.r, colors.tmpVertex.g, colors.tmpVertex.b);
      }
      colAttr.needsUpdate = true;
    }

    colors.tmpFog
      .copy(colors.fogDay)
      .lerp(colors.fogSunset, golden * 0.72)
      .lerp(colors.fogNight, nightFactor);

    bgColorRef.current?.copy(colors.tmpMid);
    fogRef.current?.color.copy(colors.tmpFog);

    colors.tmpCloud
      .copy(colors.cloudDay)
      .lerp(colors.cloudSunset, golden * 0.65)
      .lerp(colors.cloudNight, nightFactor);
    colors.tmpCloudEm
      .copy(colors.cloudEmissiveDay)
      .lerp(colors.cloudEmissiveSunset, golden * 0.6)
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
      hemiRef.current.intensity = THREE.MathUtils.lerp(0.95, 0.36, nightFactor);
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
        dirRef.current.intensity = THREE.MathUtils.lerp(1.35, 0.32, nightFactor);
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
        const span = 96;
        const cx = ((((c.x + 28 + motionT * c.speed) % span) + span) % span) - 28;
        for (const p of puffOffsets) {
          dummy.position.set(
            cx + p.dx * c.s,
            c.y + p.dy * c.s,
            c.z + p.dz * c.s
          );
          dummy.rotation.set(0, 0, 0);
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
      <fog ref={fogRef} attach="fog" args={["#CBE8FF", 48, 148]} />

      {/* Procedural 3-Band Gradient Sky Dome */}
      <mesh ref={skyMeshRef} geometry={skyGeo} material={skyMat} position={[18, 0, 0]} />

      <hemisphereLight ref={hemiRef} args={["#F0F9FF", "#94A3B8", 0.95]} />
      <directionalLight
        ref={dirRef}
        position={[18, 26, 14]}
        intensity={1.35}
        color="#FFFBEB"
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

      <instancedMesh
        ref={cloudsRef}
        args={[cloudGeo, undefined, totalPuffs]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          ref={cloudMatRef}
          color="#FFFFFF"
          emissive="#E2E8F0"
          emissiveIntensity={0.22}
          roughness={0.85}
          metalness={0}
        />
      </instancedMesh>
    </>
  );
}
