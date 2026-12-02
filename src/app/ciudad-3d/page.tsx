import type { Metadata } from "next";
import { CityRouteLoader } from "@/components/city3d/CityRouteLoader";

export const metadata: Metadata = {
  title: "Ciudad 3D Interactiva | Abraham Martín Heras",
  description:
    "Explora en primera persona la ciudad interactiva 3D y el parque natural de Abraham Martín Heras: Bio, Trayectoria, Playground IA en vivo, 19 Certificados y Contacto.",
};

export default function City3dPortfolioPage() {
  return <CityRouteLoader />;
}
