import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  evaluateFeiyanLift,
  evaluateJuzheDrop,
} from "@/aiTempleLab/architecture/templeArchitectureRules";
import type { TempleBuildingSpec } from "@/aiTempleLab/architecture/templeArchitectureTypes";
import {
  createQuecheGeometry,
  makeOrientedBox,
  prepareArchitecturalGeometry,
} from "@/aiTempleLab/architecture/templeStructuralParts";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";

type SlopeSampler = (u: number, v: number, out: THREE.Vector3) => void;

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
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
  });
  const merged = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!merged) throw new Error("v74RoofEnhancer mergeSafe failed");
  return merged;
}

function buildCurvedTube(
  pts: THREE.Vector3[],
  radius: number,
  radialSegs = 6,
  tubularSegs = Math.max(4, pts.length * 2),
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  return g.index ? g.toNonIndexed() : g;
}

function buildCurvedRoofShell(
  sample: SlopeSampler,
  segU: number,
  segV: number,
  thickness: number,
  tileScale: number,
  invertFacing = false,
): { topGeo: THREE.BufferGeometry; soffitGeo: THREE.BufferGeometry } {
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
    const v = r / segV;
    for (let c = 0; c < cols; c++) {
      const u = c / segU;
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

      topPos[idx * 3] = p.x;
      topPos[idx * 3 + 1] = p.y;
      topPos[idx * 3 + 2] = p.z;
      topUv[idx * 2] = u * tileScale;
      topUv[idx * 2 + 1] = v * tileScale;

      botPos[idx * 3] = p.x - nrm.x * thickness;
      botPos[idx * 3 + 1] = p.y - nrm.y * thickness;
      botPos[idx * 3 + 2] = p.z - nrm.z * thickness;
      botUv[idx * 2] = u * tileScale;
      botUv[idx * 2 + 1] = v * tileScale;
    }
  }

  const topIdx: number[] = [];
  const botIdx: number[] = [];
  for (let r = 0; r < segV; r++) {
    for (let c = 0; c < segU; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      if (invertFacing) {
        topIdx.push(a, b, d, b, e, d);
        botIdx.push(a, d, b, b, d, e);
      } else {
        topIdx.push(a, d, b, b, d, e);
        botIdx.push(a, b, d, b, e, d);
      }
    }
  }

  const topIndexed = new THREE.BufferGeometry();
  topIndexed.setAttribute("position", new THREE.BufferAttribute(topPos, 3));
  topIndexed.setAttribute("uv", new THREE.BufferAttribute(topUv, 2));
  topIndexed.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(topUv), 2));
  topIndexed.setIndex(topIdx);
  topIndexed.computeVertexNormals();
  const topGeo = topIndexed.toNonIndexed();
  topIndexed.dispose();

  const botIndexed = new THREE.BufferGeometry();
  botIndexed.setAttribute("position", new THREE.BufferAttribute(botPos, 3));
  botIndexed.setAttribute("uv", new THREE.BufferAttribute(botUv, 2));
  botIndexed.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(botUv), 2));
  botIndexed.setIndex(botIdx);
  botIndexed.computeVertexNormals();
  const soffitGeo = botIndexed.toNonIndexed();
  botIndexed.dispose();

  return { topGeo, soffitGeo };
}

function addSlopeRibsAndRafters(
  sample: SlopeSampler,
  approxWidth: number,
  pitchMeters: number,
  vStart: number,
  vEnd: number,
  includeRafters: boolean,
  ribGeos: THREE.BufferGeometry[],
  capGeos: THREE.BufferGeometry[],
  rafterGeos: THREE.BufferGeometry[],
) {
  const numRows = Math.max(4, Math.min(28, Math.round(approxWidth / Math.max(0.28, pitchMeters))));
  const tmpU0 = new THREE.Vector3();
  const tmpU1 = new THREE.Vector3();
  const tmpV0 = new THREE.Vector3();
  const tmpV1 = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const p = new THREE.Vector3();

  const evalNormal = (u: number, v: number) => {
    sample(Math.min(1, u + 0.01), v, tmpU1);
    sample(Math.max(0, u - 0.01), v, tmpU0);
    tmpU1.sub(tmpU0);
    sample(u, Math.min(1, v + 0.01), tmpV1);
    sample(u, Math.max(0, v - 0.01), tmpV0);
    tmpV1.sub(tmpV0);
    nrm.crossVectors(tmpV1, tmpU1);
    if (nrm.y < 0) nrm.negate();
    if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0);
    return nrm.normalize().clone();
  };

  for (let i = 1; i < numRows; i++) {
    const u = i / numRows;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 5; s++) {
      const v = THREE.MathUtils.lerp(vStart, vEnd, s / 5);
      sample(u, v, p);
      const normal = evalNormal(u, v);
      pts.push(p.clone().addScaledVector(normal, 0.026));
    }
    ribGeos.push(buildCurvedTube(pts, 0.032, 4, 5));

    // Neat circular eave-end tile cap (Wadang) flush at eave edge
    if (vEnd > 0.92) {
      const endPt = pts[pts.length - 1];
      const prevPt = pts[pts.length - 2];
      const dir = endPt.clone().sub(prevPt).normalize();
      const cap = new THREE.CylinderGeometry(0.04, 0.04, 0.036, 6).toNonIndexed();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      cap.applyQuaternion(q);
      cap.translate(endPt.x, endPt.y, endPt.z);
      capGeos.push(cap);
    }
  }

  // Clean aligned timber rafters strictly tucked beneath the wangban soffit
  if (includeRafters) {
    const rafterCount = Math.max(4, Math.min(24, Math.round(approxWidth / Math.max(0.32, pitchMeters * 1.15))));
    for (let i = 1; i < rafterCount; i++) {
      const u = i / rafterCount;
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      sample(u, 0.72, p0);
      sample(u, 0.975, p1);
      const n0 = evalNormal(u, 0.72);
      const n1 = evalNormal(u, 0.975);
      p0.addScaledVector(n0, -0.095);
      p1.addScaledVector(n1, -0.095);
      const dir = p1.clone().sub(p0);
      const len = dir.length();
      if (len > 0.15) {
        const rafter = new THREE.BoxGeometry(0.056, 0.056, len).toNonIndexed();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
        rafter.applyQuaternion(q);
        const mid = p0.add(p1).multiplyScalar(0.5);
        rafter.translate(mid.x, mid.y, mid.z);
        rafterGeos.push(rafter);
      }
    }
  }
}

function createChiwenFinial(scale: number, flipX: boolean): THREE.BufferGeometry {
  const s = scale;
  const parts: THREE.BufferGeometry[] = [
    new THREE.BoxGeometry(0.24 * s, 0.34 * s, 0.16 * s).toNonIndexed().translate(0, 0.15 * s, 0),
    new THREE.BoxGeometry(0.18 * s, 0.24 * s, 0.13 * s).toNonIndexed().rotateZ(flipX ? 0.32 : -0.32).translate((flipX ? 0.12 : -0.12) * s, 0.36 * s, 0),
    new THREE.ConeGeometry(0.08 * s, 0.22 * s, 6).toNonIndexed().rotateZ(flipX ? 0.45 : -0.45).translate((flipX ? 0.2 : -0.2) * s, 0.52 * s, 0),
  ];
  return mergeSafe(parts);
}

function createBaodingFinial(scale: number): THREE.BufferGeometry {
  const s = scale;
  return mergeSafe([
    new THREE.CylinderGeometry(0.2 * s, 0.28 * s, 0.14 * s, 10).toNonIndexed().translate(0, 0.07 * s, 0),
    new THREE.CylinderGeometry(0.13 * s, 0.18 * s, 0.18 * s, 10).toNonIndexed().translate(0, 0.22 * s, 0),
    new THREE.SphereGeometry(0.16 * s, 10, 8).toNonIndexed().translate(0, 0.42 * s, 0),
    new THREE.ConeGeometry(0.08 * s, 0.32 * s, 8).toNonIndexed().translate(0, 0.68 * s, 0),
  ]);
}

function createCornerWindBell(x: number, y: number, z: number): THREE.BufferGeometry {
  return mergeSafe([
    new THREE.CylinderGeometry(0.009, 0.009, 0.12, 6).toNonIndexed().translate(x, y - 0.07, z),
    new THREE.CylinderGeometry(0.032, 0.056, 0.11, 10).toNonIndexed().translate(x, y - 0.18, z),
    new THREE.ConeGeometry(0.018, 0.08, 6).toNonIndexed().rotateX(Math.PI).translate(x, y - 0.26, z),
  ]);
}

/**
 * 在内存中清洗 V7.2 / V7.3 / V7.4 参数化屋顶的混乱吊挂椽/滴水尖刺 LOD 节点，
 * 保留原始优雅的曲面灰瓦屋壳、望板与脊饰，并重铺对齐顶面的曲率筒瓦楞、贴合望板底面的对齐木椽及四角铜风铃。
 */
export function enhanceV74GroupRoof(
  rootGroup: THREE.Group,
  lodNodes: THREE.LOD[],
  spec: TempleBuildingSpec,
  materials: V74MaterialPool,
  castShadow: boolean,
  disposables: THREE.BufferGeometry[],
): void {
  // 1. Remove and dispose chaotic *-tiles-lod from memory (zero edits to frozen source files)
  const targetLodName = `${spec.id}-tiles-lod`;
  const toRemove: THREE.LOD[] = [];
  rootGroup.traverse((obj) => {
    if (obj instanceof THREE.LOD && obj.name === targetLodName) {
      toRemove.push(obj);
    }
  });
  for (const lod of toRemove) {
    lod.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.InstancedMesh) {
        child.geometry.dispose();
      }
    });
    lod.parent?.remove(lod);
    const idx = lodNodes.indexOf(lod);
    if (idx !== -1) lodNodes.splice(idx, 1);
  }

  // 2. Recompute exact roof surface mathematics matching templeRoofGenerator.ts
  const baseY = spec.stylobateHeight;
  const eaveY = baseY + spec.eaveHeight + (spec.dougong.enabled ? spec.dougong.tierHeight : 0.14);
  const ridgeY = baseY + spec.ridgeHeight;
  const porchZ = spec.porchDepth ?? 0;
  const zMid = porchZ * 0.5;
  const Rx = spec.spanWidth * 0.5 + spec.eaveOverhang;
  const Rz = (spec.spanDepth + porchZ) * 0.5 + spec.eaveOverhang;
  const juzheSag = spec.juzheSag;
  const feiyanLift = spec.feiyanLift;

  const ribGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];
  const bellGeos: THREE.BufferGeometry[] = [];

  // Double eave lower apron slopes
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
        const y = evalLowY(t, Math.abs(x) / lowRx, THREE.MathUtils.lerp(0.45, 1, t));
        out.set(x, y, z);
      };
      addSlopeRibsAndRafters(sampleFB, lowRx * 2, spec.tilePitchMeters, 0.05, 0.99, true, ribGeos, capGeos, rafterGeos);

      for (const xSign of [-1, 1] as const) {
        const cornerY = evalLowY(1, 1, 1);
        bellGeos.push(createCornerWindBell(xSign * (lowRx - 0.08), cornerY - 0.06, zMid + zSign * (lowRz - 0.08)));
      }
    }
    for (const xSign of [-1, 1] as const) {
      const sampleSide: SlopeSampler = (u, t, out) => {
        const hz = THREE.MathUtils.lerp(inRz, lowRz, t);
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(inRx, lowRx, t);
        const y = evalLowY(t, THREE.MathUtils.lerp(0.45, 1, t), Math.abs(z - zMid) / lowRz);
        out.set(x, y, z);
      };
      addSlopeRibsAndRafters(sampleSide, lowRz * 2, spec.tilePitchMeters, 0.05, 0.99, true, ribGeos, capGeos, rafterGeos);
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
      addSlopeRibsAndRafters(sampler, gableOverhang * 2, spec.tilePitchMeters, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);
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
      addSlopeRibsAndRafters(sampler, uRx * 2, spec.tilePitchMeters, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);
      for (const xSign of [-1, 1] as const) {
        bellGeos.push(createCornerWindBell(xSign * (uRx - 0.08), evalUpperY(1, 1, 1) - 0.06, zMid + zSign * (uRz - 0.08)));
      }
    }
    for (const xSign of [-1, 1] as const) {
      const samplerSide: SlopeSampler = (u, v, out) => {
        const hz = v * uRz;
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(ridgeHalfX, uRx, v);
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, Math.abs(z - zMid) / uRz), z);
      };
      addSlopeRibsAndRafters(samplerSide, uRz * 2, spec.tilePitchMeters, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);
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
      addSlopeRibsAndRafters(upperSampler, gableHalfX * 2, spec.tilePitchMeters, 0.04, 0.98, false, ribGeos, capGeos, rafterGeos);

      const lowerSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hx = THREE.MathUtils.lerp(gableHalfX, uRx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * v * uRz;
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, v), z);
      };
      addSlopeRibsAndRafters(lowerSampler, uRx * 2, spec.tilePitchMeters, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);

      for (const xSign of [-1, 1] as const) {
        bellGeos.push(createCornerWindBell(xSign * (uRx - 0.08), evalUpperY(1, 1, 1) - 0.06, zMid + zSign * (uRz - 0.08)));
      }
    }
    for (const xSign of [-1, 1] as const) {
      const sideSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hz = v * uRz;
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(gableHalfX, uRx, t);
        out.set(x, evalUpperY(v, Math.abs(x) / uRx, Math.abs(z - zMid) / uRz), z);
      };
      addSlopeRibsAndRafters(sideSampler, uRz * 2, spec.tilePitchMeters, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);
    }
  }

  const roofHost = rootGroup.getObjectByName(`${spec.id}-curved-roof`) ?? rootGroup;

  if (ribGeos.length > 0) {
    const geo = mergeSafe(ribGeos);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, materials.base.roofTileGrey);
    m.name = `${spec.id}-v74-clean-tongwa-ribs`;
    m.castShadow = false;
    m.receiveShadow = true;
    roofHost.add(m);
  }
  if (capGeos.length > 0) {
    const geo = mergeSafe(capGeos);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, materials.base.ridgeTrim);
    m.name = `${spec.id}-v74-clean-wadang-caps`;
    m.castShadow = false;
    m.receiveShadow = true;
    roofHost.add(m);
  }
  if (rafterGeos.length > 0) {
    const geo = mergeSafe(rafterGeos);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, materials.base.timberDark);
    m.name = `${spec.id}-v74-aligned-eave-rafters`;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    roofHost.add(m);
  }
  if (bellGeos.length > 0) {
    const geo = mergeSafe(bellGeos);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, materials.base.gildedGold);
    m.name = `${spec.id}-v74-corner-wind-bells`;
    m.castShadow = false;
    roofHost.add(m);
  }
}

export type CurvedRoofPack = {
  tileGeo: THREE.BufferGeometry;
  soffitGeo: THREE.BufferGeometry;
  ridgeGeo: THREE.BufferGeometry;
  goldGeo: THREE.BufferGeometry;
  gableGeo?: THREE.BufferGeometry;
};

/**
 * 构建真实双曲反宇飞檐四角攒尖亭顶（取代 ConeGeometry(4) 粗糙三角锥占位，用于钟鼓楼、碑亭、山亭与云海静修亭）
 */
export function createCurvedCuanshanRoof(
  halfSpanX: number,
  halfSpanZ: number,
  eaveY: number,
  ridgeHeightOffset: number,
  overhang: number,
  feiyanLift = 0.34,
  juzheSag = 0.28,
): CurvedRoofPack {
  const rx = halfSpanX + overhang;
  const rz = halfSpanZ + overhang;
  const ridgeY = eaveY + ridgeHeightOffset;

  const evalY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    ridgeY - (ridgeY - eaveY) * evaluateJuzheDrop(v, juzheSag) + evaluateFeiyanLift(xAbsNorm, zAbsNorm, feiyanLift);

  const tileGeos: THREE.BufferGeometry[] = [];
  const soffitGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const ribGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  for (const zSign of [-1, 1] as const) {
    const samplerZ: SlopeSampler = (u, v, out) => {
      const hx = v * rx;
      const x = THREE.MathUtils.lerp(-hx, hx, u);
      const z = zSign * v * rz;
      out.set(x, evalY(v, Math.abs(x) / rx, v), z);
    };
    const sh = buildCurvedRoofShell(samplerZ, 10, 7, 0.075, 2.8, zSign < 0);
    tileGeos.push(sh.topGeo);
    soffitGeos.push(sh.soffitGeo);
    addSlopeRibsAndRafters(samplerZ, rx * 2, 0.32, 0.08, 0.985, true, ribGeos, capGeos, rafterGeos);

    for (const xSign of [-1, 1] as const) {
      const hipPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 6; k++) {
        const pt = new THREE.Vector3();
        samplerZ(xSign > 0 ? 1 : 0, k / 6, pt);
        pt.y += 0.048;
        hipPts.push(pt);
      }
      ridgeGeos.push(buildCurvedTube(hipPts, 0.064, 6));
      goldGeos.push(createCornerWindBell(xSign * (rx - 0.06), evalY(1, 1, 1) - 0.06, zSign * (rz - 0.06)));
    }
  }

  for (const xSign of [-1, 1] as const) {
    const samplerX: SlopeSampler = (u, v, out) => {
      const hz = v * rz;
      const z = THREE.MathUtils.lerp(-hz, hz, u);
      const x = xSign * v * rx;
      out.set(x, evalY(v, v, Math.abs(z) / rz), z);
    };
    const sh = buildCurvedRoofShell(samplerX, 10, 7, 0.075, 2.8, xSign > 0);
    tileGeos.push(sh.topGeo);
    soffitGeos.push(sh.soffitGeo);
    addSlopeRibsAndRafters(samplerX, rz * 2, 0.32, 0.08, 0.985, true, ribGeos, capGeos, rafterGeos);
  }

  const finial = createBaodingFinial(0.95);
  finial.translate(0, ridgeY - 0.03, 0);
  goldGeos.push(finial);

  return {
    tileGeo: mergeSafe([...tileGeos, ...ribGeos]),
    soffitGeo: mergeSafe([...soffitGeos, ...rafterGeos]),
    ridgeGeo: mergeSafe([...ridgeGeos, ...capGeos]),
    goldGeo: mergeSafe(goldGeos),
  };
}

function buildFilteredGeometryByTriangles(
  src: THREE.BufferGeometry,
  keepTriangle: (
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
  ) => boolean,
  transformVertex?: (
    v: THREE.Vector3,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
  ) => void,
): THREE.BufferGeometry {
  const nonIdx = src.index ? src.toNonIndexed() : src.clone();
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  const nrm = nonIdx.attributes.normal as THREE.BufferAttribute;
  const uv = nonIdx.attributes.uv as THREE.BufferAttribute | undefined;
  const uv1 = nonIdx.attributes.uv1 as THREE.BufferAttribute | undefined;
  const col = nonIdx.attributes.color as THREE.BufferAttribute | undefined;

  const outPos: number[] = [];
  const outNrm: number[] = [];
  const outUv: number[] = [];
  const outUv1: number[] = [];
  const outCol: number[] = [];
  const tmp = new THREE.Vector3();

  for (let i = 0; i + 2 < pos.count; i += 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k);
      const y = pos.getY(i + k);
      const z = pos.getZ(i + k);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }

    if (!keepTriangle(minX, maxX, minY, maxY, minZ, maxZ)) {
      continue;
    }

    for (let k = 0; k < 3; k++) {
      tmp.set(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
      if (transformVertex) {
        transformVertex(tmp, minX, maxX, minY, maxY, minZ, maxZ);
      }
      outPos.push(tmp.x, tmp.y, tmp.z);
      outNrm.push(nrm.getX(i + k), nrm.getY(i + k), nrm.getZ(i + k));
      if (uv) {
        outUv.push(uv.getX(i + k), uv.getY(i + k));
      } else {
        outUv.push(0, 0);
      }
      if (uv1) {
        outUv1.push(uv1.getX(i + k), uv1.getY(i + k));
      } else if (uv) {
        outUv1.push(uv.getX(i + k), uv.getY(i + k));
      } else {
        outUv1.push(0, 0);
      }
      if (col) {
        outCol.push(col.getX(i + k), col.getY(i + k), col.getZ(i + k));
      } else {
        outCol.push(0.95, 0.95, 0.95);
      }
    }
  }

  if (nonIdx !== src) nonIdx.dispose();

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(outNrm, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(outUv, 2));
  out.setAttribute("uv1", new THREE.Float32BufferAttribute(outUv1, 2));
  out.setAttribute("color", new THREE.Float32BufferAttribute(outCol, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function mergeSafeWithColor(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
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
    if (!c.attributes.color) {
      const col = new Float32Array(count * 3);
      col.fill(0.94);
      c.setAttribute("color", new THREE.BufferAttribute(col, 3));
    }
    for (const k of Object.keys(c.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv" && k !== "uv1" && k !== "color") {
        c.deleteAttribute(k);
      }
    }
    return c;
  });
  const merged = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!merged) throw new Error("v74RoofEnhancer mergeSafeWithColor failed");
  return merged;
}

/**
 * 在内存中清洗参数化大殿（含 V7.2/V7.3 冻结 #03、#04 及 V7.4 #01/#02/#05-#08/#13-#17/#20-#23）的
 * 额枋横梁、平板枋、雀替与墙顶交接重影与共面重叠（零修改冻结源码）：
 * 1. 粉墙与门额顶皮收齐至额枋底皮内 5mm（eaveY - 0.295），杜绝墙体与门额从横梁前后侧面穿出产生细线重影；
 * 2. 清除重复的 outerGable 山墙内嵌红梁及梁角重叠端头，所有外圈红漆额枋统一齐平底高（eaveY - 0.30）、加宽至 0.31m 包裹墙顶并互不穿插；
 * 3. 平板枋底皮抬高至 eaveY + 0.001 与红梁顶面贴合无穿插，四角正交端面截齐无共面闪烁；
 * 4. 雕花雀替下移至齐平额枋底面（eaveY - 0.315），消除雀替斜边嵌入横梁下沿造成的细密虚线伪影。
 */
export function sanitizeV74TimberAndWallJoints(
  rootGroup: THREE.Group,
  spec: TempleBuildingSpec,
  disposables: THREE.BufferGeometry[],
): void {
  const baseY = spec.stylobateHeight;
  const eaveY = baseY + spec.eaveHeight;
  const halfW = spec.spanWidth * 0.5;
  const halfD = spec.spanDepth * 0.5;
  const porchZ = spec.porchDepth ?? 0;
  const frontZ = halfD + porchZ;
  const wallT = spec.wallThickness ?? 0.36;
  const beamH = 0.3;
  const isShanmen = spec.role === "shanmen";
  const beamWThick = isShanmen ? 0.23 : 0.285;
  const frontBeamWThick = isShanmen ? 0.23 : porchZ > 0.1 ? 0.26 : 0.285;
  const beamBottom = eaveY - beamH;
  const beamCenterY = eaveY - beamH * 0.5;

  // 1. Clean wall plaster & brick wainscot corner coplanarity + clamp wall top cleanly below beam soffit
  const plasterMesh = rootGroup.getObjectByName(`${spec.id}-plaster-walls`) as THREE.Mesh | undefined;
  if (plasterMesh && plasterMesh.geometry) {
    const wallTopMax = isShanmen ? eaveY - 0.165 : beamBottom - 0.001;
    const zLimitSideWall = Math.max(0.2, halfD - wallT * 0.49);
    const cleanedPlaster = buildFilteredGeometryByTriangles(
      plasterMesh.geometry,
      () => true,
      (v, minX, maxX, _minY, _maxY, minZ, maxZ) => {
        if (isShanmen) {
          // Wing walls at X=±halfW stop cleanly under side tie beams; central spine at Z=0 stops below door lintel top
          if (Math.abs(minX) > halfW - 0.45 && Math.abs(maxX) > halfW - 0.45) {
            if (v.y > beamBottom - 0.001) v.y = beamBottom - 0.001;
          } else {
            if (v.y > wallTopMax) v.y = wallTopMax;
            if (Math.abs(minZ) < 0.2 && Math.abs(maxZ) < 0.2) {
              v.z = THREE.MathUtils.clamp(v.z, -0.13, 0.13);
            }
          }
        } else {
          if (v.y > wallTopMax) v.y = wallTopMax;
          // Butt N-S side wall plaster cleanly against E-W wall inner faces to prevent corner coplanarity
          const boxSpanX = maxX - minX;
          const boxSpanZ = maxZ - minZ;
          if (boxSpanX < wallT + 0.05 && boxSpanZ > wallT + 0.1) {
            v.z = THREE.MathUtils.clamp(v.z, -zLimitSideWall, zLimitSideWall);
          }
        }
      },
    );
    plasterMesh.geometry.dispose();
    plasterMesh.geometry = cleanedPlaster;
    disposables.push(cleanedPlaster);
  }

  const brickMesh = rootGroup.getObjectByName(`${spec.id}-brick-wainscot`) as THREE.Mesh | undefined;
  if (brickMesh && brickMesh.geometry && !isShanmen) {
    const zLimitSideBrick = Math.max(0.2, halfD - wallT * 0.505);
    const cleanedBrick = buildFilteredGeometryByTriangles(
      brickMesh.geometry,
      () => true,
      (v, minX, maxX, _minY, _maxY, minZ, maxZ) => {
        const boxSpanX = maxX - minX;
        const boxSpanZ = maxZ - minZ;
        if (boxSpanX < wallT + 0.05 && boxSpanZ > wallT + 0.1) {
          v.z = THREE.MathUtils.clamp(v.z, -zLimitSideBrick, zLimitSideBrick);
        }
      },
    );
    brickMesh.geometry.dispose();
    brickMesh.geometry = cleanedBrick;
    disposables.push(cleanedBrick);
  }

  // 2. Clean crimson beams & Queche brackets (keep doorway jambs/lintels/leaves intact, replace upper beams & Queche)
  const crimsonMesh = rootGroup.getObjectByName(`${spec.id}-timber-crimson`) as THREE.Mesh | undefined;
  if (crimsonMesh && crimsonMesh.geometry && spec.role !== "pavilion") {
    const maxDoorTop = spec.doorways.reduce(
      (acc, d) => Math.max(acc, baseY + d.clearHeight),
      baseY,
    );

    const keptDoorGeos = buildFilteredGeometryByTriangles(
      crimsonMesh.geometry,
      (minX, maxX, minY, maxY, minZ, maxZ) => {
        if (isShanmen) {
          // Keep central doorway jambs, inward-folded leaves, & upper lintel strictly; strip beams & Queche
          const isLeafOrJamb =
            maxY <= baseY + 2.89 &&
            minX >= -1.75 &&
            maxX <= 1.75 &&
            minZ >= -1.24 &&
            maxZ <= 0.32;
          const isDoorHeader =
            maxY <= baseY + 3.06 &&
            minX >= -1.68 &&
            maxX <= 1.68 &&
            minZ >= -0.25 &&
            maxZ <= 0.25;
          return isLeafOrJamb || isDoorHeader;
        }
        // Any Queche bracket at frontZ or beam above doorway top is stripped & cleanly rebuilt
        const isFrontQuecheBand =
          Math.abs((minZ + maxZ) * 0.5 - frontZ) < 0.14 &&
          minY >= eaveY - 0.58 &&
          (porchZ > 0.08 || maxY > maxDoorTop + 0.005);
        if (isFrontQuecheBand) return false;
        if (maxY > Math.max(eaveY - 0.34, maxDoorTop + 0.005) && minY >= eaveY - 0.36) {
          return false;
        }
        return true;
      },
    );

    const rebuiltCrimson: THREE.BufferGeometry[] = [];
    if (keptDoorGeos.attributes.position.count > 0) {
      rebuiltCrimson.push(keptDoorGeos);
    } else {
      keptDoorGeos.dispose();
    }

    const ewSpan = spec.spanWidth + beamWThick;
    // Front & Rear E-W tie beams
    rebuiltCrimson.push(
      makeOrientedBox(ewSpan, beamH, frontBeamWThick, 0, beamCenterY, frontZ, "alongX", 0, 0, 0, 1.4, 0.95),
      makeOrientedBox(ewSpan, beamH, beamWThick, 0, beamCenterY, -halfD, "alongX", 0, 0, 0, 1.4, 0.92),
    );

    // Inner front wall eaves lintel beam (strictly bounded between side beams)
    const innerSpanX = Math.max(0.4, spec.spanWidth - beamWThick - 0.01);
    if (porchZ > 0.1) {
      rebuiltCrimson.push(
        makeOrientedBox(innerSpanX, beamH, beamWThick, 0, beamCenterY, halfD, "alongX", 0, 0, 0, 1.4, 0.94),
      );
    }

    // Side N-S tie beams (strictly trimmed between front & rear E-W tie beams -> zero corner overlap)
    const nsStartZ = -halfD + beamWThick * 0.5 + 0.005;
    const nsEndZ = frontZ - frontBeamWThick * 0.5 - 0.005;
    const nsLen = Math.max(0.3, nsEndZ - nsStartZ);
    const nsCenterZ = (nsStartZ + nsEndZ) * 0.5;
    for (const sx of [-halfW, halfW]) {
      rebuiltCrimson.push(
        makeOrientedBox(beamWThick, beamH, nsLen, sx, beamCenterY, nsCenterZ, "alongZ", 0, 0, 0, 1.4, 0.93),
      );
    }

    // Interior crossbeams (skip outer gable duplicate, trim height to 0.25m above beamBottom so zero underside bleed!)
    if (spec.interior.exposedTrusses && spec.bayWidths.length > 0) {
      const bayBoundaryXs: number[] = [];
      let accX = -halfW;
      bayBoundaryXs.push(accX);
      for (const bw of spec.bayWidths) {
        accX += bw;
        bayBoundaryXs.push(accX);
      }
      const crossH = 0.24;
      const crossY = eaveY - crossH * 0.5;
      for (let bi = 1; bi < bayBoundaryXs.length - 1; bi++) {
        const tx = bayBoundaryXs[bi];
        if (isShanmen) {
          // Avoid clipping Shanmen Z=0 central doorway frame
          for (const zDir of [-1, 1] as const) {
            const seg0 = zDir < 0 ? nsStartZ : 0.25;
            const seg1 = zDir < 0 ? -0.25 : nsEndZ;
            const segLen = seg1 - seg0;
            if (segLen > 0.15) {
              rebuiltCrimson.push(
                makeOrientedBox(0.2, crossH, segLen, tx, crossY, (seg0 + seg1) * 0.5, "alongZ", 0, 0, 0, 1.4, 0.9),
              );
            }
          }
        } else if (porchZ > 0.1) {
          const rearSpanEnd = halfD - beamWThick * 0.5 - 0.005;
          const rearLen = rearSpanEnd - nsStartZ;
          if (rearLen > 0.2) {
            rebuiltCrimson.push(
              makeOrientedBox(0.2, crossH, rearLen, tx, crossY, (nsStartZ + rearSpanEnd) * 0.5, "alongZ", 0, 0, 0, 1.4, 0.9),
            );
          }
          const porchStart = halfD + beamWThick * 0.5 + 0.005;
          const porchLen = nsEndZ - porchStart;
          if (porchLen > 0.2) {
            rebuiltCrimson.push(
              makeOrientedBox(0.2, crossH, porchLen, tx, crossY, (porchStart + nsEndZ) * 0.5, "alongZ", 0, 0, 0, 1.4, 0.9),
            );
          }
        } else {
          rebuiltCrimson.push(
            makeOrientedBox(0.2, crossH, nsLen, tx, crossY, nsCenterZ, "alongZ", 0, 0, 0, 1.4, 0.9),
          );
        }
      }

      if (spec.role === "main-hall" || spec.role === "guanyin-hall") {
        rebuiltCrimson.push(
          makeOrientedBox(innerSpanX, 0.2, 0.18, 0, eaveY - 0.18, 0, "alongX", 0, 0, 0, 1.3, 0.88),
        );
      }
    }

    // Rebuild Queche carved brackets strictly flush below beamBottom (top bevel sits at eaveY - 0.30, zero overlap!)
    const quecheProto = createQuecheGeometry(0.44, 0.25, 0.13);
    const frontCols: number[] =
      spec.role === "main-hall"
        ? [-halfW, -2.5, 2.5, halfW]
        : (() => {
            const xs = [-halfW];
            let acc = -halfW;
            for (const bw of spec.bayWidths) {
              acc += bw;
              xs.push(Number(acc.toFixed(4)));
            }
            return xs;
          })();
    const quecheY = beamBottom - 0.015;
    for (const cx of frontCols) {
      if (cx < halfW - 0.1) {
        const qR = quecheProto.clone();
        qR.translate(cx + spec.columnRadiusBase * 0.72, quecheY, frontZ);
        rebuiltCrimson.push(qR);
      }
      if (cx > -halfW + 0.1) {
        const qL = quecheProto.clone();
        qL.rotateY(Math.PI);
        qL.translate(cx - spec.columnRadiusBase * 0.72, quecheY, frontZ);
        rebuiltCrimson.push(qL);
      }
    }
    quecheProto.dispose();

    const mergedCrimson = mergeSafeWithColor(rebuiltCrimson);
    crimsonMesh.geometry.dispose();
    crimsonMesh.geometry = mergedCrimson;
    disposables.push(mergedCrimson);
  }

  // Precompute exact roof surface evaluator matching templeRoofGenerator.ts (upper roof + doubleEave lower apron)
  const roofBaseY = spec.stylobateHeight;
  const zMid = porchZ * 0.5;
  const upperInset = spec.doubleEave ? spec.doubleEave.waistInset * 0.45 : 0;
  const uRx = Math.max(0.85, halfW + spec.eaveOverhang - upperInset);
  const uRz = Math.max(0.85, (spec.spanDepth + porchZ) * 0.5 + spec.eaveOverhang - upperInset);
  const upperEaveY = roofBaseY + spec.eaveHeight + (spec.dougong.enabled ? spec.dougong.tierHeight : 0.14);
  const upperRidgeY = roofBaseY + spec.ridgeHeight;
  const gableHalfXieshan = Math.max(0.6, uRx - uRz * 0.44);

  const evalUpperY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    upperRidgeY -
    (upperRidgeY - upperEaveY) * evaluateJuzheDrop(v, spec.juzheSag) +
    evaluateFeiyanLift(xAbsNorm, zAbsNorm, spec.feiyanLift);

  const evalUpperRoofTopAt = (lx: number, lz: number): number => {
    const ax = Math.abs(lx);
    const az = Math.abs(lz - zMid);
    const vZ = clamp01Num(az / Math.max(0.5, uRz));
    if (spec.roofStyle === "xuanshan" || spec.roofStyle === "yingshan") {
      const gableOverhang = spec.roofStyle === "xuanshan" ? uRx : halfW + 0.14;
      return evalUpperY(vZ, clamp01Num(ax / Math.max(0.5, gableOverhang)), vZ);
    }
    if (spec.roofStyle === "xieshan") {
      const splitV = 0.54;
      if (ax <= gableHalfXieshan) {
        return evalUpperY(vZ, clamp01Num(ax / uRx), vZ);
      }
      const tSide = clamp01Num((ax - gableHalfXieshan) / Math.max(0.25, uRx - gableHalfXieshan));
      const vSide = THREE.MathUtils.lerp(splitV, 1, tSide);
      if (vZ > vSide) {
        return evalUpperY(vZ, clamp01Num(ax / uRx), vZ);
      }
      return evalUpperY(vSide, clamp01Num(ax / uRx), vZ);
    }
    if (spec.roofStyle === "wudian") {
      const ridgeHalfX = Math.max(0.4, uRx - uRz * 0.88);
      const tSide = ax <= ridgeHalfX ? 0 : clamp01Num((ax - ridgeHalfX) / Math.max(0.25, uRx - ridgeHalfX));
      const vEff = Math.max(vZ, tSide);
      return evalUpperY(vEff, clamp01Num(ax / uRx), vZ);
    }
    const vX = clamp01Num(ax / Math.max(0.5, uRx));
    return evalUpperY(Math.max(vX, vZ), vX, vZ);
  };

  const evalWallRoofTopAt = (lx: number, lz: number): number => {
    if (spec.doubleEave) {
      const de = spec.doubleEave;
      const lowEaveY =
        roofBaseY + de.lowerEaveHeight + (spec.dougong.enabled ? spec.dougong.tierHeight * 0.85 : 0.12);
      const waistTopY = lowEaveY + de.lowerDropHeight;
      const lowRx = halfW + de.lowerOverhang;
      const lowRz = (spec.spanDepth + porchZ) * 0.5 + de.lowerOverhang;
      const inRx = Math.max(0.6, halfW - de.waistInset);
      const inRz = Math.max(0.6, (spec.spanDepth + porchZ) * 0.5 - de.waistInset);
      const ax = Math.abs(lx);
      const az = Math.abs(lz - zMid);
      if (ax < inRx && az < inRz) {
        return evalUpperRoofTopAt(lx, lz);
      }
      const tFB = clamp01Num((az - inRz) / Math.max(0.2, lowRz - inRz));
      const tSide = clamp01Num((ax - inRx) / Math.max(0.2, lowRx - inRx));
      const evalLowY = (t: number, xAbsNorm: number, zAbsNorm: number) =>
        waistTopY -
        (waistTopY - lowEaveY) * evaluateJuzheDrop(t, spec.juzheSag * 0.85) +
        evaluateFeiyanLift(xAbsNorm, zAbsNorm, de.lowerFeiyanLift);
      if (tSide > tFB) {
        return evalLowY(tSide, THREE.MathUtils.lerp(0.45, 1, tSide), clamp01Num(az / Math.max(0.5, lowRz)));
      }
      return evalLowY(tFB, clamp01Num(ax / Math.max(0.5, lowRx)), THREE.MathUtils.lerp(0.45, 1, tFB));
    }
    return evalUpperRoofTopAt(lx, lz);
  };

  // 3. Clean Pingbanfang dark cap beams, clamp attic purlins inside soffit envelope, and seal profiled eave friezes
  const darkMesh = rootGroup.getObjectByName(`${spec.id}-timber-dark`) as THREE.Mesh | undefined;
  if (darkMesh && darkMesh.geometry && spec.role !== "pavilion") {
    const filteredDark = buildFilteredGeometryByTriangles(
      darkMesh.geometry,
      (minX, maxX, minY, maxY, minZ, maxZ) => {
        // Identify old Pingbanfang boxes strictly inside [eaveY - 0.02, eaveY + 0.12] along perimeter
        const isPingbanY = minY >= eaveY - 0.025 && maxY <= eaveY + 0.125;
        if (!isPingbanY) return true;
        const onFront = Math.abs((minZ + maxZ) * 0.5 - frontZ) < 0.22;
        const onRear = Math.abs((minZ + maxZ) * 0.5 + halfD) < 0.22;
        const onSide =
          Math.abs((minX + maxX) * 0.5 - halfW) < 0.22 ||
          Math.abs((minX + maxX) * 0.5 + halfW) < 0.22;
        return !(onFront || onRear || onSide);
      },
      (v, minX, maxX) => {
        // Clamp high attic purlins & Guazhu post tops cleanly beneath the curved 0.085m roof shell & inside gable walls
        if (v.y > eaveY + 0.14) {
          if (spec.roofStyle === "yingshan") {
            v.x = THREE.MathUtils.clamp(v.x, -(halfW - 0.03), halfW - 0.03);
          } else if (spec.roofStyle === "xuanshan") {
            const xLim = Math.max(0.5, uRx - 0.1);
            v.x = THREE.MathUtils.clamp(v.x, -xLim, xLim);
          } else if (spec.roofStyle === "xieshan" && maxX - minX > 2.0) {
            const xLim = Math.max(0.5, gableHalfXieshan - 0.16);
            v.x = THREE.MathUtils.clamp(v.x, -xLim, xLim);
          } else if (spec.roofStyle === "wudian" && maxX - minX > 2.0) {
            const ridgeHalfX = Math.max(0.4, uRx - uRz * 0.88);
            const xLim = Math.max(0.5, ridgeHalfX + 0.1);
            v.x = THREE.MathUtils.clamp(v.x, -xLim, xLim);
          }
          const zLimMin = zMid - uRz + 0.24;
          const zLimMax = zMid + uRz - 0.24;
          v.z = THREE.MathUtils.clamp(v.z, zLimMin, zLimMax);

          // Unsubdivided E-W purlins must obey the lowest sag/hip ceiling along their full span
          const maxAtZero = evalUpperRoofTopAt(0, v.z);
          const maxAtPt = evalUpperRoofTopAt(v.x, v.z);
          const maxAtticY = Math.min(maxAtZero, maxAtPt) - 0.135;
          if (v.y > maxAtticY) v.y = maxAtticY;
        }
      },
    );

    const pbParts: THREE.BufferGeometry[] = [];
    if (filteredDark.attributes.position.count > 0) {
      pbParts.push(filteredDark);
    } else {
      filteredDark.dispose();
    }

    const pbH = 0.108;
    const pbY = eaveY + pbH * 0.5 + 0.001;
    const pbThick = spec.roofStyle === "yingshan" ? 0.26 : 0.34;
    const pbEwLen = spec.spanWidth + pbThick;
    pbParts.push(
      makeOrientedBox(pbEwLen, pbH, pbThick, 0, pbY, frontZ, "alongX", 0, 0, 0, 1.2, 0.92),
      makeOrientedBox(pbEwLen, pbH, pbThick, 0, pbY, -halfD, "alongX", 0, 0, 0, 1.2, 0.9),
    );
    const pbSideStart = -halfD + pbThick * 0.5 + 0.005;
    const pbSideEnd = frontZ - pbThick * 0.5 - 0.005;
    const pbSideLen = Math.max(0.3, pbSideEnd - pbSideStart);
    const pbSideCenter = (pbSideStart + pbSideEnd) * 0.5;
    for (const sx of [-halfW, halfW]) {
      pbParts.push(
        makeOrientedBox(pbThick, pbH, pbSideLen, sx, pbY, pbSideCenter, "alongZ", 0, 0, 0, 1.2, 0.9),
      );
    }

    // Profiled recessed dark-timber eave frieze (垫板/挑檐暗枋) following exact roof soffit curve (sampled at outer face, 0.125m below roof top -> zero protrusion)
    if (spec.dougong.enabled) {
      const friezeBot = eaveY + pbH - 0.004;
      const ewHalf = Math.max(0.2, halfW - 0.11);

      const buildEwProfiledFrieze = (zCoord: number, zSample: number, botY: number, maxTopCap = Infinity) => {
        const shape = new THREE.Shape();
        shape.moveTo(-ewHalf, 0);
        const segs = 16;
        let hasHeight = false;
        for (let i = 0; i <= segs; i++) {
          const lx = THREE.MathUtils.lerp(-ewHalf, ewHalf, i / segs);
          const topY = Math.min(maxTopCap, evalWallRoofTopAt(lx, zSample) - 0.125);
          const h = Math.max(0.015, topY - botY);
          if (h > 0.03) hasHeight = true;
          shape.lineTo(lx, h);
        }
        shape.lineTo(ewHalf, 0);
        shape.closePath();
        if (!hasHeight) return;
        const ext = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false });
        const raw = ext.index ? ext.toNonIndexed() : ext.clone();
        ext.dispose();
        raw.translate(0, botY, zCoord - 0.1);
        pbParts.push(prepareArchitecturalGeometry(raw, "alongX", 1.2, 0.8));
        raw.dispose();
      };

      buildEwProfiledFrieze(frontZ, frontZ + 0.1, friezeBot);
      buildEwProfiledFrieze(-halfD, -halfD - 0.1, friezeBot);

      // Inner front wall above porch lintel beam (z = +halfD) sealed cleanly up to curved roof soffit
      if (porchZ > 0.1 && !isShanmen) {
        buildEwProfiledFrieze(halfD, halfD + 0.1, eaveY - 0.005, eaveY + spec.dougong.tierHeight + 0.72);
      }

      // Side wall profiled friezes for xieshan / wudian / doubleEave halls (xuanshan / yingshan use full shanhua gable below)
      if (spec.roofStyle !== "xuanshan" && spec.roofStyle !== "yingshan") {
        const zMinSide = -halfD + 0.11;
        const zMaxSide = frontZ - 0.11;
        const maxSideCap = friezeBot + spec.dougong.tierHeight + 0.22;
        for (const sx of [-halfW, halfW]) {
          const sxSample = sx < 0 ? sx - 0.1 : sx + 0.1;
          const sideShape = new THREE.Shape();
          sideShape.moveTo(zMinSide, 0);
          const segs = 14;
          let hasSideH = false;
          for (let i = 0; i <= segs; i++) {
            const lz = THREE.MathUtils.lerp(zMinSide, zMaxSide, i / segs);
            const topY = Math.min(maxSideCap, evalWallRoofTopAt(sxSample, lz) - 0.125);
            const h = Math.max(0.015, topY - friezeBot);
            if (h > 0.03) hasSideH = true;
            sideShape.lineTo(lz, h);
          }
          sideShape.lineTo(zMaxSide, 0);
          sideShape.closePath();
          if (hasSideH) {
            const ext = new THREE.ExtrudeGeometry(sideShape, { depth: 0.2, bevelEnabled: false });
            const raw = ext.index ? ext.toNonIndexed() : ext.clone();
            ext.dispose();
            raw.translate(0, 0, -0.1);
            raw.rotateY(-Math.PI * 0.5);
            raw.translate(sx, friezeBot, 0);
            pbParts.push(prepareArchitecturalGeometry(raw, "alongZ", 1.2, 0.8));
            raw.dispose();
          }
        }
      }
    }

    const mergedDark = mergeSafeWithColor(pbParts);
    darkMesh.geometry.dispose();
    darkMesh.geometry = mergedDark;
    disposables.push(mergedDark);
  }

  // 4. Seal side gable screens (山花) cleanly against Pingbanfang & tucked inside the 0.085m roof sheathing (-0.045m below tile top)
  const gableMesh = rootGroup.getObjectByName(`${spec.id}-shanhua-gables`) as THREE.Mesh | undefined;
  if (gableMesh && gableMesh.geometry && spec.role !== "pavilion") {
    if (spec.roofStyle === "xuanshan" || spec.roofStyle === "yingshan") {
      const gableOverhang = spec.roofStyle === "xuanshan" ? uRx : spec.spanWidth * 0.5 + 0.14;
      const gHalfZ = (spec.spanDepth + porchZ) * 0.5 + 0.04;
      const gBotY = eaveY + 0.06;
      const xNorm = Math.min(1, halfW / Math.max(0.5, gableOverhang));
      const maxGableTop = upperRidgeY - 0.04;
      const gShape = new THREE.Shape();
      gShape.moveTo(-gHalfZ, 0);
      const segs = 20;
      for (let i = 0; i <= segs; i++) {
        const zOff = THREE.MathUtils.lerp(-gHalfZ, gHalfZ, i / segs);
        const v = Math.min(1, Math.abs(zOff) / Math.max(0.5, uRz));
        const topY = Math.min(maxGableTop, evalUpperY(v, xNorm, v) - 0.045);
        gShape.lineTo(zOff, Math.max(0.03, topY - gBotY));
      }
      gShape.lineTo(gHalfZ, 0);
      gShape.closePath();

      const curvedGableParts: THREE.BufferGeometry[] = [];
      for (const xSign of [-1, 1] as const) {
        const ext = new THREE.ExtrudeGeometry(gShape, { depth: 0.24, bevelEnabled: false });
        const raw = ext.index ? ext.toNonIndexed() : ext.clone();
        ext.dispose();
        raw.translate(0, 0, -0.12);
        raw.rotateY(Math.PI * 0.5);
        raw.translate(xSign * halfW, gBotY, zMid);
        curvedGableParts.push(prepareArchitecturalGeometry(raw, "planar", 1.5, 0.88));
        raw.dispose();
      }
      const sealedGables = mergeSafeWithColor(curvedGableParts);
      gableMesh.geometry.dispose();
      gableMesh.geometry = sealedGables;
      disposables.push(sealedGables);
    } else if (spec.roofStyle === "xieshan") {
      const splitV = 0.54;
      const gableHalfX = gableHalfXieshan;
      const shBaseY = evalUpperY(splitV, gableHalfX / uRx, splitV) - 0.11;
      const shTopY = upperRidgeY - 0.04;
      const shH = Math.max(0.3, shTopY - shBaseY);
      const shHalfZ = splitV * uRz + 0.02;
      const shShape = new THREE.Shape();
      shShape.moveTo(-shHalfZ, 0);
      const segs = 16;
      for (let i = 0; i <= segs; i++) {
        const zOff = THREE.MathUtils.lerp(-shHalfZ, shHalfZ, i / segs);
        const v = Math.min(splitV, Math.abs(zOff) / Math.max(0.5, uRz));
        const yOnSlope = evalUpperY(v, gableHalfX / uRx, v) - 0.045;
        shShape.lineTo(zOff, Math.max(0.03, Math.min(shH, yOnSlope - shBaseY)));
      }
      shShape.lineTo(shHalfZ, 0);
      shShape.closePath();

      const xieshanGables: THREE.BufferGeometry[] = [];
      for (const xSign of [-1, 1] as const) {
        const ext = new THREE.ExtrudeGeometry(shShape, { depth: 0.14, bevelEnabled: false });
        const raw = ext.index ? ext.toNonIndexed() : ext.clone();
        ext.dispose();
        raw.translate(0, 0, -0.07);
        raw.rotateY(Math.PI * 0.5);
        raw.translate(xSign * gableHalfX, shBaseY, zMid);
        xieshanGables.push(prepareArchitecturalGeometry(raw, "planar", 1.2, 0.88));
        raw.dispose();
      }
      const sealedXieshanGables = mergeSafeWithColor(xieshanGables);
      gableMesh.geometry.dispose();
      gableMesh.geometry = sealedXieshanGables;
      disposables.push(sealedXieshanGables);
    }
  }
}

function clamp01Num(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}


/**
 * 构建真实曲面歇山/悬山重檐坡顶（用于 #09 石牌坊三顶、#10 万佛照壁及 #27 后山门，彻底取代倾斜方块）
 */
export function createCurvedXieshanRoof(options: {
  style: "xieshan" | "xuanshan";
  spanWidth: number;
  spanDepth: number;
  eaveY: number;
  ridgeY: number;
  feiyanLift?: number;
  juzheSag?: number;
  tilePitchMeters?: number;
  withChiwen?: boolean;
  chiwenScale?: number;
}): CurvedRoofPack {
  const {
    style,
    spanWidth,
    spanDepth,
    eaveY,
    ridgeY,
    feiyanLift = 0.28,
    juzheSag = 0.24,
    tilePitchMeters = 0.3,
    withChiwen = true,
    chiwenScale = 0.72,
  } = options;
  const rx = spanWidth * 0.5;
  const rz = spanDepth * 0.5;

  const evalY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    ridgeY - (ridgeY - eaveY) * evaluateJuzheDrop(v, juzheSag) + evaluateFeiyanLift(xAbsNorm, zAbsNorm, feiyanLift);

  const tileGeos: THREE.BufferGeometry[] = [];
  const soffitGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const ribGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];
  const gableGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  if (style === "xuanshan") {
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const x = THREE.MathUtils.lerp(-rx, rx, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      const sh = buildCurvedRoofShell(sampler, 14, 7, 0.068, 3.2, zSign < 0);
      tileGeos.push(sh.topGeo);
      soffitGeos.push(sh.soffitGeo);
      addSlopeRibsAndRafters(sampler, rx * 2, tilePitchMeters, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);
    }

    const mainRidgePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const x = THREE.MathUtils.lerp(-rx, rx, i / 8);
      mainRidgePts.push(new THREE.Vector3(x, ridgeY + 0.075 + evaluateFeiyanLift(Math.abs(x) / rx, 0, feiyanLift * 0.45), 0));
    }
    ridgeGeos.push(buildCurvedTube(mainRidgePts, 0.078, 6));

    for (const xSign of [-1, 1] as const) {
      for (const zSign of [-1, 1] as const) {
        const chuiji: THREE.Vector3[] = [];
        for (let k = 0; k <= 5; k++) {
          const v = k / 5;
          chuiji.push(new THREE.Vector3(xSign * (rx - 0.04), evalY(v, 0.98, v) + 0.045, zSign * v * rz));
        }
        ridgeGeos.push(buildCurvedTube(chuiji, 0.052, 5));
      }
      const gShape = new THREE.Shape();
      gShape.moveTo(-rz * 0.9, 0);
      for (let gi = 0; gi <= 14; gi++) {
        const gz = THREE.MathUtils.lerp(-rz * 0.9, rz * 0.9, gi / 14);
        const gv = Math.min(1, Math.abs(gz) / rz);
        const gy = evalY(gv, 0.96, gv) - 0.045 - (eaveY - 0.06);
        gShape.lineTo(gz, Math.max(0.02, gy));
      }
      gShape.lineTo(rz * 0.9, 0);
      gShape.closePath();
      const gExt = new THREE.ExtrudeGeometry(gShape, { depth: 0.14, bevelEnabled: false });
      const gRaw = gExt.index ? gExt.toNonIndexed() : gExt;
      gRaw.translate(0, 0, -0.07);
      gRaw.rotateY(Math.PI * 0.5);
      gRaw.translate(xSign * (rx - 0.18), eaveY - 0.06, 0);
      gableGeos.push(gRaw);
      if (withChiwen) {
        goldGeos.push(createChiwenFinial(chiwenScale, xSign > 0).translate(xSign * (rx - 0.08), ridgeY + 0.06, 0));
      }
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
      const uSh = buildCurvedRoofShell(upperSampler, 12, 4, 0.065, 2.8, zSign < 0);
      tileGeos.push(uSh.topGeo);
      soffitGeos.push(uSh.soffitGeo);
      addSlopeRibsAndRafters(upperSampler, gableHalfX * 2, tilePitchMeters, 0.04, 0.98, false, ribGeos, capGeos, rafterGeos);

      const lowerSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hx = THREE.MathUtils.lerp(gableHalfX, rx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      const lSh = buildCurvedRoofShell(lowerSampler, 14, 4, 0.065, 3.0, zSign < 0);
      tileGeos.push(lSh.topGeo);
      soffitGeos.push(lSh.soffitGeo);
      addSlopeRibsAndRafters(lowerSampler, rx * 2, tilePitchMeters, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);

      for (const xSign of [-1, 1] as const) {
        const chuiji: THREE.Vector3[] = [];
        for (let k = 0; k <= 4; k++) {
          const p = new THREE.Vector3();
          upperSampler(xSign > 0 ? 1 : 0, k / 4, p);
          p.y += 0.045;
          chuiji.push(p);
        }
        ridgeGeos.push(buildCurvedTube(chuiji, 0.055, 5));

        const qiangji: THREE.Vector3[] = [];
        for (let k = 0; k <= 4; k++) {
          const p = new THREE.Vector3();
          lowerSampler(xSign > 0 ? 1 : 0, k / 4, p);
          p.y += 0.055;
          qiangji.push(p);
        }
        ridgeGeos.push(buildCurvedTube(qiangji, 0.062, 5));
        goldGeos.push(createCornerWindBell(xSign * (rx - 0.05), evalY(1, 1, 1) - 0.05, zSign * (rz - 0.05)));
      }
    }

    for (const xSign of [-1, 1] as const) {
      const sideSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hz = v * rz;
        const z = THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(gableHalfX, rx, t);
        out.set(x, evalY(v, Math.abs(x) / rx, Math.abs(z) / rz), z);
      };
      const sSh = buildCurvedRoofShell(sideSampler, 10, 4, 0.065, 2.4, xSign > 0);
      tileGeos.push(sSh.topGeo);
      soffitGeos.push(sSh.soffitGeo);
      addSlopeRibsAndRafters(sideSampler, rz * 2, tilePitchMeters, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);

      const shBaseY = evalY(splitV, gableHalfX / rx, splitV) - 0.08;
      const shHz = splitV * rz + 0.02;
      const shShape = new THREE.Shape();
      shShape.moveTo(-shHz, 0);
      for (let gi = 0; gi <= 12; gi++) {
        const gz = THREE.MathUtils.lerp(-shHz, shHz, gi / 12);
        const gv = Math.min(splitV, Math.abs(gz) / rz);
        const gy = evalY(gv, gableHalfX / rx, gv) - 0.045 - shBaseY;
        shShape.lineTo(gz, Math.max(0.02, gy));
      }
      shShape.lineTo(shHz, 0);
      shShape.closePath();
      const shExt = new THREE.ExtrudeGeometry(shShape, { depth: 0.12, bevelEnabled: false });
      const shRaw = shExt.index ? shExt.toNonIndexed() : shExt;
      shRaw.translate(0, 0, -0.06);
      shRaw.rotateY(Math.PI * 0.5);
      shRaw.translate(xSign * gableHalfX, shBaseY, 0);
      gableGeos.push(shRaw);

      if (withChiwen) {
        goldGeos.push(createChiwenFinial(chiwenScale, xSign > 0).translate(xSign * (gableHalfX - 0.04), ridgeY + 0.07, 0));
      }
    }

    const mainPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const x = THREE.MathUtils.lerp(-gableHalfX, gableHalfX, i / 8);
      mainPts.push(new THREE.Vector3(x, ridgeY + 0.072 + evaluateFeiyanLift(Math.abs(x) / rx, 0, feiyanLift * 0.2), 0));
    }
    ridgeGeos.push(buildCurvedTube(mainPts, 0.082, 6));
  }

  return {
    tileGeo: mergeSafe([...tileGeos, ...ribGeos]),
    soffitGeo: mergeSafe([...soffitGeos, ...rafterGeos]),
    ridgeGeo: mergeSafe([...ridgeGeos, ...capGeos]),
    goldGeo: mergeSafe(goldGeos),
    gableGeo: gableGeos.length > 0 ? mergeSafe(gableGeos) : undefined,
  };
}

/**
 * 构建重檐下裙坡檐面（双曲瓦壳 + 筒瓦楞 + 瓦当 + 贴合望板木椽 + 四角角脊与风铃）
 */
export function createCurvedDoubleEaveSkirt(options: {
  inRx: number;
  inRz: number;
  lowRx: number;
  lowRz: number;
  lowEaveY: number;
  waistTopY: number;
  juzheSag?: number;
  lowerFeiyanLift?: number;
  tilePitchMeters?: number;
}): CurvedRoofPack {
  const {
    inRx,
    inRz,
    lowRx,
    lowRz,
    lowEaveY,
    waistTopY,
    juzheSag = 0.28,
    lowerFeiyanLift = 0.42,
    tilePitchMeters = 0.34,
  } = options;

  const evalLowY = (t: number, xAbsNorm: number, zAbsNorm: number) =>
    waistTopY -
    (waistTopY - lowEaveY) * evaluateJuzheDrop(t, juzheSag * 0.85) +
    evaluateFeiyanLift(xAbsNorm, zAbsNorm, lowerFeiyanLift);

  const tileGeos: THREE.BufferGeometry[] = [];
  const soffitGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const ribGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  for (const zSign of [-1, 1] as const) {
    const sampleFB: SlopeSampler = (u, t, out) => {
      const hx = THREE.MathUtils.lerp(inRx, lowRx, t);
      const x = THREE.MathUtils.lerp(-hx, hx, u);
      const z = zSign * THREE.MathUtils.lerp(inRz, lowRz, t);
      out.set(x, evalLowY(t, Math.abs(x) / lowRx, THREE.MathUtils.lerp(0.45, 1, t)), z);
    };
    const sh = buildCurvedRoofShell(sampleFB, 18, 5, 0.075, 4.2, zSign < 0);
    tileGeos.push(sh.topGeo);
    soffitGeos.push(sh.soffitGeo);
    addSlopeRibsAndRafters(sampleFB, lowRx * 2, tilePitchMeters, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);

    for (const xSign of [-1, 1] as const) {
      const hipPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 5; k++) {
        const p = new THREE.Vector3();
        sampleFB(xSign > 0 ? 1 : 0, k / 5, p);
        p.y += 0.055;
        hipPts.push(p);
      }
      ridgeGeos.push(buildCurvedTube(hipPts, 0.068, 6));
      goldGeos.push(createCornerWindBell(xSign * (lowRx - 0.06), evalLowY(1, 1, 1) - 0.05, zSign * (lowRz - 0.06)));
    }
  }

  for (const xSign of [-1, 1] as const) {
    const sampleSide: SlopeSampler = (u, t, out) => {
      const hz = THREE.MathUtils.lerp(inRz, lowRz, t);
      const z = THREE.MathUtils.lerp(-hz, hz, u);
      const x = xSign * THREE.MathUtils.lerp(inRx, lowRx, t);
      out.set(x, evalLowY(t, THREE.MathUtils.lerp(0.45, 1, t), Math.abs(z) / lowRz), z);
    };
    const sh = buildCurvedRoofShell(sampleSide, 12, 5, 0.075, 2.8, xSign > 0);
    tileGeos.push(sh.topGeo);
    soffitGeos.push(sh.soffitGeo);
    addSlopeRibsAndRafters(sampleSide, lowRz * 2, tilePitchMeters, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);
  }

  return {
    tileGeo: mergeSafe([...tileGeos, ...ribGeos]),
    soffitGeo: mergeSafe([...soffitGeos, ...rafterGeos]),
    ridgeGeo: mergeSafe([...ridgeGeos, ...capGeos]),
    goldGeo: mergeSafe(goldGeos),
  };
}

/**
 * 构建八角飞檐宝塔单层屋檐（8 坡双曲反宇屋壳 + 8 条反宇飞翘角脊 + 檐椽 + 风铃，彻底取代 ConeGeometry(8) 圆锥）
 */
export function createOctagonalPagodaEaveTier(
  innerRadius: number,
  outerRadius: number,
  eaveY: number,
  dropHeight: number,
  feiyanLift = 0.24,
): CurvedRoofPack {
  const tileGeos: THREE.BufferGeometry[] = [];
  const soffitGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const ribGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  const topY = eaveY + dropHeight;
  for (let s = 0; s < 8; s++) {
    const a0 = (s / 8) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((s + 1) / 8) * Math.PI * 2 + Math.PI / 8;

    const sampler: SlopeSampler = (u, v, out) => {
      const rad = THREE.MathUtils.lerp(innerRadius, outerRadius, v);
      const p0x = Math.cos(a0) * rad;
      const p0z = Math.sin(a0) * rad;
      const p1x = Math.cos(a1) * rad;
      const p1z = Math.sin(a1) * rad;
      const x = THREE.MathUtils.lerp(p0x, p1x, u);
      const z = THREE.MathUtils.lerp(p0z, p1z, u);
      const cornerDist = Math.abs(u - 0.5) * 2;
      const lift = Math.pow(cornerDist, 2.2) * Math.pow(v, 1.5) * feiyanLift;
      const y = topY - dropHeight * evaluateJuzheDrop(v, 0.24) + lift;
      out.set(x, y, z);
    };

    const sh = buildCurvedRoofShell(sampler, 5, 4, 0.06, 2.0, true);
    tileGeos.push(sh.topGeo);
    soffitGeos.push(sh.soffitGeo);
    const edgeW = 2 * outerRadius * Math.sin(Math.PI / 8);
    addSlopeRibsAndRafters(sampler, edgeW, 0.26, 0.08, 0.985, true, ribGeos, capGeos, rafterGeos);

    // Curved corner hip ridge & wind bell at a0
    const hipPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 4; k++) {
      const pt = new THREE.Vector3();
      sampler(0, k / 4, pt);
      pt.y += 0.04;
      hipPts.push(pt);
    }
    ridgeGeos.push(buildCurvedTube(hipPts, 0.048, 5));
    const tip = hipPts[hipPts.length - 1];
    goldGeos.push(createCornerWindBell(tip.x * 0.98, tip.y - 0.08, tip.z * 0.98));
  }

  return {
    tileGeo: mergeSafe([...tileGeos, ...ribGeos]),
    soffitGeo: mergeSafe([...soffitGeos, ...rafterGeos]),
    ridgeGeo: mergeSafe([...ridgeGeos, ...capGeos]),
    goldGeo: mergeSafe(goldGeos),
  };
}
