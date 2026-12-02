# Fuentes Aprobadas y Estándar de Assets 3D (CC0)

> Contrato de importación, escala y dirección de arte para la escena `/ciudad-3d` (**Ciudad Interactiva 3D**), alineado con [`assets_ref/style_guide.md`](../assets_ref/style_guide.md).

---

## 1. Contrato de Escala, Ejes y Pivote (glTF 2.0)

Todo asset exportado a `assets_ref/models_raw/*.glb` antes de pasar por `npm run optimize:3d` debe cumplir estrictamente:

| Parámetro | Estándar Obligatorio | Referencia del Proyecto |
| :--- | :--- | :--- |
| **Escala del mundo** | **`1 unidad = 1 metro`** | Basado en maqueta estilizada `1:24` (adulto `7.5 cm` → **`1.80 m`** reales) |
| **Sistema de ejes** | **+Y arriba (Y-up)**, **-Z adelante**, derecha +X | Exportador glTF 2.0 estándar de Blender (`+Y Up`) |
| **Transformaciones** | `Apply All Transforms` (`Scale = 1, 1, 1`, `Rotation = 0, 0, 0`) | Sin escalas negativas ni rotaciones residuales |
| **Origen / Pivote** | **Base centrada en `y = 0`** (`min.y = 0`) | Para muros, personajes y mobiliario apoyado en suelo; excepciones de pared (`cert_frame`) centradas en su cara posterior |
| **Geometría** | **Biselado suave (`0.025–0.04 m`, `2–3` seg.)** + `Shade Auto Smooth` | Prohibidas aristas vivas de `90°` o estilo bloque voxel/ladrillo |

---

## 2. Fuentes Gratuitas / CC0 Aprobadas

### A. Fuente Principal (In-House): Blender MCP + Kit Modular
* **Archivo maestro:** [`assets_ref/blender/city_diorama_kit.blend`](../assets_ref/blender/city_diorama_kit.blend)
* **Uso:** Arquitectura modular (`wall_*`, `doorframe_arch`, `floor_tile`), personajes estilizados de maqueta con manos articuladas en `"C"`, terminales y tótems interactivos.
* **Ventaja:** Cumple de origen las proporciones `1:24`, los biseles ABS y los nombres de materiales (`ABS_*`, `Screen_Canvas`, `Cert_Canvas`) que consume `CityWorld.tsx`.

### B. Fuentes Externas CC0 (Requieren pase obligatorio de *"estilización ABS"*)

| Fuente | Licencia | Qué extraer | Reglas obligatorias antes de exportar a `assets_ref/models_raw/` |
| :--- | :--- | :--- | :--- |
| **Poly Haven** *(vía Blender MCP)* | CC0 | Siluetas de mobiliario urbano, props de cafetería, vegetación estilizable | **Prohibido importar mapas fotográficos 2K/4K o HDRIs** a `/ciudad-3d`. Eliminar texturas difusas/normal/roughness foto, simplificar malla al presupuesto de tris y reasignar materiales sólidos `ABS_*`. |
| **Kenney** (Assets / City / Furniture Kits) | CC0 | Mobiliario low-poly, señales, props urbanos modulares | Escalar a `1 u = 1 m` real según tabla de `style_guide.md`, añadir bisel ligero si se ve demasiado poligonal y unificar materiales bajo paleta `ABS_*`. |
| **Quaternius** | CC0 | Props estilizados o personajes base riggeados (si se adaptan proporciones) | Ajustar proporciones a silueta robusta de figura estilizada (`1.80 m` altura, hombros `0.84 m`), eliminar huesos no usados si no hay animación esquelética activa y reducir a `≤ 2,500 tris`. |

### C. Fuentes Explícitamente Excluidas de `/ciudad-3d` (Materiales PBR Fotográficos)
* **AmbientCG (texturas PBR foto) y HDRIs externos:** **No usar en la escena `/ciudad-3d`**.
  * **Motivo técnico:** [`style_guide.md`](../assets_ref/style_guide.md) define estética de **plástico ABS inyectado satinado** (`roughness: 0.18–0.24`, `clearcoat: 0.32`, `ior: 1.54`, `0` texturas foto) e iluminación sintética local (`<Environment resolution={64}>` con `<Lightformer>`), lo que además mantiene la política CSP estricta (`connect-src 'self'`) y el peso total 3D `< 2.5 MB`.
  * **Excepción:** Si en el futuro se añade una escena fotorrealista independiente fuera de `/ciudad-3d`, se podrá usar **AmbientCG (CC0)** limitando mapas a **KTX2 / WebP `≤ 1024px`**.

---

## 3. Flujo Obligatorio de Entrada de Assets

1. Modelar o adaptar el asset en Blender (respetando escala `1 u = 1 m`, `y = 0`, materiales `ABS_*`).
2. Exportar el `.glb` sin comprimir a `assets_ref/models_raw/<nombre>.glb`.
3. Ejecutar la compresión y verificación de presupuesto:
   ```bash
   npm run optimize:3d
   ```
4. Verificar que la tabla de salida marque `OK` en triángulos (si marca `OVER BUDGET`, aplicar `Decimate` / reducir segmentos de `Bevel` en Blender antes de cerrar).
5. Cargar en R3F mediante `useGLTF("/models/<nombre>.glb", false, true)` (decodificador Meshopt local, sin peticiones CDN) y ejecutar el protocolo de auditoría `.agents/skills/3d-auditor/SKILL.md`.
