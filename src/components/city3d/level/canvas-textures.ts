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

export interface CanvasFontPalette {
  serif: string;
  display: string;
  tech: string;
  mono: string;
}

function readCssFontVar(varName: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement)
    .getPropertyValue(varName)
    .trim();
  return val ? `${val}, ${fallback}` : fallback;
}

export function resolveCanvasFonts(): CanvasFontPalette {
  return {
    serif: readCssFontVar("--font-fraunces", "Georgia, 'Times New Roman', serif"),
    display: readCssFontVar(
      "--font-montserrat",
      "system-ui, -apple-system, sans-serif"
    ),
    tech: readCssFontVar(
      "--font-space-grotesk",
      "system-ui, -apple-system, sans-serif"
    ),
    mono: readCssFontVar("--font-geist-mono", "ui-monospace, monospace"),
  };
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

export function fbm2d(x: number, y: number, basePeriod: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < 4; o++) {
    sum +=
      smoothNoise2d(x * freq, y * freq, Math.max(1, Math.round(basePeriod * freq))) *
      amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function drawRivets(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  inset: number,
  color: string
) {
  ctx.fillStyle = color;
  const pts: [number, number][] = [
    [inset, inset],
    [w - inset, inset],
    [inset, h - inset],
    [w - inset, h - inset],
  ];
  for (const [rx, ry] of pts) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }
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

export type MarqueeTheme =
  | "cafe"
  | "bistro"
  | "tech"
  | "academy"
  | "contact"
  | "park";

export function drawStyledMarqueeCell(
  ctx: CanvasRenderingContext2D,
  options: {
    title: string;
    subtitle: string;
    accentColor: string;
    bgColor?: string;
    theme?: MarqueeTheme;
  }
) {
  const fonts = resolveCanvasFonts();
  const theme = options.theme ?? "tech";
  const w = 512;
  const h = 128;

  // 1. Base substrate fill
  if (theme === "park") {
    const woodGrad = ctx.createLinearGradient(0, 0, 0, h);
    woodGrad.addColorStop(0, "#FAF0DC");
    woodGrad.addColorStop(0.5, "#F3E3C3");
    woodGrad.addColorStop(1, "#E7D1A7");
    ctx.fillStyle = woodGrad;
  } else if (theme === "academy") {
    const brassGrad = ctx.createLinearGradient(0, 0, w, h);
    brassGrad.addColorStop(0, "#FFFBEB");
    brassGrad.addColorStop(0.5, "#FEF3C7");
    brassGrad.addColorStop(1, "#FDE68A");
    ctx.fillStyle = brassGrad;
  } else if (theme === "tech") {
    const techGrad = ctx.createLinearGradient(0, 0, 0, h);
    techGrad.addColorStop(0, "#0F172A");
    techGrad.addColorStop(1, "#16243E");
    ctx.fillStyle = techGrad;
  } else {
    ctx.fillStyle = options.bgColor ?? "#FFFDF7";
  }
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 18);
  ctx.fill();

  // 2. Material micro-texture
  if (theme === "park") {
    ctx.fillStyle = "rgba(120, 68, 24, 0.08)";
    for (let y = 12; y < h - 12; y += 9) {
      ctx.fillRect(10, y, w - 20, 2);
    }
  } else if (theme === "tech") {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.09)";
    ctx.lineWidth = 1;
    for (let gx = 24; gx < w - 12; gx += 28) {
      ctx.beginPath();
      ctx.moveTo(gx, 10);
      ctx.lineTo(gx, h - 10);
      ctx.stroke();
    }
  } else if (theme === "cafe" || theme === "bistro") {
    for (let i = 0; i < 110; i++) {
      const px = 14 + ((i * 47) % (w - 28));
      const py = 12 + ((i * 29) % (h - 24));
      ctx.fillStyle = "rgba(180, 140, 100, 0.07)";
      ctx.fillRect(px, py, 2, 2);
    }
  }

  // 3. Outer & inner ornamental frame
  ctx.lineWidth = 7;
  ctx.strokeStyle = options.accentColor;
  ctx.beginPath();
  ctx.roundRect(5, 5, w - 10, h - 10, 18);
  ctx.stroke();

  if (theme === "cafe" || theme === "bistro" || theme === "academy" || theme === "park") {
    ctx.lineWidth = 2;
    ctx.strokeStyle =
      theme === "academy"
        ? "rgba(180, 83, 9, 0.48)"
        : theme === "park"
          ? "rgba(120, 53, 15, 0.35)"
          : "rgba(15, 23, 42, 0.14)";
    ctx.beginPath();
    ctx.roundRect(14, 14, w - 28, h - 28, 12);
    ctx.stroke();
  }

  // Left accent crest / bar
  ctx.fillStyle = options.accentColor;
  ctx.beginPath();
  ctx.roundRect(18, 20, 18, h - 40, 8);
  ctx.fill();

  drawRivets(
    ctx,
    w,
    h,
    20,
    theme === "tech" ? "rgba(56, 189, 248, 0.65)" : "rgba(120, 113, 108, 0.35)"
  );

  // 4. Typography selection by district personality
  const titleFont =
    theme === "cafe" || theme === "bistro" || theme === "academy" || theme === "park"
      ? fonts.serif
      : theme === "tech"
        ? fonts.tech
        : fonts.display;
  const subFont = theme === "tech" ? fonts.mono : fonts.tech;

  let fontSize = 37;
  while (fontSize >= 20) {
    ctx.font = `900 ${fontSize}px ${titleFont}`;
    if (ctx.measureText(options.title).width <= 420) break;
    fontSize -= 2;
  }

  // Soft extruded shadow + main ink
  ctx.fillStyle =
    theme === "tech" ? "rgba(2, 6, 23, 0.85)" : "rgba(15, 23, 42, 0.14)";
  ctx.fillText(options.title, 52, 63);
  ctx.fillStyle = theme === "tech" ? "#F8FAFC" : "#111827";
  ctx.fillText(options.title, 50, 61);

  // Thin rule between title & subtitle
  ctx.fillStyle =
    theme === "tech" ? "rgba(56, 189, 248, 0.45)" : `${options.accentColor}44`;
  ctx.fillRect(50, 72, 340, 2);

  let subSize = 18;
  while (subSize >= 13) {
    ctx.font = `700 ${subSize}px ${subFont}`;
    if (ctx.measureText(options.subtitle).width <= 420) break;
    subSize -= 1;
  }
  ctx.fillStyle = theme === "tech" ? "#7DD3FC" : "#475569";
  ctx.fillText(options.subtitle, 50, 99);
}

export function createFacadeMarqueeTexture(options: {
  title: string;
  subtitle: string;
  accentColor: string;
  bgColor?: string;
  theme?: MarqueeTheme;
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    drawStyledMarqueeCell(ctx, options);
  }

  return makeCanvasTexture(canvas, { srgb: true });
}

export function drawStyledFingerBlade(
  ctx: CanvasRenderingContext2D,
  options: { label: string; accentColor: string; isPark?: boolean }
) {
  const fonts = resolveCanvasFonts();
  const w = 256;
  const h = 64;
  const isPark = Boolean(options.isPark);

  if (isPark) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#FAF0DC");
    grad.addColorStop(1, "#ECD9B4");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(120, 68, 24, 0.09)";
    for (let y = 10; y < h; y += 11) {
      ctx.fillRect(0, y, w, 2);
    }
  } else {
    ctx.fillStyle = "#FFFDF9";
    ctx.fillRect(0, 0, w, h);
  }

  ctx.fillStyle = options.accentColor;
  ctx.fillRect(0, 0, 14, h);
  ctx.strokeStyle = isPark ? "#78350F" : options.accentColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const fontFamily = isPark ? fonts.serif : fonts.tech;
  let size = 22;
  while (size >= 14) {
    ctx.font = `800 ${size}px ${fontFamily}`;
    if (ctx.measureText(options.label).width <= 212) break;
    size -= 1;
  }
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
  ctx.fillText(options.label, 25, h / 2 + 2);
  ctx.fillStyle = isPark ? "#291808" : "#0F172A";
  ctx.fillText(options.label, 24, h / 2 + 1);
}

export function createStandBoardTexture(options: {
  badge: string;
  title: string;
  subtitle: string;
  accentColor: string;
  promptText?: string;
  variant?: "wood" | "abs" | "chalk" | "brass";
  fontStyle?: "editorial" | "tech" | "park" | "academy";
}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const fonts = resolveCanvasFonts();
    const variant = options.variant ?? "abs";
    const fontStyle =
      options.fontStyle ??
      (variant === "chalk"
        ? "editorial"
        : variant === "brass"
          ? "academy"
          : variant === "wood"
            ? "park"
            : "tech");
    const isDark = variant === "chalk";
    const isBrass = variant === "brass";
    const isWood = variant === "wood";

    if (isDark) {
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, "#1C2434");
      grad.addColorStop(1, "#131924");
      ctx.fillStyle = grad;
    } else if (isBrass) {
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, "#FFFDF2");
      grad.addColorStop(0.5, "#FEF7DA");
      grad.addColorStop(1, "#FDE8B0");
      ctx.fillStyle = grad;
    } else if (isWood) {
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, "#FBF2DF");
      grad.addColorStop(1, "#EEDBB7");
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = "#FFFFFF";
    }
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Physical texture grain
    if (isWood) {
      ctx.fillStyle = "rgba(120, 68, 24, 0.065)";
      for (let y = 78; y < canvas.height - 16; y += 14) {
        ctx.fillRect(10, y, canvas.width - 20, 2);
      }
    } else if (isDark) {
      for (let i = 0; i < 160; i++) {
        const px = 12 + ((i * 53) % (canvas.width - 24));
        const py = 74 + ((i * 37) % (canvas.height - 90));
        ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
        ctx.fillRect(px, py, 2, 2);
      }
    } else if (fontStyle === "tech") {
      ctx.strokeStyle = "rgba(2, 132, 199, 0.06)";
      ctx.lineWidth = 1;
      for (let gx = 28; gx < canvas.width - 14; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 72);
        ctx.lineTo(gx, canvas.height - 14);
        ctx.stroke();
      }
    }

    // Header band
    ctx.fillStyle = options.accentColor;
    ctx.fillRect(0, 0, canvas.width, 70);
    ctx.fillStyle = "rgba(255,255,255,0.20)";
    ctx.fillRect(0, 0, canvas.width, 13);

    // Outer molded border + subtle inner fillet
    ctx.strokeStyle = isBrass ? "#B45309" : isWood ? "#78350F" : options.accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.strokeStyle = isDark
      ? "rgba(255, 255, 255, 0.14)"
      : "rgba(15, 23, 42, 0.10)";
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 78, canvas.width - 32, canvas.height - 94);

    drawRivets(
      ctx,
      canvas.width,
      canvas.height,
      20,
      isBrass ? "rgba(180, 83, 9, 0.55)" : "rgba(255, 255, 255, 0.55)"
    );

    // Header badge
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 21px ${fonts.mono}`;
    ctx.fillText(options.badge.toUpperCase(), 32, 45);

    const titleFamily =
      fontStyle === "editorial" || fontStyle === "academy" || fontStyle === "park"
        ? fonts.serif
        : fonts.display;
    const subFamily = fontStyle === "tech" ? fonts.tech : fonts.display;

    // Title with soft drop shadow
    let titleSize = 31;
    ctx.font = `800 ${titleSize}px ${titleFamily}`;
    while (titleSize > 22 && ctx.measureText(options.title).width > 445 * 1.8) {
      titleSize -= 2;
      ctx.font = `800 ${titleSize}px ${titleFamily}`;
    }
    ctx.fillStyle = isDark ? "rgba(0,0,0,0.45)" : "rgba(15,23,42,0.10)";
    wrapText(ctx, options.title, 28, 122, 456, 38, 2);
    ctx.fillStyle = isDark ? "#F8FAFC" : "#0F172A";
    wrapText(ctx, options.title, 26, 120, 456, 38, 2);

    // Subtitle
    ctx.fillStyle = isDark ? "#CBD5E1" : "#475569";
    ctx.font = `600 20px ${subFamily}`;
    wrapText(ctx, options.subtitle, 26, 206, 456, 28, 2);

    // Bottom tactile [E] action bar
    ctx.fillStyle = isDark ? "#0F172A" : "#F8FAFC";
    ctx.beginPath();
    ctx.roundRect(24, 252, canvas.width - 48, 44, 12);
    ctx.fill();
    ctx.strokeStyle = options.accentColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = options.accentColor;
    ctx.beginPath();
    ctx.roundRect(34, 259, 40, 30, 8);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 18px ${fonts.mono}`;
    ctx.textAlign = "center";
    ctx.fillText("E", 54, 280);

    ctx.textAlign = "left";
    ctx.fillStyle = isDark ? "#E2E8F0" : "#0F172A";
    ctx.font = `700 18px ${subFamily}`;
    ctx.fillText(options.promptText ?? "Pulsa [E] o clic para abrir", 88, 280);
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
    drawStyledFingerBlade(ctx, {
      label: options.text,
      accentColor: options.accentColor,
    });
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
    // Seamless multi-octave earthy micro-soil + organic clumps (keeps neutral-bright base for accurate vertexColors)
    for (let y = 0; y < size; y += 2) {
      const v = (y / size) * 8;
      for (let x = 0; x < size; x += 2) {
        const u = (x / size) * 8;
        const coarse = fbm2d(u, v, 8);
        const fine = fbm2d(u * 4, v * 4, 32);
        const grain = hash2d(x * 0.5, y * 0.5);
        const mix = coarse * 0.55 + fine * 0.35 + grain * 0.1;

        const base = Math.round(188 + mix * 64);
        const warmR = Math.min(255, base + Math.round((1 - fine) * 10));
        const warmG = Math.min(255, base + 2);
        const warmB = Math.max(150, base - Math.round((1 - fine) * 12));
        mctx.fillStyle = `rgb(${warmR},${warmG},${warmB})`;
        mctx.fillRect(x, y, 2, 2);

        const bv = Math.round(78 + mix * 162);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(x, y, 2, 2);

        const rv = Math.round(150 + (1 - mix) * 90);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x, y, 2, 2);
      }
    }

    // Organic pebbles, tiny dry twigs and soil pores
    for (let i = 0; i < 650; i++) {
      const px = (i * 89 + (i % 11) * 17) % size;
      const py = (i * 137 + (i % 7) * 29) % size;
      const rad = 1.5 + (i % 3) * 1.1;
      const bright = i % 3 === 0;
      mctx.fillStyle = bright
        ? "rgba(255, 250, 238, 0.24)"
        : "rgba(128, 102, 74, 0.28)";
      mctx.beginPath();
      mctx.arc(px, py, rad, 0, Math.PI * 2);
      mctx.fill();

      bctx.fillStyle = bright ? "rgb(235,235,235)" : "rgb(68,68,68)";
      bctx.beginPath();
      bctx.arc(px, py, rad, 0, Math.PI * 2);
      bctx.fill();
    }

    // Subtle botanical grass strokes
    for (let i = 0; i < 900; i++) {
      const gx = (i * 97 + (i % 13) * 19) % size;
      const gy = (i * 151 + (i % 5) * 23) % size;
      const light = i % 2 === 0;
      mctx.fillStyle = light
        ? "rgba(255,255,245,0.18)"
        : "rgba(130,145,105,0.20)";
      mctx.fillRect(gx, gy, 2, 5);
    }
  }

  return {
    map: makeCanvasTexture(mapC, {
      srgb: true,
      repeat: true,
      repeatX: 16,
      repeatY: 18,
    }),
    bumpMap: makeCanvasTexture(bumpC, {
      srgb: false,
      repeat: true,
      repeatX: 16,
      repeatY: 18,
    }),
    roughnessMap: makeCanvasTexture(roughC, {
      srgb: false,
      repeat: true,
      repeatX: 16,
      repeatY: 18,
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

export function createProceduralSkyTexture(
  preset: "day" | "sunset" | "night"
): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // 1. Atmospheric multi-stop gradient (y=0 zenith -> y=0.5 horizon -> y=1 nadir)
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    if (preset === "day") {
      grad.addColorStop(0.0, "#1D4ED8");
      grad.addColorStop(0.24, "#3B82F6");
      grad.addColorStop(0.42, "#7DD3FC");
      grad.addColorStop(0.5, "#E0F2FE");
      grad.addColorStop(0.55, "#CBE8FF");
      grad.addColorStop(1.0, "#8EC5E8");
    } else if (preset === "sunset") {
      grad.addColorStop(0.0, "#312E81");
      grad.addColorStop(0.22, "#7C3AED");
      grad.addColorStop(0.39, "#F97316");
      grad.addColorStop(0.49, "#FDE68A");
      grad.addColorStop(0.55, "#FDBA74");
      grad.addColorStop(1.0, "#B45309");
    } else {
      grad.addColorStop(0.0, "#020617");
      grad.addColorStop(0.28, "#0F172A");
      grad.addColorStop(0.45, "#1E293B");
      grad.addColorStop(0.52, "#24344D");
      grad.addColorStop(1.0, "#0B1120");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 2. Seamless high-altitude wisps & distant horizon cumulus banks
    const cirrusPeriod = 8;
    const bankPeriod = 12;

    for (let y = 24; y < Math.round(height * 0.52); y += 2) {
      const ny = y / height;
      for (let x = 0; x < width; x += 2) {
        const uCirrus = (x / width) * cirrusPeriod;
        const vCirrus = ny * 26;
        const cNoise = fbm2d(uCirrus, vCirrus, cirrusPeriod);

        // High wispy cirrus (ny 0.08..0.38)
        const cirrusBand =
          Math.max(0, 1 - Math.abs(ny - 0.23) / 0.16) *
          Math.max(0, (cNoise - 0.5) / 0.5);

        // Distant horizon cloud deck (ny 0.37..0.50)
        const uBank = (x / width) * bankPeriod;
        const bNoise = fbm2d(uBank + 3.1, ny * 18, bankPeriod);
        const bankMask = Math.max(0, 1 - Math.abs(ny - 0.445) / 0.065);
        const bankDensity =
          bankMask * Math.max(0, Math.min(1, (bNoise - 0.42) / 0.38));

        if (cirrusBand > 0.04) {
          const alpha =
            (preset === "night" ? 0.14 : preset === "sunset" ? 0.32 : 0.34) *
            cirrusBand;
          ctx.fillStyle =
            preset === "sunset"
              ? `rgba(254, 215, 170, ${alpha.toFixed(2)})`
              : preset === "night"
                ? `rgba(148, 163, 184, ${alpha.toFixed(2)})`
                : `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
          ctx.fillRect(x, y, 2, 2);
        }

        if (bankDensity > 0.05) {
          const isBelly = ny > 0.455;
          const alpha =
            (preset === "night" ? 0.24 : 0.58) * bankDensity;
          if (preset === "day") {
            ctx.fillStyle = isBelly
              ? `rgba(186, 214, 242, ${alpha.toFixed(2)})`
              : `rgba(255, 253, 248, ${alpha.toFixed(2)})`;
          } else if (preset === "sunset") {
            ctx.fillStyle = isBelly
              ? `rgba(194, 120, 130, ${alpha.toFixed(2)})`
              : `rgba(254, 240, 199, ${alpha.toFixed(2)})`;
          } else {
            ctx.fillStyle = `rgba(71, 85, 105, ${alpha.toFixed(2)})`;
          }
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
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
