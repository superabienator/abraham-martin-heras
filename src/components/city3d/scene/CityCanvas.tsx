"use client";

import React, { Component, Suspense, useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import type { CVData } from "@/data/cv-data";
import { PLAYER_EYE_HEIGHT, ZONE_TELEPORTS } from "../level/map-grid";
import type {
  FaceState,
  HotspotDef,
  InteractiveWorldObjectDef,
  PlayerTelemetry,
  ZoneId,
} from "../level/types";
import { CityWorld, type UrbanObjectKind } from "./CityWorld";
import type { AnimalKind } from "./LivingWorld";
import type { FireBoltRequest } from "./BugHuntSystem";
import { computeNightFactor } from "./SkyAndAtmosphere";
import { PostProcessingRig } from "./PostProcessingRig";
import {
  FpsController,
  type AuditCameraPose,
  type MobileDriveInput,
  type TeleportCommand,
} from "./FpsController";

interface SceneErrorBoundaryState {
  error: Error | null;
}

class SceneErrorBoundary extends Component<
  { children: React.ReactNode },
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): SceneErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("[CityCanvas] Scene render error:", error);
  }

  render() {
    if (this.state.error) {
      return (
        <mesh position={[0, 1.5, -2]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial color="#EF4444" />
        </mesh>
      );
    }
    return this.props.children;
  }
}

function SceneFallbackFloor() {
  return (
    <>
      <color attach="background" args={["#93D5FA"]} />
      <hemisphereLight args={["#FFFFFF", "#64748B", 1.1]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#CBD5E1" />
      </mesh>
    </>
  );
}

interface CityCanvasProps {
  cv: CVData;
  language: "es" | "en";
  isModalOpen: boolean;
  isWelcomeOpen: boolean;
  reducedMotion: boolean;
  isMobileLite: boolean;
  fxEnabled: boolean;
  timeOfDay: number;
  manualLampsOn: boolean | null;
  activeHotspotId: string | null;
  teleportCommand: TeleportCommand | null;
  telemetryRef: React.MutableRefObject<PlayerTelemetry>;
  mobileInputRef: React.MutableRefObject<MobileDriveInput>;
  canvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  fireQueueRef: React.MutableRefObject<FireBoltRequest[]>;
  bugResetNonce: number;
  auditCameraRef?: React.MutableRefObject<AuditCameraPose | null>;
  onRendererReady?: (ctx: {
    gl: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.Camera;
  }) => void;
  onZoneChange: (zone: ZoneId) => void;
  onTargetHotspotChange: (hotspot: HotspotDef | null) => void;
  onTargetWorldObjectChange: (obj: InteractiveWorldObjectDef | null) => void;
  onFaceStateChange: (face: FaceState) => void;
  onPointerLockChange: (locked: boolean) => void;
  onActivateHotspot: (hotspot: HotspotDef) => void;
  onInteractWorldObject: (obj: InteractiveWorldObjectDef) => void;
  onFireBolt: (req: FireBoltRequest) => void;
  onBugFixed: (fixedCount: number, totalCount: number) => void;
  onInteractAnimal: (kind: AnimalKind) => void;
  onInteractObject: (kind: UrbanObjectKind) => void;
  onSceneRenderStats?: (calls: number, triangles: number) => void;
}

export function CityCanvas({
  cv,
  language,
  isModalOpen,
  isWelcomeOpen,
  reducedMotion,
  isMobileLite,
  fxEnabled,
  timeOfDay,
  manualLampsOn,
  activeHotspotId,
  teleportCommand,
  telemetryRef,
  mobileInputRef,
  canvasRef,
  fireQueueRef,
  bugResetNonce,
  auditCameraRef,
  onRendererReady,
  onZoneChange,
  onTargetHotspotChange,
  onTargetWorldObjectChange,
  onFaceStateChange,
  onPointerLockChange,
  onActivateHotspot,
  onInteractWorldObject,
  onFireBolt,
  onBugFixed,
  onInteractAnimal,
  onInteractObject,
  onSceneRenderStats,
}: CityCanvasProps) {
  const spawn = ZONE_TELEPORTS["plaza-bio"];
  const nightFactor = computeNightFactor(timeOfDay);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const postActive = fxEnabled && !isMobileLite;

  useEffect(() => {
    if (rendererRef.current) {
      rendererRef.current.toneMapping = postActive
        ? THREE.NoToneMapping
        : THREE.ACESFilmicToneMapping;
    }
  }, [postActive]);

  return (
    <Canvas
      dpr={isMobileLite ? [1, 1.25] : [1, 1.5]}
      gl={{
        antialias: !isMobileLite,
        powerPreference: "high-performance",
        toneMapping: postActive ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.0,
      }}
      camera={{
        fov: 62,
        near: 0.1,
        far: 185,
        position: [spawn.x, PLAYER_EYE_HEIGHT, spawn.z],
      }}
      onCreated={({ gl, scene, camera }) => {
        rendererRef.current = gl;
        canvasRef.current = gl.domElement;
        onRendererReady?.({ gl, scene, camera });
      }}
      className="h-full w-full block cursor-crosshair touch-none"
    >
      <SceneErrorBoundary>
        <Suspense fallback={<SceneFallbackFloor />}>
          <CityWorld
            cv={cv}
            language={language}
            activeHotspotId={activeHotspotId}
            reducedMotion={reducedMotion}
            isMobileLite={isMobileLite}
            timeOfDay={timeOfDay}
            manualLampsOn={manualLampsOn}
            fireQueueRef={fireQueueRef}
            bugResetNonce={bugResetNonce}
            onBugFixed={onBugFixed}
            onActivateHotspot={onActivateHotspot}
            onInteractAnimal={onInteractAnimal}
            onInteractObject={onInteractObject}
          />
        </Suspense>
      </SceneErrorBoundary>
      <FpsController
        isModalOpen={isModalOpen}
        isWelcomeOpen={isWelcomeOpen}
        reducedMotion={reducedMotion}
        teleportCommand={teleportCommand}
        telemetryRef={telemetryRef}
        mobileInputRef={mobileInputRef}
        auditCameraRef={auditCameraRef}
        onZoneChange={onZoneChange}
        onTargetHotspotChange={onTargetHotspotChange}
        onTargetWorldObjectChange={onTargetWorldObjectChange}
        onFaceStateChange={onFaceStateChange}
        onPointerLockChange={onPointerLockChange}
        onInteract={onActivateHotspot}
        onInteractWorldObject={onInteractWorldObject}
        onFireBolt={onFireBolt}
      />
      {fxEnabled && !isMobileLite && (
        <PostProcessingRig
          nightFactor={nightFactor}
          onSceneRenderStats={onSceneRenderStats}
        />
      )}
    </Canvas>
  );
}
