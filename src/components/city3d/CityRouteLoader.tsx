"use client";

import dynamic from "next/dynamic";

const CityPortfolioClient = dynamic(() => import("./CityPortfolioClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-slate-950 text-slate-100">
      <div className="h-16 w-16 animate-pulse overflow-hidden rounded-2xl border-2 border-cyan-400 bg-slate-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/city3d/hud/face_idle.png"
          alt="Cargando Ciudad 3D"
          className="h-full w-full object-cover"
        />
      </div>
      <div className="font-mono text-sm font-bold tracking-wider text-cyan-300">
        LOADING INTERACTIVE 3D CITY · 22 GLB ASSETS...
      </div>
    </div>
  ),
});

export function CityRouteLoader() {
  return <CityPortfolioClient />;
}
