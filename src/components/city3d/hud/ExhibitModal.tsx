"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Layers,
  MapPin,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { CVData } from "@/data/cv-data";
import { DataCleaner } from "@/components/apps/data-cleaner";
import { PipelineSimulator } from "@/components/apps/pipeline-simulator";
import { CvChat } from "@/components/apps/cv-chat";
import { ZONE_TELEPORTS } from "../level/map-grid";
import type { HotspotDef, ZoneId } from "../level/types";

interface ExhibitModalProps {
  hotspot: HotspotDef | null;
  cv: CVData;
  language: "es" | "en";
  onClose: () => void;
  onSwitchToChat: () => void;
  onTeleportZone: (zone: ZoneId) => void;
}

export function ExhibitModal({
  hotspot,
  cv,
  language,
  onClose,
  onSwitchToChat,
  onTeleportZone,
}: ExhibitModalProps) {
  const [certQuery, setCertQuery] = useState("");
  const [copiedEmail, setCopiedEmail] = useState(false);

  const isEs = language === "es";

  useEffect(() => {
    if (!hotspot) return;
    if (typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock();
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hotspot, onClose]);

  if (!hotspot) return null;

  const title = isEs ? hotspot.labelEs : hotspot.labelEn;
  const emailSocial = cv.profile.socials.find((s) => s.id === "email");
  const emailAddress = emailSocial?.username ?? "contacto@abraham.dev";

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(emailAddress);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const filteredCerts = cv.certifications.filter((c) => {
    const q = certQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.issuer.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-slate-700/70 border-t-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-[0_25px_70px_rgba(0,0,0,0.6)]"
        style={{ borderTopColor: hotspot.accent }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="h-3 w-3 rounded-full shrink-0"
              style={{ backgroundColor: hotspot.accent }}
            />
            <h2 className="text-sm sm:text-base font-bold truncate">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>ESC</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-4 sm:p-6 space-y-6">
          {hotspot.kind === "app-cleaner" && <DataCleaner />}
          {hotspot.kind === "app-pipeline" && <PipelineSimulator />}
          {hotspot.kind === "app-chat" && <CvChat />}

          {hotspot.kind === "avatar-bio" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-blue-200 dark:border-cyan-500/30 bg-blue-50/60 dark:bg-slate-800/70 p-5">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-cyan-400">
                    {cv.profile.role}
                  </p>
                  <h3 className="text-2xl font-bold mt-1">{cv.profile.name}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                    {cv.profile.tagline}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSwitchToChat}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-cyan-500 shrink-0 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{isEs ? "Hablar con Ask My CV" : "Open Ask My CV"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <h4 className="font-mono text-xs font-bold uppercase text-violet-600 dark:text-cyan-400 mb-2">
                    {isEs ? "Perfil Híbrido Real" : "Hybrid Real-World Profile"}
                  </h4>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {cv.profile.executiveSummary}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <h4 className="font-mono text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-2">
                    {isEs ? "Propuesta de Valor" : "Value Proposition"}
                  </h4>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {cv.profile.valueProposition}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {cv.profile.metrics.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5"
                  >
                    <div className="text-2xl font-bold font-mono text-cyan-600 dark:text-cyan-400">
                      {m.value}
                    </div>
                    <div className="text-xs font-semibold mt-1">{m.label}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {cv.languages.map((lang) => (
                  <div
                    key={lang.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">{lang.language}</span>
                      <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                        {lang.cefr}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500"
                        style={{ width: `${lang.fluencyPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {hotspot.kind === "barista" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isEs
                  ? "¡Bienvenido a Café Bio en la Plaza Central! Puedes caminar libremente por las calles o teletransportarte directamente a cualquiera de las 6 zonas practicables de la ciudad y el parque:"
                  : "Welcome to Bio Café in the Central Plaza! Walk freely through the streets or fast-travel directly to any of the 6 practicable city & park districts:"}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(Object.keys(ZONE_TELEPORTS) as ZoneId[]).map((zId) => {
                  const z = ZONE_TELEPORTS[zId];
                  return (
                    <button
                      key={zId}
                      type="button"
                      onClick={() => {
                        onTeleportZone(zId);
                        onClose();
                      }}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 text-left hover:border-cyan-400 transition-colors cursor-pointer"
                    >
                      <span
                        className="mt-1 h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: z.color }}
                      />
                      <div>
                        <div className="text-sm font-bold">
                          {isEs ? z.labelEs : z.labelEn}
                        </div>
                        <div className="text-xs text-cyan-600 dark:text-cyan-400 mt-1">
                          {isEs ? "Ir a esta zona →" : "Travel here →"}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {hotspot.kind === "timeline" && (
            <div className="space-y-4">
              {cv.timeline.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border p-4 ${
                    idx === hotspot.entryIndex
                      ? "border-amber-400 bg-amber-50/50 dark:bg-amber-500/10"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-amber-500" />
                      <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        {entry.period}
                      </span>
                      <span className="text-xs text-slate-500">
                        · {entry.organization}
                      </span>
                    </div>
                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold">
                      {entry.badgeText}
                    </span>
                  </div>
                  <h3 className="text-base font-bold mt-1.5">{entry.role}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    {entry.summary}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {entry.achievements.map((ach, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{ach}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {hotspot.kind === "bento" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cv.bentoCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-cyan-500" />
                    <h3 className="text-sm font-bold">{cat.title}</h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {cat.businessImpact}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.skills.map((sk) => (
                      <span
                        key={sk.name}
                        className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-1 text-[11px] font-medium"
                      >
                        {sk.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {(hotspot.kind === "certifications" ||
            hotspot.kind === "pau-podium") && (
            <div className="space-y-4">
              {hotspot.kind === "pau-podium" && (
                <div className="rounded-xl border-2 border-emerald-400/70 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 flex items-center gap-3">
                  <Award className="h-8 w-8 text-amber-500 shrink-0" />
                  <div>
                    <div className="text-sm font-bold">
                      {isEs
                        ? "PAU +25 Universitat de València — Nota Media 8,802 (Sobresaliente)"
                        : "University Access Exam (+25) Universitat de València — 8.802 GPA"}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {isEs
                        ? "Junto con Google Cybersecurity (260h), Python (260h), Google AI Pro e IBM/BeJob (70h)."
                        : "Alongside Google Cybersecurity (260h), Python (260h), Google AI Pro, and IBM/BeJob (70h)."}
                    </div>
                  </div>
                </div>
              )}

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={certQuery}
                  onChange={(e) => setCertQuery(e.target.value)}
                  placeholder={
                    isEs
                      ? "Filtrar entre las 19 certificaciones (Google, Python, IA, RGPD...)"
                      : "Filter across 19 certifications (Google, Python, AI, GDPR...)"
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-4 py-2 text-sm outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCerts.map((cert) => (
                  <div
                    key={cert.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                      <span>{cert.category}</span>
                      <span>{cert.year}</span>
                    </div>
                    <div className="text-sm font-bold">{cert.title}</div>
                    <div className="text-xs text-slate-500">{cert.issuer}</div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      ID: {cert.credentialCode}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {hotspot.kind === "park-overlook" && (
            <div className="space-y-5">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-slate-800/70 p-5">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {isEs ? "Parque Natural · Arquitectura 3D Web" : "Nature Park · Web 3D Architecture"}
                </p>
                <h3 className="text-xl font-bold mt-1">
                  {isEs
                    ? "Puente, Lago y Colinas en Tiempo Real (60 FPS)"
                    : "Real-Time Arch Bridge, Lake & Rolling Hills (60 FPS)"}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                  {isEs
                    ? "Este entorno combina React Three Fiber v9, Three.js 0.187, geometría modular comprimida con Meshopt, terreno procedimental con mapa de altura continuo, animales instanciados y el minijuego Bug Hunt con cero dependencias externas."
                    : "This world combines React Three Fiber v9, Three.js 0.187, Meshopt-compressed modular geometry, continuous heightfield terrain, instanced wildlife, and the Bug Hunt QA minigame with zero external dependencies."}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(Object.keys(ZONE_TELEPORTS) as ZoneId[]).map((zId) => {
                  const z = ZONE_TELEPORTS[zId];
                  return (
                    <button
                      key={zId}
                      type="button"
                      onClick={() => {
                        onClose();
                        onTeleportZone(zId);
                      }}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-left text-xs font-semibold hover:border-cyan-400 cursor-pointer"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: z.color }}
                      />
                      <span className="truncate">{isEs ? z.shortEs : z.shortEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {hotspot.kind === "contact" && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <MapPin className="h-4 w-4 text-cyan-500" />
                <span>{cv.profile.location}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {cv.profile.socials.map((soc) => (
                  <a
                    key={soc.id}
                    href={soc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-cyan-400 transition-colors"
                  >
                    <div>
                      <div className="text-xs font-mono text-slate-500">
                        {soc.label}
                      </div>
                      <div className="text-sm font-bold mt-0.5">
                        {soc.username}
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 text-cyan-500" />
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold hover:border-cyan-400 cursor-pointer"
                >
                  {copiedEmail ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4 text-cyan-500" />
                  )}
                  <span>
                    {copiedEmail
                      ? isEs
                        ? "Email copiado"
                        : "Email copied"
                      : isEs
                        ? `Copiar ${emailAddress}`
                        : `Copy ${emailAddress}`}
                  </span>
                </button>

                <a
                  href={`/cv-print?lang=${language}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
                >
                  <Download className="h-4 w-4" />
                  <span>
                    {isEs ? "Abrir CV Imprimible ATS" : "Open Printable ATS CV"}
                  </span>
                </a>

                <Link
                  href="/"
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-4 py-2.5 text-sm font-bold text-white dark:text-slate-950"
                >
                  <span>
                    {isEs ? "Volver al Portfolio Web" : "Back to Classic Web"}
                  </span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
