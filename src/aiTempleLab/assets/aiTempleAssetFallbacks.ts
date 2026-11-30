import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";
import {
  buildMainHallArchitectureShell,
  type BuiltCompositeAssembly,
} from "@/aiTempleLab/aiTemplePropModels";

function applyFallbackPlanarUVs(
  geo: THREE.BufferGeometry,
  tileMeters = 1.6,
): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position;
  const norm = nonIdx.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.05, tileMeters);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = z * inv;
      uvs[i * 2 + 1] = y * inv;
    } else {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  nonIdx.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (!nonIdx.attributes.uv1) {
    nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  }
  if (!nonIdx.attributes.color) {
    const colors = new Float32Array(pos.count * 3);
    colors.fill(0.95);
    nonIdx.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  return nonIdx;
}

function fbBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  uvMeters = 1.6,
): THREE.BufferGeometry {
  const raw = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) raw.rotateX(rx);
  if (ry !== 0) raw.rotateY(ry);
  if (rz !== 0) raw.rotateZ(rz);
  raw.translate(x, y, z);
  const out = applyFallbackPlanarUVs(raw, uvMeters);
  if (out !== raw) raw.dispose();
  return out;
}

function fbCyl(
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  uvMeters = 1.4,
): THREE.BufferGeometry {
  const raw = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx !== 0) raw.rotateX(rx);
  if (ry !== 0) raw.rotateY(ry);
  if (rz !== 0) raw.rotateZ(rz);
  raw.translate(x, y, z);
  const out = applyFallbackPlanarUVs(raw, uvMeters);
  if (out !== raw) raw.dispose();
  return out;
}

function mergeFallbackSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) {
    if (!geos.includes(g)) g.dispose();
  }
  return merged;
}

/**
 * 山门插槽「程序化安全回退基准架构」：
 * - 当 `shanmen-gate.glb` 加载失败、损坏或用户切换至「程序化回退测试」时无缝接管视觉显示
 * - 严格保留中央可走台基（|X|<=1.87m, y_top=0.240m）与门洞净宽（X∈[-1.38,+1.38]），绝不阻挡漫游路径与碰撞代理
 * - 显式标记 `userData.isProceduralFallback = true`，清晰区分真实外部模型与程序化回退方案
 */
export function buildShanmenProceduralFallback(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly {
  const group = new THREE.Group();
  group.name = "shanmen-procedural-fallback";
  group.userData.isProceduralFallback = true;

  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const addMesh = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    cast = castShadow,
  ) => {
    const merged = mergeFallbackSafe(geos);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.userData.isProceduralFallback = true;
    group.add(mesh);
    if (cast) shadowCasters.push(mesh);
    disposables.push(merged);
    return mesh;
  };

  // 1. Central walkable stylobate platform exact at |X| <= 1.87m, y_top = 0.240m (zero overlap with side wings)
  addMesh(
    [fbBox(3.74, 0.24, 3.6, 0, 0.12, 0, 0, 0, 0, 1.8)],
    materials.bluestone,
    "shanmen_stylobate",
    false,
  );

  // 2. Wing stone stylobates & column plinths (|X| >= 1.87m)
  const graniteGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    graniteGeos.push(
      fbBox(3.48, 0.24, 3.68, side * 3.61, 0.12, 0, 0, 0, 0, 1.4),
      fbBox(2.96, 0.08, 0.44, side * 3.18, 0.24 + 0.94, 0, 0, 0, 0, 1.2),
    );
  }
  const baseY = 0.24;
  const colH = 3.1;
  const colXs = [-4.8, -1.55, 1.55, 4.8];
  const colZs = [-1.25, 1.25];
  for (const cx of colXs) {
    for (const cz of colZs) {
      graniteGeos.push(fbBox(0.5, 0.18, 0.5, cx, baseY + 0.09, cz, 0, 0, 0, 0.8));
    }
  }
  addMesh(graniteGeos, materials.granite, "shanmen_granite");

  // 3. Wing Qing brick wainscot & ochre plaster walls + open doorways
  const brickGeos: THREE.BufferGeometry[] = [];
  const plasterGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const bx = side * 3.18;
    brickGeos.push(
      fbBox(3.04, 0.9, 0.36, bx, baseY + 0.45, 0, 0, 0, 0, 1.4),
      fbBox(0.32, 0.9, 2.5, side * 4.8, baseY + 0.45, 0, 0, 0, 0, 1.4),
    );
    plasterGeos.push(
      fbBox(2.96, 1.86, 0.28, bx, baseY + 1.89, 0, 0, 0, 0, 1.9),
      fbBox(0.28, colH - 0.96, 2.46, side * 4.8, baseY + 0.92 + (colH - 0.96) * 0.5, 0, 0, 0, 0, 1.9),
    );
  }
  addMesh(brickGeos, materials.brickBase, "shanmen_brickBase");
  addMesh(plasterGeos, materials.plasterOchre, "shanmen_plasterOchre");

  // 4. Crimson columns, tie beams, folded open doors & lintel
  const crimsonGeos: THREE.BufferGeometry[] = [];
  const darkTimberGeos: THREE.BufferGeometry[] = [];
  for (const cx of colXs) {
    for (const cz of colZs) {
      crimsonGeos.push(
        fbCyl(0.15, 0.165, colH - 0.18, 16, cx, baseY + 0.18 + (colH - 0.18) * 0.5, cz, 0, 0, 0, 1.3),
      );
    }
  }
  for (const cz of colZs) {
    crimsonGeos.push(fbBox(9.9, 0.24, 0.22, 0, baseY + colH - 0.12, cz, 0, 0, 0, 1.4));
    darkTimberGeos.push(fbBox(10.05, 0.14, 0.2, 0, baseY + colH + 0.06, cz, 0, 0, 0, 1.2));
    for (const cx of colXs) {
      darkTimberGeos.push(fbBox(0.46, 0.28, 0.46, cx, baseY + colH + 0.22, cz, 0, 0, 0, 0.8));
    }
  }
  // Open central door leaves folded neatly at |X| = 1.34
  for (const side of [-1, 1]) {
    crimsonGeos.push(
      fbBox(0.08, 2.55, 0.88, side * 1.34, baseY + 1.32, -0.46, 0, side * -0.08, 0, 1.1),
    );
    darkTimberGeos.push(
      fbBox(1.48, 1.12, 0.34, side * 3.18, baseY + 1.82, 0, 0, 0, 0, 1.0),
    );
  }
  crimsonGeos.push(fbBox(3.12, 0.3, 0.4, 0, baseY + colH - 0.2, 0, 0, 0, 0, 1.2));
  addMesh(crimsonGeos, materials.timberCrimson, "shanmen_timberCrimson");
  addMesh(darkTimberGeos, materials.timberDark, "shanmen_timberDark");

  // 5. Window paper & plaque
  addMesh(
    [
      fbBox(1.24, 0.9, 0.1, -3.18, baseY + 1.82, 0, 0, 0, 0, 0.9),
      fbBox(1.24, 0.9, 0.1, 3.18, baseY + 1.82, 0, 0, 0, 0, 0.9),
    ],
    materials.windowPaper,
    "shanmen_windowPaper",
    false,
  );
  addMesh(
    [fbBox(1.96, 0.54, 0.1, 0, baseY + colH - 0.2, 1.38, -0.08, 0, 0, 1.0)],
    materials.plaqueFace,
    "shanmen_plaqueFace",
    false,
  );

  // 6. Dual-slope pitched fallback roof & main ridge (zero overlap, clean silhouette)
  const eaveY = baseY + colH + 0.36;
  const pitchAngle = 0.56;
  const slopeSpan = 2.65;
  const roofWidth = 11.4;
  addMesh(
    [
      fbBox(roofWidth, 0.14, slopeSpan, 0, eaveY + 0.72, 1.16, pitchAngle, 0, 0, 2.0),
      fbBox(roofWidth, 0.14, slopeSpan, 0, eaveY + 0.72, -1.16, -pitchAngle, 0, 0, 2.0),
    ],
    materials.roofTileGrey,
    "shanmen_roofTileGrey",
  );
  addMesh(
    [
      fbBox(roofWidth + 0.22, 0.24, 0.26, 0, eaveY + 1.54, 0, 0, 0, 0, 1.2),
      fbBox(0.24, 0.36, 0.24, -roofWidth * 0.5, eaveY + 1.72, 0, 0, 0, 0.12, 0.8),
      fbBox(0.24, 0.36, 0.24, roofWidth * 0.5, eaveY + 1.72, 0, 0, 0, -0.12, 0.8),
    ],
    materials.ridgeTrim,
    "shanmen_ridgeTrim",
  );

  return {
    group,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 根据插槽 ID 构建程序化安全回退基准网格
 */
export function buildProceduralFallbackForSlot(
  slotId: string,
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly | null {
  if (slotId === "shanmen-gate") {
    return buildShanmenProceduralFallback(materials, castShadow);
  }
  if (slotId === "main-hall") {
    const built = buildMainHallArchitectureShell(materials, castShadow);
    built.group.userData.isProceduralFallback = true;
    return built;
  }
  return null;
}
