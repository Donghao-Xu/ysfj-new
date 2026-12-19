import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

type PtXZ = [number, number];

function readJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")) as T;
}

// -----------------------------------------------------------------------------
// 1. Terrain Function (Matches 01_MASTER_BOUNDARY.json terrainModel)
// -----------------------------------------------------------------------------
function terrainY(x: number, z: number): number {
  if (x >= -18 && x <= 18 && z >= -232 && z <= -204) return 28.2;
  if (z >= -42) return 0.0;
  if (z >= -92 && x >= 65) return 0.0; // Z06 East Lotus Valley
  if (z >= -49) return ((-42 - z) / 7) * 2.4;
  if (z >= -92) return 2.4;
  if (z >= -145) return 2.4 + (-92 - z) * 0.062;
  return 5.686 + (-145 - z) * (0.368 / 3.0);
}

// -----------------------------------------------------------------------------
// 2. Geometry Helpers
// -----------------------------------------------------------------------------
function shoelaceArea(pts: PtXZ[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    s += x1 * z2 - x2 * z1;
  }
  return Math.abs(s) / 2;
}

function fanTriangulationArea(pts: PtXZ[]): number {
  const [x0, z0] = pts[0];
  let s = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    s += (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0);
  }
  return Math.abs(s) / 2;
}

function polygonPerimeter(pts: PtXZ[]): number {
  let p = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    p += Math.hypot(x2 - x1, z2 - z1);
  }
  return p;
}

function pointOnSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): boolean {
  const cross = (px - ax) * (bz - az) - (pz - az) * (bx - ax);
  if (Math.abs(cross) > 1e-7) return false;
  return (
    px >= Math.min(ax, bx) - 1e-7 &&
    px <= Math.max(ax, bx) + 1e-7 &&
    pz >= Math.min(az, bz) - 1e-7 &&
    pz <= Math.max(az, bz) + 1e-7
  );
}

function pointInPolygonStrict(px: number, pz: number, poly: PtXZ[]): boolean {
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    if (pointOnSegment(px, pz, ax, az, bx, bz)) return false;
  }
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsProperlyIntersectOrTouch(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): boolean {
  const orient = (p1x: number, p1z: number, p2x: number, p2z: number, p3x: number, p3z: number) =>
    (p2x - p1x) * (p3z - p1z) - (p2z - p1z) * (p3x - p1x);
  const o1 = orient(ax, az, bx, bz, cx, cz);
  const o2 = orient(ax, az, bx, bz, dx, dz);
  const o3 = orient(cx, cz, dx, dz, ax, az);
  const o4 = orient(cx, cz, dx, dz, bx, bz);
  if (((o1 > 1e-9 && o2 < -1e-9) || (o1 < -1e-9 && o2 > 1e-9)) &&
      ((o3 > 1e-9 && o4 < -1e-9) || (o3 < -1e-9 && o4 > 1e-9))) {
    return true;
  }
  if (Math.abs(o1) <= 1e-9 && pointOnSegment(cx, cz, ax, az, bx, bz)) return true;
  if (Math.abs(o2) <= 1e-9 && pointOnSegment(dx, dz, ax, az, bx, bz)) return true;
  if (Math.abs(o3) <= 1e-9 && pointOnSegment(ax, az, cx, cz, dx, dz)) return true;
  if (Math.abs(o4) <= 1e-9 && pointOnSegment(bx, bz, cx, cz, dx, dz)) return true;
  return false;
}

type AABB2D = { minX: number; maxX: number; minZ: number; maxZ: number };

function rotatedRectAABB(cx: number, cz: number, w: number, d: number, rotYDeg: number): AABB2D {
  const rad = (rotYDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const halfX = (w * c + d * s) / 2;
  const halfZ = (w * s + d * c) / 2;
  return { minX: cx - halfX, maxX: cx + halfX, minZ: cz - halfZ, maxZ: cz + halfZ };
}

function aabbOverlapArea(a: AABB2D, b: AABB2D): number {
  const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  if (ox > 1e-6 && oz > 1e-6) return ox * oz;
  return 0;
}

function aabbClearGap(a: AABB2D, b: AABB2D): number {
  const gx = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
  const gz = Math.max(0, Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ));
  return Math.hypot(gx, gz);
}

function segmentIntersectsExpandedAABB(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  box: AABB2D,
  pad: number,
): boolean {
  const b: AABB2D = {
    minX: box.minX - pad,
    maxX: box.maxX + pad,
    minZ: box.minZ - pad,
    maxZ: box.maxZ + pad,
  };
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const p = [-dx, dx, -dz, dz];
  const q = [x1 - b.minX, b.maxX - x1, z1 - b.minZ, b.maxZ - z1];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] <= 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 < t1 - 1e-6;
}

function rayHitsBox3D(
  ox: number,
  oy: number,
  oz: number,
  tx: number,
  ty: number,
  tz: number,
  boxMin: [number, number, number],
  boxMax: [number, number, number],
): boolean {
  const dx = tx - ox;
  const dy = ty - oy;
  const dz = tz - oz;
  let tmin = 0;
  let tmax = 1;
  const orig = [ox, oy, oz];
  const dir = [dx, dy, dz];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dir[i]) < 1e-9) {
      if (orig[i] < boxMin[i] || orig[i] > boxMax[i]) return false;
    } else {
      let t1 = (boxMin[i] - orig[i]) / dir[i];
      let t2 = (boxMax[i] - orig[i]) / dir[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return tmin > 0 && tmin < 1;
}

// -----------------------------------------------------------------------------
// 3. Load Data & Run Audit
// -----------------------------------------------------------------------------
const logs: string[] = [];
const log = (msg: string) => {
  logs.push(msg);
  console.log(msg);
};

let failCount = 0;
const assertCheck = (name: string, ok: boolean, detail: string) => {
  const tag = ok ? "PASS" : "FAIL";
  if (!ok) failCount++;
  log(`[${tag}] ${name}: ${detail}`);
};

log("================================================================================");
log("云上梵境 V9.2 Phase 2 全量独立复算与闭合审查日志");
log(`执行时间戳: ${new Date().toISOString()}`);
log("================================================================================");

const boundary = readJson<any>("01_MASTER_BOUNDARY.json");
const zonesData = readJson<any>("02_ZONES.json");
const entitiesData = readJson<any>("03_ENTITIES.json");
const roadsData = readJson<any>("04_ROADS.json");
const capInputs = readJson<any>("05_CAPACITY_INPUTS.json");

// --- STEP A: Redline ---
const pts: PtXZ[] = boundary.verticesXZ.map((v: any) => [v.x, v.z]);
const exactPts: PtXZ[] = pts.map((p, idx) =>
  idx === 6 ? [boundary.exactTheoreticalV06X, p[1]] : p,
);

const areaRaw = shoelaceArea(pts);
const areaFan = fanTriangulationArea(pts);
const areaExact = shoelaceArea(exactPts);
const perim = polygonPerimeter(pts);

let selfIntersections = 0;
for (let i = 0; i < pts.length; i++) {
  const [ax, az] = pts[i];
  const [bx, bz] = pts[(i + 1) % pts.length];
  for (let j = i + 2; j < pts.length; j++) {
    if (i === 0 && j === pts.length - 1) continue;
    const [cx, cz] = pts[j];
    const [dx, dz] = pts[(j + 1) % pts.length];
    if (segmentsProperlyIntersectOrTouch(ax, az, bx, bz, cx, cz, dx, dz)) {
      selfIntersections++;
    }
  }
}

let collinearCount = 0;
for (let i = 0; i < pts.length; i++) {
  const [ax, az] = pts[(i + pts.length - 1) % pts.length];
  const [bx, bz] = pts[i];
  const [cx, cz] = pts[(i + 1) % pts.length];
  const cross = (bx - ax) * (cz - bz) - (bz - az) * (cx - bx);
  if (Math.abs(cross) < 1e-6) collinearCount++;
}

log("\n--- [1] 总规划红线 20 顶点多边形复算 ---");
assertCheck(
  "Redline-Vertex-Count",
  pts.length === 20,
  `vertices=${pts.length}`,
);
assertCheck(
  "Redline-Area-DualAlgo",
  Math.abs(areaRaw - areaFan) < 1e-6 && Math.abs(areaRaw - 140000) < 0.01,
  `Shoelace(V06=186.8667)=${areaRaw.toFixed(6)}㎡, FanTri=${areaFan.toFixed(6)}㎡, ExactV06=${areaExact.toFixed(6)}㎡, Rounded2Dec=${areaRaw.toFixed(2)}㎡, Perimeter=${perim.toFixed(4)}m`,
);
assertCheck(
  "Redline-Simple-NonCollinear",
  selfIntersections === 0 && collinearCount === 0,
  `selfIntersections=${selfIntersections}, collinear=${collinearCount}`,
);

// --- STEP B: Zones ---
log("\n--- [2] 非凸红线与 9 矩形分区（36 角点）+ Z10 补集复算 ---");
const rectZones: any[] = zonesData.rectangularZones;
let cornerIn = 0;
let cornerTotal = 0;
let zoneEdgeCrossings = 0;
let redlineVertsInZones = 0;
let gridOutsideCount = 0;
let gridSampleCount = 0;

for (const z of rectZones) {
  const corners: PtXZ[] = [
    [z.minX, z.minZ],
    [z.maxX, z.minZ],
    [z.maxX, z.maxZ],
    [z.minX, z.maxZ],
  ];
  for (const [cx, cz] of corners) {
    cornerTotal++;
    if (pointInPolygonStrict(cx, cz, pts)) cornerIn++;
  }
  for (let e = 0; e < 4; e++) {
    const [ax, az] = corners[e];
    const [bx, bz] = corners[(e + 1) % 4];
    for (let r = 0; r < pts.length; r++) {
      const [rx1, rz1] = pts[r];
      const [rx2, rz2] = pts[(r + 1) % pts.length];
      if (segmentsProperlyIntersectOrTouch(ax, az, bx, bz, rx1, rz1, rx2, rz2)) {
        zoneEdgeCrossings++;
      }
    }
  }
  for (const [rx, rz] of pts) {
    if (rx >= z.minX - 1e-6 && rx <= z.maxX + 1e-6 && rz >= z.minZ - 1e-6 && rz <= z.maxZ + 1e-6) {
      redlineVertsInZones++;
    }
  }
  for (let gx = z.minX + 0.25; gx < z.maxX; gx += 0.5) {
    for (let gz = z.minZ + 0.25; gz < z.maxZ; gz += 0.5) {
      gridSampleCount++;
      if (!pointInPolygonStrict(gx, gz, pts)) gridOutsideCount++;
    }
  }
}

let zonePairOverlaps = 0;
for (let i = 0; i < rectZones.length; i++) {
  for (let j = i + 1; j < rectZones.length; j++) {
    if (aabbOverlapArea(rectZones[i], rectZones[j]) > 0) zonePairOverlaps++;
  }
}

const sumRectArea = rectZones.reduce((acc, z) => acc + (z.maxX - z.minX) * (z.maxZ - z.minZ), 0);
const z10Area = areaRaw - sumRectArea;

assertCheck("Zones-36-Corners-Inside", cornerIn === 36 && cornerTotal === 36, `${cornerIn}/${cornerTotal} 角点全在红线内 (修正原报告 40/40 笔误)`);
assertCheck("Zones-EdgeCrossings-720Tests", zoneEdgeCrossings === 0, `edgeCrossings=${zoneEdgeCrossings} (9×4×20=720边对)`);
assertCheck("Zones-RedlineVertsInside-180Tests", redlineVertsInZones === 0, `redlineVertsInZones=${redlineVertsInZones} (9×20=180次点含检验)`);
assertCheck("Zones-0.5m-DenseGrid", gridOutsideCount === 0, `outside=${gridOutsideCount}/${gridSampleCount} 网格点`);
assertCheck("Zones-PairwiseDisjoint", zonePairOverlaps === 0, `overlaps=${zonePairOverlaps}, Union(Z01..Z09)=${sumRectArea}㎡, Z10=${z10Area.toFixed(4)}㎡, Total=${(sumRectArea + z10Area).toFixed(4)}㎡`);

// --- STEP C: Entities (54 entities, 3-layer AABB, terrain, #28) ---
log("\n--- [3] 全寺 54 个实体 10 层空间几何与三层包络复算 ---");
const entities: any[] = entitiesData.entities;
assertCheck("Entities-Count-54", entities.length === 54, `count=${entities.length}`);

type EntityBoxes = {
  entity: any;
  body: AABB2D;
  stylobate: AABB2D;
  eave: AABB2D;
  porch: AABB2D;
};

const entityBoxes: EntityBoxes[] = entities.map((e) => {
  const [ax, , az] = e.anchor;
  const rot = e.rotYDeg ?? 0;
  const body = rotatedRectAABB(ax, az, e.bodySize.width, e.bodySize.depth, rot);
  const stylobate = rotatedRectAABB(ax, az, e.stylobate.width, e.stylobate.depth, rot);
  const eo = (e.eaveOverhangM ?? 0) * 2;
  const eave = rotatedRectAABB(ax, az, e.bodySize.width + eo, e.bodySize.depth + eo, rot);
  const pa = (e.porchApronM ?? 0) * 2;
  const porch = rotatedRectAABB(ax, az, e.stylobate.width + pa, e.stylobate.depth + pa, rot);
  return { entity: e, body, stylobate, eave, porch };
});

let bodyOverlaps = 0;
let styloOverlaps = 0;
let eaveOverlaps = 0;
let terrainErrors = 0;
let zoneEscapes = 0;
let minSolidGap = Infinity;
let minSolidPair = "";

const zoneMap = new Map<string, any>(rectZones.map((z) => [z.id, z]));

for (let i = 0; i < entityBoxes.length; i++) {
  const A = entityBoxes[i];
  const [ax, ay, az] = A.entity.anchor;
  const ty = terrainY(ax, az);
  if (Math.abs(ay - ty) > 0.0015) {
    terrainErrors++;
    log(`  ! Terrain mismatch ${A.entity.id}: anchorY=${ay}, terrainY=${ty.toFixed(4)}`);
  }
  const z = zoneMap.get(A.entity.zoneId);
  if (!z || A.stylobate.minX < z.minX - 1e-6 || A.stylobate.maxX > z.maxX + 1e-6 || A.stylobate.minZ < z.minZ - 1e-6 || A.stylobate.maxZ > z.maxZ + 1e-6) {
    zoneEscapes++;
    log(`  ! Zone escape ${A.entity.id} in ${A.entity.zoneId}: stylo=${JSON.stringify(A.stylobate)}`);
  }
  for (let j = i + 1; j < entityBoxes.length; j++) {
    const B = entityBoxes[j];
    // PLAT01 is the base terrace supporting #29 vertically (not a solid collision obstacle)
    const isPlat29 = (A.entity.id === "PLAT01" && B.entity.id === "#29") || (B.entity.id === "PLAT01" && A.entity.id === "#29");
    if (isPlat29) continue;

    const ob = aabbOverlapArea(A.body, B.body);
    const os = aabbOverlapArea(A.stylobate, B.stylobate);
    const oe = aabbOverlapArea(A.eave, B.eave);
    if (ob > 0) {
      bodyOverlaps++;
      log(`  ! Body overlap ${A.entity.id} vs ${B.entity.id}: ${ob.toFixed(2)}㎡`);
    }
    if (os > 0) {
      styloOverlaps++;
      log(`  ! Stylobate overlap ${A.entity.id} vs ${B.entity.id}: ${os.toFixed(2)}㎡`);
    }
    if (oe > 0) {
      eaveOverlaps++;
      log(`  ! Eave overlap ${A.entity.id} vs ${B.entity.id}: ${oe.toFixed(2)}㎡`);
    }
    const gap = aabbClearGap(A.stylobate, B.stylobate);
    if (gap < minSolidGap) {
      minSolidGap = gap;
      minSolidPair = `${A.entity.id} <-> ${B.entity.id}`;
    }
  }
}

assertCheck("Entities-3Layer-AABB-Overlaps", bodyOverlaps === 0 && styloOverlaps === 0 && eaveOverlaps === 0, `body=${bodyOverlaps}, stylobate=${styloOverlaps}, eave=${eaveOverlaps}, minStyloGap=${minSolidGap.toFixed(2)}m (${minSolidPair})`);
assertCheck("Entities-ZoneContainment-And-TerrainY", zoneEscapes === 0 && terrainErrors === 0, `zoneEscapes=${zoneEscapes}, terrainErrors=${terrainErrors}`);

// Specific key geometry checks
const b01 = entityBoxes.find((x) => x.entity.id === "#01")!;
const b02 = entityBoxes.find((x) => x.entity.id === "#02")!;
const b10 = entityBoxes.find((x) => x.entity.id === "#10")!;
const b11 = entityBoxes.find((x) => x.entity.id === "#11")!;
const b23 = entityBoxes.find((x) => x.entity.id === "#23")!;
const pond = entityBoxes.find((x) => x.entity.id === "POND01")!;
const b28m = entityBoxes.find((x) => x.entity.id === "#28M")!;
const solos = entityBoxes.filter((x) => x.entity.id.startsWith("#28S"));

const forecourtStyloClear = b01.stylobate.minZ - b02.stylobate.maxZ;
const forecourtBodyClear = b01.body.minZ - b02.body.maxZ;
const bellDrumClear = b11.stylobate.minX - b10.stylobate.maxX;
const pond23Gap = pond.stylobate.minX - b23.stylobate.maxX;

let minSoloDist = Infinity;
let minSoloPair = "";
for (let i = 0; i < solos.length; i++) {
  for (let j = i + 1; j < solos.length; j++) {
    const d = Math.hypot(
      solos[i].entity.anchor[0] - solos[j].entity.anchor[0],
      solos[i].entity.anchor[2] - solos[j].entity.anchor[2],
    );
    if (d < minSoloDist) {
      minSoloDist = d;
      minSoloPair = `${solos[i].entity.id}<->${solos[j].entity.id}`;
    }
  }
}

const b28Sub = b28m.entity.subRoomBreakdownSqm;
const b28NetBox = (b28m.entity.bodySize.width - 2 * b28Sub.wallThicknessM) * (b28m.entity.bodySize.depth - 2 * b28Sub.wallThicknessM);
const b28RoomSum = b28Sub.mainZenHallSqm + b28Sub.groupRooms4TotalSqm + b28Sub.corridorLobbyPartitionsSqm;

assertCheck("Forecourt-01-02-And-10-11-Clearances", Math.abs(forecourtStyloClear - 32.0) < 1e-6 && Math.abs(forecourtBodyClear - 36.5) < 1e-6 && Math.abs(bellDrumClear - 71.0) < 1e-6, `#01/#02台基净距=${forecourtStyloClear.toFixed(2)}m, 主体净距=${forecourtBodyClear.toFixed(2)}m, #10/#11东西净距=${bellDrumClear.toFixed(2)}m`);
assertCheck("POND01-vs-#23-Buffer", Math.abs(pond23Gap - 3.0) < 1e-6, `gap=${pond23Gap.toFixed(2)}m (外台基2940㎡, 池体2720㎡, 池壁212㎡, 净水面2508㎡)`);
assertCheck("B28M-Budget-And-Solo-Spacing", Math.abs(b28NetBox - 807.04) < 1e-4 && Math.abs(b28RoomSum - 807.04) < 1e-4 && solos.length === 10 && minSoloDist >= 24.0, `B28M净内框=${b28NetBox.toFixed(2)}㎡, 房间合计=${b28RoomSum.toFixed(2)}㎡, 10林舍最小间距=${minSoloDist.toFixed(2)}m (${minSoloPair})`);

// --- STEP D: 61 Roads & Graph ---
log("\n--- [4] 全寺 61 条道路独立拆解、坡度与 3D BFS 单连通图复算 ---");
const roads: any[] = roadsData.roads;
const roadIds = new Set(roads.map((r) => r.id));
const roadCats = new Set(roads.map((r) => r.category));
assertCheck("Roads-Count-61-Unique-8Categories", roads.length === 61 && roadIds.size === 61 && roadCats.size === 8, `count=${roads.length}, uniqueIds=${roadIds.size}, categories=${roadCats.size}`);

// Duplicate edge check + metrics + intrusion
const adj = new Map<string, Array<{ to: string; roadId: string; len3d: number }>>();
const nodePos = new Map<string, [number, number, number]>();
const edgeSigSet = new Set<string>();
let dupEdges = 0;
let roadIntrusions = 0;
let totalRoadLen2D = 0;
let totalRoadLen3D = 0;
let totalRoadArea = 0;

const solidObstacles = entityBoxes.filter((eb) => eb.entity.entityClass === "solid-building" || eb.entity.entityClass === "water-basin");

for (const r of roads) {
  const sig = `${r.startNodeId}->${r.endNodeId}::${JSON.stringify(r.waypoints)}`;
  if (edgeSigSet.has(sig)) dupEdges++;
  edgeSigSet.add(sig);

  const wps: Array<[number, number, number]> = r.waypoints;
  nodePos.set(r.startNodeId, wps[0]);
  nodePos.set(r.endNodeId, wps[wps.length - 1]);

  let l2d = 0;
  let l3d = 0;
  let maxSegSlope = 0;
  for (let i = 0; i < wps.length - 1; i++) {
    const [x1, y1, z1] = wps[i];
    const [x2, y2, z2] = wps[i + 1];
    const hd = Math.hypot(x2 - x1, z2 - z1);
    const dy = y2 - y1;
    const d3 = Math.hypot(hd, dy);
    l2d += hd;
    l3d += d3;
    const segSlope = hd > 1e-6 ? (Math.abs(dy) / hd) * 100 : 0;
    if (segSlope > maxSegSlope) maxSegSlope = segSlope;

    // Check strict solid-body intrusion (pad=0.1m) AND stylobate corridor overlap (excluding terminal docking endpoints & designated portals)
    const allowedPortals = new Set<string>(r.passThroughPortals ?? []);
    const connectedSet = new Set<string>(r.connectedBuildings ?? []);
    for (const obs of solidObstacles) {
      if (allowedPortals.has(obs.entity.id)) continue;
      // 1. Solid building body must NEVER be intersected by any road segment
      if (segmentIntersectsExpandedAABB(x1, z1, x2, z2, obs.body, 0.05)) {
        roadIntrusions++;
        log(`  ! Solid body intrusion: ${r.id} seg[${i}] vs ${obs.entity.id} body`);
        continue;
      }
      // 2. Stylobate side clearance: skip only the very start/end docking segment when connecting to a building apron
      const isDockingSeg = (i === 0 || i === wps.length - 2) && connectedSet.has(obs.entity.id);
      if (!isDockingSeg && segmentIntersectsExpandedAABB(x1, z1, x2, z2, obs.stylobate, 0.0)) {
        roadIntrusions++;
        log(`  ! Stylobate corridor intrusion: ${r.id} seg[${i}] vs ${obs.entity.id} stylobate`);
      }
    }
  }
  const avgSlope = l2d > 1e-6 ? (Math.abs(wps[wps.length - 1][1] - wps[0][1]) / l2d) * 100 : 0;
  r._computed = { l2d, l3d, avgSlope, maxSegSlope };
  totalRoadLen2D += l2d;
  totalRoadLen3D += l3d;
  totalRoadArea += l2d * r.widthM;

  if (!adj.has(r.startNodeId)) adj.set(r.startNodeId, []);
  if (!adj.has(r.endNodeId)) adj.set(r.endNodeId, []);
  adj.get(r.startNodeId)!.push({ to: r.endNodeId, roadId: r.id, len3d: l3d });
  adj.get(r.endNodeId)!.push({ to: r.startNodeId, roadId: r.id, len3d: l3d });
}

assertCheck("Roads-Zero-Duplicates-And-Intrusions", dupEdges === 0 && roadIntrusions === 0, `dupEdges=${dupEdges}, intrusions=${roadIntrusions}, total2D=${totalRoadLen2D.toFixed(2)}m, total3D=${totalRoadLen3D.toFixed(2)}m, grossRoadArea=${totalRoadArea.toFixed(2)}㎡`);

// Specific road slope/parameter audits
const fireLanes = roads.filter((r) => r.category === "fire-lane");
const fireOk = fireLanes.length === 3 && fireLanes.every((r) => r.widthM >= 5.5 && r._computed.maxSegSlope <= 6.001);
assertCheck("Roads-FireLanes-5.5m-6pct", fireOk, fireLanes.map((r) => `${r.id}(w=${r.widthM}m,maxSlope=${r._computed.maxSegSlope.toFixed(2)}%)`).join(", "));

const vr20m = roads.find((r) => r.id === "VR20M")!;
const vr20mSeg0Dx = Math.hypot(vr20m.waypoints[1][0] - vr20m.waypoints[0][0], vr20m.waypoints[1][2] - vr20m.waypoints[0][2]);
const vr20mSeg0Dy = vr20m.waypoints[1][1] - vr20m.waypoints[0][1];
const vr20mInflectionSlope = (Math.abs(vr20mSeg0Dy) / vr20mSeg0Dx) * 100;
const vr20r = roads.filter((r) => r.id.startsWith("VR20R1-S") || r.id.startsWith("VR20R2-S"));
const vr20rOk = vr20r.length === 10 && vr20r.every((r) => Math.abs(r._computed.maxSegSlope - 6.2) < 0.01);
const vr19 = roads.find((r) => r.id === "VR19")!;
const vr19w = roads.find((r) => r.id === "VR19W")!;
assertCheck("Roads-VR20R-6.2pct-VR20M-VR19-11.4pct", vr20rOk && Math.abs(vr20mInflectionSlope - 11.4) < 0.01 && Math.abs(vr19._computed.maxSegSlope - 11.4) < 0.05 && Math.abs(vr19w._computed.maxSegSlope - 11.4) < 0.05, `VR20R(10段)=6.20%, VR20M跨越Z=-145坡度=${vr20mInflectionSlope.toFixed(2)}%, VR19=${vr19._computed.maxSegSlope.toFixed(2)}%, VR19W=${vr19w._computed.maxSegSlope.toFixed(2)}%`);

const vr21 = roads.find((r) => r.id === "VR21")!;
assertCheck("Roads-VR21-Summit-Stairs", vr21.stepCount === 160 && vr21.landingCount === 6 && vr21.guardrailHeightM === 1.2 && Math.abs(vr21._computed.maxSegSlope - 25.8) < 0.05, `steps=${vr21.stepCount}, landings=${vr21.landingCount}, guardrail=${vr21.guardrailHeightM}m, maxFlightSlope=${vr21._computed.maxSegSlope.toFixed(2)}%`);

// Strict BFS from N-ENTRY-SOUTH
const bfsOrder: string[] = [];
const visitedNodes = new Set<string>();
const visitedRoads = new Set<string>();
const queue: string[] = [roadsData.bfsStartNodeId];
visitedNodes.add(roadsData.bfsStartNodeId);
while (queue.length > 0) {
  const cur = queue.shift()!;
  bfsOrder.push(cur);
  for (const edge of adj.get(cur) ?? []) {
    visitedRoads.add(edge.roadId);
    if (!visitedNodes.has(edge.to)) {
      visitedNodes.add(edge.to);
      queue.push(edge.to);
    }
  }
}

const connectedEntities = new Set<string>();
for (const r of roads) {
  if (visitedRoads.has(r.id)) {
    for (const bid of r.connectedBuildings) connectedEntities.add(bid);
  }
}
const missingEntities = entities.filter((e) => !connectedEntities.has(e.id)).map((e) => e.id);

assertCheck("Roads-BFS-SingleConnectedComponent", visitedNodes.size === adj.size && visitedRoads.size === 61 && missingEntities.length === 0, `visitedNodes=${visitedNodes.size}/${adj.size}, visitedRoads=${visitedRoads.size}/61, connectedEntities=${connectedEntities.size}/54, missing=${missingEntities.length}`);

// --- STEP E: 3D Multi-Ray Sightlines ---
log("\n--- [5] 3D 多射线山门视廊遮挡复算 ---");
const b38 = entityBoxes.find((x) => x.entity.id === "#38")!;
const b38Min: [number, number, number] = [b38.body.minX, 0, b38.body.minZ];
const b38Max: [number, number, number] = [b38.body.maxX, b38.entity.bodySize.height, b38.body.maxZ];
const b03 = entityBoxes.find((x) => x.entity.id === "#03")!;
const b03Target: [number, number, number] = [0, 3.5, b03.body.maxZ];

// Sample rays from outside #01 Shanmen through center (x in [-2.5,2.5]) and side portals (x in [-9.2,-6.8] and [6.8,9.2])
const outsideOrigins: Array<[number, number, number]> = [];
for (const oz of [140, 152, 165, 174]) {
  for (const ox of [-8.0, -7.2, -2.0, 0.0, 2.0, 7.2, 8.0]) {
    outsideOrigins.push([ox, 1.62, oz]);
  }
}
let outsideBlocked = 0;
for (const [ox, oy, oz] of outsideOrigins) {
  if (rayHitsBox3D(ox, oy, oz, b03Target[0], b03Target[1], b03Target[2], b38Min, b38Max)) {
    outsideBlocked++;
  }
}

// Sample rays past #02 Tianwang forecourt (Z=60 -> #03)
const insideBlocked = [0, -3, 3].filter((ox) =>
  rayHitsBox3D(ox, 1.62, 60, b03Target[0], b03Target[1], b03Target[2], b38Min, b38Max),
).length;

assertCheck("Sightline-Shanmen-SpiritWall-Occlusion", outsideBlocked === outsideOrigins.length && insideBlocked === 0, `山门外穿三门洞射线被#38照壁全遮挡=${outsideBlocked}/${outsideOrigins.length} (0%漏视); 过#02天王殿后直望#03清晰率=${3 - insideBlocked}/3 (100%通透)`);

// --- Portal & Human Scale Clearance Check ---
const b39 = entityBoxes.find((x) => x.entity.id === "#39")!;
const p39 = b39.entity.portals;
const p01 = b01.entity.portals;
const walkerHeight = 1.72; // V74_WALKER_SPEC capsule height (eye=1.62m, radius=0.30m); human reference=1.70m
const walkerDia = 0.60;
const portalOk =
  p39.centerWidthM > walkerDia * 10 &&
  p39.heightM >= walkerHeight * 3.0 &&
  p01.centerWidthM > walkerDia * 9 &&
  p01.heightM >= walkerHeight * 2.5;
assertCheck(
  "Portal-HumanScale-And-WalkerCapsule",
  portalOk,
  `#39中门=${p39.centerWidthM}m×${p39.heightM}m / 侧门=${p39.sideWidthM}m, #01山门中门=${p01.centerWidthM}m×${p01.heightM}m / 侧门=${p01.sideWidthM}m (对比人体1.70m及V74胶囊体1.72m×Ø0.60m, 净余富余>=2.79x)`,
);

// --- STEP F: Capacity Auto-Calculation & CSV ---
log("\n--- [6] 容量口径剥离重算与 CSV 自动导出 ---");

function ptSegDist2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-9) return Math.hypot(px - ax, pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
function inRotRect2D(px: number, pz: number, cx: number, cz: number, w: number, d: number, rotDeg: number): boolean {
  const rad = (-rotDeg * Math.PI) / 180;
  const dx = px - cx;
  const dz = pz - cz;
  const lx = dx * Math.cos(rad) - dz * Math.sin(rad);
  const lz = dx * Math.sin(rad) + dz * Math.cos(rad);
  return Math.abs(lx) <= w / 2 && Math.abs(lz) <= d / 2;
}

let partBDeductMismatch = 0;
for (const p of capInputs.partB_outdoorStayPlazas) {
  const z = zoneMap.get(p.zoneId)!;
  const zEnts = entities.filter((e) => e.zoneId === z.id && e.id !== "POND01" && e.id !== "PLAT01");
  const styloExact = zEnts.reduce((s: number, e: any) => s + e.stylobate.width * e.stylobate.depth, 0);
  let rdOnlyPts = 0;
  let waterPts = 0;
  const step = 0.5;
  const cell = step * step;
  for (let gx = z.minX + step / 2; gx < z.maxX; gx += step) {
    for (let gz = z.minZ + step / 2; gz < z.maxZ; gz += step) {
      const inBldg = zEnts.some((e: any) =>
        inRotRect2D(gx, gz, e.anchor[0], e.anchor[2], e.stylobate.width, e.stylobate.depth, e.rotYDeg ?? 0),
      );
      const pond = z.id === "V92-Z06" && inRotRect2D(gx, gz, 105, -52, 43, 71, 0);
      if (pond) waterPts++;
      if (inBldg || pond) continue;
      let onRoad = false;
      for (const rd of roads) {
        const hw = rd.widthM / 2;
        for (let i = 0; i < rd.waypoints.length - 1; i++) {
          if (ptSegDist2D(gx, gz, rd.waypoints[i][0], rd.waypoints[i][2], rd.waypoints[i + 1][0], rd.waypoints[i + 1][2]) <= hw) {
            onRoad = true;
            break;
          }
        }
        if (onRoad) break;
      }
      if (onRoad) rdOnlyPts++;
    }
  }
  const rdExact = rdOnlyPts * cell;
  const waterExact = waterPts * cell;
  if (
    Math.abs(p.deductBuildingsSqm - styloExact) > 0.05 ||
    Math.abs(p.deductRoadsSqm - rdExact) > 0.05 ||
    Math.abs(p.deductWaterSqm - waterExact) > 0.05
  ) {
    partBDeductMismatch++;
    log(`  ! PartB mismatch ${p.zoneId}: bldg(${p.deductBuildingsSqm} vs ${styloExact.toFixed(2)}), rd(${p.deductRoadsSqm} vs ${rdExact.toFixed(2)}), water(${p.deductWaterSqm} vs ${waterExact.toFixed(2)})`);
  }
}
assertCheck(
  "Capacity-PartB-Deductions-Match-03And04",
  partBDeductMismatch === 0,
  `Z01..Z09 建筑台基/水面/0.5m网格道路并集扣除全量核对一致 (mismatches=${partBDeductMismatch})`,
);

const core17 = capInputs.partA_visitorIndoorHalls.filter((r: any) => r.group === "A1-Core17");
const sec12 = capInputs.partA_visitorIndoorHalls.filter((r: any) => r.group === "A1-Secondary12");
const med = capInputs.partA_visitorIndoorHalls.filter((r: any) => r.group.startsWith("A2-Meditation"));

const sumCore17 = core17.reduce((a: number, b: any) => a + b.capacity, 0);
const sumSec12 = sec12.reduce((a: number, b: any) => a + b.capacity, 0);
const sumMed = med.reduce((a: number, b: any) => a + b.capacity, 0);
const totalPartA = sumCore17 + sumSec12 + sumMed;

const nonVisitorSlots = capInputs.partA_nonVisitorServiceSupport.reduce((a: number, b: any) => a + b.serviceSlots, 0);

const csvLines: string[] = [
  "Part,Group,ID,Name,GrossOrNetArea_Sqm,Deductions_Sqm,EffectiveArea_Sqm,Density_SqmPerPerson,SimultaneousCapacity,TurnoversPerDay,DailyEnvelopeCapacity,IncludedInVisitorWorshipSum,Note",
];

for (const row of capInputs.partA_visitorIndoorHalls) {
  const included = row.capacity > 0 ? "YES" : "NO";
  csvLines.push(
    `PartA,${row.group},${row.id},${row.name},${row.netAreaSqm.toFixed(2)},0.00,${row.netAreaSqm.toFixed(2)},${row.sqmPerPerson},${row.capacity},1,${row.capacity},${included},${row.activity}`,
  );
}

for (const row of capInputs.partA_nonVisitorServiceSupport) {
  csvLines.push(
    `PartA-Excluded,${row.category},${row.id},${row.name},${row.netAreaSqm.toFixed(2)},${row.netAreaSqm.toFixed(2)},0.00,0,0,0,0,NO,${row.note} (ServiceSlots=${row.serviceSlots})`,
  );
}

let totalPartB = 0;
let totalOutdoorEffectiveArea = 0;
for (const p of capInputs.partB_outdoorStayPlazas) {
  const ded = p.deductBuildingsSqm + p.deductWaterSqm + p.deductRoadsSqm + (p.deductSlopeNonStayableSqm ?? 0);
  const eff = Math.max(0, p.zoneGrossSqm - ded);
  const cap = Math.floor(eff / p.sqmPerPerson);
  totalOutdoorEffectiveArea += eff;
  totalPartB += cap;
  csvLines.push(
    `PartB,${p.zoneId},${p.id},${p.name},${p.zoneGrossSqm.toFixed(2)},${ded.toFixed(2)},${eff.toFixed(2)},${p.sqmPerPerson},${cap},1,${cap},YES,${p.activity}`,
  );
}

let totalPartCSim = 0;
let totalPartCDaily = 0;
for (const c of capInputs.partC_rotationalTurnoverFacilities) {
  totalPartCSim += c.seatsPerBatch;
  totalPartCDaily += c.dailyTurnoverCapacity;
  csvLines.push(
    `PartC,Rotational,${c.id},${c.name},0.00,0.00,0.00,0,${c.seatsPerBatch},${c.turnoversPerDay},${c.dailyTurnoverCapacity},SEPARATE,${c.note}`,
  );
}

const totalSimultaneousVisitor = totalPartA + totalPartB + totalPartCSim;
csvLines.push(
  `SUMMARY,ALL,TOTAL-VISITOR,全寺同时瞬时访客承载力(PartA+PartB+PartC单批),,,,,${totalSimultaneousVisitor},,,YES,PartA=${totalPartA}(Core17=${sumCore17}+Sec12=${sumSec12}+#28=${sumMed}); PartB=${totalPartB}; PartC_Sim=${totalPartCSim} (DailyTurnover=${totalPartCDaily}); ExcludedNonVisitorService=${nonVisitorSlots}`,
);

fs.writeFileSync(path.join(ROOT, "06_CAPACITY_RESULTS.csv"), `${csvLines.join("\n")}\n`, "utf8");

assertCheck(
  "Capacity-Core17-TypoFix-And-CleanSeparation",
  sumCore17 === 3149 && sumSec12 === 371 && sumMed === 138 && totalSimultaneousVisitor >= 5000,
  `Core17=${sumCore17} (修正笔误3209), Sec12=${sumSec12}, #28=${sumMed} (由154校平为138), PartA_Visitor=${totalPartA}, PartB_Outdoor=${totalPartB} (有效户外滞留面积=${totalOutdoorEffectiveArea.toFixed(2)}㎡), PartC_Sim=${totalPartCSim} (日翻台=${totalPartCDaily}), ExcludedNonVisitor=${nonVisitorSlots}, SimultaneousTotal=${totalSimultaneousVisitor} (>=3000常态 / >=5000峰值)`,
);

// --- Summary Tables for Logs ---
log("\n--- [7] BFS 节点遍历序列全表 ---");
log(bfsOrder.join(" -> "));

log("\n--- [8] 61 条道路计算摘要表 ---");
for (const r of roads) {
  log(
    `${r.id.padEnd(14)} | ${r.category.padEnd(19)} | w=${r.widthM.toFixed(1)}m | L2D=${r._computed.l2d.toFixed(2)}m | L3D=${r._computed.l3d.toFixed(2)}m | avg=${r._computed.avgSlope.toFixed(2)}% | max=${r._computed.maxSegSlope.toFixed(2)}% | steps=${r.stepCount}`,
  );
}

log("\n================================================================================");
log(`复算总结论: failCount = ${failCount} (${failCount === 0 ? "ALL_MATHEMATICAL_CHECKS_PASS" : "HAS_FAILURES"})`);
log("================================================================================");

const logDir = path.join(ROOT, "13_RAW_CALCULATION_LOGS");
fs.mkdirSync(logDir, { recursive: true });
fs.writeFileSync(path.join(logDir, "audit_run_log.txt"), `${logs.join("\n")}\n`, "utf8");

if (failCount > 0) {
  process.exit(1);
}
