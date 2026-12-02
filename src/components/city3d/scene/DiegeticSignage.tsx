"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  CITY_HOTSPOTS,
  WALL_HEIGHT,
  getTerrainHeight,
} from "../level/map-grid";
import {
  createStandBoardTexture,
  createWoodPlankTextureSet,
} from "../level/canvas-textures";
import type { HotspotDef } from "../level/types";

interface MarqueeSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  width: number;
  height: number;
  titleEs: string;
  titleEn: string;
  subEs: string;
  subEn: string;
  accentColor: string;
  bgColor: string;
}

const BUILDING_MARQUEES: MarqueeSpec[] = [
  {
    id: "mq-cafe",
    x: -13.0,
    y: WALL_HEIGHT + 0.32,
    z: -9.62,
    rotY: 0,
    width: 3.4,
    height: 0.78,
    titleEs: "CAFÉ BIO",
    titleEn: "BIO CAFÉ",
    subEs: "BIO · PERFIL EJECUTIVO",
    subEn: "BIO · EXECUTIVE PROFILE",
    accentColor: "#005EB8",
    bgColor: "#FFFDF5",
  },
  {
    id: "mq-tech",
    x: 0.0,
    y: WALL_HEIGHT + 0.34,
    z: -9.62,
    rotY: 0,
    width: 4.3,
    height: 0.84,
    titleEs: "TECH HUB · IA PLAYGROUND",
    titleEn: "TECH HUB · AI PLAYGROUND",
    subEs: "3 APPS INTERACTIVAS EN VIVO",
    subEn: "3 LIVE INTERACTIVE APPS",
    accentColor: "#0284C7",
    bgColor: "#F0F9FF",
  },
  {
    id: "mq-lounge",
    x: -9.62,
    y: WALL_HEIGHT + 0.32,
    z: 0.0,
    rotY: Math.PI / 2,
    width: 3.8,
    height: 0.8,
    titleEs: "BISTRÓ CARRERA",
    titleEn: "CAREER BISTRO",
    subEs: "TRAYECTORIA & OPERACIONES",
    subEn: "CAREER TIMELINE & OPS",
    accentColor: "#C84B31",
    bgColor: "#FFF8F1",
  },
  {
    id: "mq-academy",
    x: 9.62,
    y: WALL_HEIGHT + 0.32,
    z: -10.0,
    rotY: -Math.PI / 2,
    width: 3.8,
    height: 0.8,
    titleEs: "ACADEMIA MODERNA",
    titleEn: "MODERN ACADEMY",
    subEs: "PAU +25 · 19 CERTIFICADOS",
    subEn: "PAU +25 · 19 CERTIFICATES",
    accentColor: "#059669",
    bgColor: "#F0FDF4",
  },
  {
    id: "mq-contact",
    x: 0.0,
    y: WALL_HEIGHT + 0.32,
    z: 9.62,
    rotY: Math.PI,
    width: 3.6,
    height: 0.8,
    titleEs: "CONTACTO & CV ATS",
    titleEn: "CONTACT & ATS CV",
    subEs: "LINKEDIN · GITHUB · EMAIL",
    subEn: "LINKEDIN · GITHUB · EMAIL",
    accentColor: "#4F46E5",
    bgColor: "#F5F3FF",
  },
];

interface FingerBladeSpec {
  postX: number;
  postZ: number;
  yOffset: number;
  rotY: number;
  labelEs: string;
  labelEn: string;
  accentColor: string;
}

const SIGNPOST_BASES = [
  { x: 2.6, z: 4.2 },
  { x: 14.2, z: -2.6 },
  { x: 27.5, z: -2.4 },
  { x: -8.5, z: -8.5 },
];

const FINGER_BLADES: FingerBladeSpec[] = [
  {
    postX: 2.6,
    postZ: 4.2,
    yOffset: 1.98,
    rotY: 0.15,
    labelEs: "← TECH HUB IA",
    labelEn: "← AI TECH HUB",
    accentColor: "#0284C7",
  },
  {
    postX: 2.6,
    postZ: 4.2,
    yOffset: 1.66,
    rotY: Math.PI / 2 - 0.18,
    labelEs: "PUENTE Y LAGO →",
    labelEn: "LAKE & BRIDGE →",
    accentColor: "#16A34A",
  },
  {
    postX: 2.6,
    postZ: 4.2,
    yOffset: 1.34,
    rotY: -0.45,
    labelEs: "← BISTRÓ CARRERA",
    labelEn: "← CAREER BISTRO",
    accentColor: "#C84B31",
  },
  {
    postX: 14.2,
    postZ: -2.6,
    yOffset: 1.98,
    rotY: 0,
    labelEs: "PARQUE NATURAL →",
    labelEn: "NATURE PARK →",
    accentColor: "#16A34A",
  },
  {
    postX: 14.2,
    postZ: -2.6,
    yOffset: 1.66,
    rotY: Math.PI / 2,
    labelEs: "← ACADEMIA 19",
    labelEn: "← ACADEMY 19",
    accentColor: "#059669",
  },
  {
    postX: 27.5,
    postZ: -2.4,
    yOffset: 1.98,
    rotY: 0.25,
    labelEs: "MIRADOR COLINA →",
    labelEn: "HILL OVERLOOK →",
    accentColor: "#15803D",
  },
  {
    postX: 27.5,
    postZ: -2.4,
    yOffset: 1.66,
    rotY: Math.PI / 2 + 0.15,
    labelEs: "MUELLE LAGO →",
    labelEn: "LAKE DOCK →",
    accentColor: "#0284C7",
  },
  {
    postX: -8.5,
    postZ: -8.5,
    yOffset: 1.98,
    rotY: -0.35,
    labelEs: "← CAFÉ BIO",
    labelEn: "← BIO CAFÉ",
    accentColor: "#005EB8",
  },
  {
    postX: -8.5,
    postZ: -8.5,
    yOffset: 1.66,
    rotY: 0.25,
    labelEs: "TECH HUB →",
    labelEn: "TECH HUB →",
    accentColor: "#0284C7",
  },
];

interface StandLecternSpec {
  hotspotId: string;
  x: number;
  z: number;
  rotY: number;
  badgeEs: string;
  badgeEn: string;
  variant: "wood" | "abs" | "chalk" | "brass";
}

const STAND_LECTERNS: StandLecternSpec[] = [
  {
    hotspotId: "hs-avatar-bio",
    x: 1.45,
    z: -0.95,
    rotY: -0.35,
    badgeEs: "PERFIL EJECUTIVO",
    badgeEn: "EXECUTIVE PROFILE",
    variant: "abs",
  },
  {
    hotspotId: "hs-barista-cafe",
    x: -11.4,
    z: -13.6,
    rotY: -0.55,
    badgeEs: "MENÚ & GUÍA 3D",
    badgeEn: "MENU & 3D GUIDE",
    variant: "chalk",
  },
  {
    hotspotId: "hs-certs-wall",
    x: 16.2,
    z: -7.2,
    rotY: -Math.PI * 0.68,
    badgeEs: "GALERÍA OFICIAL",
    badgeEn: "OFFICIAL GALLERY",
    variant: "brass",
  },
  {
    hotspotId: "hs-park-overlook",
    x: 48.6,
    z: -6.0,
    rotY: -Math.PI / 2,
    badgeEs: "MIRADOR DEL LAGO",
    badgeEn: "LAKE OVERLOOK",
    variant: "wood",
  },
];

function drawMarqueeCell(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  accentColor: string,
  bgColor: string
) {
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(4, 4, 504, 120, 20);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.roundRect(14, 14, 24, 100, 10);
  ctx.fill();

  let fontSize = 36;
  ctx.fillStyle = "#0F172A";
  while (fontSize >= 20) {
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
    if (ctx.measureText(title).width <= 430) break;
    fontSize -= 2;
  }
  ctx.fillText(title, 54, 62);

  ctx.fillStyle = "#475569";
  let subSize = 20;
  while (subSize >= 14) {
    ctx.font = `700 ${subSize}px monospace`;
    if (ctx.measureText(subtitle).width <= 430) break;
    subSize -= 1;
  }
  ctx.fillText(subtitle, 54, 98);
}

function drawStandCell(
  ctx: CanvasRenderingContext2D,
  options: {
    badge: string;
    title: string;
    subtitle: string;
    accentColor: string;
    promptText: string;
    variant: "wood" | "abs" | "chalk" | "brass";
  }
) {
  const tex = createStandBoardTexture(options);
  const srcCanvas = tex.image as HTMLCanvasElement;
  ctx.drawImage(srcCanvas, 0, 0);
  tex.dispose();
}

function buildMergedPlaneAtlasGeometry(
  placements: {
    matrix?: THREE.Matrix4;
    pos?: [number, number, number];
    rotY?: number;
    w: number;
    h: number;
    col?: number;
    row: number;
  }[],
  totalCols: number,
  totalRows: number
): THREE.BufferGeometry {
  const quadPos = [
    [-0.5, -0.5, 0],
    [0.5, -0.5, 0],
    [0.5, 0.5, 0],
    [-0.5, -0.5, 0],
    [0.5, 0.5, 0],
    [-0.5, 0.5, 0],
  ];
  const quadUv = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ];

  const totalVerts = placements.length * 6;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);

  const obj = new THREE.Object3D();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const normMat = new THREE.Matrix3();

  placements.forEach((pl, idx) => {
    if (pl.matrix) {
      obj.matrix.copy(pl.matrix);
    } else {
      const p = pl.pos ?? [0, 0, 0];
      obj.position.set(p[0], p[1], p[2]);
      obj.rotation.set(0, pl.rotY ?? 0, 0);
      obj.scale.set(pl.w, pl.h, 1);
      obj.updateMatrix();
    }
    normMat.getNormalMatrix(obj.matrix);

    const col = pl.col ?? 0;
    const uLeft = col / totalCols;
    const uRight = (col + 1) / totalCols;
    const vBottom = 1 - (pl.row + 1) / totalRows;
    const vTop = 1 - pl.row / totalRows;

    for (let k = 0; k < 6; k++) {
      const vi = idx * 6 + k;
      v.set(quadPos[k][0], quadPos[k][1], quadPos[k][2]).applyMatrix4(obj.matrix);
      n.set(0, 0, 1).applyMatrix3(normMat).normalize();

      posArr[vi * 3] = v.x;
      posArr[vi * 3 + 1] = v.y;
      posArr[vi * 3 + 2] = v.z;
      normArr[vi * 3] = n.x;
      normArr[vi * 3 + 1] = n.y;
      normArr[vi * 3 + 2] = n.z;

      uvArr[vi * 2] = quadUv[k][0] === 0 ? uLeft : uRight;
      uvArr[vi * 2 + 1] = quadUv[k][1] === 0 ? vBottom : vTop;
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  geo.computeBoundingSphere();
  return geo;
}

function buildMergedColoredParts(
  parts: {
    geometry: THREE.BufferGeometry;
    color: string;
    pos: [number, number, number];
    rot?: [number, number, number];
  }[]
): THREE.BufferGeometry {
  const expanded: { geo: THREE.BufferGeometry; col: THREE.Color; count: number }[] = [];
  let totalVerts = 0;
  const obj = new THREE.Object3D();

  for (const part of parts) {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    obj.position.set(part.pos[0], part.pos[1], part.pos[2]);
    obj.rotation.set(part.rot?.[0] ?? 0, part.rot?.[1] ?? 0, part.rot?.[2] ?? 0);
    obj.scale.set(1, 1, 1);
    obj.updateMatrix();
    g.applyMatrix4(obj.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    totalVerts += count;
    expanded.push({ geo: g, col: new THREE.Color(part.color), count });
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const colArr = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const item of expanded) {
    const p = item.geo.attributes.position;
    const n = item.geo.attributes.normal;
    for (let i = 0; i < item.count; i++) {
      const idx = (offset + i) * 3;
      posArr[idx] = p.getX(i);
      posArr[idx + 1] = p.getY(i);
      posArr[idx + 2] = p.getZ(i);
      normArr[idx] = n.getX(i);
      normArr[idx + 1] = n.getY(i);
      normArr[idx + 2] = n.getZ(i);
      colArr[idx] = item.col.r;
      colArr[idx + 1] = item.col.g;
      colArr[idx + 2] = item.col.b;
    }
    offset += item.count;
    item.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  merged.computeBoundingSphere();
  return merged;
}

export function DiegeticSignage({
  language,
  activeHotspotId,
  isMobileLite,
  onActivateHotspot,
}: {
  language: "es" | "en";
  activeHotspotId: string | null;
  isMobileLite: boolean;
  onActivateHotspot: (h: HotspotDef) => void;
}) {
  const castShadow = !isMobileLite;
  const hotspotMap = useMemo(() => {
    const m: Record<string, HotspotDef> = {};
    for (const h of CITY_HOTSPOTS) m[h.id] = h;
    return m;
  }, []);

  const woodTex = useMemo(() => createWoodPlankTextureSet(), []);
  useEffect(() => {
    return () => {
      woodTex.map.dispose();
      woodTex.bumpMap.dispose();
    };
  }, [woodTex]);

  // 1. Building Marquee + Park Arch Atlas (1 merged face draw call + 1 instanced frame draw call!)
  const { marqueeAtlasTex, marqueeFaceGeo, marqueeFrameGeo, marqueeFrameMat } =
    useMemo(() => {
      const totalRows = BUILDING_MARQUEES.length + 1;
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = totalRows * 128;
      const ctx = canvas.getContext("2d");

      if (ctx) {
        BUILDING_MARQUEES.forEach((mq, i) => {
          ctx.save();
          ctx.translate(0, i * 128);
          drawMarqueeCell(
            ctx,
            language === "es" ? mq.titleEs : mq.titleEn,
            language === "es" ? mq.subEs : mq.subEn,
            mq.accentColor,
            mq.bgColor
          );
          ctx.restore();
        });
        ctx.save();
        ctx.translate(0, BUILDING_MARQUEES.length * 128);
        drawMarqueeCell(
          ctx,
          language === "es" ? "PARQUE DEL LAGO" : "LAKE NATURE PARK",
          language === "es"
            ? "PUENTE · MUELLE · MIRADOR"
            : "ARCH BRIDGE · DOCK · HILLS",
          "#16A34A",
          "#F0FDF4"
        );
        ctx.restore();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;

      const placements: {
        pos: [number, number, number];
        rotY: number;
        w: number;
        h: number;
        row: number;
      }[] = BUILDING_MARQUEES.map((mq, i) => {
        const fwdX = Math.sin(mq.rotY) * 0.066;
        const fwdZ = Math.cos(mq.rotY) * 0.066;
        return {
          pos: [mq.x + fwdX, mq.y, mq.z + fwdZ],
          rotY: mq.rotY,
          w: mq.width,
          h: mq.height,
          row: i,
        };
      });
      placements.push({
        pos: [17.6 - 0.075, 4.18, 0],
        rotY: -Math.PI / 2,
        w: 3.76,
        h: 0.74,
        row: BUILDING_MARQUEES.length,
      });
      placements.push({
        pos: [17.6 + 0.075, 4.18, 0],
        rotY: Math.PI / 2,
        w: 3.76,
        h: 0.74,
        row: BUILDING_MARQUEES.length,
      });

      const faceGeo = buildMergedPlaneAtlasGeometry(placements, 1, totalRows);
      const frameGeo = new THREE.BoxGeometry(1, 1, 1);
      const frameMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.05 });

      return {
        marqueeAtlasTex: tex,
        marqueeFaceGeo: faceGeo,
        marqueeFrameGeo: frameGeo,
        marqueeFrameMat: frameMat,
      };
    }, [language]);

  useEffect(() => {
    return () => {
      marqueeAtlasTex.dispose();
      marqueeFaceGeo.dispose();
      marqueeFrameGeo.dispose();
      marqueeFrameMat.dispose();
    };
  }, [marqueeAtlasTex, marqueeFaceGeo, marqueeFrameGeo, marqueeFrameMat]);

  const marqueeFramesRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const inst = marqueeFramesRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    BUILDING_MARQUEES.forEach((mq, idx) => {
      dummy.position.set(mq.x, mq.y, mq.z);
      dummy.rotation.set(0, mq.rotY, 0);
      dummy.scale.set(mq.width + 0.14, mq.height + 0.14, 0.12);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      inst.setColorAt(idx, col.set(mq.accentColor));
    });
    dummy.position.set(17.6, 4.18, 0);
    dummy.rotation.set(0, -Math.PI / 2, 0);
    dummy.scale.set(3.9, 0.86, 0.14);
    dummy.updateMatrix();
    inst.setMatrixAt(BUILDING_MARQUEES.length, dummy.matrix);
    inst.setColorAt(BUILDING_MARQUEES.length, col.set("#15803D"));

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  // 2. Fingerpost Blade Boxes (1 instanced mesh) + Faces Atlas (1 merged mesh)
  const { bladeAtlasTex, bladeFaceGeo, bladeBoxGeo, bladeBoxMat } = useMemo(() => {
    const rows = FINGER_BLADES.length;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = rows * 64;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      FINGER_BLADES.forEach((b, i) => {
        ctx.save();
        ctx.translate(0, i * 64);
        ctx.fillStyle = "#FFFDF8";
        ctx.fillRect(0, 0, 256, 64);
        ctx.fillStyle = b.accentColor;
        ctx.fillRect(0, 0, 16, 64);
        ctx.strokeStyle = b.accentColor;
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, 252, 60);

        const label = language === "es" ? b.labelEs : b.labelEn;
        ctx.fillStyle = "#0F172A";
        let size = 24;
        while (size >= 15) {
          ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
          if (ctx.measureText(label).width <= 214) break;
          size -= 1;
        }
        ctx.textBaseline = "middle";
        ctx.fillText(label, 28, 33);
        ctx.restore();
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    const placements: {
      pos: [number, number, number];
      rotY: number;
      w: number;
      h: number;
      row: number;
    }[] = [];

    FINGER_BLADES.forEach((b, i) => {
      const gy = getTerrainHeight(b.postX, b.postZ) + b.yOffset;
      const cosR = Math.cos(b.rotY);
      const sinR = Math.sin(b.rotY);
      const cx = b.postX + cosR * 0.38;
      const cz = b.postZ - sinR * 0.38;
      const offX = sinR * 0.025;
      const offZ = cosR * 0.025;
      placements.push({
        pos: [cx + offX, gy, cz + offZ],
        rotY: b.rotY,
        w: 0.8,
        h: 0.17,
        row: i,
      });
      placements.push({
        pos: [cx - offX, gy, cz - offZ],
        rotY: b.rotY + Math.PI,
        w: 0.8,
        h: 0.17,
        row: i,
      });
    });

    const faceGeo = buildMergedPlaneAtlasGeometry(placements, 1, rows);
    const boxGeo = new THREE.BoxGeometry(0.84, 0.2, 0.04);
    const boxMat = new THREE.MeshStandardMaterial({ roughness: 0.35 });

    return {
      bladeAtlasTex: tex,
      bladeFaceGeo: faceGeo,
      bladeBoxGeo: boxGeo,
      bladeBoxMat: boxMat,
    };
  }, [language]);

  useEffect(() => {
    return () => {
      bladeAtlasTex.dispose();
      bladeFaceGeo.dispose();
      bladeBoxGeo.dispose();
      bladeBoxMat.dispose();
    };
  }, [bladeAtlasTex, bladeFaceGeo, bladeBoxGeo, bladeBoxMat]);

  const bladeBoxesRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const inst = bladeBoxesRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    FINGER_BLADES.forEach((b, i) => {
      const gy = getTerrainHeight(b.postX, b.postZ) + b.yOffset;
      const cosR = Math.cos(b.rotY);
      const sinR = Math.sin(b.rotY);
      dummy.position.set(b.postX + cosR * 0.38, gy, b.postZ - sinR * 0.38);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.set(b.accentColor));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  // 3. Instanced Lectern Stands (Merged Base+Pole, Tilted Frames) + 2x2 Atlas Faces (1024x640)
  const lecternStandRef = useRef<THREE.InstancedMesh>(null);
  const lecternFrameRef = useRef<THREE.InstancedMesh>(null);

  const {
    lecternStandGeo,
    lecternFrameGeo,
    lecternPostMat,
    lecternFrameMat,
    lecternAtlasTex,
    lecternFaceGeo,
    lecternHotspots,
  } = useMemo(() => {
    const basePart = new THREE.CylinderGeometry(0.24, 0.28, 0.08, 10);
    const polePart = new THREE.CylinderGeometry(0.055, 0.065, 0.9, 8);
    const standGeo = buildMergedColoredParts([
      { geometry: basePart, color: "#FFFFFF", pos: [0, 0.04, 0] },
      { geometry: polePart, color: "#FFFFFF", pos: [0, 0.49, 0] },
    ]);
    basePart.dispose();
    polePart.dispose();
    const frameGeo = new THREE.BoxGeometry(1.08, 0.68, 0.07);
    const postMat = new THREE.MeshStandardMaterial({ roughness: 0.45 });
    const frameMat = new THREE.MeshStandardMaterial({ roughness: 0.28 });

    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 640;
    const ctx = canvas.getContext("2d");

    const promptText =
      language === "es"
        ? "Pulsa [E] o clic para abrir"
        : "Press [E] or click to open";

    const parent = new THREE.Object3D();
    const tilt = new THREE.Object3D();
    const face = new THREE.Object3D();
    parent.add(tilt);
    tilt.add(face);
    tilt.position.set(0, 1.06, 0);
    tilt.rotation.set(-0.38, 0, 0);
    face.position.set(0, 0, 0.039);
    face.scale.set(1.0, 0.62, 1);

    const placements: {
      matrix: THREE.Matrix4;
      w: number;
      h: number;
      col: number;
      row: number;
    }[] = [];

    const validHs: HotspotDef[] = [];

    STAND_LECTERNS.forEach((spec, idx) => {
      const hs = hotspotMap[spec.hotspotId];
      if (!hs) return;
      validHs.push(hs);
      const col = idx % 2;
      const row = Math.floor(idx / 2);

      if (ctx) {
        ctx.save();
        ctx.translate(col * 512, row * 320);
        drawStandCell(ctx, {
          badge: language === "es" ? spec.badgeEs : spec.badgeEn,
          title: language === "es" ? hs.labelEs : hs.labelEn,
          subtitle: language === "es" ? hs.subEs : hs.subEn,
          accentColor: hs.accent,
          promptText,
          variant: spec.variant,
        });
        ctx.restore();
      }

      const gy =
        getTerrainHeight(spec.x, spec.z) +
        (spec.hotspotId === "hs-park-overlook" ? 0.17 : 0);
      parent.position.set(spec.x, gy, spec.z);
      parent.rotation.set(0, spec.rotY, 0);
      parent.updateMatrixWorld(true);

      placements.push({
        matrix: face.matrixWorld.clone(),
        w: 1.0,
        h: 0.62,
        col,
        row,
      });
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    const faceGeo = buildMergedPlaneAtlasGeometry(placements, 2, 2);

    return {
      lecternStandGeo: standGeo,
      lecternFrameGeo: frameGeo,
      lecternPostMat: postMat,
      lecternFrameMat: frameMat,
      lecternAtlasTex: tex,
      lecternFaceGeo: faceGeo,
      lecternHotspots: validHs,
    };
  }, [hotspotMap, language]);

  useEffect(() => {
    return () => {
      lecternStandGeo.dispose();
      lecternFrameGeo.dispose();
      lecternPostMat.dispose();
      lecternFrameMat.dispose();
      lecternAtlasTex.dispose();
      lecternFaceGeo.dispose();
    };
  }, [
    lecternStandGeo,
    lecternFrameGeo,
    lecternPostMat,
    lecternFrameMat,
    lecternAtlasTex,
    lecternFaceGeo,
  ]);

  useEffect(() => {
    const standInst = lecternStandRef.current;
    const frameInst = lecternFrameRef.current;
    if (!standInst || !frameInst) return;

    const parent = new THREE.Object3D();
    const child = new THREE.Object3D();
    parent.add(child);
    const col = new THREE.Color();

    STAND_LECTERNS.forEach((spec, idx) => {
      const hs = hotspotMap[spec.hotspotId];
      if (!hs) return;
      const gy =
        getTerrainHeight(spec.x, spec.z) +
        (spec.hotspotId === "hs-park-overlook" ? 0.17 : 0);

      const postColor =
        spec.variant === "wood"
          ? "#78350F"
          : spec.variant === "brass"
            ? "#B45309"
            : "#334155";

      parent.position.set(spec.x, gy, spec.z);
      parent.rotation.set(0, spec.rotY, 0);

      child.position.set(0, 0, 0);
      child.rotation.set(0, 0, 0);
      parent.updateMatrixWorld(true);
      standInst.setMatrixAt(idx, child.matrixWorld);
      standInst.setColorAt(idx, col.set(postColor));

      child.position.set(0, 1.06, 0);
      child.rotation.set(-0.38, 0, 0);
      parent.updateMatrixWorld(true);
      frameInst.setMatrixAt(idx, child.matrixWorld);
      frameInst.setColorAt(
        idx,
        col.set(activeHotspotId === hs.id ? "#22D3EE" : hs.accent)
      );
    });

    standInst.instanceMatrix.needsUpdate = true;
    frameInst.instanceMatrix.needsUpdate = true;
    if (standInst.instanceColor) standInst.instanceColor.needsUpdate = true;
    if (frameInst.instanceColor) frameInst.instanceColor.needsUpdate = true;
    standInst.computeBoundingSphere();
    frameInst.computeBoundingSphere();
  }, [activeHotspotId, hotspotMap]);

  // 4. Tactile floor welcome mats for all 12 hotspots (1 instanced draw call)
  const matsRef = useRef<THREE.InstancedMesh>(null);
  const { matGeo, matMaterial, matHeights } = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.48, 0.52, 0.016, 16);
    const m = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      roughness: 0.5,
      metalness: 0.04,
    });
    const hsY = CITY_HOTSPOTS.map((hs) => getTerrainHeight(hs.x, hs.z));
    return { matGeo: g, matMaterial: m, matHeights: hsY };
  }, []);

  useEffect(() => {
    return () => {
      matGeo.dispose();
      matMaterial.dispose();
    };
  }, [matGeo, matMaterial]);

  useEffect(() => {
    const inst = matsRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    CITY_HOTSPOTS.forEach((hs, idx) => {
      dummy.position.set(hs.x, matHeights[idx] + 0.014, hs.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      c.set(activeHotspotId === hs.id ? "#22D3EE" : hs.accent);
      inst.setColorAt(idx, c);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [activeHotspotId, matHeights]);

  const beaconRef = useRef<THREE.Mesh>(null);
  const activeHs = activeHotspotId ? hotspotMap[activeHotspotId] ?? null : null;
  useFrame(({ clock }) => {
    if (beaconRef.current && activeHs) {
      const s = 1.04 + Math.sin(clock.getElapsedTime() * 5) * 0.07;
      beaconRef.current.scale.set(s, 1, s);
    }
  });

  // 5. Instanced Wooden Posts (4 directional signposts + 2 Park Arch pillars + 6 Mirador posts = 12 in 1 draw call)
  const postsRef = useRef<THREE.InstancedMesh>(null);
  const { postGeo, postMat, postPlacements } = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.08, 0.1, 1, 8);
    const m = new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.02,
      roughness: 0.65,
    });
    const list: { x: number; y: number; z: number; h: number; r: number }[] = [];
    for (const sp of SIGNPOST_BASES) {
      const gy = getTerrainHeight(sp.x, sp.z);
      list.push({ x: sp.x, y: gy + 1.15, z: sp.z, h: 2.3, r: 1.0 });
    }
    list.push({ x: 17.6, y: 1.8, z: -2.35, h: 3.6, r: 1.45 });
    list.push({ x: 17.6, y: 1.8, z: 2.35, h: 3.6, r: 1.45 });

    const overlookY = getTerrainHeight(47.5, -6.0) + 0.17;
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.45 + (i / 5) * Math.PI * 0.9 + Math.PI;
      const px = 47.5 + Math.cos(ang) * 1.92;
      const pz = -6.0 + Math.sin(ang) * 1.92;
      list.push({ x: px, y: overlookY + 0.48, z: pz, h: 0.96, r: 0.72 });
    }
    return { postGeo: g, postMat: m, postPlacements: list };
  }, [woodTex]);

  useEffect(() => {
    return () => {
      postGeo.dispose();
      postMat.dispose();
    };
  }, [postGeo, postMat]);

  useEffect(() => {
    const inst = postsRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    postPlacements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(p.r, p.h, p.r);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [postPlacements]);

  const podiumPlaqueTex = useMemo(
    () =>
      createStandBoardTexture({
        badge: "PAU +25 · UV",
        title: language === "es" ? "8,802 Sobresaliente" : "8.802 Honors GPA",
        subtitle:
          language === "es"
            ? "19 Certificados Verificados"
            : "19 Verified Certificates",
        accentColor: "#059669",
        promptText:
          language === "es"
            ? "Pulsa [E] o clic para abrir"
            : "Press [E] or click to open",
        variant: "brass",
      }),
    [language]
  );
  useEffect(() => () => podiumPlaqueTex.dispose(), [podiumPlaqueTex]);

  const overlookY = useMemo(() => getTerrainHeight(47.5, -6.0) + 0.17, []);

  // Merged Mirador Overlook hardware (wooden top rail + telescope stand + brass barrel = 1 draw call)
  const { miradorHardwareGeo, miradorHardwareMat } = useMemo(() => {
    const rail = new THREE.TorusGeometry(1.92, 0.055, 6, 16, Math.PI * 0.9);
    const stand = new THREE.CylinderGeometry(0.06, 0.1, 1.12, 8);
    const tube = new THREE.CylinderGeometry(0.075, 0.055, 0.62, 10);

    const geo = buildMergedColoredParts([
      {
        geometry: rail,
        color: "#78350F",
        pos: [0, 0.92, 0],
        rot: [Math.PI / 2, 0, Math.PI * 0.55],
      },
      {
        geometry: stand,
        color: "#334155",
        pos: [-1.05, 0.56, 1.35],
      },
      {
        geometry: tube,
        color: "#F59E0B",
        pos: [-1.05, 1.14, 1.35],
        rot: [0.18, Math.PI * 0.25, Math.PI / 2],
      },
    ]);
    rail.dispose();
    stand.dispose();
    tube.dispose();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.2,
    });
    return { miradorHardwareGeo: geo, miradorHardwareMat: mat };
  }, []);

  useEffect(() => {
    return () => {
      miradorHardwareGeo.dispose();
      miradorHardwareMat.dispose();
    };
  }, [miradorHardwareGeo, miradorHardwareMat]);

  return (
    <>
      {/* 1. Instanced Marquee Frames + Merged Atlas Faces */}
      <instancedMesh
        ref={marqueeFramesRef}
        args={[marqueeFrameGeo, marqueeFrameMat, BUILDING_MARQUEES.length + 1]}
        castShadow={castShadow}
      />
      <mesh geometry={marqueeFaceGeo}>
        <meshStandardMaterial map={marqueeAtlasTex} roughness={0.32} metalness={0.02} />
      </mesh>

      {/* 2. Park Entrance Wooden Crossbeam */}
      <mesh position={[17.6, 3.65, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <boxGeometry args={[5.1, 0.24, 0.24]} />
        <meshStandardMaterial
          map={woodTex.map}
          bumpMap={woodTex.bumpMap}
          bumpScale={0.02}
          roughness={0.62}
        />
      </mesh>

      {/* 3. Instanced Wooden Posts (Signposts + Arch Pillars + Overlook Railing) */}
      <instancedMesh
        ref={postsRef}
        args={[postGeo, postMat, postPlacements.length]}
      />

      {/* 4. Instanced Directional Arrow Blades + Merged Atlas Faces */}
      <instancedMesh
        ref={bladeBoxesRef}
        args={[bladeBoxGeo, bladeBoxMat, FINGER_BLADES.length]}
      />
      <mesh geometry={bladeFaceGeo}>
        <meshStandardMaterial map={bladeAtlasTex} roughness={0.35} />
      </mesh>

      {/* 5. Instanced Physical Lectern Stands + Merged Atlas Faces */}
      <instancedMesh
        ref={lecternStandRef}
        args={[lecternStandGeo, lecternPostMat, STAND_LECTERNS.length]}
      />
      <instancedMesh
        ref={lecternFrameRef}
        args={[lecternFrameGeo, lecternFrameMat, STAND_LECTERNS.length]}
        onClick={(e) => {
          e.stopPropagation();
          if (typeof e.instanceId === "number" && lecternHotspots[e.instanceId]) {
            onActivateHotspot(lecternHotspots[e.instanceId]);
          }
        }}
      />
      <mesh
        geometry={lecternFaceGeo}
        onClick={(e) => {
          e.stopPropagation();
          let bestHs = lecternHotspots[0];
          let bestDist = Infinity;
          for (const hs of lecternHotspots) {
            const d = (e.point.x - hs.x) ** 2 + (e.point.z - hs.z) ** 2;
            if (d < bestDist) {
              bestDist = d;
              bestHs = hs;
            }
          }
          if (bestHs) onActivateHotspot(bestHs);
        }}
      >
        <meshStandardMaterial map={lecternAtlasTex} roughness={0.34} />
      </mesh>

      {/* 6. Academy Podium Front Brass Plaque (covers front panel cleanly) */}
      <mesh
        position={[13.64, 0.58, -10.0]}
        rotation={[0, -Math.PI / 2, 0]}
        onClick={(e) => {
          e.stopPropagation();
          if (hotspotMap["hs-pau-podium"]) {
            onActivateHotspot(hotspotMap["hs-pau-podium"]);
          }
        }}
      >
        <planeGeometry args={[0.88, 0.56]} />
        <meshStandardMaterial map={podiumPlaqueTex} roughness={0.3} />
      </mesh>

      {/* 7. Mirador Overlook Top Rail & Brass Toy Telescope (1 merged draw call) */}
      <mesh
        position={[47.5, overlookY, -6.0]}
        geometry={miradorHardwareGeo}
        material={miradorHardwareMat}
        onClick={(e) => {
          e.stopPropagation();
          if (hotspotMap["hs-park-overlook"]) {
            onActivateHotspot(hotspotMap["hs-park-overlook"]);
          }
        }}
      />

      {/* 8. Tactile Interactive Floor Mats (1 instanced draw call) */}
      <instancedMesh
        ref={matsRef}
        args={[matGeo, matMaterial, CITY_HOTSPOTS.length]}
        onClick={(e) => {
          e.stopPropagation();
          if (typeof e.instanceId === "number" && CITY_HOTSPOTS[e.instanceId]) {
            onActivateHotspot(CITY_HOTSPOTS[e.instanceId]);
          }
        }}
      />

      {/* Active Hotspot Subtle Glowing Rim */}
      {activeHs && (
        <mesh
          ref={beaconRef}
          position={[activeHs.x, getTerrainHeight(activeHs.x, activeHs.z) + 0.025, activeHs.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.52, 0.64, 28]} />
          <meshStandardMaterial
            color="#22D3EE"
            emissive="#22D3EE"
            emissiveIntensity={1.4}
            roughness={0.2}
          />
        </mesh>
      )}
    </>
  );
}
