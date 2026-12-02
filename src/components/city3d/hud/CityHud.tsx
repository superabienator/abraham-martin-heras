"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Bug,
  ChevronsUp,
  Compass,
  Crosshair,
  Download,
  Eye,
  FileText,
  Gamepad2,
  Globe,
  Hand,
  LogOut,
  Moon,
  MousePointerClick,
  Move,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { soundEngine } from "../audio/SoundEngine";
import {
  BUG_SPAWNS,
  CITY_HOTSPOTS,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RX,
  LAKE_RZ,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  ZONE_TELEPORTS,
} from "../level/map-grid";
import type {
  FaceState,
  HotspotDef,
  InteractiveWorldObjectDef,
  PlayerTelemetry,
  ZoneId,
} from "../level/types";
import type { MobileDriveInput } from "../scene/FpsController";

const FACE_SPRITE_SRC: Record<FaceState, string> = {
  idle: "/city3d/hud/face_idle.png",
  left: "/city3d/hud/face_left.png",
  right: "/city3d/hud/face_right.png",
  interact: "/city3d/hud/face_interact.png",
};

const ZONE_ORDER: ZoneId[] = [
  "plaza-bio",
  "experience",
  "projects-lab",
  "certifications",
  "contact",
  "nature-park",
];

function formatClock(timeOfDay: number): string {
  const h = Math.floor(((timeOfDay % 24) + 24) % 24);
  const m = Math.floor((timeOfDay % 1) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

interface CityHudProps {
  language: "es" | "en";
  onToggleLanguage: () => void;
  activeZone: ZoneId;
  visitedZones: ZoneId[];
  targetHotspot: HotspotDef | null;
  targetWorldObject: InteractiveWorldObjectDef | null;
  faceState: FaceState;
  isPointerLocked: boolean;
  isModalOpen: boolean;
  isWelcomeOpen: boolean;
  reducedMotion: boolean;
  isMobileLite: boolean;
  fxEnabled: boolean;
  audioMuted: boolean;
  hideHandOverlay: boolean;
  timeOfDay: number;
  isTimeAuto: boolean;
  interactionToast: string | null;
  bugsFixedCount: number;
  bugsTotalCount: number;
  fireFlashNonce: number;
  telemetryRef: React.MutableRefObject<PlayerTelemetry>;
  mobileInputRef: React.MutableRefObject<MobileDriveInput>;
  onToggleReducedMotion: () => void;
  onToggleFx: () => void;
  onToggleAudioMute: () => void;
  onChangeTimeOfDay: (h: number) => void;
  onToggleTimeAuto: () => void;
  onRequestPointerLock: () => void;
  onTeleportZone: (zone: ZoneId) => void;
  onInteract: (hotspot: HotspotDef) => void;
  onInteractWorldObject: (obj: InteractiveWorldObjectDef) => void;
  onResetBugs: () => void;
  onFireClick: () => void;
}

export function CityHud({
  language,
  onToggleLanguage,
  activeZone,
  visitedZones,
  targetHotspot,
  targetWorldObject,
  faceState,
  isPointerLocked,
  isModalOpen,
  isWelcomeOpen,
  reducedMotion,
  isMobileLite,
  fxEnabled,
  audioMuted,
  hideHandOverlay,
  timeOfDay,
  isTimeAuto,
  interactionToast,
  bugsFixedCount,
  bugsTotalCount,
  fireFlashNonce,
  telemetryRef,
  mobileInputRef,
  onToggleReducedMotion,
  onToggleFx,
  onToggleAudioMute,
  onChangeTimeOfDay,
  onToggleTimeAuto,
  onRequestPointerLock,
  onTeleportZone,
  onInteract,
  onInteractWorldObject,
  onResetBugs,
  onFireClick,
}: CityHudProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const handRef = useRef<HTMLDivElement | null>(null);
  const coordsLabelRef = useRef<HTMLSpanElement | null>(null);
  const lastRecoilTimeRef = useRef(0);
  const lookPadRef = useRef<HTMLDivElement | null>(null);
  const lookNubRef = useRef<HTMLDivElement | null>(null);
  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastPosRef = useRef({ x: 0, y: 0 });
  const movePointerIdsRef = useRef<{ fwd: number | null; bwd: number | null }>({
    fwd: null,
    bwd: null,
  });
  const [isLookActive, setIsLookActive] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);

  const isEs = language === "es";

  useEffect(() => {
    if (fireFlashNonce > 0) {
      lastRecoilTimeRef.current = performance.now();
    }
  }, [fireFlashNonce]);

  useEffect(() => {
    let rafId = 0;
    let lastMapTime = 0;

    const worldW = WORLD_MAX_X - WORLD_MIN_X;
    const worldH = WORLD_MAX_Z - WORLD_MIN_Z;

    const tick = (now: number) => {
      const tel = telemetryRef.current;

      if (handRef.current) {
        const bobX =
          !reducedMotion && tel.speed > 0.1 ? Math.cos(tel.bobPhase * 0.5) * 10 : 0;
        const bobY =
          !reducedMotion && tel.speed > 0.1
            ? Math.abs(Math.sin(tel.bobPhase * 0.5)) * 12
            : 0;
        const lift = targetHotspot ? -14 : 0;
        const sinceFire = now - lastRecoilTimeRef.current;
        const recoil = sinceFire < 150 ? Math.sin((sinceFire / 150) * Math.PI) * 16 : 0;
        handRef.current.style.transform = `translate3d(${(bobX - recoil * 0.4).toFixed(1)}px, ${(bobY + lift + recoil).toFixed(1)}px, 0)`;
      }

      if (now - lastMapTime > 66 && minimapRef.current) {
        lastMapTime = now;
        const canvas = minimapRef.current;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const cw = canvas.width;
          const ch = canvas.height;
          const sx = (wx: number) => ((wx - WORLD_MIN_X) / worldW) * cw;
          const sz = (wz: number) => ((wz - WORLD_MIN_Z) / worldH) * ch;
          const sw = (w: number) => (w / worldW) * cw;
          const sh = (h: number) => (h / worldH) * ch;

          ctx.fillStyle = "#0F172A";
          ctx.fillRect(0, 0, cw, ch);
          ctx.fillStyle = "rgba(34, 197, 94, 0.22)";
          ctx.fillRect(sx(18), 0, cw - sx(18), ch);

          ctx.fillStyle = "rgba(243, 236, 224, 0.14)";
          ctx.fillRect(sx(-10), sz(-10), sw(20), sh(20));
          ctx.fillRect(sx(10), sz(-5), sw(8), sh(10));

          ctx.fillStyle = "rgba(6, 182, 212, 0.55)";
          ctx.beginPath();
          ctx.ellipse(
            sx(LAKE_CENTER_X),
            sz(LAKE_CENTER_Z),
            sw(LAKE_RX),
            sh(LAKE_RZ),
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();

          ctx.fillStyle = "rgba(74, 222, 128, 0.32)";
          ctx.beginPath();
          ctx.ellipse(sx(48), sz(-6.5), sw(6.5), sh(5.5), 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#F59E0B";
          ctx.fillRect(sx(18), sz(-2.1), sw(8), sh(4.2));

          const buildings = [
            { zId: "plaza-bio" as ZoneId, x: -18, z: -18, w: 8, d: 8, c: "rgba(0, 102, 204, 0.72)" },
            { zId: "projects-lab" as ZoneId, x: -7, z: -18, w: 14, d: 8, c: "rgba(6, 182, 212, 0.72)" },
            { zId: "experience" as ZoneId, x: -18, z: -5, w: 8, d: 10, c: "rgba(234, 148, 94, 0.78)" },
            { zId: "certifications" as ZoneId, x: 10, z: -15, w: 8, d: 10, c: "rgba(16, 185, 129, 0.72)" },
            { zId: "contact" as ZoneId, x: -5, z: 10, w: 10, d: 8, c: "rgba(124, 58, 237, 0.72)" },
          ];
          for (const b of buildings) {
            ctx.fillStyle = b.c;
            ctx.fillRect(sx(b.x), sz(b.z), sw(b.w), sh(b.d));
            ctx.strokeStyle = visitedZones.includes(b.zId) ? "#34D399" : "#CBD5E1";
            ctx.lineWidth = visitedZones.includes(b.zId) ? 1.5 : 1;
            ctx.strokeRect(sx(b.x), sz(b.z), sw(b.w), sh(b.d));
          }

          for (const hs of CITY_HOTSPOTS) {
            ctx.fillStyle = hs.accent;
            ctx.beginPath();
            ctx.arc(sx(hs.x), sz(hs.z), 2.3, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = "#F43F5E";
          for (const b of BUG_SPAWNS) {
            ctx.fillRect(sx(b.x) - 1, sz(b.z) - 1, 2, 2);
          }

          const px = sx(tel.x);
          const pz = sz(tel.z);
          ctx.save();
          ctx.translate(px, pz);
          ctx.rotate(-tel.yaw);
          ctx.fillStyle = "#22D3EE";
          ctx.beginPath();
          ctx.moveTo(0, -5);
          ctx.lineTo(3.8, 4.2);
          ctx.lineTo(0, 2);
          ctx.lineTo(-3.8, 4.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          if (coordsLabelRef.current) {
            coordsLabelRef.current.textContent = `X:${tel.x.toFixed(0)} Y:${tel.y.toFixed(1)} Z:${tel.z.toFixed(0)}`;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [telemetryRef, reducedMotion, targetHotspot, visitedZones]);

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width;
    const v = (e.clientY - rect.top) / rect.height;
    const wx = WORLD_MIN_X + u * (WORLD_MAX_X - WORLD_MIN_X);
    const wz = WORLD_MIN_Z + v * (WORLD_MAX_Z - WORLD_MIN_Z);

    if (wx > 17.5) onTeleportZone("nature-park");
    else if (wx < -8 && wz > -7 && wz < 7) onTeleportZone("experience");
    else if (wz < -8 && wx > -9 && wx < 9) onTeleportZone("projects-lab");
    else if (wx > 8 && wz < -3) onTeleportZone("certifications");
    else if (wz > 8 && wx > -8 && wx < 8) onTeleportZone("contact");
    else onTeleportZone("plaza-bio");
  };

  const setDrive = (patch: Partial<MobileDriveInput>) => {
    Object.assign(mobileInputRef.current, patch);
  };

  useEffect(() => {
    if (!isModalOpen && !isWelcomeOpen) return;
    lookPointerIdRef.current = null;
    movePointerIdsRef.current = { fwd: null, bwd: null };
    Object.assign(mobileInputRef.current, {
      forward: 0,
      turn: 0,
      lookDeltaX: 0,
      lookDeltaY: 0,
      lookRateX: 0,
      lookRateY: 0,
    });
    if (lookNubRef.current) {
      lookNubRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
  }, [isModalOpen, isWelcomeOpen, mobileInputRef]);

  useEffect(() => {
    const mobileInput = mobileInputRef.current;
    return () => {
      Object.assign(mobileInput, {
        forward: 0,
        turn: 0,
        lookDeltaX: 0,
        lookDeltaY: 0,
        lookRateX: 0,
        lookRateY: 0,
      });
    };
  }, [mobileInputRef]);

  const updateLookPadVisualAndRate = (clientX: number, clientY: number) => {
    const pad = lookPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(28, rect.width / 2 - 22);
    const ox = clientX - cx;
    const oy = clientY - cy;
    const dist = Math.hypot(ox, oy);
    const clamped = dist > maxR ? maxR / dist : 1;
    const nx = ox * clamped;
    const ny = oy * clamped;

    if (lookNubRef.current) {
      lookNubRef.current.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0)`;
    }

    const normDist = Math.min(1, dist / maxR);
    if (normDist > 0.72) {
      const edgeFactor = (normDist - 0.72) / 0.28;
      const ux = ox / (dist || 1);
      const uy = oy / (dist || 1);
      setDrive({
        lookRateX: ux * edgeFactor,
        lookRateY: uy * edgeFactor * 0.75,
      });
    } else {
      setDrive({ lookRateX: 0, lookRateY: 0 });
    }
  };

  const resetLookPad = () => {
    lookPointerIdRef.current = null;
    setIsLookActive(false);
    setDrive({ lookRateX: 0, lookRateY: 0 });
    if (lookNubRef.current) {
      lookNubRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  const handleLookPadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    soundEngine.unlock();
    if (lookPointerIdRef.current !== null) return;
    lookPointerIdRef.current = e.pointerId;
    lookLastPosRef.current = { x: e.clientX, y: e.clientY };
    setIsLookActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure on synthetic events
    }
    updateLookPadVisualAndRate(e.clientX, e.clientY);
  };

  const handleLookPadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - lookLastPosRef.current.x;
    const dy = e.clientY - lookLastPosRef.current.y;
    lookLastPosRef.current = { x: e.clientX, y: e.clientY };
    setDrive({
      lookDeltaX: mobileInputRef.current.lookDeltaX + dx,
      lookDeltaY: mobileInputRef.current.lookDeltaY + dy,
    });
    updateLookPadVisualAndRate(e.clientX, e.clientY);
  };

  const handleLookPadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failure
    }
    resetLookPad();
  };

  const activeZoneMeta = ZONE_TELEPORTS[activeZone];
  const allBugsFixed = bugsFixedCount >= bugsTotalCount;
  const h = ((timeOfDay % 24) + 24) % 24;
  const isNight = h < 5.5 || h >= 20;
  const isGolden = !isNight && (h < 8 || h >= 17.5);
  const handFilter = isNight
    ? "brightness(0.62) saturate(0.85) hue-rotate(-8deg)"
    : isGolden
      ? "brightness(0.92) sepia(0.18) saturate(1.12)"
      : "none";

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-20 flex flex-col justify-between select-none ${
        isMobileLite ? "touch-none" : ""
      }`}
    >
      {/* SINGLE-ROW DIORAMA TOP BAR */}
      <header className="pointer-events-auto relative flex flex-nowrap items-center justify-between gap-2 border-b-4 border-[#005EB8] bg-slate-900/92 px-3 py-1.5 text-xs text-slate-100 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0 max-w-[170px] xl:max-w-[230px]">
          <span
            className="h-3 w-3 rounded-full shrink-0 ring-2 ring-white/40"
            style={{ backgroundColor: activeZoneMeta.color }}
          />
          <span className="font-sans font-bold tracking-tight truncate text-amber-200">
            {isEs ? activeZoneMeta.shortEs : activeZoneMeta.shortEn}
          </span>
        </div>

        {/* Fast-Travel Pills (1..6) */}
        <nav className="hidden lg:flex items-center gap-1 shrink-0">
          {ZONE_ORDER.map((zId, idx) => {
            const z = ZONE_TELEPORTS[zId];
            const isActive = activeZone === zId;
            const isVisited = visitedZones.includes(zId);
            return (
              <button
                key={zId}
                type="button"
                onClick={() => onTeleportZone(zId)}
                className={`inline-flex items-center gap-1 rounded-xl border-b-2 px-2 py-1 font-mono text-[11px] font-bold transition-all cursor-pointer ${
                  isActive
                    ? "border-cyan-300 bg-[#0066CC] text-white shadow-xs"
                    : "border-slate-700 bg-slate-800/90 text-slate-200 hover:border-amber-400 hover:text-white"
                }`}
                title={
                  isEs
                    ? `Teletransportar a ${z.labelEs} (Tecla ${idx + 1})`
                    : `Teleport to ${z.labelEn} (Key ${idx + 1})`
                }
              >
                <span className={isVisited ? "text-emerald-300" : "text-amber-300"}>
                  {idx + 1}
                </span>
                <span>{isEs ? z.shortEs : z.shortEn}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Clock, Audio, FX, FPS Lock, Steady/Bob, Lang, Exit */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Day/Night Clock Button */}
          <div className="relative">
            <button
              type="button"
              data-testid="clock-toggle-btn"
              onClick={() => setClockOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border-b-2 px-2 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                isNight
                  ? "border-indigo-400/70 bg-indigo-500/25 text-indigo-100"
                  : isGolden
                    ? "border-amber-400/70 bg-amber-500/25 text-amber-100"
                    : "border-sky-400/60 bg-sky-500/20 text-sky-100"
              }`}
              title={isEs ? "Reloj Día/Noche (Tecla T)" : "Day/Night Clock (Key T)"}
            >
              {isNight ? (
                <Moon className="h-3.5 w-3.5 text-indigo-300" />
              ) : isGolden ? (
                <Sunrise className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span>{formatClock(timeOfDay)}</span>
            </button>

            {clockOpen && (
              <div
                data-testid="clock-popover"
                className="fixed right-3 top-12 z-40 w-60 rounded-2xl border-2 border-slate-600 bg-slate-900/95 p-3 shadow-2xl space-y-2.5"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-amber-300 font-bold">
                  <span>{isEs ? "CICLO DÍA / NOCHE" : "DAY / NIGHT CYCLE"}</span>
                  <span>{formatClock(timeOfDay)}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeTimeOfDay(13.5)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold hover:border-amber-400 cursor-pointer"
                  >
                    ☀️ {isEs ? "Día" : "Day"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTimeOfDay(18.75)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold hover:border-orange-400 cursor-pointer"
                  >
                    🌅 {isEs ? "Tarde" : "Dusk"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTimeOfDay(22.5)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold hover:border-indigo-400 cursor-pointer"
                  >
                    🌙 {isEs ? "Noche" : "Night"}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.9}
                  step={0.25}
                  value={h}
                  onChange={(e) => onChangeTimeOfDay(Number(e.target.value))}
                  aria-label="Time of day"
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={onToggleTimeAuto}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 py-1 text-[11px] font-mono font-semibold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                >
                  {isTimeAuto ? (
                    <>
                      <Pause className="h-3 w-3" />
                      <span>{isEs ? "Pausar reloj" : "Pause clock"}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      <span>{isEs ? "Ciclo automático" : "Auto cycle"}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleAudioMute}
            className={`inline-flex items-center gap-1 rounded-xl border-b-2 px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
              audioMuted
                ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                : "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
            }`}
            title={
              audioMuted
                ? isEs
                  ? "Activar sonido ambiental y pasos"
                  : "Unmute ambient audio & footsteps"
                : isEs
                  ? "Silenciar sonido"
                  : "Mute audio"
            }
          >
            {audioMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>

          {!isMobileLite && (
            <button
              type="button"
              onClick={onToggleFx}
              className={`hidden sm:inline-flex items-center gap-1 rounded-xl border-b-2 px-2 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                fxEnabled
                  ? "border-amber-400/70 bg-amber-500/20 text-amber-100"
                  : "border-slate-700 bg-slate-800 text-slate-400"
              }`}
              title={
                isEs
                  ? "Postprocesado ligero (Bloom + AgX + Contraste)"
                  : "Lightweight Post-Processing (Bloom + AgX + Contrast)"
              }
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>FX</span>
            </button>
          )}

          {!isPointerLocked && !isModalOpen && !isWelcomeOpen && (
            <button
              type="button"
              onClick={onRequestPointerLock}
              className="hidden md:inline-flex items-center gap-1 rounded-xl border-b-2 border-cyan-400/70 bg-cyan-600/25 px-2 py-1 font-mono text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/35 cursor-pointer"
              title={
                isEs
                  ? "Bloquear ratón para vista FPS + disparo"
                  : "Lock mouse for FPS look + fire"
              }
            >
              <MousePointerClick className="h-3.5 w-3.5" />
              <span>FPS</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleReducedMotion}
            className={`hidden sm:inline-flex items-center gap-1 rounded-xl border-b-2 px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
              reducedMotion
                ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                : "border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
            }`}
            title={
              isEs
                ? "Alternar movimiento reducido (sin balanceo)"
                : "Toggle reduced motion (no head-bob)"
            }
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {reducedMotion ? (isEs ? "Estable" : "Steady") : "Bob"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1 rounded-xl border-b-2 border-slate-600 bg-slate-800 px-2 py-1 font-mono text-[11px] font-bold text-white hover:border-cyan-400 cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-cyan-400" />
            <span>{language.toUpperCase()}</span>
          </button>

          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-xl border-b-2 border-rose-500/70 bg-rose-600/25 px-2 py-1 font-semibold text-rose-100 hover:bg-rose-500/35 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {isEs ? "Salir" : "Exit"}
            </span>
          </Link>
        </div>
      </header>

      {/* CENTER RETICLE, INTERACT PROMPT & MICRO-REACTION TOAST */}
      {!isModalOpen && !isWelcomeOpen && (
        <div className="relative flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div
              className={`h-3 w-3 rounded-full border-2 transition-all duration-150 ${
                targetHotspot || targetWorldObject
                  ? "scale-125 border-amber-200 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]"
                  : "border-white/80 bg-slate-900/40"
              }`}
            />

            {targetHotspot && (
              <button
                type="button"
                onClick={() => onInteract(targetHotspot)}
                className="pointer-events-auto flex items-center gap-2 rounded-2xl border-2 border-amber-400/90 border-b-4 bg-slate-900/92 px-4 py-2 text-left shadow-xl transition-transform hover:scale-105 cursor-pointer"
              >
                <span className="rounded-lg bg-amber-400 px-2 py-0.5 font-mono text-xs font-black text-slate-950">
                  E
                </span>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">
                    {isEs ? targetHotspot.labelEs : targetHotspot.labelEn}
                  </div>
                  <div className="text-[11px] text-amber-200">
                    {isEs ? targetHotspot.subEs : targetHotspot.subEn}
                  </div>
                </div>
              </button>
            )}

            {!targetHotspot && targetWorldObject && (
              <button
                type="button"
                onClick={() => onInteractWorldObject(targetWorldObject)}
                className="pointer-events-auto flex items-center gap-2 rounded-xl border border-emerald-400/80 bg-slate-900/88 px-3 py-1.5 text-left shadow-lg cursor-pointer"
              >
                <span className="rounded bg-emerald-400 px-1.5 py-0.5 font-mono text-[11px] font-black text-slate-950">
                  E
                </span>
                <span className="text-xs font-semibold text-white">
                  {isEs ? targetWorldObject.labelEs : targetWorldObject.labelEn}
                </span>
              </button>
            )}
          </div>

          {interactionToast && (
            <div
              data-testid="interaction-toast"
              className="pointer-events-none absolute bottom-40 md:bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-amber-400/60 bg-slate-950/90 px-4 py-1.5 font-mono text-xs font-semibold text-amber-200 shadow-lg backdrop-blur"
            >
              {interactionToast}
            </div>
          )}

          {/* Mobile Ergonomic Controls: Left Translucent Mouse/Look Pad + Right Forward/Backward/Jump/Fire */}
          {isMobileLite && (
            <>
              <div
                ref={lookPadRef}
                data-testid="mobile-look-pad"
                onPointerDown={handleLookPadPointerDown}
                onPointerMove={handleLookPadPointerMove}
                onPointerUp={handleLookPadPointerUp}
                onPointerCancel={handleLookPadPointerUp}
                onLostPointerCapture={handleLookPadPointerUp}
                className={`pointer-events-auto absolute bottom-3 left-3 flex h-32 w-32 items-center justify-center rounded-full border touch-none select-none backdrop-blur-sm transition-colors ${
                  isLookActive
                    ? "border-cyan-300/65 bg-slate-950/42 shadow-[0_0_24px_rgba(34,211,238,0.22)]"
                    : "border-white/25 bg-slate-950/28 shadow-[0_6px_24px_rgba(0,0,0,0.22)]"
                }`}
                aria-label={isEs ? "Pad táctil para enfocar cámara" : "Touch pad to look and aim"}
              >
                <div className="pointer-events-none absolute inset-x-4 h-px bg-white/12" />
                <div className="pointer-events-none absolute inset-y-4 w-px bg-white/12" />
                <span className="pointer-events-none absolute top-2 font-mono text-[9px] font-bold tracking-wider text-white/55">
                  {isEs ? "MIRAR" : "LOOK"}
                </span>
                <div
                  ref={lookNubRef}
                  className="pointer-events-none flex h-11 w-11 items-center justify-center rounded-full border border-cyan-300/65 bg-cyan-400/25 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.25)] transition-transform duration-75 will-change-transform"
                >
                  <Move className="h-4 w-4 opacity-85" />
                </div>
              </div>

              <div
                data-testid="mobile-action-pad"
                className="pointer-events-auto absolute bottom-3 right-3 flex items-end gap-2.5 touch-none select-none"
              >
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    data-testid="mobile-fire-btn"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      soundEngine.unlock();
                      setDrive({ fire: true });
                    }}
                    className="flex h-12 w-12 flex-col items-center justify-center rounded-full border border-cyan-300/55 bg-cyan-500/30 text-white backdrop-blur-sm transition-transform active:scale-95 active:bg-cyan-400/60"
                    aria-label={isEs ? "Disparar Bug Hunt" : "Fire Bug Hunt"}
                  >
                    <Crosshair className="h-4 w-4" />
                    <span className="font-mono text-[8px] font-bold leading-none mt-0.5">
                      BUG
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-jump-btn"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      soundEngine.unlock();
                      setDrive({ jump: true });
                    }}
                    className="flex h-12 w-12 flex-col items-center justify-center rounded-full border border-white/30 bg-slate-950/35 text-cyan-100 backdrop-blur-sm transition-transform active:scale-95 active:bg-cyan-500/45"
                    aria-label={isEs ? "Saltar" : "Jump"}
                  >
                    <ChevronsUp className="h-4 w-4" />
                    <span className="font-mono text-[8px] font-bold leading-none mt-0.5">
                      {isEs ? "SALTO" : "JUMP"}
                    </span>
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    data-testid="mobile-forward-btn"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      soundEngine.unlock();
                      movePointerIdsRef.current.fwd = e.pointerId;
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore synthetic pointer capture error
                      }
                      setDrive({ forward: 1 });
                    }}
                    onPointerUp={(e) => {
                      if (movePointerIdsRef.current.fwd === e.pointerId) {
                        movePointerIdsRef.current.fwd = null;
                        setDrive({
                          forward: movePointerIdsRef.current.bwd !== null ? -1 : 0,
                        });
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (movePointerIdsRef.current.fwd === e.pointerId) {
                        movePointerIdsRef.current.fwd = null;
                        setDrive({
                          forward: movePointerIdsRef.current.bwd !== null ? -1 : 0,
                        });
                      }
                    }}
                    onLostPointerCapture={(e) => {
                      if (movePointerIdsRef.current.fwd === e.pointerId) {
                        movePointerIdsRef.current.fwd = null;
                        setDrive({
                          forward: movePointerIdsRef.current.bwd !== null ? -1 : 0,
                        });
                      }
                    }}
                    className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-white/30 bg-slate-950/35 text-white backdrop-blur-sm transition-transform active:scale-95 active:bg-cyan-500/45"
                    aria-label={isEs ? "Avanzar" : "Move Forward"}
                  >
                    <ArrowUp className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-backward-btn"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      soundEngine.unlock();
                      movePointerIdsRef.current.bwd = e.pointerId;
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore synthetic pointer capture error
                      }
                      setDrive({ forward: -1 });
                    }}
                    onPointerUp={(e) => {
                      if (movePointerIdsRef.current.bwd === e.pointerId) {
                        movePointerIdsRef.current.bwd = null;
                        setDrive({
                          forward: movePointerIdsRef.current.fwd !== null ? 1 : 0,
                        });
                      }
                    }}
                    onPointerCancel={(e) => {
                      if (movePointerIdsRef.current.bwd === e.pointerId) {
                        movePointerIdsRef.current.bwd = null;
                        setDrive({
                          forward: movePointerIdsRef.current.fwd !== null ? 1 : 0,
                        });
                      }
                    }}
                    onLostPointerCapture={(e) => {
                      if (movePointerIdsRef.current.bwd === e.pointerId) {
                        movePointerIdsRef.current.bwd = null;
                        setDrive({
                          forward: movePointerIdsRef.current.fwd !== null ? 1 : 0,
                        });
                      }
                    }}
                    className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-white/30 bg-slate-950/35 text-white backdrop-blur-sm transition-transform active:scale-95 active:bg-cyan-500/45"
                    aria-label={isEs ? "Retroceder" : "Move Backward"}
                  >
                    <ArrowDown className="h-6 w-6" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* FIRST-PERSON AVATAR HAND HOLDING LAPTOP (hidden on mobile & aerial audit views) */}
      {!isModalOpen && !hideHandOverlay && !isMobileLite && (
        <div
          ref={handRef}
          className="pointer-events-none fixed bottom-20 sm:bottom-24 right-0 z-10 w-44 sm:w-64 md:w-72 transition-transform duration-100 will-change-transform"
          aria-hidden="true"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/city3d/hud/hand_laptop.png"
            alt=""
            className="w-full h-auto drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)] transition-[filter] duration-300"
            style={{ filter: handFilter }}
            draggable={false}
          />
        </div>
      )}

      {/* FIRST-PERSON EXPLORATION STATUS BAR */}
      <footer className="pointer-events-auto relative z-20 border-t-4 border-[#0066CC] bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 px-2 py-1.5 sm:px-3 sm:py-2 text-slate-100 shadow-[0_-10px_30px_rgba(0,0,0,0.6)]">
        <div className="mx-auto grid max-w-6xl grid-cols-12 items-center gap-2 sm:gap-4">
          <div className="col-span-4 sm:col-span-4 flex items-center gap-2.5">
            <canvas
              ref={minimapRef}
              width={160}
              height={88}
              onClick={handleMinimapClick}
              title={
                isEs
                  ? "Minimapa interactivo (Ciudad + Lago): haz clic para teletransportarte"
                  : "Interactive minimap (City + Lake): click any zone to fast-travel"
              }
              className="h-11 w-20 sm:h-16 sm:w-28 rounded-lg border-2 border-cyan-500/50 bg-slate-950 cursor-pointer shrink-0 shadow-inner"
            />
            <div className="hidden sm:flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-1 font-mono text-[11px] font-bold text-cyan-300">
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span>{isEs ? "MINIMAPA" : "MINIMAP"}</span>
              </div>
              <span
                ref={coordsLabelRef}
                className="font-mono text-[10px] text-slate-400"
              >
                X:0 Y:0 Z:4
              </span>
              <span className="text-[10px] text-slate-400 truncate">
                {isEs ? "Clic para salto rápido" : "Click to fast-travel"}
              </span>
            </div>
          </div>

          <div className="col-span-4 sm:col-span-4 flex items-center justify-center gap-3">
            <div className="relative flex flex-col items-center">
              <div
                className={`h-11 w-11 sm:h-18 sm:w-18 overflow-hidden rounded-xl border-2 bg-slate-900 shadow-lg transition-colors ${
                  faceState === "interact"
                    ? "border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.45)]"
                    : "border-slate-500"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={FACE_SPRITE_SRC[faceState]}
                  alt="Avatar 3D de Abraham"
                  className="h-full w-full object-cover"
                  draggable={false}
                />
              </div>
            </div>

            <div className="hidden md:flex flex-col gap-1">
              <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-white">
                <Gamepad2 className="h-3.5 w-3.5 text-amber-400" />
                <span>ABRAHAM · 100%</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Sparkles className="h-3 w-3" />
                  {visitedZones.length}/6
                </span>
                <span
                  data-testid="bug-hunt-counter"
                  className={`inline-flex items-center gap-1 font-bold ${
                    allBugsFixed ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  <Bug className="h-3 w-3" />
                  {allBugsFixed
                    ? "QA PASS ✓"
                    : `Bugs: ${bugsFixedCount}/${bugsTotalCount}`}
                </span>
                {allBugsFixed && (
                  <button
                    type="button"
                    onClick={onResetBugs}
                    className="rounded border border-emerald-400/50 p-0.5 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                    title={isEs ? "Reiniciar Bug Hunt" : "Reset Bug Hunt"}
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                {isEs
                  ? "WASD Mover · F Bug Hunt · T Hora"
                  : "WASD Move · F Bug Hunt · T Time"}
              </div>
            </div>
          </div>

          <div className="col-span-4 sm:col-span-4 flex items-center justify-end gap-1.5 sm:gap-2">
            {targetHotspot && !isModalOpen && (
              <button
                type="button"
                onClick={() => onInteract(targetHotspot)}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer md:hidden"
              >
                <Hand className="h-4 w-4" />
                <span>{isEs ? "Abrir" : "Open"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onFireClick}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-2 py-1.5 font-mono text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
              title={isEs ? "Disparar rayo de código (Tecla F)" : "Fire code bolt (Key F)"}
            >
              <Crosshair className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden lg:inline">Bug Hunt</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const bioHs = CITY_HOTSPOTS.find((h) => h.id === "hs-avatar-bio");
                if (bioHs) onInteract(bioHs);
              }}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-200 hover:border-cyan-400 hover:text-white cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-cyan-400" />
              <span>Bio</span>
            </button>

            <a
              href={`/cv-print?lang=${language}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 sm:px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30 transition-colors"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">CV PDF</span>
              <span className="sm:hidden">CV</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
