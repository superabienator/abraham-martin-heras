"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { Gamepad2, MousePointerClick, Compass, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { CityCanvas } from "./scene/CityCanvas";
import { CityHud } from "./hud/CityHud";
import { ExhibitModal } from "./hud/ExhibitModal";
import type { AnimalKind } from "./scene/LivingWorld";
import type { UrbanObjectKind } from "./scene/CityWorld";
import { BUG_SPAWNS, CITY_HOTSPOTS, ZONE_TELEPORTS } from "./level/map-grid";
import type {
  FaceState,
  HotspotDef,
  InteractiveWorldObjectDef,
  PlayerTelemetry,
  ZoneId,
} from "./level/types";
import type { FireBoltRequest } from "./scene/BugHuntSystem";
import { computeNightFactor } from "./scene/SkyAndAtmosphere";
import { soundEngine } from "./audio/SoundEngine";
import type {
  AuditCameraPose,
  MobileDriveInput,
  TeleportCommand,
} from "./scene/FpsController";

type AuditViewPreset =
  | "front"
  | "cenital"
  | "side"
  | "closeup"
  | "academy"
  | "bridge"
  | "lake"
  | "hills"
  | "reset";

interface City3dAuditHandle {
  dismissWelcome: () => void;
  setView: (view: AuditViewPreset | AuditCameraPose) => void;
  getMetrics: () => Record<string, unknown> | null;
}

declare global {
  interface Window {
    __CITY3D_AUDIT__?: City3dAuditHandle;
  }
}

export default function CityPortfolioClient() {
  const { cv, language, toggleLanguage } = useLanguage();
  const isEs = language === "es";

  const [isWelcomeOpen, setIsWelcomeOpen] = useState(true);
  const [auditMode, setAuditMode] = useState(false);
  const [auditMetricsJson, setAuditMetricsJson] = useState("");
  const [hideHandOverlay, setHideHandOverlay] = useState(false);
  const [isMobileLite, setIsMobileLite] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState(13.5);
  const [isTimeAuto, setIsTimeAuto] = useState(false);
  const [manualLampsOn, setManualLampsOn] = useState<boolean | null>(null);
  const [interactionToast, setInteractionToast] = useState<string | null>(null);
  const [bugsFixedCount, setBugsFixedCount] = useState(0);
  const [bugsTotalCount, setBugsTotalCount] = useState(BUG_SPAWNS.length);
  const [bugResetNonce, setBugResetNonce] = useState(0);
  const [fireFlashNonce, setFireFlashNonce] = useState(0);
  const [activeZone, setActiveZone] = useState<ZoneId>("plaza-bio");
  const [visitedZones, setVisitedZones] = useState<ZoneId[]>(["plaza-bio"]);
  const [targetHotspot, setTargetHotspot] = useState<HotspotDef | null>(null);
  const [targetWorldObject, setTargetWorldObject] =
    useState<InteractiveWorldObjectDef | null>(null);
  const [openModalHotspot, setOpenModalHotspot] = useState<HotspotDef | null>(
    null
  );
  const [audioMuted, setAudioMuted] = useState(false);
  const [fxEnabled, setFxEnabled] = useState(true);
  const [faceState, setFaceState] = useState<FaceState>("idle");
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [teleportCommand, setTeleportCommand] =
    useState<TeleportCommand | null>(null);
  const [webglSupported] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      const c = document.createElement("canvas");
      return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      return false;
    }
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const auditCameraRef = useRef<AuditCameraPose | null>(null);
  const fireQueueRef = useRef<FireBoltRequest[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const rendererCtxRef = useRef<{
    gl: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.Camera;
  } | null>(null);
  const sceneRenderStatsRef = useRef<{
    drawCalls: number;
    triangles: number;
    active: boolean;
  }>({ drawCalls: 0, triangles: 0, active: false });
  const teleportNonceRef = useRef(0);
  const telemetryRef = useRef<PlayerTelemetry>({
    x: 0,
    y: 0,
    z: 4.5,
    yaw: 0,
    speed: 0,
    bobPhase: 0,
    drawCalls: 0,
    triangles: 0,
  });
  const mobileInputRef = useRef<MobileDriveInput>({
    forward: 0,
    strafe: 0,
    turn: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    lookRateX: 0,
    lookRateY: 0,
    jump: false,
    fire: false,
  });

  const showToast = useCallback((msg: string) => {
    setInteractionToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setInteractionToast(null);
    }, 2600);
  }, []);

  // Auto-detect mobile / coarse pointer for lighter geometry & DPR
  useEffect(() => {
    const checkMobile = () => {
      setIsMobileLite(
        window.innerWidth < 768 ||
          window.matchMedia("(pointer: coarse)").matches
      );
    };
    checkMobile();
    window.addEventListener("resize", checkMobile, { passive: true });
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Optional auto Day/Night clock loop
  useEffect(() => {
    if (!isTimeAuto) return;
    const id = window.setInterval(() => {
      setTimeOfDay((t) => (t + 0.08) % 24);
    }, 250);
    return () => window.clearInterval(id);
  }, [isTimeAuto]);

  // Ensure pointer lock & audio are released if component unmounts
  useEffect(() => {
    return () => {
      if (typeof document !== "undefined" && document.pointerLockElement) {
        document.exitPointerLock();
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      soundEngine.dispose();
    };
  }, []);

  // Spatial procedural ambience updater (wind, lakeside water, day/night birds/crickets)
  useEffect(() => {
    const id = window.setInterval(() => {
      const tel = telemetryRef.current;
      soundEngine.updateAmbience({
        x: tel.x,
        z: tel.z,
        nightFactor: computeNightFactor(timeOfDay),
        paused: isWelcomeOpen || Boolean(openModalHotspot),
      });
    }, 220);
    return () => window.clearInterval(id);
  }, [timeOfDay, isWelcomeOpen, openModalHotspot]);

  // Dev-only 3D audit bridge (stripped from production builds)
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    const PRESETS: Record<Exclude<AuditViewPreset, "reset">, AuditCameraPose> = {
      front: { x: 0, y: 1.58, z: 5.5, yaw: 0, pitch: -0.05 },
      cenital: { x: 16, y: 44, z: 0.1, yaw: 0, pitch: -1.52 },
      side: { x: -2.5, y: 2.4, z: 8.6, yaw: 0.42, pitch: -0.06 },
      closeup: { x: -1.6, y: 1.05, z: 4.3, yaw: 0.62, pitch: -0.22 },
      academy: { x: 10.6, y: 1.55, z: -10.0, yaw: -Math.PI / 2, pitch: -0.02 },
      bridge: { x: 16.5, y: 2.2, z: 0.0, yaw: -Math.PI / 2, pitch: -0.1 },
      lake: { x: 26.5, y: 3.5, z: 9.5, yaw: 0.45, pitch: -0.18 },
      hills: { x: 38.0, y: 4.5, z: 4.0, yaw: -1.1, pitch: -0.08 },
    };

    window.__CITY3D_AUDIT__ = {
      dismissWelcome: () => {
        setIsWelcomeOpen(false);
      },
      setView: (view) => {
        if (view === "reset") {
          auditCameraRef.current = null;
          setHideHandOverlay(false);
          return;
        }
        auditCameraRef.current =
          typeof view === "string" ? PRESETS[view] : view;
        setHideHandOverlay(true);
      },
      getMetrics: () => {
        const ctx = rendererCtxRef.current;
        if (!ctx) return null;
        const { gl, scene, camera } = ctx;
        let meshes = 0;
        let instancedMeshes = 0;
        let totalInstances = 0;
        let lights = 0;
        const seenTextures = new Set<THREE.Texture>();

        const collectTex = (val: unknown) => {
          if (val instanceof THREE.Texture) {
            seenTextures.add(val);
          }
        };

        scene.traverse((obj) => {
          if (obj instanceof THREE.Light) lights += 1;
          if (obj instanceof THREE.InstancedMesh) {
            instancedMeshes += 1;
            totalInstances += obj.count;
          } else if (obj instanceof THREE.Mesh) {
            meshes += 1;
          }
          if (obj instanceof THREE.Mesh) {
            const mats = Array.isArray(obj.material)
              ? obj.material
              : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              const rec = m as unknown as Record<string, unknown>;
              collectTex(rec.map);
              collectTex(rec.emissiveMap);
              collectTex(rec.normalMap);
              collectTex(rec.roughnessMap);
              collectTex(rec.bumpMap);
            }
          }
        });

        let textureBytes = 0;
        for (const tex of seenTextures) {
          const img = tex.image as { width?: number; height?: number } | undefined;
          if (img?.width && img?.height) {
            textureBytes += img.width * img.height * 4;
          }
        }

        const stats = sceneRenderStatsRef.current;
        const drawCalls = stats.active ? stats.drawCalls : gl.info.render.calls;
        const triangles = stats.active ? stats.triangles : gl.info.render.triangles;

        return {
          drawCalls,
          triangles,
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
          programs: gl.info.programs?.length ?? 0,
          sceneMeshes: meshes,
          instancedMeshes,
          totalInstances,
          lights,
          sceneTextures: seenTextures.size,
          estimatedTextureVramMB: Number(
            (textureBytes / (1024 * 1024)).toFixed(2)
          ),
          cameraPosition: camera.position.toArray().map((n) => Number(n.toFixed(2))),
          telemetry: {
            ...telemetryRef.current,
            drawCalls,
            triangles,
          },
        };
      },
    };

    return () => {
      delete window.__CITY3D_AUDIT__;
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("audit") !== "1") return;

    const timer = window.setTimeout(() => {
      setAuditMode(true);
      setIsWelcomeOpen(false);
    }, 0);

    const metricsTimer = window.setInterval(() => {
      const m = window.__CITY3D_AUDIT__?.getMetrics();
      if (m) {
        setAuditMetricsJson(JSON.stringify(m, null, 2));
        window.clearInterval(metricsTimer);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(metricsTimer);
    };
  }, []);

  const handleAuditPreset = useCallback((view: AuditViewPreset) => {
    window.__CITY3D_AUDIT__?.setView(view);
    window.setTimeout(() => {
      const m = window.__CITY3D_AUDIT__?.getMetrics();
      if (m) setAuditMetricsJson(JSON.stringify(m, null, 2));
    }, 300);
  }, []);

  const handleAuditRefresh = useCallback(() => {
    const m = window.__CITY3D_AUDIT__?.getMetrics();
    if (m) setAuditMetricsJson(JSON.stringify(m, null, 2));
  }, []);

  const handleZoneChange = useCallback((zone: ZoneId) => {
    setActiveZone(zone);
    setVisitedZones((prev) => (prev.includes(zone) ? prev : [...prev, zone]));
  }, []);

  const handleTeleportZone = useCallback((zone: ZoneId) => {
    const dest = ZONE_TELEPORTS[zone];
    teleportNonceRef.current += 1;
    setTeleportCommand({
      x: dest.x,
      z: dest.z,
      yaw: dest.yaw,
      nonce: teleportNonceRef.current,
    });
    setActiveZone(zone);
    setVisitedZones((prev) => (prev.includes(zone) ? prev : [...prev, zone]));
    soundEngine.playTeleport();
  }, []);

  const handleRequestPointerLock = useCallback(() => {
    soundEngine.unlock();
    canvasRef.current?.requestPointerLock?.();
  }, []);

  const handleActivateHotspot = useCallback((hotspot: HotspotDef) => {
    if (typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock();
    }
    soundEngine.playUiOpen();
    setOpenModalHotspot(hotspot);
  }, []);

  const handleFireBolt = useCallback((req: FireBoltRequest) => {
    fireQueueRef.current.push(req);
    setFireFlashNonce((n) => n + 1);
  }, []);

  const handleHudFireClick = useCallback(() => {
    const ctx = rendererCtxRef.current;
    if (!ctx) return;
    const dir = new THREE.Vector3();
    ctx.camera.getWorldDirection(dir);
    handleFireBolt({
      ox: ctx.camera.position.x + dir.x * 0.45,
      oy: ctx.camera.position.y - 0.15 + dir.y * 0.45,
      oz: ctx.camera.position.z + dir.z * 0.45,
      dx: dir.x,
      dy: dir.y,
      dz: dir.z,
    });
  }, [handleFireBolt]);

  const handleBugFixed = useCallback((fixedCount: number, totalCount: number) => {
    setBugsFixedCount(fixedCount);
    setBugsTotalCount(totalCount);
  }, []);

  const handleSceneRenderStats = useCallback(
    (calls: number, triangles: number) => {
      sceneRenderStatsRef.current.drawCalls = calls;
      sceneRenderStatsRef.current.triangles = triangles;
      sceneRenderStatsRef.current.active = true;
    },
    []
  );

  useEffect(() => {
    if (!fxEnabled || isMobileLite) {
      sceneRenderStatsRef.current.active = false;
    }
  }, [fxEnabled, isMobileLite]);

  const handleInteractAnimal = useCallback(
    (kind: AnimalKind) => {
      soundEngine.playAnimal(kind);
      if (kind === "dog") {
        showToast(isEs ? "🐶 ¡Guau! Toby aprueba tu código" : "🐶 Woof! Toby approves your code");
      } else if (kind === "cat") {
        showToast(isEs ? "🐱 Michi vigila Café Bio" : "🐱 Michi guards Bio Café");
      } else if (kind === "duck") {
        showToast(isEs ? "🦆 ¡Cuac! Navegando a 60 FPS" : "🦆 Quack! Cruising at 60 FPS");
      } else if (kind === "deer") {
        showToast(isEs ? "🦌 Fauna del Parque del Lago" : "🦌 Wildlife in Lake Park");
      }
    },
    [isEs, showToast]
  );

  const handleInteractObject = useCallback(
    (kind: UrbanObjectKind) => {
      soundEngine.playUrbanObject(kind);
      if (kind === "scooter") {
        showToast(isEs ? "🛵 ¡Bip-bip! Listo para el próximo sprint" : "🛵 Beep-beep! Ready for the next sprint");
      } else if (kind === "mailbox") {
        const contactHs = CITY_HOTSPOTS.find((h) => h.id === "hs-contact-hub");
        if (contactHs) handleActivateHotspot(contactHs);
      } else if (kind === "clock") {
        setTimeOfDay((t) => {
          const next = (t + 3) % 24;
          showToast(
            isEs
              ? `🕒 Reloj adelantado (+3h)`
              : `🕒 Clock advanced (+3h)`
          );
          return next;
        });
      } else if (kind === "lamp") {
        setManualLampsOn((prev) => {
          const next = prev === null ? true : !prev;
          showToast(
            next
              ? isEs
                ? "💡 Farolas encendidas"
                : "💡 Streetlamps ON"
              : isEs
                ? "💡 Farolas apagadas"
                : "💡 Streetlamps OFF"
          );
          return next;
        });
      }
    },
    [handleActivateHotspot, isEs, showToast]
  );

  const handleInteractWorldObject = useCallback(
    (obj: InteractiveWorldObjectDef) => {
      if (obj.kind === "cat") {
        handleInteractAnimal("cat");
      } else {
        handleInteractObject(obj.kind);
      }
    },
    [handleInteractAnimal, handleInteractObject]
  );

  const handleToggleAudioMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMuted();
    setAudioMuted(nextMuted);
  }, []);

  // Number keys 1..6 for fast-travel + T for Day/Sunset/Night cycle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (openModalHotspot || isWelcomeOpen) return;
      if (e.code === "KeyT") {
        e.preventDefault();
        setTimeOfDay((cur) => {
          const h = ((cur % 24) + 24) % 24;
          if (h >= 7.5 && h < 17.5) return 18.75; // Day -> Sunset
          if (h >= 17.5 && h < 20.5) return 22.5; // Sunset -> Night
          return 13.5; // Night -> Day
        });
        return;
      }
      const zones: ZoneId[] = [
        "plaza-bio",
        "experience",
        "projects-lab",
        "certifications",
        "contact",
        "nature-park",
      ];
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < zones.length) {
        handleTeleportZone(zones[idx]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openModalHotspot, isWelcomeOpen, handleTeleportZone]);

  if (!webglSupported) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-slate-100">
        <h1 className="text-2xl font-bold mb-2">
          {isEs
            ? "WebGL no disponible en este navegador"
            : "WebGL is not available in this browser"}
        </h1>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          {isEs
            ? "Tu dispositivo o navegador tiene desactivada la aceleración 3D. Puedes explorar la versión web completa sin pérdida de funcionalidad."
            : "Your device or browser has 3D acceleration disabled. You can explore the full classic web portfolio instead."}
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isEs ? "Ir al Portfolio Clásico" : "Go to Classic Portfolio"}</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 h-[100dvh] w-screen overflow-hidden overscroll-none touch-none select-none bg-[#93D5FA]">
      <CityCanvas
        cv={cv}
        language={language}
        isModalOpen={Boolean(openModalHotspot)}
        isWelcomeOpen={isWelcomeOpen}
        reducedMotion={reducedMotion}
        isMobileLite={isMobileLite}
        fxEnabled={fxEnabled}
        timeOfDay={timeOfDay}
        manualLampsOn={manualLampsOn}
        activeHotspotId={targetHotspot?.id ?? null}
        teleportCommand={teleportCommand}
        telemetryRef={telemetryRef}
        mobileInputRef={mobileInputRef}
        canvasRef={canvasRef}
        fireQueueRef={fireQueueRef}
        bugResetNonce={bugResetNonce}
        auditCameraRef={auditCameraRef}
        onRendererReady={(ctx) => {
          rendererCtxRef.current = ctx;
        }}
        onZoneChange={handleZoneChange}
        onTargetHotspotChange={setTargetHotspot}
        onTargetWorldObjectChange={setTargetWorldObject}
        onFaceStateChange={setFaceState}
        onPointerLockChange={setIsPointerLocked}
        onActivateHotspot={handleActivateHotspot}
        onInteractWorldObject={handleInteractWorldObject}
        onFireBolt={handleFireBolt}
        onBugFixed={handleBugFixed}
        onInteractAnimal={handleInteractAnimal}
        onInteractObject={handleInteractObject}
        onSceneRenderStats={handleSceneRenderStats}
      />

      <CityHud
        language={language}
        onToggleLanguage={toggleLanguage}
        activeZone={activeZone}
        visitedZones={visitedZones}
        targetHotspot={targetHotspot}
        targetWorldObject={targetWorldObject}
        faceState={faceState}
        isPointerLocked={isPointerLocked}
        isModalOpen={Boolean(openModalHotspot)}
        isWelcomeOpen={isWelcomeOpen}
        reducedMotion={reducedMotion}
        isMobileLite={isMobileLite}
        fxEnabled={fxEnabled}
        audioMuted={audioMuted}
        hideHandOverlay={hideHandOverlay}
        timeOfDay={timeOfDay}
        isTimeAuto={isTimeAuto}
        interactionToast={interactionToast}
        bugsFixedCount={bugsFixedCount}
        bugsTotalCount={bugsTotalCount}
        fireFlashNonce={fireFlashNonce}
        telemetryRef={telemetryRef}
        mobileInputRef={mobileInputRef}
        onToggleReducedMotion={() => setReducedMotion((v) => !v)}
        onToggleFx={() => setFxEnabled((v) => !v)}
        onToggleAudioMute={handleToggleAudioMute}
        onChangeTimeOfDay={setTimeOfDay}
        onToggleTimeAuto={() => setIsTimeAuto((v) => !v)}
        onRequestPointerLock={handleRequestPointerLock}
        onTeleportZone={handleTeleportZone}
        onInteract={handleActivateHotspot}
        onInteractWorldObject={handleInteractWorldObject}
        onResetBugs={() => setBugResetNonce((n) => n + 1)}
        onFireClick={handleHudFireClick}
      />

      <ExhibitModal
        hotspot={openModalHotspot}
        cv={cv}
        language={language}
        onClose={() => {
          soundEngine.playUiClose();
          setOpenModalHotspot(null);
        }}
        onSwitchToChat={() => {
          const chatHs = CITY_HOTSPOTS.find((h) => h.id === "hs-app-chat");
          if (chatHs) setOpenModalHotspot(chatHs);
        }}
        onTeleportZone={handleTeleportZone}
      />

      {/* Dev-only ?audit=1 Control & Metrics Overlay (bottom-left so top nav & modal ESC are never occluded!) */}
      {process.env.NODE_ENV === "development" && auditMode && (
        <div
          data-testid="city3d-audit-panel"
          className="fixed bottom-24 left-3 z-30 w-72 rounded-xl border border-cyan-400/50 bg-slate-950/90 p-2.5 text-[11px] font-mono text-slate-100 shadow-xl backdrop-blur"
        >
          <div className="mb-1.5 flex items-center justify-between text-cyan-300 font-bold">
            <span>3D AUDIT MODE</span>
            <button
              type="button"
              data-testid="audit-refresh-metrics"
              onClick={handleAuditRefresh}
              className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] hover:bg-cyan-500/40 cursor-pointer"
            >
              Refresh
            </button>
          </div>
          <div className="mb-1.5 flex flex-wrap gap-1">
            {(
              [
                "front",
                "cenital",
                "side",
                "closeup",
                "academy",
                "bridge",
                "lake",
                "hills",
                "reset",
              ] as const
            ).map((preset) => (
              <button
                key={preset}
                type="button"
                data-testid={`audit-view-${preset}`}
                onClick={() => handleAuditPreset(preset)}
                className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] hover:border-cyan-400 cursor-pointer"
              >
                {preset}
              </button>
            ))}
            <button
              type="button"
              data-testid="audit-fire-bug"
              onClick={handleHudFireClick}
              className="rounded border border-cyan-500/60 bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-200 hover:bg-cyan-500/40 cursor-pointer"
            >
              fire
            </button>
          </div>
          <div className="mb-1.5 flex gap-1">
            <button
              type="button"
              data-testid="audit-time-day"
              onClick={() => setTimeOfDay(13.5)}
              className="flex-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] hover:border-amber-400 cursor-pointer"
            >
              Day
            </button>
            <button
              type="button"
              data-testid="audit-time-sunset"
              onClick={() => setTimeOfDay(18.75)}
              className="flex-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] hover:border-orange-400 cursor-pointer"
            >
              Sunset
            </button>
            <button
              type="button"
              data-testid="audit-time-night"
              onClick={() => setTimeOfDay(22.5)}
              className="flex-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] hover:border-indigo-400 cursor-pointer"
            >
              Night
            </button>
          </div>
          <pre
            data-testid="city3d-audit-metrics"
            className="max-h-36 overflow-auto rounded bg-slate-900 p-1.5 text-[10px] leading-tight text-emerald-300"
          >
            {auditMetricsJson || "loading..."}
          </pre>
        </div>
      )}

      {/* Welcome Entry Overlay */}
      {isWelcomeOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border-2 border-cyan-400/70 bg-slate-900/95 p-6 sm:p-8 text-slate-100 shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 overflow-hidden rounded-xl border-2 border-amber-400 bg-slate-800 shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/city3d/hud/face_idle.png"
                  alt="Avatar 3D de Abraham"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <div className="font-mono text-xs font-bold uppercase tracking-wider text-cyan-400">
                  {isEs ? "Ciudad 3D Interactiva · 1ª Persona" : "Interactive 3D City · First-Person"}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-white">
                  {cv.profile.name}
                </h1>
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              {isEs
                ? "Recorre mi ciudad interactiva 3D y su parque natural en 1ª persona con 6 zonas: Café Bio (Bio), Bistró Carrera (Experiencia), Tech Hub (3 apps reales), Academia (19 Certificados), Estudio de Contacto y el Parque con Lago, Puente y Colinas."
                : "Walk through my interactive 3D city & nature park in first person across 6 zones: Bio Café (Bio), Career Bistro (Experience), Tech Hub (3 live apps), Academy (19 Certificates), Contact Studio, and the Arch Bridge, Lake & Overlook Hills."}
            </p>

            {isMobileLite ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-slate-700 bg-slate-950/70 p-3.5 text-xs font-mono text-slate-300">
                <div>
                  <span className="text-cyan-400 font-bold">
                    {isEs ? "Pad Izquierdo" : "Left Look Pad"}
                  </span>{" "}
                  — {isEs ? "Enfocar y girar cámara" : "Aim & turn camera"}
                </div>
                <div>
                  <span className="text-cyan-400 font-bold">
                    {isEs ? "Botones Derechos" : "Right Controls"}
                  </span>{" "}
                  — {isEs ? "Avanzar, Retroceder, Saltar y Bug Hunt" : "Forward, Back, Jump & Bug Hunt"}
                </div>
                <div>
                  <span className="text-cyan-400 font-bold">
                    {isEs ? "Tocar / Minimapa" : "Tap / Minimap"}
                  </span>{" "}
                  — {isEs ? "Abrir stands y salto rápido" : "Open stands & fast-travel"}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-700 bg-slate-950/70 p-3.5 text-xs font-mono text-slate-300">
                <div>
                  <span className="text-cyan-400 font-bold">WASD / ↑↓←→</span> —{" "}
                  {isEs ? "Caminar" : "Walk"}
                </div>
                <div>
                  <span className="text-cyan-400 font-bold">
                    {isEs ? "F / Clic FPS" : "F / FPS Click"}
                  </span>{" "}
                  — {isEs ? "Bug Hunt (Disparo)" : "Bug Hunt (Fire)"}
                </div>
                <div>
                  <span className="text-cyan-400 font-bold">E / Clic</span> —{" "}
                  {isEs ? "Abrir / Interactuar" : "Open / Interact"}
                </div>
                <div>
                  <span className="text-cyan-400 font-bold">1–6 / T</span> —{" "}
                  {isEs ? "Zonas / Día-Noche" : "Zones / Day-Night"}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              {isMobileLite ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    setIsWelcomeOpen(false);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0066CC] to-[#0284C7] px-5 py-3 text-sm font-bold text-white hover:from-[#0284C7] hover:to-[#06B6D4] cursor-pointer shadow-lg border-b-4 border-[#004A99]"
                >
                  <Compass className="h-4 w-4" />
                  <span>
                    {isEs ? "Entrar con Controles Táctiles" : "Enter with Touch Controls"}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      setIsWelcomeOpen(false);
                      handleRequestPointerLock();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0066CC] to-[#0284C7] px-5 py-3 text-sm font-bold text-white hover:from-[#0284C7] hover:to-[#06B6D4] cursor-pointer shadow-lg border-b-4 border-[#004A99]"
                  >
                    <MousePointerClick className="h-4 w-4" />
                    <span>
                      {isEs
                        ? "Explorar en 1ª Persona (FPS)"
                        : "Explore First-Person (FPS)"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      setIsWelcomeOpen(false);
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-600 border-b-4 bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-100 hover:border-amber-400 cursor-pointer"
                  >
                    <Compass className="h-4 w-4 text-emerald-400" />
                    <span>
                      {isEs ? "Modo Libre (Arrastrar / Móvil)" : "Free Mode (Drag / Touch)"}
                    </span>
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
              <Link href="/" className="hover:text-white inline-flex items-center gap-1">
                <Gamepad2 className="h-3.5 w-3.5" />
                <span>
                  {isEs ? "← Volver al Portfolio Clásico" : "← Back to Classic Portfolio"}
                </span>
              </Link>
              <button
                type="button"
                onClick={toggleLanguage}
                className="font-mono font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                {language === "es" ? "Switch to EN" : "Cambiar a ES"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
