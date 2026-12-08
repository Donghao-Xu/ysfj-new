import * as THREE from "three";
import type {
  CollisionProxy,
  GroundSurfaceZone,
  WalkableAreaRegion,
} from "@/spatial/spatialCollisionConfig";

export type XZPoint = [number, number];
export type XYZPoint = [number, number, number];

export type UnifiedStairFlightParams = {
  id: string;
  label: string;
  start: XYZPoint;
  end: XYZPoint;
  width: number;
  stepCount: number;
  topBias?: number;
  withCheeks?: boolean;
  cheekWidth?: number;
  cheekAboveTread?: number;
  skirtDepth?: number;
  withEndPiers?: boolean;
  pierHeightAboveCheek?: number;
};

export type BuiltUnifiedStairFlight = {
  treadGeos: THREE.BufferGeometry[];
  riserGeos: THREE.BufferGeometry[];
  cheekGeos: THREE.BufferGeometry[];
  pierGeos: THREE.BufferGeometry[];
};

export type PolygonalLandingParams = {
  id: string;
  label: string;
  /** Convex polygon boundary in XZ (auto-sorted CCW) */
  points: XZPoint[];
  topY: number;
  thickness?: number;
  /** Optional indices [edgeIndex] in sorted polygon where outer stone curb is placed */
  curbEdgeFilter?: (edgeMid: XZPoint, edgeNormalOut: XZPoint) => boolean;
  curbWidth?: number;
  curbHeight?: number;
};

export type BuiltPolygonalLanding = {
  topGeo: THREE.BufferGeometry;
  baseSkirtGeo: THREE.BufferGeometry;
  curbGeos: THREE.BufferGeometry[];
  sortedPoints: XZPoint[];
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function finalizeGeometryWithWorldUVs(
  positions: number[],
  tileMeters = 1.2,
): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const norm = g.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.15, tileMeters);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = pos.getX(i) * inv;
      uv[i * 2 + 1] = pos.getZ(i) * inv;
    } else if (ax >= ay && ax >= az) {
      uv[i * 2] = pos.getZ(i) * inv;
      uv[i * 2 + 1] = pos.getY(i) * inv;
    } else {
      uv[i * 2] = pos.getX(i) * inv;
      uv[i * 2 + 1] = pos.getY(i) * inv;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

function pushOrientedQuad(
  positions: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  expectedNormal: THREE.Vector3,
) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const cross = new THREE.Vector3().crossVectors(ab, ac);
  if (cross.dot(expectedNormal) >= 0) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    positions.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
  } else {
    positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    positions.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
  }
}

function pushOrientedTri(
  positions: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  expectedNormal: THREE.Vector3,
) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const cross = new THREE.Vector3().crossVectors(ab, ac);
  if (cross.dot(expectedNormal) >= 0) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  } else {
    positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
  }
}

/**
 * 构建闭合 6 面斜坡棱柱垂带石（垂带前后严格垂直裁剪于起止端面，杜绝旋转 Box 产生的斜尖角与突刺）
 */
function buildSlopedPrismCheek(
  sx: number,
  sz: number,
  tx: number,
  tz: number,
  rx: number,
  rz: number,
  latInner: number,
  latOuter: number,
  horizLen: number,
  yBotStart: number,
  yBotEnd: number,
  yTopStart: number,
  yTopEnd: number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const pt = (u: number, y: number, lat: number) =>
    new THREE.Vector3(sx + tx * u + rx * lat, y, sz + tz * u + rz * lat);

  const iBL = pt(0, yBotStart, latInner);
  const iBR = pt(horizLen, yBotEnd, latInner);
  const iTR = pt(horizLen, yTopEnd, latInner);
  const iTL = pt(0, yTopStart, latInner);

  const oBL = pt(0, yBotStart, latOuter);
  const oBR = pt(horizLen, yBotEnd, latOuter);
  const oTR = pt(horizLen, yTopEnd, latOuter);
  const oTL = pt(0, yTopStart, latOuter);

  const sideSign = latOuter > latInner ? 1 : -1;
  const nInner = new THREE.Vector3(-rx * sideSign, 0, -rz * sideSign);
  const nOuter = new THREE.Vector3(rx * sideSign, 0, rz * sideSign);
  const nStart = new THREE.Vector3(-tx, 0, -tz);
  const nEnd = new THREE.Vector3(tx, 0, tz);
  const nTop = new THREE.Vector3(0, 1, 0);
  const nBot = new THREE.Vector3(0, -1, 0);

  pushOrientedQuad(pos, iBL, iBR, iTR, iTL, nInner);
  pushOrientedQuad(pos, oBL, oTL, oTR, oBR, nOuter);
  pushOrientedQuad(pos, iTL, iTR, oTR, oTL, nTop);
  pushOrientedQuad(pos, iBL, oBL, oBR, iBR, nBot);
  pushOrientedQuad(pos, iBL, iTL, oTL, oBL, nStart);
  pushOrientedQuad(pos, iBR, oBR, oTR, iTR, nEnd);

  return finalizeGeometryWithWorldUVs(pos, 1.1);
}

/**
 * 统一参量石阶生成器（无斑马条纹、凸沿踏石顶面纯平精准落点、踢面退台零重面、垂直端面垂带石、实心块石护基）
 */
export function buildUnifiedStairFlight(
  opts: UnifiedStairFlightParams,
): BuiltUnifiedStairFlight {
  const topBias = opts.topBias ?? 0;
  // Normalize direction so flight always rises from start -> end
  const swapped = opts.end[1] < opts.start[1];
  const low: XYZPoint = swapped ? [...opts.end] : [...opts.start];
  const high: XYZPoint = swapped ? [...opts.start] : [...opts.end];

  const dx = high[0] - low[0];
  const dy = high[1] - low[1];
  const dz = high[2] - low[2];
  const horizLen = Math.hypot(dx, dz);
  const stepCount = Math.max(1, opts.stepCount);
  if (horizLen < 0.05) {
    return { treadGeos: [], riserGeos: [], cheekGeos: [], pierGeos: [] };
  }

  const tx = dx / horizLen;
  const tz = dz / horizLen;
  // Right unit vector in XZ looking along +T
  const rx = -tz;
  const rz = tx;
  const halfW = opts.width * 0.5;
  const treadLen = horizLen / stepCount;
  const riserH = dy / stepCount;

  const treadSlabThick = Math.min(0.052, Math.max(0.028, riserH * 0.42));
  const noseOverhang = Math.min(0.016, treadLen * 0.08);
  const skirtDepth = opts.skirtDepth ?? 0.36;

  const treadPos: number[] = [];
  const riserPos: number[] = [];
  const pt = (u: number, y: number, lat: number) =>
    new THREE.Vector3(low[0] + tx * u + rx * lat, y, low[2] + tz * u + rz * lat);

  const nUp = new THREE.Vector3(0, 1, 0);
  const nDown = new THREE.Vector3(0, -1, 0);
  const nFront = new THREE.Vector3(-tx, 0, -tz);
  const nBack = new THREE.Vector3(tx, 0, tz);
  const nLeft = new THREE.Vector3(-rx, 0, -rz);
  const nRight = new THREE.Vector3(rx, 0, rz);

  for (let i = 0; i < stepCount; i++) {
    const u0 = i * treadLen;
    const u1 = (i + 1) * treadLen;
    const yPrevTop = low[1] + i * riserH + topBias;
    const yTop = low[1] + (i + 1) * riserH + topBias;
    const ySlabBot = yTop - treadSlabThick;
    const uSlabFront = u0 - noseOverhang;

    // 1. Clean horizontal granite tread slab (exact flat yTop across full usable tread span)
    const tFL = pt(uSlabFront, yTop, -halfW);
    const tFR = pt(uSlabFront, yTop, halfW);
    const tBL = pt(u1, yTop, -halfW);
    const tBR = pt(u1, yTop, halfW);

    const bFL = pt(uSlabFront, ySlabBot, -halfW);
    const bFR = pt(uSlabFront, ySlabBot, halfW);
    const bBL = pt(u1, ySlabBot, -halfW);
    const bBR = pt(u1, ySlabBot, halfW);

    pushOrientedQuad(treadPos, tFL, tFR, tBR, tBL, nUp);
    pushOrientedQuad(treadPos, tFL, bFL, bFR, tFR, nFront);
    pushOrientedQuad(treadPos, bFL, bBL, bBR, bFR, nDown);
    pushOrientedQuad(treadPos, tFL, tBL, bBL, bFL, nLeft);
    pushOrientedQuad(treadPos, tFR, bFR, bBR, tBR, nRight);
    if (i === stepCount - 1) {
      pushOrientedQuad(treadPos, tBL, tBR, bBR, bBL, nBack);
    }

    // 2. Recessed ashlar riser block strictly beneath tread slab (zero coplanar Z-fighting)
    const riserBotY = i === 0 ? yPrevTop - skirtDepth : yPrevTop - 0.015;
    if (ySlabBot > riserBotY + 0.004) {
      const rFL = pt(u0, ySlabBot, -halfW);
      const rFR = pt(u0, ySlabBot, halfW);
      const rBL = pt(u0, riserBotY, -halfW);
      const rBR = pt(u0, riserBotY, halfW);
      pushOrientedQuad(riserPos, rFL, rBL, rBR, rFR, nFront);
    }
  }

  // 3. Solid watertight under-carriage wedge supporting entire flight below step undersides
  const baseStartBot = low[1] + topBias - skirtDepth;
  const baseEndBot = high[1] + topBias - skirtDepth;
  const baseStartTop = low[1] + topBias + riserH - treadSlabThick;
  const baseEndTop = high[1] + topBias - treadSlabThick;
  const uStartBL = pt(0, baseStartBot, -halfW);
  const uStartBR = pt(0, baseStartBot, halfW);
  const uStartTL = pt(0, baseStartTop, -halfW);
  const uStartTR = pt(0, baseStartTop, halfW);
  const uEndBL = pt(horizLen, baseEndBot, -halfW);
  const uEndBR = pt(horizLen, baseEndBot, halfW);
  const uEndTL = pt(horizLen, baseEndTop, -halfW);
  const uEndTR = pt(horizLen, baseEndTop, halfW);

  pushOrientedQuad(riserPos, uStartBL, uStartTL, uEndTL, uEndBL, nLeft);
  pushOrientedQuad(riserPos, uStartBR, uEndBR, uEndTR, uStartTR, nRight);
  pushOrientedQuad(riserPos, uStartBL, uEndBL, uEndBR, uStartBR, nDown);
  pushOrientedQuad(riserPos, uEndBL, uEndTL, uEndTR, uEndBR, nBack);

  const treadGeos = [finalizeGeometryWithWorldUVs(treadPos, 1.15)];
  const riserGeos = [finalizeGeometryWithWorldUVs(riserPos, 1.15)];
  const cheekGeos: THREE.BufferGeometry[] = [];
  const pierGeos: THREE.BufferGeometry[] = [];

  if (opts.withCheeks !== false) {
    const cheekW = opts.cheekWidth ?? 0.24;
    const cheekAbove = opts.cheekAboveTread ?? 0.14;
    const yBot0 = low[1] + topBias - Math.min(0.28, skirtDepth * 0.85);
    const yBot1 = high[1] + topBias - Math.min(0.28, skirtDepth * 0.85);
    const yTop0 = low[1] + topBias + riserH + cheekAbove;
    const yTop1 = high[1] + topBias + cheekAbove;
    const gap = 0.002;
    const cheekStartX = low[0] - tx * noseOverhang;
    const cheekStartZ = low[2] - tz * noseOverhang;
    const cheekLen = horizLen + noseOverhang;

    for (const side of [-1, 1] as const) {
      const latInner = side * (halfW + gap);
      const latOuter = side * (halfW + gap + cheekW);
      cheekGeos.push(
        buildSlopedPrismCheek(
          cheekStartX,
          cheekStartZ,
          tx,
          tz,
          rx,
          rz,
          latInner,
          latOuter,
          cheekLen,
          yBot0,
          yBot1,
          yTop0,
          yTop1,
        ),
      );

      if (opts.withEndPiers) {
        const pierExtra = opts.pierHeightAboveCheek ?? 0.08;
        const pierLen = Math.min(0.26, cheekW * 1.05);
        pierGeos.push(
          buildSlopedPrismCheek(
            cheekStartX,
            cheekStartZ,
            tx,
            tz,
            rx,
            rz,
            latInner,
            latOuter,
            pierLen,
            yBot0,
            yBot0,
            yTop0 + pierExtra,
            yTop0 + pierExtra,
          ),
        );
      }
    }
  }

  return { treadGeos, riserGeos, cheekGeos, pierGeos };
}

export function sortPolygonCCW(rawPoints: XZPoint[]): XZPoint[] {
  let cx = 0;
  let cz = 0;
  for (const [px, pz] of rawPoints) {
    cx += px;
    cz += pz;
  }
  cx /= Math.max(1, rawPoints.length);
  cz /= Math.max(1, rawPoints.length);

  const unique: XZPoint[] = [];
  const sorted = [...rawPoints].sort(
    (a, b) => Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx),
  );
  for (const p of sorted) {
    const prev = unique[unique.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.02) {
      unique.push([p[0], p[1]]);
    }
  }
  if (unique.length >= 2) {
    const first = unique[0];
    const last = unique[unique.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.02) {
      unique.pop();
    }
  }
  return unique;
}

/**
 * 构建凸多边形歇脚坪 / 转角平台（与起止阶道垂直边缘零缝零重叠对接，并可沿非通道外缘生成与垂带石等高收口石缘）
 */
export function buildMiteredLandingPolygon(
  opts: PolygonalLandingParams,
): BuiltPolygonalLanding {
  const rawSorted = sortPolygonCCW(opts.points);
  // Collapse micro-chamfers (<0.08m) so turn curbs never generate tiny protruding slivers
  const pts: XZPoint[] = [];
  for (const p of rawSorted) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.08) {
      pts.push(p);
    }
  }
  if (pts.length >= 3) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.08) {
      pts.pop();
    }
  }

  const thickness = opts.thickness ?? 0.36;
  const topY = opts.topY;
  const botY = topY - thickness;

  let cx = 0;
  let cz = 0;
  for (const [px, pz] of pts) {
    cx += px;
    cz += pz;
  }
  cx /= Math.max(1, pts.length);
  cz /= Math.max(1, pts.length);

  const topPos: number[] = [];
  const basePos: number[] = [];
  const nUp = new THREE.Vector3(0, 1, 0);
  const nDown = new THREE.Vector3(0, -1, 0);
  const cTop = new THREE.Vector3(cx, topY, cz);
  const cBot = new THREE.Vector3(cx, botY, cz);

  const curbGeos: THREE.BufferGeometry[] = [];
  const curbW = opts.curbWidth ?? 0.24;
  const curbH = opts.curbHeight ?? 0.14;
  const innerOff = 0.002;
  const outerOff = curbW + innerOff;
  const nVerts = pts.length;

  type EdgeInfo = {
    a: XZPoint;
    b: XZPoint;
    tx: number;
    tz: number;
    nx: number;
    nz: number;
    len: number;
    hasCurb: boolean;
  };
  const edges: EdgeInfo[] = [];

  for (let i = 0; i < nVerts; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % nVerts];
    const aT = new THREE.Vector3(a[0], topY, a[1]);
    const bT = new THREE.Vector3(b[0], topY, b[1]);
    const aB = new THREE.Vector3(a[0], botY, a[1]);
    const bB = new THREE.Vector3(b[0], botY, b[1]);

    pushOrientedTri(topPos, cTop, aT, bT, nUp);
    pushOrientedTri(basePos, cBot, bB, aB, nDown);

    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const eLen = Math.hypot(ex, ez) || 1;
    let nx = ez / eLen;
    let nz = -ex / eLen;
    const midX = (a[0] + b[0]) * 0.5;
    const midZ = (a[1] + b[1]) * 0.5;
    if ((midX - cx) * nx + (midZ - cz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    pushOrientedQuad(basePos, aB, bB, bT, aT, new THREE.Vector3(nx, 0, nz));

    const hasCurb =
      eLen >= 0.18 &&
      Boolean(opts.curbEdgeFilter && opts.curbEdgeFilter([midX, midZ], [nx, nz]));
    edges.push({
      a,
      b,
      tx: ex / eLen,
      tz: ez / eLen,
      nx,
      nz,
      len: eLen,
      hasCurb,
    });
  }

  // Intersect two offset rays for clean corner mitering between adjacent curbed edges
  const miterCorner = (
    p: XZPoint,
    n1: XZPoint,
    n2: XZPoint,
    offsetDist: number,
  ): XZPoint => {
    let bx = n1[0] + n2[0];
    let bz = n1[1] + n2[1];
    const bLen = Math.hypot(bx, bz);
    if (bLen < 1e-4) {
      return [p[0] + n1[0] * offsetDist, p[1] + n1[1] * offsetDist];
    }
    bx /= bLen;
    bz /= bLen;
    const cosHalf = bx * n1[0] + bz * n1[1];
    const scale = cosHalf > 0.35 ? Math.min(2.1, 1 / cosHalf) : 1.0;
    return [p[0] + bx * offsetDist * scale, p[1] + bz * offsetDist * scale];
  };

  for (let i = 0; i < nVerts; i++) {
    const cur = edges[i];
    if (!cur.hasCurb) continue;
    const prev = edges[(i - 1 + nVerts) % nVerts];
    const next = edges[(i + 1) % nVerts];

    const iStartXZ: XZPoint = prev.hasCurb
      ? miterCorner(cur.a, [prev.nx, prev.nz], [cur.nx, cur.nz], innerOff)
      : [cur.a[0] + cur.nx * innerOff, cur.a[1] + cur.nz * innerOff];
    const oStartXZ: XZPoint = prev.hasCurb
      ? miterCorner(cur.a, [prev.nx, prev.nz], [cur.nx, cur.nz], outerOff)
      : [cur.a[0] + cur.nx * outerOff, cur.a[1] + cur.nz * outerOff];

    const iEndXZ: XZPoint = next.hasCurb
      ? miterCorner(cur.b, [cur.nx, cur.nz], [next.nx, next.nz], innerOff)
      : [cur.b[0] + cur.nx * innerOff, cur.b[1] + cur.nz * innerOff];
    const oEndXZ: XZPoint = next.hasCurb
      ? miterCorner(cur.b, [cur.nx, cur.nz], [next.nx, next.nz], outerOff)
      : [cur.b[0] + cur.nx * outerOff, cur.b[1] + cur.nz * outerOff];

    const cTopY = topY + curbH;
    const iBL = new THREE.Vector3(iStartXZ[0], botY, iStartXZ[1]);
    const iBR = new THREE.Vector3(iEndXZ[0], botY, iEndXZ[1]);
    const iTR = new THREE.Vector3(iEndXZ[0], cTopY, iEndXZ[1]);
    const iTL = new THREE.Vector3(iStartXZ[0], cTopY, iStartXZ[1]);
    const oBL = new THREE.Vector3(oStartXZ[0], botY, oStartXZ[1]);
    const oBR = new THREE.Vector3(oEndXZ[0], botY, oEndXZ[1]);
    const oTR = new THREE.Vector3(oEndXZ[0], cTopY, oEndXZ[1]);
    const oTL = new THREE.Vector3(oStartXZ[0], cTopY, oStartXZ[1]);

    const cPos: number[] = [];
    const nInner = new THREE.Vector3(-cur.nx, 0, -cur.nz);
    const nOuter = new THREE.Vector3(cur.nx, 0, cur.nz);
    const nStart = new THREE.Vector3(-cur.tx, 0, -cur.tz);
    const nEnd = new THREE.Vector3(cur.tx, 0, cur.tz);
    pushOrientedQuad(cPos, iBL, iBR, iTR, iTL, nInner);
    pushOrientedQuad(cPos, oBL, oTL, oTR, oBR, nOuter);
    pushOrientedQuad(cPos, iTL, iTR, oTR, oTL, nUp);
    pushOrientedQuad(cPos, iBL, oBL, oBR, iBR, nDown);
    pushOrientedQuad(cPos, iBL, iTL, oTL, oBL, nStart);
    pushOrientedQuad(cPos, iBR, oBR, oTR, iTR, nEnd);
    curbGeos.push(finalizeGeometryWithWorldUVs(cPos, 1.1));
  }

  return {
    topGeo: finalizeGeometryWithWorldUVs(topPos, 1.35),
    baseSkirtGeo: finalizeGeometryWithWorldUVs(basePos, 1.2),
    curbGeos,
    sortedPoints: pts,
  };
}

/**
 * 裁剪凸多边形于直线半平面 `(X - P) · N >= 0` 内（Sutherland-Hodgman 单半平面裁剪，确保转角平台与阶道零重叠）
 */
function clipConvexPolygonByHalfPlane(
  poly: XZPoint[],
  px: number,
  pz: number,
  nx: number,
  nz: number,
): XZPoint[] {
  if (poly.length < 3) return [];
  const out: XZPoint[] = [];
  const signedDist = (v: XZPoint) => (v[0] - px) * nx + (v[1] - pz) * nz;
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const next = poly[(i + 1) % poly.length];
    const d0 = signedDist(cur);
    const d1 = signedDist(next);
    const in0 = d0 >= -1e-5;
    const in1 = d1 >= -1e-5;
    if (in0 && in1) {
      out.push(next);
    } else if (in0 && !in1) {
      const t = d0 / (d0 - d1 || 1e-9);
      out.push([cur[0] + (next[0] - cur[0]) * t, cur[1] + (next[1] - cur[1]) * t]);
    } else if (!in0 && in1) {
      const t = d0 / (d0 - d1 || 1e-9);
      out.push([cur[0] + (next[0] - cur[0]) * t, cur[1] + (next[1] - cur[1]) * t]);
      out.push(next);
    }
  }
  return out;
}

/**
 * 沿任意起点与终点生成分段式山林木护栏与花岗岩柱础（平平台段水平、梯级段随坡度，不再斜穿平台）
 */
export function buildSegmentedHandrail(
  start: XYZPoint,
  end: XYZPoint,
  offsetSide: number,
  topBias: number,
  woodGeos: THREE.BufferGeometry[],
  stonePostGeos: THREE.BufferGeometry[],
  placedPostKeys?: Set<string>,
) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horizLen = Math.hypot(dx, dz);
  if (horizLen < 0.35) return;
  const yaw = Math.atan2(dx, dz);
  const nx = Math.cos(yaw);
  const nz = -Math.sin(yaw);
  const pitch = -Math.atan2(dy, horizLen);
  const totalLen = Math.max(0.24, Math.hypot(horizLen, dy) - 0.04);

  const railX = (start[0] + end[0]) * 0.5 + nx * offsetSide;
  const railZ = (start[2] + end[2]) * 0.5 + nz * offsetSide;
  const railY = (start[1] + end[1]) * 0.5 + topBias;

  const applyUV = (g: THREE.BufferGeometry, tile = 0.8) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    const pos = nonIdx.attributes.position as THREE.BufferAttribute;
    const norm = nonIdx.attributes.normal as THREE.BufferAttribute;
    const uv = new Float32Array(pos.count * 2);
    const inv = 1 / tile;
    for (let i = 0; i < pos.count; i++) {
      const ax = Math.abs(norm.getX(i));
      const ay = Math.abs(norm.getY(i));
      const az = Math.abs(norm.getZ(i));
      if (ay >= ax && ay >= az) {
        uv[i * 2] = pos.getX(i) * inv;
        uv[i * 2 + 1] = pos.getZ(i) * inv;
      } else if (ax >= ay && ax >= az) {
        uv[i * 2] = pos.getZ(i) * inv;
        uv[i * 2 + 1] = pos.getY(i) * inv;
      } else {
        uv[i * 2] = pos.getX(i) * inv;
        uv[i * 2 + 1] = pos.getY(i) * inv;
      }
    }
    nonIdx.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
    return nonIdx;
  };

  for (const hOff of [0.88, 0.5]) {
    const bar = new THREE.BoxGeometry(0.08, 0.075, totalLen);
    bar.rotateX(pitch);
    bar.rotateY(yaw);
    bar.translate(railX, railY + hOff, railZ);
    woodGeos.push(applyUV(bar, 0.8));
  }

  const postCount = Math.max(2, Math.round(horizLen / 2.2) + 1);
  for (let i = 0; i < postCount; i++) {
    const t = i / (postCount - 1);
    const px = start[0] + dx * t + nx * offsetSide;
    const py = start[1] + dy * t + topBias;
    const pz = start[2] + dz * t + nz * offsetSide;
    const key = `${Math.round(px * 10)}:${Math.round(py * 10)}:${Math.round(pz * 10)}`;
    if (placedPostKeys) {
      if (placedPostKeys.has(key)) continue;
      placedPostKeys.add(key);
    }

    const post = new THREE.BoxGeometry(0.11, 0.96, 0.11);
    post.rotateY(yaw);
    post.translate(px, py + 0.48, pz);
    woodGeos.push(applyUV(post, 0.7));

    const sock = new THREE.BoxGeometry(0.18, 0.22, 0.18);
    sock.rotateY(yaw);
    sock.translate(px, py + 0.11, pz);
    stonePostGeos.push(applyUV(sock, 0.7));
  }
}

export type V74RoadRampSpec = {
  id: string;
  roadId: string;
  label: string;
  start: XYZPoint;
  end: XYZPoint;
  width: number;
  curbWidth: number;
  curbHeight: number;
};

/**
 * 构建闭合斜坡山道石板与两侧垂直端面收口石缘（无斜向突刺，与平台/石阶零缝对接）
 */
export function buildSlopedRampDeckAndCurbs(opts: V74RoadRampSpec): {
  deckGeo: THREE.BufferGeometry;
  skirtGeo: THREE.BufferGeometry;
  curbGeos: THREE.BufferGeometry[];
} {
  const { start, end, width, curbWidth, curbHeight } = opts;
  const dx = end[0] - start[0];
  const dz = end[2] - start[2];
  const horizLen = Math.hypot(dx, dz);
  if (horizLen < 0.05) {
    const empty = new THREE.BufferGeometry();
    return { deckGeo: empty, skirtGeo: empty.clone(), curbGeos: [] };
  }
  const tx = dx / horizLen;
  const tz = dz / horizLen;
  const rx = -tz;
  const rz = tx;
  const halfW = width * 0.5;
  const deckThick = 0.08;
  const skirtDepth = 0.36;

  const pt = (u: number, y: number, lat: number) =>
    new THREE.Vector3(start[0] + tx * u + rx * lat, y, start[2] + tz * u + rz * lat);

  const nTop = new THREE.Vector3(0, 1, 0);
  const nDown = new THREE.Vector3(0, -1, 0);
  const nStart = new THREE.Vector3(-tx, 0, -tz);
  const nEnd = new THREE.Vector3(tx, 0, tz);
  const nLeft = new THREE.Vector3(-rx, 0, -rz);
  const nRight = new THREE.Vector3(rx, 0, rz);

  // Subdivide deck longitudinally every ~1.2m so granite stone texture + lighting read naturally
  const segs = Math.max(1, Math.round(horizLen / 1.25));
  const deckPos: number[] = [];
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const u0 = t0 * horizLen;
    const u1 = t1 * horizLen;
    const y0 = start[1] + (end[1] - start[1]) * t0;
    const y1 = start[1] + (end[1] - start[1]) * t1;
    const tFL = pt(u0, y0, -halfW);
    const tFR = pt(u0, y0, halfW);
    const tBL = pt(u1, y1, -halfW);
    const tBR = pt(u1, y1, halfW);
    const bFL = pt(u0, y0 - deckThick, -halfW);
    const bFR = pt(u0, y0 - deckThick, halfW);
    const bBL = pt(u1, y1 - deckThick, -halfW);
    const bBR = pt(u1, y1 - deckThick, halfW);
    pushOrientedQuad(deckPos, tFL, tFR, tBR, tBL, nTop);
    pushOrientedQuad(deckPos, bFL, bBL, bBR, bFR, nDown);
    pushOrientedQuad(deckPos, tFL, tBL, bBL, bFL, nLeft);
    pushOrientedQuad(deckPos, tFR, bFR, bBR, tBR, nRight);
    if (i === 0) pushOrientedQuad(deckPos, tFL, bFL, bFR, tFR, nStart);
    if (i === segs - 1) pushOrientedQuad(deckPos, tBL, tBR, bBR, bBL, nEnd);
  }

  // Watertight stone under-skirt beneath ramp
  const sPos: number[] = [];
  const sTL = pt(0, start[1] - deckThick, -halfW);
  const sTR = pt(0, start[1] - deckThick, halfW);
  const eTL = pt(horizLen, end[1] - deckThick, -halfW);
  const eTR = pt(horizLen, end[1] - deckThick, halfW);
  const sBL = pt(0, start[1] - skirtDepth, -halfW);
  const sBR = pt(0, start[1] - skirtDepth, halfW);
  const eBL = pt(horizLen, end[1] - skirtDepth, -halfW);
  const eBR = pt(horizLen, end[1] - skirtDepth, halfW);
  pushOrientedQuad(sPos, sBL, sTL, eTL, eBL, nLeft);
  pushOrientedQuad(sPos, sBR, eBR, eTR, sTR, nRight);
  pushOrientedQuad(sPos, sBL, eBL, eBR, sBR, nDown);
  pushOrientedQuad(sPos, sBL, sBR, sTR, sTL, nStart);
  pushOrientedQuad(sPos, eBL, eTL, eTR, eBR, nEnd);

  const curbGeos: THREE.BufferGeometry[] = [];
  const gap = 0.002;
  for (const side of [-1, 1] as const) {
    curbGeos.push(
      buildSlopedPrismCheek(
        start[0],
        start[2],
        tx,
        tz,
        rx,
        rz,
        side * (halfW + gap),
        side * (halfW + gap + curbWidth),
        horizLen,
        start[1] - 0.28,
        end[1] - 0.28,
        start[1] + curbHeight,
        end[1] + curbHeight,
      ),
    );
  }

  return {
    deckGeo: finalizeGeometryWithWorldUVs(deckPos, 1.25),
    skirtGeo: finalizeGeometryWithWorldUVs(sPos, 1.2),
    curbGeos,
  };
}

// ============================================================================
// SSOT 道路阶梯、歇脚坪、转角平台与山道走廊数据定义（渲染、地形、碰撞共用唯一数据源）
// ============================================================================

export type V74RoadFlightSpec = {
  id: string;
  roadId: string;
  label: string;
  start: XYZPoint;
  end: XYZPoint;
  width: number;
  stepCount: number;
  topBias: number;
  cheekWidth: number;
  cheekAboveTread: number;
  hasHandrails: boolean;
};

export type V74RoadLandingSpec = {
  id: string;
  roadId: string;
  label: string;
  points: XZPoint[];
  topY: number;
  curbWidth: number;
  curbHeight: number;
  entryNormalHint?: XZPoint;
  exitNormalHint?: XZPoint;
  spurNormalHint?: XZPoint;
  openAllEdges?: boolean;
};

export type V74RoadRibbonSpec = {
  id: string;
  roadId: string;
  points: XYZPoint[];
  width: number;
  topOffsetY: number;
  thickness?: number;
};

function createMiteredTurnLandingPoints(
  cornerXZ: XZPoint,
  inStartXZ: XZPoint,
  outEndXZ: XZPoint,
  setbackIn: number,
  setbackOut: number,
  padHalfSpan: number,
  spurOption?: { targetXZ: XZPoint; setbackSpur: number },
): {
  points: XZPoint[];
  pIn: XZPoint;
  pOut: XZPoint;
  pSpur?: XZPoint;
  uIn: XZPoint;
  uOut: XZPoint;
  uSpur?: XZPoint;
} {
  const dxIn = cornerXZ[0] - inStartXZ[0];
  const dzIn = cornerXZ[1] - inStartXZ[1];
  const lenIn = Math.hypot(dxIn, dzIn) || 1;
  const uIn: XZPoint = [dxIn / lenIn, dzIn / lenIn];

  const dxOut = outEndXZ[0] - cornerXZ[0];
  const dzOut = outEndXZ[1] - cornerXZ[1];
  const lenOut = Math.hypot(dxOut, dzOut) || 1;
  const uOut: XZPoint = [dxOut / lenOut, dzOut / lenOut];

  const pIn: XZPoint = [cornerXZ[0] - uIn[0] * setbackIn, cornerXZ[1] - uIn[1] * setbackIn];
  const pOut: XZPoint = [cornerXZ[0] + uOut[0] * setbackOut, cornerXZ[1] + uOut[1] * setbackOut];

  // Start with a generous chamfered octagon centered at cornerXZ, then clip strictly to flight edges
  const oct: XZPoint[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    oct.push([
      cornerXZ[0] + Math.cos(a) * padHalfSpan * 1.18,
      cornerXZ[1] + Math.sin(a) * padHalfSpan * 1.18,
    ]);
  }
  let clipped = clipConvexPolygonByHalfPlane(oct, pIn[0], pIn[1], uIn[0], uIn[1]);
  clipped = clipConvexPolygonByHalfPlane(clipped, pOut[0], pOut[1], -uOut[0], -uOut[1]);

  let pSpur: XZPoint | undefined;
  let uSpur: XZPoint | undefined;
  if (spurOption) {
    const dxS = spurOption.targetXZ[0] - cornerXZ[0];
    const dzS = spurOption.targetXZ[1] - cornerXZ[1];
    const lenS = Math.hypot(dxS, dzS) || 1;
    uSpur = [dxS / lenS, dzS / lenS];
    pSpur = [
      cornerXZ[0] + uSpur[0] * spurOption.setbackSpur,
      cornerXZ[1] + uSpur[1] * spurOption.setbackSpur,
    ];
    clipped = clipConvexPolygonByHalfPlane(clipped, pSpur[0], pSpur[1], -uSpur[0], -uSpur[1]);
  }

  return {
    points: sortPolygonCCW(clipped),
    pIn,
    pOut,
    pSpur,
    uIn,
    uOut,
    uSpur,
  };
}

function createInlineRectLandingPoints(
  pA: XZPoint,
  pB: XZPoint,
  halfWidth: number,
): XZPoint[] {
  const dx = pB[0] - pA[0];
  const dz = pB[1] - pA[1];
  const l = Math.hypot(dx, dz) || 1;
  const rx = -dz / l;
  const rz = dx / l;
  return [
    [pA[0] - rx * halfWidth, pA[1] - rz * halfWidth],
    [pA[0] + rx * halfWidth, pA[1] + rz * halfWidth],
    [pB[0] + rx * halfWidth, pB[1] + rz * halfWidth],
    [pB[0] - rx * halfWidth, pB[1] - rz * halfWidth],
  ];
}

export type V74RoadStairMasterData = {
  flights: V74RoadFlightSpec[];
  landings: V74RoadLandingSpec[];
  ramps: V74RoadRampSpec[];
  ribbons: V74RoadRibbonSpec[];
  handrailSegments: Array<{ start: XYZPoint; end: XYZPoint; offsetSide: number; topBias: number }>;
};

export const V74_ROAD_STAIR_MASTER: V74RoadStairMasterData = (() => {
  const flights: V74RoadFlightSpec[] = [];
  const landings: V74RoadLandingSpec[] = [];
  const ramps: V74RoadRampSpec[] = [];
  const ribbons: V74RoadRibbonSpec[] = [];
  const handrailSegments: V74RoadStairMasterData["handrailSegments"] = [];

  // ----------------------------------------------------------------------------
  // 1. R01 南麓入山步道与 8 级石阶（Y=-1.68 -> 0.042）
  // ----------------------------------------------------------------------------
  ribbons.push({
    id: "R01-south-apron",
    roadId: "R01",
    points: [[0, -1.68, 88.0], [0, -1.2, 82.0]],
    width: 3.2,
    topOffsetY: 0.042,
    thickness: 0.24,
  });
  flights.push({
    id: "R01-flight",
    roadId: "R01",
    label: "南麓入山石阶",
    start: [0, -1.2, 82.0],
    end: [0, 0.0, 78.4],
    width: 3.2,
    stepCount: 8,
    topBias: 0.042,
    cheekWidth: 0.24,
    cheekAboveTread: 0.12,
    hasHandrails: false,
  });
  ribbons.push({
    id: "R01-north-apron",
    roadId: "R01",
    points: [[0, 0.0, 78.4], [0, 0.0, 74.0]],
    width: 3.2,
    topOffsetY: 0.042,
    thickness: 0.16,
  });

  // ----------------------------------------------------------------------------
  // 2. R12-LP 东北莲池拱桥西端 4 级石阶（Y=0.032 -> 0.620）
  // ----------------------------------------------------------------------------
  flights.push({
    id: "R12-LP-flight",
    roadId: "R12-LP",
    label: "莲池拱桥西侧石阶",
    start: [16.5, 0.012, -29.5],
    end: [18.1, 0.6, -29.5],
    width: 2.2,
    stepCount: 4,
    topBias: 0.02,
    cheekWidth: 0.22,
    cheekAboveTread: 0.12,
    hasHandrails: false,
  });

  // ----------------------------------------------------------------------------
  // 3. R14 北上院台地登临 8 级御道石阶（Y=0.052 -> 1.252）
  // ----------------------------------------------------------------------------
  ribbons.push({
    id: "R14-south-apron",
    roadId: "R14",
    points: [[0, 0.0, -32.0], [0, 0.0, -34.0]],
    width: 4.2,
    topOffsetY: 0.052,
    thickness: 0.16,
  });
  flights.push({
    id: "R14-flight",
    roadId: "R14",
    label: "北上院台地登临石阶",
    start: [0, 0.0, -34.0],
    end: [0, 1.2, -37.2],
    width: 4.2,
    stepCount: 8,
    topBias: 0.052,
    cheekWidth: 0.24,
    cheekAboveTread: 0.14,
    hasHandrails: false,
  });
  ribbons.push({
    id: "R14-north-apron",
    roadId: "R14",
    points: [[0, 1.2, -37.2], [0, 1.2, -38.22]],
    width: 4.48,
    topOffsetY: 0.052,
    thickness: 0.14,
  });

  // ----------------------------------------------------------------------------
  // 4. SL-04 后山门 20 级石阶：6 级南阶(1.242->2.040) + #27穿门(2.040) + 7级 + 歇脚坪(3.120) + 7级(->4.242)
  // ----------------------------------------------------------------------------
  ribbons.push({
    id: "SL-04-south-apron",
    roadId: "SL-04",
    points: [[0, 1.2, -53.8], [0, 1.2, -55.58]],
    width: 3.28,
    topOffsetY: 0.042,
    thickness: 0.14,
  });
  flights.push({
    id: "SL-04-south-flight",
    roadId: "SL-04",
    label: "后山门南侧石阶",
    start: [0, 1.242, -55.5],
    end: [0, 2.04, -57.9],
    width: 2.8,
    stepCount: 6,
    topBias: 0.0,
    cheekWidth: 0.24,
    cheekAboveTread: 0.14,
    hasHandrails: false,
  });
  flights.push({
    id: "SL-04-north-flight-1",
    roadId: "SL-04",
    label: "后山门北下段石阶",
    start: [0, 2.04, -61.1],
    end: [0, 3.12, -63.5],
    width: 2.8,
    stepCount: 7,
    topBias: 0.0,
    cheekWidth: 0.24,
    cheekAboveTread: 0.14,
    hasHandrails: true,
  });
  landings.push({
    id: "SL-04-mid-landing",
    roadId: "SL-04",
    label: "后山门北侧歇脚坪",
    points: createInlineRectLandingPoints([0, -63.5], [0, -64.6], 1.4),
    topY: 3.12,
    curbWidth: 0.24,
    curbHeight: 0.14,
    entryNormalHint: [0, 1],
    exitNormalHint: [0, -1],
  });
  flights.push({
    id: "SL-04-north-flight-2",
    roadId: "SL-04",
    label: "后山门北上段石阶",
    start: [0, 3.12, -64.6],
    end: [0, 4.242, -66.8],
    width: 2.8,
    stepCount: 7,
    topBias: 0.0,
    cheekWidth: 0.24,
    cheekAboveTread: 0.14,
    hasHandrails: true,
  });
  for (const side of [-1, 1] as const) {
    handrailSegments.push(
      { start: [0, 2.04, -61.1], end: [0, 3.12, -63.5], offsetSide: side * (1.4 + 0.14), topBias: 0.02 },
      { start: [0, 3.12, -63.5], end: [0, 3.12, -64.6], offsetSide: side * (1.4 + 0.14), topBias: 0.02 },
      { start: [0, 3.12, -64.6], end: [0, 4.242, -66.8], offsetSide: side * (1.4 + 0.14), topBias: 0.02 },
    );
  }

  // ----------------------------------------------------------------------------
  // 5. R21 148级通天云径（4.242 -> 38.000m：每级恒定 0.148m <= 0.15m + 6段缓坡山道 <=10.7% + 6座折返观云坪 + 7座段中歇脚坪 + 4.4m宽登顶衔接坪）
  // ----------------------------------------------------------------------------
  let r20WestJoin: XYZPoint = [-4.06, 5.722, -90.682];
  let r20EastJoin: XYZPoint = [-2.038, 5.722, -91.548];
  {
    const w1 = 2.2;
    const w = 2.4;
    const baseY = 4.242;
    const summitY = 38.0;
    const stepH = 0.148; // 148 * 0.148 = 21.904m; remaining 11.854m smoothly climbed across 6 gentle mountain ramps (~10.3%-10.7% grade)

    // 7-leg switchback centerline: [0,-84] -> [-6,-98] -> [18,-118] -> [-18,-138] -> [18,-158] -> [-18,-176] -> [14,-191] -> [-8,-205]
    const n0: XZPoint = [0.0, -84.0];
    const n1: XZPoint = [-6.0, -98.0];
    const n2: XZPoint = [18.0, -118.0];
    const n3: XZPoint = [-18.0, -138.0];
    const n4: XZPoint = [18.0, -158.0];
    const n5: XZPoint = [-18.0, -176.0];
    const n6: XZPoint = [14.0, -191.0];
    const n7: XZPoint = [-8.0, -205.0];

    const y1 = Number((baseY + 20 * stepH).toFixed(4)); // 7.2020
    const y2 = Number((y1 + 1.56 + 20 * stepH).toFixed(4)); // 11.7220
    const y3 = Number((y2 + 2.38 + 24 * stepH).toFixed(4)); // 17.6540
    const y4 = Number((y3 + 2.38 + 24 * stepH).toFixed(4)); // 23.5860
    const y5 = Number((y4 + 2.38 + 22 * stepH).toFixed(4)); // 29.2220
    const y6 = Number((y5 + 1.98 + 20 * stepH).toFixed(4)); // 34.1620

    const turn1 = createMiteredTurnLandingPoints(n1, n0, n2, 1.65, 1.95, 2.05, {
      targetXZ: [-16.0, -94.0],
      setbackSpur: 1.75,
    });
    const turn2 = createMiteredTurnLandingPoints(n2, n1, n3, 2.0, 2.0, 2.25);
    const turn3 = createMiteredTurnLandingPoints(n3, n2, n4, 2.0, 2.0, 2.25);
    const turn4 = createMiteredTurnLandingPoints(n4, n3, n5, 2.0, 2.0, 2.25);
    const turn5 = createMiteredTurnLandingPoints(n5, n4, n6, 2.0, 2.0, 2.25);
    const turn6 = createMiteredTurnLandingPoints(n6, n5, n7, 2.0, 2.0, 2.25);

    // Base apron bridges flush from R18 northern outer edge (Z = -85.14) to R21-L1-A start
    const l1StartXZ: XZPoint = [n0[0] + turn1.uIn[0] * 1.9, n0[1] + turn1.uIn[1] * 1.9];
    const r1x = -turn1.uIn[1];
    const r1z = turn1.uIn[0];
    landings.push({
      id: "R21-base-apron",
      roadId: "R21",
      label: "通天云径起点接坪",
      points: [
        [-1.35, -85.2],
        [1.35, -85.2],
        [l1StartXZ[0] + r1x * (w1 * 0.5), l1StartXZ[1] + r1z * (w1 * 0.5)],
        [l1StartXZ[0] - r1x * (w1 * 0.5), l1StartXZ[1] - r1z * (w1 * 0.5)],
      ],
      topY: baseY,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [0, 1],
      exitNormalHint: [turn1.uIn[0], turn1.uIn[1]],
    });

    // Leg 1: 10 steps + 2.5m cross-landing (for R20) + 10 steps => 20 steps -> y1 = 7.2020m
    {
      const dx = turn1.pIn[0] - l1StartXZ[0];
      const dz = turn1.pIn[1] - l1StartXZ[1];
      const lenXZ = Math.hypot(dx, dz);
      const ux = dx / lenXZ;
      const uz = dz / lenXZ;
      const rx = -uz;
      const rz = ux;
      const midLen = 2.5;
      const splitDist = (lenXZ - midLen) * 0.5;
      const midAXZ: XZPoint = [l1StartXZ[0] + ux * splitDist, l1StartXZ[1] + uz * splitDist];
      const midBXZ: XZPoint = [midAXZ[0] + ux * midLen, midAXZ[1] + uz * midLen];
      const midY = Number((baseY + 10 * stepH).toFixed(4)); // 5.7220

      const midCX = (midAXZ[0] + midBXZ[0]) * 0.5;
      const midCZ = (midAXZ[1] + midBXZ[1]) * 0.5;
      r20WestJoin = [Number((midCX - rx * (w1 * 0.5)).toFixed(3)), midY, Number((midCZ - rz * (w1 * 0.5)).toFixed(3))];
      r20EastJoin = [Number((midCX + rx * (w1 * 0.5)).toFixed(3)), midY, Number((midCZ + rz * (w1 * 0.5)).toFixed(3))];

      const s1: XYZPoint = [l1StartXZ[0], baseY, l1StartXZ[1]];
      const mA: XYZPoint = [midAXZ[0], midY, midAXZ[1]];
      const mB: XYZPoint = [midBXZ[0], midY, midBXZ[1]];
      const e1: XYZPoint = [turn1.pIn[0], y1, turn1.pIn[1]];
      flights.push(
        {
          id: "R21-L1-A",
          roadId: "R21",
          label: "通天云径第1段下段",
          start: s1,
          end: mA,
          width: w1,
          stepCount: 10,
          topBias: 0,
          cheekWidth: 0.24,
          cheekAboveTread: 0.16,
          hasHandrails: true,
        },
        {
          id: "R21-L1-B",
          roadId: "R21",
          label: "通天云径第1段上段",
          start: mB,
          end: e1,
          width: w1,
          stepCount: 10,
          topBias: 0,
          cheekWidth: 0.24,
          cheekAboveTread: 0.16,
          hasHandrails: true,
        },
      );
      landings.push({
        id: "R21-L1-mid",
        roadId: "R21",
        label: "通天云径第1段歇脚坪",
        points: createInlineRectLandingPoints(midAXZ, midBXZ, w1 * 0.5),
        topY: midY,
        curbWidth: 0.24,
        curbHeight: 0.16,
        entryNormalHint: [-ux, -uz],
        exitNormalHint: [ux, uz],
        openAllEdges: true,
      });
      for (const side of [-1, 1] as const) {
        const off = side * (w1 * 0.5 + 0.13);
        handrailSegments.push(
          { start: s1, end: mA, offsetSide: off, topBias: 0.02 },
          { start: mB, end: e1, offsetSide: off, topBias: 0.02 },
        );
      }
    }

    landings.push({
      id: "R21-turn-1",
      roadId: "R21",
      label: "通天云径第一折返观云坪",
      points: turn1.points,
      topY: y1,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [-turn1.uIn[0], -turn1.uIn[1]],
      exitNormalHint: [turn1.uOut[0], turn1.uOut[1]],
      spurNormalHint: turn1.uSpur,
    });

    // Helper for Legs 2..7: Sloped Mountain Stone Trail Ramp -> Level Rest Landing -> Stepped Stone Flight
    const addR21RampAndFlightLeg = (
      legIdx: number,
      pStartXZ: XZPoint,
      pEndXZ: XZPoint,
      yStart: number,
      rampLen: number,
      rampRise: number,
      restLen: number,
      flightSteps: number,
    ) => {
      const dx = pEndXZ[0] - pStartXZ[0];
      const dz = pEndXZ[1] - pStartXZ[1];
      const lenXZ = Math.hypot(dx, dz);
      const ux = dx / lenXZ;
      const uz = dz / lenXZ;

      const rEndXZ: XZPoint = [pStartXZ[0] + ux * rampLen, pStartXZ[1] + uz * rampLen];
      const restEndXZ: XZPoint = [rEndXZ[0] + ux * restLen, rEndXZ[1] + uz * restLen];

      const yMid = Number((yStart + rampRise).toFixed(4));
      const yEnd = Number((yMid + flightSteps * stepH).toFixed(4));

      const pA: XYZPoint = [pStartXZ[0], yStart, pStartXZ[1]];
      const pR: XYZPoint = [rEndXZ[0], yMid, rEndXZ[1]];
      const pFStart: XYZPoint = [restEndXZ[0], yMid, restEndXZ[1]];
      const pEnd: XYZPoint = [pEndXZ[0], yEnd, pEndXZ[1]];

      ramps.push({
        id: `R21-L${legIdx}-ramp`,
        roadId: "R21",
        label: `通天云径第${legIdx}段缓坡山道`,
        start: pA,
        end: pR,
        width: w,
        curbWidth: 0.24,
        curbHeight: 0.16,
      });
      landings.push({
        id: `R21-L${legIdx}-mid`,
        roadId: "R21",
        label: `通天云径第${legIdx}段歇脚坪`,
        points: createInlineRectLandingPoints(rEndXZ, restEndXZ, w * 0.5),
        topY: yMid,
        curbWidth: 0.24,
        curbHeight: 0.16,
        entryNormalHint: [-ux, -uz],
        exitNormalHint: [ux, uz],
      });
      flights.push({
        id: `R21-L${legIdx}-flight`,
        roadId: "R21",
        label: `通天云径第${legIdx}段石阶`,
        start: pFStart,
        end: pEnd,
        width: w,
        stepCount: flightSteps,
        topBias: 0,
        cheekWidth: 0.24,
        cheekAboveTread: 0.16,
        hasHandrails: true,
      });

      for (const side of [-1, 1] as const) {
        const off = side * (w * 0.5 + 0.13);
        handrailSegments.push(
          { start: pA, end: pR, offsetSide: off, topBias: 0.02 },
          { start: pR, end: pFStart, offsetSide: off, topBias: 0.02 },
          { start: pFStart, end: pEnd, offsetSide: off, topBias: 0.02 },
        );
      }
      return yEnd;
    };

    // Leg 2: +1.56m ramp (15.2m, 10.26%) + 2.2m landing + 20 steps => y2 = 11.7220m
    addR21RampAndFlightLeg(2, turn1.pOut, turn2.pIn, y1, 15.2, 1.56, 2.2, 20);
    landings.push({
      id: "R21-turn-2",
      roadId: "R21",
      label: "通天云径第二折返观云坪",
      points: turn2.points,
      topY: y2,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [-turn2.uIn[0], -turn2.uIn[1]],
      exitNormalHint: [turn2.uOut[0], turn2.uOut[1]],
    });

    // Leg 3: +2.38m ramp (23.0m, 10.35%) + 2.4m landing + 24 steps => y3 = 17.6540m
    addR21RampAndFlightLeg(3, turn2.pOut, turn3.pIn, y2, 23.0, 2.38, 2.4, 24);
    landings.push({
      id: "R21-turn-3",
      roadId: "R21",
      label: "通天云径第三折返观云坪",
      points: turn3.points,
      topY: y3,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [-turn3.uIn[0], -turn3.uIn[1]],
      exitNormalHint: [turn3.uOut[0], turn3.uOut[1]],
    });

    // Leg 4: +2.38m ramp (23.0m, 10.35%) + 2.4m landing + 24 steps => y4 = 23.5860m
    addR21RampAndFlightLeg(4, turn3.pOut, turn4.pIn, y3, 23.0, 2.38, 2.4, 24);
    landings.push({
      id: "R21-turn-4",
      roadId: "R21",
      label: "通天云径第四折返观云坪",
      points: turn4.points,
      topY: y4,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [-turn4.uIn[0], -turn4.uIn[1]],
      exitNormalHint: [turn4.uOut[0], turn4.uOut[1]],
    });

    // Leg 5: +2.38m ramp (23.0m, 10.35%) + 2.4m landing + 22 steps => y5 = 29.2220m
    addR21RampAndFlightLeg(5, turn4.pOut, turn5.pIn, y4, 23.0, 2.38, 2.4, 22);
    landings.push({
      id: "R21-turn-5",
      roadId: "R21",
      label: "通天云径第五折返穿云坪",
      points: turn5.points,
      topY: y5,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [-turn5.uIn[0], -turn5.uIn[1]],
      exitNormalHint: [turn5.uOut[0], turn5.uOut[1]],
    });

    // Leg 6: +1.98m ramp (19.2m, 10.31%) + 2.2m landing + 20 steps => y6 = 34.1620m
    addR21RampAndFlightLeg(6, turn5.pOut, turn6.pIn, y5, 19.2, 1.98, 2.2, 20);
    landings.push({
      id: "R21-turn-6",
      roadId: "R21",
      label: "通天云径第六折返望海坪",
      points: turn6.points,
      topY: y6,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [-turn6.uIn[0], -turn6.uIn[1]],
      exitNormalHint: [turn6.uOut[0], turn6.uOut[1]],
    });

    // Leg 7: +1.174m ramp (11.0m, 10.67%) + 2.2m landing + 18 steps => 38.0000m EXACT
    const u7 = turn6.uOut;
    const p7EndXZ: XZPoint = [
      Number((n7[0] - u7[0] * 2.6).toFixed(3)),
      Number((n7[1] - u7[1] * 2.6).toFixed(3)),
    ];
    addR21RampAndFlightLeg(7, turn6.pOut, p7EndXZ, y6, 11.0, 1.174, 2.2, 18);

    const r7x = -u7[1];
    const r7z = u7[0];
    landings.push({
      id: "R21-summit-threshold",
      roadId: "R21",
      label: "云海静修台登顶衔接坪",
      points: [
        [Number((p7EndXZ[0] - r7x * (w * 0.5)).toFixed(3)), Number((p7EndXZ[1] - r7z * (w * 0.5)).toFixed(3))],
        [Number((p7EndXZ[0] + r7x * (w * 0.5)).toFixed(3)), Number((p7EndXZ[1] + r7z * (w * 0.5)).toFixed(3))],
        [-5.8, -205.0],
        [-10.2, -205.0],
      ],
      topY: summitY,
      curbWidth: 0.24,
      curbHeight: 0.16,
      entryNormalHint: [-u7[0], -u7[1]],
      exitNormalHint: [0, -1],
    });

    // R21-SPUR-25 connecting exact pSpur on R21 Turn 1 (Y=7.202) down to #25 Pine Pavilion Terrace south edge ([-24,-90.6], Y=6.000)
    const sp0 = turn1.pSpur ?? [-7.624, -97.35];
    const sp1: XZPoint = [-16.0, -94.0];
    const sp2: XZPoint = [-24.0, -90.6];
    const spurTurn = createMiteredTurnLandingPoints(sp1, sp0, sp2, 1.0, 1.0, 1.45);
    const spurMidY = Number(((y1 + 6.0) * 0.5).toFixed(4)); // 6.601
    flights.push(
      {
        id: "R21-SPUR-F1",
        roadId: "R21-SPUR-25",
        label: "松风亭支道上段石阶",
        start: [sp0[0], y1, sp0[1]],
        end: [spurTurn.pIn[0], spurMidY, spurTurn.pIn[1]],
        width: 2.0,
        stepCount: 4,
        topBias: 0,
        cheekWidth: 0.22,
        cheekAboveTread: 0.14,
        hasHandrails: true,
      },
      {
        id: "R21-SPUR-F2",
        roadId: "R21-SPUR-25",
        label: "松风亭支道下段石阶",
        start: [spurTurn.pOut[0], spurMidY, spurTurn.pOut[1]],
        end: [sp2[0], 6.0, sp2[1]],
        width: 2.0,
        stepCount: 4,
        topBias: 0,
        cheekWidth: 0.22,
        cheekAboveTread: 0.14,
        hasHandrails: true,
      },
    );
    landings.push({
      id: "R21-SPUR-mid",
      roadId: "R21-SPUR-25",
      label: "松风亭支道转折坪",
      points: spurTurn.points,
      topY: spurMidY,
      curbWidth: 0.22,
      curbHeight: 0.14,
      entryNormalHint: [-spurTurn.uIn[0], -spurTurn.uIn[1]],
      exitNormalHint: [spurTurn.uOut[0], spurTurn.uOut[1]],
    });
    handrailSegments.push(
      {
        start: [sp0[0], y1, sp0[1]],
        end: [spurTurn.pIn[0], spurMidY, spurTurn.pIn[1]],
        offsetSide: 1.12,
        topBias: 0.02,
      },
      {
        start: [spurTurn.pOut[0], spurMidY, spurTurn.pOut[1]],
        end: [sp2[0], 6.0, sp2[1]],
        offsetSide: 1.12,
        topBias: 0.02,
      },
    );
  }

  // ----------------------------------------------------------------------------
  // Helper for multi-waypoint stepped mountain trails (R19-W, R19-E, R19-EB)
  // ----------------------------------------------------------------------------
  const buildChainSteppedTrail = (
    roadId: string,
    labelPrefix: string,
    pts: XYZPoint[],
    width: number,
    stepCounts: number[],
  ) => {
    const turnSets: Array<ReturnType<typeof createMiteredTurnLandingPoints>> = [];
    for (let i = 1; i < pts.length - 1; i++) {
      turnSets.push(
        createMiteredTurnLandingPoints(
          [pts[i][0], pts[i][2]],
          [pts[i - 1][0], pts[i - 1][2]],
          [pts[i + 1][0], pts[i + 1][2]],
          1.1,
          1.1,
          width * 0.5 + 0.45,
        ),
      );
      landings.push({
        id: `${roadId}-turn-${i}`,
        roadId,
        label: `${labelPrefix}转折歇脚坪`,
        points: turnSets[turnSets.length - 1].points,
        topY: pts[i][1],
        curbWidth: 0.2,
        curbHeight: 0.12,
        entryNormalHint: [-turnSets[turnSets.length - 1].uIn[0], -turnSets[turnSets.length - 1].uIn[1]],
        exitNormalHint: [turnSets[turnSets.length - 1].uOut[0], turnSets[turnSets.length - 1].uOut[1]],
      });
    }

    for (let seg = 0; seg < pts.length - 1; seg++) {
      const pA: XYZPoint =
        seg === 0
          ? pts[0]
          : [turnSets[seg - 1].pOut[0], pts[seg][1], turnSets[seg - 1].pOut[1]];
      const pB: XYZPoint =
        seg === pts.length - 2
          ? pts[pts.length - 1]
          : [turnSets[seg].pIn[0], pts[seg + 1][1], turnSets[seg].pIn[1]];
      const sc = stepCounts[seg] ?? 0;
      if (sc > 0 && Math.abs(pB[1] - pA[1]) > 0.05) {
        flights.push({
          id: `${roadId}-flight-${seg + 1}`,
          roadId,
          label: `${labelPrefix}石阶`,
          start: pA,
          end: pB,
          width,
          stepCount: sc,
          topBias: 0,
          cheekWidth: 0.2,
          cheekAboveTread: 0.12,
          hasHandrails: false,
        });
      } else {
        ribbons.push({
          id: `${roadId}-flat-${seg + 1}`,
          roadId,
          points: [pA, pB],
          width,
          topOffsetY: 0,
          thickness: 0.14,
        });
      }
    }
  };

  // R19-W: starts at R18-W outer west edge X=-9.20 -> [-20.32, 6.000, -82.32] (12 steps: 4+4+4)
  buildChainSteppedTrail(
    "R19-W",
    "西山松径",
    [
      [-9.2, 4.242, -76.55],
      [-14.5, 4.84, -79.0],
      [-18.5, 5.44, -81.0],
      [-20.32, 6.0, -82.32],
    ],
    2.0,
    [4, 4, 4],
  );

  // R19-E: starts at R18-E outer east edge X=+9.20 -> [18.32, 5.400, -78.32] (8 steps: 4+4)
  buildChainSteppedTrail(
    "R19-E",
    "东山竹径",
    [
      [9.2, 4.242, -76.28],
      [14.5, 4.84, -77.5],
      [18.32, 5.4, -78.32],
    ],
    2.0,
    [4, 4],
  );

  // R19-EB: 32 steps (12+11+9) descending #26 ([22, 5.4, -77.5]) to waterside deck ([25.5, 0.62, -33.6])
  buildChainSteppedTrail(
    "R19-EB",
    "竹径水榭梯道",
    [
      [22.0, 5.4, -77.5],
      [26.0, 3.64, -64.0],
      [27.5, 2.04, -48.0],
      [25.5, 0.62, -34.8],
      [25.5, 0.62, -33.6],
    ],
    2.0,
    [12, 11, 9, 0],
  );

  // ----------------------------------------------------------------------------
  // 7. R20 外围环山林荫巡道（平段走连续带状路径，爬升/下坡段植入 0.15m 实体台阶；北脊分段衔接 R21-L1-mid 两侧，不横穿台阶）
  // ----------------------------------------------------------------------------
  {
    const r20WestSouthPts: XYZPoint[] = [
      [-20.8, 0.016, 37.8],
      [-20.8, 0.016, 44.55],
      [-35.0, 0.016, 44.55],
      [-35.0, 0.016, -14.5],
      [-32.0, 3.04, -64.0],
      [-29.5, 6.02, -86.0],
      [-28.3, 6.02, -86.0],
    ];
    const r20WestNorthPts: XYZPoint[] = [
      [-19.8, 6.02, -87.5],
      r20WestJoin,
    ];
    const r20EastPts: XYZPoint[] = [
      r20EastJoin,
      [22.0, 5.42, -88.5],
      [27.3, 5.42, -88.5],
      [27.3, 5.42, -82.0],
      [34.5, 0.016, -29.5],
      [34.5, 0.016, 44.55],
      [19.2, 0.016, 44.55],
      [19.2, 0.016, 37.8],
    ];
    const w = 2.4;

    const processR20Chain = (chainId: string, pts: XYZPoint[]) => {
      const flatBuffer: XYZPoint[] = [pts[0]];
      const flushFlat = () => {
        if (flatBuffer.length >= 2) {
          ribbons.push({
            id: `R20-${chainId}-flat-${ribbons.length}`,
            roadId: "R20",
            points: [...flatBuffer],
            width: w,
            topOffsetY: 0,
            thickness: 0.22,
          });
        }
        flatBuffer.length = 0;
      };

      const insertCenteredFlightOnR20 = (
        segId: string,
        pA: XYZPoint,
        pB: XYZPoint,
        steps: number,
        flightLen: number,
      ) => {
        const dx = pB[0] - pA[0];
        const dz = pB[2] - pA[2];
        const horiz = Math.hypot(dx, dz);
        const ux = dx / horiz;
        const uz = dz / horiz;
        const halfSpan = Math.min(horiz * 0.42, flightLen * 0.5);
        const midX = (pA[0] + pB[0]) * 0.5;
        const midZ = (pA[2] + pB[2]) * 0.5;
        const fStart: XYZPoint = [midX - ux * halfSpan, pA[1], midZ - uz * halfSpan];
        const fEnd: XYZPoint = [midX + ux * halfSpan, pB[1], midZ + uz * halfSpan];

        flatBuffer.push(fStart);
        flushFlat();
        flights.push({
          id: segId,
          roadId: "R20",
          label: "外环林荫石阶",
          start: fStart,
          end: fEnd,
          width: w,
          stepCount: steps,
          topBias: 0,
          cheekWidth: 0.2,
          cheekAboveTread: 0.1,
          hasHandrails: false,
        });
        flatBuffer.push(fEnd);
      };

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dy = Math.abs(b[1] - a[1]);
        if (dy < 0.05) {
          flatBuffer.push(b);
        } else if (dy <= 3.1) {
          const sc = Math.max(2, Math.round(dy / 0.15));
          insertCenteredFlightOnR20(`R20-${chainId}-flight-${i}`, a, b, sc, sc * 0.44);
        } else {
          const midPt: XYZPoint = [
            (a[0] + b[0]) * 0.5,
            (a[1] + b[1]) * 0.5,
            (a[2] + b[2]) * 0.5,
          ];
          insertCenteredFlightOnR20(`R20-${chainId}-flight-${i}-a`, a, midPt, 18, 7.6);
          flatBuffer.push(midPt);
          insertCenteredFlightOnR20(`R20-${chainId}-flight-${i}-b`, midPt, b, 18, 7.6);
        }
        if (i === pts.length - 2) {
          flatBuffer.push(b);
          flushFlat();
        }
      }
    };

    processR20Chain("WS", r20WestSouthPts);
    processR20Chain("WN", r20WestNorthPts);
    processR20Chain("E", r20EastPts);
  }

  return { flights, landings, ramps, ribbons, handrailSegments };
})();

/**
 * 依据 V74_ROAD_STAIR_MASTER 精确计算地形路基目标高程（确保 SL-04、#27 后山门、R19、R20、R21 与各歇脚平台不被地形吞没）
 */
export function sampleV74SteppedCorridorY(
  x: number,
  z: number,
): { dist: number; halfWidth: number; targetY: number } | null {
  let bestDist = Infinity;
  let bestEdgeDist = Infinity;
  let bestHalfW = 1.0;
  let bestY = 0;

  const testSegment = (a: XYZPoint, b: XYZPoint, hw: number) => {
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const lenSq = dx * dx + dz * dz;
    const t = lenSq < 1e-8 ? 0 : clamp01(((x - a[0]) * dx + (z - a[2]) * dz) / lenSq);
    const d = Math.hypot(x - (a[0] + dx * t), z - (a[2] + dz * t));
    const edge = d - hw;
    if (edge < bestEdgeDist) {
      bestEdgeDist = edge;
      bestDist = d;
      bestHalfW = hw;
      bestY = a[1] + (b[1] - a[1]) * t;
    }
  };

  for (const fl of V74_ROAD_STAIR_MASTER.flights) {
    testSegment(fl.start, fl.end, fl.width * 0.5 + fl.cheekWidth);
  }
  for (const rp of V74_ROAD_STAIR_MASTER.ramps) {
    testSegment(rp.start, rp.end, rp.width * 0.5 + rp.curbWidth);
  }
  for (const r of V74_ROAD_STAIR_MASTER.ribbons) {
    for (let i = 0; i < r.points.length - 1; i++) {
      testSegment(r.points[i], r.points[i + 1], r.width * 0.5 + 0.25);
    }
  }
  for (const l of V74_ROAD_STAIR_MASTER.landings) {
    let cx = 0;
    let cz = 0;
    let maxR = 0;
    for (const p of l.points) {
      cx += p[0];
      cz += p[1];
    }
    cx /= l.points.length;
    cz /= l.points.length;
    for (const p of l.points) {
      maxR = Math.max(maxR, Math.hypot(p[0] - cx, p[1] - cz));
    }
    const d = Math.hypot(x - cx, z - cz);
    const hw = maxR + l.curbWidth;
    if (d - hw < bestEdgeDist) {
      bestEdgeDist = d - hw;
      bestDist = d;
      bestHalfW = hw;
      bestY = l.topY;
    }
  }

  // Explicitly keep #27 Rear Gate through-corridor clean at Y=2.04m
  if (Math.abs(x) <= 4.6 && z >= -61.5 && z <= -57.5) {
    const edge = Math.max(0, Math.abs(x) - 3.9);
    if (edge < bestEdgeDist) {
      bestEdgeDist = edge;
      bestDist = Math.abs(x);
      bestHalfW = 3.9;
      bestY = 2.04;
    }
  }

  if (bestEdgeDist > 3.6) return null;
  return { dist: bestDist, halfWidth: bestHalfW, targetY: bestY };
}

/**
 * 导出与三维网格 100% 同步的道路阶梯垂带石碰撞代理、多边形可行走廊道与台阶回退高程表
 */
export function buildV74RoadStairCollisionData(): {
  cheekProxies: CollisionProxy[];
  walkableRegions: WalkableAreaRegion[];
  groundSurfaces: GroundSurfaceZone[];
} {
  const cheekProxies: CollisionProxy[] = [];
  const walkableRegions: WalkableAreaRegion[] = [];
  const groundSurfaces: GroundSurfaceZone[] = [];

  for (const fl of V74_ROAD_STAIR_MASTER.flights) {
    const swapped = fl.end[1] < fl.start[1];
    const low = swapped ? fl.end : fl.start;
    const high = swapped ? fl.start : fl.end;
    const dx = high[0] - low[0];
    const dy = high[1] - low[1];
    const dz = high[2] - low[2];
    const horizLen = Math.hypot(dx, dz);
    if (horizLen < 0.2) continue;

    const tx = dx / horizLen;
    const tz = dz / horizLen;
    const rx = -tz;
    const rz = tx;
    const yawDeg = Number(((Math.atan2(dx, dz) * 180) / Math.PI).toFixed(3));
    const halfW = fl.width * 0.5;

    if (fl.roadId !== "R01") {
      const midX = (low[0] + high[0]) * 0.5;
      const midZ = (low[2] + high[2]) * 0.5;
      const minY = low[1] + fl.topBias - 0.1;
      const maxY = high[1] + fl.topBias + fl.cheekAboveTread + 0.95;
      const midY = (minY + maxY) * 0.5;
      const fullH = maxY - minY;
      for (const side of [-1, 1] as const) {
        const lat = side * (halfW + fl.cheekWidth * 0.5);
        cheekProxies.push({
          id: `${fl.id}-cheek-${side < 0 ? "l" : "r"}`,
          label: `${fl.label}垂带护栏`,
          kind: "box",
          category: "wall",
          center: [
            Number((midX + rx * lat).toFixed(3)),
            Number(midY.toFixed(3)),
            Number((midZ + rz * lat).toFixed(3)),
          ],
          size: [fl.cheekWidth, Number(fullH.toFixed(3)), Number(horizLen.toFixed(3))],
          rotationYDeg: yawDeg,
          isTestProxy: false,
        });
      }
    }

    const padLong = 0.55;
    const padLat = halfW + 0.14;
    const sExt: XZPoint = [low[0] - tx * padLong, low[2] - tz * padLong];
    const eExt: XZPoint = [high[0] + tx * padLong, high[2] + tz * padLong];
    walkableRegions.push({
      id: `walk-${fl.id}`,
      label: fl.label,
      kind: "stone-path",
      shape: "polygon",
      points: [
        [Number((sExt[0] - rx * padLat).toFixed(3)), Number((sExt[1] - rz * padLat).toFixed(3))],
        [Number((sExt[0] + rx * padLat).toFixed(3)), Number((sExt[1] + rz * padLat).toFixed(3))],
        [Number((eExt[0] + rx * padLat).toFixed(3)), Number((eExt[1] + rz * padLat).toFixed(3))],
        [Number((eExt[0] - rx * padLat).toFixed(3)), Number((eExt[1] - rz * padLat).toFixed(3))],
      ],
    });

    const stepRiser = dy / fl.stepCount;
    for (let s = 0; s < fl.stepCount; s++) {
      const t0 = s / fl.stepCount;
      const t1 = (s + 1) / fl.stepCount;
      const ax = low[0] + dx * t0;
      const az = low[2] + dz * t0;
      const bx = low[0] + dx * t1;
      const bz = low[2] + dz * t1;
      const c0: XZPoint = [ax - rx * halfW, az - rz * halfW];
      const c1: XZPoint = [ax + rx * halfW, az + rz * halfW];
      const c2: XZPoint = [bx + rx * halfW, bz + rz * halfW];
      const c3: XZPoint = [bx - rx * halfW, bz - rz * halfW];
      groundSurfaces.push({
        id: `fb-${fl.id}-s${s + 1}`,
        label: `${fl.label}第${s + 1}级`,
        minX: Number(Math.min(c0[0], c1[0], c2[0], c3[0]).toFixed(3)),
        maxX: Number(Math.max(c0[0], c1[0], c2[0], c3[0]).toFixed(3)),
        minZ: Number(Math.min(c0[1], c1[1], c2[1], c3[1]).toFixed(3)),
        maxZ: Number(Math.max(c0[1], c1[1], c2[1], c3[1]).toFixed(3)),
        elevationY: Number((low[1] + (s + 1) * stepRiser + fl.topBias).toFixed(3)),
      });
    }
  }

  for (const land of V74_ROAD_STAIR_MASTER.landings) {
    let cx = 0;
    let cz = 0;
    for (const p of land.points) {
      cx += p[0];
      cz += p[1];
    }
    cx /= land.points.length;
    cz /= land.points.length;
    const expanded: XZPoint[] =
      land.id === "R21-summit-threshold"
        ? [
            [Number((land.points[0][0] + 0.55).toFixed(3)), Number((land.points[0][1] + 1.15).toFixed(3))],
            [Number((land.points[1][0] + 0.85).toFixed(3)), Number((land.points[1][1] - 0.15).toFixed(3))],
            [-5.25, -206.4],
            [-10.75, -206.4],
            [-10.75, -204.6],
          ]
        : land.points.map(([px, pz]) => {
            const vx = px - cx;
            const vz = pz - cz;
            const vl = Math.hypot(vx, vz) || 1;
            return [Number((px + (vx / vl) * 0.45).toFixed(3)), Number((pz + (vz / vl) * 0.45).toFixed(3))];
          });
    walkableRegions.push({
      id: `walk-${land.id}`,
      label: land.label,
      kind: "stone-path",
      shape: "polygon",
      points: expanded,
    });

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [px, pz] of land.points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    groundSurfaces.push({
      id: `fb-${land.id}`,
      label: land.label,
      minX: Number(minX.toFixed(3)),
      maxX: Number(maxX.toFixed(3)),
      minZ: Number(minZ.toFixed(3)),
      maxZ: Number(maxZ.toFixed(3)),
      elevationY: Number(land.topY.toFixed(3)),
    });
  }

  for (const rp of V74_ROAD_STAIR_MASTER.ramps) {
    const dx = rp.end[0] - rp.start[0];
    const dy = rp.end[1] - rp.start[1];
    const dz = rp.end[2] - rp.start[2];
    const horizLen = Math.hypot(dx, dz);
    if (horizLen < 0.2) continue;
    const tx = dx / horizLen;
    const tz = dz / horizLen;
    const rx = -tz;
    const rz = tx;
    const yawDeg = Number(((Math.atan2(dx, dz) * 180) / Math.PI).toFixed(3));
    const halfW = rp.width * 0.5;
    const midX = (rp.start[0] + rp.end[0]) * 0.5;
    const midZ = (rp.start[2] + rp.end[2]) * 0.5;
    const minY = Math.min(rp.start[1], rp.end[1]) - 0.1;
    const maxY = Math.max(rp.start[1], rp.end[1]) + rp.curbHeight + 0.95;
    const midY = (minY + maxY) * 0.5;
    const fullH = maxY - minY;
    for (const side of [-1, 1] as const) {
      const lat = side * (halfW + rp.curbWidth * 0.5);
      cheekProxies.push({
        id: `${rp.id}-cheek-${side < 0 ? "l" : "r"}`,
        label: `${rp.label}护栏`,
        kind: "box",
        category: "wall",
        center: [
          Number((midX + rx * lat).toFixed(3)),
          Number(midY.toFixed(3)),
          Number((midZ + rz * lat).toFixed(3)),
        ],
        size: [rp.curbWidth, Number(fullH.toFixed(3)), Number(horizLen.toFixed(3))],
        rotationYDeg: yawDeg,
        isTestProxy: false,
      });
    }

    const padLong = 0.55;
    const padLat = halfW + 0.14;
    const sExt: XZPoint = [rp.start[0] - tx * padLong, rp.start[2] - tz * padLong];
    const eExt: XZPoint = [rp.end[0] + tx * padLong, rp.end[2] + tz * padLong];
    walkableRegions.push({
      id: `walk-${rp.id}`,
      label: rp.label,
      kind: "stone-path",
      shape: "polygon",
      points: [
        [Number((sExt[0] - rx * padLat).toFixed(3)), Number((sExt[1] - rz * padLat).toFixed(3))],
        [Number((sExt[0] + rx * padLat).toFixed(3)), Number((sExt[1] + rz * padLat).toFixed(3))],
        [Number((eExt[0] + rx * padLat).toFixed(3)), Number((eExt[1] + rz * padLat).toFixed(3))],
        [Number((eExt[0] - rx * padLat).toFixed(3)), Number((eExt[1] - rz * padLat).toFixed(3))],
      ],
    });

    const sliceCount = Math.max(4, Math.ceil(horizLen / 0.42));
    for (let s = 0; s < sliceCount; s++) {
      const t0 = s / sliceCount;
      const t1 = (s + 1) / sliceCount;
      const tm = (t0 + t1) * 0.5;
      const ax = rp.start[0] + dx * t0;
      const az = rp.start[2] + dz * t0;
      const bx = rp.start[0] + dx * t1;
      const bz = rp.start[2] + dz * t1;
      const c0: XZPoint = [ax - rx * halfW, az - rz * halfW];
      const c1: XZPoint = [ax + rx * halfW, az + rz * halfW];
      const c2: XZPoint = [bx + rx * halfW, bz + rz * halfW];
      const c3: XZPoint = [bx - rx * halfW, bz - rz * halfW];
      groundSurfaces.push({
        id: `fb-${rp.id}-s${s + 1}`,
        label: rp.label,
        minX: Number(Math.min(c0[0], c1[0], c2[0], c3[0]).toFixed(3)),
        maxX: Number(Math.max(c0[0], c1[0], c2[0], c3[0]).toFixed(3)),
        minZ: Number(Math.min(c0[1], c1[1], c2[1], c3[1]).toFixed(3)),
        maxZ: Number(Math.max(c0[1], c1[1], c2[1], c3[1]).toFixed(3)),
        elevationY: Number((rp.start[1] + dy * tm).toFixed(3)),
      });
    }
  }

  for (const rb of V74_ROAD_STAIR_MASTER.ribbons) {
    const hw = rb.width * 0.5 + 0.18;
    for (let i = 0; i < rb.points.length - 1; i++) {
      const a = rb.points[i];
      const b = rb.points[i + 1];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz);
      if (len < 0.08) continue;
      const tx = dx / len;
      const tz = dz / len;
      const rx = -tz;
      const rz = tx;
      const padLong = 0.55;
      const sExt: XZPoint = [a[0] - tx * padLong, a[2] - tz * padLong];
      const eExt: XZPoint = [b[0] + tx * padLong, b[2] + tz * padLong];
      walkableRegions.push({
        id: `walk-${rb.id}-${i}`,
        label: `${rb.roadId}平道`,
        kind: "stone-path",
        shape: "polygon",
        points: [
          [Number((sExt[0] - rx * hw).toFixed(3)), Number((sExt[1] - rz * hw).toFixed(3))],
          [Number((sExt[0] + rx * hw).toFixed(3)), Number((sExt[1] + rz * hw).toFixed(3))],
          [Number((eExt[0] + rx * hw).toFixed(3)), Number((eExt[1] + rz * hw).toFixed(3))],
          [Number((eExt[0] - rx * hw).toFixed(3)), Number((eExt[1] - rz * hw).toFixed(3))],
        ],
      });
    }
  }

  return { cheekProxies, walkableRegions, groundSurfaces };
}
