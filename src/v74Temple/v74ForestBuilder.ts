import * as THREE from "three";
import type { CollisionProxy } from "@/spatial/spatialCollisionConfig";
import {
  V74_BUILDINGS,
  V74_CLOUD_PLATFORM,
  V74_LOTUS_POND,
  V74_R21_PAVILION_SPUR,
  V74_ROADS,
} from "@/v74Temple/v74BaselineData";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { V74_ROAD_STAIR_MASTER } from "@/v74Temple/v74StairBuilder";
import {
  createV74TreeLodSpecies,
  injectWindSwayOnBeforeCompile,
  type V74TreeLodSpeciesHandle,
  type V74TreeLodTierGeos,
  type V74TreeSeasonKind,
} from "@/v74Temple/v74TreePrototypes";
import { injectV74SnowOnBeforeCompile } from "@/v74Temple/v74SnowShader";
import {
  V80_SOLO_COTTAGE_SEEDS,
  isPointClearOfMeditationCottagesAndPaths,
} from "@/v80Meditation/v80MeditationCompound";

export type V74MountainTreeSpecies =
  | "ancient-pine"
  | "alpine-fir"
  | "ancient-cypress"
  | "ancient-broadleaf"
  | "subalpine-dwarf";

export type V74EcologicalBand = "foot-canopy" | "mid-mist-forest" | "subalpine-sparse" | "summit-krummholz";

export type V74MountainTreePlacement = {
  id: string;
  x: number;
  y: number;
  z: number;
  species: V74MountainTreeSpecies;
  band: V74EcologicalBand;
  scale: number;
  heightMeters: number;
  trunkRadius: number;
  rotY: number;
  leanX: number;
  leanZ: number;
  tint: number;
  nearTrail: boolean;
};

// Base unscaled heights (in meters) matching the multi-part geometries built below
const BASE_SPECIES_HEIGHT: Record<V74MountainTreeSpecies, number> = {
  "ancient-pine": 18.6, // scale 0.86..1.45 => 16.0m .. 27.0m
  "alpine-fir": 19.8, // scale 0.85..1.42 => 16.8m .. 28.1m
  "ancient-cypress": 17.2, // scale 0.88..1.35 => 15.1m .. 23.2m
  "ancient-broadleaf": 16.4, // scale 0.82..1.34 => 13.4m .. 22.0m
  "subalpine-dwarf": 3.4, // scale 0.65..1.05 => 2.2m .. 3.6m (strictly below summit deck)
};

const BASE_SPECIES_TRUNK_RADIUS: Record<V74MountainTreeSpecies, number> = {
  "ancient-pine": 0.44,
  "alpine-fir": 0.42,
  "ancient-cypress": 0.4,
  "ancient-broadleaf": 0.48,
  "subalpine-dwarf": 0.16,
};

function hashSeed(i: number, j: number): number {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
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
  const t = clamp01(((px - ax) * dx + (pz - az) * dz) / lenSq);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function minDistanceToTrailNetworkXZ(x: number, z: number): { distToEdge: number; nearR21: boolean } {
  let minEdgeDist = Infinity;
  let nearR21 = false;

  const checkSeg = (ax: number, az: number, bx: number, bz: number, halfSpan: number, isR21: boolean) => {
    const d = distToSegmentXZ(x, z, ax, az, bx, bz) - halfSpan;
    if (d < minEdgeDist) {
      minEdgeDist = d;
    }
    if (isR21 && d < 12.5) {
      nearR21 = true;
    }
  };

  for (const fl of V74_ROAD_STAIR_MASTER.flights) {
    checkSeg(fl.start[0], fl.start[2], fl.end[0], fl.end[2], fl.width * 0.5 + fl.cheekWidth, fl.roadId === "R21");
  }
  for (const rp of V74_ROAD_STAIR_MASTER.ramps) {
    checkSeg(rp.start[0], rp.start[2], rp.end[0], rp.end[2], rp.width * 0.5 + rp.curbWidth, rp.roadId === "R21");
  }
  for (const rb of V74_ROAD_STAIR_MASTER.ribbons) {
    for (let i = 0; i < rb.points.length - 1; i++) {
      checkSeg(
        rb.points[i][0],
        rb.points[i][2],
        rb.points[i + 1][0],
        rb.points[i + 1][2],
        rb.width * 0.5 + 0.25,
        rb.roadId === "R21",
      );
    }
  }
  for (const l of V74_ROAD_STAIR_MASTER.landings) {
    let cx = 0;
    let cz = 0;
    for (const p of l.points) {
      cx += p[0];
      cz += p[1];
    }
    cx /= l.points.length;
    cz /= l.points.length;
    let maxR = 0;
    for (const p of l.points) {
      maxR = Math.max(maxR, Math.hypot(p[0] - cx, p[1] - cz));
    }
    const d = Math.hypot(x - cx, z - cz) - (maxR + l.curbWidth);
    if (d < minEdgeDist) minEdgeDist = d;
    if (l.roadId === "R21" && d < 12.5) nearR21 = true;
  }

  for (const r of V74_ROADS) {
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const a = r.waypoints[i];
      const b = r.waypoints[i + 1];
      checkSeg(a[0], a[2], b[0], b[2], r.width * 0.5 + 0.3, r.id === "R21");
    }
  }
  for (let i = 0; i < V74_R21_PAVILION_SPUR.waypoints.length - 1; i++) {
    const a = V74_R21_PAVILION_SPUR.waypoints[i];
    const b = V74_R21_PAVILION_SPUR.waypoints[i + 1];
    checkSeg(a[0], a[2], b[0], b[2], V74_R21_PAVILION_SPUR.width * 0.5 + 0.3, true);
  }

  return { distToEdge: minEdgeDist, nearR21 };
}

function isClearOfStructuresAndLanterns(x: number, z: number, extraMargin: number): boolean {
  for (const b of V74_BUILDINGS) {
    if (
      x >= b.worldBox3.min[0] - extraMargin &&
      x <= b.worldBox3.max[0] + extraMargin &&
      z >= b.worldBox3.min[2] - extraMargin &&
      z <= b.worldBox3.max[2] + extraMargin
    ) {
      return false;
    }
  }
  if (
    x >= V74_CLOUD_PLATFORM.bounds.minX - 3.6 &&
    x <= V74_CLOUD_PLATFORM.bounds.maxX + 3.6 &&
    z >= V74_CLOUD_PLATFORM.bounds.minZ - 3.6 &&
    z <= V74_CLOUD_PLATFORM.bounds.maxZ + 3.6
  ) {
    return false;
  }
  if (
    x >= V74_LOTUS_POND.bounds.minX - 1.8 &&
    x <= V74_LOTUS_POND.bounds.maxX + 1.8 &&
    z >= V74_LOTUS_POND.bounds.minZ - 1.8 &&
    z <= V74_LOTUS_POND.bounds.maxZ + 1.8
  ) {
    return false;
  }

  // Keep south approach open
  if (z >= 72 && z <= 96 && Math.abs(x) < 5.5) return false;
  // Keep inner flat monastery courtyard strictly separated (handled by courtyard specimen trees)
  if (Math.abs(x) < 36.2 && z > -56.5 && z < 76.5) return false;
  // Reserve East Bamboo Grove zone
  if (x >= 11 && x <= 33 && z >= -86 && z <= -32) return false;
  // Reserve #28 main compound, scattered forest cottage plinths/eaves, and woodland footpaths
  if (!isPointClearOfMeditationCottagesAndPaths(x, z, Math.max(2.1, extraMargin * 0.85), 1.55)) {
    return false;
  }

  return true;
}

/**
 * 确定性生成全山高大原始古木森林布局（主树 15m–28m，按山脚密林 -> 山腰穿云林 -> 高山疏林 -> 山顶开阔绝壁自然渐变），
 * 所有树木严格避让 R21/R20/R19 阶梯、歇脚坪、护栏与石灯，保证零穿模、可共享生成树干碰撞体。
 */
export function getV74MountainForestPlacements(
  getTerrainY: (x: number, z: number) => number,
): V74MountainTreePlacement[] {
  const placements: V74MountainTreePlacement[] = [];
  const summitCx = V74_CLOUD_PLATFORM.anchor[0];
  const summitCz = V74_CLOUD_PLATFORM.anchor[2];

  const tryPlaceTree = (
    id: string,
    x: number,
    z: number,
    seedA: number,
    seedB: number,
    forceNearCorridor: boolean,
    minTreeSpacing = 4.2,
  ) => {
    if (!isClearOfStructuresAndLanterns(x, z, 2.5)) return;

    const { distToEdge, nearR21 } = minDistanceToTrailNetworkXZ(x, z);
    // Strict trunk + canopy clearance from all stair curbs, handrails & landings
    const minEdgeClearance = forceNearCorridor ? 1.55 : 1.75;
    if (distToEdge < minEdgeClearance) return;

    // Avoid overlapping already placed mountain trees
    for (let k = placements.length - 1; k >= Math.max(0, placements.length - 65); k--) {
      const prev = placements[k];
      if (Math.hypot(x - prev.x, z - prev.z) < minTreeSpacing) return;
    }

    const ty = getTerrainY(x, z);
    const distSummit = Math.hypot((x - summitCx) / 1.15, z - summitCz);
    // Keep the immediate summit plateau rim clear so 360° sea of clouds is 100% unobstructed
    if (distSummit < 18.5 || ty > 33.4) return;

    let band: V74EcologicalBand = "foot-canopy";
    let species: V74MountainTreeSpecies = "ancient-pine";
    let scale = 1.0;

    if (ty >= 30.8 || distSummit < 24.5) {
      // Subalpine transition right below summit rim: low hardy wind-swept krummholz pines strictly below +38m deck
      band = "summit-krummholz";
      species = "subalpine-dwarf";
      scale = 0.72 + seedA * 0.34;
    } else if (ty >= 23.8) {
      // Upper subalpine sparse forest (trees thinning & mist clearing, 13.5m–19m)
      if (seedB > 0.62 && !forceNearCorridor) return;
      band = "subalpine-sparse";
      species = seedA < 0.58 ? "ancient-pine" : "ancient-cypress";
      scale = species === "ancient-pine" ? 0.78 + seedA * 0.24 : 0.8 + seedA * 0.22;
    } else if (ty >= 14.0) {
      // Mid-mountain cloud-weaving forest (16m–25m towering pines, alpine firs & broadleaf giants)
      band = "mid-mist-forest";
      if (seedA < 0.38) species = "alpine-fir";
      else if (seedA < 0.72) species = "ancient-pine";
      else if (seedA < 0.88) species = "ancient-cypress";
      else species = "ancient-broadleaf";
      scale = 0.88 + seedB * 0.42;
    } else {
      // Foot & eastern woodland canopy (14m–28m dense towering ancient forest)
      band = "foot-canopy";
      const inEastWoodland = x >= 38 && x <= 118 && z >= -18 && z <= 58;
      if (inEastWoodland) {
        if (seedA < 0.42) species = "ancient-broadleaf";
        else if (seedA < 0.74) species = "ancient-pine";
        else if (seedA < 0.9) species = "ancient-cypress";
        else species = "alpine-fir";
        scale = 0.82 + seedB * 0.42;
      } else {
        if (seedA < 0.42) species = "alpine-fir";
        else if (seedA < 0.74) species = "ancient-pine";
        else if (seedA < 0.9) species = "ancient-cypress";
        else species = "ancient-broadleaf";
        scale = 0.94 + seedB * 0.46;
      }
    }

    // Landmark elder giants flanking the R21 corridor in lower/mid mountain
    if (nearR21 && band !== "summit-krummholz" && band !== "subalpine-sparse" && seedB > 0.78) {
      scale = Math.min(1.44, scale * 1.12);
    }

    const heightMeters = Number((BASE_SPECIES_HEIGHT[species] * scale).toFixed(2));
    const trunkRadius = Number((BASE_SPECIES_TRUNK_RADIUS[species] * scale).toFixed(3));

    placements.push({
      id,
      x: Number(x.toFixed(2)),
      y: ty,
      z: Number(z.toFixed(2)),
      species,
      band,
      scale: Number(scale.toFixed(3)),
      heightMeters,
      trunkRadius,
      rotY: Number((hashSeed(Math.round(x * 11), Math.round(z * 13)) * Math.PI * 2).toFixed(3)),
      leanX: Number(((seedA - 0.5) * 0.06).toFixed(3)),
      leanZ: Number(((seedB - 0.5) * 0.06).toFixed(3)),
      tint: Number(hashSeed(Math.round(x * 7 + 5), Math.round(z * 7 + 19)).toFixed(3)),
      nearTrail: distToEdge < 6.5,
    });
  };

  // 1. Curated dense R21 ancient forest corridor framing every climb leg & switchback curve
  const r21CorridorPts: Array<[number, number]> = [
    [0.0, -84.0],
    [-6.0, -98.0],
    [18.0, -118.0],
    [-18.0, -138.0],
    [18.0, -158.0],
    [-18.0, -176.0],
    [14.0, -191.0],
    [-8.0, -205.0],
  ];
  for (let seg = 0; seg < r21CorridorPts.length - 1; seg++) {
    const a = r21CorridorPts[seg];
    const b = r21CorridorPts[seg + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const rx = -uz;
    const rz = ux;
    const samples = Math.max(4, Math.floor(len / 4.2));
    for (let s = 0; s <= samples; s++) {
      const t = s / samples;
      const cx = a[0] + dx * t;
      const cz = a[1] + dz * t;
      for (const side of [-1, 1] as const) {
        const sA = hashSeed(seg * 41 + s * 7 + (side > 0 ? 3 : 11), s * 19);
        const sB = hashSeed(s * 23 + side * 5, seg * 31 + 17);
        const latDist = 3.2 + sA * 4.4;
        const alongJitter = (sB - 0.5) * 2.4;
        const px = cx + rx * (side * latDist) + ux * alongJitter;
        const pz = cz + rz * (side * latDist) + uz * alongJitter;
        tryPlaceTree(`r21-cor-${seg}-${s}-${side > 0 ? "e" : "w"}`, px, pz, sA, sB, true);
      }
    }
  }

  // 2a. Dense multi-tier privacy groves between neighboring #28 solo cottages & wrapping cottage flanks/rears
  const privacyPairs: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 5],
    [4, 5],
    [4, 6],
    [6, 7],
    [6, 9],
    [7, 8],
    [8, 9],
  ];
  const privacyOffsets: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [-2.2, -1.6],
    [2.2, 1.6],
    [-1.8, 2.3],
    [1.8, -2.3],
    [-3.4, 0.4],
    [3.4, -0.4],
  ];
  for (let pIdx = 0; pIdx < privacyPairs.length; pIdx++) {
    const [aIdx, bIdx] = privacyPairs[pIdx];
    const seedA = V80_SOLO_COTTAGE_SEEDS[aIdx];
    const seedB = V80_SOLO_COTTAGE_SEEDS[bIdx];
    if (!seedA || !seedB) continue;
    const midX = (seedA.centerXZ[0] + seedB.centerXZ[0]) * 0.5;
    const midZ = (seedA.centerXZ[1] + seedB.centerXZ[1]) * 0.5;
    for (let oIdx = 0; oIdx < privacyOffsets.length; oIdx++) {
      const [ox, oz] = privacyOffsets[oIdx];
      const sA = hashSeed(pIdx * 13 + oIdx * 7, oIdx * 19 + 5);
      const sB = hashSeed(pIdx * 23 + oIdx * 11, oIdx * 29 + 13);
      tryPlaceTree(
        `cottage-privacy-${pIdx}-${oIdx}`,
        midX + ox + (sA - 0.5) * 1.0,
        midZ + oz + (sB - 0.5) * 1.0,
        sA,
        sB,
        false,
        2.7,
      );
    }
  }
  // Dedicated rear/side privacy halo around each of the 10 solo cottages (front entrance stays clear)
  const localHaloAngles = [-2.65, -2.15, -1.55, 1.55, 2.15, 2.65, Math.PI];
  for (let cIdx = 0; cIdx < V80_SOLO_COTTAGE_SEEDS.length; cIdx++) {
    const cot = V80_SOLO_COTTAGE_SEEDS[cIdx];
    const cotRad = (cot.rotYDeg * Math.PI) / 180;
    for (let hIdx = 0; hIdx < localHaloAngles.length; hIdx++) {
      const sA = hashSeed(cIdx * 31 + hIdx, hIdx * 17 + 7);
      const sB = hashSeed(cIdx * 43 + hIdx, hIdx * 29 + 11);
      const ang = cotRad + localHaloAngles[hIdx] + (sA - 0.5) * 0.24;
      const dist = 5.1 + sB * 2.2;
      const px = cot.centerXZ[0] + Math.sin(ang) * dist;
      const pz = cot.centerXZ[1] + Math.cos(ang) * dist;
      tryPlaceTree(`cottage-halo-${cot.code}-${hIdx}`, px, pz, sA, sB, false, 2.65);
    }
  }

  // 2b. Curated Eastern Woodland Forest glades framing the 10 scattered #28 solo cottages & footpaths
  for (let ex = 38.5; ex <= 116.5; ex += 4.35) {
    for (let ez = -15.5; ez <= 55.5; ez += 4.35) {
      const jx = (hashSeed(Math.round(ex * 3), Math.round(ez * 5)) - 0.5) * 2.8;
      const jz = (hashSeed(Math.round(ez * 7), Math.round(ex * 3 + 11)) - 0.5) * 2.8;
      const rx = ex + jx;
      const rz = ez + jz;
      const sA = hashSeed(Math.round(ex * 11 + 3), Math.round(ez * 13 + 9));
      const sB = hashSeed(Math.round(ex * 17 + 19), Math.round(ez * 19 + 37));
      tryPlaceTree(`east-wood-${Math.round(ex)}-${Math.round(ez)}`, rx, rz, sA, sB, false, 2.85);
    }
  }

  // 3. Broader mountain slope towering forest grid covering rear mountain ridges & outer temple flanks
  for (let gx = -124; gx <= 124; gx += 7.2) {
    for (let gz = -248; gz <= 104; gz += 7.2) {
      const jx = (hashSeed(gx, gz) - 0.5) * 4.6;
      const jz = (hashSeed(gz + 17, gx + 29) - 0.5) * 4.6;
      const rx = gx + jx;
      const rz = gz + jz;
      const sA = hashSeed(gx + 3, gz + 9);
      const sB = hashSeed(gx + 19, gz + 37);
      // Thin naturally in far outer valleys so cloud sea peeks through dramatically
      const distFromAxis = Math.hypot(rx * 0.72, Math.max(0, -110 - rz));
      if (distFromAxis > 120 && sA > 0.55) continue;
      tryPlaceTree(`mtn-grid-${gx}-${gz}`, rx, rz, sA, sB, false);
    }
  }

  return placements;
}

export type V74MillenniaSpecies = "ginkgo" | "pine" | "cypress";

export type V74MillenniaTreePlacement = {
  id: string;
  label: string;
  species: V74MillenniaSpecies;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  trunkRadius: number;
};

/**
 * 12 株全寺标志性「千年古树」（千年古银杏、千年古松、千年古柏）：
 * 分布于山门御道外缘、主院东西古刹台边、藏经阁上院、灵云塔坡、通天云径山腰及静修院林苑之间，避让所有门洞与阶梯。
 */
export function getV74MillenniaTreePlacements(
  getTerrainY: (x: number, z: number) => number,
): V74MillenniaTreePlacement[] {
  const seeds: ReadonlyArray<{
    id: string;
    label: string;
    species: V74MillenniaSpecies;
    x: number;
    z: number;
    scale: number;
    rotY: number;
    trunkRadius: number;
  }> = [
    { id: "millennia-pine-gate-w", label: "南麓千年迎客古松", species: "pine", x: -16.8, z: 62.5, scale: 1.02, rotY: 0.45, trunkRadius: 0.76 },
    { id: "millennia-ginkgo-gate-e", label: "山门东隅千年银杏", species: "ginkgo", x: 17.6, z: 54.0, scale: 0.98, rotY: 1.12, trunkRadius: 0.82 },
    { id: "millennia-cypress-w", label: "祖师殿侧千年古柏", species: "cypress", x: -24.2, z: 10.5, scale: 1.04, rotY: 2.05, trunkRadius: 0.78 },
    { id: "millennia-ginkgo-e", label: "伽蓝殿外千年银杏", species: "ginkgo", x: 24.4, z: 6.5, scale: 1.04, rotY: 3.4, trunkRadius: 0.84 },
    { id: "millennia-ginkgo-dharma-w", label: "北上院西千年菩提银杏", species: "ginkgo", x: -22.5, z: -42.5, scale: 1.06, rotY: 0.78, trunkRadius: 0.86 },
    { id: "millennia-cypress-dharma-e", label: "戒堂东隅千年古柏", species: "cypress", x: 23.8, z: -45.0, scale: 1.02, rotY: 2.65, trunkRadius: 0.78 },
    { id: "millennia-pine-pagoda-w", label: "灵云塔西岭千年苍松", species: "pine", x: -17.5, z: -74.0, scale: 1.12, rotY: 1.85, trunkRadius: 0.82 },
    { id: "millennia-cypress-pagoda-e", label: "灵云塔东坪千年柏皇", species: "cypress", x: 16.5, z: -76.5, scale: 1.08, rotY: 4.15, trunkRadius: 0.8 },
    { id: "millennia-pine-r21-mid", label: "通天云径半山千年盘龙松", species: "pine", x: -12.5, z: -126.0, scale: 1.18, rotY: 0.92, trunkRadius: 0.88 },
    { id: "millennia-cypress-r21-upper", label: "云海前坡千年望海古柏", species: "cypress", x: 13.5, z: -152.0, scale: 1.14, rotY: 3.7, trunkRadius: 0.84 },
    { id: "millennia-ginkgo-28-w", label: "静修院北苑千年银杏", species: "ginkgo", x: 37.5, z: -3.5, scale: 1.0, rotY: 2.2, trunkRadius: 0.82 },
    { id: "millennia-pine-28-east", label: "林间精舍东岭千年古松", species: "pine", x: 76.5, z: 14.0, scale: 1.1, rotY: 5.05, trunkRadius: 0.84 },
  ];

  return seeds.map((s) => ({
    ...s,
    y: getTerrainY(s.x, s.z),
  }));
}

/**
 * 导出靠近可行走山道、林舍幽径与千年古树的树干圆柱碰撞代理（防止角色穿树干而过，同时保持步道净宽畅通）
 */
export function buildV74ForestCollisionProxies(
  getTerrainY: (x: number, z: number) => number,
): CollisionProxy[] {
  const placements = getV74MountainForestPlacements(getTerrainY);
  const millennia = getV74MillenniaTreePlacements(getTerrainY);
  const proxies: CollisionProxy[] = [];
  for (const t of placements) {
    if (!t.nearTrail) continue;
    proxies.push({
      id: `tree-col-${t.id}`,
      label: "山林古木树干",
      kind: "cylinder",
      category: "obstacle",
      center: [t.x, t.z],
      radius: Number(Math.max(0.24, Math.min(0.62, t.trunkRadius)).toFixed(3)),
      minY: Number((t.y - 0.4).toFixed(3)),
      maxY: Number((t.y + 4.2).toFixed(3)),
      isTestProxy: false,
    });
  }
  for (const m of millennia) {
    proxies.push({
      id: `tree-col-${m.id}`,
      label: m.label,
      kind: "cylinder",
      category: "obstacle",
      center: [m.x, m.z],
      radius: m.trunkRadius,
      minY: Number((m.y - 0.5).toFixed(3)),
      maxY: Number((m.y + 5.2).toFixed(3)),
      isTestProxy: false,
    });
  }
  return proxies;
}

export type BuiltV74MountainForest = {
  treeCount: number;
  maxTreeHeightMeters: number;
  minTallTreeHeightMeters: number;
  tallTreeCount: number;
  lodHandles: V74TreeLodSpeciesHandle[];
};

export type V74MountainForestTextures = {
  pineNeedle: THREE.CanvasTexture;
  firSprig: THREE.CanvasTexture;
  cypressFan: THREE.CanvasTexture;
  broadleaf: THREE.CanvasTexture;
  shrubFern: THREE.CanvasTexture;
};

export type V74MountainForestGeos = {
  mountainPine: V74TreeLodTierGeos;
  alpineFir: V74TreeLodTierGeos;
  mountainCypress: V74TreeLodTierGeos;
  ancientBroadleaf: V74TreeLodTierGeos;
  dwarfPine: V74TreeLodTierGeos;
  understoryShrub: V74TreeLodTierGeos;
};

/**
 * 构建 3 级距离 LOD + Alpha 镂空针叶/鳞叶/阔叶枝条的参天古木群落（苍松/云杉/古柏/古樟古榕/高山矮松 + 林下蕨类灌木）
 */
export function populateV74MountainForest(
  targetGroup: THREE.Group,
  materials: V74MaterialPool,
  getTerrainY: (x: number, z: number) => number,
  castShadow: boolean,
  disposables: THREE.BufferGeometry[],
  ownedMaterials: THREE.Material[],
  textures: V74MountainForestTextures,
  lodGeos: V74MountainForestGeos,
): BuiltV74MountainForest {
  const placements = getV74MountainForestPlacements(getTerrainY);

  const barkAncientMat = new THREE.MeshStandardMaterial({
    color: 0x524032,
    map: materials.base.cypressBark.map,
    normalMap: materials.base.cypressBark.normalMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  injectV74SnowOnBeforeCompile(barkAncientMat, {
    tag: "bark-ancient",
    normalMin: 0.42,
    normalMax: 0.88,
    maxCover: 0.68,
  });

  const makeFoliagePair = (
    tex: THREE.CanvasTexture,
    roughness: number,
    windAmp: number,
    tag: string,
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness,
      metalness: 0.02,
    });
    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    });
    injectV74SnowOnBeforeCompile(mat, {
      tag,
      isFoliage: true,
      windAmp,
      normalMin: 0.25,
      normalMax: 0.78,
      maxCover: 0.92,
    });
    injectWindSwayOnBeforeCompile(depthMat, windAmp, `${tag}-depth`);
    ownedMaterials.push(mat, depthMat);
    return { mat, depthMat };
  };

  ownedMaterials.push(barkAncientMat);
  const pinePair = makeFoliagePair(textures.pineNeedle, 0.88, 0.16, "mtn-pine");
  const firPair = makeFoliagePair(textures.firSprig, 0.86, 0.16, "mtn-fir");
  const cyPair = makeFoliagePair(textures.cypressFan, 0.85, 0.14, "mtn-cypress");
  const broadleafPair = makeFoliagePair(textures.broadleaf, 0.82, 0.2, "mtn-broadleaf");
  const shrubPair = makeFoliagePair(textures.shrubFern, 0.9, 0.26, "mtn-shrub");

  const bySpecies: Record<V74MountainTreeSpecies, V74MountainTreePlacement[]> = {
    "ancient-pine": [],
    "alpine-fir": [],
    "ancient-cypress": [],
    "ancient-broadleaf": [],
    "subalpine-dwarf": [],
  };
  for (const p of placements) {
    bySpecies[p.species].push(p);
  }

  const lodHandles: V74TreeLodSpeciesHandle[] = [];

  const mountSpecies = (
    items: V74MountainTreePlacement[],
    geos: V74TreeLodTierGeos,
    pair: { mat: THREE.Material; depthMat: THREE.Material },
    namePrefix: string,
    colorFn: (tint: number, target: THREE.Color) => void,
    seasonKind: V74TreeSeasonKind = "evergreen",
  ) => {
    if (items.length === 0) return;
    const specs = items.map((it) => ({
      x: it.x,
      y: it.y - 0.16,
      z: it.z,
      rotX: it.leanX,
      rotY: it.rotY,
      rotZ: it.leanZ,
      scaleX: it.scale,
      scaleY: it.scale,
      scaleZ: it.scale,
      tint: it.tint,
    }));
    const handle = createV74TreeLodSpecies(
      specs,
      geos,
      barkAncientMat,
      pair.mat,
      pair.depthMat,
      (sp, target) => colorFn(sp.tint, target),
      namePrefix,
      castShadow,
      disposables,
      seasonKind,
    );
    targetGroup.add(handle.group);
    lodHandles.push(handle);
  };

  mountSpecies(
    bySpecies["ancient-pine"],
    lodGeos.mountainPine,
    pinePair,
    "v74-mtn-ancient-pine",
    (t, c) => c.setRGB(0.24 + t * 0.1, 0.38 + t * 0.12, 0.21 + t * 0.06),
  );
  mountSpecies(
    bySpecies["alpine-fir"],
    lodGeos.alpineFir,
    firPair,
    "v74-mtn-alpine-fir",
    (t, c) => c.setRGB(0.2 + t * 0.08, 0.36 + t * 0.12, 0.23 + t * 0.07),
  );
  mountSpecies(
    bySpecies["ancient-cypress"],
    lodGeos.mountainCypress,
    cyPair,
    "v74-mtn-ancient-cypress",
    (t, c) => c.setRGB(0.24 + t * 0.08, 0.4 + t * 0.1, 0.26 + t * 0.07),
  );
  mountSpecies(
    bySpecies["ancient-broadleaf"],
    lodGeos.ancientBroadleaf,
    broadleafPair,
    "v74-mtn-ancient-broadleaf",
    (t, c) => c.setRGB(0.24 + t * 0.11, 0.45 + t * 0.12, 0.2 + t * 0.06),
    "deciduous",
  );
  mountSpecies(
    bySpecies["subalpine-dwarf"],
    lodGeos.dwarfPine,
    pinePair,
    "v74-mtn-subalpine-krummholz",
    (t, c) => c.setRGB(0.28 + t * 0.09, 0.42 + t * 0.1, 0.24 + t * 0.06),
  );

  // Understory forest ferns/shrubs flanking R21 & scattered eastern woodland cottages (never encroaching on paths/steps)
  const shrubPlacements = placements.filter(
    (p) =>
      (p.nearTrail || (p.x >= 38 && p.x <= 116 && p.z >= -16 && p.z <= 56)) &&
      (p.band === "foot-canopy" || p.band === "mid-mist-forest"),
  );
  if (shrubPlacements.length > 0) {
    const shrubSpecs: Array<{
      x: number;
      y: number;
      z: number;
      rotX: number;
      rotY: number;
      rotZ: number;
      scaleX: number;
      scaleY: number;
      scaleZ: number;
      tint: number;
    }> = [];
    for (const p of shrubPlacements) {
      const clusterCount =
        p.id.startsWith("cottage-privacy-") || p.id.startsWith("cottage-halo-") ? 3 : 2;
      for (let cluster = 0; cluster < clusterCount; cluster++) {
        const ang = p.rotY + cluster * 2.1;
        const ox = Math.cos(ang) * (1.15 + cluster * 0.75);
        const oz = Math.sin(ang) * (1.15 + cluster * 0.75);
        const sx = p.x + ox;
        const sz = p.z + oz;
        const { distToEdge } = minDistanceToTrailNetworkXZ(sx, sz);
        const clearOfCottages = isPointClearOfMeditationCottagesAndPaths(sx, sz, 1.4, 1.0);
        const useOffset = distToEdge >= 0.75 && clearOfCottages;
        const fx = useOffset ? sx : p.x;
        const fz = useOffset ? sz : p.z;
        const fy = useOffset ? getTerrainY(fx, fz) - 0.06 : p.y - 0.06;
        const sc = (0.85 + p.tint * 0.55) * (cluster === 0 ? 1 : 0.82);
        shrubSpecs.push({
          x: fx,
          y: fy,
          z: fz,
          rotX: 0,
          rotY: p.rotY * 1.7 + cluster * 1.3,
          rotZ: 0,
          scaleX: sc,
          scaleY: sc,
          scaleZ: sc,
          tint: p.tint,
        });
      }
    }
    const shrubHandle = createV74TreeLodSpecies(
      shrubSpecs,
      lodGeos.understoryShrub,
      barkAncientMat,
      shrubPair.mat,
      shrubPair.depthMat,
      (sp, c) => c.setRGB(0.28 + sp.tint * 0.1, 0.46 + sp.tint * 0.12, 0.22 + sp.tint * 0.07),
      "v74-mtn-understory-shrubs",
      false,
      disposables,
      "shrub",
    );
    targetGroup.add(shrubHandle.group);
    lodHandles.push(shrubHandle);
  }

  let maxH = 0;
  let minTall = Infinity;
  let tallCount = 0;
  for (const p of placements) {
    if (p.heightMeters > maxH) maxH = p.heightMeters;
    if (p.species !== "subalpine-dwarf") {
      tallCount += 1;
      if (p.heightMeters < minTall) minTall = p.heightMeters;
    }
  }

  return {
    treeCount: placements.length,
    maxTreeHeightMeters: Number(maxH.toFixed(2)),
    minTallTreeHeightMeters: tallCount > 0 ? Number(minTall.toFixed(2)) : 0,
    tallTreeCount: tallCount,
    lodHandles,
  };
}

/**
 * 挂载 12 株标志性「千年古树」（千年古银杏、千年古松、千年古柏）并接入四季落叶/常绿与雪霜系统
 */
export function populateV74MillenniaTrees(
  targetGroup: THREE.Group,
  materials: V74MaterialPool,
  getTerrainY: (x: number, z: number) => number,
  castShadow: boolean,
  disposables: THREE.BufferGeometry[],
  ownedMaterials: THREE.Material[],
  ginkgoBarkMat: THREE.Material,
  pairs: {
    pinePair: { mat: THREE.Material; depthMat: THREE.Material };
    cypressPair: { mat: THREE.Material; depthMat: THREE.Material };
    ginkgoPair: { mat: THREE.Material; depthMat: THREE.Material };
  },
  geos: {
    millenniaGinkgo: V74TreeLodTierGeos;
    millenniaPine: V74TreeLodTierGeos;
    millenniaCypress: V74TreeLodTierGeos;
  },
): { treeCount: number; lodHandles: V74TreeLodSpeciesHandle[] } {
  const placements = getV74MillenniaTreePlacements(getTerrainY);
  const barkElderMat = new THREE.MeshStandardMaterial({
    color: 0x4b3a2c,
    map: materials.base.cypressBark.map,
    normalMap: materials.base.cypressBark.normalMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  injectV74SnowOnBeforeCompile(barkElderMat, {
    tag: "bark-millennia",
    normalMin: 0.4,
    normalMax: 0.88,
    maxCover: 0.7,
  });
  ownedMaterials.push(barkElderMat);

  const ginkgoItems = placements.filter((m) => m.species === "ginkgo");
  const pineItems = placements.filter((m) => m.species === "pine");
  const cypressItems = placements.filter((m) => m.species === "cypress");

  const lodHandles: V74TreeLodSpeciesHandle[] = [];
  const toSpecs = (arr: V74MillenniaTreePlacement[]) =>
    arr.map((it) => ({
      x: it.x,
      y: it.y - 0.14,
      z: it.z,
      rotX: 0,
      rotY: it.rotY,
      rotZ: 0,
      scaleX: it.scale,
      scaleY: it.scale,
      scaleZ: it.scale,
      tint: hashSeed(Math.round(it.x * 7), Math.round(it.z * 11)),
    }));

  if (ginkgoItems.length > 0) {
    const h = createV74TreeLodSpecies(
      toSpecs(ginkgoItems),
      geos.millenniaGinkgo,
      ginkgoBarkMat,
      pairs.ginkgoPair.mat,
      pairs.ginkgoPair.depthMat,
      (sp, col) => col.setRGB(0.68 + sp.tint * 0.18, 0.66 + sp.tint * 0.14, 0.22 + sp.tint * 0.08),
      "v74-millennia-ginkgo",
      castShadow,
      disposables,
      "deciduous",
    );
    targetGroup.add(h.group);
    lodHandles.push(h);
  }
  if (pineItems.length > 0) {
    const h = createV74TreeLodSpecies(
      toSpecs(pineItems),
      geos.millenniaPine,
      barkElderMat,
      pairs.pinePair.mat,
      pairs.pinePair.depthMat,
      (sp, col) => col.setRGB(0.22 + sp.tint * 0.08, 0.37 + sp.tint * 0.1, 0.2 + sp.tint * 0.05),
      "v74-millennia-pine",
      castShadow,
      disposables,
      "evergreen",
    );
    targetGroup.add(h.group);
    lodHandles.push(h);
  }
  if (cypressItems.length > 0) {
    const h = createV74TreeLodSpecies(
      toSpecs(cypressItems),
      geos.millenniaCypress,
      barkElderMat,
      pairs.cypressPair.mat,
      pairs.cypressPair.depthMat,
      (sp, col) => col.setRGB(0.21 + sp.tint * 0.08, 0.36 + sp.tint * 0.09, 0.24 + sp.tint * 0.06),
      "v74-millennia-cypress",
      castShadow,
      disposables,
      "evergreen",
    );
    targetGroup.add(h.group);
    lodHandles.push(h);
  }

  return { treeCount: placements.length, lodHandles };
}


