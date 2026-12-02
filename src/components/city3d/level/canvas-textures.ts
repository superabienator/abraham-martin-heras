import * as THREE from "three";

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
) {
  const words = text.split(" ");
  let line = "";
  let lineIndex = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      if (lineIndex >= maxLines - 1) {
        ctx.fillText(
          `${line.slice(0, Math.max(0, line.length - 3))}...`,
          x,
          y + lineIndex * lineHeight
        );
        return;
      }
      ctx.fillText(line, x, y + lineIndex * lineHeight);
      line = words[i];
      lineIndex++;
    } else {
      line = testLine;
    }
  }
  if (line && lineIndex < maxLines) {
    ctx.fillText(line, x, y + lineIndex * lineHeight);
  }
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise2d(x: number, y: number, period: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2d(x0, y0);
  const b = hash2d(x1, y0);
  const c = hash2d(x0, y1);
  const d = hash2d(x1, y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function makeCanvasTexture(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeat?: boolean;
    repeatX?: number;
    repeatY?: number;
    flipY?: boolean;
    anisotropy?: number;
  } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (options.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (options.repeatX !== undefined && options.repeatY !== undefined) {
    tex.repeat.set(options.repeatX, options.repeatY);
  }
  if (options.flipY !== undefined) {
    tex.flipY = options.flipY;
  }
  tex.anisotropy = options.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

function drawTotemCard(
  ctx: CanvasRenderingContext2D,
  options: {
    badge: string;
    title: string;
    lines: string[];
    accentColor: string;
  }
) {
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, 512, 896);

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 876);

  ctx.fillStyle = options.accentColor;
  ctx.fillRect(0, 0, 512, 122);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(0, 0, 512, 22);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 25px system-ui, -apple-system, sans-serif";
  ctx.fillText(options.badge.toUpperCase(), 34, 78);

  ctx.fillStyle = "#7DD3FC";
  ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
  wrapText(ctx, options.title, 34, 185, 444, 45, 3);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(34, 340);
  ctx.lineTo(478, 340);
  ctx.stroke();

  ctx.fillStyle = "#F1F5F9";
  ctx.font = "26px system-ui, -apple-system, sans-serif";
  let curY = 396;
  for (const line of options.lines.slice(0, 5)) {
    wrapText(ctx, `• ${line}`, 34, curY, 444, 35, 2);
    curY += 84;
  }

  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.roundRect(34, 778, 444, 76, 16);
  ctx.fill();
  ctx.strokeStyle = options.accentColor;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#38BDF8";
  ctx.font = "bold 23px monospace";
  ctx.textAlign = "center";
  ctx.fillText("[E] / CLIC · INSPECCIONAR", 256, 824);
  ctx.textAlign = "left";
}

export function createTotemCanvasTexture(options: {
  badge: string;
  title: string;
  lines: string[];
  accentColor: string;
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 896;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    drawTotemCard(ctx, options);
  }

  return makeCanvasTexture(canvas, { srgb: true, flipY: false });
}

export function createKioskAtlasTexture(
  items: { badge: string; title: string; lines: string[]; accentColor: string }[]
): { texture: THREE.CanvasTexture; cols: number; rows: number } {
  const cols = 2;
  const rows = 2;
  const cellW = 256;
  const cellH = 448;
  const canvas = document.createElement("canvas");
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    items.slice(0, cols * rows).forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      ctx.save();
      ctx.translate(col * cellW, row * cellH);
      ctx.scale(cellW / 512, cellH / 896);
      drawTotemCard(ctx, item);
      ctx.restore();
    });
  }

  const texture = makeCanvasTexture(canvas, { srgb: true, flipY: false });
  return { texture, cols, rows };
}

function drawCertCard(
  ctx: CanvasRenderingContext2D,
  options: {
    title: string;
    issuer: string;
    year: string;
    category: string;
  }
) {
  ctx.fillStyle = "#FFFBEB";
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = "#059669";
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 484, 356);

  ctx.strokeStyle = "#D97706";
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, 460, 332);

  ctx.fillStyle = "#065F46";
  ctx.font = "bold 22px monospace";
  ctx.fillText(`${options.category.toUpperCase()} · ${options.year}`, 42, 74);

  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 31px system-ui, -apple-system, sans-serif";
  wrapText(ctx, options.title, 42, 134, 428, 39, 3);

  ctx.fillStyle = "#475569";
  ctx.font = "600 23px system-ui, -apple-system, sans-serif";
  wrapText(ctx, options.issuer, 42, 290, 428, 31, 2);

  ctx.fillStyle = "#059669";
  ctx.font = "bold 20px monospace";
  ctx.fillText("VERIFIED CREDENTIAL", 42, 342);
}

export function createCertAtlasTexture(
  certs: { title: string; issuer: string; year: string; category: string }[]
): { texture: THREE.CanvasTexture; cols: number; rows: number } {
  const cols = 5;
  const rows = 4;
  const cellW = 256;
  const cellH = 192;
  const canvas = document.createElement("canvas");
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#FFFBEB";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    certs.slice(0, cols * rows).forEach((cert, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      ctx.save();
      ctx.translate(col * cellW, row * cellH);
      ctx.scale(cellW / 512, cellH / 384);
      drawCertCard(ctx, cert);
      ctx.restore();
    });
  }

  const texture = makeCanvasTexture(canvas, { srgb: true, flipY: false });
  return { texture, cols, rows };
}

export function createFacadeMarqueeTexture(options: {
  title: string;
  subtitle: string;
  accentColor: string;
  bgColor?: string;
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const bg = options.bgColor ?? "#FFFDF7";
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 20);
    ctx.fill();

    // Molded ABS frame border + specular top bar
    ctx.lineWidth = 8;
    ctx.strokeStyle = options.accentColor;
    ctx.stroke();

    ctx.fillStyle = options.accentColor;
    ctx.beginPath();
    ctx.roundRect(14, 14, 24, canvas.height - 28, 10);
    ctx.fill();

    // Auto-size title so there is ZERO "..." truncation
    let fontSize = 36;
    ctx.fillStyle = "#0F172A";
    while (fontSize >= 20) {
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      if (ctx.measureText(options.title).width <= 430) break;
      fontSize -= 2;
    }
    ctx.fillText(options.title, 54, 62);

    ctx.fillStyle = "#475569";
    let subSize = 20;
    while (subSize >= 14) {
      ctx.font = `700 ${subSize}px monospace`;
      if (ctx.measureText(options.subtitle).width <= 430) break;
      subSize -= 1;
    }
    ctx.fillText(options.subtitle, 54, 98);
  }

  return makeCanvasTexture(canvas, { srgb: true });
}

export function createStandBoardTexture(options: {
  badge: string;
  title: string;
  subtitle: string;
  accentColor: string;
  promptText?: string;
  variant?: "wood" | "abs" | "chalk" | "brass";
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const variant = options.variant ?? "abs";
    const isDark = variant === "chalk";
    const isBrass = variant === "brass";
    const isWood = variant === "wood";

    ctx.fillStyle = isDark
      ? "#1E293B"
      : isBrass
        ? "#FFF7DF"
        : isWood
          ? "#FAF3E4"
          : "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header band
    ctx.fillStyle = options.accentColor;
    ctx.fillRect(0, 0, canvas.width, 70);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(0, 0, canvas.width, 14);

    // Outer molded border
    ctx.strokeStyle = isBrass ? "#B45309" : isWood ? "#78350F" : options.accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

    // Header badge
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 22px monospace";
    ctx.fillText(options.badge.toUpperCase(), 24, 46);

    // Title
    ctx.fillStyle = isDark ? "#F8FAFC" : "#0F172A";
    let titleSize = 31;
    ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;
    while (titleSize > 22 && ctx.measureText(options.title).width > 455 * 1.8) {
      titleSize -= 2;
      ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;
    }
    wrapText(ctx, options.title, 26, 120, 460, 38, 2);

    // Subtitle
    ctx.fillStyle = isDark ? "#CBD5E1" : "#475569";
    ctx.font = "600 21px system-ui, -apple-system, sans-serif";
    wrapText(ctx, options.subtitle, 26, 206, 460, 28, 2);

    // Bottom tactile [E] action bar
    ctx.fillStyle = isDark ? "#0F172A" : "#F1F5F9";
    ctx.beginPath();
    ctx.roundRect(24, 252, canvas.width - 48, 46, 12);
    ctx.fill();
    ctx.strokeStyle = options.accentColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = options.accentColor;
    ctx.beginPath();
    ctx.roundRect(34, 260, 42, 30, 8);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 19px monospace";
    ctx.textAlign = "center";
    ctx.fillText("E", 55, 281);

    ctx.textAlign = "left";
    ctx.fillStyle = isDark ? "#E2E8F0" : "#0F172A";
    ctx.font = "bold 19px system-ui, -apple-system, sans-serif";
    ctx.fillText(options.promptText ?? "Pulsa [E] o clic para abrir", 90, 282);
  }

  return makeCanvasTexture(canvas, { srgb: true });
}

export function createArrowSignTexture(options: {
  text: string;
  accentColor: string;
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#FFFDF8";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = options.accentColor;
    ctx.fillRect(0, 0, 16, canvas.height);
    ctx.strokeStyle = options.accentColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    ctx.fillStyle = "#0F172A";
    let size = 24;
    while (size >= 15) {
      ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`;
      if (ctx.measureText(options.text).width <= 214) break;
      size -= 1;
    }
    ctx.textBaseline = "middle";
    ctx.fillText(options.text, 28, canvas.height / 2 + 1);
  }

  return makeCanvasTexture(canvas, { srgb: true });
}

export function createBrickTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;
  const mortar = 3;

  if (cctx && bctx) {
    // Warm light mortar base so instanceColor tints cleanly without greying out
    cctx.fillStyle = "#DDD4CA";
    cctx.fillRect(0, 0, size, size);

    bctx.fillStyle = "#484848";
    bctx.fillRect(0, 0, size, size);

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset + mortar;
        const by = r * rowH + mortar;
        const bw = colW - mortar * 2;
        const bh = rowH - mortar * 2;

        const rnd = hash2d(c + 10, r + 20);
        const shade = Math.round(230 + rnd * 22);
        const warmR = Math.min(255, shade + 4);
        const warmB = Math.max(200, shade - 7);
        cctx.fillStyle = `rgb(${warmR}, ${shade}, ${warmB})`;
        cctx.fillRect(bx, by, bw, bh);

        // Soft upper bevel highlight
        cctx.fillStyle = "rgba(255,255,255,0.28)";
        cctx.fillRect(bx, by, bw, 3);

        const bVal = Math.round(196 + rnd * 36);
        bctx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
        bctx.fillRect(bx, by, bw, bh);
      }
    }
  }

  return {
    map: makeCanvasTexture(colorCanvas, { srgb: true, repeat: true }),
    bumpMap: makeCanvasTexture(bumpCanvas, { srgb: false, repeat: true }),
  };
}

export function createPlasterTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mctx = mapCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  if (mctx && bctx && rctx) {
    mctx.fillStyle = "#F7F7F5";
    mctx.fillRect(0, 0, size, size);

    bctx.fillStyle = "#9E9E9E";
    bctx.fillRect(0, 0, size, size);

    rctx.fillStyle = "#B8B8B8";
    rctx.fillRect(0, 0, size, size);

    // Subtle organic stucco mottling around bright neutral so instanceColor stays vibrant
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const n = smoothNoise2d(x * 0.08, y * 0.08, 20);
        const mv = Math.round(238 + n * 16);
        mctx.fillStyle = `rgb(${mv},${mv},${Math.max(225, mv - 2)})`;
        mctx.fillRect(x, y, 4, 4);

        const bv = Math.round(135 + n * 55);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(x, y, 4, 4);

        const rv = Math.round(130 + (1 - n) * 55);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x, y, 4, 4);
      }
    }

    // Modular architectural horizontal trim groove
    mctx.fillStyle = "rgba(180, 190, 204, 0.35)";
    mctx.fillRect(0, 0, size, 4);
    mctx.fillRect(0, 128, size, 4);
    bctx.fillStyle = "rgb(75,75,75)";
    bctx.fillRect(0, 0, size, 3);
    bctx.fillRect(0, 128, size, 3);
  }

  return {
    map: makeCanvasTexture(mapCanvas, { srgb: true, repeat: true }),
    bumpMap: makeCanvasTexture(bumpCanvas, { srgb: false, repeat: true }),
    roughnessMap: makeCanvasTexture(roughCanvas, { srgb: false, repeat: true }),
  };
}

export function createPlazaPaverTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const mapC = document.createElement("canvas");
  mapC.width = size;
  mapC.height = size;
  const mctx = mapC.getContext("2d");

  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bctx = bumpC.getContext("2d");

  const roughC = document.createElement("canvas");
  roughC.width = size;
  roughC.height = size;
  const rctx = roughC.getContext("2d");

  if (mctx && bctx && rctx) {
    // Clean baked mortar seams (no 6cm dark grid voids!)
    mctx.fillStyle = "#D4CBC0";
    mctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#5C5C5C";
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = "#C8C8C8";
    rctx.fillRect(0, 0, size, size);

    const grid = 4;
    const cell = size / grid;
    const gap = 3;

    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const px = c * cell + gap;
        const py = r * cell + gap;
        const pw = cell - gap * 2;
        const ph = cell - gap * 2;
        const n = hash2d(c + 3, r + 9);
        const v = Math.round(237 + n * 16);
        mctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 5})`;
        mctx.fillRect(px, py, pw, ph);

        // Soft stone highlight edge
        mctx.fillStyle = "rgba(255,255,255,0.35)";
        mctx.fillRect(px, py, pw, 2);

        const bv = Math.round(196 + n * 30);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(px, py, pw, ph);

        const rv = Math.round(125 + n * 35);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(px, py, pw, ph);
      }
    }

    // Subtle stone speckles
    for (let i = 0; i < 420; i++) {
      const sx = (i * 53) % size;
      const sy = (i * 97) % size;
      mctx.fillStyle = i % 2 === 0 ? "rgba(180,170,158,0.22)" : "rgba(255,255,255,0.25)";
      mctx.fillRect(sx, sy, 2, 2);
    }
  }

  return {
    map: makeCanvasTexture(mapC, { srgb: true, repeat: true }),
    bumpMap: makeCanvasTexture(bumpC, { srgb: false, repeat: true }),
    roughnessMap: makeCanvasTexture(roughC, { srgb: false, repeat: true }),
  };
}

export function createInteriorFloorTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const mapC = document.createElement("canvas");
  mapC.width = size;
  mapC.height = size;
  const mctx = mapC.getContext("2d");

  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bctx = bumpC.getContext("2d");

  if (mctx && bctx) {
    mctx.fillStyle = "#DBD5CC";
    mctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#686868";
    bctx.fillRect(0, 0, size, size);

    const rows = 8;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const n = hash2d(r, 17);
      const shade = Math.round(239 + n * 14);
      mctx.fillStyle = `rgb(${shade},${shade - 1},${shade - 3})`;
      mctx.fillRect(2, r * rowH + 2, size - 4, rowH - 3);
      bctx.fillStyle = `rgb(${205 + Math.round(n * 24)},${205 + Math.round(n * 24)},${205 + Math.round(n * 24)})`;
      bctx.fillRect(2, r * rowH + 2, size - 4, rowH - 3);
    }
  }

  return {
    map: makeCanvasTexture(mapC, { srgb: true, repeat: true }),
    bumpMap: makeCanvasTexture(bumpC, { srgb: false, repeat: true }),
  };
}

export function createParkTerrainTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const mapC = document.createElement("canvas");
  mapC.width = size;
  mapC.height = size;
  const mctx = mapC.getContext("2d");

  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bctx = bumpC.getContext("2d");

  const roughC = document.createElement("canvas");
  roughC.width = size;
  roughC.height = size;
  const rctx = roughC.getContext("2d");

  if (mctx && bctx && rctx) {
    // Neutral bright white-tinted organic base so TerrainWorld vertexColors (meadow/sand/path) remain accurate
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const n1 = smoothNoise2d(x * 0.05, y * 0.05, 25);
        const n2 = smoothNoise2d(x * 0.14, y * 0.14, 72);
        const mix = n1 * 0.65 + n2 * 0.35;
        const v = Math.round(222 + mix * 33);
        mctx.fillStyle = `rgb(${v}, ${Math.min(255, v + 3)}, ${v - 4})`;
        mctx.fillRect(x, y, 4, 4);

        const bv = Math.round(115 + mix * 95);
        bctx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
        bctx.fillRect(x, y, 4, 4);

        const rv = Math.round(165 + (1 - mix) * 60);
        rctx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
        rctx.fillRect(x, y, 4, 4);
      }
    }

    // Crisp grass tufts & micro pebbles
    for (let i = 0; i < 1100; i++) {
      const gx = (i * 97 + (i % 7) * 19) % size;
      const gy = (i * 151 + (i % 5) * 23) % size;
      const isHighlight = i % 3 === 0;
      mctx.fillStyle = isHighlight
        ? "rgba(255,255,255,0.22)"
        : "rgba(155,175,140,0.24)";
      mctx.fillRect(gx, gy, 3, 6);
      bctx.fillStyle = isHighlight ? "rgb(225,225,225)" : "rgb(110,110,110)";
      bctx.fillRect(gx, gy, 3, 6);
    }
  }

  return {
    map: makeCanvasTexture(mapC, {
      srgb: true,
      repeat: true,
      repeatX: 14,
      repeatY: 16,
    }),
    bumpMap: makeCanvasTexture(bumpC, {
      srgb: false,
      repeat: true,
      repeatX: 14,
      repeatY: 16,
    }),
    roughnessMap: makeCanvasTexture(roughC, {
      srgb: false,
      repeat: true,
      repeatX: 14,
      repeatY: 16,
    }),
  };
}

export function createStoneMasonryTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const mapC = document.createElement("canvas");
  mapC.width = size;
  mapC.height = size;
  const mctx = mapC.getContext("2d");

  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bctx = bumpC.getContext("2d");

  if (mctx && bctx) {
    mctx.fillStyle = "#64748B";
    mctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#505050";
    bctx.fillRect(0, 0, size, size);

    const rows = 6;
    const cols = 4;
    const rw = size / cols;
    const rh = size / rows;

    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * rw + off + 3;
        const y = r * rh + 3;
        const n = hash2d(c + 31, r + 7);
        const s = Math.round(145 + n * 48);
        mctx.fillStyle = `rgb(${s}, ${s + 6}, ${s + 14})`;
        mctx.fillRect(x, y, rw - 6, rh - 6);

        const bv = Math.round(180 + n * 45);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(x, y, rw - 6, rh - 6);
      }
    }
  }

  return {
    map: makeCanvasTexture(mapC, { srgb: true, repeat: true, repeatX: 2, repeatY: 1 }),
    bumpMap: makeCanvasTexture(bumpC, { srgb: false, repeat: true, repeatX: 2, repeatY: 1 }),
  };
}

export function createWoodPlankTextureSet(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const mapC = document.createElement("canvas");
  mapC.width = size;
  mapC.height = size;
  const mctx = mapC.getContext("2d");

  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bctx = bumpC.getContext("2d");

  if (mctx && bctx) {
    mctx.fillStyle = "#7C4A22";
    mctx.fillRect(0, 0, size, size);
    bctx.fillStyle = "#666666";
    bctx.fillRect(0, 0, size, size);

    const planks = 6;
    const ph = size / planks;
    for (let p = 0; p < planks; p++) {
      const n = hash2d(p, 41);
      const r = Math.round(142 + n * 34);
      const g = Math.round(88 + n * 24);
      const b = Math.round(44 + n * 16);
      mctx.fillStyle = `rgb(${r},${g},${b})`;
      mctx.fillRect(0, p * ph + 2, size, ph - 4);
      bctx.fillStyle = `rgb(${180 + Math.round(n * 35)},${180 + Math.round(n * 35)},${180 + Math.round(n * 35)})`;
      bctx.fillRect(0, p * ph + 2, size, ph - 4);

      for (let gIdx = 0; gIdx < 5; gIdx++) {
        mctx.fillStyle = "rgba(85, 42, 16, 0.22)";
        mctx.fillRect(0, p * ph + 6 + gIdx * 7, size, 2);
      }
    }
  }

  return {
    map: makeCanvasTexture(mapC, { srgb: true, repeat: true }),
    bumpMap: makeCanvasTexture(bumpC, { srgb: false, repeat: true }),
  };
}

export function createWaterTextureSet(): {
  normalMap: THREE.DataTexture;
  causticMap: THREE.CanvasTexture;
  foamMap: THREE.CanvasTexture;
} {
  // 1. 512x512 seamless tangent-space wave normal map
  const nSize = 512;
  const data = new Uint8Array(nSize * nSize * 4);
  const twoPi = Math.PI * 2;

  for (let y = 0; y < nSize; y++) {
    const v = (y / nSize) * twoPi;
    for (let x = 0; x < nSize; x++) {
      const u = (x / nSize) * twoPi;
      // Sum of seamless harmonic wave derivatives
      const dx =
        Math.cos(u * 3 + v * 2) * 0.45 +
        Math.cos(u * 5 - v * 3) * 0.32 +
        Math.cos(u * 8 + v * 7) * 0.18 +
        Math.cos(u * 13 - v * 9) * 0.08;
      const dy =
        Math.cos(u * 2 + v * 4) * 0.42 +
        Math.sin(u * 4 - v * 5) * 0.30 +
        Math.sin(u * 7 + v * 9) * 0.18 +
        Math.cos(u * 11 + v * 12) * 0.08;

      const nx = -dx * 0.42;
      const ny = -dy * 0.42;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);

      const idx = (y * nSize + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(data, nSize, nSize, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(5, 9);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.needsUpdate = true;

  // 2. 256x256 seamless shimmering caustic lattice
  const cSize = 256;
  const cCanvas = document.createElement("canvas");
  cCanvas.width = cSize;
  cCanvas.height = cSize;
  const cctx = cCanvas.getContext("2d");
  if (cctx) {
    cctx.fillStyle = "#084C6E";
    cctx.fillRect(0, 0, cSize, cSize);
    for (let y = 0; y < cSize; y += 2) {
      const py = (y / cSize) * twoPi;
      for (let x = 0; x < cSize; x += 2) {
        const px = (x / cSize) * twoPi;
        const w1 = Math.sin(px * 3 + Math.sin(py * 2));
        const w2 = Math.cos(py * 3 + Math.cos(px * 2));
        const ridge = Math.pow(Math.max(0, 1 - Math.abs(w1 + w2) * 0.65), 3);
        if (ridge > 0.15) {
          const a = Math.min(0.85, ridge * 0.85);
          cctx.fillStyle = `rgba(186, 246, 255, ${a.toFixed(2)})`;
          cctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }
  const causticMap = makeCanvasTexture(cCanvas, {
    srgb: true,
    repeat: true,
    repeatX: 4,
    repeatY: 7,
  });

  // 3. 256x64 seamless bubbly shoreline foam band
  const fCanvas = document.createElement("canvas");
  fCanvas.width = 256;
  fCanvas.height = 64;
  const fctx = fCanvas.getContext("2d");
  if (fctx) {
    fctx.clearRect(0, 0, 256, 64);
    const grad = fctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.0, "rgba(255,255,255,0.0)");
    grad.addColorStop(0.35, "rgba(236,254,255,0.55)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.88)");
    grad.addColorStop(0.8, "rgba(224,247,255,0.35)");
    grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
    fctx.fillStyle = grad;
    fctx.fillRect(0, 0, 256, 64);

    for (let i = 0; i < 48; i++) {
      const bx = (i * 29) % 256;
      const by = 22 + ((i * 17) % 22);
      const r = 3 + (i % 4) * 1.5;
      fctx.fillStyle = "rgba(255,255,255,0.75)";
      fctx.beginPath();
      fctx.arc(bx, by, r, 0, Math.PI * 2);
      fctx.fill();
    }
  }
  const foamMap = makeCanvasTexture(fCanvas, {
    srgb: true,
    repeat: true,
    repeatX: 12,
    repeatY: 1,
  });

  return { normalMap, causticMap, foamMap };
}

export function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0.0, "rgba(255,255,255,1.0)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.72)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.22)");
    grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  return makeCanvasTexture(canvas, { srgb: true });
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, "rgba(15, 23, 42, 0.36)");
    grad.addColorStop(0.55, "rgba(15, 23, 42, 0.14)");
    grad.addColorStop(1, "rgba(15, 23, 42, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  return makeCanvasTexture(canvas, { srgb: false });
}
