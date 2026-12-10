import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  V74_BUILDINGS,
  V74_CLOUD_PLATFORM,
  V74_LOTUS_POND,
  V74_R21_PAVILION_SPUR,
  V74_ROADS,
} from "@/v74Temple/v74BaselineData";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import {
  populateV74MillenniaTrees,
  populateV74MountainForest,
} from "@/v74Temple/v74ForestBuilder";
import { sampleV74SteppedCorridorY } from "@/v74Temple/v74StairBuilder";
import {
  buildAllTreeLodGeometries,
  createV74FoliageTextureSet,
  createV74TreeLodSpecies,
  injectWindSwayOnBeforeCompile,
  type V74TreeLodSpeciesHandle,
  type V74TreeSeasonKind,
} from "@/v74Temple/v74TreePrototypes";
import { injectV74SnowOnBeforeCompile } from "@/v74Temple/v74SnowShader";
import {
  V80_SOLO_COTTAGE_SEEDS,
  getV80EasternWoodlandTerrainY,
  isPointClearOfMeditationCottagesAndPaths,
} from "@/v80Meditation/v80MeditationCompound";

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hashSeed(i: number, j: number): number {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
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

/**
 * 连续山地与台地地形高程函数（沿 SL-04、R21 九十二级通天云径、R19、R20 及 R01 自动切削平滑路堑，
 * 保证道路及石阶表面永远清晰高于路基而不被山体吞没，同时保留外围山脊自然起伏）。
 */
export function getV74TerrainY(x: number, z: number): number {
  let baseY = 0.0;

  // 1. South approach drop Z > 74 -> -1.68 at Z=88
  if (z > 74.0) {
    const dropA = smoothstep(74.0, 82.0, z) * 1.2;
    const dropB = smoothstep(82.0, 89.0, z) * 0.48;
    baseY = -(dropA + dropB);
  }

  // 2. East lotus garden depression & waterside deck
  if (x >= 17.5 && x <= 25.4 && z >= -33.4 && z <= -25.6) {
    const pondMask =
      (1 - smoothstep(2.4, 3.6, Math.abs(x - 21.5))) *
      (1 - smoothstep(2.4, 3.6, Math.abs(z + 29.5)));
    baseY = Math.min(baseY, -0.46 * pondMask);
  } else if (x >= 24.8 && x <= 34.5 && z >= -34.5 && z <= -24.5) {
    const deckMask =
      smoothstep(24.4, 25.8, x) *
      (1 - smoothstep(3.6, 5.2, Math.abs(z + 29.5)));
    baseY = Math.max(baseY, 0.56 * deckMask);
  }

  // 3. Upper Dharma Terrace (Z07): Y = +1.20m for Z in [-55.8, -37.0]
  if (z < -33.0 && z >= -57.5) {
    const riseNorth = smoothstep(-33.2, -37.2, z);
    const eastSlope = x > 21.0 ? smoothstep(21.0, 29.0, x) : 0;
    const westRidge = x < -26.0 ? smoothstep(-26.0, -35.0, x) * 1.6 : 0;
    baseY = Math.max(baseY, 1.18 * riseNorth * (1 - 0.35 * eastSlope) + westRidge);
  }

  // 4. Rear Gate & SL-04 plateau: Z in [-68.5, -55.5] climbs 1.20 -> 4.20m
  if (z < -55.0 && z >= -68.5) {
    const tSL = smoothstep(-55.0, -68.0, z);
    baseY = 1.18 + tSL * 3.0;
  }

  // 5. Pagoda plateau & Rear Pavilions: Z in [-85.5, -68.0]
  if (z < -68.0 && z >= -86.0) {
    baseY = 4.18;
    const wMask = smoothstep(-10.0, -21.0, x) * smoothstep(-73.0, -83.0, z);
    const eMask = smoothstep(10.0, 19.0, x) * smoothstep(-73.0, -81.0, z);
    baseY += wMask * 1.8 + eMask * 1.2;
  }

  // 6. Towering Cloud Switchback Ridge & Independent +38.00m Summit Peak (Z < -84.5)
  if (z < -84.5) {
    // Broad climbing spur centering near X=0 at foot (-84.5) and shifting to X=-8 at summit (-214)
    const ridgeBiasX = THREE.MathUtils.lerp(0.0, -8.0, smoothstep(-85.0, -206.0, z));
    const ridgeDist = Math.abs(x - ridgeBiasX);
    const spineMask = 1 - smoothstep(19.5, 42.0, ridgeDist);

    const tCloud = smoothstep(-84.5, -205.0, z);
    const spineY = 4.18 + tCloud * 32.92; // rises smoothly 4.18 -> 37.10m beneath R21 & summit
    const valleySlopeY =
      4.18 +
      smoothstep(-84.5, -138.0, z) * 7.6 +
      Math.sin(x * 0.055 + z * 0.045) * 1.65;
    baseY = THREE.MathUtils.lerp(valleySlopeY, spineY, spineMask);

    if (x < -14 && z > -94) {
      const wPad = smoothstep(-14, -20, x) * (1 - smoothstep(-89, -94, z));
      baseY = THREE.MathUtils.lerp(baseY, 5.96, wPad);
    }

    // Independent sculpted +38.00m peak pedestal centered at [-8.0, -214.0] dropping steeply into surrounding abyss
    if (z <= -194.0) {
      const dPlat = Math.hypot((x + 8.0) / 14.5, (z + 214.0) / 11.5);
      const platMask = 1 - smoothstep(0.86, 1.85, dPlat);
      const abyssY =
        9.2 +
        Math.sin(x * 0.055) * Math.cos(z * 0.05) * 2.4 +
        (1 - smoothstep(-194, -238, z)) * 5.2;
      baseY = THREE.MathUtils.lerp(Math.min(baseY, abyssY), 37.1, platMask);
    }
  }

  // 7. Outer mountain flank framing (strictly capped <= 19.2m so surrounding ridges sit ~19m below +38m Cloud Summit)
  const outX = Math.max(0, Math.abs(x) - 38.0);
  const outZSouth = Math.max(0, z - 91.0);
  const outZNorth = Math.max(0, -225.0 - z);
  const outerDist = Math.hypot(outX, outZSouth + outZNorth);

  if (outerDist > 0.1) {
    const ridgeWave =
      Math.sin(x * 0.046 + 0.4) * Math.cos(z * 0.04 - 0.3) * 3.1 +
      Math.sin(x * 0.1 - z * 0.08) * 1.3;
    const flankBoost = smoothstep(0.5, 52.0, outerDist) * 8.4;
    if (z > 82 && Math.abs(x) < 28) {
      baseY -= smoothstep(82, 120, z) * 1.8;
    } else {
      const outerCapMask = smoothstep(4.0, 28.0, outerDist);
      const added = baseY + flankBoost + smoothstep(2.0, 22.0, outerDist) * ridgeWave;
      const horizonRoll = 12.6 + ridgeWave * 1.05;
      baseY = THREE.MathUtils.lerp(added, Math.min(18.8, horizonRoll), outerCapMask * 0.78);
    }
  }

  // Enforce strict horizon height ceiling <= 19.4m anywhere outside immediate +38m summit peak & R21 mountain spur
  const distSummitPeak = Math.hypot(x + 8.0, z + 214.0);
  const nearSummitZone =
    distSummitPeak < 34.0 || (z < -85.0 && z >= -207.0 && Math.abs(x) < 24.5);
  if (!nearSummitZone && baseY > 19.2) {
    baseY = 19.2 - (baseY - 19.2) * 0.14;
  }

  // 8. Mountain road corridor grading via V74_ROAD_STAIR_MASTER SSOT (-0.26m below treads/landings/ramps)
  const cor = sampleV74SteppedCorridorY(x, z);
  if (cor) {
    const subgradeHalfW = cor.halfWidth + 1.45;
    const shoulderEdge = cor.dist - subgradeHalfW;
    const w = 1 - smoothstep(0.0, 2.0, shoulderEdge);
    if (w > 0.001) {
      baseY = THREE.MathUtils.lerp(baseY, cor.targetY - 0.26, w);
    }
  }

  // 8b. East Meditation Complex & scattered eastern woodland cottages (X in [35..118], Z in [-18..58])
  if (x >= 35.0 && x <= 118.0 && z >= -18.0 && z <= 58.0) {
    baseY = getV80EasternWoodlandTerrainY(x, z, baseY);
    if (x >= 34.5 && x <= 40.0 && z >= 9.5 && z <= 14.5) {
      const rampT = smoothstep(37.6, 39.8, x);
      const corrMask = 1 - smoothstep(1.2, 2.4, Math.abs(z - 12.0));
      baseY = THREE.MathUtils.lerp(baseY, rampT * 0.44, corrMask);
    }
  }

  return Number(baseY.toFixed(3));
}

function isPointClearOfArchitectureAndRoads(
  x: number,
  z: number,
  buildingMargin = 2.2,
  roadMargin = 1.65,
): boolean {
  for (const b of V74_BUILDINGS) {
    const bx0 = b.worldBox3.min[0] - buildingMargin;
    const bx1 = b.worldBox3.max[0] + buildingMargin;
    const bz0 = b.worldBox3.min[2] - buildingMargin;
    const bz1 = b.worldBox3.max[2] + buildingMargin;
    if (x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1) {
      return false;
    }
  }

  if (
    x >= V74_CLOUD_PLATFORM.bounds.minX - buildingMargin &&
    x <= V74_CLOUD_PLATFORM.bounds.maxX + buildingMargin &&
    z >= V74_CLOUD_PLATFORM.bounds.minZ - buildingMargin &&
    z <= V74_CLOUD_PLATFORM.bounds.maxZ + buildingMargin
  ) {
    return false;
  }
  if (
    x >= V74_LOTUS_POND.bounds.minX - 1.4 &&
    x <= V74_LOTUS_POND.bounds.maxX + 1.4 &&
    z >= V74_LOTUS_POND.bounds.minZ - 1.4 &&
    z <= V74_LOTUS_POND.bounds.maxZ + 1.4
  ) {
    return false;
  }
  // Keep #28 静修院 main compound, scattered cottages, and woodland footpaths clear of bamboo/rocks
  if (!isPointClearOfMeditationCottagesAndPaths(x, z, 2.0, 1.3)) {
    return false;
  }

  for (const r of V74_ROADS) {
    const clearHalf = r.width * 0.5 + roadMargin;
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const a = r.waypoints[i];
      const b = r.waypoints[i + 1];
      if (distToSegmentXZ(x, z, a[0], a[2], b[0], b[2]) < clearHalf) {
        return false;
      }
    }
  }
  for (let i = 0; i < V74_R21_PAVILION_SPUR.waypoints.length - 1; i++) {
    const a = V74_R21_PAVILION_SPUR.waypoints[i];
    const b = V74_R21_PAVILION_SPUR.waypoints[i + 1];
    if (
      distToSegmentXZ(x, z, a[0], a[2], b[0], b[2]) <
      V74_R21_PAVILION_SPUR.width * 0.5 + roadMargin
    ) {
      return false;
    }
  }

  return true;
}

function mergeWithNormalsAndUV(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
  if (!m) {
    throw new Error("mergeWithNormalsAndUV failed");
  }
  return m;
}

export type BuiltV74Terrain = {
  group: THREE.Group;
  walkableMeshes: THREE.Object3D[];
  cloudSeaMeshes: THREE.Mesh[];
  updateCloudShaderTime: (elapsedSec: number, dense: boolean, tintHex: number) => void;
  updateTreeLod: (camera: THREE.Camera, lodEnabled: boolean) => boolean;
  setTreeWarmupMode: (active: boolean) => void;
  setSeasonState: (season: "spring" | "summer" | "autumn" | "winter", snowCover: number, nightFactor?: number) => void;
  treeLodBucketCount: number;
  treeCount: number;
  tallTreeCount: number;
  maxTreeHeightMeters: number;
  bambooCount: number;
  rockCount: number;
  dispose: () => void;
};

/**
 * 构建 V7.4 全寺连续山地地形、分级台地护坡、东北放生莲池、
 * 多树种生态松柏银杏、多层翠竹、天然山石群及动态着色器低空云海
 */
export function buildV74TerrainAndNature(
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltV74Terrain {
  const group = new THREE.Group();
  group.name = "v74-terrain-and-mountain-nature";
  const disposables: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const walkableMeshes: THREE.Object3D[] = [];
  const cloudSeaMeshes: THREE.Mesh[] = [];

  // 1. High-resolution subdivided continuous mountain heightfield mesh spanning expanded peak & 360° valleys
  const segX = 200;
  const segZ = 240;
  const spanX = 440;
  const spanZ = 520;
  const centerX = 0;
  const centerZ = -90; // covers Z in [-350, +170], X in [-220, +220]

  const terrainGeo = new THREE.PlaneGeometry(spanX, spanZ, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(centerX, 0, centerZ);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const uvAttr = terrainGeo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    let vy = getV74TerrainY(vx, vz);

    // Depress terrain safely below paved courtyard pads, terraces & stepped gates
    const inCoreCourtyard = Math.abs(vx) < 35.5 && vz > -56.5 && vz < 74.5;
    if (inCoreCourtyard) {
      vy -= 0.085;
    } else if (vz <= -56.5 && vz >= -224.0 && Math.abs(vx) < 36) {
      vy -= 0.08;
    }
    if (Math.abs(vx) <= 5.0 && vz >= -61.8 && vz <= -57.2) {
      vy = Math.min(vy, 1.72);
    }
    if (Math.abs(vx) <= 11.5 && vz >= -84.5 && vz <= -67.5) {
      vy = Math.min(vy, 4.02);
    }
    if (vx >= -29.2 && vx <= -18.8 && vz >= -91.2 && vz <= -80.8) {
      vy = Math.min(vy, 5.76);
    }
    if (vx >= 16.8 && vx <= 27.2 && vz >= -87.2 && vz <= -76.8) {
      vy = Math.min(vy, 5.16);
    }
    // Keep terrain cleanly below +38.00m expanded summit platform slab
    if (vx >= -21.0 && vx <= 5.0 && vz >= -224.0 && vz <= -204.0) {
      vy = Math.min(vy, 37.05);
    }
    // Keep terrain cleanly below #28 静修院 plinth (Y=+0.60m), R23 approach, scattered cottage plinths & footpaths
    if (vx >= 39.0 && vx <= 73.2 && vz >= -9.2 && vz <= 21.2) {
      vy = Math.min(vy, 0.44);
    } else if (vx >= 34.4 && vx <= 39.8 && vz >= 10.0 && vz <= 14.0) {
      vy = Math.min(vy, -0.06);
    } else if (
      vx >= 39.0 &&
      vx <= 108.0 &&
      vz >= -14.0 &&
      vz <= 53.0 &&
      !isPointClearOfMeditationCottagesAndPaths(vx, vz, -0.25, -0.25)
    ) {
      vy -= 0.14;
    }
    // Keep terrain cleanly below R01 south steps (Z in [73.5..90], |X| <= 4.6)
    if (Math.abs(vx) <= 4.8 && vz >= 73.5 && vz <= 90.5) {
      vy -= 0.18;
    }

    posAttr.setY(i, vy);
    uvAttr.setXY(i, vx * 0.12, vz * 0.12);

    const mossMix = clamp01(1 - vy / 22.0);
    const alpineRock = clamp01((vy - 24.0) / 14.0);
    const distEdge = Math.max(0, Math.abs(vx) - 34) / 40;
    const microVar = (hashSeed(Math.round(vx * 2), Math.round(vz * 2)) - 0.5) * 0.08;
    const r = 0.53 + (1 - mossMix) * 0.17 + alpineRock * 0.06 - distEdge * 0.05 + microVar;
    const g = 0.61 + mossMix * 0.09 - alpineRock * 0.05 - distEdge * 0.04 + microVar * 0.7;
    const b = 0.45 + (1 - mossMix) * 0.18 + alpineRock * 0.08 + microVar * 0.4;
    colors[i * 3] = clamp01(r);
    colors[i * 3 + 1] = clamp01(g);
    colors[i * 3 + 2] = clamp01(b);
  }
  terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrainGeo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvAttr.array), 2));
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);

  const terrainMesh = new THREE.Mesh(terrainGeo, materials.mountainForestGround);
  terrainMesh.name = "v74-mountain-terrain-heightfield";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  terrainMesh.userData.heightfieldGrid = {
    minX: centerX - spanX * 0.5,
    maxX: centerX + spanX * 0.5,
    minZ: centerZ - spanZ * 0.5,
    maxZ: centerZ + spanZ * 0.5,
    segX,
    segZ,
    geometry: terrainGeo,
  };
  group.add(terrainMesh);
  walkableMeshes.push(terrainMesh);

  // 2. Terraced courtyard bluestone base pads (top exactly at 0.00 / 1.20 / 4.20 / 6.00 / 5.40 / 0.60, non-overlapping!)
  const courtPads: Array<{
    name: string;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    mat: THREE.Material;
    walkable?: boolean;
  }> = [
    {
      name: "z01-entry-plaza-pad",
      x: 0,
      y: -0.025,
      z: 62.5,
      w: 28.0,
      h: 0.05,
      d: 24.0,
      mat: materials.base.bluestone,
      walkable: true,
    },
    {
      name: "z02-z05-main-courtyard-pad",
      x: -1.2,
      y: -0.025,
      z: 8.5,
      w: 44.5,
      h: 0.05,
      d: 84.0,
      mat: materials.base.bluestone,
      walkable: true,
    },
    {
      name: "z07-upper-dharma-terrace-deck",
      x: -1.0,
      y: 1.15,
      z: -46.8,
      w: 50.0,
      h: 0.1,
      d: 19.2,
      mat: materials.base.bluestone,
      walkable: true,
    },
    {
      name: "z07-retaining-wall-west",
      x: -14.125,
      y: 0.6,
      z: -37.0,
      w: 23.75,
      h: 1.24,
      d: 0.65,
      mat: materials.base.granite,
    },
    {
      name: "z07-retaining-wall-east",
      x: 13.125,
      y: 0.6,
      z: -37.0,
      w: 21.75,
      h: 1.24,
      d: 0.65,
      mat: materials.base.granite,
    },
    {
      name: "z08-rear-gate-retaining-w",
      x: -7.1,
      y: 1.5,
      z: -57.2,
      w: 10.8,
      h: 0.68,
      d: 0.6,
      mat: materials.base.granite,
    },
    {
      name: "z08-rear-gate-retaining-e",
      x: 7.1,
      y: 1.5,
      z: -57.2,
      w: 10.8,
      h: 0.68,
      d: 0.6,
      mat: materials.base.granite,
    },
    {
      name: "z08-pagoda-plateau-pad",
      x: 0,
      y: 4.14,
      z: -75.9,
      w: 22.0,
      h: 0.12,
      d: 16.0,
      mat: materials.base.walkwayStone,
      walkable: true,
    },
    {
      name: "z09-west-pavilion-terrace",
      x: -24.0,
      y: 5.93,
      z: -86.0,
      w: 9.2,
      h: 0.14,
      d: 9.2,
      mat: materials.base.granite,
      walkable: true,
    },
    {
      name: "z09-east-pavilion-terrace",
      x: 22.0,
      y: 5.33,
      z: -82.0,
      w: 9.2,
      h: 0.14,
      d: 9.2,
      mat: materials.base.granite,
      walkable: true,
    },
    {
      name: "z06-waterside-stone-deck",
      x: 29.0,
      y: 0.54,
      z: -29.8,
      w: 8.6,
      h: 0.12,
      d: 9.4,
      mat: materials.base.granite,
      walkable: true,
    },
  ];

  for (const pad of courtPads) {
    const g = new THREE.BoxGeometry(pad.w, pad.h, pad.d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(
        k,
        uv.getX(k) * Math.max(1, pad.w / 2.4),
        uv.getY(k) * Math.max(1, pad.d / 2.4),
      );
    }
    g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv.array), 2));
    disposables.push(g);
    const m = new THREE.Mesh(g, pad.mat);
    m.name = pad.name;
    m.position.set(pad.x, pad.y, pad.z);
    m.receiveShadow = true;
    m.castShadow = castShadow && pad.h > 0.4;
    group.add(m);
    if (pad.walkable) {
      walkableMeshes.push(m);
    }
  }

  // 3. Perimeter Monastery Enclosure Walls (Granite plinth + grey-brick dado + ash-white lime plaster + pitched dark-grey tile coping + crimson gate frames)
  const applyWallPlanarUV = (g: THREE.BufferGeometry, tileM = 1.8) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    const pos = nonIdx.attributes.position as THREE.BufferAttribute;
    const norm = nonIdx.attributes.normal as THREE.BufferAttribute;
    const uv = new Float32Array(pos.count * 2);
    const inv = 1 / tileM;
    for (let k = 0; k < pos.count; k++) {
      const ax = Math.abs(norm.getX(k));
      const ay = Math.abs(norm.getY(k));
      const az = Math.abs(norm.getZ(k));
      if (ay >= ax && ay >= az) {
        uv[k * 2] = pos.getX(k) * inv;
        uv[k * 2 + 1] = pos.getZ(k) * inv;
      } else if (ax >= ay && ax >= az) {
        uv[k * 2] = pos.getZ(k) * inv;
        uv[k * 2 + 1] = pos.getY(k) * inv;
      } else {
        uv[k * 2] = pos.getX(k) * inv;
        uv[k * 2 + 1] = pos.getY(k) * inv;
      }
    }
    nonIdx.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
    return nonIdx;
  };

  const makePitchedCopingSlope = (
    cx: number,
    baseY: number,
    cz: number,
    length: number,
    halfSpan: number,
    rise: number,
    alongX: boolean,
  ): THREE.BufferGeometry[] => {
    const pitchAngle = Math.atan2(rise, halfSpan);
    const slopeLen = Math.hypot(halfSpan, rise) + 0.04;
    const geos: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1] as const) {
      const g = alongX
        ? new THREE.BoxGeometry(length, 0.08, slopeLen)
        : new THREE.BoxGeometry(slopeLen, 0.08, length);
      if (alongX) {
        g.rotateX(-side * pitchAngle);
        g.translate(cx, baseY + rise * 0.5, cz + side * (halfSpan * 0.5));
      } else {
        g.rotateZ(side * pitchAngle);
        g.translate(cx + side * (halfSpan * 0.5), baseY + rise * 0.5, cz);
      }
      geos.push(applyWallPlanarUV(g, 1.2));
    }
    return geos;
  };

  const wallSegments: Array<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    name: string;
  }> = [
    { name: "monastery-wall-south-west", x: -23.59, z: 46.0, w: 25.98, h: 2.7, d: 0.42 },
    { name: "monastery-wall-south-east", x: 23.4, z: 46.0, w: 25.6, h: 2.7, d: 0.42 },
    { name: "monastery-wall-west-lower", x: -36.8, z: 6.5, w: 0.44, h: 2.7, d: 79.4 },
    // Split east enclosure wall cleanly at Z in [10.4, 13.6] (3.2m East Zen Gate to #28 静修院)
    { name: "monastery-wall-east-lower-south", x: 36.2, z: 29.9, w: 0.44, h: 2.7, d: 32.6 },
    { name: "monastery-wall-east-lower-north", x: 36.2, z: -11.4, w: 0.44, h: 2.7, d: 43.6 },
  ];
  const wallPlinthGeos: THREE.BufferGeometry[] = [];
  const wallBrickGeos: THREE.BufferGeometry[] = [];
  const wallBodyGeos: THREE.BufferGeometry[] = [];
  const wallCapGeos: THREE.BufferGeometry[] = [];
  const wallRidgeGeos: THREE.BufferGeometry[] = [];
  const wallCrimsonGeos: THREE.BufferGeometry[] = [];

  for (const wSeg of wallSegments) {
    const alongX = wSeg.w >= wSeg.d;
    const plinthH = 0.22;
    const dadoH = 0.58;
    const plasterH = wSeg.h - plinthH - dadoH;

    wallPlinthGeos.push(
      applyWallPlanarUV(
        new THREE.BoxGeometry(wSeg.w + 0.08, plinthH, wSeg.d + 0.08).translate(
          wSeg.x,
          plinthH * 0.5,
          wSeg.z,
        ),
        1.6,
      ),
    );
    wallBrickGeos.push(
      applyWallPlanarUV(
        new THREE.BoxGeometry(wSeg.w + 0.02, dadoH, wSeg.d + 0.02).translate(
          wSeg.x,
          plinthH + dadoH * 0.5,
          wSeg.z,
        ),
        1.4,
      ),
    );
    wallBodyGeos.push(
      applyWallPlanarUV(
        new THREE.BoxGeometry(wSeg.w, plasterH, wSeg.d).translate(
          wSeg.x,
          plinthH + dadoH + plasterH * 0.5,
          wSeg.z,
        ),
        2.2,
      ),
    );

    const wallLength = alongX ? wSeg.w : wSeg.d;
    const wallThick = alongX ? wSeg.d : wSeg.w;
    const copingHalfSpan = wallThick * 0.5 + 0.16;
    const copingRise = 0.21;
    wallCapGeos.push(
      ...makePitchedCopingSlope(wSeg.x, wSeg.h, wSeg.z, wallLength + 0.12, copingHalfSpan, copingRise, alongX),
    );
    wallRidgeGeos.push(
      applyWallPlanarUV(
        new THREE.BoxGeometry(
          alongX ? wallLength + 0.14 : 0.13,
          0.11,
          alongX ? 0.13 : wallLength + 0.14,
        ).translate(wSeg.x, wSeg.h + copingRise + 0.03, wSeg.z),
        1.2,
      ),
    );
  }

  // Crimson timber frames & pilasters flanking South Gate (#01 sides) & East Zen Gate (Z in [10.4, 13.6])
  for (const sx of [-11.86, 11.86] as const) {
    wallCrimsonGeos.push(
      applyWallPlanarUV(new THREE.BoxGeometry(0.24, 2.74, 0.5).translate(sx, 1.37, 46.0), 1.4),
    );
  }
  for (const gz of [10.32, 13.68] as const) {
    wallCrimsonGeos.push(
      applyWallPlanarUV(new THREE.BoxGeometry(0.52, 2.72, 0.22).translate(36.2, 1.36, gz), 1.4),
    );
  }
  wallCrimsonGeos.push(
    applyWallPlanarUV(new THREE.BoxGeometry(0.54, 0.24, 3.64).translate(36.2, 2.62, 12.0), 1.4),
  );
  wallCapGeos.push(
    ...makePitchedCopingSlope(36.2, 2.74, 12.0, 3.84, 0.42, 0.22, false),
  );
  wallRidgeGeos.push(
    applyWallPlanarUV(new THREE.BoxGeometry(0.14, 0.11, 3.86).translate(36.2, 2.99, 12.0), 1.2),
  );

  const commitWallPart = (geos: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) return;
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  commitWallPart(wallPlinthGeos, materials.base.granite, "v74-monastery-enclosure-wall-plinths");
  commitWallPart(wallBrickGeos, materials.base.brickBase, "v74-monastery-enclosure-wall-bricks");
  commitWallPart(wallBodyGeos, materials.courtyardWallPlaster, "v74-monastery-enclosure-walls");
  commitWallPart(wallCapGeos, materials.base.roofTileGrey, "v74-monastery-enclosure-wall-caps");
  commitWallPart(wallRidgeGeos, materials.base.ridgeTrim, "v74-monastery-enclosure-wall-ridges");
  commitWallPart(wallCrimsonGeos, materials.base.timberCrimson, "v74-monastery-enclosure-gate-frames");

  // 4. Northeast Lotus Pond (POND-LOTUS-01 at [21.5, -0.35, -29.5]) with rich lotus pads, blossoms & coping
  const pondGroup = new THREE.Group();
  pondGroup.name = "POND-LOTUS-01";
  const pondCx = V74_LOTUS_POND.anchor[0];
  const pondCz = V74_LOTUS_POND.anchor[2];
  const pondWaterGeo = new THREE.PlaneGeometry(5.8, 5.8, 6, 6);
  pondWaterGeo.rotateX(-Math.PI / 2);
  disposables.push(pondWaterGeo);
  const pondWater = new THREE.Mesh(pondWaterGeo, materials.lotusWater);
  pondWater.name = "pond-lotus-water";
  pondWater.position.set(pondCx, V74_LOTUS_POND.waterY, pondCz);
  pondWater.receiveShadow = true;
  pondGroup.add(pondWater);

  // Pond stone bed floor beneath water so water shows depth
  const pondFloorGeo = new THREE.BoxGeometry(5.8, 0.1, 5.8);
  disposables.push(pondFloorGeo);
  const pondFloor = new THREE.Mesh(pondFloorGeo, materials.base.bluestone);
  pondFloor.position.set(pondCx, -0.45, pondCz);
  pondGroup.add(pondFloor);

  // Coping rim around pond (leaving bridge corridor Z in [-30.65, -28.35] smoothly joined at W & E edges)
  const copingSpecs: Array<[number, number, number, number]> = [
    [pondCx, pondCz - 3.05, 6.4, 0.34],
    [pondCx, pondCz + 3.05, 6.4, 0.34],
    [pondCx - 3.05, pondCz - 2.05, 0.34, 1.9],
    [pondCx - 3.05, pondCz + 2.05, 0.34, 1.9],
    [pondCx + 3.05, pondCz - 2.05, 0.34, 1.9],
    [pondCx + 3.05, pondCz + 2.05, 0.34, 1.9],
  ];
  const copingGeos: THREE.BufferGeometry[] = copingSpecs.map(([cx, cz, cw, cd]) => {
    const g = new THREE.BoxGeometry(cw, 0.42, cd).toNonIndexed();
    g.translate(cx, 0.04, cz);
    return g;
  });
  const mergedCoping = mergeGeometries(copingGeos, false);
  for (const g of copingGeos) g.dispose();
  disposables.push(mergedCoping);
  const copingMesh = new THREE.Mesh(mergedCoping, materials.base.granite);
  copingMesh.name = "pond-lotus-stone-rim";
  copingMesh.castShadow = castShadow;
  copingMesh.receiveShadow = true;
  pondGroup.add(copingMesh);

  // Lotus pads & layered multi-petal blossoms (placed clear of the bridge footprint Z in [-30.5, -28.5])
  const padGeo = new THREE.CircleGeometry(0.28, 14);
  padGeo.rotateX(-Math.PI / 2);
  disposables.push(padGeo);
  const padLocations: Array<[number, number, number]> = [
    [19.6, -27.4, 0.95],
    [20.4, -28.0, 1.15],
    [21.6, -27.3, 0.9],
    [22.9, -27.8, 1.1],
    [23.5, -27.2, 0.85],
    [19.8, -31.2, 1.15],
    [20.9, -31.8, 0.92],
    [22.4, -31.4, 1.05],
    [23.4, -31.0, 1.2],
    [21.4, -30.9, 0.88],
  ];
  const padInst = new THREE.InstancedMesh(padGeo, materials.lotusLeaf, padLocations.length);
  padInst.name = "pond-lotus-pads";
  const dummy = new THREE.Object3D();

  // Multi-petal cupped lotus blossom geometry
  const blossomParts: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 6; p++) {
    const ang = (p / 6) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.055, 6, 5).toNonIndexed();
    petal.scale(0.7, 1.4, 0.35);
    petal.rotateX(0.5);
    petal.rotateY(ang);
    petal.translate(Math.sin(ang) * 0.055, 0.05, Math.cos(ang) * 0.055);
    blossomParts.push(petal);
  }
  const lotusBloomGeo = mergeWithNormalsAndUV(blossomParts);
  disposables.push(lotusBloomGeo);
  const bloomInst = new THREE.InstancedMesh(lotusBloomGeo, materials.lotusPetal, 6);
  bloomInst.name = "pond-lotus-blossoms";

  for (let i = 0; i < padLocations.length; i++) {
    const [lx, lz, sc] = padLocations[i];
    dummy.position.set(lx, V74_LOTUS_POND.waterY + 0.012, lz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    padInst.setMatrixAt(i, dummy.matrix);
    if (i < 6) {
      dummy.position.set(lx + 0.05, V74_LOTUS_POND.waterY + 0.02, lz);
      dummy.scale.set(1.15, 1.15, 1.15);
      dummy.updateMatrix();
      bloomInst.setMatrixAt(i, dummy.matrix);
    }
  }
  padInst.instanceMatrix.needsUpdate = true;
  bloomInst.instanceMatrix.needsUpdate = true;
  padInst.computeBoundingSphere();
  bloomInst.computeBoundingSphere();
  pondGroup.add(padInst, bloomInst);
  group.add(pondGroup);

  // 5. Multi-Species Ecological Forest:
  //    - Species A: Gnarled Mountain Pines (迎客松/古松) with layered horizontal needle pads
  //    - Species B: Tall Mountain Cypresses (苍翠古柏) with rich textured crowns
  //    - Species C: Courtyard Golden-Green Ginkgo / Bodhi Trees (银杏/菩提)
  const pineList: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];
  const cypressList: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];
  const ginkgoList: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];

  // Curated courtyard trees (ginkgos & sculpted welcoming pines, strictly clear of #05 & all roads)
  const curatedCourtyardPlacements: Array<{ x: number; z: number; sc: number; kind: "ginkgo" | "pine" | "cypress" }> = [
    { x: -7.8, z: 59.5, sc: 0.96, kind: "pine" },
    { x: 7.8, z: 59.5, sc: 0.98, kind: "pine" },
    { x: -16.2, z: 49.5, sc: 1.04, kind: "ginkgo" },
    { x: 16.2, z: 49.5, sc: 1.02, kind: "ginkgo" },
    { x: -17.2, z: 26.5, sc: 0.95, kind: "cypress" },
    { x: 16.8, z: 26.8, sc: 0.96, kind: "cypress" },
    { x: -16.6, z: -4.2, sc: 0.94, kind: "ginkgo" },
    { x: 15.8, z: -4.2, sc: 0.96, kind: "ginkgo" },
    { x: -7.4, z: -30.2, sc: 0.94, kind: "pine" },
    { x: 7.4, z: -30.2, sc: 0.94, kind: "pine" },
    { x: -16.8, z: -51.5, sc: 1.02, kind: "ginkgo" },
    { x: 16.5, z: -51.5, sc: 1.02, kind: "ginkgo" },
    { x: -12.2, z: -71.5, sc: 1.04, kind: "pine" },
    { x: 12.2, z: -71.5, sc: 1.04, kind: "pine" },
    { x: -21.2, z: -77.5, sc: 1.1, kind: "pine" },
    { x: -28.5, z: -83.5, sc: 1.16, kind: "pine" },
  ];

  for (const item of curatedCourtyardPlacements) {
    if (isPointClearOfArchitectureAndRoads(item.x, item.z, 2.0, 1.55)) {
      const rec = {
        x: item.x,
        y: getV74TerrainY(item.x, item.z),
        z: item.z,
        scale: item.sc,
        rot: item.x * 0.7 + item.z,
        tint: hashSeed(Math.round(item.x * 10), Math.round(item.z * 10)),
      };
      if (item.kind === "ginkgo") ginkgoList.push(rec);
      else if (item.kind === "pine") pineList.push(rec);
      else cypressList.push(rec);
    }
  }

  const maxAniso = Math.max(4, materials.stairTread.map?.anisotropy ?? 4);
  const foliageTex = createV74FoliageTextureSet(maxAniso, ownedTextures);
  const treeLodGeos = buildAllTreeLodGeometries();
  const treeLodHandles: V74TreeLodSpeciesHandle[] = [];

  const makeAlphaFoliagePair = (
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
      maxCover: 0.9,
    });
    injectWindSwayOnBeforeCompile(depthMat, windAmp, `${tag}-depth`);
    ownedMaterials.push(mat, depthMat);
    return { mat, depthMat };
  };

  const pineNeedlePair = makeAlphaFoliagePair(foliageTex.pineNeedle, 0.86, 0.14, "court-pine");
  const cypressFoliagePair = makeAlphaFoliagePair(foliageTex.cypressFan, 0.85, 0.12, "court-cypress");
  const ginkgoLeafPair = makeAlphaFoliagePair(foliageTex.ginkgoLeaf, 0.78, 0.18, "court-ginkgo");
  const bambooLeafPair = makeAlphaFoliagePair(foliageTex.bambooLeaf, 0.78, 0.24, "east-bamboo-leaf");

  const ginkgoBarkMat = new THREE.MeshStandardMaterial({
    color: 0x8b8376,
    map: foliageTex.ginkgoBark,
    normalMap: materials.base.cypressBark.normalMap,
    roughness: 0.88,
  });
  injectV74SnowOnBeforeCompile(ginkgoBarkMat, {
    tag: "ginkgo-bark",
    normalMin: 0.4,
    normalMax: 0.88,
    maxCover: 0.65,
  });
  const bambooGreenMat = new THREE.MeshStandardMaterial({
    color: 0x4f7e42,
    roughness: 0.68,
    metalness: 0.04,
  });
  injectV74SnowOnBeforeCompile(bambooGreenMat, {
    tag: "east-bamboo-culm",
    windAmp: 0.14,
    normalMin: 0.42,
    normalMax: 0.88,
    maxCover: 0.65,
  });
  ownedMaterials.push(ginkgoBarkMat, bambooGreenMat);

  const mountCourtyardSpecies = (
    items: typeof pineList,
    geos: (typeof treeLodGeos)["courtyardPine"],
    trunkMat: THREE.Material,
    pair: { mat: THREE.Material; depthMat: THREE.Material },
    prefix: string,
    colorFn: (tint: number, target: THREE.Color) => void,
    seasonKind: V74TreeSeasonKind = "evergreen",
  ) => {
    if (items.length === 0) return;
    const handle = createV74TreeLodSpecies(
      items.map((t) => ({
        x: t.x,
        y: t.y - 0.08,
        z: t.z,
        rotX: 0,
        rotY: t.rot,
        rotZ: 0,
        scaleX: t.scale,
        scaleY: t.scale,
        scaleZ: t.scale,
        tint: t.tint,
      })),
      geos,
      trunkMat,
      pair.mat,
      pair.depthMat,
      (sp, col) => colorFn(sp.tint, col),
      prefix,
      castShadow,
      disposables,
      seasonKind,
    );
    group.add(handle.group);
    treeLodHandles.push(handle);
  };

  mountCourtyardSpecies(
    pineList,
    treeLodGeos.courtyardPine,
    materials.base.cypressBark,
    pineNeedlePair,
    "v74-forest-pine",
    (t, col) => col.setRGB(0.24 + t * 0.09, 0.39 + t * 0.11, 0.22 + t * 0.06),
    "evergreen",
  );
  mountCourtyardSpecies(
    cypressList,
    treeLodGeos.courtyardCypress,
    materials.base.cypressBark,
    cypressFoliagePair,
    "v74-forest-cypress",
    (t, col) => col.setRGB(0.22 + t * 0.08, 0.38 + t * 0.1, 0.26 + t * 0.06),
    "evergreen",
  );
  mountCourtyardSpecies(
    ginkgoList,
    treeLodGeos.courtyardGinkgo,
    ginkgoBarkMat,
    ginkgoLeafPair,
    "v74-courtyard-ginkgo",
    (t, col) => col.setRGB(0.68 + t * 0.18, 0.66 + t * 0.14, 0.22 + t * 0.08),
    "deciduous",
  );

  const courtyardTreeCount = pineList.length + cypressList.length + ginkgoList.length;
  const mountainForest = populateV74MountainForest(
    group,
    materials,
    getV74TerrainY,
    castShadow,
    disposables,
    ownedMaterials,
    {
      pineNeedle: foliageTex.pineNeedle,
      firSprig: foliageTex.firSprig,
      cypressFan: foliageTex.cypressFan,
      broadleaf: foliageTex.broadleaf,
      shrubFern: foliageTex.shrubFern,
    },
    {
      mountainPine: treeLodGeos.mountainPine,
      alpineFir: treeLodGeos.alpineFir,
      mountainCypress: treeLodGeos.mountainCypress,
      ancientBroadleaf: treeLodGeos.ancientBroadleaf,
      dwarfPine: treeLodGeos.dwarfPine,
      understoryShrub: treeLodGeos.understoryShrub,
    },
  );
  treeLodHandles.push(...mountainForest.lodHandles);

  const millenniaTrees = populateV74MillenniaTrees(
    group,
    materials,
    getV74TerrainY,
    castShadow,
    disposables,
    ownedMaterials,
    ginkgoBarkMat,
    {
      pinePair: pineNeedlePair,
      cypressPair: cypressFoliagePair,
      ginkgoPair: ginkgoLeafPair,
    },
    {
      millenniaGinkgo: treeLodGeos.millenniaGinkgo,
      millenniaPine: treeLodGeos.millenniaPine,
      millenniaCypress: treeLodGeos.millenniaCypress,
    },
  );
  treeLodHandles.push(...millenniaTrees.lodHandles);
  const totalTreeCount =
    courtyardTreeCount + mountainForest.treeCount + millenniaTrees.treeCount;

  // 6. Layered Multi-Culm East Bamboo Grove & Eastern Woodland Glades (3-tier LOD + crisp lance-leaf alpha cutouts)
  const bambooPositions: Array<{ x: number; y: number; z: number; h: number; tilt: number; rot: number; tint: number }> = [];
  for (let bx = 12.2; bx <= 34.0; bx += 2.15) {
    for (let bz = -87.0; bz <= -24.0; bz += 2.2) {
      const rx = bx + (hashSeed(bx * 10, bz * 10) - 0.5) * 1.4;
      const rz = bz + (hashSeed(bz * 10, bx * 10 + 7) - 0.5) * 1.4;
      if (!isPointClearOfArchitectureAndRoads(rx, rz, 1.75, 1.35)) continue;
      if (hashSeed(Math.round(rx * 7), Math.round(rz * 7)) > 0.68) continue;
      bambooPositions.push({
        x: Number(rx.toFixed(2)),
        y: getV74TerrainY(rx, rz),
        z: Number(rz.toFixed(2)),
        h: 0.8 + hashSeed(Math.round(rx * 13), Math.round(rz * 17)) * 0.58,
        tilt: (hashSeed(Math.round(rx * 5), Math.round(rz * 3)) - 0.5) * 0.12,
        rot: hashSeed(Math.round(rx * 9), Math.round(rz * 11)) * Math.PI * 2,
        tint: hashSeed(Math.round(rx * 19), Math.round(rz * 23)),
      });
    }
  }
  // Additional bamboo pockets nestled in eastern woodland glades & privacy buffers between #28 solo cottages
  const bambooPrivacyPairs: ReadonlyArray<readonly [number, number]> = [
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
  bambooPrivacyPairs.forEach(([ia, ib], pairIdx) => {
    const a = V80_SOLO_COTTAGE_SEEDS[ia];
    const b = V80_SOLO_COTTAGE_SEEDS[ib];
    if (!a || !b) return;
    const mx = (a.centerXZ[0] + b.centerXZ[0]) * 0.5;
    const mz = (a.centerXZ[1] + b.centerXZ[1]) * 0.5;
    for (let k = 0; k < 4; k++) {
      const ang = k * 1.57 + pairIdx * 0.55;
      const rad = 1.1 + (k % 2) * 1.35;
      const rx = mx + Math.cos(ang) * rad;
      const rz = mz + Math.sin(ang) * rad;
      if (!isPointClearOfArchitectureAndRoads(rx, rz, 2.0, 1.45)) continue;
      bambooPositions.push({
        x: Number(rx.toFixed(2)),
        y: getV74TerrainY(rx, rz),
        z: Number(rz.toFixed(2)),
        h: 0.84 + hashSeed(pairIdx * 17 + k, 41) * 0.48,
        tilt: (hashSeed(pairIdx * 7 + k, 13) - 0.5) * 0.1,
        rot: hashSeed(pairIdx * 11, k * 19) * Math.PI * 2,
        tint: hashSeed(pairIdx * 23, k * 29),
      });
    }
  });

  for (let bx = 42.0; bx <= 108.0; bx += 4.8) {
    for (let bz = -14.0; bz <= 50.0; bz += 4.8) {
      const rx = bx + (hashSeed(bx * 13 + 5, bz * 17) - 0.5) * 2.6;
      const rz = bz + (hashSeed(bz * 19, bx * 11 + 3) - 0.5) * 2.6;
      if (!isPointClearOfArchitectureAndRoads(rx, rz, 2.0, 1.45)) continue;
      if (hashSeed(Math.round(rx * 11), Math.round(rz * 13)) > 0.42) continue;
      bambooPositions.push({
        x: Number(rx.toFixed(2)),
        y: getV74TerrainY(rx, rz),
        z: Number(rz.toFixed(2)),
        h: 0.78 + hashSeed(Math.round(rx * 17), Math.round(rz * 21)) * 0.52,
        tilt: (hashSeed(Math.round(rx * 7), Math.round(rz * 5)) - 0.5) * 0.1,
        rot: hashSeed(Math.round(rx * 11), Math.round(rz * 15)) * Math.PI * 2,
        tint: hashSeed(Math.round(rx * 23), Math.round(rz * 29)),
      });
    }
  }

  if (bambooPositions.length > 0) {
    const bambooHandle = createV74TreeLodSpecies(
      bambooPositions.map((bp) => ({
        x: bp.x,
        y: bp.y - 0.05,
        z: bp.z,
        rotX: bp.tilt,
        rotY: bp.rot,
        rotZ: bp.tilt * 0.6,
        scaleX: 1,
        scaleY: bp.h,
        scaleZ: 1,
        tint: bp.tint,
      })),
      treeLodGeos.bambooClump,
      bambooGreenMat,
      bambooLeafPair.mat,
      bambooLeafPair.depthMat,
      (sp, bCol) => bCol.setRGB(0.28 + sp.tint * 0.12, 0.52 + sp.tint * 0.14, 0.2 + sp.tint * 0.07),
      "v74-east-bamboo",
      castShadow,
      disposables,
      "bamboo",
    );
    group.add(bambooHandle.group);
    treeLodHandles.push(bambooHandle);
  }

  // 7. Layered Scenic Mountain Rock Clusters (InstancedMesh)
  const rockClusterGeo = mergeWithNormalsAndUV([
    new THREE.DodecahedronGeometry(0.95, 1).scale(1.3, 0.76, 1.05).translate(0, 0.35, 0),
    new THREE.DodecahedronGeometry(0.62, 1).scale(0.95, 1.15, 0.85).rotateZ(0.24).translate(0.55, 0.52, -0.25),
    new THREE.DodecahedronGeometry(0.52, 0).scale(1.15, 0.62, 0.92).rotateY(0.7).translate(-0.62, 0.22, 0.32),
  ]);
  disposables.push(rockClusterGeo);
  const rockCoords: Array<{ x: number; z: number; s: number; r: number }> = [];
  for (let i = 0; i < 84; i++) {
    const angle = (i / 84) * Math.PI * 2;
    const rad = i % 3 === 0 ? 46 + (i % 5) * 4.2 : i % 2 === 0 ? 38.5 : 29.0;
    const rx = Math.cos(angle) * rad * 0.96;
    const rz = -62 + Math.sin(angle) * 145;
    if (!isPointClearOfArchitectureAndRoads(rx, rz, 2.4, 1.9)) continue;
    if (Math.hypot(rx + 8.0, rz + 214.0) < 16.5) continue;
    rockCoords.push({ x: rx, z: rz, s: 0.65 + (i % 4) * 0.42, r: i * 0.95 });
  }
  // Subtle mossy landscape rocks in eastern woodland glades (strictly off footpaths & cottage plinths)
  for (let i = 0; i < 24; i++) {
    const rx = 43.0 + hashSeed(i, 307) * 66.0;
    const rz = -12.0 + hashSeed(i, 313) * 62.0;
    if (!isPointClearOfArchitectureAndRoads(rx, rz, 2.2, 1.8)) continue;
    rockCoords.push({ x: rx, z: rz, s: 0.52 + hashSeed(i, 317) * 0.48, r: i * 1.15 });
  }
  const rockInst = new THREE.InstancedMesh(rockClusterGeo, materials.mountainRock, Math.max(1, rockCoords.length));
  rockInst.name = "v74-scenic-mountain-rocks";
  rockInst.receiveShadow = true;
  rockInst.castShadow = castShadow;
  for (let i = 0; i < rockCoords.length; i++) {
    const rk = rockCoords[i];
    const ry = getV74TerrainY(rk.x, rk.z);
    dummy.position.set(rk.x, ry - 0.1 * rk.s, rk.z);
    dummy.rotation.set(0.08, rk.r, 0.05);
    dummy.scale.setScalar(rk.s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 8. Layered Distant Mountain Silhouette Horizon Rings (strictly <= +20m so summit at +38m commands 360° sea of clouds)
  const distantRingGeo = new THREE.CylinderGeometry(360, 425, 24, 72, 1, true);
  const ringPos = distantRingGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ringPos.count; i++) {
    const py = ringPos.getY(i);
    if (py > 0) {
      const ang = Math.atan2(ringPos.getZ(i), ringPos.getX(i));
      const peakMod =
        Math.sin(ang * 7) * 2.1 +
        Math.cos(ang * 13 + 0.8) * 1.2 +
        Math.sin(ang * 23) * 0.45;
      ringPos.setY(i, py + peakMod);
    }
  }
  distantRingGeo.computeVertexNormals();
  disposables.push(distantRingGeo);
  const distantRingMat = new THREE.MeshStandardMaterial({
    color: 0x617687,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.BackSide,
  });
  injectV74SnowOnBeforeCompile(distantRingMat, {
    tag: "distant-ring",
    isDistantRing: true,
    maxCover: 0.85,
  });
  ownedMaterials.push(distantRingMat);
  const distantRing = new THREE.Mesh(distantRingGeo, distantRingMat);
  distantRing.name = "v74-distant-mountain-ring";
  distantRing.position.set(0, 5.0, -100);
  group.add(distantRing);

  // 9. 360° Multi-Altitude Dynamic Sea of Clouds + Mid-Mountain Drifting Mist Layers
  //    Lower/mid cloud banks weave through R21 upper slopes (Y=19..30m), upper billowing sea sits cleanly below +38m summit (Y=33.4m),
  //    while central courtyard sky (Z in [-82, +96], |X| <= 38) remains completely unobstructed.
  const cloudShaderUniforms = {
    uTime: { value: 0 },
    uDensity: { value: 0.58 },
    uCloudTint: { value: new THREE.Color(0xf6f8fb) },
  };

  const cloudLayers: Array<{
    y: number;
    scaleFreq: number;
    speedX: number;
    speedZ: number;
    alphaMul: number;
    rInner: number;
    rOuter: number;
    summitHoleInner: number;
    summitHoleOuter: number;
  }> = [
    { y: 20.4, scaleFreq: 0.015, speedX: 0.011, speedZ: -0.005, alphaMul: 0.86, rInner: 14, rOuter: 425, summitHoleInner: 14.5, summitHoleOuter: 28.0 },
    { y: 27.2, scaleFreq: 0.023, speedX: -0.013, speedZ: 0.008, alphaMul: 0.72, rInner: 11, rOuter: 415, summitHoleInner: 12.5, summitHoleOuter: 24.0 },
    { y: 33.4, scaleFreq: 0.032, speedX: 0.022, speedZ: 0.009, alphaMul: 0.66, rInner: 16, rOuter: 400, summitHoleInner: 17.5, summitHoleOuter: 33.0 },
  ];

  for (let i = 0; i < cloudLayers.length; i++) {
    const layer = cloudLayers[i];
    const cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: cloudShaderUniforms.uTime,
        uDensity: cloudShaderUniforms.uDensity,
        uCloudTint: cloudShaderUniforms.uCloudTint,
        uFreq: { value: layer.scaleFreq },
        uSpeed: { value: new THREE.Vector2(layer.speedX, layer.speedZ) },
        uLayerAlpha: { value: layer.alphaMul },
        uPhase: { value: i * 17.3 },
        uHoleInner: { value: layer.summitHoleInner },
        uHoleOuter: { value: layer.summitHoleOuter },
      },
      vertexShader: `
        varying vec2 vWorldXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDensity;
        uniform vec3 uCloudTint;
        uniform float uFreq;
        uniform vec2 uSpeed;
        uniform float uLayerAlpha;
        uniform float uPhase;
        uniform float uHoleInner;
        uniform float uHoleOuter;
        varying vec2 vWorldXZ;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.54;
          for (int k = 0; k < 3; k++) {
            v += amp * noise2(p);
            p = p * 2.05 + vec2(13.1, 7.7);
            amp *= 0.5;
          }
          return v;
        }
        void main() {
          float dxCourt = max(0.0, abs(vWorldXZ.x) - 38.0);
          float dzCourt = 0.0;
          if (vWorldXZ.y > 96.0) dzCourt = vWorldXZ.y - 96.0;
          else if (vWorldXZ.y < -82.0) dzCourt = -82.0 - vWorldXZ.y;
          float courtClearDist = length(vec2(dxCourt, dzCourt));
          float courtMask = smoothstep(2.0, 24.0, courtClearDist);

          float distSummit = length(vWorldXZ - vec2(-8.0, -214.0));
          float summitMask = smoothstep(uHoleInner, uHoleOuter, distSummit);

          float distOrigin = length(vWorldXZ - vec2(-8.0, -155.0));
          float horizonFade = 1.0 - smoothstep(275.0, 415.0, distOrigin);

          vec2 flowPos = vWorldXZ * uFreq + uSpeed * uTime + vec2(uPhase, -uPhase * 0.7);
          float baseN = fbm(flowPos);
          float detailN = noise2(flowPos * 2.4 - uSpeed * (uTime * 0.65));
          float wisp = smoothstep(0.28, 0.78, mix(baseN, detailN, 0.30));

          float alpha = courtMask * summitMask * horizonFade * wisp * uDensity * uLayerAlpha;
          if (alpha < 0.015) discard;

          vec3 shadowCol = uCloudTint * 0.80;
          vec3 crestCol = uCloudTint * 1.09;
          vec3 col = mix(shadowCol, crestCol, smoothstep(0.32, 0.85, baseN));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.84));
        }
      `,
    });
    ownedMaterials.push(cloudMat);

    const cloudGeo = new THREE.RingGeometry(layer.rInner, layer.rOuter, 64, 4);
    cloudGeo.rotateX(-Math.PI / 2);
    disposables.push(cloudGeo);

    const cm = new THREE.Mesh(cloudGeo, cloudMat);
    cm.name = `v74-sea-of-clouds-bank-${i}`;
    cm.position.set(-8.0, layer.y, -155.0);
    cm.userData.baseX = -8.0;
    cm.userData.baseY = layer.y;
    cm.userData.phase = i;
    group.add(cm);
    cloudSeaMeshes.push(cm);
  }

  return {
    group,
    walkableMeshes,
    cloudSeaMeshes,
    updateCloudShaderTime: (elapsedSec, dense, tintHex) => {
      cloudShaderUniforms.uTime.value = elapsedSec;
      cloudShaderUniforms.uDensity.value = dense ? 0.86 : 0.60;
      cloudShaderUniforms.uCloudTint.value.setHex(tintHex);
    },
    updateTreeLod: (camera, lodEnabled) => {
      const cx = camera.position.x;
      const cy = camera.position.y;
      const cz = camera.position.z;
      let rebuiltAny = false;
      for (const h of treeLodHandles) {
        if (h.update(cx, cy, cz, lodEnabled)) {
          rebuiltAny = true;
        }
      }
      return rebuiltAny;
    },
    setTreeWarmupMode: (active) => {
      for (const h of treeLodHandles) {
        h.setWarmupMode(active);
      }
    },
    setSeasonState: (season, snowCover, nightFactor = 0) => {
      for (const h of treeLodHandles) {
        h.setSeasonState(season, snowCover);
      }
      const dayRingHex =
        season === "autumn"
          ? 0x5c646a
          : season === "winter"
            ? 0x586674
            : 0x617687;
      distantRingMat.color.setHex(dayRingHex).lerp(new THREE.Color(0x0d1420), nightFactor);
    },
    treeLodBucketCount: treeLodHandles.length * 3,
    treeCount: totalTreeCount,
    tallTreeCount: mountainForest.tallTreeCount + millenniaTrees.treeCount,
    maxTreeHeightMeters: mountainForest.maxTreeHeightMeters,
    bambooCount: bambooPositions.length,
    rockCount: rockCoords.length,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const m of ownedMaterials) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}
