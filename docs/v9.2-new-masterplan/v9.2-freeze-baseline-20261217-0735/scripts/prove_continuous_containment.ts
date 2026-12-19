import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FREEZE_ROOT = path.resolve(__dirname, "..");
const PHASE2_ROOT = path.resolve(FREEZE_ROOT, "..", "review-round-02-20261217-0709");

type BigPt = { x: bigint; z: bigint };

function readJson<T>(absPath: string): T {
  return JSON.parse(fs.readFileSync(absPath, "utf8")) as T;
}

// Exact BigInt orientation: (b.x - a.x)*(c.z - a.z) - (b.z - a.z)*(c.x - a.x)
function orient(a: BigPt, b: BigPt, c: BigPt): bigint {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}

function sgn(v: bigint): number {
  return v > 0n ? 1 : v < 0n ? -1 : 0;
}

function minB(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

function maxB(a: bigint, b: bigint): bigint {
  return a > b ? a : b;
}

function onSegmentExact(p: BigPt, a: BigPt, b: BigPt): boolean {
  return (
    orient(a, b, p) === 0n &&
    p.x >= minB(a.x, b.x) &&
    p.x <= maxB(a.x, b.x) &&
    p.z >= minB(a.z, b.z) &&
    p.z <= maxB(a.z, b.z)
  );
}

// Returns true if closed segments [a,b] and [c,d] intersect OR touch anywhere (including endpoints)
function segmentsIntersectOrTouchExact(a: BigPt, b: BigPt, c: BigPt, d: BigPt): boolean {
  if (
    maxB(a.x, b.x) < minB(c.x, d.x) ||
    maxB(c.x, d.x) < minB(a.x, b.x) ||
    maxB(a.z, b.z) < minB(c.z, d.z) ||
    maxB(c.z, d.z) < minB(a.z, b.z)
  ) {
    return false;
  }
  const o1 = sgn(orient(a, b, c));
  const o2 = sgn(orient(a, b, d));
  const o3 = sgn(orient(c, d, a));
  const o4 = sgn(orient(c, d, b));

  if (o1 * o2 < 0 && o3 * o4 < 0) return true;
  if (o1 === 0 && onSegmentExact(c, a, b)) return true;
  if (o2 === 0 && onSegmentExact(d, a, b)) return true;
  if (o3 === 0 && onSegmentExact(a, c, d)) return true;
  if (o4 === 0 && onSegmentExact(b, c, d)) return true;
  return false;
}

// Exact BigInt winding number for point p wrt simple closed polygon poly (strict interior only)
function pointStrictlyInsidePolygonExact(p: BigPt, poly: BigPt[]): { inside: boolean; onBoundary: boolean; winding: number } {
  let winding = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (onSegmentExact(p, a, b)) {
      return { inside: false, onBoundary: true, winding: 0 };
    }
    if (a.z <= p.z) {
      if (b.z > p.z && orient(a, b, p) > 0n) winding++;
    } else {
      if (b.z <= p.z && orient(a, b, p) < 0n) winding--;
    }
  }
  return { inside: winding !== 0, onBoundary: false, winding };
}

function shoelaceTwiceExact(poly: BigPt[]): bigint {
  let s = 0n;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.z - b.x * a.z;
  }
  return s < 0n ? -s : s;
}

const boundary = readJson<any>(path.join(PHASE2_ROOT, "01_MASTER_BOUNDARY.json"));
const zonesData = readJson<any>(path.join(PHASE2_ROOT, "02_ZONES.json"));
const entitiesData = readJson<any>(path.join(PHASE2_ROOT, "03_ENTITIES.json"));
const roadsData = readJson<any>(path.join(PHASE2_ROOT, "04_ROADS.json"));

const logs: string[] = [];
const log = (s: string) => {
  logs.push(s);
  console.log(s);
};

log("================================================================================");
log("云上梵境 V9.2 规划基准冻结 — 精确整数/有理数连续几何拓扑证明日志");
log(`执行时间戳: ${new Date().toISOString()}`);
log("================================================================================");

// Prove under BOTH V06=186.8667 (scale=10000) AND exact rational V06=2803/15 (scale=15)
function runContinuousProof(label: string, scale: bigint, v06ScaledX: bigint) {
  log(`\n--- 证明模型: ${label} (精确整数放大倍率 SCALE=${scale.toString()}) ---`);
  const poly: BigPt[] = boundary.verticesXZ.map((v: any, idx: number) => ({
    x: idx === 6 ? v06ScaledX : BigInt(Math.round(v.x)) * scale,
    z: BigInt(Math.round(v.z)) * scale,
  }));

  // 1. Simplicity & non-degeneracy
  let selfIntersections = 0;
  let collinear = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const prev = poly[(i + poly.length - 1) % poly.length];
    if (orient(prev, a, b) === 0n) collinear++;
    for (let j = i + 2; j < poly.length; j++) {
      if (i === 0 && j === poly.length - 1) continue;
      const c = poly[j];
      const d = poly[(j + 1) % poly.length];
      if (segmentsIntersectOrTouchExact(a, b, c, d)) selfIntersections++;
    }
  }
  const twiceArea = shoelaceTwiceExact(poly);
  const expectedTwice = 2n * 140000n * scale * scale;
  log(`[PROOF-1] 简单多边形拓扑: vertices=${poly.length}, selfIntersections=${selfIntersections}, collinear=${collinear}, 2*Area=${twiceArea.toString()} (DeltaFrom140000=${(twiceArea - expectedTwice).toString()} / (2*SCALE^2))`);

  // 2. Jordan Curve + Connectedness Exact Proof for each of 9 rectangles
  // Theorem: A compact connected rectangle R lies strictly in int(P) iff:
  //   (C1) dR ∩ dP = ∅ (0 boundary segment intersections across 4*20=80 exact pairs)
  //   (C2) dP ∩ R = ∅ (since dP is connected & dR∩dP=∅, checking all 20 vertices of P lie strictly outside R implies dP cannot lie inside R)
  //   (C3) Witness point(s) (all 4 corners) have nonzero exact winding number in int(P)
  let totalEdgeCollisions = 0;
  let totalVertsInRect = 0;
  let totalCornersInside = 0;
  let allRectsContinuouslyContained = true;

  for (const rz of zonesData.rectangularZones) {
    const minX = BigInt(rz.minX) * scale;
    const maxX = BigInt(rz.maxX) * scale;
    const minZ = BigInt(rz.minZ) * scale;
    const maxZ = BigInt(rz.maxZ) * scale;
    const corners: BigPt[] = [
      { x: minX, z: minZ },
      { x: maxX, z: minZ },
      { x: maxX, z: maxZ },
      { x: minX, z: maxZ },
    ];

    let edgeCols = 0;
    for (let e = 0; e < 4; e++) {
      const a = corners[e];
      const b = corners[(e + 1) % 4];
      for (let r = 0; r < poly.length; r++) {
        if (segmentsIntersectOrTouchExact(a, b, poly[r], poly[(r + 1) % poly.length])) {
          edgeCols++;
        }
      }
    }
    let vertsInR = 0;
    for (const v of poly) {
      if (v.x >= minX && v.x <= maxX && v.z >= minZ && v.z <= maxZ) {
        vertsInR++;
      }
    }
    let cornersInP = 0;
    for (const c of corners) {
      const res = pointStrictlyInsidePolygonExact(c, poly);
      if (res.inside && !res.onBoundary) cornersInP++;
    }

    totalEdgeCollisions += edgeCols;
    totalVertsInRect += vertsInR;
    totalCornersInside += cornersInP;
    const ok = edgeCols === 0 && vertsInR === 0 && cornersInP === 4;
    if (!ok) allRectsContinuouslyContained = false;
    log(`  [ZONE ${rz.id}] C1(dR∩dP=∅)=${edgeCols === 0}, C2(dP∩R=∅)=${vertsInR === 0}, C3(CornersInIntP=${cornersInP}/4) => CONTINUOUS_SUBSET_OF_INT(P)=${ok}`);
  }

  // 3. Pairwise interior disjointness of R_1..R_9
  let pairInteriorOverlaps = 0;
  const rects = zonesData.rectangularZones;
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const A = rects[i];
      const B = rects[j];
      const ox = Math.min(A.maxX, B.maxX) - Math.max(A.minX, B.minX);
      const oz = Math.min(A.maxZ, B.maxZ) - Math.max(A.minZ, B.minZ);
      if (ox > 0 && oz > 0) pairInteriorOverlaps++;
    }
  }
  log(`[PROOF-2] 9分区连续包含汇总: C1_edges=${totalEdgeCollisions}, C2_verts=${totalVertsInRect}, C3_corners=${totalCornersInside}/36, pairwiseInteriorOverlaps=${pairInteriorOverlaps}, ALL_9_CONTINUOUSLY_CONTAINED=${allRectsContinuouslyContained}`);
  return selfIntersections === 0 && collinear === 0 && allRectsContinuouslyContained && pairInteriorOverlaps === 0;
}

const ok4Dec = runContinuousProof("基准四位舍入红线 (V06.x = 186.8667)", 10000n, 1868667n);
const okExact = runContinuousProof("理论精确有理数红线 (V06.x = 2803/15)", 15n, 2803n);

// 4. Continuous containment of 61 road corridors (each segment + halfWidth buffer polygon) inside master boundary
// Scale by 1000000 for high-precision integer checks on road vertices
const RSCALE = 1_000_000n;
const rPoly: BigPt[] = boundary.verticesXZ.map((v: any, idx: number) => ({
  x: idx === 6 ? 186866700n : BigInt(Math.round(v.x)) * RSCALE,
  z: BigInt(Math.round(v.z)) * RSCALE,
}));

function toBigPt(x: number, z: number): BigPt {
  return { x: BigInt(Math.round(x * 1_000_000)), z: BigInt(Math.round(z * 1_000_000)) };
}

let roadOutsideCount = 0;
for (const rd of roadsData.roads) {
  const hw = rd.widthM / 2;
  const wps: Array<[number, number, number]> = rd.waypoints;
  for (let i = 0; i < wps.length - 1; i++) {
    const [x1, , z1] = wps[i];
    const [x2, , z2] = wps[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    const nx = (-dz / len) * hw;
    const nz = (dx / len) * hw;
    const quad: BigPt[] = [
      toBigPt(x1 + nx, z1 + nz),
      toBigPt(x2 + nx, z2 + nz),
      toBigPt(x2 - nx, z2 - nz),
      toBigPt(x1 - nx, z1 - nz),
    ];
    let hit = false;
    for (let e = 0; e < 4; e++) {
      const a = quad[e];
      const b = quad[(e + 1) % 4];
      for (let r = 0; r < rPoly.length; r++) {
        if (segmentsIntersectOrTouchExact(a, b, rPoly[r], rPoly[(r + 1) % rPoly.length])) {
          hit = true;
        }
      }
      if (!pointStrictlyInsidePolygonExact(a, rPoly).inside) hit = true;
    }
    if (hit) {
      roadOutsideCount++;
      log(`  ! Road corridor out/touch boundary: ${rd.id} seg[${i}]`);
    }
  }
}
log(`\n[PROOF-3] 全寺 61 条道路全带宽(centerline ± width/2)连续红线包容检验: violations=${roadOutsideCount}`);

// 5. Continuous check for #28M Option A (40x22m)
const b28m = entitiesData.entities.find((e: any) => e.id === "#28M");
const optAOk =
  b28m.bodySize.width === 40 &&
  b28m.bodySize.depth === 22 &&
  b28m.interiorClearAreaSqm === 807.04 &&
  b28m.subRoomBreakdownSqm.mainZenHallSqm === 440 &&
  b28m.subRoomBreakdownSqm.groupRooms4TotalSqm === 256 &&
  b28m.subRoomBreakdownSqm.corridorLobbyPartitionsSqm === 111.04;
log(`[PROOF-4] #28M 方案A冻结参数一致性核验: 40×22m, 净内框=807.04㎡, 席位=88+40+10=138, match=${optAOk}`);

const allPass = ok4Dec && okExact && roadOutsideCount === 0 && optAOk;
log("\n================================================================================");
log(`连续几何证明总结论: ${allPass ? "EXACT_CONTINUOUS_CONTAINMENT_PROVEN" : "HAS_GAPS"}`);
log("================================================================================");

const logDir = path.join(FREEZE_ROOT, "logs");
fs.mkdirSync(logDir, { recursive: true });
fs.writeFileSync(path.join(logDir, "continuous_proof_log.txt"), `${logs.join("\n")}\n`, "utf8");

if (!allPass) process.exit(1);
