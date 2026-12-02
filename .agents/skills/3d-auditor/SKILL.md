---
name: 3d-auditor
description: >-
  Protocolo obligatorio de auditoría técnica, VRAM/GPU y validación visual
  multimodal en 4 ángulos para la escena 3D (/ciudad-3d) tras cada cambio de
  geometría, materiales, iluminación o componentes React Three Fiber.
---

# 3D Technical & Multimodal Visual Auditor (Estándar 2026)

Ejecuta este protocolo **después de cualquier modificación** en `src/components/city3d/`, `public/models/*.glb` o `scripts/optimize-3d.mjs` antes de dar la tarea por cerrada.

---

## 1. Arquitectura Moderna y Reglas de Código (R3F v9 + Three.js 0.187+)

* **Renderer en producción:** Mantener **WebGL2** por defecto en `<Canvas>` mientras `@react-three/drei` (`<Environment>`, `<Lightformer>`, PMREM) no garantice paridad completa con `WebGPURenderer`.
* **Higiene WebGPU / TSL-ready:**
  * Prohibido usar hacks legacy (`material.onBeforeCompile`, `ShaderMaterial` / `RawShaderMaterial` con GLSL manual).
  * Si se introduce un shader personalizado nuevo, debe implementarse en **TSL** (`three/tsl` / NodeMaterial) o encapsularse detrás de un flag opt-in para `WebGPURenderer` con fallback WebGL2.
* **Instancing obligatorio:** Cualquier malla repetida (`≥ 2` copias con misma geometría/material, como muros, losas, marcos, terminales, tótems o props) debe renderizarse con `InstancedMesh` / `<InstancedPrimitives>`.
* **Limpieza estricta de memoria GPU (`dispose()`):**
  * Todo `Material`, `BufferGeometry`, `CanvasTexture` o `DataTexture` clonado o generado dinámicamente debe tener un `useEffect` de limpieza que invoque `.dispose()`.
  * Prohibido recrear `CanvasTexture` en caliente en cada cambio de hover/target (`HotspotMarker` debe pre-cachear sus variantes normal/activa).
* **Decodificadores 100% locales (CSP-safe):**
  * Usar `useGLTF(path, false, true)` para aprovechar **Meshopt** con el `MeshoptDecoder` local empaquetado en `three-stdlib` (cero descargas CDN que violen la CSP `connect-src 'self'` de `next.config.ts`).
  * Si un `.glb` incluye texturas comprimidas con KTX2, el transcoder WASM debe servirse localmente desde `public/`.

---

## 2. Presupuesto Técnico Estricto (Contrato `/ciudad-3d`)

| Métrica | Límite Objetivo (Presupuesto Mundo Ampliado 2026) | Umbral de Fallo Crítico |
| :--- | :--- | :--- |
| **Draw calls** | **`< 120`** (60 FPS escritorio + auto *mobile-lite*) | `≥ 150` |
| **Triángulos visibles / frame** | **`< 120,000`** | `> 150,000` |
| **Luces en tiempo real** | **`≤ 2`** (`HemisphereLight` + `DirectionalLight`) | `> 3` o sombras dinámicas costosas sin justificación |
| **Peso total `.glb` (`/models`)** | **`< 2.5 MB`** (con Meshopt) | `> 2.5 MB` |
| **Texturas / VRAM** | `0` texturas foto `> 1024px`; `CanvasTexture` cacheadas | Cualquier textura sin comprimir `> 2048px` o fuga en `gl.info.memory.textures` |
| **Errores de consola** | **`0`** errores WebGL / WebGPU / CSP / 404 | Cualquier `console.error` o `pageerror` |

---

## 3. Auditoría Técnica y Visual Multimodal (4 Ángulos)

### Paso A — Verificación estática y payload
1. Ejecutar `npm run optimize:3d` si hubo cambios en `assets_ref/models_raw/*.glb` y revisar que no haya incrementos injustificados de triángulos.
2. Ejecutar `npm run lint` y `npm run build` para descartar errores de tipos, imports o CSP.

### Paso B — Inspección en vivo en navegador (`http://localhost:3000/ciudad-3d?audit=1`)
1. Levantar el servidor local (`npm run dev`) y abrir `http://localhost:3000/ciudad-3d?audit=1` usando el **subagente `browser`** nativo (sin APIs externas de pago). En `NODE_ENV === "development"`, `?audit=1` cierra automáticamente el modal inicial y muestra el panel dev `[data-testid="city3d-audit-panel"]` (necesario porque `webview_browser` no soporta `page.evaluate`).
2. Esperar a que `[data-testid="city3d-audit-metrics"]` muestre JSON con `"instancedMeshes" > 0`. Verificar **0 errores en consola** y **0 peticiones de red fallidas**.
3. Para cada ángulo (`front`, `cenital`, `side`, `closeup`, `academy`, `bridge`, `lake` y `hills`):
   1. Hacer clic en el botón `[data-testid="audit-view-<preset>"]`.
   2. Esperar ~400ms, hacer clic en `[data-testid="audit-refresh-metrics"]` y leer el JSON de `[data-testid="city3d-audit-metrics"]`.
   3. Capturar screenshot del viewport completo.
4. Al finalizar, hacer clic en `[data-testid="audit-view-reset"]` si se sigue probando interacción FPS.

### Paso C — Checklist de Inspección Visual Multimodal
Inspeccionar visualmente los 4 screenshots buscando explícitamente:
* **Z-fighting:** Parpadeos en suelos superpuestos, zócalos o placas sobre muros (`cert_frame`, `floor_tile`, tejados).
* **Mallas flotantes o enterradas:** Mobiliario, avatares, farolas o tótems separados del suelo (`y ≠ 0`) o atravesando muros.
* **Normales invertidas / caras faltantes:** Caras negras o transparentes desde cierto ángulo o recorte prematuro por `frustumCulled` mal calculado en `InstancedMesh`.
* **Iluminación quemada o ilegibilidad:** Blancos saturados en fachadas `ABS_IVORY`, reflejos rotos o textos ilegibles en `CanvasTexture` / `CanvasBillboardBadge`.

---

## 4. Bucle de Corrección Obligatorio

Si **cualquier** métrica supera el umbral o aparece un defecto visual en alguno de los 4 ángulos:
1. Documentar el fallo exacto (archivo + línea o `.glb` responsable + métrica medida).
2. Corregir el código (instancing, `dispose()`, caché de texturas, culling, offset) o re-exportar el `.glb` desde Blender MCP y re-ejecutar `npm run optimize:3d`.
3. Re-ejecutar el Paso B sobre los ángulos afectados hasta confirmar **PASS** en todos los checks técnicos y visuales.
