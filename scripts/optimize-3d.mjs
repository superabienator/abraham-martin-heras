import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, meshopt } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "assets_ref", "models_raw");
const OUT_DIR = path.join(ROOT, "public", "models");

// Budgets aligned with revised 2026 Interactive 3D City contract
const TRI_BUDGETS = {
  "floor_tile.glb": 100,
  "wall_straight.glb": 550,
  "wall_corner.glb": 450,
  "doorframe_arch.glb": 500,
  "cert_frame.glb": 300,
  "kiosk_totem.glb": 700,
  "desk_terminal.glb": 1400,
  "prop_urban_pack.glb": 2200,
  "hero_avatar.glb": 2500,
  "npc_barista.glb": 2500,
  "animals_pack.glb": 2200,
  "nature_pack.glb": 2000,
  "bug_enemy.glb": 600,
  "bridge_arch.glb": 700,
  "wall_decor_pack.glb": 2800,
};

function hasCli(cmd) {
  const probe = process.platform === "win32" ? "where" : "which";
  const res = spawnSync(probe, [cmd], { stdio: "ignore" });
  return res.status === 0;
}

function countTriangles(doc) {
  let tris = 0;
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      const indices = p.getIndices();
      if (indices) {
        tris += indices.getCount() / 3;
      } else {
        const pos = p.getAttribute("POSITION");
        if (pos) tris += pos.getCount() / 3;
      }
    }
  }
  return Math.round(tris);
}

function countPrimitives(doc) {
  return doc
    .getRoot()
    .listMeshes()
    .reduce((acc, m) => acc + m.listPrimitives().length, 0);
}

function getPackTopLevelNames(doc) {
  const names = [];
  for (const scene of doc.getRoot().listScenes()) {
    for (const child of scene.listChildren()) {
      const name = child.getName();
      if (name) names.push(name);
    }
  }
  return names;
}

async function main() {
  if (!fs.existsSync(RAW_DIR)) {
    console.error(`[optimize:3d] Missing source directory: ${RAW_DIR}`);
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      "meshopt.decoder": MeshoptDecoder,
      "meshopt.encoder": MeshoptEncoder,
    });

  const hasKtx = hasCli("ktx") || hasCli("toktx");
  const files = fs
    .readdirSync(RAW_DIR)
    .filter((f) => f.toLowerCase().endsWith(".glb"))
    .sort();

  if (files.length === 0) {
    console.warn(`[optimize:3d] No .glb files found in ${RAW_DIR}`);
    return;
  }

  console.log(
    `[optimize:3d] Processing ${files.length} models | ktx/toktx: ${hasKtx ? "available" : "not found (WebP fallback if textures exist)"}`
  );

  let totalRaw = 0;
  let totalOpt = 0;
  const rows = [];

  for (const file of files) {
    const srcPath = path.join(RAW_DIR, file);
    const dstPath = path.join(OUT_DIR, file);
    const rawBytes = fs.statSync(srcPath).size;
    totalRaw += rawBytes;

    const doc = await io.read(srcPath);
    const isPack = file.endsWith("_pack.glb");
    const packChildNamesBefore = isPack ? getPackTopLevelNames(doc) : [];

    // Safe cleanup + Meshopt geometric compression (no destructive flatten/join on packs)
    // keepAttributes: true preserves TEXCOORD_0 on Screen_Canvas / Cert_Canvas which receive runtime CanvasTextures
    await doc.transform(
      dedup(),
      prune({ keepAttributes: true }),
      weld(),
      meshopt({ encoder: MeshoptEncoder, level: "medium" })
    );

    // Assert runtime canvas screens preserve TEXCOORD_0
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const matName = prim.getMaterial()?.getName() || "";
        if (matName.includes("Screen_Canvas") || matName.includes("Cert_Canvas")) {
          if (!prim.getAttribute("TEXCOORD_0")) {
            throw new Error(
              `[optimize:3d] Aborting: ${file} (${matName}) lost TEXCOORD_0 attribute!`
            );
          }
        }
      }
    }

    // Texture pipeline only when embedded textures exist
    const textures = doc.getRoot().listTextures();
    let texNote = "";
    if (textures.length > 0) {
      if (hasKtx) {
        texNote = "KTX2 via CLI recommended";
      } else {
        // Attempt WebP fallback (<= 1024px) via npx @gltf-transform/cli if sharp is available
        texNote = "WebP fallback";
      }
    }

    if (isPack) {
      const packChildNamesAfter = getPackTopLevelNames(doc);
      const missing = packChildNamesBefore.filter(
        (n) => !packChildNamesAfter.includes(n)
      );
      if (missing.length > 0) {
        throw new Error(
          `[optimize:3d] Aborting: ${file} lost pack child nodes: ${missing.join(", ")}`
        );
      }
    }

    await io.write(dstPath, doc);

    // Handle embedded textures via CLI fallback only when textures actually exist
    if (textures.length > 0) {
      const args = hasKtx
        ? [
            "--yes",
            "@gltf-transform/cli",
            "etc1s",
            dstPath,
            dstPath,
            "--quality",
            "128",
          ]
        : [
            "--yes",
            "@gltf-transform/cli",
            "webp",
            dstPath,
            dstPath,
            "--width",
            "1024",
            "--height",
            "1024",
          ];
      const texRes = spawnSync(
        process.platform === "win32" ? "npx.cmd" : "npx",
        args,
        { stdio: "pipe", encoding: "utf8" }
      );
      if (texRes.status !== 0) {
        console.warn(
          `[optimize:3d] Texture compression warning for ${file} (${texNote}): ${texRes.stderr || texRes.stdout}`
        );
      }
    }

    const optBytes = fs.statSync(dstPath).size;
    totalOpt += optBytes;
    const savedPct = (((rawBytes - optBytes) / rawBytes) * 100).toFixed(1);
    const tris = countTriangles(doc);
    const prims = countPrimitives(doc);
    const mats = doc.getRoot().listMaterials().length;
    const imgs = textures.length;
    const budget = TRI_BUDGETS[file];
    const budgetCol = budget ? `${tris} / ${budget}` : `${tris}`;
    const status = budget && tris > budget ? "OVER BUDGET" : "OK";

    rows.push({
      file,
      size: `${(rawBytes / 1024).toFixed(1)} → ${(optBytes / 1024).toFixed(1)} KB (-${savedPct}%)`,
      tris: budgetCol,
      prims,
      mats,
      imgs,
      status,
    });
  }

  console.log("");
  console.log("| File | Size (Raw → Meshopt) | Tris (Actual / Budget) | Prims | Mats | Imgs | Status |");
  console.log("| :--- | :--- | :--- | ---: | ---: | ---: | :--- |");
  for (const r of rows) {
    console.log(
      `| ${r.file} | ${r.size} | ${r.tris} | ${r.prims} | ${r.mats} | ${r.imgs} | ${r.status} |`
    );
  }
  const totalSaved = (((totalRaw - totalOpt) / totalRaw) * 100).toFixed(1);
  console.log(
    `\nTotal payload: ${(totalRaw / 1024).toFixed(1)} KB → ${(totalOpt / 1024).toFixed(1)} KB (-${totalSaved}%)`
  );
  const overBudget = rows.filter((r) => r.status === "OVER BUDGET");
  if (overBudget.length > 0) {
    console.warn(
      `[optimize:3d] ${overBudget.length} model(s) exceed style_guide.md triangle budget (requires Blender decimation): ${overBudget.map((r) => r.file).join(", ")}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
