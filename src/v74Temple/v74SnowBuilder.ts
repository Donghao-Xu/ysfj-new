import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GUANYIN_HALL_V73_PLACEMENT } from "@/aiTempleLab/v73DualHallLayout";
import {
  buildMainHallStandaloneV72Spec,
  evaluateFeiyanLift,
  evaluateJuzheDrop,
} from "@/aiTempleLab/architecture/templeArchitectureRules";
import type { TempleBuildingSpec } from "@/aiTempleLab/architecture/templeArchitectureTypes";
import {
  V74_BUILDINGS,
  V74_CLOUD_PLATFORM,
  V74_LOTUS_POND,
  V74_R21_PAVILION_SPUR,
  V74_ROADS,
  findV74BuildingById,
} from "@/v74Temple/v74BaselineData";
import { V74_COURTYARD_LANTERN_POSITIONS } from "@/v74Temple/v74BuildingBuilder";
import {
  buildV74DizangHallSpec,
  buildV74TianwangBodySpec,
  buildV74UpperLibrarySpec,
  buildV74WingHallSpec,
} from "@/v74Temple/v74BuildingSpecs";
import { V74_MOUNTAIN_LANTERN_POSITIONS } from "@/v74Temple/v74RoadBuilder";
import { getV74TerrainY } from "@/v74Temple/v74TerrainBuilder";
import {
  V80_ENTRANCE_LANTERN_POSTS,
  V80_ENTRANCE_WING_SCREENS,
} from "@/v80Entrance/v80EntranceRedesign";
import { V80_SOLO_COTTAGE_SEEDS } from "@/v80Meditation/v80MeditationCompound";
import {
  V80_PRAYER_PAVILION_ANCHOR,
  V80_PRAYER_PAVILION_ROT_Y,
} from "@/v80Wishes/v80PrayerPavilion";

type SlopeSampler = (u: number, v: number, out: THREE.Vector3) => void;

export type BuiltV74SnowCover = {
  group: THREE.Group;
  setSnowDepth: (depth: number) => void;
  dispose: () => void;
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function distToSegmentXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function normalizeGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.index ? g.toNonIndexed() : g.clone();
  if (!c.attributes.normal) c.computeVertexNormals();
  const count = c.attributes.position.count;
  if (!c.attributes.uv) {
    c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!c.attributes.uv1) {
    c.setAttribute(
      "uv1",
      new THREE.BufferAttribute(new Float32Array(c.attributes.uv.array as Float32Array), 2),
    );
  }
  for (const k of Object.keys(c.attributes)) {
    if (k !== "position" && k !== "normal" && k !== "uv" && k !== "uv1") {
      c.deleteAttribute(k);
    }
  }
  return c;
}

function mergeSnowParts(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const norm = geos.map((g) => normalizeGeo(g));
  const merged = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  return merged ?? null;
}

function buildCurvedSnowMantle(
  sample: SlopeSampler,
  segU: number,
  segV: number,
  liftAboveTiles: number,
  thickness: number,
  edgeTaper = 0.08,
): THREE.BufferGeometry {
  const cols = segU + 1;
  const rows = segV + 1;
  const count = cols * rows;
  const topPos = new Float32Array(count * 3);
  const topUv = new Float32Array(count * 2);
  const botPos = new Float32Array(count * 3);
  const botUv = new Float32Array(count * 2);

  const p = new THREE.Vector3();
  const pu0 = new THREE.Vector3();
  const pu1 = new THREE.Vector3();
  const pv0 = new THREE.Vector3();
  const pv1 = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  for (let r = 0; r < rows; r++) {
    const vRaw = r / segV;
    const v = THREE.MathUtils.lerp(edgeTaper, 1 - edgeTaper * 0.45, vRaw);
    const vEdgeFactor = Math.sin(Math.min(1, vRaw * 3.5) * Math.PI * 0.5) *
      Math.sin(Math.min(1, (1 - vRaw) * 4.0) * Math.PI * 0.5);
    for (let c = 0; c < cols; c++) {
      const uRaw = c / segU;
      const u = THREE.MathUtils.lerp(edgeTaper * 0.45, 1 - edgeTaper * 0.45, uRaw);
      const uEdgeFactor = Math.sin(Math.min(1, uRaw * 4.5) * Math.PI * 0.5) *
        Math.sin(Math.min(1, (1 - uRaw) * 4.5) * Math.PI * 0.5);
      const localThick = thickness * (0.35 + 0.65 * Math.min(uEdgeFactor, vEdgeFactor));
      const idx = r * cols + c;

      sample(u, v, p);
      sample(Math.min(1, u + 0.01), v, pu1);
      sample(Math.max(0, u - 0.01), v, pu0);
      pu1.sub(pu0);
      sample(u, Math.min(1, v + 0.01), pv1);
      sample(u, Math.max(0, v - 0.01), pv0);
      pv1.sub(pv0);

      nrm.crossVectors(pv1, pu1);
      if (nrm.y < 0) nrm.negate();
      if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0);
      nrm.normalize();

      const baseLift = liftAboveTiles;
      topPos[idx * 3] = p.x + nrm.x * (baseLift + localThick);
      topPos[idx * 3 + 1] = p.y + nrm.y * (baseLift + localThick);
      topPos[idx * 3 + 2] = p.z + nrm.z * (baseLift + localThick);
      topUv[idx * 2] = u * 2.5;
      topUv[idx * 2 + 1] = v * 2.5;

      botPos[idx * 3] = p.x + nrm.x * (baseLift * 0.4);
      botPos[idx * 3 + 1] = p.y + nrm.y * (baseLift * 0.4);
      botPos[idx * 3 + 2] = p.z + nrm.z * (baseLift * 0.4);
      botUv[idx * 2] = u * 2.5;
      botUv[idx * 2 + 1] = v * 2.5;
    }
  }

  // Flip-safe two-sided top shell + rim-closed bottom shell so snow sits as a solid 3D blanket
  const indices: number[] = [];
  const baseOffset = count;
  for (let r = 0; r < segV; r++) {
    for (let c = 0; c < segU; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
      indices.push(baseOffset + a, baseOffset + b, baseOffset + d, baseOffset + b, baseOffset + e, baseOffset + d);
    }
  }
  // Stitch perimeter skirt edges for clean thickness silhouette
  for (let c = 0; c < segU; c++) {
    const a = c;
    const b = c + 1;
    indices.push(a, b, baseOffset + a, b, baseOffset + b, baseOffset + a);
    const ta = segV * cols + c;
    const tb = ta + 1;
    indices.push(ta, baseOffset + ta, tb, tb, baseOffset + ta, baseOffset + tb);
  }
  for (let r = 0; r < segV; r++) {
    const la = r * cols;
    const lb = (r + 1) * cols;
    indices.push(la, baseOffset + la, lb, lb, baseOffset + la, baseOffset + lb);
    const ra = r * cols + segU;
    const rb = (r + 1) * cols + segU;
    indices.push(ra, rb, baseOffset + ra, rb, baseOffset + rb, baseOffset + ra);
  }

  const allPos = new Float32Array(count * 6);
  allPos.set(topPos, 0);
  allPos.set(botPos, count * 3);
  const allUv = new Float32Array(count * 4);
  allUv.set(topUv, 0);
  allUv.set(botUv, count * 2);

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute("position", new THREE.BufferAttribute(allPos, 3));
  indexed.setAttribute("uv", new THREE.BufferAttribute(allUv, 2));
  indexed.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(allUv), 2));
  indexed.setIndex(indices);
  indexed.computeVertexNormals();
  const out = indexed.toNonIndexed();
  indexed.dispose();
  return out;
}

function addSpecRoofSnow(
  spec: TempleBuildingSpec,
  roofParts: THREE.BufferGeometry[],
): void {
  const matRot = new THREE.Matrix4().makeRotationY(
    THREE.MathUtils.degToRad(spec.anchorRotationYDeg),
  );
  const matTrans = new THREE.Matrix4().makeTranslation(...spec.anchorPosition);
  const worldMat = new THREE.Matrix4().multiplyMatrices(matTrans, matRot);

  const baseY = spec.stylobateHeight;
  const eaveY = baseY + spec.eaveHeight + (spec.dougong.enabled ? spec.dougong.tierHeight : 0.14);
  const ridgeY = baseY + spec.ridgeHeight;
  const porchZ = spec.porchDepth ?? 0;
  const zMid = porchZ * 0.5;
  const Rx = spec.spanWidth * 0.5 + spec.eaveOverhang;
  const Rz = (spec.spanDepth + porchZ) * 0.5 + spec.eaveOverhang;
  const juzheSag = spec.juzheSag;
  const feiyanLift = spec.feiyanLift;

  const pushShell = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(worldMat);
    roofParts.push(g);
  };

  if (spec.doubleEave) {
    const de = spec.doubleEave;
    const lowEaveY =
      baseY + de.lowerEaveHeight + (spec.dougong.enabled ? spec.dougong.tierHeight * 0.85 : 0.12);
    const waistTopY = lowEaveY + de.lowerDropHeight;
    const lowRx = spec.spanWidth * 0.5 + de.lowerOverhang;
    const lowRz = (spec.spanDepth + porchZ) * 0.5 + de.lowerOverhang;
    const inRx = Math.max(0.6, spec.spanWidth * 0.5 - de.waistInset);
    const inRz = Math.max(0.6, (spec.spanDepth + porchZ) * 0.5 - de.waistInset);
    const evalLowY = (t: number, xAbsNorm: number, zAbsNorm: number) =>
      waistTopY -
      (waistTopY - lowEaveY) * evaluateJuzheDrop(t, juzheSag * 0.85) +
      evaluateFeiyanLift(xAbsNorm, zAbsNorm, de.lowerFeiyanLift);

    for (const zSign of [-1, 1] as const) {
      const sampleFB: SlopeSampler = (u, t, out) => {
        const hx = THREE.MathUtils.lerp(inRx, lowRx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * THREE.MathUtils.lerp(inRz, lowRz, t);
        out.set(x, evalLowY(t, Math.abs(x) / lowRx, THREE.MathUtils.lerp(0.45, 1, t)), z);
      };
      pushShell(buildCurvedSnowMantle(sampleFB, 12, 4, 0.032, 0.052));
    }
    for (const xSign of [-1, 1] as const) {
      const sampleSide: SlopeSampler = (u, t, out) => {
        const hz = THREE.MathUtils.lerp(inRz, lowRz, t);
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(inRx, lowRx, t);
        out.set(x, evalLowY(t, THREE.MathUtils.lerp(0.45, 1, t), Math.abs(z - zMid) / lowRz), z);
      };
      pushShell(buildCurvedSnowMantle(sampleSide, 8, 4, 0.032, 0.052));
    }
  }

  const upperInset = spec.doubleEave ? spec.doubleEave.waistInset * 0.45 : 0;
  const uRx = Math.max(0.85, Rx - upperInset);
  const uRz = Math.max(0.85, Rz - upperInset);
  const evalUpperY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    ridgeY - (ridgeY - eaveY) * evaluateJuzheDrop(v, juzheSag) + evaluateFeiyanLift(xAbsNorm, zAbsNorm, feiyanLift);

  if (spec.roofStyle === "xuanshan" || spec.roofStyle === "yingshan") {
    const gableOverhang = spec.roofStyle === "xuanshan" ? uRx : spec.spanWidth * 0.5 + 0.14;
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const x = THREE.MathUtils.lerp(-gableOverhang, gableOverhang, u);
        const z = zMid + zSign * v * uRz;
        out.set(x, evalUpperY(v, Math.abs(x) / gableOverhang, v), z);
      };
      pushShell(buildCurvedSnowMantle(sampler, 12, 5, 0.032, 0.056));
    }
  } else if (spec.roofStyle === "wudian") {
    const ridgeHalfX = Math.max(0.4, uRx - uRz * 0.88);
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const hx = THREE.MathUtils.lerp(ridgeHalfX, uRx, v);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * v * uRz;
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, v), z);
      };
      pushShell(buildCurvedSnowMantle(sampler, 14, 6, 0.032, 0.056));
    }
    for (const xSign of [-1, 1] as const) {
      const samplerSide: SlopeSampler = (u, v, out) => {
        const hz = v * uRz;
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(ridgeHalfX, uRx, v);
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, Math.abs(z - zMid) / uRz), z);
      };
      pushShell(buildCurvedSnowMantle(samplerSide, 10, 5, 0.032, 0.054));
    }
  } else if (spec.roofStyle === "xieshan") {
    const splitV = 0.54;
    const gableHalfX = Math.max(0.6, uRx - uRz * 0.44);
    for (const zSign of [-1, 1] as const) {
      const upperSampler: SlopeSampler = (u, t, out) => {
        const v = t * splitV;
        const x = THREE.MathUtils.lerp(-gableHalfX, gableHalfX, u);
        const z = zMid + zSign * v * uRz;
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, v), z);
      };
      pushShell(buildCurvedSnowMantle(upperSampler, 12, 4, 0.032, 0.055));

      const lowerSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hx = THREE.MathUtils.lerp(gableHalfX, uRx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * v * uRz;
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, v), z);
      };
      pushShell(buildCurvedSnowMantle(lowerSampler, 14, 4, 0.032, 0.055));
    }
    for (const xSign of [-1, 1] as const) {
      const sideSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hz = v * uRz;
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(gableHalfX, uRx, t);
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, Math.abs(z - zMid) / uRz), z);
      };
      pushShell(buildCurvedSnowMantle(sideSampler, 10, 4, 0.032, 0.054));
    }
  }
}

function addCustomXieshanSnow(
  opts: {
    style: "xieshan" | "xuanshan";
    spanWidth: number;
    spanDepth: number;
    eaveY: number;
    ridgeY: number;
    feiyanLift?: number;
    juzheSag?: number;
    anchor: readonly [number, number, number];
    rotYDeg?: number;
    localOffsetZ?: number;
  },
  roofParts: THREE.BufferGeometry[],
): void {
  const {
    style,
    spanWidth,
    spanDepth,
    eaveY,
    ridgeY,
    feiyanLift = 0.28,
    juzheSag = 0.24,
    anchor,
    rotYDeg = 0,
    localOffsetZ = 0,
  } = opts;
  const rx = spanWidth * 0.5;
  const rz = spanDepth * 0.5;
  const evalY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    ridgeY - (ridgeY - eaveY) * evaluateJuzheDrop(v, juzheSag) + evaluateFeiyanLift(xAbsNorm, zAbsNorm, feiyanLift);

  const localMat = new THREE.Matrix4().makeTranslation(0, 0, localOffsetZ);
  const rotMat = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(rotYDeg));
  const transMat = new THREE.Matrix4().makeTranslation(anchor[0], anchor[1], anchor[2]);
  const fullMat = new THREE.Matrix4().multiplyMatrices(transMat, rotMat).multiply(localMat);

  const pushShell = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(fullMat);
    roofParts.push(g);
  };

  if (style === "xuanshan") {
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const x = THREE.MathUtils.lerp(-rx, rx, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      pushShell(buildCurvedSnowMantle(sampler, 10, 5, 0.03, 0.052));
    }
  } else {
    const splitV = 0.52;
    const gableHalfX = Math.max(0.55, rx - rz * 0.44);
    for (const zSign of [-1, 1] as const) {
      const upperSampler: SlopeSampler = (u, t, out) => {
        const v = t * splitV;
        const x = THREE.MathUtils.lerp(-gableHalfX, gableHalfX, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      pushShell(buildCurvedSnowMantle(upperSampler, 10, 3, 0.03, 0.052));
      const lowerSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hx = THREE.MathUtils.lerp(gableHalfX, rx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      pushShell(buildCurvedSnowMantle(lowerSampler, 12, 3, 0.03, 0.052));
    }
    for (const xSign of [-1, 1] as const) {
      const sideSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hz = v * rz;
        const z = THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(gableHalfX, rx, t);
        out.set(x, evalY(v, Math.abs(x) / rx, Math.abs(z) / rz), z);
      };
      pushShell(buildCurvedSnowMantle(sideSampler, 8, 3, 0.03, 0.052));
    }
  }
}

function addCuanshanSnow(
  opts: {
    halfSpanX: number;
    halfSpanZ: number;
    eaveY: number;
    ridgeOffset: number;
    overhang: number;
    feiyanLift: number;
    juzheSag: number;
    anchor: readonly [number, number, number];
    rotYDeg?: number;
    localOffsetZ?: number;
  },
  roofParts: THREE.BufferGeometry[],
): void {
  const rx = opts.halfSpanX + opts.overhang;
  const rz = opts.halfSpanZ + opts.overhang;
  const ridgeY = opts.eaveY + opts.ridgeOffset;
  const evalY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    ridgeY - (ridgeY - opts.eaveY) * evaluateJuzheDrop(v, opts.juzheSag) + evaluateFeiyanLift(xAbsNorm, zAbsNorm, opts.feiyanLift);

  const localMat = new THREE.Matrix4().makeTranslation(0, 0, opts.localOffsetZ ?? 0);
  const rotMat = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(opts.rotYDeg ?? 0));
  const transMat = new THREE.Matrix4().makeTranslation(opts.anchor[0], opts.anchor[1], opts.anchor[2]);
  const fullMat = new THREE.Matrix4().multiplyMatrices(transMat, rotMat).multiply(localMat);

  const pushShell = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(fullMat);
    roofParts.push(g);
  };

  for (const zSign of [-1, 1] as const) {
    const samplerZ: SlopeSampler = (u, v, out) => {
      const hx = v * rx;
      const x = THREE.MathUtils.lerp(-hx, hx, u);
      out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
    };
    pushShell(buildCurvedSnowMantle(samplerZ, 8, 5, 0.03, 0.052));
  }
  for (const xSign of [-1, 1] as const) {
    const samplerX: SlopeSampler = (u, v, out) => {
      const hz = v * rz;
      const z = THREE.MathUtils.lerp(-hz, hz, u);
      out.set(xSign * v * rx, evalY(v, v, Math.abs(z) / rz), z);
    };
    pushShell(buildCurvedSnowMantle(samplerX, 8, 5, 0.03, 0.052));
  }
}

function isInsideArchitectureOrPondOrCutout(x: number, z: number, padMargin = 0.55): boolean {
  for (const b of V74_BUILDINGS) {
    if (
      x >= b.worldBox3.min[0] - padMargin &&
      x <= b.worldBox3.max[0] + padMargin &&
      z >= b.worldBox3.min[2] - padMargin &&
      z <= b.worldBox3.max[2] + padMargin
    ) {
      return true;
    }
  }
  if (
    x >= V74_LOTUS_POND.bounds.minX - 0.65 &&
    x <= V74_LOTUS_POND.bounds.maxX + 0.65 &&
    z >= V74_LOTUS_POND.bounds.minZ - 0.65 &&
    z <= V74_LOTUS_POND.bounds.maxZ + 0.65
  ) {
    return true;
  }
  // #10 entrance wings
  for (const wing of V80_ENTRANCE_WING_SCREENS) {
    if (Math.hypot(x - wing.anchor[0], z - wing.anchor[2]) <= 2.35) {
      return true;
    }
  }
  // Prayer pavilion
  if (
    x >= V80_PRAYER_PAVILION_ANCHOR[0] - 1.65 &&
    x <= V80_PRAYER_PAVILION_ANCHOR[0] + 1.65 &&
    z >= V80_PRAYER_PAVILION_ANCHOR[2] - 2.1 &&
    z <= V80_PRAYER_PAVILION_ANCHOR[2] + 2.1
  ) {
    return true;
  }
  // #28 compound buildings (vestibule, public hall, north wing)
  if (x >= 39.6 && x <= 44.5 && z >= 9.0 && z <= 15.0) return true;
  if (x >= 57.1 && x <= 70.6 && z >= 5.5 && z <= 18.5) return true;
  if (x >= 41.3 && x <= 70.6 && z >= -8.3 && z <= -0.3) return true;

  // 10 #28 solo cottages
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const rx = x - seed.centerXZ[0];
    const rz = z - seed.centerXZ[1];
    const rad = (seed.rotYDeg * Math.PI) / 180;
    const lx = rx * Math.cos(rad) - rz * Math.sin(rad);
    const lz = rx * Math.sin(rad) + rz * Math.cos(rad);
    if (lx >= -3.65 && lx <= 3.65 && lz >= -3.15 && lz <= 5.25) {
      return true;
    }
  }
  return false;
}

function buildCourtyardBlanketsGeometry(): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];

  const addDriftedPatchGrid = (
    cx: number,
    cz: number,
    width: number,
    depth: number,
    baseY: number,
    stepM: number,
    skipFn: (x: number, z: number) => boolean,
  ) => {
    const nx = Math.max(4, Math.round(width / stepM));
    const nz = Math.max(4, Math.round(depth / stepM));
    const x0 = cx - width * 0.5;
    const z0 = cz - depth * 0.5;
    const dx = width / nx;
    const dz = depth / nz;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];

    const heightAt = (x: number, z: number) => {
      const edgeX = Math.min(Math.abs(x - x0), Math.abs(x0 + width - x));
      const edgeZ = Math.min(Math.abs(z - z0), Math.abs(z0 + depth - z));
      const edgeFade = smoothstep(0.0, 0.9, Math.min(edgeX, edgeZ));
      const drift =
        0.014 +
        0.022 *
          (0.5 +
            0.3 * Math.sin(x * 0.35 + z * 0.27) +
            0.2 * Math.cos(x * 0.62 - z * 0.48));
      return baseY + drift * edgeFade;
    };

    for (let iz = 0; iz < nz; iz++) {
      const zA = z0 + iz * dz;
      const zB = zA + dz;
      const zm = (zA + zB) * 0.5;
      for (let ix = 0; ix < nx; ix++) {
        const xA = x0 + ix * dx;
        const xB = xA + dx;
        const xm = (xA + xB) * 0.5;
        if (
          skipFn(xm, zm) ||
          skipFn(xA, zA) ||
          skipFn(xB, zA) ||
          skipFn(xA, zB) ||
          skipFn(xB, zB)
        ) {
          continue;
        }
        const y00 = heightAt(xA, zA);
        const y10 = heightAt(xB, zA);
        const y01 = heightAt(xA, zB);
        const y11 = heightAt(xB, zB);

        positions.push(
          xA, y00, zA, xA, y01, zB, xB, y10, zA,
          xB, y10, zA, xA, y01, zB, xB, y11, zB,
        );
        for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
        uvs.push(
          xA * 0.25, zA * 0.25, xA * 0.25, zB * 0.25, xB * 0.25, zA * 0.25,
          xB * 0.25, zA * 0.25, xA * 0.25, zB * 0.25, xB * 0.25, zB * 0.25,
        );
      }
    }
    if (positions.length === 0) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
    g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
    parts.push(g);
  };

  const skipCourt = (x: number, z: number) => {
    if (isInsideArchitectureOrPondOrCutout(x, z, 0.72)) return true;
    // Keep perimeter wall bases & main South/East gate openings clean
    if (Math.abs(z - 46.0) < 0.7 && Math.abs(x) > 10.0) return true;
    if (Math.abs(x + 36.8) < 0.7 && z > -35 && z < 47) return true;
    if (Math.abs(x - 36.2) < 0.7 && z > -35 && z < 47) return true;
    return false;
  };

  // Z01 south forecourt terrace
  addDriftedPatchGrid(0, 62.5, 25.0, 21.0, 0.012, 1.5, skipCourt);
  // Z02-Z05 main monastery courtyards
  addDriftedPatchGrid(-0.5, 6.0, 68.0, 76.0, 0.014, 1.8, skipCourt);
  // Z06 waterside deck
  addDriftedPatchGrid(29.0, -29.5, 7.6, 8.2, 0.614, 1.2, skipCourt);
  // Z07 Upper Dharma Terrace
  addDriftedPatchGrid(-0.5, -46.8, 46.0, 17.5, 1.214, 1.6, skipCourt);
  // Z08 Pagoda terrace
  addDriftedPatchGrid(0, -75.9, 19.2, 13.8, 4.214, 1.4, skipCourt);
  // Z09 Twin hillside pavilions
  addDriftedPatchGrid(-24.0, -86.0, 8.4, 8.4, 6.014, 1.2, skipCourt);
  addDriftedPatchGrid(22.0, -82.0, 8.4, 8.4, 5.414, 1.2, skipCourt);
  // #28 Meditation compound open courtyard
  addDriftedPatchGrid(55.5, 6.0, 29.0, 26.0, 0.614, 1.4, (x, z) => {
    if (isInsideArchitectureOrPondOrCutout(x, z, 0.6)) return true;
    if (x < 41.2 || x > 70.8 || z < -6.8 || z > 19.6) return true;
    return false;
  });
  // PLAT-CLOUD-01 summit terrace (keep pavilion interior roof shadow and doorway clear)
  addDriftedPatchGrid(
    V74_CLOUD_PLATFORM.anchor[0],
    V74_CLOUD_PLATFORM.anchor[2],
    V74_CLOUD_PLATFORM.width - 1.4,
    V74_CLOUD_PLATFORM.depth - 1.4,
    V74_CLOUD_PLATFORM.elevationY + 0.016,
    1.3,
    (x, z) => {
      const lx = x - V74_CLOUD_PLATFORM.anchor[0];
      const lz = z - V74_CLOUD_PLATFORM.anchor[2];
      // Clear pavilion footprint (Z_local = -4.2) & south entry doorway
      if (Math.abs(lx) < 3.6 && lz > -7.1 && lz < -1.3) return true;
      if (Math.abs(lx) < 2.2 && lz > 6.6) return true;
      return false;
    },
  );

  return mergeSnowParts(parts);
}

function buildTerrainSlopesGeometry(): THREE.BufferGeometry | null {
  const minX = -126;
  const maxX = 126;
  const minZ = -246;
  const maxZ = 108;
  const step = 2.6;
  const cols = Math.floor((maxX - minX) / step);
  const rows = Math.floor((maxZ - minZ) / step);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const isRoadCleared = (x: number, z: number): boolean => {
    for (const r of V74_ROADS) {
      const clearW = r.width * 0.5 + 0.45;
      for (let i = 0; i < r.waypoints.length - 1; i++) {
        const a = r.waypoints[i];
        const b = r.waypoints[i + 1];
        if (distToSegmentXZ(x, z, a[0], a[2], b[0], b[2]) < clearW) {
          return true;
        }
      }
    }
    for (let i = 0; i < V74_R21_PAVILION_SPUR.waypoints.length - 1; i++) {
      const a = V74_R21_PAVILION_SPUR.waypoints[i];
      const b = V74_R21_PAVILION_SPUR.waypoints[i + 1];
      if (
        distToSegmentXZ(x, z, a[0], a[2], b[0], b[2]) <
        V74_R21_PAVILION_SPUR.width * 0.5 + 0.45
      ) {
        return true;
      }
    }
    return false;
  };

  const sampleSlopeNormal = (x: number, z: number): [number, number, number] => {
    const eps = 0.8;
    const hL = getV74TerrainY(x - eps, z);
    const hR = getV74TerrainY(x + eps, z);
    const hD = getV74TerrainY(x, z - eps);
    const hU = getV74TerrainY(x, z + eps);
    const nx = hL - hR;
    const ny = 2 * eps;
    const nz = hD - hU;
    const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    return [nx * inv, ny * inv, nz * inv];
  };

  const shouldExcludeTerrainSnow = (x: number, z: number): boolean => {
    // Skip core courtyard pads (handled cleanly by courtyard-blankets)
    if (x >= -37.2 && x <= 36.8 && z >= -85.0 && z <= 74.5) return true;
    if (x >= 39.2 && x <= 72.5 && z >= -8.8 && z <= 20.8) return true;
    if (
      Math.abs(x - V74_CLOUD_PLATFORM.anchor[0]) <= 13.0 &&
      Math.abs(z - V74_CLOUD_PLATFORM.anchor[2]) <= 10.0
    ) {
      return true;
    }
    if (isInsideArchitectureOrPondOrCutout(x, z, 0.9)) return true;
    if (isRoadCleared(x, z)) return true;
    return false;
  };

  for (let r = 0; r < rows; r++) {
    const z0 = minZ + r * step;
    const z1 = z0 + step;
    const zm = (z0 + z1) * 0.5;
    for (let c = 0; c < cols; c++) {
      const x0 = minX + c * step;
      const x1 = x0 + step;
      const xm = (x0 + x1) * 0.5;
      if (shouldExcludeTerrainSnow(xm, zm)) continue;

      const n00 = sampleSlopeNormal(x0, z0);
      const n10 = sampleSlopeNormal(x1, z0);
      const n01 = sampleSlopeNormal(x0, z1);
      const n11 = sampleSlopeNormal(x1, z1);
      if (Math.min(n00[1], n10[1], n01[1], n11[1]) < 0.48) continue;

      const y00 = getV74TerrainY(x0, z0) + 0.032;
      const y10 = getV74TerrainY(x1, z0) + 0.032;
      const y01 = getV74TerrainY(x0, z1) + 0.032;
      const y11 = getV74TerrainY(x1, z1) + 0.032;

      positions.push(
        x0, y00, z0, x0, y01, z1, x1, y10, z0,
        x1, y10, z0, x0, y01, z1, x1, y11, z1,
      );
      normals.push(
        ...n00, ...n01, ...n10,
        ...n10, ...n01, ...n11,
      );
      uvs.push(
        x0 * 0.14, z0 * 0.14, x0 * 0.14, z1 * 0.14, x1 * 0.14, z0 * 0.14,
        x1 * 0.14, z0 * 0.14, x0 * 0.14, z1 * 0.14, x1 * 0.14, z1 * 0.14,
      );
    }
  }

  if (positions.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  return g;
}

function buildRoofMantlesGeometry(): THREE.BufferGeometry | null {
  const roofParts: THREE.BufferGeometry[] = [];

  // 1. Frozen #03 & #04
  addSpecRoofSnow(buildMainHallStandaloneV72Spec(), roofParts);
  addSpecRoofSnow(GUANYIN_HALL_V73_PLACEMENT.spec, roofParts);

  // 2. #01 山门 monumental double-eave crown
  {
    const rec01 = findV74BuildingById("#01");
    const anchor01: [number, number, number] = [
      rec01.anchor[0],
      rec01.stylobate.height,
      rec01.anchor[2],
    ];
    // Lower skirt
    const inRx = 8.4;
    const inRz = 2.4;
    const lowRx = 12.35;
    const lowRz = 4.95;
    const lowEaveY = 5.44;
    const waistTopY = 6.34;
    const evalLowY = (t: number, xAbsNorm: number, zAbsNorm: number) =>
      waistTopY -
      (waistTopY - lowEaveY) * evaluateJuzheDrop(t, 0.28 * 0.85) +
      evaluateFeiyanLift(xAbsNorm, zAbsNorm, 0.42);
    for (const zSign of [-1, 1] as const) {
      const g = buildCurvedSnowMantle(
        (u, t, out) => {
          const hx = THREE.MathUtils.lerp(inRx, lowRx, t);
          const x = THREE.MathUtils.lerp(-hx, hx, u);
          out.set(x, evalLowY(t, Math.abs(x) / lowRx, THREE.MathUtils.lerp(0.45, 1, t)), zSign * THREE.MathUtils.lerp(inRz, lowRz, t));
        },
        12,
        4,
        0.032,
        0.055,
      );
      g.translate(...anchor01);
      roofParts.push(g);
    }
    for (const xSign of [-1, 1] as const) {
      const g = buildCurvedSnowMantle(
        (u, t, out) => {
          const hz = THREE.MathUtils.lerp(inRz, lowRz, t);
          const z = THREE.MathUtils.lerp(-hz, hz, u);
          out.set(xSign * THREE.MathUtils.lerp(inRx, lowRx, t), evalLowY(t, THREE.MathUtils.lerp(0.45, 1, t), Math.abs(z) / lowRz), z);
        },
        8,
        4,
        0.032,
        0.055,
      );
      g.translate(...anchor01);
      roofParts.push(g);
    }
    // Upper Xieshan crown
    addCustomXieshanSnow(
      {
        style: "xieshan",
        spanWidth: 19.8,
        spanDepth: 7.2,
        eaveY: 7.62,
        ridgeY: 11.3,
        feiyanLift: 0.56,
        juzheSag: 0.34,
        anchor: anchor01,
      },
      roofParts,
    );
  }

  // 3. Parametric halls (#02, #05-#08, #13-#17, #20-#23)
  addSpecRoofSnow(buildV74TianwangBodySpec(), roofParts);
  addSpecRoofSnow(buildV74DizangHallSpec(), roofParts);
  addSpecRoofSnow(buildV74UpperLibrarySpec(), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#06", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.5, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#07", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.5, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#08", { roofStyle: "xieshan", doorClearWidth: 2.4, doorClearHeight: 2.7, porchDepth: 1.3, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.45 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#13", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.55, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.25 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#14", { roofStyle: "yingshan", doorClearWidth: 2.4, doorClearHeight: 2.6, porchDepth: 1.2, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#15", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.55, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#16", { roofStyle: "xieshan", doorClearWidth: 2.4, doorClearHeight: 2.65, porchDepth: 1.2, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.4 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#17", { roofStyle: "yingshan", doorClearWidth: 2.0, doorClearHeight: 2.45, porchDepth: 1.1, stairWidth: 2.6, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.1 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#21", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.6, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.4 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#22", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.6, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.4 }), roofParts);
  addSpecRoofSnow(buildV74WingHallSpec("#23", { roofStyle: "xuanshan", doorClearWidth: 2.4, doorClearHeight: 2.5, porchDepth: 0.9, stairWidth: 2.6, stairSteps: 2, stairRun: 0.8, eaveHeight: 2.9 }), roofParts);

  // 4. #10 Entrance glazed screen wings
  for (const w of V80_ENTRANCE_WING_SCREENS) {
    addCustomXieshanSnow(
      {
        style: "xuanshan",
        spanWidth: 3.65,
        spanDepth: 1.48,
        eaveY: 3.16,
        ridgeY: 3.92,
        feiyanLift: 0.22,
        juzheSag: 0.2,
        anchor: w.anchor,
        rotYDeg: w.rotYDeg,
      },
      roofParts,
    );
  }

  // 5. #11 Drum Tower & #12 Bell Tower
  for (const id of ["#11", "#12"] as const) {
    const rec = findV74BuildingById(id);
    addCuanshanSnow(
      {
        halfSpanX: 2.38,
        halfSpanZ: 2.38,
        eaveY: 3.32,
        ridgeOffset: 0.76,
        overhang: 0.74,
        feiyanLift: 0.28,
        juzheSag: 0.24,
        anchor: rec.anchor,
        rotYDeg: rec.rotYDeg,
      },
      roofParts,
    );
    addCuanshanSnow(
      {
        halfSpanX: 2.14,
        halfSpanZ: 2.14,
        eaveY: 5.44,
        ridgeOffset: 1.62,
        overhang: 0.8,
        feiyanLift: 0.38,
        juzheSag: 0.28,
        anchor: rec.anchor,
        rotYDeg: rec.rotYDeg,
      },
      roofParts,
    );
  }

  // 6. #18, #19 Stele Pavilions & #25, #26 Hillside Pavilions
  for (const pavId of ["#18", "#19", "#25", "#26"] as const) {
    const rec = findV74BuildingById(pavId);
    const isStele = pavId === "#18" || pavId === "#19";
    const cOff = rec.bodySize.width * 0.5 - 0.16;
    const beamY = rec.stylobate.height + 0.14 + (isStele ? 2.85 : 2.65);
    addCuanshanSnow(
      {
        halfSpanX: cOff + 0.72,
        halfSpanZ: cOff + 0.72,
        eaveY: beamY + 0.1,
        ridgeOffset: 1.62,
        overhang: 0.78,
        feiyanLift: 0.36,
        juzheSag: 0.28,
        anchor: rec.anchor,
        rotYDeg: rec.rotYDeg,
      },
      roofParts,
    );
  }

  // 7. #24 7-tier Octagonal Pagoda eaves
  {
    const rec24 = findV74BuildingById("#24");
    let curY = 3.7;
    for (let tier = 0; tier < 7; tier++) {
      const radius = 3.05 - tier * 0.25;
      const tierH = tier === 0 ? 0.45 : Math.max(1.5, 2.25 - tier * 0.13);
      const eaveY = curY + (tier === 0 ? 0 : tierH);
      const innerR = radius * 0.76;
      const outerR = radius * 1.24;
      const dropH = 0.64;
      const topY = eaveY - 0.05 + dropH;
      for (let s = 0; s < 8; s++) {
        const a0 = (s / 8) * Math.PI * 2 + Math.PI / 8;
        const a1 = ((s + 1) / 8) * Math.PI * 2 + Math.PI / 8;
        const shell = buildCurvedSnowMantle(
          (u, v, out) => {
            const rad = THREE.MathUtils.lerp(innerR, outerR, v);
            const x = THREE.MathUtils.lerp(Math.cos(a0) * rad, Math.cos(a1) * rad, u);
            const z = THREE.MathUtils.lerp(Math.sin(a0) * rad, Math.sin(a1) * rad, u);
            const cornerDist = Math.abs(u - 0.5) * 2;
            const lift = Math.pow(cornerDist, 2.2) * Math.pow(v, 1.5) * 0.24;
            const y = topY - dropH * evaluateJuzheDrop(v, 0.24) + lift;
            out.set(x, y, z);
          },
          5,
          3,
          0.026,
          0.044,
        );
        shell.translate(...rec24.anchor);
        roofParts.push(shell);
      }
      curY = eaveY + 0.52;
    }
  }

  // 8. #27 Rear Gate
  addCustomXieshanSnow(
    {
      style: "xieshan",
      spanWidth: 8.6,
      spanDepth: 3.9,
      eaveY: 3.34,
      ridgeY: 4.62,
      feiyanLift: 0.28,
      juzheSag: 0.24,
      anchor: findV74BuildingById("#27").anchor,
    },
    roofParts,
  );

  // 9. PLAT-CLOUD-01 Summit Meditation Pavilion
  addCuanshanSnow(
    {
      halfSpanX: 4.0,
      halfSpanZ: 3.2,
      eaveY: 3.73,
      ridgeOffset: 2.05,
      overhang: 0.92,
      feiyanLift: 0.42,
      juzheSag: 0.3,
      anchor: V74_CLOUD_PLATFORM.anchor,
      localOffsetZ: -4.2,
    },
    roofParts,
  );

  // 10. #28 Meditation Compound roofs (Vestibule, Public Hall, North Wing, 10 Solo Cottages)
  const medBaseY = 0.6;
  addCustomXieshanSnow(
    {
      style: "xieshan",
      spanWidth: 5.4,
      spanDepth: 6.4,
      eaveY: medBaseY + 3.32,
      ridgeY: medBaseY + 4.65,
      feiyanLift: 0.28,
      juzheSag: 0.24,
      anchor: [42.0, 0, 12.0],
    },
    roofParts,
  );
  addCustomXieshanSnow(
    {
      style: "xieshan",
      spanWidth: 14.4,
      spanDepth: 14.8,
      eaveY: medBaseY + 3.82,
      ridgeY: medBaseY + 6.15,
      feiyanLift: 0.4,
      juzheSag: 0.28,
      anchor: [63.8, 0, 12.0],
      rotYDeg: -90,
    },
    roofParts,
  );
  addCustomXieshanSnow(
    {
      style: "xuanshan",
      spanWidth: 30.2,
      spanDepth: 9.0,
      eaveY: medBaseY + 3.22,
      ridgeY: medBaseY + 4.85,
      feiyanLift: 0.3,
      juzheSag: 0.24,
      anchor: [56.0, 0, -4.25],
    },
    roofParts,
  );
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    addCustomXieshanSnow(
      {
        style: seed.roofStyle,
        spanWidth: 7.4,
        spanDepth: 7.9,
        eaveY: seed.padY + 3.04,
        ridgeY: seed.padY + 4.46,
        feiyanLift: 0.26,
        juzheSag: 0.2,
        anchor: [seed.centerXZ[0], 0, seed.centerXZ[1]],
        rotYDeg: seed.rotYDeg,
        localOffsetZ: 0.6,
      },
      roofParts,
    );
  }

  // 11. Prayer Pavilion
  addCustomXieshanSnow(
    {
      style: "xieshan",
      spanWidth: 3.35,
      spanDepth: 2.18,
      eaveY: 3.05,
      ridgeY: 4.09,
      feiyanLift: 0.22,
      juzheSag: 0.16,
      anchor: V80_PRAYER_PAVILION_ANCHOR,
      rotYDeg: THREE.MathUtils.radToDeg(V80_PRAYER_PAVILION_ROT_Y),
    },
    roofParts,
  );

  return mergeSnowParts(roofParts);
}

function buildWallAndLanternCapsGeometry(): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];

  const pushPitchedCap = (
    cx: number,
    baseY: number,
    cz: number,
    length: number,
    halfSpan: number,
    rise: number,
    alongX: boolean,
  ) => {
    const pitchAngle = Math.atan2(rise, halfSpan);
    const slopeLen = Math.hypot(halfSpan, rise) * 0.94;
    for (const side of [-1, 1] as const) {
      const g = alongX
        ? new THREE.BoxGeometry(length - 0.08, 0.045, slopeLen).toNonIndexed()
        : new THREE.BoxGeometry(slopeLen, 0.045, length - 0.08).toNonIndexed();
      if (alongX) {
        g.rotateX(-side * pitchAngle);
        g.translate(cx, baseY + rise * 0.5 + 0.055, cz + side * (halfSpan * 0.5));
      } else {
        g.rotateZ(side * pitchAngle);
        g.translate(cx + side * (halfSpan * 0.5), baseY + rise * 0.5 + 0.055, cz);
      }
      parts.push(normalizeGeo(g));
    }
  };

  // Perimeter Monastery Enclosure Wall copings
  const mainWalls: Array<{ x: number; z: number; len: number; halfSpan: number; rise: number; baseY: number; alongX: boolean }> = [
    { x: -23.59, z: 46.0, len: 26.1, halfSpan: 0.37, rise: 0.21, baseY: 2.7, alongX: true },
    { x: 23.4, z: 46.0, len: 25.72, halfSpan: 0.37, rise: 0.21, baseY: 2.7, alongX: true },
    { x: -36.8, z: 6.5, len: 79.52, halfSpan: 0.38, rise: 0.21, baseY: 2.7, alongX: false },
    { x: 36.2, z: 29.9, len: 32.72, halfSpan: 0.38, rise: 0.21, baseY: 2.7, alongX: false },
    { x: 36.2, z: -11.4, len: 43.72, halfSpan: 0.38, rise: 0.21, baseY: 2.7, alongX: false },
    { x: 36.2, z: 12.0, len: 3.84, halfSpan: 0.42, rise: 0.22, baseY: 2.74, alongX: false },
  ];
  for (const w of mainWalls) {
    pushPitchedCap(w.x, w.baseY, w.z, w.len, w.halfSpan, w.rise, w.alongX);
  }

  // #28 Meditation Compound perimeter wall copings (medBaseY = 0.6)
  const medWalls: Array<{ x: number; z: number; len: number; halfSpan: number; rise: number; baseY: number; alongX: boolean }> = [
    { x: 40.14, z: 0.64, len: 16.32, halfSpan: 0.28, rise: 0.18, baseY: 3.6, alongX: false },
    { x: 40.14, z: 17.66, len: 5.12, halfSpan: 0.28, rise: 0.18, baseY: 3.6, alongX: false },
    { x: 56.0, z: 20.36, len: 32.2, halfSpan: 0.28, rise: 0.18, baseY: 3.4, alongX: true },
    { x: 71.86, z: 6.35, len: 27.94, halfSpan: 0.28, rise: 0.18, baseY: 3.4, alongX: false },
  ];
  for (const w of medWalls) {
    pushPitchedCap(w.x, w.baseY, w.z, w.len, w.halfSpan, w.rise, w.alongX);
  }

  // Pyramid snow caps on courtyard, mountain, and entrance stone lanterns
  for (const [lx, ly, lz] of [
    ...V74_COURTYARD_LANTERN_POSITIONS,
    ...V74_MOUNTAIN_LANTERN_POSITIONS,
  ]) {
    const cap = new THREE.ConeGeometry(0.45, 0.29, 4).toNonIndexed();
    cap.rotateY(Math.PI * 0.25);
    cap.translate(lx, ly + 1.80, lz);
    parts.push(normalizeGeo(cap));
  }
  for (const [lx, ly, lz] of V80_ENTRANCE_LANTERN_POSTS) {
    const cap = new THREE.ConeGeometry(0.49, 0.31, 4).toNonIndexed();
    cap.rotateY(Math.PI * 0.25);
    cap.translate(lx, ly + 1.90, lz);
    parts.push(normalizeGeo(cap));
  }

  return mergeSnowParts(parts);
}

/**
 * 构建 V8.1.2 全寺三维实体积雪层：
 * - 四组合并几何体：庭院空地、山地坡面、全域殿阁与亭台屋脊曲面雪被、院墙脊与石灯顶雪帽
 * - 通过 Shader uniform uSnowLift 沿法线膨胀增厚与 opacity 平滑显隐，严禁缩放 group.scale.y（避免高海拔模型垂直偏移）
 */
export function buildV74SnowCover(castShadow: boolean): BuiltV74SnowCover {
  const group = new THREE.Group();
  group.name = "v81-2-snow-cover-assembly";
  group.visible = false;

  const snowUniforms = {
    uSnowLift: { value: 0.0 },
  };

  const snowMaterial = new THREE.MeshStandardMaterial({
    name: "v81_2_mat_3d_snow_mantle",
    color: 0xeef4fa,
    roughness: 0.58,
    metalness: 0.02,
    transparent: true,
    opacity: 0.0,
    depthWrite: true,
    envMapIntensity: 0.52,
  });

  snowMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uSnowLift = snowUniforms.uSnowLift;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uSnowLift;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
transformed += objectNormal * (uSnowLift * 0.085);`,
      );
  };
  snowMaterial.customProgramCacheKey = () => "v81-2-snow-mantle-v1";

  const geos: THREE.BufferGeometry[] = [];
  const addMeshPart = (geo: THREE.BufferGeometry | null, name: string, receive = true) => {
    if (!geo) return;
    geos.push(geo);
    const m = new THREE.Mesh(geo, snowMaterial);
    m.name = name;
    m.castShadow = castShadow && name === "v81-2-snow-roof-mantles";
    m.receiveShadow = receive;
    group.add(m);
  };

  addMeshPart(buildCourtyardBlanketsGeometry(), "v81-2-snow-courtyard-blankets");
  addMeshPart(buildTerrainSlopesGeometry(), "v81-2-snow-terrain-slopes");
  addMeshPart(buildRoofMantlesGeometry(), "v81-2-snow-roof-mantles");
  addMeshPart(buildWallAndLanternCapsGeometry(), "v81-2-snow-wall-and-lantern-caps");

  let lastAppliedDepth = -1;
  const setSnowDepth = (snowDepth: number) => {
    const d = Math.max(0, Math.min(1, snowDepth));
    if (Math.abs(d - lastAppliedDepth) < 0.004) return;
    lastAppliedDepth = d;
    group.visible = d > 0.03;
    snowUniforms.uSnowLift.value = smoothstep(0.04, 1.0, d);
    snowMaterial.opacity = smoothstep(0.03, 0.35, d);
  };

  return {
    group,
    setSnowDepth,
    dispose: () => {
      for (const g of geos) g.dispose();
      snowMaterial.dispose();
    },
  };
}
