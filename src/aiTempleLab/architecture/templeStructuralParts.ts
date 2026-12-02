import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type {
  TempleBuildingSpec,
  TempleDoorwaySpec,
  TempleWindowSpec,
} from "@/aiTempleLab/architecture/templeArchitectureTypes";

export type UvGrainAxis = "vertical" | "alongX" | "alongZ" | "planar";

/**
 * Ensures geometry is non-indexed and possesses aligned `uv`, `uv1` (for aoMap),
 * and baked subtle vertex-AO `color` attributes, with wood/stone grain oriented cleanly.
 */
export function prepareArchitecturalGeometry(
  rawGeo: THREE.BufferGeometry,
  axis: UvGrainAxis = "planar",
  tileMeters = 1.4,
  baseBrightness = 0.96,
): THREE.BufferGeometry {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);
  const inv = 1 / Math.max(0.05, tileMeters);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);

    if (axis === "vertical") {
      // Wood grain V strictly vertical (along Y), U wraps around perimeter
      const uVal = ax >= az ? z * inv : x * inv;
      uvs[i * 2] = uVal;
      uvs[i * 2 + 1] = y * inv;
    } else if (axis === "alongX") {
      // Wood grain V runs along X axis (so vertical texture fibers run horizontally along beam)
      const uVal = ay >= az ? z * inv : y * inv;
      uvs[i * 2] = uVal;
      uvs[i * 2 + 1] = x * inv;
    } else if (axis === "alongZ") {
      // Wood grain V runs along Z axis
      const uVal = ay >= ax ? x * inv : y * inv;
      uvs[i * 2] = uVal;
      uvs[i * 2 + 1] = z * inv;
    } else {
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

    // Subtle directional ambient occlusion darkening undersides
    const shade =
      baseBrightness * (ny > 0.55 ? 1.0 : ny < -0.55 ? 0.78 : 0.91);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function mergeArchitectGeos(
  geos: THREE.BufferGeometry[],
): THREE.BufferGeometry {
  if (geos.length === 0) {
    return prepareArchitecturalGeometry(new THREE.BoxGeometry(0.001, 0.001, 0.001));
  }
  const normalized: THREE.BufferGeometry[] = [];
  for (const g of geos) {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    if (!nonIdx.attributes.uv) {
      prepareArchitecturalGeometry(nonIdx);
    } else {
      if (!nonIdx.attributes.uv1) {
        nonIdx.setAttribute(
          "uv1",
          new THREE.BufferAttribute(new Float32Array(nonIdx.attributes.uv.array), 2),
        );
      }
      if (!nonIdx.attributes.color) {
        const c = new Float32Array(nonIdx.attributes.position.count * 3);
        c.fill(0.94);
        nonIdx.setAttribute("color", new THREE.BufferAttribute(c, 3));
      }
    }
    // Strip tangent or extra attributes that could break mergeGeometries
    for (const key of Object.keys(nonIdx.attributes)) {
      if (
        key !== "position" &&
        key !== "normal" &&
        key !== "uv" &&
        key !== "uv1" &&
        key !== "color"
      ) {
        nonIdx.deleteAttribute(key);
      }
    }
    normalized.push(nonIdx);
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of geos) g.dispose();
  for (const g of normalized) {
    if (!geos.includes(g)) g.dispose();
  }
  return merged;
}

export function makeOrientedBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  axis: UvGrainAxis = "planar",
  rx = 0,
  ry = 0,
  rz = 0,
  tileMeters = 1.4,
  brightness = 0.96,
): THREE.BufferGeometry {
  const raw = new THREE.BoxGeometry(w, h, d);
  const prepped = prepareArchitecturalGeometry(raw, axis, tileMeters, brightness);
  if (prepped !== raw) raw.dispose();
  if (rx !== 0) prepped.rotateX(rx);
  if (ry !== 0) prepped.rotateY(ry);
  if (rz !== 0) prepped.rotateZ(rz);
  prepped.translate(x, y, z);
  return prepped;
}

/**
 * 4.1 传统清代收分柱（Entasis Lathe Column）：
 * 底部饱满微鼓（卷杀/侧脚收分），上部略细，顶端带木柱箍榫头，木纹严格纵向沿柱身排列。
 */
export function createEntasisColumnGeometry(
  radiusBase: number,
  height: number,
  topRatio = 0.89,
  radialSegs = 16,
): THREE.BufferGeometry {
  const hSegs = 6;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= hSegs; i++) {
    const t = i / hSegs;
    // Slight entasis curve: gentle belly around t=0.22, smooth taper to topRatio
    const belly = Math.sin(t * Math.PI) * 0.018 * radiusBase;
    const taper = 1 - (1 - topRatio) * Math.pow(t, 1.15);
    const r = radiusBase * taper + belly;
    pts.push(new THREE.Vector2(r, t * height));
  }
  // Subtle top necking collar just below beam soffit
  pts.push(new THREE.Vector2(radiusBase * topRatio * 1.03, height));

  const raw = new THREE.LatheGeometry(pts, radialSegs);
  const prepped = prepareArchitecturalGeometry(raw, "vertical", 4.6, 0.97);
  if (prepped !== raw) raw.dispose();
  return prepped;
}

/**
 * 4.1 石质鼓形/莲瓣柱础（Zhuchu）：
 * 方磉底座 + 鼓腹素面/覆盆线脚，真实雕刻轮廓而非单圆柱体。
 */
export function createStoneZhuchuPlinthGeometry(
  colRadiusBase: number,
  plinthHeight: number,
): THREE.BufferGeometry {
  const padW = colRadiusBase * 2.55;
  const padH = plinthHeight * 0.34;
  const drumH = plinthHeight - padH;

  const pad = makeOrientedBox(
    padW,
    padH,
    padW,
    0,
    padH * 0.5,
    0,
    "planar",
    0,
    0,
    0,
    0.7,
    0.95,
  );

  const rCol = colRadiusBase * 1.02;
  const rBelly = colRadiusBase * 1.38;
  const rFoot = colRadiusBase * 1.24;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, padH),
    new THREE.Vector2(rFoot, padH),
    new THREE.Vector2(rBelly, padH + drumH * 0.28),
    new THREE.Vector2(rBelly * 0.96, padH + drumH * 0.56),
    new THREE.Vector2(rCol * 1.08, padH + drumH * 0.82),
    new THREE.Vector2(rCol, padH + drumH),
    new THREE.Vector2(0, padH + drumH),
  ];
  const rawDrum = new THREE.LatheGeometry(pts, 16);
  const drum = prepareArchitecturalGeometry(rawDrum, "planar", 0.7, 0.96);
  if (drum !== rawDrum) rawDrum.dispose();

  return mergeArchitectGeos([pad, drum]);
}

/**
 * 4.1 梁柱交接雕花雀替托木（Beveled Extrude Bracket）
 */
export function createQuecheGeometry(
  span = 0.48,
  height = 0.28,
  thickness = 0.14,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(span, 0);
  shape.lineTo(span, -height * 0.32);
  shape.quadraticCurveTo(span * 0.58, -height * 0.36, span * 0.36, -height * 0.72);
  shape.quadraticCurveTo(span * 0.18, -height, 0, -height);
  shape.closePath();

  const raw = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 6,
  });
  raw.translate(0, 0, -thickness * 0.5);
  const prepped = prepareArchitecturalGeometry(raw, "alongX", 0.75, 0.92);
  if (prepped !== raw) raw.dispose();
  return prepped;
}

/**
 * 4.2 抬梁式室内木构梁架（Tailiang Truss + Purlins + King Posts + Tie Beams）
 * 构建真实五架梁/三架梁、瓜柱、桁檩与穿插枋，进入殿堂仰视可见完整古建木构架。
 */
export function buildTailiangBeamFrameGeos(
  spec: TempleBuildingSpec,
): {
  crimsonBeams: THREE.BufferGeometry[];
  darkTrusses: THREE.BufferGeometry[];
} {
  const crimsonBeams: THREE.BufferGeometry[] = [];
  const darkTrusses: THREE.BufferGeometry[] = [];

  const baseY = spec.stylobateHeight;
  const eaveY = baseY + spec.eaveHeight;
  const ridgeY = baseY + spec.ridgeHeight;
  const halfW = spec.spanWidth * 0.5;
  const halfD = spec.spanDepth * 0.5;
  const porchZ = spec.porchDepth ?? 0;

  // Front & rear E-W tie beams (大额枋 + 平板枋)
  const beamW = spec.spanWidth + 0.52;
  const frontBeamZ = halfD + porchZ;
  const rearBeamZ = -halfD;

  crimsonBeams.push(
    makeOrientedBox(beamW, 0.32, 0.26, 0, eaveY - 0.16, frontBeamZ, "alongX", 0, 0, 0, 1.4, 0.95),
    makeOrientedBox(beamW, 0.28, 0.24, 0, eaveY - 0.14, rearBeamZ, "alongX", 0, 0, 0, 1.4, 0.92),
  );
  if (porchZ > 0.1) {
    // Inner front wall eaves lintel beam
    crimsonBeams.push(
      makeOrientedBox(beamW, 0.28, 0.26, 0, eaveY - 0.14, halfD, "alongX", 0, 0, 0, 1.4, 0.94),
    );
  }
  // Pingbanfang (平板枋 dark timber cap beam supporting dougong)
  darkTrusses.push(
    makeOrientedBox(beamW + 0.12, 0.12, 0.3, 0, eaveY + 0.05, frontBeamZ, "alongX", 0, 0, 0, 1.2, 0.92),
    makeOrientedBox(beamW + 0.12, 0.12, 0.28, 0, eaveY + 0.05, rearBeamZ, "alongX", 0, 0, 0, 1.2, 0.9),
  );

  // Side tie beams along N-S eaves
  const sideBeamLen = spec.spanDepth + porchZ + 0.28;
  const sideCenterZ = porchZ * 0.5;
  for (const sx of [-halfW, halfW]) {
    crimsonBeams.push(
      makeOrientedBox(0.24, 0.28, sideBeamLen, sx, eaveY - 0.14, sideCenterZ, "alongZ", 0, 0, 0, 1.4, 0.93),
    );
    darkTrusses.push(
      makeOrientedBox(0.28, 0.12, sideBeamLen + 0.1, sx, eaveY + 0.05, sideCenterZ, "alongZ", 0, 0, 0, 1.2, 0.9),
    );
  }

  // Interior exposed Tailiang trusses along each bay divider
  if (spec.interior.exposedTrusses && spec.bayWidths.length > 0) {
    const bayBoundaryXs: number[] = [];
    let accX = -halfW;
    bayBoundaryXs.push(accX);
    for (const bw of spec.bayWidths) {
      accX += bw;
      bayBoundaryXs.push(accX);
    }

    const trussSpanZ = spec.spanDepth + porchZ * 0.72;
    const trussCenterZ = porchZ * 0.36;
    const lowerBeamY = eaveY - 0.16;
    const midBeamY = eaveY + (ridgeY - eaveY) * 0.36;
    const upperBeamY = eaveY + (ridgeY - eaveY) * 0.68;

    for (let bi = 0; bi < bayBoundaryXs.length; bi++) {
      const tx = bayBoundaryXs[bi];
      const isOuterGable = bi === 0 || bi === bayBoundaryXs.length - 1;
      if (isOuterGable && (spec.role === "main-hall" || spec.role === "guanyin-hall")) continue;

      // Primary lower crossbeam (大梁 / 抱头梁)
      crimsonBeams.push(
        makeOrientedBox(
          0.22,
          0.3,
          trussSpanZ,
          tx,
          lowerBeamY,
          trussCenterZ,
          "alongZ",
          0,
          0,
          0,
          1.4,
          0.9,
        ),
      );

      // Middle 5-purlin beam (五架梁) & two Guazhu king/queen posts
      const midLen = trussSpanZ * 0.64;
      darkTrusses.push(
        makeOrientedBox(0.2, 0.24, midLen, tx, midBeamY, trussCenterZ * 0.5, "alongZ", 0, 0, 0, 1.3, 0.88),
        // Two Guazhu posts between lower beam and mid beam
        makeOrientedBox(0.16, midBeamY - lowerBeamY, 0.16, tx, (lowerBeamY + midBeamY) * 0.5, trussCenterZ * 0.5 - midLen * 0.38, "vertical", 0, 0, 0, 0.9, 0.86),
        makeOrientedBox(0.16, midBeamY - lowerBeamY, 0.16, tx, (lowerBeamY + midBeamY) * 0.5, trussCenterZ * 0.5 + midLen * 0.38, "vertical", 0, 0, 0, 0.9, 0.86),
      );

      // Upper 3-purlin beam (三架梁) & ridge post (脊瓜柱)
      if (ridgeY - eaveY > 1.35) {
        const upLen = trussSpanZ * 0.34;
        darkTrusses.push(
          makeOrientedBox(0.18, 0.2, upLen, tx, upperBeamY, 0, "alongZ", 0, 0, 0, 1.1, 0.86),
          makeOrientedBox(0.14, upperBeamY - midBeamY, 0.14, tx, (midBeamY + upperBeamY) * 0.5, -upLen * 0.4, "vertical", 0, 0, 0, 0.8, 0.84),
          makeOrientedBox(0.14, upperBeamY - midBeamY, 0.14, tx, (midBeamY + upperBeamY) * 0.5, upLen * 0.4, "vertical", 0, 0, 0, 0.8, 0.84),
          // Ridge king post
          makeOrientedBox(0.14, ridgeY - upperBeamY - 0.18, 0.14, tx, (upperBeamY + ridgeY - 0.18) * 0.5, 0, "vertical", 0, 0, 0, 0.8, 0.84),
        );
      }
    }

    // Horizontal cylindrical purlins (桁檩) running E-W under roof slopes
    const purlinW = spec.roofStyle === "xuanshan" ? spec.spanWidth + spec.eaveOverhang * 1.35 : spec.spanWidth * 0.94;
    const purlinSpecs: Array<[number, number]> = [
      [0, ridgeY - 0.22],
      [trussSpanZ * 0.2, upperBeamY + 0.12],
      [-trussSpanZ * 0.2, upperBeamY + 0.12],
      [trussSpanZ * 0.36, midBeamY + 0.12],
      [-trussSpanZ * 0.36, midBeamY + 0.12],
    ];
    for (const [pz, py] of purlinSpecs) {
      const pCyl = new THREE.CylinderGeometry(0.1, 0.1, purlinW, 8);
      pCyl.rotateZ(Math.PI * 0.5);
      pCyl.translate(0, py, pz);
      darkTrusses.push(prepareArchitecturalGeometry(pCyl, "alongX", 1.2, 0.85));
      pCyl.dispose();
    }

    // Main Hall interior Jinzhu longitudinal tie-beam & coffered ceiling frame grid (平棊井口天花格栅)
    if (spec.role === "main-hall") {
      const ceilingY = eaveY + 0.22;
      // Longitudinal inner Jinzhu tie beams along Z=0 and E-W ceiling purlins
      crimsonBeams.push(
        makeOrientedBox(spec.spanWidth - 0.2, 0.22, 0.2, 0, lowerBeamY - 0.08, 0, "alongX", 0, 0, 0, 1.3, 0.88),
      );
      for (const cz of [-1.7, 0, 1.7]) {
        darkTrusses.push(
          makeOrientedBox(spec.spanWidth - 0.6, 0.09, 0.1, 0, ceilingY, cz, "alongX", 0, 0, 0, 1.1, 0.84),
        );
      }
      for (let cx = -4.8; cx <= 4.81; cx += 1.6) {
        darkTrusses.push(
          makeOrientedBox(0.1, 0.09, spec.spanDepth - 0.6, cx, ceilingY, 0, "alongZ", 0, 0, 0, 1.1, 0.84),
        );
      }
    } else if (spec.role === "guanyin-hall") {
      // Exposed Tailiang Jinzhu longitudinal tie-beam linking interior gold columns cleanly overhead
      crimsonBeams.push(
        makeOrientedBox(spec.spanWidth - 0.2, 0.2, 0.18, 0, lowerBeamY - 0.08, 0, "alongX", 0, 0, 0, 1.3, 0.88),
      );
    }
  }

  return { crimsonBeams, darkTrusses };
}

/**
 * 4.3 参数化清代斗拱生成器（Dougong Brackets）：
 * 生成包含坐斗（梯形斗耳）、翘/华拱、泥道拱/令拱、交互斗/散斗与耍头挑檐枋的真斗拱部件，
 * 区分平身科/柱头科与 45° 转角科（Zhuanjiao），并使用 InstancedMesh + LOD 批量绘制。
 */
export function buildDougongPrototypeGeometry(
  variant: "standard" | "double-ang" | "corner-45" | "lod-simple",
  scale = 1.0,
): THREE.BufferGeometry {
  if (variant === "lod-simple") {
    const simpleParts = [
      makeOrientedBox(0.28 * scale, 0.16 * scale, 0.28 * scale, 0, 0.08 * scale, 0, "planar", 0, 0, 0, 0.6, 0.88),
      makeOrientedBox(0.46 * scale, 0.14 * scale, 0.58 * scale, 0, 0.23 * scale, 0.08 * scale, "alongX", 0, 0, 0, 0.6, 0.92),
    ];
    return mergeArchitectGeos(simpleParts);
  }

  const parts: THREE.BufferGeometry[] = [];
  const s = scale;

  // 1. 坐斗 (Zuodou bearing block - tapered bottom + upper lipped basin)
  const capLower = new THREE.CylinderGeometry(0.14 * s, 0.11 * s, 0.07 * s, 4);
  capLower.rotateY(Math.PI * 0.25);
  capLower.translate(0, 0.035 * s, 0);
  parts.push(prepareArchitecturalGeometry(capLower, "planar", 0.5, 0.84));
  capLower.dispose();
  parts.push(makeOrientedBox(0.21 * s, 0.055 * s, 0.21 * s, 0, 0.095 * s, 0, "planar", 0, 0, 0, 0.5, 0.88));

  // 2. 第一层：泥道拱 (transverse) + 华拱 (outward cantilever)
  parts.push(
    makeOrientedBox(0.56 * s, 0.075 * s, 0.085 * s, 0, 0.155 * s, 0, "alongX", 0, 0, 0, 0.6, 0.9),
    makeOrientedBox(0.085 * s, 0.075 * s, 0.44 * s, 0, 0.155 * s, 0.06 * s, "alongZ", 0, 0, 0, 0.6, 0.9),
  );
  // 交互斗 / 散斗
  for (const dx of [-0.22 * s, 0.22 * s]) {
    parts.push(makeOrientedBox(0.09 * s, 0.06 * s, 0.09 * s, dx, 0.215 * s, 0, "planar", 0, 0, 0, 0.4, 0.88));
  }
  for (const dz of [-0.1 * s, 0.22 * s]) {
    parts.push(makeOrientedBox(0.09 * s, 0.06 * s, 0.09 * s, 0, 0.215 * s, dz, "planar", 0, 0, 0, 0.4, 0.88));
  }

  // 3. 第二层：瓜子拱 + 下昂斜翘 (angled lever arm)
  parts.push(
    makeOrientedBox(0.68 * s, 0.075 * s, 0.085 * s, 0, 0.27 * s, 0.22 * s, "alongX", 0, 0, 0, 0.6, 0.92),
    makeOrientedBox(0.68 * s, 0.075 * s, 0.085 * s, 0, 0.27 * s, 0, "alongX", 0, 0, 0, 0.6, 0.88),
  );
  // Slanted Ang lever projecting down-forward toward eave
  parts.push(
    makeOrientedBox(0.08 * s, 0.075 * s, 0.62 * s, 0, 0.26 * s, 0.14 * s, "alongZ", 0.24, 0, 0, 0.6, 0.94),
  );

  // 4. 第三层：双昂 / 令拱与挑檐桁承托
  if (variant === "double-ang" || variant === "corner-45") {
    for (const dx of [-0.28 * s, 0, 0.28 * s]) {
      parts.push(makeOrientedBox(0.085 * s, 0.055 * s, 0.085 * s, dx, 0.33 * s, 0.22 * s, "planar", 0, 0, 0, 0.4, 0.9));
    }
    parts.push(
      makeOrientedBox(0.76 * s, 0.08 * s, 0.09 * s, 0, 0.385 * s, 0.3 * s, "alongX", 0, 0, 0, 0.6, 0.95),
      makeOrientedBox(0.08 * s, 0.075 * s, 0.72 * s, 0, 0.355 * s, 0.18 * s, "alongZ", 0.24, 0, 0, 0.6, 0.95),
    );
  }

  // 5. Corner-45 adds diagonal canted 45° corner Ang + cross-axis arms
  if (variant === "corner-45") {
    const diag = makeOrientedBox(0.095 * s, 0.09 * s, 0.86 * s, 0.22 * s, 0.29 * s, 0.22 * s, "alongZ", 0.22, Math.PI * 0.25, 0, 0.6, 0.96);
    parts.push(diag);
  }

  return mergeArchitectGeos(parts);
}

export type DougongPlacement = {
  position: [number, number, number];
  yawRad: number;
  isCorner: boolean;
};

/**
 * Generates instanced + LOD Dougong assemblies for any TempleBuildingSpec.
 */
export function buildDougongSystem({
  placements,
  style,
  scale,
  material,
  castShadow,
  nodeName,
}: {
  placements: DougongPlacement[];
  style: "single-tie" | "double-ang";
  scale: number;
  material: THREE.Material;
  castShadow: boolean;
  nodeName?: string;
}): {
  group: THREE.Group;
  lodNodes: THREE.LOD[];
  shadowCasters: THREE.Object3D[];
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "parametric-dougong-system";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];
  const lodNodes: THREE.LOD[] = [];

  if (placements.length === 0) {
    return {
      group,
      lodNodes,
      shadowCasters,
      dispose: () => {},
    };
  }

  const standardPlaces = placements.filter((p) => !p.isCorner);
  const cornerPlaces = placements.filter((p) => p.isCorner);

  const lod = new THREE.LOD();
  lod.name = "dougong-lod-cluster";

  const lod0Group = new THREE.Group();
  const lod1Group = new THREE.Group();
  const dummy = new THREE.Object3D();

  if (standardPlaces.length > 0) {
    const hiGeo = buildDougongPrototypeGeometry(
      style === "double-ang" ? "double-ang" : "standard",
      scale,
    );
    const loGeo = buildDougongPrototypeGeometry("lod-simple", scale);
    disposables.push(hiGeo, loGeo);

    const hiInst = new THREE.InstancedMesh(hiGeo, material, standardPlaces.length);
    const loInst = new THREE.InstancedMesh(loGeo, material, standardPlaces.length);
    if (nodeName) {
      hiInst.name = nodeName;
      loInst.name = nodeName;
    }
    standardPlaces.forEach((p, idx) => {
      dummy.position.set(...p.position);
      dummy.rotation.set(0, p.yawRad, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hiInst.setMatrixAt(idx, dummy.matrix);
      loInst.setMatrixAt(idx, dummy.matrix);
    });
    hiInst.instanceMatrix.needsUpdate = true;
    loInst.instanceMatrix.needsUpdate = true;
    hiInst.computeBoundingSphere();
    loInst.computeBoundingSphere();
    hiInst.castShadow = castShadow;
    hiInst.receiveShadow = true;
    loInst.castShadow = false;
    loInst.receiveShadow = true;
    lod0Group.add(hiInst);
    lod1Group.add(loInst);
    shadowCasters.push(hiInst);
  }

  if (cornerPlaces.length > 0) {
    const cornerHi = buildDougongPrototypeGeometry("corner-45", scale);
    const cornerLo = buildDougongPrototypeGeometry("lod-simple", scale * 1.15);
    disposables.push(cornerHi, cornerLo);

    const hiInst = new THREE.InstancedMesh(cornerHi, material, cornerPlaces.length);
    const loInst = new THREE.InstancedMesh(cornerLo, material, cornerPlaces.length);
    if (nodeName) {
      hiInst.name = nodeName;
      loInst.name = nodeName;
    }
    cornerPlaces.forEach((p, idx) => {
      dummy.position.set(...p.position);
      dummy.rotation.set(0, p.yawRad, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hiInst.setMatrixAt(idx, dummy.matrix);
      loInst.setMatrixAt(idx, dummy.matrix);
    });
    hiInst.instanceMatrix.needsUpdate = true;
    loInst.instanceMatrix.needsUpdate = true;
    hiInst.computeBoundingSphere();
    loInst.computeBoundingSphere();
    hiInst.castShadow = castShadow;
    hiInst.receiveShadow = true;
    loInst.castShadow = false;
    loInst.receiveShadow = true;
    lod0Group.add(hiInst);
    lod1Group.add(loInst);
    shadowCasters.push(hiInst);
  }

  lod.addLevel(lod0Group, 0);
  lod.addLevel(lod1Group, 26);
  group.add(lod);
  lodNodes.push(lod);

  return {
    group,
    lodNodes,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 4.6 真实中式殿门组合（抱框、上槛、石门枕、低门槛、敞开红木门扇、鎏金门钉）
 * 严格保持门洞净宽通畅，无暗体挡路。
 */
export function buildDoorwayComponentGeos({
  door,
  wallPlaneCoord,
  wallThickness,
  baseY,
}: {
  door: TempleDoorwaySpec;
  wallPlaneCoord: number;
  wallThickness: number;
  baseY: number;
}): {
  crimsonWood: THREE.BufferGeometry[];
  darkWood: THREE.BufferGeometry[];
  granite: THREE.BufferGeometry[];
  gildedGold: THREE.BufferGeometry[];
} {
  const crimsonWood: THREE.BufferGeometry[] = [];
  const darkWood: THREE.BufferGeometry[] = [];
  const granite: THREE.BufferGeometry[] = [];
  const gildedGold: THREE.BufferGeometry[] = [];

  const halfClear = door.clearWidth * 0.5;
  const h = door.clearHeight;
  const frameDepth = wallThickness + 0.08;
  const jambThick = 0.16;

  // Build in canonical +Z face space, then rotate if door is on another face
  const yawRot =
    door.face === "+Z"
      ? 0
      : door.face === "-Z"
        ? Math.PI
        : door.face === "+X"
          ? Math.PI * 0.5
          : -Math.PI * 0.5;

  const transformToFace = (g: THREE.BufferGeometry) => {
    if (yawRot !== 0) g.rotateY(yawRot);
    if (door.face === "+Z" || door.face === "-Z") {
      g.translate(door.offsetAlongWall, baseY, wallPlaneCoord);
    } else {
      g.translate(wallPlaneCoord, baseY, door.offsetAlongWall);
    }
    return g;
  };

  // Side jambs (抱框) outside clearWidth
  crimsonWood.push(
    transformToFace(
      makeOrientedBox(
        jambThick,
        h,
        frameDepth,
        -(halfClear + jambThick * 0.5),
        h * 0.5,
        0,
        "vertical",
        0,
        0,
        0,
        1.0,
      ),
    ),
    transformToFace(
      makeOrientedBox(
        jambThick,
        h,
        frameDepth,
        halfClear + jambThick * 0.5,
        h * 0.5,
        0,
        "vertical",
        0,
        0,
        0,
        1.0,
      ),
    ),
    // Upper lintel (上槛 + 门额)
    transformToFace(
      makeOrientedBox(
        door.clearWidth + jambThick * 2 + 0.1,
        0.24,
        frameDepth + 0.04,
        0,
        h - 0.12,
        0,
        "alongX",
        0,
        0,
        0,
        1.1,
      ),
    ),
  );

  // Low walkable threshold (门槛 <= 0.06m)
  if (door.thresholdHeight > 0.005) {
    darkWood.push(
      transformToFace(
        makeOrientedBox(
          door.clearWidth,
          door.thresholdHeight,
          0.14,
          0,
          door.thresholdHeight * 0.5,
          0,
          "alongX",
          0,
          0,
          0,
          0.8,
        ),
      ),
    );
  }

  // Flanking stone door pillows (门枕石) completely outside doorway clearWidth
  if (door.hasStonePillows) {
    for (const side of [-1, 1]) {
      granite.push(
        transformToFace(
          makeOrientedBox(
            0.22,
            0.38,
            0.42,
            side * (halfClear + jambThick + 0.1),
            0.19,
            frameDepth * 0.5 + 0.14,
            "planar",
            0,
            0,
            0,
            0.7,
          ),
        ),
      );
    }
  }

  // Open inward red-lacquer door leaves + gilt studs (folded cleanly against inner jambs)
  if (door.hasOpenLeaves) {
    const leafW = Math.min(1.42, halfClear * 0.85);
    const leafH = h - 0.24;
    for (const side of [-1, 1]) {
      const leafX = side * (halfClear - 0.04);
      const leafZ = -leafW * 0.52;
      const leafYaw = side * 0.07;
      crimsonWood.push(
        transformToFace(
          makeOrientedBox(
            0.09,
            leafH,
            leafW,
            leafX,
            leafH * 0.5,
            leafZ,
            "vertical",
            0,
            leafYaw,
            0,
            1.1,
          ),
        ),
      );

      // Decorative recessed leaf rail framing
      darkWood.push(
        transformToFace(
          makeOrientedBox(
            0.11,
            0.08,
            leafW * 0.92,
            leafX,
            leafH * 0.22,
            leafZ,
            "alongZ",
            0,
            leafYaw,
            0,
            0.8,
          ),
        ),
      );

      // Hemispherical gilt door studs (门钉 4 rows x 3 cols)
      if (door.hasGiltStuds) {
        const studCols = [-leafW * 0.26, 0, leafW * 0.26];
        const studRows = [0.36, 0.52, 0.68, 0.84].map((r) => leafH * r);
        for (const sy of studRows) {
          for (const szOff of studCols) {
            const stud = new THREE.SphereGeometry(0.032, 8, 6);
            stud.scale(0.65, 1, 1);
            stud.translate(leafX - side * 0.045, sy, leafZ + szOff);
            gildedGold.push(transformToFace(prepareArchitecturalGeometry(stud, "planar", 0.3)));
            stud.dispose();
          }
        }
      }
    }
  }

  return { crimsonWood, darkWood, granite, gildedGold };
}

/**
 * 4.6 真实中国古建镂空木格窗（窗框 + 细密格栅棂条 + 内凹泛光桑皮纸）
 */
export function buildLatticeWindowGeos({
  win,
  wallOuterCoord,
  baseY,
}: {
  win: TempleWindowSpec;
  wallOuterCoord: number;
  baseY: number;
}): {
  darkWood: THREE.BufferGeometry[];
  windowPaper: THREE.BufferGeometry[];
} {
  const darkWood: THREE.BufferGeometry[] = [];
  const windowPaper: THREE.BufferGeometry[] = [];

  const yawRot =
    win.face === "+Z"
      ? 0
      : win.face === "-Z"
        ? Math.PI
        : win.face === "+X"
          ? Math.PI * 0.5
          : -Math.PI * 0.5;

  const toFace = (g: THREE.BufferGeometry) => {
    if (yawRot !== 0) g.rotateY(yawRot);
    if (win.face === "+Z" || win.face === "-Z") {
      g.translate(win.offsetAlongWall, baseY + win.sillElevation + win.height * 0.5, wallOuterCoord);
    } else {
      g.translate(wallOuterCoord, baseY + win.sillElevation + win.height * 0.5, win.offsetAlongWall);
    }
    return g;
  };

  // Translucent mulberry paper pane strictly offset 0.018m proud of wall face
  windowPaper.push(
    toFace(makeOrientedBox(win.width - 0.06, win.height - 0.06, 0.018, 0, 0, 0.018, "planar", 0, 0, 0, 0.85, 1.0)),
  );

  // Outer carved window casing + inner lattice mullions strictly at +0.038m (zero Z-fighting)
  const ft = 0.075;
  const fd = 0.045;
  darkWood.push(
    toFace(makeOrientedBox(win.width + ft, ft, fd, 0, win.height * 0.5, 0.036, "alongX", 0, 0, 0, 0.6)),
    toFace(makeOrientedBox(win.width + ft, ft, fd, 0, -win.height * 0.5, 0.036, "alongX", 0, 0, 0, 0.6)),
    toFace(makeOrientedBox(ft, win.height, fd, -win.width * 0.5, 0, 0.036, "vertical", 0, 0, 0, 0.6)),
    toFace(makeOrientedBox(ft, win.height, fd, win.width * 0.5, 0, 0.036, "vertical", 0, 0, 0, 0.6)),
  );

  // Vertical & horizontal lattice bars
  const barT = 0.028;
  const innerW = win.width - ft;
  const innerH = win.height - ft;
  for (let c = 1; c < win.cols; c++) {
    const bx = -innerW * 0.5 + (c / win.cols) * innerW;
    darkWood.push(
      toFace(makeOrientedBox(barT, innerH, 0.028, bx, 0, 0.038, "vertical", 0, 0, 0, 0.5)),
    );
  }
  for (let r = 1; r < win.rows; r++) {
    const by = -innerH * 0.5 + (r / win.rows) * innerH;
    darkWood.push(
      toFace(makeOrientedBox(innerW, barT, 0.028, 0, by, 0.038, "alongX", 0, 0, 0, 0.5)),
    );
  }

  return { darkWood, windowPaper };
}

/**
 * 4.7 雕刻石望柱头与荷叶净瓶柱顶（替代简陋方块望柱）
 */
export function createWangzhuNewelPostGeometry(
  postWidth = 0.22,
  shaftHeight = 0.64,
): THREE.BufferGeometry {
  const shaft = makeOrientedBox(
    postWidth,
    shaftHeight,
    postWidth,
    0,
    shaftHeight * 0.5,
    0,
    "planar",
    0,
    0,
    0,
    0.7,
  );
  // Carved lotus-bud finial on top using LatheGeometry
  const r = postWidth * 0.52;
  const pts = [
    new THREE.Vector2(0, shaftHeight),
    new THREE.Vector2(r * 1.08, shaftHeight),
    new THREE.Vector2(r * 1.12, shaftHeight + 0.04),
    new THREE.Vector2(r * 0.68, shaftHeight + 0.08),
    new THREE.Vector2(r * 0.95, shaftHeight + 0.14),
    new THREE.Vector2(r * 0.52, shaftHeight + 0.22),
    new THREE.Vector2(0, shaftHeight + 0.26),
  ];
  const rawFinial = new THREE.LatheGeometry(pts, 10);
  const finial = prepareArchitecturalGeometry(rawFinial, "planar", 0.5, 0.98);
  if (finial !== rawFinial) rawFinial.dispose();
  return mergeArchitectGeos([shaft, finial]);
}
