import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type {
  CollisionProxy,
  GroundSurfaceZone,
  WalkableAreaRegion,
} from "@/spatial/spatialCollisionConfig";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { createCurvedXieshanRoof } from "@/v74Temple/v74RoofEnhancer";
import { buildV80StatueLOD } from "@/v80Statues/v80TempleStatues";

export const V80_MEDITATION_BOUNDS = {
  minX: 39.8,
  maxX: 72.2,
  minZ: -8.5,
  maxZ: 20.8,
  plinthY: 0.6,
  interiorFloorY: 0.62,
} as const;

export type V80MeditationRoomKind =
  | "vestibule"
  | "courtyard"
  | "corridor"
  | "public-hall"
  | "group-room"
  | "solo-room";

export type V80MeditationRoomSpec = {
  id: string;
  name: string;
  kind: V80MeditationRoomKind;
  areaSqm: number;
  capacityLabel: string;
  boundsXZ: { minX: number; maxX: number; minZ: number; maxZ: number };
  centerXZ?: [number, number];
  halfSizeXZ?: [number, number];
  rotYDeg?: number;
  floorY: number;
  doorCenterXZ: [number, number];
  doorWidth: number;
  outsideSpawnXZ?: [number, number];
  audioMode: "collective" | "independent" | "ambient-only";
};

export type V80SoloCottageSeed = {
  id: string;
  code: string;
  name: string;
  plaqueTitle: string;
  centerXZ: [number, number];
  rotYDeg: number;
  padY: number;
  roofStyle: "xieshan" | "xuanshan";
  timberAccent: "crimson" | "dark";
};

function localToWorldXZ(
  lx: number,
  lz: number,
  centerXZ: [number, number],
  rotYDeg: number,
): [number, number] {
  const rad = (rotYDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    Number((centerXZ[0] + lx * c + lz * s).toFixed(3)),
    Number((centerXZ[1] - lx * s + lz * c).toFixed(3)),
  ];
}

function worldToLocalXZ(
  wx: number,
  wz: number,
  centerXZ: [number, number],
  rotYDeg: number,
): [number, number] {
  const rx = wx - centerXZ[0];
  const rz = wz - centerXZ[1];
  const rad = (rotYDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [rx * c - rz * s, rx * s + rz * c];
}

function rotatedRectAABB(
  minLx: number,
  maxLx: number,
  minLz: number,
  maxLz: number,
  centerXZ: [number, number],
  rotYDeg: number,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const corners: Array<[number, number]> = [
    localToWorldXZ(minLx, minLz, centerXZ, rotYDeg),
    localToWorldXZ(maxLx, minLz, centerXZ, rotYDeg),
    localToWorldXZ(maxLx, maxLz, centerXZ, rotYDeg),
    localToWorldXZ(minLx, maxLz, centerXZ, rotYDeg),
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [cx, cz] of corners) {
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cz < minZ) minZ = cz;
    if (cz > maxZ) maxZ = cz;
  }
  return {
    minX: Number(minX.toFixed(3)),
    maxX: Number(maxX.toFixed(3)),
    minZ: Number(minZ.toFixed(3)),
    maxZ: Number(maxZ.toFixed(3)),
  };
}

// 10 Spacious Woodland Meditation Cottages (>= 14.0m center-to-center spacing, 5.6m x 4.8m = 26.9 m² interior + veranda)
export const V80_SOLO_COTTAGE_SEEDS: readonly V80SoloCottageSeed[] = [
  {
    id: "#28-solo-01",
    code: "01",
    name: "静室 01 · 止观林舍",
    plaqueTitle: "止观林舍",
    centerXZ: [48.0, 29.0],
    rotYDeg: 180,
    padY: 0.42,
    roofStyle: "xieshan",
    timberAccent: "crimson",
  },
  {
    id: "#28-solo-02",
    code: "02",
    name: "静室 02 · 观息林舍",
    plaqueTitle: "观息林舍",
    centerXZ: [47.5, 43.0],
    rotYDeg: 155,
    padY: 0.5,
    roofStyle: "xuanshan",
    timberAccent: "dark",
  },
  {
    id: "#28-solo-03",
    code: "03",
    name: "静室 03 · 听松林舍",
    plaqueTitle: "听松林舍",
    centerXZ: [62.5, 31.5],
    rotYDeg: 185,
    padY: 0.45,
    roofStyle: "xuanshan",
    timberAccent: "crimson",
  },
  {
    id: "#28-solo-04",
    code: "04",
    name: "静室 04 · 松月林舍",
    plaqueTitle: "松月林舍",
    centerXZ: [63.0, 45.5],
    rotYDeg: 168,
    padY: 0.56,
    roofStyle: "xieshan",
    timberAccent: "dark",
  },
  {
    id: "#28-solo-05",
    code: "05",
    name: "静室 05 · 澄心林舍",
    plaqueTitle: "澄心林舍",
    centerXZ: [78.5, 27.5],
    rotYDeg: -135,
    padY: 0.54,
    roofStyle: "xieshan",
    timberAccent: "crimson",
  },
  {
    id: "#28-solo-06",
    code: "06",
    name: "静室 06 · 青莲林舍",
    plaqueTitle: "青莲林舍",
    centerXZ: [80.0, 43.0],
    rotYDeg: -160,
    padY: 0.64,
    roofStyle: "xuanshan",
    timberAccent: "dark",
  },
  {
    id: "#28-solo-07",
    code: "07",
    name: "静室 07 · 竹露林舍",
    plaqueTitle: "竹露林舍",
    centerXZ: [83.5, 10.5],
    rotYDeg: -95,
    padY: 0.58,
    roofStyle: "xieshan",
    timberAccent: "crimson",
  },
  {
    id: "#28-solo-08",
    code: "08",
    name: "静室 08 · 云栖林舍",
    plaqueTitle: "云栖林舍",
    centerXZ: [84.5, -6.5],
    rotYDeg: -65,
    padY: 0.68,
    roofStyle: "xuanshan",
    timberAccent: "dark",
  },
  {
    id: "#28-solo-09",
    code: "09",
    name: "静室 09 · 寒山林舍",
    plaqueTitle: "寒山林舍",
    centerXZ: [101.0, 1.5],
    rotYDeg: -92,
    padY: 0.78,
    roofStyle: "xieshan",
    timberAccent: "crimson",
  },
  {
    id: "#28-solo-10",
    code: "10",
    name: "静室 10 · 归真林舍",
    plaqueTitle: "归真林舍",
    centerXZ: [98.5, 21.5],
    rotYDeg: -118,
    padY: 0.72,
    roofStyle: "xuanshan",
    timberAccent: "dark",
  },
] as const;

const COTTAGE_HALF_W = 3.1; // 6.2m interior width
const COTTAGE_HALF_D = 2.65; // 5.3m interior depth => 32.86 m²

function distToSegXZ(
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

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * 东麓林间散落静修区连续缓坡地形高程（兼容 10 座林间精舍平缓台基与庭院出入口过渡）
 */
export function getV80EasternWoodlandTerrainY(x: number, z: number, fallbackY: number): number {
  if (x < 35.0 || x > 118.0 || z < -18.0 || z > 58.0) {
    return fallbackY;
  }

  // Gentle east/south rising woodland contour (0.38m .. 0.86m)
  let targetY =
    0.42 +
    Math.max(0, (x - 44.0) / 68.0) * 0.36 +
    Math.max(0, (z - 22.0) / 36.0) * 0.1 +
    Math.sin(x * 0.085) * Math.cos(z * 0.085) * 0.14;

  // Flatten smoothly around each scattered solo cottage plinth
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const [lx, lz] = worldToLocalXZ(x, z, seed.centerXZ, seed.rotYDeg);
    const dx = Math.max(0, Math.abs(lx) - 4.2);
    const dz = Math.max(0, Math.max(-3.7 - lz, lz - 5.6));
    const d = Math.hypot(dx, dz);
    if (d < 3.4) {
      const w = 1 - smoothstep01(0.0, 3.4, d);
      targetY = targetY + (seed.padY - targetY) * w;
    }
  }

  // Blend smoothly with #28 central compound plinth (0.44m under core, 0.60m at gates)
  if (x >= 38.0 && x <= 74.2 && z >= -9.8 && z <= 22.2) {
    const padMask =
      smoothstep01(38.0, 39.8, x) *
      (1 - smoothstep01(72.0, 74.2, x)) *
      smoothstep01(-9.8, -8.2, z) *
      (1 - smoothstep01(20.4, 22.2, z));
    targetY = targetY + (0.44 - targetY) * padMask;
  }

  // Blend smoothly along perimeter of eastern woodland into surrounding mountain terrain
  const edgeFade =
    smoothstep01(36.0, 41.5, x) *
    (1 - smoothstep01(108.0, 117.5, x)) *
    smoothstep01(-16.5, -9.5, z) *
    (1 - smoothstep01(49.5, 57.5, z));

  return fallbackY + (targetY - fallbackY) * edgeFade;
}

function cottageApproachPt(seed: V80SoloCottageSeed, lz = 6.25): [number, number, number] {
  const [wx, wz] = localToWorldXZ(0, lz, seed.centerXZ, seed.rotYDeg);
  return [wx, Number((seed.padY + 0.02).toFixed(3)), wz];
}

function woodlandWaypoint(x: number, z: number): [number, number, number] {
  return [x, Number((getV80EasternWoodlandTerrainY(x, z, 0.52) + 0.045).toFixed(3)), z];
}

// Interconnected closed-loop bluestone woodland footpath network (zero dead-ends, shared exact junction vertices)
// Links #28 South-West Gate [49.6, 20.4], South-East Gate [64.6, 20.4], East Gate [72.0, 2.4] and all 10 cottages
export const V80_FOREST_FOOTPATH_POLYLINES: readonly (readonly [number, number, number][])[] = [
  // 1. South Courtyard Gates Loop (SW Gate -> Cottage 01 -> Cottage 03 -> SE Gate)
  [
    [49.6, 0.58, 19.6],
    [49.6, 0.54, 21.2],
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[0], 6.25),
    woodlandWaypoint(55.0, 23.6),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[2], 6.25),
    woodlandWaypoint(64.6, 23.6),
    [64.6, 0.54, 21.2],
    [64.6, 0.58, 19.6],
  ],
  // 2. Outer Southern Woodland Loop (Cottage 01 -> 02 -> 04 -> 06 -> 10)
  [
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[0], 6.25),
    woodlandWaypoint(43.4, 25.6),
    woodlandWaypoint(42.0, 31.4),
    woodlandWaypoint(43.8, 36.8),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[1], 6.25),
    woodlandWaypoint(57.0, 38.4),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[3], 6.25),
    woodlandWaypoint(71.2, 38.2),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[5], 6.25),
    woodlandWaypoint(84.2, 35.0),
    woodlandWaypoint(88.8, 29.4),
    woodlandWaypoint(91.6, 23.6),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[9], 6.25),
  ],
  // 3. Central Cross-Link (SE Gate Junction -> Cottage 05 -> Cottage 04/06 Ridge Junction)
  [
    woodlandWaypoint(64.6, 23.6),
    woodlandWaypoint(69.6, 24.4),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[4], 6.25),
    woodlandWaypoint(71.4, 30.8),
    woodlandWaypoint(71.2, 38.2),
  ],
  // 4. Mid-East Woodland Connector (Cottage 05 -> Cottage 07 -> East Gate)
  [
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[4], 6.25),
    woodlandWaypoint(75.0, 17.0),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[6], 6.25),
    woodlandWaypoint(76.2, 5.8),
    woodlandWaypoint(74.4, 2.4),
    [72.4, 0.56, 2.4],
    [71.2, 0.58, 2.4],
  ],
  // 5. Outer North-East Loop (East Gate -> Cottage 08 -> Cottage 09 -> Cottage 10)
  [
    woodlandWaypoint(74.4, 2.4),
    woodlandWaypoint(76.8, -1.4),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[7], 6.25),
    woodlandWaypoint(86.8, -1.8),
    woodlandWaypoint(92.0, 0.2),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[8], 6.25),
    woodlandWaypoint(92.2, 7.6),
    woodlandWaypoint(91.8, 13.4),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[9], 6.25),
  ],
  // 6. Inner East Glade Chord (East Gate Mid -> Cottage 09)
  [
    woodlandWaypoint(76.2, 5.8),
    woodlandWaypoint(83.2, 4.8),
    woodlandWaypoint(89.6, 3.0),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[8], 6.25),
  ],
  // 7. South-East Glade Chord (Cottage 05 -> Cottage 10)
  [
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[4], 6.25),
    woodlandWaypoint(81.6, 20.4),
    woodlandWaypoint(87.6, 19.4),
    cottageApproachPt(V80_SOLO_COTTAGE_SEEDS[9], 6.25),
  ],
];

const BUILT_SOLO_ROOMS: V80MeditationRoomSpec[] = V80_SOLO_COTTAGE_SEEDS.map((seed) => {
  const boundsXZ = rotatedRectAABB(
    -COTTAGE_HALF_W,
    COTTAGE_HALF_W,
    -COTTAGE_HALF_D,
    COTTAGE_HALF_D,
    seed.centerXZ,
    seed.rotYDeg,
  );
  return {
    id: seed.id,
    name: seed.name,
    kind: "solo-room",
    areaSqm: 32.9,
    capacityLabel: "林间独修 · 32.9m² + 阔木廊",
    boundsXZ,
    centerXZ: seed.centerXZ,
    halfSizeXZ: [COTTAGE_HALF_W, COTTAGE_HALF_D],
    rotYDeg: seed.rotYDeg,
    floorY: Number((seed.padY + 0.45).toFixed(3)),
    doorCenterXZ: localToWorldXZ(0, COTTAGE_HALF_D + 0.14, seed.centerXZ, seed.rotYDeg),
    doorWidth: 1.8,
    outsideSpawnXZ: localToWorldXZ(0, COTTAGE_HALF_D + 3.4, seed.centerXZ, seed.rotYDeg),
    audioMode: "independent",
  };
});

export const V80_MEDITATION_ROOMS: readonly V80MeditationRoomSpec[] = [
  {
    id: "#28-vestibule",
    name: "迎静门厅",
    kind: "vestibule",
    areaSqm: 20,
    capacityLabel: "入静前廊",
    boundsXZ: { minX: 40.0, maxX: 44.0, minZ: 9.5, maxZ: 14.5 },
    floorY: 0.62,
    doorCenterXZ: [40.0, 12.0],
    doorWidth: 2.6,
    audioMode: "ambient-only",
  },
  {
    id: "#28-hall-public",
    name: "大禅堂（集体静修大厅）",
    kind: "public-hall",
    areaSqm: 144,
    capacityLabel: "18 席蒲团 · 共修大厅",
    boundsXZ: { minX: 58.0, maxX: 70.0, minZ: 6.0, maxZ: 18.0 },
    floorY: 0.62,
    doorCenterXZ: [58.0, 12.0],
    doorWidth: 3.0,
    audioMode: "collective",
  },
  {
    id: "#28-group-1",
    name: "清风共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 42.0, maxX: 49.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [45.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  {
    id: "#28-group-2",
    name: "澄怀共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 49.0, maxX: 56.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [52.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  {
    id: "#28-group-3",
    name: "竹韵共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 56.0, maxX: 63.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [59.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  {
    id: "#28-group-4",
    name: "云水共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 63.0, maxX: 70.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [66.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  ...BUILT_SOLO_ROOMS,
  {
    id: "#28-courtyard",
    name: "静修雅园中庭",
    kind: "courtyard",
    areaSqm: 310,
    capacityLabel: "静心庭院",
    boundsXZ: { minX: 40.0, maxX: 72.0, minZ: -8.0, maxZ: 20.5 },
    floorY: 0.6,
    doorCenterXZ: [44.0, 12.0],
    doorWidth: 2.6,
    audioMode: "ambient-only",
  },
];

function isPointInsideRotatedCottage(
  x: number,
  y: number,
  z: number,
  room: V80MeditationRoomSpec,
  padXZ = 0,
): boolean {
  if (!room.centerXZ || !room.halfSizeXZ) return false;
  if (y < room.floorY - 0.8 || y > room.floorY + 5.2) return false;
  const [lx, lz] = worldToLocalXZ(x, z, room.centerXZ, room.rotYDeg ?? 0);
  return (
    Math.abs(lx) <= room.halfSizeXZ[0] + padXZ &&
    Math.abs(lz) <= room.halfSizeXZ[1] + padXZ
  );
}



/**
 * 供林木/竹林/山石生成器统一避让：覆盖 #28 主院、全部 10 座散落精舍台基与屋檐、以及所有林间青石步道
 */
export function isPointClearOfMeditationCottagesAndPaths(
  x: number,
  z: number,
  cottageMargin = 2.2,
  pathMargin = 1.45,
): boolean {
  if (x >= 37.2 && x <= 74.8 && z >= -10.5 && z <= 22.6) {
    return false;
  }
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const [lx, lz] = worldToLocalXZ(x, z, seed.centerXZ, seed.rotYDeg);
    if (
      Math.abs(lx) <= 4.4 + cottageMargin &&
      lz >= -(4.1 + cottageMargin) &&
      lz <= 5.9 + cottageMargin
    ) {
      return false;
    }
  }
  const halfPath = 1.15 + pathMargin;
  for (const poly of V80_FOREST_FOOTPATH_POLYLINES) {
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i];
      const b = poly[i + 1];
      if (distToSegXZ(x, z, a[0], a[2], b[0], b[2]) < halfPath) {
        return false;
      }
    }
  }
  return true;
}

export function isPointInsideV80MeditationCompound(x: number, y: number, z: number): boolean {
  if (
    x >= V80_MEDITATION_BOUNDS.minX &&
    x <= V80_MEDITATION_BOUNDS.maxX &&
    z >= V80_MEDITATION_BOUNDS.minZ &&
    z <= V80_MEDITATION_BOUNDS.maxZ &&
    y >= -0.4 &&
    y <= 6.0
  ) {
    return true;
  }
  for (const room of BUILT_SOLO_ROOMS) {
    if (!room.centerXZ) continue;
    if (y < room.floorY - 0.8 || y > room.floorY + 5.2) continue;
    const [lx, lz] = worldToLocalXZ(x, z, room.centerXZ, room.rotYDeg ?? 0);
    if (Math.abs(lx) <= COTTAGE_HALF_W + 0.6 && lz >= -COTTAGE_HALF_D - 0.5 && lz <= COTTAGE_HALF_D + 2.2) {
      return true;
    }
  }
  return false;
}

export function findV80MeditationRoomAt(
  x: number,
  y: number,
  z: number,
): V80MeditationRoomSpec | null {
  for (const room of BUILT_SOLO_ROOMS) {
    if (isPointInsideRotatedCottage(x, y, z, room, 0)) {
      return room;
    }
  }
  if (
    x >= V80_MEDITATION_BOUNDS.minX &&
    x <= V80_MEDITATION_BOUNDS.maxX &&
    z >= V80_MEDITATION_BOUNDS.minZ &&
    z <= V80_MEDITATION_BOUNDS.maxZ &&
    y >= -0.4 &&
    y <= 6.0
  ) {
    for (const room of V80_MEDITATION_ROOMS) {
      if (room.kind === "solo-room" || room.kind === "courtyard") continue;
      if (
        x >= room.boundsXZ.minX &&
        x <= room.boundsXZ.maxX &&
        z >= room.boundsXZ.minZ &&
        z <= room.boundsXZ.maxZ
      ) {
        return room;
      }
    }
    return V80_MEDITATION_ROOMS[V80_MEDITATION_ROOMS.length - 1];
  }
  return null;
}

export const V80_SOLO_ROOM_IDS: readonly string[] = V80_MEDITATION_ROOMS.filter(
  (r) => r.kind === "solo-room",
).map((r) => r.id);

export function getV80SoloRoomLockProxies(
  blockedRoomIds: readonly string[],
): CollisionProxy[] {
  if (blockedRoomIds.length === 0) return [];
  const blockedSet = new Set(blockedRoomIds);
  const out: CollisionProxy[] = [];
  for (const room of V80_MEDITATION_ROOMS) {
    if (room.kind !== "solo-room" || !blockedSet.has(room.id)) continue;
    const code = room.id.replace("#28-solo-", "");
    out.push({
      id: `v80-solo-lock-${code}`,
      label: "静修中，暂不可进入",
      kind: "box",
      category: "wall",
      center: [room.doorCenterXZ[0], room.floorY + 1.4, room.doorCenterXZ[1]],
      size: [room.doorWidth + 0.25, 2.8, 0.42],
      rotationYDeg: room.rotYDeg ?? 0,
      isTestProxy: false,
    });
  }
  return out;
}

function boxGeo(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  ry = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = pos.getX(i) * 0.65;
      uv[i * 2 + 1] = pos.getZ(i) * 0.65;
    } else if (ax >= ay && ax >= az) {
      uv[i * 2] = pos.getZ(i) * 0.65;
      uv[i * 2 + 1] = pos.getY(i) * 0.65;
    } else {
      uv[i * 2] = pos.getX(i) * 0.65;
      uv[i * 2 + 1] = pos.getY(i) * 0.65;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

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
  const m = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!m) throw new Error("v80MeditationCompound mergeSafe failed");
  return m;
}

function createRoomPlaque(
  title: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotYRad: number,
  materials: V74MaterialPool,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotYRad;
  const frameGeo = boxGeo(w + 0.1, h + 0.08, 0.07, 0, 0, 0);
  const faceGeo = new THREE.BoxGeometry(w, h, 0.032).toNonIndexed();
  faceGeo.translate(0, 0, 0.036);
  disposables.push(frameGeo, faceGeo);
  g.add(
    new THREE.Mesh(frameGeo, materials.base.gildedGold),
    new THREE.Mesh(faceGeo, materials.getPlaqueMaterial(title)),
  );
  return g;
}

function makeSegmentPolygon(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  halfWidth: number,
): [number, number][] {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const px = -uz * halfWidth;
  const pz = ux * halfWidth;
  return [
    [Number((ax - ux * 0.75 + px).toFixed(3)), Number((az - uz * 0.75 + pz).toFixed(3))],
    [Number((bx + ux * 0.75 + px).toFixed(3)), Number((bz + uz * 0.75 + pz).toFixed(3))],
    [Number((bx + ux * 0.75 - px).toFixed(3)), Number((bz + uz * 0.75 - pz).toFixed(3))],
    [Number((ax - ux * 0.75 - px).toFixed(3)), Number((az - uz * 0.75 - pz).toFixed(3))],
  ];
}

/**
 * 导出 #28 静修院及 10 座散落林间精舍全套真实碰撞代理、可行走多边形与地面高程表
 */
export function buildV80MeditationCollisionData(): {
  proxies: CollisionProxy[];
  walkableRegions: WalkableAreaRegion[];
  groundSurfaces: GroundSurfaceZone[];
} {
  const proxies: CollisionProxy[] = [];
  const baseY = V80_MEDITATION_BOUNDS.plinthY;
  const wallCenterY = baseY + 1.825;
  const wallH = 3.65;
  const t = 0.28;

  const pushWall = (id: string, label: string, x0: number, x1: number, z0: number, z1: number) => {
    proxies.push({
      id,
      label,
      kind: "box",
      category: "building",
      center: [Number(((x0 + x1) * 0.5).toFixed(3)), wallCenterY, Number(((z0 + z1) * 0.5).toFixed(3))],
      size: [Number(Math.max(0.18, x1 - x0).toFixed(3)), wallH, Number(Math.max(0.18, z1 - z0).toFixed(3))],
      isTestProxy: false,
    });
  };

  // West perimeter walls flanking 2.6m entrance doorway Z in [10.7, 13.3]
  pushWall("m28-west-outer-n", "静修院西外墙北段", 40.0, 40.28, -7.8, 10.7);
  pushWall("m28-west-outer-s", "静修院西外墙南段", 40.0, 40.28, 13.3, 20.5);
  // Vestibule north/south walls + east wall leaving Z in [10.7, 13.3] clear
  pushWall("m28-vest-n", "迎静门厅北壁", 40.28, 44.0, 9.46, 9.74);
  pushWall("m28-vest-s", "迎静门厅南壁", 40.28, 44.0, 14.26, 14.54);
  pushWall("m28-vest-en", "迎静门厅东壁北段", 43.72, 44.0, 9.74, 10.7);
  pushWall("m28-vest-es", "迎静门厅东壁南段", 43.72, 44.0, 13.3, 14.26);

  // North perimeter wall
  pushWall("m28-north-outer", "静修院北外墙", 40.0, 72.0, -7.8, -7.52);

  // South courtyard wall (Z in [20.22, 20.5]) with two 2.8m forest gates at X=[48.2..51.0] & X=[63.2..66.0]
  pushWall("m28-south-gate-w", "静修院南院墙西段", 40.0, 48.2, 20.22, 20.5);
  pushWall("m28-south-gate-m", "静修院南院墙中段", 51.0, 63.2, 20.22, 20.5);
  pushWall("m28-south-gate-e", "静修院南院墙东段", 66.0, 72.0, 20.22, 20.5);

  // East courtyard wall (X in [71.72, 72.0]) with 2.8m East Forest Gate at Z in [1.0, 3.8]
  pushWall("m28-east-outer-n", "静修院东外墙北段", 71.72, 72.0, -7.8, 1.0);
  pushWall("m28-east-outer-s", "静修院东外墙南段", 71.72, 72.0, 3.8, 20.5);

  // Public Meditation Hall (#28-hall-public): X in [58,70], Z in [6,18], doorway W at Z in [10.5, 13.5]
  pushWall("m28-pub-wn", "大禅堂西壁北段", 58.0, 58.28, 6.0, 10.5);
  pushWall("m28-pub-ws", "大禅堂西壁南段", 58.0, 58.28, 13.5, 18.0);
  pushWall("m28-pub-n", "大禅堂北墙", 58.0, 70.0, 5.96, 6.24);
  pushWall("m28-pub-s", "大禅堂南墙", 58.0, 70.0, 17.76, 18.04);
  pushWall("m28-pub-e", "大禅堂东墙", 69.72, 70.0, 6.0, 18.0);

  // Public hall Buddha throne & altar obstacle proxies
  proxies.push(
    {
      id: "m28-pub-buddha-throne",
      label: "大禅堂佛像须弥座",
      kind: "cylinder",
      category: "obstacle",
      center: [67.8, 12.0],
      radius: 0.92,
      minY: baseY,
      maxY: baseY + 3.2,
      isTestProxy: false,
    },
    {
      id: "m28-pub-altar",
      label: "大禅堂香案",
      kind: "box",
      category: "obstacle",
      center: [66.15, baseY + 0.48, 12.0],
      size: [0.76, 0.9, 2.2],
      isTestProxy: false,
    },
  );

  // North Wing: 4 Group Rooms (X in [42..70], 7m each, Z in [-7.5..-1.0], 2.0m doors at Z=-1.0)
  for (let i = 0; i < 4; i++) {
    const x0 = 42.0 + i * 7.0;
    const x1 = x0 + 7.0;
    const doorL = x0 + 2.5;
    const doorR = x0 + 4.5;
    pushWall(`m28-grp-${i}-sep`, `共修室隔墙${i}`, x0 - t * 0.5, x0 + t * 0.5, -7.5, -1.0);
    pushWall(`m28-grp-${i}-sl`, `共修室南墙左段${i}`, x0, doorL, -1.14, -0.86);
    pushWall(`m28-grp-${i}-sr`, `共修室南墙右段${i}`, doorR, x1, -1.14, -0.86);
    if (i === 3) {
      pushWall("m28-grp-east-end", "共修室东端墙", x1 - t * 0.5, x1 + t * 0.5, -7.5, -1.0);
    }
    proxies.push({
      id: `m28-grp-${i}-altar`,
      label: "共修室经几",
      kind: "box",
      category: "obstacle",
      center: [(x0 + x1) * 0.5, baseY + 0.45, -6.75],
      size: [1.5, 0.85, 0.65],
      isTestProxy: false,
    });
  }

  // Courtyard landscaped zen rock/bamboo beds (clear of N-S & E-W gates and main aisles)
  const islandBoxes: Array<[string, number, number, number, number]> = [
    ["m28-court-zen-nw", 46.8, 4.4, 2.2, 2.4],
    ["m28-court-zen-sw", 45.2, 17.6, 2.0, 2.0],
    ["m28-court-zen-ne", 54.4, 4.4, 2.2, 2.4],
    ["m28-court-zen-se", 54.4, 17.6, 2.0, 2.0],
  ];
  for (const [id, cx, cz, sx, sz] of islandBoxes) {
    proxies.push({
      id,
      label: "静修雅园枯山水景石",
      kind: "box",
      category: "obstacle",
      center: [cx, baseY + 0.45, cz],
      size: [sx, 0.9, sz],
      isTestProxy: false,
    });
  }

  const walkableRegions: WalkableAreaRegion[] = [
    {
      id: "walk-east-meditation-bridge",
      label: "东禅门至静修院石阶引道 (R23)",
      kind: "stone-path",
      shape: "rect",
      minX: 33.8,
      maxX: 40.8,
      minZ: 10.4,
      maxZ: 13.6,
    },
    {
      id: "walk-meditation-compound",
      label: "#28 静修院中庭与大禅堂共修区",
      kind: "courtyard",
      shape: "rect",
      minX: 40.1,
      maxX: 72.1,
      minZ: -7.9,
      maxZ: 21.4,
    },
  ];

  // Add rotated walls, veranda posts, step cheeks, zen desks, and walkable polygons for all 10 forest cottages
  const groundSurfaces: GroundSurfaceZone[] = [];
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const floorY = Number((seed.padY + 0.45).toFixed(3));
    const wallY = seed.padY + 1.775;

    const pushLocalBox = (
      id: string,
      label: string,
      category: CollisionProxy["category"],
      lx: number,
      ly: number,
      lz: number,
      size: [number, number, number],
    ) => {
      const [wx, wz] = localToWorldXZ(lx, lz, seed.centerXZ, seed.rotYDeg);
      proxies.push({
        id,
        label,
        kind: "box",
        category,
        center: [wx, ly, wz],
        size,
        rotationYDeg: seed.rotYDeg,
        isTestProxy: false,
      });
    };

    const pushLocalCol = (id: string, label: string, lx: number, lz: number, r: number) => {
      const [wx, wz] = localToWorldXZ(lx, lz, seed.centerXZ, seed.rotYDeg);
      proxies.push({
        id,
        label,
        kind: "cylinder",
        category: "pillar",
        center: [wx, wz],
        radius: r,
        minY: seed.padY,
        maxY: seed.padY + 3.65,
        isTestProxy: false,
      });
    };

    // Cabin perimeter walls (interior 6.2m x 5.3m, 1.8m front doorway at lx in [-0.9, +0.9], lz = +2.79)
    pushLocalBox(`m28-cottage-${seed.code}-n`, `${seed.plaqueTitle}背墙`, "building", 0, wallY, -2.79, [6.48, 3.55, 0.28]);
    pushLocalBox(`m28-cottage-${seed.code}-w`, `${seed.plaqueTitle}西墙`, "building", -3.1, wallY, 0, [0.28, 3.55, 5.58]);
    pushLocalBox(`m28-cottage-${seed.code}-e`, `${seed.plaqueTitle}东墙`, "building", 3.1, wallY, 0, [0.28, 3.55, 5.58]);
    pushLocalBox(`m28-cottage-${seed.code}-fl`, `${seed.plaqueTitle}前左墙`, "building", -2.07, wallY, 2.79, [2.34, 3.55, 0.28]);
    pushLocalBox(`m28-cottage-${seed.code}-fr`, `${seed.plaqueTitle}前右墙`, "building", 2.07, wallY, 2.79, [2.34, 3.55, 0.28]);
    // Veranda railings flanking 2.44m clear stair entry (lx in [-1.22, 1.22])
    pushLocalBox(`m28-cottage-${seed.code}-rail-l`, `${seed.plaqueTitle}木廊左栏`, "wall", -2.1, seed.padY + 0.9, 4.11, [1.56, 0.9, 0.16]);
    pushLocalBox(`m28-cottage-${seed.code}-rail-r`, `${seed.plaqueTitle}木廊右栏`, "wall", 2.1, seed.padY + 0.9, 4.11, [1.56, 0.9, 0.16]);
    // Step cheeks flanking front granite steps
    pushLocalBox(`m28-cottage-${seed.code}-chk-l`, `${seed.plaqueTitle}石阶左垂带`, "wall", -1.26, seed.padY + 0.3, 4.8, [0.2, 0.6, 1.25]);
    pushLocalBox(`m28-cottage-${seed.code}-chk-r`, `${seed.plaqueTitle}石阶右垂带`, "wall", 1.26, seed.padY + 0.3, 4.8, [0.2, 0.6, 1.25]);
    // Veranda corner posts & zen desk
    pushLocalCol(`m28-cottage-${seed.code}-p1`, `${seed.plaqueTitle}廊柱`, -2.98, 4.11, 0.15);
    pushLocalCol(`m28-cottage-${seed.code}-p2`, `${seed.plaqueTitle}廊柱`, 2.98, 4.11, 0.15);
    pushLocalCol(`m28-cottage-${seed.code}-p3`, `${seed.plaqueTitle}廊柱`, -1.22, 4.11, 0.14);
    pushLocalCol(`m28-cottage-${seed.code}-p4`, `${seed.plaqueTitle}廊柱`, 1.22, 4.11, 0.14);
    pushLocalBox(`m28-cottage-${seed.code}-desk`, `${seed.plaqueTitle}禅案`, "obstacle", 0, floorY + 0.32, -2.05, [1.26, 0.64, 0.54]);

    // Rotated walkable polygon covering interior + veranda + steps + approach apron
    walkableRegions.push({
      id: `walk-cottage-${seed.code}`,
      label: seed.name,
      kind: "courtyard",
      shape: "polygon",
      points: [
        localToWorldXZ(-3.4, -2.95, seed.centerXZ, seed.rotYDeg),
        localToWorldXZ(3.4, -2.95, seed.centerXZ, seed.rotYDeg),
        localToWorldXZ(3.4, 6.1, seed.centerXZ, seed.rotYDeg),
        localToWorldXZ(-3.4, 6.1, seed.centerXZ, seed.rotYDeg),
      ],
    });

    // Fallback ground surface for cottage interior & veranda
    const roomAabb = rotatedRectAABB(-3.1, 3.1, -2.65, 4.25, seed.centerXZ, seed.rotYDeg);
    groundSurfaces.push({
      id: `fb-solo-cottage-${seed.code}`,
      label: seed.name,
      ...roomAabb,
      elevationY: floorY,
    });
  }

  // Walkable polygons for every winding forest footpath segment
  V80_FOREST_FOOTPATH_POLYLINES.forEach((poly, pIdx) => {
    for (let s = 0; s < poly.length - 1; s++) {
      const a = poly[s];
      const b = poly[s + 1];
      walkableRegions.push({
        id: `walk-forest-path-${pIdx}-${s}`,
        label: "静修院林间青石小径",
        kind: "stone-path",
        shape: "polygon",
        points: makeSegmentPolygon(a[0], a[2], b[0], b[2], 1.48),
      });
    }
  });

  for (const room of V80_MEDITATION_ROOMS) {
    if (room.kind === "solo-room") continue;
    if (room.floorY > V80_MEDITATION_BOUNDS.plinthY) {
      groundSurfaces.push({
        id: `fb-${room.id}`,
        label: room.name,
        ...room.boundsXZ,
        elevationY: room.floorY,
      });
    }
  }

  // R23 4 granite approach steps rising X = 37.8 -> 39.8 (0.042 -> 0.600m matching r23Built)
  for (let s = 0; s < 4; s++) {
    groundSurfaces.push({
      id: `fb-r23-step-${s + 1}`,
      label: `静修院接引石阶第${s + 1}级`,
      minX: 37.8 + s * 0.5,
      maxX: 37.8 + (s + 1) * 0.5,
      minZ: 10.6,
      maxZ: 13.4,
      elevationY: Number((0.042 + ((s + 1) * (0.6 - 0.042)) / 4).toFixed(3)),
    });
  }
  groundSurfaces.push({
    id: "fb-m28-plinth",
    label: "静修院主庭台基",
    minX: V80_MEDITATION_BOUNDS.minX,
    maxX: V80_MEDITATION_BOUNDS.maxX,
    minZ: V80_MEDITATION_BOUNDS.minZ,
    maxZ: V80_MEDITATION_BOUNDS.maxZ,
    elevationY: V80_MEDITATION_BOUNDS.plinthY,
  });

  return { proxies, walkableRegions, groundSurfaces };
}

export type V80CompoundLightAnchor = {
  worldPos: [number, number, number];
  color: number;
  intensity: number;
  distance: number;
  decay: number;
};

export type BuiltV80MeditationCompound = {
  group: THREE.Group;
  walkableFloorMeshes: THREE.Object3D[];
  lodNodes: THREE.LOD[];
  lightAnchors: V80CompoundLightAnchor[];
  dispose: () => void;
};

/**
 * 构建独立东方传统木构禅院组团 #28 静修院：
 * 迎静门厅 + 静修枯山水雅园 + 大禅堂(144m²) + 4间共修静室(45.5m²/间) + 散落东麓林间的 10 座独立木构精舍(26.9m²/座)
 */
export function buildV80MeditationCompound(
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltV80MeditationCompound {
  const group = new THREE.Group();
  group.name = "building-#28-meditation-compound";
  const disposables: THREE.BufferGeometry[] = [];
  const lodNodes: THREE.LOD[] = [];
  const walkableFloorMeshes: THREE.Object3D[] = [];
  const lightAnchors: V80CompoundLightAnchor[] = [];

  const graniteGeos: THREE.BufferGeometry[] = [];
  const interiorGraniteGeos: THREE.BufferGeometry[] = [];
  const bluestonePathGeos: THREE.BufferGeometry[] = [];
  const interiorFloorGeos: THREE.BufferGeometry[] = [];
  const wallGeos: THREE.BufferGeometry[] = [];
  const brickGeos: THREE.BufferGeometry[] = [];
  const timberCrimsonGeos: THREE.BufferGeometry[] = [];
  const timberDarkGeos: THREE.BufferGeometry[] = [];
  const tileGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const bronzeGeos: THREE.BufferGeometry[] = [];
  const cushionGeos: THREE.BufferGeometry[] = [];
  const greenGeos: THREE.BufferGeometry[] = [];

  const baseY = V80_MEDITATION_BOUNDS.plinthY;
  const floorY = V80_MEDITATION_BOUNDS.interiorFloorY;

  // 1. Main Courtyard Plinth (X in [39.8..72.2], Z in [-8.5..20.8], top at baseY=0.600)
  graniteGeos.push(boxGeo(32.4, 0.6, 29.3, 56.0, 0.3, 6.15));
  interiorFloorGeos.push(
    boxGeo(4.0, 0.04, 5.0, 42.0, baseY + 0.005, 12.0), // Vestibule
    boxGeo(12.0, 0.04, 12.0, 64.0, baseY + 0.005, 12.0), // Public Hall 144m²
    boxGeo(28.0, 0.04, 6.6, 56.0, baseY + 0.005, -4.25), // 4 Group Rooms
  );

  const addWallSegment = (x0: number, x1: number, z0: number, z1: number, height = 3.2) => {
    const w = Math.max(0.18, x1 - x0);
    const d = Math.max(0.18, z1 - z0);
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    brickGeos.push(boxGeo(w, 0.72, d, cx, baseY + 0.36, cz));
    wallGeos.push(boxGeo(w, height - 0.72, d, cx, baseY + 0.72 + (height - 0.72) * 0.5, cz));
  };

  const addDoorLintel = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    topH = 3.2,
    doorH = 2.45,
  ) => {
    const w = Math.max(0.18, x1 - x0);
    const d = Math.max(0.18, z1 - z0);
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const h = topH - doorH;
    wallGeos.push(boxGeo(w, h, d, cx, baseY + doorH + h * 0.5, cz));
    timberDarkGeos.push(boxGeo(w + 0.08, 0.14, d + 0.08, cx, baseY + doorH, cz));
    if (w >= d) {
      timberDarkGeos.push(
        boxGeo(0.1, doorH - 0.02, d + 0.05, x0 + 0.05, baseY + (doorH - 0.02) * 0.5, cz),
        boxGeo(0.1, doorH - 0.02, d + 0.05, x1 - 0.05, baseY + (doorH - 0.02) * 0.5, cz),
      );
      interiorGraniteGeos.push(boxGeo(Math.max(0.2, w - 0.12), 0.04, d + 0.04, cx, floorY + 0.012, cz));
    } else {
      timberDarkGeos.push(
        boxGeo(w + 0.05, doorH - 0.02, 0.1, cx, baseY + (doorH - 0.02) * 0.5, z0 + 0.05),
        boxGeo(w + 0.05, doorH - 0.02, 0.1, cx, baseY + (doorH - 0.02) * 0.5, z1 - 0.05),
      );
      interiorGraniteGeos.push(boxGeo(w + 0.04, 0.04, Math.max(0.2, d - 0.12), cx, floorY + 0.012, cz));
    }
  };

  // West Entrance Gatehouse & Compound Perimeter
  addWallSegment(40.0, 40.28, -7.52, 9.46, 3.0);
  addWallSegment(40.0, 40.28, 9.74, 10.7, 3.3);
  addWallSegment(40.0, 40.28, 13.3, 14.26, 3.3);
  addWallSegment(40.0, 40.28, 14.54, 20.22, 3.0);
  addDoorLintel(40.0, 40.28, 10.7, 13.3, 3.3, 2.55);
  addWallSegment(40.28, 44.0, 9.46, 9.74, 3.3);
  addWallSegment(40.28, 44.0, 14.26, 14.54, 3.3);
  addWallSegment(43.72, 44.0, 9.74, 10.7, 3.3);
  addWallSegment(43.72, 44.0, 13.3, 14.26, 3.3);
  addDoorLintel(43.72, 44.0, 10.7, 13.3, 3.3, 2.55);

  // North, South (2 forest gates), & East (1 forest gate) courtyard enclosure walls
  addWallSegment(40.0, 72.0, -7.8, -7.52, 3.2);
  addWallSegment(40.0, 48.2, 20.22, 20.5, 2.8);
  addDoorLintel(48.2, 51.0, 20.22, 20.5, 2.8, 2.38);
  addWallSegment(51.0, 63.2, 20.22, 20.5, 2.8);
  addDoorLintel(63.2, 66.0, 20.22, 20.5, 2.8, 2.38);
  addWallSegment(66.0, 72.0, 20.22, 20.5, 2.8);

  addWallSegment(71.72, 72.0, -7.52, 1.0, 2.8);
  addDoorLintel(71.72, 72.0, 1.0, 3.8, 2.8, 2.38);
  addWallSegment(71.72, 72.0, 3.8, 20.22, 2.8);

  // Pitched dark-grey tile copings + ridge trim + crimson gate frames on #28 courtyard perimeter walls (outside building roofs)
  const addWallCopingSlope = (
    cx: number,
    topY: number,
    cz: number,
    length: number,
    halfSpan: number,
    rise: number,
    alongX: boolean,
  ) => {
    const ang = Math.atan2(rise, halfSpan);
    const slopeLen = Math.hypot(halfSpan, rise) + 0.03;
    for (const side of [-1, 1] as const) {
      const g = alongX
        ? boxGeo(length, 0.07, slopeLen, 0, 0, 0).rotateX(-side * ang)
        : boxGeo(slopeLen, 0.07, length, 0, 0, 0).rotateZ(side * ang);
      g.translate(
        alongX ? cx : cx + side * (halfSpan * 0.5),
        topY + rise * 0.5,
        alongX ? cz + side * (halfSpan * 0.5) : cz,
      );
      tileGeos.push(g);
    }
    ridgeGeos.push(
      boxGeo(
        alongX ? length + 0.04 : 0.12,
        0.1,
        alongX ? 0.12 : length + 0.04,
        cx,
        topY + rise + 0.03,
        cz,
      ),
    );
  };

  // West perimeter walls N & S of vestibule (clear of vestRoof Z in [8.8, 15.2])
  addWallCopingSlope(40.14, baseY + 3.0, 0.64, 16.32, 0.28, 0.18, false);
  addWallCopingSlope(40.14, baseY + 3.0, 17.66, 5.12, 0.28, 0.18, false);
  // South perimeter wall (X in [40.0..72.0], Z = 20.36) & East perimeter wall (X = 71.86, Z in [-7.52..20.22])
  addWallCopingSlope(56.0, baseY + 2.8, 20.36, 32.2, 0.28, 0.18, true);
  addWallCopingSlope(71.86, baseY + 2.8, 6.35, 27.94, 0.28, 0.18, false);

  // Crimson timber frames highlighting the 3 courtyard forest gates (clear opening preserved)
  for (const gx of [48.16, 51.04, 63.16, 66.04] as const) {
    timberCrimsonGeos.push(boxGeo(0.16, 2.42, 0.36, gx, baseY + 1.21, 20.36));
  }
  timberCrimsonGeos.push(
    boxGeo(3.08, 0.18, 0.38, 49.6, baseY + 2.42, 20.36),
    boxGeo(3.08, 0.18, 0.38, 64.6, baseY + 2.42, 20.36),
  );
  for (const gz of [0.96, 3.84] as const) {
    timberCrimsonGeos.push(boxGeo(0.36, 2.42, 0.16, 71.86, baseY + 1.21, gz));
  }
  timberCrimsonGeos.push(boxGeo(0.38, 0.18, 3.08, 71.86, baseY + 2.42, 2.4));

  // Roof over West Gatehouse Vestibule + interior ceiling slab
  timberDarkGeos.push(boxGeo(3.72, 0.1, 4.8, 42.0, baseY + 3.24, 12.0));
  const vestRoof = createCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: 5.4,
    spanDepth: 6.4,
    eaveY: baseY + 3.32,
    ridgeY: baseY + 4.65,
    feiyanLift: 0.28,
    juzheSag: 0.24,
    withChiwen: true,
    chiwenScale: 0.65,
  });
  for (const g of [vestRoof.tileGeo, vestRoof.soffitGeo, vestRoof.ridgeGeo, vestRoof.goldGeo, vestRoof.gableGeo]) {
    g?.translate(42.0, 0, 12.0);
  }
  tileGeos.push(vestRoof.tileGeo);
  timberDarkGeos.push(vestRoof.soffitGeo);
  ridgeGeos.push(vestRoof.ridgeGeo);
  goldGeos.push(vestRoof.goldGeo);
  if (vestRoof.gableGeo) wallGeos.push(vestRoof.gableGeo);
  group.add(createRoomPlaque("静修禅院", 1.9, 0.54, 39.94, baseY + 2.96, 12.0, -Math.PI * 0.5, materials, disposables));

  // 2. East Wing: Large Public Meditation Hall (144 m²: X in [58, 70], Z in [6, 18])
  addWallSegment(58.0, 58.28, 6.1, 10.5, 3.8);
  addWallSegment(58.0, 58.28, 13.5, 17.9, 3.8);
  addDoorLintel(58.0, 58.28, 10.5, 13.5, 3.8, 3.0);
  addWallSegment(58.0, 70.0, 5.96, 6.24, 3.8);
  addWallSegment(58.0, 70.0, 17.76, 18.04, 3.8);
  addWallSegment(69.72, 70.0, 6.1, 17.9, 3.8);
  timberDarkGeos.push(boxGeo(11.8, 0.1, 11.8, 64.0, baseY + 3.74, 12.0));

  for (const pz of [6.3, 9.6, 14.4, 17.7]) {
    timberCrimsonGeos.push(new THREE.CylinderGeometry(0.15, 0.17, 3.58, 10).toNonIndexed().translate(57.2, baseY + 1.79, pz));
    graniteGeos.push(boxGeo(0.42, 0.14, 0.42, 57.2, baseY + 0.07, pz));
  }
  timberCrimsonGeos.push(
    boxGeo(0.24, 0.24, 11.8, 57.2, baseY + 3.68, 12.0),
    boxGeo(0.84, 0.22, 0.22, 57.6, baseY + 3.68, 6.3),
    boxGeo(0.84, 0.22, 0.22, 57.6, baseY + 3.68, 17.7),
  );
  const pubRoof = createCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: 14.4,
    spanDepth: 14.8,
    eaveY: baseY + 3.82,
    ridgeY: baseY + 6.15,
    feiyanLift: 0.4,
    juzheSag: 0.28,
    withChiwen: true,
    chiwenScale: 0.9,
  });
  for (const g of [pubRoof.tileGeo, pubRoof.soffitGeo, pubRoof.ridgeGeo, pubRoof.goldGeo, pubRoof.gableGeo]) {
    g?.rotateY(-Math.PI * 0.5);
    g?.translate(63.8, 0, 12.0);
  }
  tileGeos.push(pubRoof.tileGeo);
  timberDarkGeos.push(pubRoof.soffitGeo);
  ridgeGeos.push(pubRoof.ridgeGeo);
  goldGeos.push(pubRoof.goldGeo);
  if (pubRoof.gableGeo) wallGeos.push(pubRoof.gableGeo);
  group.add(createRoomPlaque("大禅堂", 2.0, 0.56, 57.04, baseY + 3.52, 12.0, -Math.PI * 0.5, materials, disposables));

  // Public Hall Statue + Altar + Master Woodfish + 18 Cushions
  interiorGraniteGeos.push(boxGeo(1.4, 0.44, 1.7, 67.8, floorY + 0.22, 12.0));
  const hallBuddhaLod = buildV80StatueLOD({
    archetype: "meditation-courtyard-buddha",
    pos: [67.8, floorY + 0.44, 12.0],
    rotY: -Math.PI * 0.5,
    scale: 1.0,
    mats: materials.statues,
    castShadow,
    disposables,
    name: "meditation-hall-buddha-v80",
  });
  group.add(hallBuddhaLod);
  lodNodes.push(hallBuddhaLod);

  timberDarkGeos.push(
    boxGeo(0.72, 0.86, 2.2, 66.15, floorY + 0.43, 12.0),
    boxGeo(0.55, 0.56, 0.65, 65.4, floorY + 0.28, 10.6),
  );
  bronzeGeos.push(
    new THREE.CylinderGeometry(0.16, 0.11, 0.24, 12).toNonIndexed().translate(66.15, floorY + 0.98, 12.0),
    new THREE.SphereGeometry(0.16, 12, 10).toNonIndexed().scale(1.15, 0.85, 1.0).translate(65.4, floorY + 0.68, 10.6),
  );

  for (const cx of [61.2, 62.8, 64.4]) {
    for (const cz of [7.6, 9.0, 10.2, 13.8, 15.0, 16.4]) {
      cushionGeos.push(new THREE.CylinderGeometry(0.32, 0.35, 0.08, 12).toNonIndexed().translate(cx, floorY + 0.04, cz));
    }
  }
  lightAnchors.push({
    worldPos: [64.0, floorY + 3.2, 12.0],
    color: 0xffdfb4,
    intensity: 2.4,
    distance: 18,
    decay: 1.3,
  });

  // 3. North Wing: 4 Group Meditation Rooms (X in [42..70], Z in [-7.5..-1.0], 45.5m² each, V8.2 3.60m clear height)
  const groupNames = ["清风共修室", "澄怀共修室", "竹韵共修室", "云水共修室"];
  timberDarkGeos.push(boxGeo(28.28, 0.1, 6.72, 56.0, baseY + 3.54, -4.32));
  timberCrimsonGeos.push(boxGeo(28.28, 0.22, 0.22, 56.0, baseY + 3.5, -0.05));
  for (let i = 0; i < 4; i++) {
    const x0 = 42.0 + i * 7.0;
    const x1 = x0 + 7.0;
    const cx = (x0 + x1) * 0.5;
    addWallSegment(x0 - 0.14, x0 + 0.14, -7.62, -1.02, 3.6);
    addWallSegment(x0 + 0.04, cx - 1.0, -1.14, -0.86, 3.6);
    addWallSegment(cx + 1.0, x1 - 0.04, -1.14, -0.86, 3.6);
    addDoorLintel(cx - 1.0, cx + 1.0, -1.14, -0.86, 3.6, 2.65);
    if (i === 3) addWallSegment(x1 - 0.14, x1 + 0.14, -7.62, -1.02, 3.6);

    timberCrimsonGeos.push(new THREE.CylinderGeometry(0.12, 0.14, 3.45, 8).toNonIndexed().translate(x0, baseY + 1.725, -0.05));
    if (i === 3) timberCrimsonGeos.push(new THREE.CylinderGeometry(0.12, 0.14, 3.45, 8).toNonIndexed().translate(x1, baseY + 1.725, -0.05));

    timberDarkGeos.push(boxGeo(1.45, 0.82, 0.62, cx, floorY + 0.41, -6.75));
    bronzeGeos.push(new THREE.SphereGeometry(0.12, 10, 8).toNonIndexed().translate(cx + 0.35, floorY + 0.9, -6.75));
    for (const dx of [-1.7, 1.7]) {
      for (const dz of [-5.2, -3.7, -2.2]) {
        cushionGeos.push(new THREE.CylinderGeometry(0.3, 0.33, 0.08, 12).toNonIndexed().translate(cx + dx, floorY + 0.04, dz));
      }
    }
    group.add(createRoomPlaque(groupNames[i], 1.75, 0.44, cx, baseY + 3.05, -0.78, 0, materials, disposables));
    lightAnchors.push({
      worldPos: [cx, floorY + 2.85, -4.2],
      color: 0xffdfb4,
      intensity: 1.45,
      distance: 11,
      decay: 1.45,
    });
  }
  const northRoof = createCurvedXieshanRoof({
    style: "xuanshan",
    spanWidth: 30.2,
    spanDepth: 9.0,
    eaveY: baseY + 3.62,
    ridgeY: baseY + 5.25,
    feiyanLift: 0.3,
    juzheSag: 0.24,
    withChiwen: true,
    chiwenScale: 0.72,
  });
  for (const g of [northRoof.tileGeo, northRoof.soffitGeo, northRoof.ridgeGeo, northRoof.goldGeo, northRoof.gableGeo]) {
    g?.translate(56.0, 0, -4.25);
  }
  tileGeos.push(northRoof.tileGeo);
  timberDarkGeos.push(northRoof.soffitGeo);
  ridgeGeos.push(northRoof.ridgeGeo);
  goldGeos.push(northRoof.goldGeo);
  if (northRoof.gableGeo) wallGeos.push(northRoof.gableGeo);

  // 4. Scattered Woodland Solo Meditation Cottages (10 independent forest cabins >= 14m apart, V8.2 6.2m×5.3m×3.03m clear height)
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const rotRad = (seed.rotYDeg * Math.PI) / 180;
    const [cx, cz] = seed.centerXZ;
    const py = seed.padY;
    const cFloorY = py + 0.45;
    const postBucket = seed.timberAccent === "crimson" ? timberCrimsonGeos : timberDarkGeos;

    const placeLocal = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
      g.rotateY(rotRad);
      g.translate(cx, 0, cz);
      return g;
    };

    const addLocalWall = (lx0: number, lx1: number, lz0: number, lz1: number, h = 3.55) => {
      const w = Math.max(0.18, lx1 - lx0);
      const d = Math.max(0.18, lz1 - lz0);
      const mx = (lx0 + lx1) * 0.5;
      const mz = (lz0 + lz1) * 0.5;
      brickGeos.push(placeLocal(boxGeo(w, 0.68, d, mx, py + 0.34, mz)));
      wallGeos.push(placeLocal(boxGeo(w, h - 0.68, d, mx, py + 0.68 + (h - 0.68) * 0.5, mz)));
    };

    // Granite plinth under cabin & veranda (localZ in [-3.10..+4.40], localX in [-3.45..+3.45])
    graniteGeos.push(placeLocal(boxGeo(6.9, 0.56, 7.5, 0, py + 0.16, 0.65)));
    // Interior timber floor + front wooden veranda deck
    interiorFloorGeos.push(
      placeLocal(boxGeo(6.2, 0.04, 5.3, 0, cFloorY - 0.015, 0)),
      placeLocal(boxGeo(6.2, 0.04, 1.5, 0, cFloorY - 0.015, 3.4)),
    );
    // 3 Granite approach steps at front (lz in [+4.20..+5.40], lx in [-1.16..+1.16])
    for (let s = 0; s < 3; s++) {
      const stepH = (s + 1) * 0.15;
      const stepLz = 5.2 - s * 0.4;
      graniteGeos.push(placeLocal(boxGeo(2.32, stepH, 0.42, 0, py + stepH * 0.5, stepLz)));
    }
    // Step cheeks
    graniteGeos.push(
      placeLocal(boxGeo(0.18, 0.52, 1.24, -1.25, py + 0.26, 4.8)),
      placeLocal(boxGeo(0.18, 0.52, 1.24, 1.25, py + 0.26, 4.8)),
    );

    // Cabin walls (overlapped cleanly at corners) + 1.8m × 2.50m front doorway
    addLocalWall(-3.24, 3.24, -2.93, -2.65, 3.55);
    addLocalWall(-3.24, -2.96, -2.77, 2.77, 3.55);
    addLocalWall(2.96, 3.24, -2.77, 2.77, 3.55);
    addLocalWall(-3.24, -0.9, 2.65, 2.93, 3.55);
    addLocalWall(0.9, 3.24, 2.65, 2.93, 3.55);
    // Doorway lintel & timber jambs (lintel bottom at cFloorY + 2.50 = py + 2.95)
    wallGeos.push(placeLocal(boxGeo(1.8, 0.6, 0.28, 0, py + 3.25, 2.79)));
    timberDarkGeos.push(
      placeLocal(boxGeo(1.96, 0.14, 0.34, 0, py + 2.95, 2.79)),
      placeLocal(boxGeo(0.1, 2.93, 0.34, -0.88, py + 1.465, 2.79)),
      placeLocal(boxGeo(0.1, 2.93, 0.34, 0.88, py + 1.465, 2.79)),
    );
    interiorGraniteGeos.push(placeLocal(boxGeo(1.72, 0.04, 0.32, 0, cFloorY + 0.012, 2.79)));

    // Veranda columns, eaves lintel, & low timber balustrade
    for (const px of [-2.98, -1.22, 1.22, 2.98]) {
      postBucket.push(
        placeLocal(new THREE.CylinderGeometry(0.11, 0.125, 3.06, 8).toNonIndexed().translate(px, cFloorY + 1.53, 4.11)),
      );
      graniteGeos.push(placeLocal(boxGeo(0.3, 0.08, 0.3, px, cFloorY + 0.04, 4.11)));
    }
    postBucket.push(
      placeLocal(boxGeo(6.2, 0.18, 0.18, 0, py + 3.5, 4.11)),
      placeLocal(boxGeo(0.16, 0.16, 1.32, -2.98, py + 3.45, 3.45)),
      placeLocal(boxGeo(0.16, 0.16, 1.32, 2.98, py + 3.45, 3.45)),
    );
    timberDarkGeos.push(
      placeLocal(boxGeo(1.5, 0.1, 0.1, -2.1, cFloorY + 0.72, 4.11)),
      placeLocal(boxGeo(1.5, 0.1, 0.1, 2.1, cFloorY + 0.72, 4.11)),
      placeLocal(boxGeo(1.5, 0.26, 0.06, -2.1, cFloorY + 0.22, 4.11)),
      placeLocal(boxGeo(1.5, 0.26, 0.06, 2.1, cFloorY + 0.22, 4.11)),
    );

    // Sealed interior coffered ceiling (3.03m clear headroom) + baseboard + zen desk + bronze bowl + cushion
    timberDarkGeos.push(
      placeLocal(boxGeo(6.26, 0.1, 5.54, 0, py + 3.48, 0)),
      placeLocal(boxGeo(5.92, 0.12, 0.14, 0, py + 3.4, 0)),
      placeLocal(boxGeo(5.92, 0.08, 0.06, 0, cFloorY + 0.04, -2.62)),
      placeLocal(boxGeo(1.22, 0.62, 0.5, 0, cFloorY + 0.31, -2.05)),
    );
    bronzeGeos.push(
      placeLocal(new THREE.SphereGeometry(0.11, 10, 8).toNonIndexed().translate(0.28, cFloorY + 0.69, -2.05)),
    );
    cushionGeos.push(
      placeLocal(new THREE.CylinderGeometry(0.34, 0.37, 0.08, 12).toNonIndexed().translate(0, cFloorY + 0.04, -0.35)),
    );

    // Overhanging curved cottage roof spanning both cabin & front veranda
    const cRoof = createCurvedXieshanRoof({
      style: seed.roofStyle,
      spanWidth: 7.9,
      spanDepth: 8.4,
      eaveY: py + 3.58,
      ridgeY: py + 5.05,
      feiyanLift: 0.28,
      juzheSag: 0.22,
      withChiwen: true,
      chiwenScale: 0.58,
    });
    for (const g of [cRoof.tileGeo, cRoof.soffitGeo, cRoof.ridgeGeo, cRoof.goldGeo, cRoof.gableGeo]) {
      g?.translate(0, 0, 0.6);
      g?.rotateY(rotRad);
      g?.translate(cx, 0, cz);
    }
    tileGeos.push(cRoof.tileGeo);
    timberDarkGeos.push(cRoof.soffitGeo);
    ridgeGeos.push(cRoof.ridgeGeo);
    goldGeos.push(cRoof.goldGeo);
    if (cRoof.gableGeo) wallGeos.push(cRoof.gableGeo);

    const [plx, plz] = localToWorldXZ(0, 4.21, seed.centerXZ, seed.rotYDeg);
    group.add(
      createRoomPlaque(
        seed.plaqueTitle,
        1.32,
        0.4,
        plx,
        py + 3.22,
        plz,
        rotRad,
        materials,
        disposables,
      ),
    );
    lightAnchors.push({
      worldPos: [cx, cFloorY + 2.65, cz],
      color: 0xffdfb4,
      intensity: 1.45,
      distance: 12,
      decay: 1.4,
    });
  }

  // 5. Continuous Mitered Bluestone Forest Footpaths & Granite Curbs (zero corner gaps or Z-fighting)
  const buildMiteredFootpathStrip = (
    rawPts: ReadonlyArray<readonly [number, number, number]>,
    halfW: number,
    centerOffset: number,
    topOffsetY: number,
    thickness: number,
    skipNearCottageSteps = false,
  ): THREE.BufferGeometry | null => {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i < rawPts.length - 1; i++) {
      const a = rawPts[i];
      const b = rawPts[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const subCount = Math.max(1, Math.ceil(segLen / 1.8));
      for (let s = 0; s < subCount; s++) {
        const t = s / subCount;
        const px = a[0] + (b[0] - a[0]) * t;
        const pz = a[2] + (b[2] - a[2]) * t;
        const lerpY = a[1] + (b[1] - a[1]) * t;
        const terY = getV80EasternWoodlandTerrainY(px, pz, lerpY) + 0.035;
        const blend = Math.sin(t * Math.PI);
        const py = lerpY + (Math.max(lerpY, terY) - lerpY) * blend * 0.65;
        pts.push([px, py, pz]);
      }
    }
    const lastPt = rawPts[rawPts.length - 1];
    if (lastPt) pts.push([lastPt[0], lastPt[1], lastPt[2]]);
    if (pts.length < 2) return null;

    const leftTop: THREE.Vector3[] = [];
    const rightTop: THREE.Vector3[] = [];
    const leftBot: THREE.Vector3[] = [];
    const rightBot: THREE.Vector3[] = [];

    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      let nx = 0;
      let nz = 0;
      let miterScale = 1.0;

      if (i === 0) {
        const dx = pts[1][0] - cur[0];
        const dz = pts[1][2] - cur[2];
        const l = Math.hypot(dx, dz) || 1;
        nx = dz / l;
        nz = -dx / l;
      } else if (i === pts.length - 1) {
        const dx = cur[0] - pts[i - 1][0];
        const dz = cur[2] - pts[i - 1][2];
        const l = Math.hypot(dx, dz) || 1;
        nx = dz / l;
        nz = -dx / l;
      } else {
        const dx0 = cur[0] - pts[i - 1][0];
        const dz0 = cur[2] - pts[i - 1][2];
        const l0 = Math.hypot(dx0, dz0) || 1;
        const dx1 = pts[i + 1][0] - cur[0];
        const dz1 = pts[i + 1][2] - cur[2];
        const l1 = Math.hypot(dx1, dz1) || 1;
        const nx0 = dz0 / l0;
        const nz0 = -dx0 / l0;
        const nx1 = dz1 / l1;
        const nz1 = -dx1 / l1;
        nx = nx0 + nx1;
        nz = nz0 + nz1;
        const mLen = Math.hypot(nx, nz);
        if (mLen < 1e-4) {
          nx = nx0;
          nz = nz0;
        } else {
          nx /= mLen;
          nz /= mLen;
        }
        const dot = nx * nx0 + nz * nz0;
        miterScale = dot > 0.35 ? Math.min(1.75, 1 / dot) : 1.0;
      }

      const cLeft = (centerOffset + halfW) * miterScale;
      const cRight = (centerOffset - halfW) * miterScale;
      const topY = cur[1] + topOffsetY;
      const botY = topY - thickness;
      leftTop.push(new THREE.Vector3(cur[0] + nx * cLeft, topY, cur[2] + nz * cLeft));
      rightTop.push(new THREE.Vector3(cur[0] + nx * cRight, topY, cur[2] + nz * cRight));
      leftBot.push(new THREE.Vector3(cur[0] + nx * cLeft, botY, cur[2] + nz * cLeft));
      rightBot.push(new THREE.Vector3(cur[0] + nx * cRight, botY, cur[2] + nz * cRight));
    }

    const positions: number[] = [];
    const nUp = new THREE.Vector3(0, 1, 0);
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const pushQuad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, expN: THREE.Vector3) => {
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      if (ab.cross(ac).dot(expN) >= 0) {
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        positions.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
      } else {
        positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
        positions.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
      }
    };

    const blocksCottageEntrance = (mx: number, mz: number): boolean => {
      if (mx >= 39.8 && mx <= 72.1 && mz >= -8.0 && mz <= 20.6) return true;
      for (const seed of V80_SOLO_COTTAGE_SEEDS) {
        const [lx, lz] = worldToLocalXZ(mx, mz, seed.centerXZ, seed.rotYDeg);
        if (Math.abs(lx) <= 1.54 && lz >= 3.9 && lz <= 5.95) return true;
      }
      return false;
    };

    for (let i = 0; i < pts.length - 1; i++) {
      if (skipNearCottageSteps) {
        const mx = (leftTop[i].x + rightTop[i].x + leftTop[i + 1].x + rightTop[i + 1].x) * 0.25;
        const mz = (leftTop[i].z + rightTop[i].z + leftTop[i + 1].z + rightTop[i + 1].z) * 0.25;
        if (blocksCottageEntrance(mx, mz)) continue;
      }
      pushQuad(leftTop[i], rightTop[i], rightTop[i + 1], leftTop[i + 1], nUp);
      const nLeft = new THREE.Vector3(leftTop[i].x - rightTop[i].x, 0, leftTop[i].z - rightTop[i].z).normalize();
      const nRight = nLeft.clone().negate();
      pushQuad(leftTop[i], leftBot[i], leftBot[i + 1], leftTop[i + 1], nLeft);
      pushQuad(rightTop[i], rightTop[i + 1], rightBot[i + 1], rightBot[i], nRight);
    }
    if (!skipNearCottageSteps) {
      const nStart = new THREE.Vector3(pts[0][0] - pts[1][0], 0, pts[0][2] - pts[1][2]).normalize();
      pushQuad(leftTop[0], rightTop[0], rightBot[0], leftBot[0], nStart);
      const last = pts.length - 1;
      const nEnd = new THREE.Vector3(pts[last][0] - pts[last - 1][0], 0, pts[last][2] - pts[last - 1][2]).normalize();
      pushQuad(rightTop[last], leftTop[last], leftBot[last], rightBot[last], nEnd);
    }

    if (positions.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    const posAttr = g.attributes.position;
    const normAttr = g.attributes.normal;
    const uv = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const ax = Math.abs(normAttr.getX(i));
      const ay = Math.abs(normAttr.getY(i));
      const az = Math.abs(normAttr.getZ(i));
      if (ay >= ax && ay >= az) {
        uv[i * 2] = posAttr.getX(i) * 0.65;
        uv[i * 2 + 1] = posAttr.getZ(i) * 0.65;
      } else if (ax >= ay && ax >= az) {
        uv[i * 2] = posAttr.getZ(i) * 0.65;
        uv[i * 2 + 1] = posAttr.getY(i) * 0.65;
      } else {
        uv[i * 2] = posAttr.getX(i) * 0.65;
        uv[i * 2 + 1] = posAttr.getY(i) * 0.65;
      }
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
    return g;
  };

  V80_FOREST_FOOTPATH_POLYLINES.forEach((poly, pIdx) => {
    const zFightLift = pIdx * 0.0012;
    const pathGeo = buildMiteredFootpathStrip(poly, 1.025, 0.0, 0.014 + zFightLift, 0.13, false);
    if (pathGeo) bluestonePathGeos.push(pathGeo);
    const curbL = buildMiteredFootpathStrip(poly, 0.085, 1.11, 0.024 + zFightLift, 0.14, true);
    const curbR = buildMiteredFootpathStrip(poly, 0.085, -1.11, 0.024 + zFightLift, 0.14, true);
    if (curbL) graniteGeos.push(curbL);
    if (curbR) graniteGeos.push(curbR);
  });

  // Flush welcome stone landing aprons bridging the main loop directly under every cottage's bottom step
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const rotRad = (seed.rotYDeg * Math.PI) / 180;
    const apron = boxGeo(2.36, 0.12, 1.25, 0, seed.padY - 0.036, 5.67);
    apron.rotateY(rotRad);
    apron.translate(seed.centerXZ[0], 0, seed.centerXZ[1]);
    bluestonePathGeos.push(apron);
  }

  // 6. Courtyard Zen Rockery & Bamboo Planter Islands
  for (const [ix, iz] of [
    [46.8, 4.4],
    [45.2, 17.6],
    [54.4, 4.4],
    [54.4, 17.6],
  ]) {
    graniteGeos.push(
      boxGeo(2.1, 0.34, 2.1, ix, baseY + 0.17, iz),
      new THREE.DodecahedronGeometry(0.4, 0).scale(1.15, 0.85, 0.92).translate(ix - 0.3, baseY + 0.56, iz + 0.18),
      new THREE.DodecahedronGeometry(0.28, 0).scale(0.95, 1.35, 0.88).translate(ix + 0.24, baseY + 0.62, iz - 0.2),
    );
    const stalkOffsets: Array<[number, number, number, number]> = [
      [-0.42, -0.32, 2.55, 0.04],
      [-0.14, 0.38, 2.95, -0.03],
      [0.34, -0.22, 2.75, 0.05],
      [0.44, 0.3, 2.35, -0.04],
      [0.04, 0.04, 3.15, 0.02],
    ];
    for (const [ox, oz, h, lean] of stalkOffsets) {
      const stalk = new THREE.CylinderGeometry(0.028, 0.04, h, 7).toNonIndexed();
      stalk.rotateZ(lean);
      stalk.translate(ix + ox, baseY + 0.32 + h * 0.5, iz + oz);
      greenGeos.push(stalk);
      for (const lv of [0.68, 0.84, 0.97]) {
        const ly = baseY + 0.32 + h * lv;
        const leafSpray = boxGeo(0.55, 0.03, 0.26, 0, 0, 0, lv * 2.1);
        leafSpray.rotateX(0.22);
        leafSpray.rotateZ(-0.18);
        leafSpray.translate(ix + ox + 0.16, ly, iz + oz);
        greenGeos.push(leafSpray);
      }
    }
  }

  const commit = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    walkable = false,
  ) => {
    if (geos.length === 0) return;
    const merged = mergeSafe(geos);
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = castShadow && !walkable;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (walkable) {
      mesh.userData.isWalkableFloor = true;
      walkableFloorMeshes.push(mesh);
    }
  };

  commit(graniteGeos, materials.base.granite, "m28-granite-plinth-and-curbs", true);
  commit(interiorGraniteGeos, materials.interiorGranite, "m28-interior-granite-thrones", false);
  commit(bluestonePathGeos, materials.base.bluestone, "m28-forest-bluestone-paths", true);
  commit(interiorFloorGeos, materials.base.interiorFloor, "m28-interior-floors", true);
  commit(brickGeos, materials.base.brickBase, "m28-brick-bases");
  commit(wallGeos, materials.courtyardWallPlaster, "m28-ash-white-walls");
  commit(timberCrimsonGeos, materials.base.timberCrimson, "m28-crimson-columns");
  commit(timberDarkGeos, materials.base.timberDark, "m28-dark-timber");
  commit(tileGeos, materials.base.roofTileGrey, "m28-roof-tiles");
  commit(ridgeGeos, materials.base.ridgeTrim, "m28-roof-ridges");
  commit(goldGeos, materials.base.gildedGold, "m28-roof-gold");
  commit(bronzeGeos, materials.base.bronze, "m28-bronze-woodfish-vessels");
  commit(cushionGeos, materials.base.timberCrimson, "m28-meditation-cushions");
  commit(greenGeos, materials.lotusLeaf, "m28-courtyard-bamboo-planters");

  return {
    group,
    walkableFloorMeshes,
    lodNodes,
    lightAnchors,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export type V80MeditationCushionSpec = {
  id: string;
  zoneLabel: string;
  pos: [number, number, number];
  yawDeg: number;
};

function buildMeditationCushionCatalog(): V80MeditationCushionSpec[] {
  const list: V80MeditationCushionSpec[] = [];
  const hallY = V80_MEDITATION_BOUNDS.interiorFloorY;

  // #28 大禅堂 18 个蒲团（面向东侧佛坛 [67.8, 12.0]）
  for (const cx of [60.2, 62.0, 63.8]) {
    for (const cz of [7.6, 9.0, 10.2, 13.8, 15.0, 16.4]) {
      list.push({
        id: `cushion-hall-${cx.toFixed(1)}-${cz.toFixed(1)}`,
        zoneLabel: "大禅堂",
        pos: [cx, hallY, cz],
        yawDeg: -90,
      });
    }
  }

  // #28 北厢四间共修室蒲团（面向北侧佛案）
  for (let i = 0; i < 4; i++) {
    const cx = 42.0 + i * 7.0 + 3.5;
    for (const dx of [-1.7, 1.7]) {
      for (const dz of [-5.2, -3.7, -2.2]) {
        list.push({
          id: `cushion-group-${i + 1}-${dx}-${dz}`,
          zoneLabel: `共修室${i + 1}`,
          pos: [cx + dx, hallY, dz],
          yawDeg: 0,
        });
      }
    }
  }

  // #28 东麓十座个人静修精舍蒲团（面向屋内木案）
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const [wx, wz] = localToWorldXZ(0, -0.35, seed.centerXZ, seed.rotYDeg);
    list.push({
      id: `cushion-${seed.id}`,
      zoneLabel: seed.name,
      pos: [wx, seed.padY + 0.45, wz],
      yawDeg: seed.rotYDeg,
    });
  }

  // PLAT-CLOUD-01 云海静修台六座观海蒲团（锚点 [-8.0, 38.0, -214.0]）
  const cloudAnchorX = -8.0;
  const cloudAnchorY = 38.0;
  const cloudAnchorZ = -214.0;
  const pavTargetX = cloudAnchorX;
  const pavTargetZ = cloudAnchorZ - 4.2;
  for (const deg of [52, 108, 148, -52, -108, -148]) {
    const rad = (deg * Math.PI) / 180;
    const wx = cloudAnchorX + Math.sin(rad) * 3.05;
    const wz = cloudAnchorZ + 1.8 + Math.cos(rad) * 3.05;
    const dx = pavTargetX - wx;
    const dz = pavTargetZ - wz;
    const yawDeg = Number(((Math.atan2(-dx, -dz) * 180) / Math.PI).toFixed(1));
    list.push({
      id: `cushion-cloud-${deg}`,
      zoneLabel: "云海静修台",
      pos: [wx, cloudAnchorY, wz],
      yawDeg,
    });
  }

  return list;
}

export const V80_MEDITATION_CUSHIONS: readonly V80MeditationCushionSpec[] =
  buildMeditationCushionCatalog();

export function findNearestMeditationCushion(
  x: number,
  feetY: number,
  z: number,
  maxRadiusMeters = 8.5,
): (V80MeditationCushionSpec & { distance: number }) | null {
  let best: (V80MeditationCushionSpec & { distance: number }) | null = null;
  for (const c of V80_MEDITATION_CUSHIONS) {
    if (Math.abs(feetY - c.pos[1]) > 2.2) continue;
    const d = Math.hypot(x - c.pos[0], z - c.pos[2]);
    if (d <= maxRadiusMeters && (!best || d < best.distance)) {
      best = { ...c, distance: d };
    }
  }
  return best;
}
