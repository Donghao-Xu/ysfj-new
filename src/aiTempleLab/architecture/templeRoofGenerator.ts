import * as THREE from "three";
import {
  evaluateFeiyanLift,
  evaluateJuzheDrop,
} from "@/aiTempleLab/architecture/templeArchitectureRules";
import type { TempleBuildingSpec } from "@/aiTempleLab/architecture/templeArchitectureTypes";
import {
  makeOrientedBox,
  mergeArchitectGeos,
  prepareArchitecturalGeometry,
} from "@/aiTempleLab/architecture/templeStructuralParts";

export type RoofMaterialSet = {
  roofTile: THREE.Material;
  ridgeTrim: THREE.Material;
  darkWood: THREE.Material;
  plaster: THREE.Material;
  gildedGold: THREE.Material;
  crimsonWood: THREE.Material;
};

export type BuiltTempleRoof = {
  group: THREE.Group;
  lodNodes: THREE.LOD[];
  shadowCasters: THREE.Object3D[];
  rafterCount: number;
  tileInstanceCount: number;
  dispose: () => void;
};

type SlopeSampler = (u: number, v: number, target: THREE.Vector3) => void;

type TilePlacement = {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
  toneSeed: number;
};

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _pu = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _tangentU = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _upVec = new THREE.Vector3(0, 1, 0);

/**
 * Generates a watertight double-layered curved shell (tile base + optional wood wangban soffit)
 * from a mathematical (u, v) surface sampler where v=0 is ridge and v=1 is eave.
 */
function buildCurvedSlopeShell(
  sample: SlopeSampler,
  segU: number,
  segV: number,
  thickness: number,
  tileMeters: number,
  invertFacing = false,
): {
  topGeo: THREE.BufferGeometry;
  soffitGeo: THREE.BufferGeometry;
} {
  const cols = segU + 1;
  const rows = segV + 1;
  const vertCount = cols * rows;

  const topPos = new Float32Array(vertCount * 3);
  const topUv = new Float32Array(vertCount * 2);
  const topColor = new Float32Array(vertCount * 3);

  const botPos = new Float32Array(vertCount * 3);
  const botUv = new Float32Array(vertCount * 2);
  const botColor = new Float32Array(vertCount * 3);

  const tmp = new THREE.Vector3();
  const tmpU = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  for (let r = 0; r < rows; r++) {
    const v = r / segV;
    for (let c = 0; c < cols; c++) {
      const u = c / segU;
      const idx = r * cols + c;
      sample(u, v, tmp);

      // Estimate surface normal via finite differences
      const uNext = Math.min(1, u + 0.01);
      const uPrev = Math.max(0, u - 0.01);
      const vNext = Math.min(1, v + 0.01);
      const vPrev = Math.max(0, v - 0.01);

      sample(uNext, v, tmpU);
      sample(uPrev, v, _p0);
      tmpU.sub(_p0);

      sample(u, vNext, tmpV);
      sample(u, vPrev, _p1);
      tmpV.sub(_p1);

      if (invertFacing) {
        nrm.crossVectors(tmpU, tmpV).normalize();
      } else {
        nrm.crossVectors(tmpV, tmpU).normalize();
      }
      if (nrm.y < 0) nrm.negate();
      if (!Number.isFinite(nrm.x) || nrm.lengthSq() < 0.001) {
        nrm.set(0, 1, 0);
      }

      topPos[idx * 3] = tmp.x;
      topPos[idx * 3 + 1] = tmp.y;
      topPos[idx * 3 + 2] = tmp.z;

      // Offset wooden wangban sheathing cleanly below tile deck (zero Z-fighting)
      botPos[idx * 3] = tmp.x - nrm.x * thickness;
      botPos[idx * 3 + 1] = tmp.y - nrm.y * thickness;
      botPos[idx * 3 + 2] = tmp.z - nrm.z * thickness;

      // Estimate physical arc length coords for clean tile UVs
      topUv[idx * 2] = (u * 8.0) / Math.max(0.4, tileMeters);
      topUv[idx * 2 + 1] = (v * 4.5) / Math.max(0.4, tileMeters);
      botUv[idx * 2] = topUv[idx * 2];
      botUv[idx * 2 + 1] = topUv[idx * 2 + 1];

      // Subtle vertex AO: slightly darker under lower eave curl and upper ridge lap
      const aoTop = 0.88 + 0.1 * Math.sin(v * Math.PI * 0.85);
      topColor[idx * 3] = aoTop;
      topColor[idx * 3 + 1] = aoTop;
      topColor[idx * 3 + 2] = aoTop;

      const aoBot = 0.72 + 0.12 * v;
      botColor[idx * 3] = aoBot;
      botColor[idx * 3 + 1] = aoBot;
      botColor[idx * 3 + 2] = aoBot;
    }
  }

  const topIndices: number[] = [];
  const botIndices: number[] = [];
  for (let r = 0; r < segV; r++) {
    for (let c = 0; c < segU; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      if (invertFacing) {
        topIndices.push(a, d, b, b, d, e);
        botIndices.push(a, b, d, b, e, d);
      } else {
        topIndices.push(a, b, d, b, e, d);
        botIndices.push(a, d, b, b, d, e);
      }
    }
  }

  const makeGeo = (
    positions: Float32Array,
    uvs: Float32Array,
    colors: Float32Array,
    indices: number[],
  ) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const nonIdx = g.toNonIndexed();
    g.dispose();
    return nonIdx;
  };

  return {
    topGeo: makeGeo(topPos, topUv, topColor, topIndices),
    soffitGeo: makeGeo(botPos, botUv, botColor, botIndices),
  };
}

/**
 * Samples instanced 3D Tongwa barrel-tile ribs, Wadang circular eave caps,
 * Dishui drip tiles, and projecting curved eave rafters along a slope surface.
 */
function collectTileAndRafterPlacements({
  sample,
  approxWidthMeters,
  tilePitchMeters,
  vStart = 0.03,
  vEnd = 0.995,
  vSegments = 5,
  rafterSpacing = 0.34,
  includeRafters = true,
  outTongwa,
  outWadang,
  outDishui,
  outRafters,
}: {
  sample: SlopeSampler;
  approxWidthMeters: number;
  tilePitchMeters: number;
  vStart?: number;
  vEnd?: number;
  vSegments?: number;
  rafterSpacing?: number;
  includeRafters?: boolean;
  outTongwa: TilePlacement[];
  outWadang: TilePlacement[];
  outDishui: TilePlacement[];
  outRafters: TilePlacement[];
}) {
  const ribCols = Math.max(4, Math.round(approxWidthMeters / Math.max(0.22, tilePitchMeters)));

  for (let c = 0; c < ribCols; c++) {
    const u = (c + 0.5) / ribCols;
    // Skip very extreme tip edges on triangular slopes
    const edgeMargin = 0.015;
    if (u < edgeMargin || u > 1 - edgeMargin) continue;

    for (let s = 0; s < vSegments; s++) {
      const va = vStart + (s / vSegments) * (vEnd - vStart);
      const vb = vStart + ((s + 1) / vSegments) * (vEnd - vStart);
      sample(u, va, _p0);
      sample(u, vb, _p1);
      const segLen = _p0.distanceTo(_p1);
      if (segLen < 0.08) continue;

      sample(Math.min(1, u + 0.02), (va + vb) * 0.5, _pu);
      _tangentU.subVectors(_pu, _p0).normalize();
      _dir.subVectors(_p1, _p0).normalize();
      _normal.crossVectors(_tangentU, _dir).normalize();
      if (_normal.y < 0) _normal.negate();

      const mid = _p0.clone().addScaledVector(_p1, 1).multiplyScalar(0.5);
      // Slight proud lift above curved tile deck
      mid.addScaledVector(_normal, 0.022);

      // Align cylinder Y axis along slope direction _dir, facing outward normal
      const right = new THREE.Vector3().crossVectors(_normal, _dir).normalize();
      const correctedNormal = new THREE.Vector3().crossVectors(_dir, right).normalize();
      _mat4.makeBasis(right, _dir, correctedNormal);
      const quat = new THREE.Quaternion().setFromRotationMatrix(_mat4);

      outTongwa.push({
        pos: mid,
        quat,
        scale: new THREE.Vector3(1, segLen * 1.04, 1),
        toneSeed: ((c * 13 + s * 7) % 19) / 19,
      });
    }

    // Eave Wadang circular drip cap at v = vEnd
    sample(u, Math.max(vStart, vEnd - 0.06), _p0);
    sample(u, vEnd, _p1);
    const eaveDir = _p1.clone().sub(_p0).normalize();
    if (eaveDir.lengthSq() > 0.01) {
      sample(Math.min(1, u + 0.02), vEnd, _pu);
      const tu = _pu.clone().sub(_p1).normalize();
      const nrm = new THREE.Vector3().crossVectors(tu, eaveDir).normalize();
      if (nrm.y < 0) nrm.negate();
      const right = new THREE.Vector3().crossVectors(nrm, eaveDir).normalize();
      const cn = new THREE.Vector3().crossVectors(eaveDir, right).normalize();
      _mat4.makeBasis(right, eaveDir, cn);
      const wQuat = new THREE.Quaternion().setFromRotationMatrix(_mat4);
      const wPos = _p1.clone().addScaledVector(cn, 0.028).addScaledVector(eaveDir, 0.015);
      outWadang.push({
        pos: wPos,
        quat: wQuat,
        scale: new THREE.Vector3(1, 1, 1),
        toneSeed: (c % 11) / 11,
      });
    }

    // Dishui pan-valley drip tile between barrel ribs
    if (c < ribCols - 1) {
      const uMid = (c + 1) / ribCols;
      sample(uMid, Math.max(vStart, vEnd - 0.06), _p0);
      sample(uMid, vEnd, _p1);
      const dDir = _p1.clone().sub(_p0).normalize();
      if (dDir.lengthSq() > 0.01) {
        const dQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          dDir,
        );
        const dPos = _p1.clone().addScaledVector(dDir, 0.012);
        dPos.y -= 0.018;
        outDishui.push({
          pos: dPos,
          quat: dQuat,
          scale: new THREE.Vector3(1, 1, 1),
          toneSeed: ((c + 5) % 9) / 9,
        });
      }
    }
  }

  // Projecting eave rafters (椽子 / 飞椽) cleanly tucked beneath soffit along v ∈ [0.68, 0.985]
  if (includeRafters) {
    const rafCols = Math.max(4, Math.round(approxWidthMeters / Math.max(0.24, rafterSpacing)));
    for (let i = 0; i < rafCols; i++) {
      const u = (i + 0.5) / rafCols;
      if (u < 0.025 || u > 0.975) continue;
      sample(u, 0.68, _p0);
      sample(u, 0.985, _p1);
      const len = _p0.distanceTo(_p1);
      if (len < 0.14) continue;
      const dir = _p1.clone().sub(_p0).normalize();
      const mid = _p0.clone().add(_p1).multiplyScalar(0.5);
      mid.y -= 0.12;
      const quat = new THREE.Quaternion().setFromUnitVectors(_upVec, dir);
      outRafters.push({
        pos: mid,
        quat,
        scale: new THREE.Vector3(1, len, 1),
        toneSeed: (i % 7) / 7,
      });
    }
  }
}

/**
 * Generates curved ridge beam geometry following a sampled 3D curve.
 */
function buildCurvedRidgeTube(
  points: THREE.Vector3[],
  radius = 0.085,
  radialSegs = 6,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const raw = new THREE.TubeGeometry(curve, Math.max(4, points.length * 2), radius, radialSegs, false);
  const prepped = prepareArchitecturalGeometry(raw, "alongX", 0.85, 0.94);
  if (prepped !== raw) raw.dispose();
  return prepped;
}

/**
 * Carved Chiwen (螭吻) ridge dragon-fish finial using beveled ExtrudeGeometry.
 */
function createChiwenFinialGeometry(scale = 1.0, flipX = false): THREE.BufferGeometry {
  const s = scale;
  const shape = new THREE.Shape();
  shape.moveTo(-0.14 * s, 0);
  shape.lineTo(0.18 * s, 0);
  shape.lineTo(0.14 * s, 0.24 * s);
  shape.quadraticCurveTo(0.24 * s, 0.42 * s, 0.1 * s, 0.56 * s);
  shape.quadraticCurveTo(0.02 * s, 0.68 * s, -0.08 * s, 0.52 * s);
  shape.quadraticCurveTo(-0.22 * s, 0.34 * s, -0.14 * s, 0);
  shape.closePath();

  const raw = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18 * s,
    bevelEnabled: true,
    bevelThickness: 0.02 * s,
    bevelSize: 0.018 * s,
    bevelSegments: 2,
    curveSegments: 6,
  });
  raw.translate(0, 0, -0.09 * s);
  if (flipX) {
    raw.rotateY(Math.PI);
  }
  const prepped = prepareArchitecturalGeometry(raw, "planar", 0.5, 0.95);
  if (prepped !== raw) raw.dispose();
  return prepped;
}

/**
 * Gilt lotus Baoding spire finial for Cuanshan square pavilions.
 */
function createBaodingFinialGeometry(scale = 1.0): THREE.BufferGeometry {
  const s = scale;
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.24 * s, 0),
    new THREE.Vector2(0.22 * s, 0.08 * s),
    new THREE.Vector2(0.12 * s, 0.14 * s),
    new THREE.Vector2(0.18 * s, 0.24 * s),
    new THREE.Vector2(0.14 * s, 0.34 * s),
    new THREE.Vector2(0.05 * s, 0.42 * s),
    new THREE.Vector2(0.09 * s, 0.5 * s),
    new THREE.Vector2(0.03 * s, 0.62 * s),
    new THREE.Vector2(0, 0.68 * s),
  ];
  const raw = new THREE.LatheGeometry(pts, 14);
  const prepped = prepareArchitecturalGeometry(raw, "planar", 0.45, 0.98);
  if (prepped !== raw) raw.dispose();
  return prepped;
}

/**
 * 4.4 & 4.5 统一清代古建曲面屋顶与瓦作实例化生成器：
 * 完整支持 庑殿 (wudian)、歇山 (xieshan)、悬山 (xuanshan)、硬山 (yingshan)、四角攒尖 (cuanshan)
 * 及重檐下裙坡 (doubleEave)，输出精准的举折曲线、飞檐角翘、望板椽子与实例化筒瓦/瓦当/滴水 + LOD。
 */
export function buildParametricTempleRoof({
  spec,
  materials,
  castShadow,
}: {
  spec: TempleBuildingSpec;
  materials: RoofMaterialSet;
  castShadow: boolean;
}): BuiltTempleRoof {
  const group = new THREE.Group();
  group.name = `${spec.id}-curved-roof`;
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];
  const lodNodes: THREE.LOD[] = [];

  const baseY = spec.stylobateHeight;
  const eaveY = baseY + spec.eaveHeight + (spec.dougong.enabled ? spec.dougong.tierHeight : 0.14);
  const ridgeY = baseY + spec.ridgeHeight;
  const porchZ = spec.porchDepth ?? 0;
  const zMid = porchZ * 0.5;
  const Rx = spec.spanWidth * 0.5 + spec.eaveOverhang;
  const Rz = (spec.spanDepth + porchZ) * 0.5 + spec.eaveOverhang;
  const juzheSag = spec.juzheSag;
  const feiyanLift = spec.feiyanLift;

  const tileDeckGeos: THREE.BufferGeometry[] = [];
  const wangbanGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const gablePlasterGeos: THREE.BufferGeometry[] = [];
  const gableWoodGeos: THREE.BufferGeometry[] = [];
  const finialGoldGeos: THREE.BufferGeometry[] = [];

  const tongwaList: TilePlacement[] = [];
  const wadangList: TilePlacement[] = [];
  const dishuiList: TilePlacement[] = [];
  const rafterList: TilePlacement[] = [];

  const addSlope = (
    sampler: SlopeSampler,
    segU: number,
    segV: number,
    approxWidth: number,
    vStart = 0,
    vEnd = 1,
    invert = false,
  ) => {
    const shell = buildCurvedSlopeShell(sampler, segU, segV, 0.085, spec.tilePitchMeters * 3, invert);
    tileDeckGeos.push(shell.topGeo);
    wangbanGeos.push(shell.soffitGeo);
    collectTileAndRafterPlacements({
      sample: sampler,
      approxWidthMeters: approxWidth,
      tilePitchMeters: spec.tilePitchMeters,
      vStart: Math.max(0.03, vStart),
      vEnd: Math.min(0.995, vEnd),
      vSegments: Math.max(3, Math.round(segV * 0.65)),
      includeRafters: vEnd > 0.92,
      outTongwa: tongwaList,
      outWadang: wadangList,
      outDishui: dishuiList,
      outRafters: rafterList,
    });
  };

  // Optional Double Eave (重檐下裙坡 + 上檐收进腰墙)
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

    // Waist box between lower apron and upper eave
    gableWoodGeos.push(
      makeOrientedBox(
        inRx * 2,
        de.waistHeight,
        inRz * 2,
        0,
        lowEaveY + de.lowerDropHeight * 0.55 + de.waistHeight * 0.4,
        zMid,
        "alongX",
        0,
        0,
        0,
        1.5,
      ),
    );

    for (const zSign of [-1, 1] as const) {
      const sampleApronFB: SlopeSampler = (u, t, out) => {
        const hx = THREE.MathUtils.lerp(inRx, lowRx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * THREE.MathUtils.lerp(inRz, lowRz, t);
        const y = evalLowY(t, Math.abs(x) / lowRx, THREE.MathUtils.lerp(0.45, 1, t));
        out.set(x, y, z);
      };
      addSlope(sampleApronFB, 14, 5, lowRx * 2, 0.04, 0.99, zSign < 0);

      // Diagonal hip ridges on lower apron
      for (const xSign of [-1, 1] as const) {
        const hipPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 5; k++) {
          const t = k / 5;
          const p = new THREE.Vector3();
          sampleApronFB(xSign > 0 ? 1 : 0, t, p);
          p.y += 0.045;
          hipPts.push(p);
        }
        ridgeGeos.push(buildCurvedRidgeTube(hipPts, 0.065, 6));
      }
    }

    for (const xSign of [-1, 1] as const) {
      const sampleApronSide: SlopeSampler = (u, t, out) => {
        const hz = THREE.MathUtils.lerp(inRz, lowRz, t);
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(inRx, lowRx, t);
        const y = evalLowY(t, THREE.MathUtils.lerp(0.45, 1, t), Math.abs(z - zMid) / lowRz);
        out.set(x, y, z);
      };
      addSlope(sampleApronSide, 10, 5, lowRz * 2, 0.04, 0.99, xSign > 0);
    }
  }

  // Adjust upper roof span if doubleEave inset exists
  const upperInset = spec.doubleEave ? spec.doubleEave.waistInset * 0.45 : 0;
  const uRx = Math.max(0.85, Rx - upperInset);
  const uRz = Math.max(0.85, Rz - upperInset);

  const evalUpperY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    ridgeY -
    (ridgeY - eaveY) * evaluateJuzheDrop(v, juzheSag) +
    evaluateFeiyanLift(xAbsNorm, zAbsNorm, feiyanLift);

  if (spec.roofStyle === "xuanshan" || spec.roofStyle === "yingshan") {
    const gableOverhang = spec.roofStyle === "xuanshan" ? uRx : spec.spanWidth * 0.5 + 0.14;
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const x = THREE.MathUtils.lerp(-gableOverhang, gableOverhang, u);
        const z = zMid + zSign * v * uRz;
        const y = evalUpperY(v, Math.abs(x) / gableOverhang, v);
        out.set(x, y, z);
      };
      addSlope(sampler, 16, 8, gableOverhang * 2, 0.03, 0.99, zSign < 0);
    }

    // Main Zhengji ridge & gable Chuiji ridges + Bofengban bargeboards
    const mainRidgePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const x = THREE.MathUtils.lerp(-gableOverhang, gableOverhang, t);
      const lift = evaluateFeiyanLift(Math.abs(x) / gableOverhang, 0, feiyanLift * 0.55);
      mainRidgePts.push(new THREE.Vector3(x, ridgeY + 0.09 + lift, zMid));
    }
    ridgeGeos.push(buildCurvedRidgeTube(mainRidgePts, 0.095, 7));

    for (const xSign of [-1, 1] as const) {
      const gx = xSign * (gableOverhang - 0.06);
      for (const zSign of [-1, 1] as const) {
        const chuijiPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 6; i++) {
          const v = i / 6;
          chuijiPts.push(
            new THREE.Vector3(
              gx,
              evalUpperY(v, 0.98, v) + 0.055,
              zMid + zSign * v * uRz,
            ),
          );
        }
        ridgeGeos.push(buildCurvedRidgeTube(chuijiPts, 0.068, 6));
      }

      // Gable triangular fill wall centered at zMid
      const gHeight = Math.max(0.4, ridgeY - eaveY);
      const gHalfZ = (spec.spanDepth + porchZ) * 0.5;
      const gShape = new THREE.Shape();
      gShape.moveTo(-gHalfZ, 0);
      gShape.lineTo(gHalfZ, 0);
      gShape.lineTo(0, gHeight);
      gShape.closePath();
      const gRaw = new THREE.ExtrudeGeometry(gShape, {
        depth: 0.18,
        bevelEnabled: false,
      });
      gRaw.translate(0, 0, -0.09);
      gRaw.rotateY(Math.PI * 0.5);
      gRaw.translate(xSign * (spec.spanWidth * 0.49), eaveY - 0.08, zMid);
      gablePlasterGeos.push(prepareArchitecturalGeometry(gRaw, "planar", 1.5, 0.86));
      gRaw.dispose();
    }
  } else if (spec.roofStyle === "wudian") {
    const ridgeHalfX = Math.max(0.4, uRx - uRz * 0.88);
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const hx = THREE.MathUtils.lerp(ridgeHalfX, uRx, v);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * v * uRz;
        const y = evalUpperY(v, Math.abs(x) / uRx, v);
        out.set(x, y, z);
      };
      addSlope(sampler, 16, 8, uRx * 2, 0.03, 0.99, zSign < 0);

      for (const xSign of [-1, 1] as const) {
        const hipPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 7; k++) {
          const v = k / 7;
          const p = new THREE.Vector3();
          sampler(xSign > 0 ? 1 : 0, v, p);
          p.y += 0.065;
          hipPts.push(p);
        }
        ridgeGeos.push(buildCurvedRidgeTube(hipPts, 0.08, 6));
      }
    }
    for (const xSign of [-1, 1] as const) {
      const samplerSide: SlopeSampler = (u, v, out) => {
        const hz = v * uRz;
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(ridgeHalfX, uRx, v);
        const y = evalUpperY(v, Math.abs(x) / uRx, Math.abs(z - zMid) / uRz);
        out.set(x, y, z);
      };
      addSlope(samplerSide, 12, 8, uRz * 2, 0.04, 0.99, xSign > 0);
    }

    const mainPts = [
      new THREE.Vector3(-ridgeHalfX, ridgeY + 0.09, zMid),
      new THREE.Vector3(0, ridgeY + 0.075, zMid),
      new THREE.Vector3(ridgeHalfX, ridgeY + 0.09, zMid),
    ];
    ridgeGeos.push(buildCurvedRidgeTube(mainPts, 0.1, 7));
    for (const xSign of [-1, 1] as const) {
      const cw = createChiwenFinialGeometry(0.95, xSign > 0);
      cw.translate(xSign * (ridgeHalfX - 0.05), ridgeY + 0.09, zMid);
      ridgeGeos.push(cw);
    }
  } else if (spec.roofStyle === "xieshan") {
    const splitV = 0.54;
    const gableHalfX = Math.max(0.6, uRx - uRz * 0.44);

    // Upper gabled front & back slopes (v ∈ [0, splitV])
    for (const zSign of [-1, 1] as const) {
      const upperSampler: SlopeSampler = (u, t, out) => {
        const v = t * splitV;
        const x = THREE.MathUtils.lerp(-gableHalfX, gableHalfX, u);
        const z = zMid + zSign * v * uRz;
        const y = evalUpperY(v, Math.abs(x) / uRx, v);
        out.set(x, y, z);
      };
      addSlope(upperSampler, 16, 5, gableHalfX * 2, 0.04, 0.98, zSign < 0);

      // Lower front & back apron slopes (v ∈ [splitV, 1])
      const lowerSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hx = THREE.MathUtils.lerp(gableHalfX, uRx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * v * uRz;
        const y = evalUpperY(v, Math.abs(x) / uRx, v);
        out.set(x, y, z);
      };
      addSlope(lowerSampler, 18, 5, uRx * 2, 0.04, 0.99, zSign < 0);

      // Chuiji gable edge ridges (upper) + Qiangji diagonal hip ridges (lower)
      for (const xSign of [-1, 1] as const) {
        const chuijiPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 4; k++) {
          const p = new THREE.Vector3();
          upperSampler(xSign > 0 ? 1 : 0, k / 4, p);
          p.y += 0.055;
          chuijiPts.push(p);
        }
        ridgeGeos.push(buildCurvedRidgeTube(chuijiPts, 0.072, 6));

        const qiangjiPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 5; k++) {
          const p = new THREE.Vector3();
          lowerSampler(xSign > 0 ? 1 : 0, k / 5, p);
          p.y += 0.068;
          qiangjiPts.push(p);
        }
        ridgeGeos.push(buildCurvedRidgeTube(qiangjiPts, 0.078, 6));
      }
    }

    // Side Weiyan slopes (t ∈ [0, 1] mapping from gableHalfX out to uRx)
    for (const xSign of [-1, 1] as const) {
      const sideSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hz = v * uRz;
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(gableHalfX, uRx, t);
        const y = evalUpperY(v, Math.abs(x) / uRx, Math.abs(z - zMid) / uRz);
        out.set(x, y, z);
      };
      addSlope(sideSampler, 12, 5, uRz * 2, 0.04, 0.99, xSign > 0);

      // Shanhua triangular gable board under upper ridge (closed vertical screen at x = ±gableHalfX)
      const shanhuaTopY = ridgeY - 0.06;
      const shanhuaBaseY = evalUpperY(splitV, gableHalfX / uRx, splitV) - 0.08;
      const shanhuaH = Math.max(0.35, shanhuaTopY - shanhuaBaseY);
      const shanhuaHalfZ = splitV * uRz;
      const shShape = new THREE.Shape();
      shShape.moveTo(-shanhuaHalfZ, 0);
      shShape.lineTo(shanhuaHalfZ, 0);
      shShape.lineTo(0, shanhuaH);
      shShape.closePath();
      const shRaw = new THREE.ExtrudeGeometry(shShape, {
        depth: 0.14,
        bevelEnabled: false,
      });
      shRaw.translate(0, 0, -0.07);
      shRaw.rotateY(Math.PI * 0.5);
      shRaw.translate(xSign * gableHalfX, shanhuaBaseY, zMid);
      gablePlasterGeos.push(prepareArchitecturalGeometry(shRaw, "planar", 1.2, 0.88));
      shRaw.dispose();
    }

    // Main Zhengji ridge + Chiwen dragon-fish finials
    const mainPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const x = THREE.MathUtils.lerp(-gableHalfX, gableHalfX, i / 8);
      const lift = evaluateFeiyanLift(Math.abs(x) / uRx, 0, feiyanLift * 0.25);
      mainPts.push(new THREE.Vector3(x, ridgeY + 0.095 + lift, zMid));
    }
    ridgeGeos.push(buildCurvedRidgeTube(mainPts, 0.105, 7));

    for (const xSign of [-1, 1] as const) {
      const cw = createChiwenFinialGeometry(spec.role === "main-hall" ? 1.05 : 0.78, xSign > 0);
      cw.translate(xSign * (gableHalfX - 0.04), ridgeY + 0.1, zMid);
      ridgeGeos.push(cw);
    }
  } else {
    // Cuanshan (四角攒尖顶)
    for (const zSign of [-1, 1] as const) {
      const samplerZ: SlopeSampler = (u, v, out) => {
        const hx = v * uRx;
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        const z = zMid + zSign * v * uRz;
        const y = evalUpperY(v, Math.abs(x) / uRx, v);
        out.set(x, y, z);
      };
      addSlope(samplerZ, 10, 7, uRx * 2, 0.04, 0.99, zSign < 0);

      for (const xSign of [-1, 1] as const) {
        const hipPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 6; k++) {
          const p = new THREE.Vector3();
          samplerZ(xSign > 0 ? 1 : 0, k / 6, p);
          p.y += 0.055;
          hipPts.push(p);
        }
        ridgeGeos.push(buildCurvedRidgeTube(hipPts, 0.068, 6));
      }
    }
    for (const xSign of [-1, 1] as const) {
      const samplerX: SlopeSampler = (u, v, out) => {
        const hz = v * uRz;
        const z = zMid + THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * v * uRx;
        const y = evalUpperY(v, v, Math.abs(z - zMid) / uRz);
        out.set(x, y, z);
      };
      addSlope(samplerX, 10, 7, uRz * 2, 0.04, 0.99, xSign > 0);
    }

    // Top gilt lotus Baoding finial
    const finial = createBaodingFinialGeometry(1.0);
    finial.translate(0, ridgeY - 0.02, zMid);
    finialGoldGeos.push(finial);
  }

  const sn = Boolean(spec.shanmenNodeNames);

  // Build merged static layers (Roof Tile Deck, Wood Wangban Soffit, Ridges, Shanhua/Gables)
  const roofDeckGeo = mergeArchitectGeos(tileDeckGeos);
  const roofDeckMesh = new THREE.Mesh(roofDeckGeo, materials.roofTile);
  roofDeckMesh.castShadow = castShadow;
  roofDeckMesh.receiveShadow = true;
  roofDeckMesh.name = sn ? "shanmen_roofTileGrey" : `${spec.id}-curved-tile-deck`;
  group.add(roofDeckMesh);
  shadowCasters.push(roofDeckMesh);
  disposables.push(roofDeckGeo);

  const wangbanGeo = mergeArchitectGeos(wangbanGeos);
  const wangbanMesh = new THREE.Mesh(wangbanGeo, materials.darkWood);
  wangbanMesh.castShadow = castShadow;
  wangbanMesh.receiveShadow = true;
  wangbanMesh.name = sn ? "shanmen_timberDark" : `${spec.id}-wangban-soffit`;
  group.add(wangbanMesh);
  shadowCasters.push(wangbanMesh);
  disposables.push(wangbanGeo);

  if (ridgeGeos.length > 0) {
    const ridgeGeo = mergeArchitectGeos(ridgeGeos);
    const ridgeMesh = new THREE.Mesh(ridgeGeo, materials.ridgeTrim);
    ridgeMesh.castShadow = castShadow;
    ridgeMesh.receiveShadow = true;
    ridgeMesh.name = sn ? "shanmen_ridgeTrim" : `${spec.id}-curved-ridges`;
    group.add(ridgeMesh);
    shadowCasters.push(ridgeMesh);
    disposables.push(ridgeGeo);
  }

  if (gablePlasterGeos.length > 0) {
    const gableGeo = mergeArchitectGeos(gablePlasterGeos);
    const gableMesh = new THREE.Mesh(gableGeo, materials.plaster);
    gableMesh.castShadow = castShadow;
    gableMesh.receiveShadow = true;
    gableMesh.name = sn ? "shanmen_plasterOchre" : `${spec.id}-shanhua-gables`;
    group.add(gableMesh);
    shadowCasters.push(gableMesh);
    disposables.push(gableGeo);
  }

  if (gableWoodGeos.length > 0) {
    const gwGeo = mergeArchitectGeos(gableWoodGeos);
    const gwMesh = new THREE.Mesh(gwGeo, materials.crimsonWood);
    gwMesh.castShadow = castShadow;
    gwMesh.receiveShadow = true;
    gwMesh.name = sn ? "shanmen_timberCrimson" : `${spec.id}-double-eave-waist`;
    group.add(gwMesh);
    shadowCasters.push(gwMesh);
    disposables.push(gwGeo);
  }

  if (finialGoldGeos.length > 0) {
    const fgGeo = mergeArchitectGeos(finialGoldGeos);
    const fgMesh = new THREE.Mesh(fgGeo, materials.gildedGold);
    fgMesh.castShadow = castShadow;
    fgMesh.receiveShadow = true;
    fgMesh.name = sn ? "shanmen_gildedGold" : `${spec.id}-baoding-finial`;
    group.add(fgMesh);
    shadowCasters.push(fgMesh);
    disposables.push(fgGeo);
  }

  // 4.5 Instanced 3D Roof Tiles (Tongwa + Wadang + Dishui) + Curved Eave Rafters wrapped in LOD!
  const tileLod = new THREE.LOD();
  tileLod.name = `${spec.id}-tiles-lod`;
  tileLod.position.set(0, eaveY, zMid);

  const lod0Detail = new THREE.Group();
  const lod1LowDetail = new THREE.Group();
  // Offset children back by (-0, -eaveY, -zMid) so LOD center aligns accurately with roof center
  lod0Detail.position.set(0, -eaveY, -zMid);
  lod1LowDetail.position.set(0, -eaveY, -zMid);

  const populateInstanced = (
    protoGeo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: TilePlacement[],
    name: string,
    useToneVariation: boolean,
    cast: boolean,
  ) => {
    if (items.length === 0) {
      protoGeo.dispose();
      return null;
    }
    const inst = new THREE.InstancedMesh(protoGeo, mat, items.length);
    inst.name = name;
    const mtx = new THREE.Matrix4();
    const col = new THREE.Color();
    items.forEach((it, idx) => {
      mtx.compose(it.pos, it.quat, it.scale);
      inst.setMatrixAt(idx, mtx);
      if (useToneVariation) {
        const shade = 0.88 + (it.toneSeed - 0.5) * 0.22;
        col.setRGB(shade, shade + 0.01, shade + 0.02);
        inst.setColorAt(idx, col);
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = cast;
    inst.receiveShadow = true;
    disposables.push(protoGeo);
    if (cast) shadowCasters.push(inst);
    return inst;
  };

  // Barrel tile unit (semi-cylinder rib along Y of height 1)
  const tongwaRaw = new THREE.CylinderGeometry(0.042, 0.044, 1, 6, 1, true, -Math.PI * 0.5, Math.PI);
  const tongwaProto = prepareArchitecturalGeometry(tongwaRaw, "planar", 0.65, 0.96);
  if (tongwaProto !== tongwaRaw) tongwaRaw.dispose();
  const tongwaInst = populateInstanced(
    tongwaProto,
    materials.roofTile,
    tongwaList,
    sn ? "shanmen_roofTileGrey" : `${spec.id}-tongwa-ribs`,
    true,
    false,
  );
  if (tongwaInst) lod0Detail.add(tongwaInst);

  // Wadang lotus-stamped circular eave drip end
  const wadangRaw = new THREE.CylinderGeometry(0.054, 0.054, 0.042, 8);
  const wadangProto = prepareArchitecturalGeometry(wadangRaw, "planar", 0.4, 0.98);
  if (wadangProto !== wadangRaw) wadangRaw.dispose();
  const wadangInst = populateInstanced(
    wadangProto,
    materials.ridgeTrim,
    wadangList,
    sn ? "shanmen_ridgeTrim" : `${spec.id}-wadang-eave-caps`,
    true,
    false,
  );
  if (wadangInst) lod0Detail.add(wadangInst);

  // Dishui triangular lipped drip tile
  const dishuiRaw = new THREE.ConeGeometry(0.056, 0.085, 3);
  dishuiRaw.rotateX(-Math.PI * 0.45);
  const dishuiProto = prepareArchitecturalGeometry(dishuiRaw, "planar", 0.4, 0.96);
  if (dishuiProto !== dishuiRaw) dishuiRaw.dispose();
  const dishuiInst = populateInstanced(
    dishuiProto,
    materials.ridgeTrim,
    dishuiList,
    sn ? "shanmen_ridgeTrim" : `${spec.id}-dishui-drips`,
    true,
    false,
  );
  if (dishuiInst) lod0Detail.add(dishuiInst);

  // Projecting eave rafters (chuanzi) under curved soffit
  const rafterRaw = new THREE.CylinderGeometry(0.036, 0.036, 1, 6);
  const rafterProto = prepareArchitecturalGeometry(rafterRaw, "vertical", 0.85, 0.88);
  if (rafterProto !== rafterRaw) rafterRaw.dispose();
  const rafterInst = populateInstanced(
    rafterProto,
    materials.darkWood,
    rafterList,
    sn ? "shanmen_timberDark" : `${spec.id}-eave-rafters`,
    false,
    castShadow,
  );
  if (rafterInst) lod0Detail.add(rafterInst);

  // LOD1 keeps lightweight perimeter eave drip band (~28m+ distance saves thousands of tile triangles)
  const eaveTrimBand = makeOrientedBox(
    uRx * 2 + 0.08,
    0.06,
    uRz * 2 + 0.08,
    0,
    eaveY + 0.02,
    zMid,
    "planar",
    0,
    0,
    0,
    1.2,
    0.9,
  );
  const lod1TrimMesh = new THREE.Mesh(eaveTrimBand, materials.ridgeTrim);
  if (sn) lod1TrimMesh.name = "shanmen_ridgeTrim";
  lod1LowDetail.add(lod1TrimMesh);
  disposables.push(eaveTrimBand);

  tileLod.addLevel(lod0Detail, 0);
  tileLod.addLevel(lod1LowDetail, 30);
  group.add(tileLod);
  lodNodes.push(tileLod);

  return {
    group,
    lodNodes,
    shadowCasters,
    rafterCount: rafterList.length,
    tileInstanceCount: tongwaList.length + wadangList.length + dishuiList.length,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
