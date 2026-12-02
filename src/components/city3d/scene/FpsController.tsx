"use client";

import { useCallback, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  findTargetHotspot,
  findTargetWorldObject,
  resolvePlayerMovement,
} from "../level/collision";
import {
  PLAYER_EYE_HEIGHT,
  ZONE_TELEPORTS,
  getSurfaceKindAt,
  getTerrainHeight,
  getZoneAtPosition,
} from "../level/map-grid";
import type {
  FaceState,
  HotspotDef,
  InteractiveWorldObjectDef,
  PlayerTelemetry,
  ZoneId,
} from "../level/types";
import type { FireBoltRequest } from "./BugHuntSystem";
import { soundEngine } from "../audio/SoundEngine";

export interface TeleportCommand {
  x: number;
  z: number;
  yaw: number;
  nonce: number;
}

export interface MobileDriveInput {
  forward: number;
  strafe: number;
  turn: number;
  lookDeltaX: number;
  lookDeltaY: number;
  lookRateX: number;
  lookRateY: number;
  jump: boolean;
  fire: boolean;
}

export interface AuditCameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

interface FpsControllerProps {
  isModalOpen: boolean;
  isWelcomeOpen: boolean;
  reducedMotion: boolean;
  teleportCommand: TeleportCommand | null;
  telemetryRef: React.MutableRefObject<PlayerTelemetry>;
  mobileInputRef: React.MutableRefObject<MobileDriveInput>;
  auditCameraRef?: React.MutableRefObject<AuditCameraPose | null>;
  onZoneChange: (zone: ZoneId) => void;
  onTargetHotspotChange: (hotspot: HotspotDef | null) => void;
  onTargetWorldObjectChange: (obj: InteractiveWorldObjectDef | null) => void;
  onFaceStateChange: (face: FaceState) => void;
  onPointerLockChange: (locked: boolean) => void;
  onInteract: (hotspot: HotspotDef) => void;
  onInteractWorldObject: (obj: InteractiveWorldObjectDef) => void;
  onFireBolt: (req: FireBoltRequest) => void;
}

export function FpsController({
  isModalOpen,
  isWelcomeOpen,
  reducedMotion,
  teleportCommand,
  telemetryRef,
  mobileInputRef,
  auditCameraRef,
  onZoneChange,
  onTargetHotspotChange,
  onTargetWorldObjectChange,
  onFaceStateChange,
  onPointerLockChange,
  onInteract,
  onInteractWorldObject,
  onFireBolt,
}: FpsControllerProps) {
  const { gl, camera } = useThree();

  const spawn = ZONE_TELEPORTS["plaza-bio"];
  const posRef = useRef({ x: spawn.x, z: spawn.z });
  const groundYRef = useRef(getTerrainHeight(spawn.x, spawn.z));
  const yOffsetRef = useRef(0);
  const velYRef = useRef(0);
  const yawRef = useRef(spawn.yaw);
  const pitchRef = useRef(-0.02);
  const bobRef = useRef(0);
  const keysRef = useRef<Record<string, boolean>>({});
  const isDraggingRef = useRef(false);
  const dragPointerIdRef = useRef<number | null>(null);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const lastTeleportNonce = useRef(-1);
  const lastFireTimeRef = useRef(0);
  const eulerRef = useRef(new THREE.Euler(-0.02, spawn.yaw, 0, "YXZ"));
  const fwdVec = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());
  const upVec = useRef(new THREE.Vector3());

  const lastZoneRef = useRef<ZoneId>("plaza-bio");
  const lastHotspotIdRef = useRef<string | null>(null);
  const currentHotspotRef = useRef<HotspotDef | null>(null);
  const lastWorldObjIdRef = useRef<string | null>(null);
  const currentWorldObjRef = useRef<InteractiveWorldObjectDef | null>(null);
  const lastStepCycleRef = useRef(0);
  const lastFaceRef = useRef<FaceState>("idle");
  const turnTimerRef = useRef(0);
  const turnDirRef = useRef<FaceState>("idle");

  const triggerFire = useCallback(() => {
    const now = performance.now();
    if (now - lastFireTimeRef.current < 210) return;
    lastFireTimeRef.current = now;

    camera.getWorldDirection(fwdVec.current);
    rightVec.current.set(1, 0, 0).applyQuaternion(camera.quaternion);
    upVec.current.set(0, 1, 0).applyQuaternion(camera.quaternion);

    const ox =
      camera.position.x +
      rightVec.current.x * 0.22 -
      upVec.current.x * 0.16 +
      fwdVec.current.x * 0.45;
    const oy =
      camera.position.y +
      rightVec.current.y * 0.22 -
      upVec.current.y * 0.16 +
      fwdVec.current.y * 0.45;
    const oz =
      camera.position.z +
      rightVec.current.z * 0.22 -
      upVec.current.z * 0.16 +
      fwdVec.current.z * 0.45;

    onFireBolt({
      ox,
      oy,
      oz,
      dx: fwdVec.current.x,
      dy: fwdVec.current.y,
      dz: fwdVec.current.z,
    });
  }, [camera, onFireBolt]);

  // Apply fast-travel teleport target state (camera synced in useFrame)
  useEffect(() => {
    if (!teleportCommand || teleportCommand.nonce === lastTeleportNonce.current) {
      return;
    }
    lastTeleportNonce.current = teleportCommand.nonce;
    posRef.current.x = teleportCommand.x;
    posRef.current.z = teleportCommand.z;
    groundYRef.current = getTerrainHeight(teleportCommand.x, teleportCommand.z);
    yOffsetRef.current = 0;
    velYRef.current = 0;
    yawRef.current = teleportCommand.yaw;
    pitchRef.current = -0.02;
  }, [teleportCommand]);

  // Keyboard, pointer lock, drag-look & fire listeners
  useEffect(() => {
    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen) return;
      soundEngine.unlock();
      const code = e.code;
      keysRef.current[code] = true;
      if (code === "Space" && !isWelcomeOpen) {
        e.preventDefault();
        if (yOffsetRef.current <= 0.001) {
          velYRef.current = 5.8;
          soundEngine.playJump();
        }
        return;
      }
      if (code === "KeyF" && !isWelcomeOpen) {
        e.preventDefault();
        triggerFire();
        return;
      }
      if (code === "KeyE" && !isWelcomeOpen) {
        if (currentHotspotRef.current) {
          e.preventDefault();
          onInteract(currentHotspotRef.current);
        } else if (currentWorldObjRef.current) {
          e.preventDefault();
          onInteractWorldObject(currentWorldObjRef.current);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const onBlur = () => {
      keysRef.current = {};
      isDraggingRef.current = false;
      dragPointerIdRef.current = null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isModalOpen || isWelcomeOpen) return;
      soundEngine.unlock();
      if (document.pointerLockElement === dom && e.button === 0) {
        triggerFire();
        return;
      }
      if (e.target !== dom || dragPointerIdRef.current !== null) return;
      dragPointerIdRef.current = e.pointerId;
      isDraggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isModalOpen || isWelcomeOpen) return;
      let dx = 0;
      let dy = 0;

      if (document.pointerLockElement === dom) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (isDraggingRef.current && e.pointerId === dragPointerIdRef.current) {
        dx = e.clientX - lastPointerRef.current.x;
        dy = e.clientY - lastPointerRef.current.y;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
      } else {
        return;
      }

      if (Math.abs(dx) > 1.5) {
        turnDirRef.current = dx < 0 ? "left" : "right";
        turnTimerRef.current = 0.25;
      }

      yawRef.current -= dx * 0.0024;
      pitchRef.current = Math.max(
        -0.95,
        Math.min(0.95, pitchRef.current - dy * 0.002)
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === dragPointerIdRef.current) {
        isDraggingRef.current = false;
        dragPointerIdRef.current = null;
      }
    };

    const onLockChange = () => {
      onPointerLockChange(document.pointerLockElement === dom);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    document.addEventListener("pointerlockchange", onLockChange);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      document.removeEventListener("pointerlockchange", onLockChange);
    };
  }, [
    gl,
    isModalOpen,
    isWelcomeOpen,
    onInteract,
    onInteractWorldObject,
    onPointerLockChange,
    triggerFire,
  ]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const keys = keysRef.current;
    const mobile = mobileInputRef.current;

    if (!isModalOpen && !isWelcomeOpen) {
      const lookDx = mobile.lookDeltaX;
      const lookDy = mobile.lookDeltaY;
      mobile.lookDeltaX = 0;
      mobile.lookDeltaY = 0;

      if (
        Math.abs(lookDx) > 0.01 ||
        Math.abs(lookDy) > 0.01 ||
        Math.abs(mobile.lookRateX) > 0.01 ||
        Math.abs(mobile.lookRateY) > 0.01
      ) {
        const yawDelta = lookDx * 0.0052 + mobile.lookRateX * 1.85 * dt;
        const pitchDelta = lookDy * 0.0042 + mobile.lookRateY * 1.15 * dt;
        yawRef.current -= yawDelta;
        pitchRef.current = Math.max(
          -0.95,
          Math.min(0.95, pitchRef.current - pitchDelta)
        );
        if (Math.abs(yawDelta) > 0.003) {
          turnDirRef.current = yawDelta < 0 ? "left" : "right";
          turnTimerRef.current = 0.22;
        }
      }

      const qTurn =
        (keys["KeyQ"] ? 1 : 0) - (keys["KeyR"] ? 1 : 0) + mobile.turn;
      if (Math.abs(qTurn) > 0.01) {
        yawRef.current += qTurn * 1.9 * dt;
        turnDirRef.current = qTurn > 0 ? "left" : "right";
        turnTimerRef.current = 0.22;
      }

      const fwdInput =
        (keys["KeyW"] || keys["ArrowUp"] ? 1 : 0) -
        (keys["KeyS"] || keys["ArrowDown"] ? 1 : 0) +
        mobile.forward;
      const strafeInput =
        (keys["KeyD"] || keys["ArrowRight"] ? 1 : 0) -
        (keys["KeyA"] || keys["ArrowLeft"] ? 1 : 0) +
        mobile.strafe;

      const sinY = Math.sin(yawRef.current);
      const cosY = Math.cos(yawRef.current);
      const dirX = -sinY;
      const dirZ = -cosY;
      const rightX = cosY;
      const rightZ = -sinY;

      let moveX = dirX * fwdInput + rightX * strafeInput;
      let moveZ = dirZ * fwdInput + rightZ * strafeInput;
      const mag = Math.hypot(moveX, moveZ);

      const isSprint = keys["ShiftLeft"] || keys["ShiftRight"];
      const speed = isSprint ? 7.4 : 4.9;

      if (mag > 0.01) {
        moveX = (moveX / mag) * speed * dt;
        moveZ = (moveZ / mag) * speed * dt;
        const resolved = resolvePlayerMovement(
          posRef.current.x,
          posRef.current.z,
          posRef.current.x + moveX,
          posRef.current.z + moveZ
        );
        posRef.current.x = resolved.x;
        posRef.current.z = resolved.z;
        bobRef.current += dt * (isSprint ? 11.5 : 8.5);
        telemetryRef.current.speed = speed;

        if (yOffsetRef.current === 0) {
          const cycle = Math.floor((bobRef.current + Math.PI * 0.5) / Math.PI);
          if (cycle !== lastStepCycleRef.current) {
            lastStepCycleRef.current = cycle;
            soundEngine.playFootstep(
              getSurfaceKindAt(posRef.current.x, posRef.current.z),
              isSprint
            );
          }
        }
      } else {
        telemetryRef.current.speed = 0;
      }

      if (mobile.fire) {
        mobile.fire = false;
        triggerFire();
      }
    } else {
      telemetryRef.current.speed = 0;
    }

    if (!isModalOpen && !isWelcomeOpen && mobile.jump) {
      mobile.jump = false;
      if (yOffsetRef.current <= 0.001) {
        velYRef.current = 5.8;
        soundEngine.playJump();
      }
    }

    // Smooth slope following over Arch Bridge & Park Hills
    const targetGroundY = getTerrainHeight(posRef.current.x, posRef.current.z);
    groundYRef.current +=
      (targetGroundY - groundYRef.current) * Math.min(1, dt * 14);

    if (yOffsetRef.current > 0 || velYRef.current > 0) {
      const prevOffset = yOffsetRef.current;
      velYRef.current -= 15.5 * dt;
      yOffsetRef.current += velYRef.current * dt;
      if (yOffsetRef.current <= 0) {
        yOffsetRef.current = 0;
        velYRef.current = 0;
        if (prevOffset > 0.08) {
          soundEngine.playLand(
            getSurfaceKindAt(posRef.current.x, posRef.current.z)
          );
        }
      }
    }

    const bobOffset =
      !reducedMotion &&
      telemetryRef.current.speed > 0.1 &&
      yOffsetRef.current === 0
        ? Math.sin(bobRef.current) * 0.032
        : 0;

    if (process.env.NODE_ENV === "development" && auditCameraRef?.current) {
      const pose = auditCameraRef.current;
      state.camera.position.set(pose.x, pose.y, pose.z);
      eulerRef.current.set(pose.pitch, pose.yaw, 0, "YXZ");
      state.camera.quaternion.setFromEuler(eulerRef.current);
    } else {
      state.camera.position.set(
        posRef.current.x,
        groundYRef.current + PLAYER_EYE_HEIGHT + yOffsetRef.current + bobOffset,
        posRef.current.z
      );
      eulerRef.current.set(pitchRef.current, yawRef.current, 0, "YXZ");
      state.camera.quaternion.setFromEuler(eulerRef.current);
    }

    telemetryRef.current.x = posRef.current.x;
    telemetryRef.current.y = groundYRef.current;
    telemetryRef.current.z = posRef.current.z;
    telemetryRef.current.yaw = yawRef.current;
    telemetryRef.current.bobPhase = bobRef.current;
    telemetryRef.current.drawCalls = state.gl.info.render.calls;
    telemetryRef.current.triangles = state.gl.info.render.triangles;

    const curZone = getZoneAtPosition(posRef.current.x, posRef.current.z);
    if (curZone !== lastZoneRef.current) {
      lastZoneRef.current = curZone;
      onZoneChange(curZone);
    }

    state.camera.getWorldDirection(fwdVec.current);
    const target = findTargetHotspot(
      posRef.current.x,
      posRef.current.z,
      fwdVec.current.x,
      fwdVec.current.z
    );
    const targetId = target?.id ?? null;
    if (targetId !== lastHotspotIdRef.current) {
      lastHotspotIdRef.current = targetId;
      currentHotspotRef.current = target;
      onTargetHotspotChange(target);
    }

    const worldObj = target
      ? null
      : findTargetWorldObject(
          posRef.current.x,
          posRef.current.z,
          fwdVec.current.x,
          fwdVec.current.z
        );
    const worldObjId = worldObj?.id ?? null;
    if (worldObjId !== lastWorldObjIdRef.current) {
      lastWorldObjIdRef.current = worldObjId;
      currentWorldObjRef.current = worldObj;
      onTargetWorldObjectChange(worldObj);
    }

    if (turnTimerRef.current > 0) {
      turnTimerRef.current -= dt;
    }
    const nextFace: FaceState =
      isModalOpen || target || worldObj
        ? "interact"
        : turnTimerRef.current > 0
          ? turnDirRef.current
          : "idle";
    if (nextFace !== lastFaceRef.current) {
      lastFaceRef.current = nextFace;
      onFaceStateChange(nextFace);
    }
  });

  return null;
}
